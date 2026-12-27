const { initializeChallenge, deedId, updateChallenge, playButton, notYoursEmbed, isActive, expiredEmbed, manageTruguts, applyHeat, sponsorHolders, splitByWeight, recordLedger } = require('./functions.js');
const { navEmpty } = require('./nav.js');
const { editMessage } = require('../../discord.js');

const { EmbedBuilder } = require('discord.js');
const { truguts } = require('../../data/challenge/trugut.js');
const heat_tuning = require('../../data/challenge/heat.js');
const { number_with_commas } = require('../../generic.js');

exports.reroll = async function ({ interaction, current_challenge, current_challenge_ref, user_profile, member_id, profile_ref, database, db, botto_name, member_avatar, user_key } = {}) {

    //the Random Challenge of the Day reroll has its own escalating-cost flow
    if (current_challenge?.type == 'cotd') {
        const { rerolldaily } = require('./shop/rerolldaily.js')
        return rerolldaily({ interaction, current_challenge, db, database, botto_name, user_profile, profile_ref })
    }

    const userref = database.ref("users")

    //expired challenge
    if (!isActive(current_challenge, user_profile)) {
        interaction.reply({ embeds: [expiredEmbed()], components: [{ type: 1, components: [playButton()] }], ephemeral: true })
        return
    }

    //not the right player or not active
    if (!(current_challenge.player?.member == interaction.user.id && current_challenge.type == 'private' && isActive(current_challenge, user_profile))) {
        interaction.reply({ embeds: [notYoursEmbed()], components: [{ type: 1, components: [playButton()] }], ephemeral: true })
        return
    }

    let cost = 0
    if (current_challenge.reroll_cost == "full price") {
        cost = truguts.reroll
    } else if (current_challenge.reroll_cost == "discount") {
        cost = truguts.reroll_discount
    }
    if (user_profile.truguts_earned - user_profile.truguts_spent < cost) { //player doesn't have enough truguts to reroll
        let noMoney = new EmbedBuilder()
            .setTitle("<:WhyNobodyBuy:589481340957753363> Insufficient Truguts")
            .setDescription("*'No money, no challenge, no reroll!'*\nYou do not have enough truguts to reroll this challenge.\n\nReroll cost: `📀" + number_with_commas(truguts.reroll) + "`")
        interaction.reply({ embeds: [noMoney], ephemeral: true })
        return
    }
    //nothing else on the loaded charts: say so before anything is charged or closed
    const avoid = deedId(current_challenge)
    const empty = navEmpty({ db, member_id, user_profile, avoid })
    if (empty) {
        interaction.reply(empty)
        return
    }
    //process purchase
    if (cost) {

        //profile_ref.update({ truguts_spent: profile.truguts_spent + cost })
        user_profile = manageTruguts({
            user_profile, profile_ref, transaction: 'w', amount: cost, purchase: {
                date: Date.now(),
                purchased_item: "reroll",
                selection: cost == truguts.reroll ? "full price" : "discount"
            }
        })
    }

    //award sponsorship cut
    //The reroll cost is split between the sponsors rather than paid to each in full, so a
    //setup with several sponsors no longer turns one reroll into several.
    const holders = sponsorHolders({ current_challenge, db }).filter(h => String(h.id) !== String(member_id))
    //by investment alone: the Ace's cut is of winnings, and a reroll has none
    const reroll_shares = splitByWeight(holders.map(h => ({ ...h, weight: h.stake })), cost)
    reroll_shares.forEach(share => {
        manageTruguts({ user_profile: db.user[share.user].random, profile_ref: userref.child(share.user).child("random"), transaction: 'd', amount: share.amount })
        current_challenge_ref.child('sponsors').child(share.id).child('earnings').set((current_challenge.sponsors?.[share.id]?.earnings ?? 0) + share.amount)
    })
    recordLedger({ database, current_challenge, challenge_id: interaction.message.id, kind: 'reroll', racer: member_id, shares: reroll_shares })

    //Rerolling out from under a verdict is the escape hatch the heat design left open, and
    //a flat 1,200 (or free, for a citizen on home turf) was no price at all for voiding a
    //penalty that scales with heat. Walking away costs heat instead, which scales on its
    //own and bites even when the reroll is free -- and the replacement challenge is marked
    //so it pays no Running Hot, because fleeing isn't getting away with it either.
    const fled_penalty = current_challenge.heat_penalty ?? null
    if (fled_penalty) {
        user_profile = applyHeat({ user_profile, profile_ref, amount: heat_tuning.FLEE.heat })
    }

    //clean up old challenge
    database.ref(`challenge/challenges/${interaction.message.id}`).update({ completed: true, rerolled: true })
    current_challenge = db.ch.challenges[interaction.message.id]
    const edit_message = await updateChallenge({ client: interaction.client, user_profile, current_challenge, current_challengeref: current_challenge_ref, profile_ref, member_id, name: botto_name, avatar: member_avatar, interaction, db })
    editMessage(interaction.client, interaction.channel.id, interaction.message.id, edit_message)

    //prepare new challenge
    let rerolltype = 'private'
    current_challenge = initializeChallenge({ user_profile, member_id, type: rerolltype, name: botto_name, avatar: member_avatar, user: user_key, db, interaction, nav: true, avoid })
    if (fled_penalty) {
        //stamped before the first render so the new card can say why it won't pay the bonus
        current_challenge.heat_fled = { from: fled_penalty.title, host: fled_penalty.host ?? null }
    }
    const reroll_reply = await updateChallenge({ client: interaction.client, user_profile, current_challenge, profile_ref, member_id, name: botto_name, avatar: member_avatar, interaction, db })
    const rerollmessage_reply = await interaction.reply(reroll_reply)
    const rerollmessage = rerollmessage_reply.resource.message
    current_challenge.message = rerollmessage.id
    current_challenge.channel = interaction.message.channelId
    current_challenge.guild = interaction.guildId
    current_challenge.url = rerollmessage.url
    database.ref(`challenge/challenges/${rerollmessage.id}`).set(current_challenge)
}
