const { showsSetting, updateChallenge, playButton, isActive, expiredEmbed, challengeWinnings, getSponsors, recordLedger, getBest, goalTimeList, predictionScore, manageTruguts, decayHeat, banishment, bribePerks, planetKey, currentTruguts, predictionAchievement, bountyAchievement, achievementEmbed, randomChallengeItem, challengeProgression, playerLevel, convertLevel, progressionReward, fitField } = require('./functions.js');
const { postMessage, editMessage } = require('../../discord.js');
const { items } = require('../../data/challenge/item.js')
const { raritysymbols } = require('../../data/challenge/rarity.js')

const { EmbedBuilder } = require('discord.js');
const { time_to_seconds, time_fix, big_number } = require('../../generic.js');
const { opening_bonuses, racerBonus, beatsBounty } = require('../../data/challenge/opening.js');
const { raceStreak } = require('./streaks.js');
const { announceMilestone } = require('./firsts.js');
const { achievement_data } = require('../../data/challenge/achievement.js');
const { swe1r_guild, test_guild } = require('../../data/discord/guild.js');
const { WhyNobodyBuy } = require('../../data/discord/emoji.js');

const { database, db } = require('../../firebase.js')

exports.submit = async function ({ current_challenge, current_challenge_ref, interaction, member_id, member_avatar, user_key, user_profile, profile_ref, botto_name } = {}) {
    //get inputs
    let subtime = interaction.fields.getTextInputValue('challengeTime')
    // Notes render inside "-# *└ ...*" on the leaderboard, so only strip what would
    // break that line or let a note reach beyond itself: markdown control
    // characters, mention/link brackets, and newlines. Ordinary punctuation,
    // accents, and emoji are kept. Mass-ping tokens are defanged rather than
    // dropped so the text still reads.
    let subnotes = String(interaction.fields.getTextInputValue('challengeNotes') ?? '')
        .replace(/[`*_~|<>\\]/g, '')
        .replace(/@(everyone|here)/gi, '$1')
        .replace(/\s+/g, ' ')
        .trim()
    let subproof = interaction.fields.getTextInputValue('challengeProof') ?? ""
    let subplatform = interaction.fields.getTextInputValue('challengePlatform') ?? ""
    let subrta = current_challenge.type == 'cotm' ? interaction.fields.getTextInputValue('challengeRTA') : ""


    const challengetimeref = database.ref('challenge/times')
    const userref = database.ref('users')

    //challenge no longer active
    if (!isActive(current_challenge, user_profile) && !current_challenge.submissions?.[member_id]) {
        interaction.reply({
            embeds: [expiredEmbed()],
            components: [{ type: 1, components: [playButton()] }],
            ephemeral: true
        })
        return
    }

    //time doesn't make sense -- time_to_seconds is the sole authority; it returns
    //null for anything it can't parse (an extra isNaN pre-check used to reject
    //valid formats it handles, notably any h:mm:ss time)
    if (time_to_seconds(subtime) == null) {
        const holdUp = new EmbedBuilder()
            .setTitle(`${WhyNobodyBuy} Time Does Not Compute`)
            .setDescription("Your time was submitted in an incorrect format.")
        await interaction.reply({ embeds: [holdUp], ephemeral: true })
        return
    }
    let challengeend = Date.now()
    let time = time_to_seconds(subtime)
    let rta = time_to_seconds(subrta)
    let platform = subplatform.toLowerCase()

    //submitted time is impossible: faster than the time since the challenge was rolled. The
    //test guild is exempt so a test run can be submitted straight away. This used to read
    //`!current_challenge.guild == test_guild`, which is (!guild) == test_guild -- always false,
    //so the check never ran anywhere.
    if ((challengeend - current_challenge.created) < time * 1000 && !current_challenge.rescue && current_challenge.guild != test_guild) {
        current_challenge_ref.update({ completed: true, funny_business: true })
        profile_ref.update({ funny_business: (user_profile.funny_business ?? 0) + 1 })
        const holdUp = new EmbedBuilder()
            .setTitle(`${WhyNobodyBuy} I warn you. No funny business.`)
            .setDescription("You submitted a time that was impossible to achieve in the given timeframe.")
        await interaction.reply({ embeds: [holdUp], ephemeral: true })
        return
    }

    if (current_challenge.type == 'private' || current_challenge.submissions?.[member_id]) {
        await interaction.deferUpdate()
    } else {
        await interaction.deferReply({ ephemeral: true })
    }

    //user has already submitted a time
    if (current_challenge.submissions?.[member_id]) {
        challengetimeref.child(current_challenge.submissions[member_id].id).update(
            {
                time: time,
                notes: subnotes,
                proof: subproof,
                platform: platform,
                rta: subrta
            }
        )

        //update objects
        current_challenge = db.ch.challenges[interaction.message.id]
        user_profile = db.user[user_key].random //update user_profile

        //update challenge
        const edit_reply = await updateChallenge({
            client: interaction.client,
            user_profile,
            current_challenge,
            current_challengeref: current_challenge_ref,
            profile_ref,
            member_id,
            name: botto_name,
            avatar: member_avatar,
            interaction,
            db
        })
        await interaction.editReply(edit_reply)
        return
    }

    //log time
    let submissiondata = {
        user: member_id,
        name: botto_name,
        time: time,
        rta: rta,
        platform: platform,
        proof: subproof,
        date: current_challenge.created,
        racer: current_challenge.racer,
        track: current_challenge.track,
        notes: subnotes,
        conditions: {
            laps: current_challenge.conditions.laps,
            nu: current_challenge.conditions.nu,
            skips: current_challenge.conditions.skips,
            mirror: current_challenge.conditions.mirror,
            backwards: current_challenge.conditions.backwards,
        },
        settings: {
            winnings: user_profile.settings.winnings,
            no_upgrades: user_profile.settings.no_upgrades,
            non_3_lap: user_profile.settings.non_3_lap,
            skips: user_profile.settings.skips,
            mirror_mode: user_profile.settings.mirror_mode,
            backwards: user_profile.settings.backwards ?? 5,
            predictions: user_profile.settings.predictions ?? true
        },
        challenge: interaction.message.id
    }
    if (current_challenge.hunt) {
        submissiondata.hunt = user_profile.hunt.bonus
    }

    //what a Grand Opening gives this racer, if it's one and they didn't open it
    const bonus = racerBonus(current_challenge, member_id)
    const xp_boost = bonus == 'xp' ? 2 : 1

    //items only drop on unplayed challenges -- check for a prior time on this
    //configuration before the new submission is logged
    const already_played = getBest(db, current_challenge).some(b => b.user == member_id)

    //a resubmission overwrites the player's existing time, so the heat decay below has
    //to be keyed off the first one or a player could cool off by editing a time repeatedly
    const first_submission = !current_challenge.submissions?.[member_id]

    var newPostRef = challengetimeref.push(submissiondata);
    await current_challenge_ref.child("submissions").child(member_id).set({ id: newPostRef.key, player: member_id, time })
    if (['abandoned', 'private'].includes(current_challenge.type)) {
        await current_challenge_ref.update({ completed: true })
    }

    //finishing a challenge without bribing it cools the player off. The daily and the
    //monthly can't be bribed at all, so they always count as clean -- a hot player who
    //shows up for the cotd is still racing something they didn't pick
    //the interaction's member list is fresher than any cache, and the payout below is the
    //call that actually pays, so citizenship is resolved from it once and reused
    const winnings_perks = bribePerks({ current_challenge, user_profile, member: member_id, db, client: interaction.client, member_roles: interaction.member?.roles?.cache })

    const bribed = current_challenge.track_bribe || current_challenge.racer_bribe || current_challenge.condition_bribe
    if (first_submission && !bribed) {
        user_profile = decayHeat({ user_profile, profile_ref })

        //racing a banished planet clean is the way back that doesn't cost truguts. Only
        //counts on that planet, and only on a challenge you didn't bribe.
        const banished = banishment(user_profile)
        const challenge_planet = winnings_perks.planet
        const planet_key = challenge_planet ? planetKey(challenge_planet) : null
        if (banished && planet_key && banished.planet == planet_key) {
            const left = Math.max(0, (banished.clean_needed ?? 0) - 1)
            if (left) {
                profile_ref.child('banishment').update({ clean_needed: left })
                user_profile.banishment = { ...banished, clean_needed: left }
            } else {
                profile_ref.child('banishment').remove()
                delete user_profile.banishment
                const welcome = new EmbedBuilder()
                    .setTitle(`🏡 Welcome back to ${challenge_planet.name}`)
                    .setDescription(`${challenge_planet.host} has seen enough clean racing. Your **${challenge_planet.citizen}** role is available again. Equip it in your **🎒 Inventory**.`)
                postMessage(interaction.client, interaction.channelId, { embeds: [welcome] })
            }
        }
    }

    //streaks: spend a shield on a missed day, and give a Streak saver's repair or shield. Before the
    //payout, which pays by the day
    const streak = raceStreak({
        dates: Object.values(db.ch.times).filter(t => t.user == member_id).map(t => t.date),
        date: submissiondata.date,
        user_profile,
        challenge: interaction.message.id,
        saver: bonus == 'streak'
    })
    const streak_bridges = Object.fromEntries(streak.added.map(b => [profile_ref.child('streak_bridges').push().key, b]))
    const streak_update = { streak_start: streak.run.start, streak_end: streak.run.end }
    if (streak.shield !== !!user_profile.streak_shield) {
        streak_update.streak_shield = streak.shield || null
    }
    Object.entries(streak_bridges).forEach(([key, b]) => { streak_update[`streak_bridges/${key}`] = b })
    if (user_profile.streak_start && streak.run.start > user_profile.streak_end) { //streak broken
        profile_ref.child("streaks").push(user_profile.streak_end - user_profile.streak_start)
    }
    profile_ref.update(streak_update)
    user_profile = { ...user_profile, streak_bridges: { ...user_profile.streak_bridges, ...streak_bridges } }

    let total_revenue = 0

    //the saved sponsors and sponsor time are from the roll; a bribe may have moved the challenge
    //off that setup since, so they're worked out again from the setup being submitted
    current_challenge = getSponsors(current_challenge, db)

    //award winnings for this submission
    let goals = goalTimeList(current_challenge, user_profile)
    let winnings = challengeWinnings({ current_challenge, submitted_time: submissiondata, user_profile, best: getBest(db, current_challenge), goals, member: member_id, db, perks: winnings_perks, settle: true })

    //award saboteur cut
    if (winnings.sabotage) {
        let sabotage = user_profile.effects.sabotage[winnings.sabotage]
        let dp = db.user[sabotage.player]?.random?.effects?.doubled_powers
        manageTruguts({ user_profile: db.user[sabotage.player].random, profile_ref: database.ref(`users/${sabotage.player}/random`), transaction: 'd', amount: dp ? winnings.earnings : winnings.earnings * .5 })
        winnings.earnings *= (dp ? 0 : 0.5)
        profile_ref.child('effects').child('sabotage').child(winnings.sabotage).update({ used: true, challenge: interaction.message.id })
    }

    //sponsor rent comes out of what the player keeps, so it's a transfer, not new truguts
    winnings.earnings -= winnings.rent.total

    user_profile = manageTruguts({ user_profile, profile_ref, transaction: 'd', amount: winnings.earnings })

    //award item (only the first time a configuration is played, or for a Grand Opening's boost)
    let eitem = null
    if (!already_played || bonus == 'item') {
        let earned_item = randomChallengeItem({ user_profile, profile_ref, current_challenge, db, member_id, rarity_up: bonus == 'item' ? 1 : 0 })
        eitem = { id: earned_item.id, challenge: interaction.message.id, date: Date.now() }
        if (earned_item.upgrade) {
            eitem = { ...eitem, health: earned_item.health, upgrade: earned_item.upgrade }
        }
        profile_ref.child('items').push(eitem)
    }

    let ern = { truguts_earned: winnings.earnings, player: member_id }
    if (eitem) {
        ern.item = eitem.id
    }
    if (winnings.sabotage) {
        ern.sabotage = winnings.sabotage
    }
    if (winnings.rent.total) {
        ern.rent = winnings.rent.total
        //who it went to, so the receipt still says so after the stakes or the Ace change
        ern.rent_shares = Object.fromEntries(winnings.rent.shares.map(s => [s.id, { amount: s.amount, pct: s.pct }]))
    }
    if (winnings.wear.rate < 1) {
        ern.wear = winnings.wear
    }
    if (winnings.first.rarity) {
        ern.first = { amount: winnings.first.amount, rarity: winnings.first.rarity }
    }
    current_challenge_ref.child("earnings").child(member_id).set(ern)
    total_revenue += winnings.earnings

    //award prediction winnings for this submission
    if (current_challenge.predictions) {
        Object.values(current_challenge.predictions).forEach(p => {
            let take = predictionScore(p.time, time)
            total_revenue += take
            let predictorref = userref.child(p.user).child("random")
            let predictorprofile = db.user[p.user].random
            manageTruguts({ user_profile: predictorprofile, profile_ref: predictorref, transaction: 'd', amount: take })

            //award achievements
            if (predictionAchievement(db, p.member) >= achievement_data.force_sight.limit) {
                if (current_challenge.guild == swe1r_guild) {
                    let pmember = interaction.guild.members.cache.get(p.member)
                    if (pmember.roles.cache.some(r => r.id === achievement_data.force_sight.role)) { //award role
                        pmember.roles.add(achievement_data.force_sight.role).catch(error => console.log(error))
                    }
                }
                if (!db.user[p.user].random?.achievements?.force_sight) {
                    postMessage(interaction.client, current_challenge.channel, { embeds: [achievementEmbed(p.name, p.avatar, achievement_data.force_sight, current_challenge.guild)] })
                    userref.child(p.user).child('random').child('achievements').child("force_sight").set(true)
                }

            }
        })
    }

    //award sponsor cuts
    let earning_update = current_challenge.sponsor_earnings ?? {}
    //player sponsorship disabled - no payouts to player sponsors
    /*
    if (user_profile.sponsors) {
        //player sponsors
        Object.values(user_profile.sponsors).forEach(async sponsor => {
            let sponsor_profile = db.user[sponsor.player].random
            let id = db.user[sponsor.player].discordID
            let sponsor_earnings = Math.round(total_revenue * ((Number(sponsor.take) / 100) * (sponsor_profile.effects?.sorry_mess ? 2 : 1)))
            manageTruguts({ user_profile: sponsor_profile, profile_ref: userref.child(sponsor.player).child('random'), transaction: 'd', amount: sponsor_earnings })

            if (!earning_update[id]) {
                earning_update[id] = 0
            }
            earning_update[id] += sponsor_earnings
        })
    }
    */
    //challenge sponsors are paid the rent taken from this submission, and nothing else
    winnings.rent.shares.forEach(share => {
        manageTruguts({ user_profile: db.user[share.user].random, profile_ref: userref.child(share.user).child("random"), transaction: 'd', amount: share.amount })
        earning_update[share.id] = (earning_update[share.id] ?? 0) + share.amount
    })
    recordLedger({ database, current_challenge, challenge_id: interaction.message.id, kind: 'rent', racer: member_id, shares: winnings.rent.shares })
    await current_challenge_ref.child('sponsor_earnings').update(earning_update)

    //close bounties
    if (current_challenge.bounties) {
        Object.values(current_challenge.bounties).forEach(bounty => {
            bountyref.child(bounty.key).update({ completed: true, player: { avatar: member_avatar, member_id, name: botto_name, user: user_key } })
        })
        if (bountyAchievement(db, member_id) >= achievement_data.bounty_hunter.limit) {
            if (current_challenge.guild == swe1r_guild) {
                if (interaction.member.roles.cache.some(r => r.id === achievement_data.bounty_hunter.role)) { //award role
                    interaction.member.roles.add(achievement_data.bounty_hunter.role).catch(error => console.log(error))
                }
            }
            if (!user_profile.achievements?.bounty_hunter) {
                postMessage(interaction.client, current_challenge.channel, { embeds: [achievementEmbed(p.name, p.avatar, achievement_data.bounty_hunter, current_challenge.guild)] })
                profile_ref.child('achievements').child("bounty_hunter").set(true)
            }

        }
    }

    //level progression
    if (user_profile.progression) {
        let progression = JSON.parse(JSON.stringify(user_profile.progression))
        let player_level = playerLevel(user_profile.progression).level
        let progress = challengeProgression({ current_challenge, submitted_time: time, goals, user_profile, xp_boost, wear: winnings.wear.rate })
        let level = convertLevel(user_profile.progression[progress.racer]).level
        progression[progress.racer] += progress.points
        let new_player_level = playerLevel(progression)
        let new_level = convertLevel(progression[progress.racer]).level
        if (new_level !== level) {
            let truguts = 0
            let items = []
            for (let i = level + 1; i < new_level + 1; i++) {
                let reward = progressionReward({ racer: current_challenge.racer, level: i })
                truguts += reward.truguts
                if (reward.item) {
                    items.push(reward.item)
                }
            }

            manageTruguts({ user_profile, profile_ref, transaction: 'd', amount: truguts })
            if (items.length) {
                items.forEach(item => {
                    profile_ref.child('items').push({
                        id: item,
                        date: Date.now(),
                        progression: {
                            racer: current_challenge.racer,
                            level: new_level
                        }
                    })
                })

            }
        }
        if (new_player_level.level !== player_level && showsSetting(user_profile, 'level')) {
            postMessage(interaction.client, interaction.channelId, { embeds: [new EmbedBuilder().setAuthor({ name: `${botto_name} leveled up!`, iconURL: member_avatar }).setDescription(new_player_level.string).setFooter({ text: `Level ${new_player_level.level}` })] })
        }
        await profile_ref.child('progression').set(progression)
    }


    announceMilestone({ client: interaction.client, db, submission: submissiondata })

    //update objects
    current_challenge = db.ch.challenges[interaction.message.id]
    user_profile = db.user[user_key].random //update user_profile

    //collectionRewardUpdater({ user_profile, client, interaction, profile_ref, name, avatar })

    //update challenge
    const submit_reply = await updateChallenge({ client: interaction.client, user_profile, current_challenge, current_challengeref: current_challenge_ref, profile_ref, member_id, name: botto_name, avatar: member_avatar, interaction, db })

    if (current_challenge.type == 'private') {
        interaction.editReply(submit_reply)
    } else {
        editMessage(interaction.client, current_challenge.channel, current_challenge.message, submit_reply)
        let progress = challengeProgression({ current_challenge, submitted_time: time, goals, user_profile, xp_boost, wear: winnings.wear.rate })
        const receiptEmbed = new EmbedBuilder()
            .addFields({ name: 'Winnings', value: winnings.receipt, inline: true })
            .setFooter({ text: `Truguts: 📀${currentTruguts(user_profile)}` })
            //the summary names the racer itself
            .addFields({ name: 'Experience', value: fitField(progress.summary), inline: true })

        const { pot, bounty } = opening_bonuses[bonus] ?? {}
        const closes = `<t:${Math.round(current_challenge.created / 1000) + 24 * 60 * 60}:R>`
        const target = `\`${time_fix(current_challenge.opening?.target)}\``
        if (bonus && bonus !== 'none') {
            const line = {
                item: 'Your item is one rarity up.',
                xp: 'You earned double racer XP.',
                streak: {
                    repaired: `Your broken streak is back: **${streak.run.days} day${streak.run.days == 1 ? '' : 's'}** and counting.`,
                    shield: 'You got a 🛡️ streak shield. It saves your streak the next time you miss a day.',
                    held: 'You had no streak to repair, and you already hold a 🛡️ streak shield.',
                }[streak.outcome],
            }[bonus] ?? (!bounty ? `You're in for an even share of the 📀${big_number(pot)} pot, paid ${closes}.`
                : beatsBounty(current_challenge, time) ? `You beat ${target}! You're in for an even share of the 📀${big_number(pot)} bounty, paid ${closes}.`
                    : `Beat ${target} for an even share of the 📀${big_number(pot)} bounty. You can submit a faster time until it closes ${closes}.`)
            receiptEmbed.addFields({ name: '🎉 Grand Opening', value: line, inline: false })
        }

        if (![undefined, ""].includes(eitem?.id)) {
            //merge the instance over the base definition so the receipt shows the rolled health, not the stock 100%
            let item = { ...items.find(i => i.id == eitem.id), ...eitem }
            let dup = user_profile.items ? Object.values(user_profile.items).filter(i => i.id == item.id && ![i.used, i.fed, i.scrapped].some(f => f)).length > 1 : false
            receiptEmbed.addFields({ name: `${raritysymbols[item.rarity]} ${item.name}` + (typeof item.health == 'number' ? ` [${Math.round(item.health * 100 / 255)}%]` : '') + (dup ? " (duplicate)" : ""), value: `*${item.description}*`, inline: true })
        }

        interaction.editReply({ embeds: [receiptEmbed], ephemeral: true })
    }

}