const { racers } = require('../../data/sw_racer/racer.js')
const { tracks } = require('../../data/sw_racer/track.js')
const { planets } = require('../../data/sw_racer/planet.js')
const { circuits } = require('../../data/sw_racer/circuit.js')
const { playerPicks } = require('../../data/flavor/pick.js')
const { movieQuotes } = require('../../data/flavor/movie.js')
const { racer_hints } = require('../../data/flavor/hints/racer.js')
const { track_hints } = require('../../data/flavor/hints/track.js')
const { mpQuotes } = require('../../data/flavor/multiplayer.js')

const { repliesCollected } = require('../../auto/replies.js')
const { banners } = require('../../data/discord/banner.js')
const { number_with_commas, time_fix, capitalize, time_to_seconds, getRacerName, big_number, getTracks, getRandomElement } = require('../../generic.js')

const { winnings_map, flavormap, settings_default } = require('./data.js')
const { inventorySections } = require('../../data/challenge/inventory.js')
const { shoplines } = require('../../data/flavor/shop.js')
const { swe1r_guild } = require('../../data/discord/guild.js')
const { truguts } = require('../../data/challenge/trugut.js')
const { opening_bonuses, openingLine } = require('../../data/challenge/opening.js')
const { streakRuns, streakBridges } = require('./streaks.js')
const { firstBonus, firstLine } = require('./firsts.js')
const heat_tuning = require('../../data/challenge/heat.js')
const { hints } = require('../../data/challenge/hint.js')
const { tips } = require('../../data/challenge/tip.js')
const { items } = require('../../data/challenge/item.js')
const { collections } = require('../../data/challenge/collection.js')
const { levels } = require('../../data/challenge/level.js')
const { raritysymbols } = require('../../data/challenge/rarity.js')
const { emojimap, goal_symbols, level_symbols, console_emojis, bar_segments } = require('../../data/discord/emoji.js')
const { postMessage } = require('../../discord.js')
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder, ContainerBuilder, TextDisplayBuilder, SectionBuilder, ThumbnailBuilder, MediaGalleryBuilder, MediaGalleryItemBuilder, SeparatorBuilder, MessageFlags, escapeMarkdown } = require('discord.js');
const moment = require('moment');
require('moment-timezone')
const { achievement_data } = require('../../data/challenge/achievement.js')
const { getGoalTime } = require('../simulate/botto_simulator.js')
const { get_thumbnail } = require('../../youtube.js')
const { db, database } = require('../../firebase.js')
const { avgSpeed, upgradeCooling, upgradeTopSpeed } = require('../../data/sw_racer/part.js')
const { getRacers } = require('../../services/racerService.js')


exports.getGoalTimes = function ({ track, racer, skips, nu, laps, backwards, best } = {}) {
    let upg = nu ? 0 : 5
    let times = [
        getGoalTime({ track, racer, acceleration: upg, top_speed: upg, cooling: upg, laps, length_mod: 1.02, uh_mod: 1.05, us_mod: 1.05, deaths: 0.25 + .25 * tracks[track].difficulty }),
        getGoalTime({ track, racer, acceleration: upg, top_speed: upg, cooling: upg, laps, length_mod: 1.05, uh_mod: 1.10, us_mod: 1.10, deaths: 0.3 + .4 * tracks[track].difficulty }),
        getGoalTime({ track, racer, acceleration: upg, top_speed: upg, cooling: upg, laps, length_mod: 1.10, uh_mod: 1.15, us_mod: 1.15, deaths: 0.5 + .75 * tracks[track].difficulty }),
        getGoalTime({ track, racer, acceleration: upg, top_speed: upg, cooling: upg, laps, length_mod: 1.18, uh_mod: 1.30, us_mod: 1.30, deaths: 0.5 + 1.5 * tracks[track].difficulty }),
        getGoalTime({ track, racer, acceleration: upg, top_speed: upg, cooling: upg, laps, length_mod: 1.25, uh_mod: 1.45, us_mod: 1.45, deaths: 0.5 + 2 * tracks[track].difficulty })
    ]
    if (best?.length) {
        let record = best[0].time
        const weight = skips ? 0.8 : backwards ? 0.7 : 0.5
        const adjust = (record * weight + times[0] * (1 - weight)) / times[0]
        times = times.map(t => t * adjust * (backwards ? 1.1 : 1))
    }

    return times
}

exports.trugutsEarned = function (player) {
    var keys = Object.keys(db.ch.times)
    var report = {
        earnings: 0,
        mp: 0,
        non_standard: 0,
        beat: 0,
        pb: 0,
        first: 0,
        rated: 0,
        total: 0
    }
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (db.ch.times[k].user == player) {
            var goals = getGoalTimes(db.ch.times[k].track, db.ch.times[k].racer, db.ch.times[k].skips, db.ch.times[k].nu, db.ch.times[k].laps)
            var winnings = 1
            if (db.ch.times[k].settings !== undefined) {
                winnings = db.ch.times[k].settings.winnings
            }
            var goal_earnings = [
                circuits[tracks[db.ch.times[k].track].circuit].winnings[winnings][0],
                circuits[tracks[db.ch.times[k].track].circuit].winnings[winnings][1],
                circuits[tracks[db.ch.times[k].track].circuit].winnings[winnings][2],
                circuits[tracks[db.ch.times[k].track].circuit].winnings[winnings][3],
                0
            ]
            var winnings = 0
            for (var j = goals.length - 1; j > -1; j--) {
                if (db.ch.times[k].time < goals[j]) {
                    winnings = goal_earnings[j]
                }
            }
            report.earnings += winnings
            if (db.ch.times[k].settings == undefined) {
                if (db.ch.times[k].skips) {
                    report.non_standard++
                }
                if (db.ch.times[k].mirror) {
                    report.non_standard++
                }
                if (db.ch.times[k].laps !== 3) {
                    report.non_standard++
                }
                if (db.ch.times[k].nu) {
                    report.non_standard++
                }
            } else {
                if (db.ch.times[k].skips && db.ch.times[k].settings.skips <= 25) {
                    report.non_standard++
                }
                if (db.ch.times[k].mirror && db.ch.times[k].settings.mirror_mode <= 25) {
                    report.non_standard++
                }
                if (db.ch.times[k].laps !== 3 && db.ch.times[k].settings.non_3_lap <= 25) {
                    report.non_standard++
                }
                if (db.ch.times[k].nu && db.ch.times[k].settings.no_upgrades <= 25) {
                    report.non_standard++
                }
            }

            if (db.ch.times[k].mp == true) {
                report.mp++
            }
            var first = true
            var pb = false
            var beat = []
            for (var p = 0; p < keys.length; p++) {
                var n = keys[p]
                if (db.ch.times[n].track == db.ch.times[k].track && db.ch.times[n].racer == db.ch.times[k].racer && db.ch.times[n].skips == db.ch.times[k].skips && db.ch.times[n].nu == db.ch.times[k].nu && db.ch.times[n].laps == db.ch.times[k].laps && db.ch.times[n].mirror == db.ch.times[k].mirror) {
                    if (db.ch.times[n].date < db.ch.times[k].date) {
                        first = false
                        if (db.ch.times[n].user == player) {
                            pb = true
                            if (db.ch.times[n].time < db.ch.times[k].time) {
                                pb = false
                            }
                        }
                    }
                    if (db.ch.times[n].user !== player && db.ch.times[n].time > db.ch.times[k].time && db.ch.times[n].date < db.ch.times[k].date && !beat.includes(db.ch.times[n].user)) {
                        beat.push(db.ch.times[n].user)
                    }
                }
            }
            report.beat += beat.length
            if (first) {
                report.first++
            }
            if (pb) {
                report.pb++
            }
        }
    }
    var feedback = {}
    var keys = Object.keys(db.ch.feedback)
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i]
        if (db.ch.feedback[k].user == player) {
            feedback[db.ch.feedback[k].track + " " + db.ch.feedback[k].racer + " " + db.ch.feedback[k].skips + " " + db.ch.feedback[k].nu + " " + db.ch.feedback[k].laps + " " + db.ch.feedback[k].mirror] = 0
        }
    }
    var fb = Object.keys(feedback)
    report.rated += fb.length
    report.total = report.earnings + report.mp * truguts.mp + report.non_standard * truguts.non_standard + report.beat * truguts.beat_opponent + report.pb * truguts.personal_best + report.first * truguts.first + report.rated * truguts.rated
    return report
}

exports.initializeChallenge = function ({ user_profile, member_id, type, name, avatar, user, circuit, db, interaction } = {}) {

    //get values
    let random_racer = Math.floor(Math.random() * 23)
    let trackpool = []
    for (let i = 0; i < 25; i++) {
        if ([undefined, null].includes(circuit)) {
            trackpool.push(i)
        } else if (tracks[i].circuit == circuit) {
            trackpool.push(i)
        }
    }
    let random_track = trackpool[Math.floor(Math.random() * trackpool.length)]
    let alt_laps = [1, 2, 4, 5]

    //set default odds
    let odds = {
        skips: (type == 'cotm' ? 35 : type == 'cotd' ? 35 : type == 'multiplayer' ? 0 : type == 'private' ? user_profile.settings.skips : settings_default.skips) / 100,
        no_upgrades: (type == 'cotm' ? 15 : type == 'cotd' ? 15 : type == 'multiplayer' ? 0 : type == 'private' ? user_profile.settings.no_upgrades : settings_default.no_upgrades) / 100,
        non_3_lap: (type == 'cotm' ? 20 : type == 'cotd' ? 20 : type == 'multiplayer' ? 0 : type == 'private' ? user_profile.settings.non_3_lap : settings_default.non_3_lap) / 100,
        mirrored: (type == 'cotm' ? 20 : type == 'cotd' ? 20 : type == 'multiplayer' ? 0 : type == 'private' ? user_profile.settings.mirror_mode : settings_default.mirror_mode) / 100,
        backwards: (type == 'cotm' ? 0 : type == 'cotd' ? 0 : type == 'multiplayer' ? 0 : type == 'private' ? user_profile.settings.backwards : settings_default.backwards) / 100,
    }

    let skips = tracks[random_track].skips ? Math.random() < odds.skips : false
    let nu = Math.random() < odds.no_upgrades
    let laps = Math.random() < odds.non_3_lap ? alt_laps[Math.floor(Math.random() * 4)] : 3
    let mirror = Math.random() < odds.mirrored
    let backwards = Math.random() < odds.backwards

    if (type == 'cotm') {
        let random_tracks = []

        function RandomCircuitLength() {
            const numbers = [4, 5, 6, 7, 8, 9, 10];
            const weights = [1, 2, 3, 8, 3, 2, 1]; // Adjust the weights to control the probabilities

            // Calculate the total weight
            const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

            // Generate a random number between 0 and the total weight
            const randomValue = Math.random() * totalWeight;

            // Find the corresponding number based on the random value and weights
            let sum = 0;
            for (let i = 0; i < numbers.length; i++) {
                sum += weights[i];
                if (randomValue < sum) {
                    return numbers[i];
                }
            }
        }

        let num_tracks = RandomCircuitLength()
        let track_pool = []
        for (let i = 0; i < 25; i++) {
            track_pool.push(i)
        }
        if (skips) {
            track_pool = track_pool.filter(t => tracks[t].skips)
        }
        for (let i = 0; i < num_tracks; i++) {
            let rt = Math.floor(Math.random() * track_pool.length)
            random_tracks.push(track_pool[rt])
            track_pool.splice(rt, 1)
        }
        random_track = random_tracks
    }

    //initialize challenge
    let challenge = {
        type: type,
        created: Date.now(),
        v2: true, //render with components v2 (see challengeContainer)

        // completed: false,
        // rerolled: false,
        // rated: false,
        // track_bribe: false,
        // racer_bribe: false,
        // hunt: false,
        racer: random_racer,
        track: random_track,
        conditions: {
            laps: laps,
            nu: nu,
            skips: skips,
            mirror: mirror,
            backwards: backwards,
        },
        hunt_bonus: 0,
    }
    if (type == 'private') {
        challenge.player = { member: member_id, name, avatar, user }
        challenge.channel = interaction.channelId
        challenge.guild = interaction.guildId
    } else if (type == 'cotd') {
        challenge.day = exports.easternTime().dayOfYear()
    } else if (type == 'cotm') {
        challenge.month = exports.easternTime().month()
    }

    challenge = exports.getSponsors(challenge, db)

    return challenge
}

//A sponsorship's key: the exact single-track setup it covers. Multi-track challenges can't be
//sponsored, so they have none.
exports.deedId = function (challenge) {
    if (!challenge || Array.isArray(challenge.track) || !challenge.conditions) {
        return null
    }
    const c = challenge.conditions
    return [challenge.track, challenge.racer, c.laps, c.nu ? 1 : 0, c.mirror ? 1 : 0, c.skips ? 1 : 0, c.backwards ? 1 : 0].join('_')
}

//A setup in words -- "Anakin Skywalker · Boonta Training Course · 3 laps · mirrored" -- for places
//that name a sponsorship rather than pose it as a challenge
exports.setupName = function (setup) {
    const c = setup?.conditions ?? {}
    return [
        racers[setup?.racer]?.name ?? 'Unknown racer',
        tracks[setup?.track]?.name ?? 'Unknown track',
        `${c.laps ?? 3} lap${c.laps == 1 ? '' : 's'}`,
        c.nu ? 'no upgrades' : null,
        c.skips ? 'skips' : null,
        c.mirror ? 'mirrored' : null,
        c.backwards ? 'backwards' : null
    ].filter(Boolean).join(' · ')
}

//A syndicate is a player's sponsoring body. Until someone names theirs it goes by this.
exports.defaultSyndicateName = function (player_name, db, except_user_key = null) {
    //a name too long for "'s Syndicate" goes by the name alone, rather than a chopped-off suffix
    const player = player_name ?? 'Someone'
    const base = `${player}'s Syndicate`.length <= 32 ? `${player}'s Syndicate` : player.slice(0, 32)
    let name = base, n = 2
    while (exports.syndicateNameTaken(db, name, except_user_key)) {
        name = `${base.slice(0, 29)} ${n++}`
    }
    return name
}

exports.syndicateNameTaken = function (db, name, except_user_key = null) {
    const wanted = String(name).trim().toLowerCase()
    return Object.entries(db.user ?? {}).some(([key, u]) => key !== except_user_key && u?.random?.syndicate?.name?.trim().toLowerCase() == wanted)
}

//The syndicate a member sponsors through, for display: their own if they've founded one, and
//otherwise their name, so a sponsorship made before syndicates existed still reads right. The name
//is escaped: it's printed in bold on cards, and a player's * _ ` or || would break the line.
exports.syndicateOf = function (db, member_id) {
    const u = Object.values(db.user ?? {}).find(u => u?.discordID == member_id)
    const s = u?.random?.syndicate
    return s?.name ? { name: escapeMarkdown(s.name), emoji: s.emoji || '📢', founded: true } : { name: escapeMarkdown(u?.name ?? 'Unknown sponsor'), emoji: '📢', founded: false }
}

//Each member's best time on each setup, keyed deedId -> member -> time. Built once per version of
//the times table: the listener swaps in a new object on every change, so the cache follows it.
const bestTimesCache = new WeakMap()
exports.bestTimesByDeed = function (times) {
    if (!times || typeof times !== 'object') {
        return {}
    }
    let index = bestTimesCache.get(times)
    if (!index) {
        index = {}
        Object.values(times).forEach(t => {
            const id = t?.conditions ? exports.deedId(t) : null
            const time = Number(t?.time)
            if (!id || t.user == null || !(time > 0)) {
                return
            }
            const best = index[id] = index[id] ?? {}
            const user = String(t.user)
            if (!(best[user] <= time)) {
                best[user] = time
            }
        })
        bestTimesCache.set(times, index)
    }
    return index
}

//The controller: whoever has invested the most in the setup; a tie goes to the faster time on it.
exports.leadSponsor = function (db, setup) {
    const id = exports.deedId(setup)
    const stakes = db.ch.deeds?.[id]?.stakes ?? {}
    const most = Math.max(0, ...Object.values(stakes).map(Number))
    const tied = Object.keys(stakes).filter(m => Number(stakes[m]) == most && most > 0)
    if (tied.length < 2) {
        return tied[0] ?? null
    }
    const best = exports.bestTimesByDeed(db.ch.times)[id] ?? {}
    const fastest = tied.filter(m => best[m] > 0).sort((a, b) => best[a] - best[b])[0]
    return fastest ?? tied[0]
}

//The Ace: the investor with the fastest time on the setup, or null if none of them has raced it. A
//tie goes to the bigger investment. Its time is the sponsor time racers chase, always a real run.
exports.aceOf = function (db, setup) {
    const id = exports.deedId(setup)
    const stakes = db.ch.deeds?.[id]?.stakes ?? {}
    const best = exports.bestTimesByDeed(db.ch.times)[id] ?? {}
    const member = Object.keys(stakes)
        .filter(m => Number(stakes[m]) > 0 && best[m] > 0)
        .sort((a, b) => best[a] - best[b] || Number(stakes[b]) - Number(stakes[a]))[0]
    return member ? { member, time: best[member] } : null
}

//A sponsor payout, on the ledger: what each syndicate earned from which setup and when
exports.recordLedger = function ({ database, current_challenge, challenge_id, kind, racer, shares }) {
    const paid = (shares ?? []).filter(s => s.amount > 0)
    if (!paid.length) {
        return
    }
    database.ref('challenge/ledger').push({
        deed: exports.deedId(current_challenge),
        challenge: challenge_id ?? null,
        date: Date.now(),
        kind,
        racer: racer ?? null,
        amount: paid.reduce((sum, s) => sum + s.amount, 0),
        shares: Object.fromEntries(paid.map(s => [s.id, s.amount]))
    })
}

//The setup's investors, controller first and then by size. `weight` is each one's part of the
//investors' cut, and the weights add up to 1: the Ace takes sponsor_ace off the top, and the rest is
//split by what each invested, the Ace included. With no Ace it's all split by investment.
//Worked out from the setup actually raced, never from what was saved when the challenge was rolled:
//a bribe can move it off that setup, and the old one's sponsors were paid for a race that wasn't theirs.
exports.sponsorHolders = function ({ current_challenge, db } = {}) {
    const stakes = db.ch.deeds?.[exports.deedId(current_challenge)]?.stakes ?? {}
    const members = Object.keys(stakes).filter(m => Number(stakes[m]) > 0)
    if (!members.length) {
        return []
    }
    //the first account with that Discord id, as everywhere else
    const accounts = {}
    Object.entries(db.user ?? {}).forEach(([key, u]) => {
        if (stakes[u?.discordID] && !accounts[u.discordID] && u.random) {
            accounts[u.discordID] = key
        }
    })
    const lead = exports.leadSponsor(db, current_challenge)
    const ace = exports.aceOf(db, current_challenge)
    const holders = members.filter(m => accounts[m])
    const total = holders.reduce((sum, m) => sum + Number(stakes[m]), 0)
    const off_top = ace && accounts[ace.member] ? truguts.sponsor_ace : 0
    return holders
        .map(m => ({
            id: m,
            user: accounts[m],
            stake: Number(stakes[m]),
            controls: m == lead,
            ace: m == ace?.member,
            weight: (1 - off_top) * Number(stakes[m]) / total + (m == ace?.member ? off_top : 0)
        }))
        .sort((a, b) => b.controls - a.controls || b.stake - a.stake)
}

//The setup's investors, title and sponsor time, put on the challenge for its card. Rebuilt every
//time rather than kept from the roll, for the same reason.
exports.getSponsors = function (challenge, db) {
    challenge.sponsors = {}
    challenge.sponsor = {}
    const nameOf = user => db.user[user]?.random?.name ?? db.user[user]?.name ?? 'no name'
    //keyed by member id, which is what later writes address
    exports.sponsorHolders({ current_challenge: challenge, db }).forEach(h => {
        challenge.sponsors[h.id] = { member: h.id, user: h.user, name: nameOf(h.user), stake: h.stake, cut: h.weight, controls: h.controls, ace: h.ace, earnings: 0 }
    })
    const title = db.ch.deeds?.[exports.deedId(challenge)]?.title
    if (title) {
        challenge.sponsor.title = title
    }
    const ace = Object.values(challenge.sponsors).find(s => s.ace)
    if (ace) {
        challenge.sponsor = { ...challenge.sponsor, member: ace.member, name: ace.name, time: exports.aceOf(db, challenge).time, emoji: exports.syndicateOf(db, ace.member).emoji }
    }
    return challenge
}

//Split an amount across holders by weight so the shares sum to exactly the amount --
//sponsors are paid out of truguts that already exist, so rounding can't mint any
exports.splitByWeight = function (holders, amount) {
    const total_weight = holders.reduce((sum, h) => sum + h.weight, 0)
    if (!holders.length || !(amount > 0) || !(total_weight > 0)) {
        return []
    }
    const shares = holders.map(h => {
        const exact = amount * h.weight / total_weight
        return { ...h, amount: Math.floor(exact), remainder: exact - Math.floor(exact) }
    })
    let left = amount - shares.reduce((sum, s) => sum + s.amount, 0)
    shares.slice().sort((a, b) => b.remainder - a.remainder).forEach(s => {
        if (left > 0) {
            s.amount++
            left--
        }
    })
    return shares.filter(s => s.amount > 0).map(({ remainder, ...s }) => s)
}

//Sponsor rent: a flat sponsor_rent of what the player keeps, split among the setup's
//investors. It comes out of the player's winnings rather than on top of them, and a
//player who invested in the setup themself doesn't pay their own share -- nor the Ace's part,
//when the Ace is them. The daily is rent-free:
//most of the server races it, so its sponsors would collect from everyone. So are rookies:
//below sponsor_level a player's first brush with sponsorship shouldn't be a bill.
exports.sponsorRent = function ({ current_challenge, amount, member, user_profile, db } = {}) {
    const rookie = !user_profile?.progression || exports.playerLevel(user_profile.progression).level < truguts.sponsor_level
    if (current_challenge?.type == 'cotd' || rookie) {
        return { total: 0, shares: [] }
    }
    const holders = exports.sponsorHolders({ current_challenge, db })
    const others = holders.filter(h => String(h.id) !== String(member))
    const total_weight = holders.reduce((sum, h) => sum + h.weight, 0)
    const others_weight = others.reduce((sum, h) => sum + h.weight, 0)
    if (!others.length || !(amount > 0) || !(total_weight > 0)) {
        return { total: 0, shares: [] }
    }
    const total = Math.round(amount * truguts.sponsor_rent * others_weight / total_weight)
    return { total, shares: exports.splitByWeight(others, total).map(s => ({ ...s, pct: truguts.sponsor_rent * 100 * s.weight / total_weight })) }
}

//Who a finished run paid, as saved when it was submitted: the stakes and the Ace may have changed
//since, so it's never worked out again. Runs from before the shares were saved had one racer each on
//any card that shows a receipt, so that card's sponsor_earnings are that racer's shares.
exports.savedRentShares = function ({ current_challenge, member, kept } = {}) {
    const saved = current_challenge.earnings?.[member]?.rent_shares
    if (saved) {
        return Object.entries(saved).map(([id, s]) => ({ id, amount: Number(s.amount), pct: Number(s.pct) }))
    }
    return Object.entries(current_challenge.sponsor_earnings ?? {})
        .filter(([, amount]) => Number(amount) > 0)
        .map(([id, amount]) => ({ id, amount: Number(amount), pct: kept > 0 ? Number(amount) / kept * 100 : 0 }))
}

//a sponsor's cut as the card shows it: 10%, 5%, 3.3%
exports.cutText = pct => `${Number(Number(pct).toFixed(1))}%`

exports.getBounty = function (challenge, db) {
    if (!challenge.submissions) {
        Object.keys(db.ch.bounties).forEach(key => {
            challenge.bounties = []
            let bounty = db.ch.bounties[key]
            if (challenge.type == 'private' && challenge.track == bounty.track && challenge.racer == bounty.racer && (bounty.type == 'botd' || (bounty.player?.member == challenge.player?.member))) {
                if ((bounty.type == 'botd' && Date.now() - 1000 * 60 * 60 * 24 < bounty.created) || (bounty.type == 'private' && Date.now() - 1000 * 60 * 60 < bounty.created)) {
                    if (!bounty.completed) {
                        challenge.bounties.push({ daily: bounty.type == 'botd', bonus: bounty.bonus ?? "", url: challenge.url ?? "", key })
                    }
                }
            } else {
                challenge.bounties = []
            }
        })
    }
    return challenge
}

exports.expiredEmbed = function () {
    const holdUp = new EmbedBuilder()
        .setTitle("<:WhyNobodyBuy:589481340957753363> Expired Challenge")
        .setDescription("Sorry, this challenge is no longer available.")
    return holdUp
}

exports.isActive = function (current_challenge, user_profile) {
    if (current_challenge.rescue) {
        return true
    }
    let intime = Date.now() - (current_challenge.type == 'private' && user_profile?.effects?.extended_timer ? 30 : 15) * 60 * 1000 < current_challenge.created
    let intime_day = Date.now() - 24 * 60 * 60 * 1000 < current_challenge.created
    let intime_month = exports.easternTime().month() == moment(current_challenge.created).tz('America/New_York').month()
    return ((current_challenge.type == 'abandoned' && !current_challenge.submissions) ||
        (['open', 'cotd'].includes(current_challenge.type) && intime_day) ||
        (current_challenge.type == 'cotm') && intime_month ||
        (current_challenge.type == 'multiplayer' && intime) ||
        (current_challenge.type == 'private' && intime)) &&
        (!current_challenge.completed && !current_challenge.rerolled)
}

const condition_names = { nu: 'No Upgrades', skips: 'Skips', mirror: 'Mirror', backwards: 'Backwards', laps: 'Laps' }

//which conditions were bought on this challenge. condition_bribe holds the list of
//changed keys, but older challenges may carry a bare `true`
exports.bribedConditions = function (current_challenge) {
    const bribe = current_challenge?.condition_bribe
    if (!bribe || typeof bribe !== 'object') {
        return []
    }
    return Object.values(bribe)
}

exports.generateChallengeTitle = function (current_challenge) {
    //a bought condition gets the same moneybag the bought racer and track do
    const bought = exports.bribedConditions(current_challenge)
    //the literal emoji, not the :moneybag: shorthand the racer and track use: those
    //replace a longer custom emoji, while these are pure additions to a title capped
    //at 255 characters. Both render the same in Discord.
    const paid = k => bought.includes(k) ? '💰 ' : ''
    let nutext = current_challenge.conditions.nu ? " with " + paid('nu') + "**NO UPGRADES**" : ""
    let skipstext = current_challenge.conditions.skips ? " with " + paid('skips') + "**SKIPS**" : ""
    let laptext = current_challenge.conditions.laps !== 3 ? " for " + paid('laps') + "**" + current_challenge.conditions.laps + " Lap" + (current_challenge.conditions.laps > 1 ? "s" : "") + "**" : ""
    let mirrortext = current_challenge.conditions.mirror && current_challenge.conditions.backwards ? ", " + (paid('mirror') || paid('backwards')) + "**MIRRORED and BACKWARDS!**" : (current_challenge.conditions.mirror ? ", " + paid('mirror') + "**MIRRORED!**" : "")
    let backwardstext = current_challenge.conditions.backwards && !current_challenge.conditions.mirror ? ", " + paid('backwards') + "**BACKWARDS!**" : ""
    let bribed_racer = current_challenge.racer_bribe ? "*" : ""
    let bribed_track = current_challenge.track_bribe ? "*" : ""
    let prefix = current_challenge.bounties && current_challenge.bounties.length ? ":dart: Challenge Bounty\n" : ""
    let racer_flag = current_challenge.racer_bribe ? ":moneybag:" : racers[current_challenge.racer]?.flag
    let track_flag = current_challenge.track_bribe ? ":moneybag:" : planets[tracks[current_challenge.track]?.planet]?.emoji
    let status = current_challenge.rerolled ? ":arrows_counterclockwise: Rerolled: " : current_challenge.completed ? ":white_check_mark: Completed: " : ''
    let sponsortitle = current_challenge.sponsor?.title ? `*"${current_challenge.sponsor?.title}"*\n` : ""
    let title = sponsortitle + status + prefix + (current_challenge.rerolled ? "~~" : "") + "Race as **" + bribed_racer + racer_flag + " " + racers[current_challenge.racer].name + bribed_racer + "**" + nutext + " on **" + bribed_track + track_flag + " " + tracks[current_challenge.track]?.name + bribed_track + "**" + laptext + skipstext + mirrortext + backwardstext + (current_challenge.rerolled ? "~~" : "")
    if (current_challenge.type == 'cotm') {
        title = Object.values(emojimap)[Math.floor(Math.random() * Object.values(emojimap).length)] + " Multi-track Challenge: Race as **" + racer_flag + " " + racers[current_challenge.racer].name + "**" + nutext + laptext + skipstext + mirrortext + backwardstext
    }
    return title.slice(0, 255)
}

exports.generateChallengeDescription = function ({ current_challenge, db, user_profile }) {
    let desc = ''
    let extended = user_profile?.effects?.extended_timer ? 30 : 15
    let duration = current_challenge.type == 'private' ? 1000 * 60 * extended : ['abandoned', 'multiplayer', 'private'].includes(current_challenge.type) ? 1000 * 60 * 15 : current_challenge.type == 'cotm' ? 1000 * 60 * 60 * 24 * exports.easternTime().daysInMonth() : 1000 * 60 * 60 * 24
    let expiration = ''
    if (current_challenge.type !== 'abandoned') {
        expiration = "Expires <t:" + Math.round((current_challenge.created + duration) / 1000) + ":R>"
    }

    desc = [exports.getFeedbackTally(db, current_challenge), (!current_challenge.completed && !current_challenge.rerolled ? expiration : ''), (current_challenge.predictions && !current_challenge.completed ? exports.getPredictors(current_challenge) : "")].filter(d => ![null, undefined, ''].includes(d)).join(" | ")
    const opening = openingLine(current_challenge)
    if (opening) {
        desc = opening + (desc ? "\n" + desc : "")
    }
    const sponsor_lines = exports.getSponsorsString(current_challenge, db)
    if (sponsor_lines) {
        desc += (desc ? "\n" : "") + sponsor_lines
    }

    let formercotd = Object.values(db.ch.challenges).filter(challenge => challenge.created < current_challenge.created && challenge.type == 'cotd').map((c, i) => { return { index: i, ...c } }).filter(c => exports.matchingChallenge(c, current_challenge)) ?? null
    if (formercotd.length) {
        desc += `\n Former :game_die: *Random Challenge of the Day*\n${formercotd.map(c => `[#${c.index}](<${c.url}>)`).join(", ")}`
    }

    if (current_challenge.conditions.backwards) {
        desc += '\n [Backwards tracks mod](https://www.speedrun.com/resourceasset/1aada)'
    }

    if (current_challenge.type == 'cotm') {
        desc += `\nComplete the following tracks in any order, back-to-back as in an RTA setting. Submit your total in-game time (IGT).\n\n${current_challenge.track.map(track => planets[tracks[track].planet].emoji + " **" + tracks[track].name + "**").join("\n")}`
    }

    let crossout = ''
    if (current_challenge.bounties && current_challenge.bounties.length) {
        if (!current_challenge.completed) {
            let total_bonus = 0
            let daily = false
            Object.values(current_challenge.bounties).forEach(b => {
                total_bonus += b.bonus
                if (b.daily) {
                    daily = true
                }
            })
            desc += "\nYou found " + (daily ? 'the Daily' : "a") + " Challenge Bounty! Complete the challenge to earn a " + '`📀' + number_with_commas(total_bonus) + "` reward"
        }

        if (current_challenge.refunded) {
            crossout = '~~'
        }
    }
    //every bribe on this challenge reads as one line, because it was one transaction and
    //because the verdict rolled against it has to sit directly underneath to look linked
    const bribed = []
    if (current_challenge.racer_bribe) {
        bribed.push('Racer')
    }
    if (current_challenge.track_bribe) {
        bribed.push('Track')
    }
    const bought_conditions = exports.bribedConditions(current_challenge)
    if (current_challenge.condition_bribe) {
        bribed.push(...(bought_conditions.length ? bought_conditions.map(k => condition_names[k] ?? k) : ['Conditions']))
    }
    if (bribed.length) {
        //what the player was actually charged, which list price no longer tells you: a
        //citizen or smuggler pays nothing, and Short Count and The Fine add to it. Older
        //challenges never recorded it, so those fall back to the old list-price sum.
        const listed = (current_challenge.racer_bribe ? truguts.bribe_racer : 0)
            + (current_challenge.track_bribe ? truguts.bribe_track : 0)
            + (current_challenge.condition_bribe ? Math.max(bought_conditions.length, 1) * truguts.bribe_track : 0)
        const paid = Number.isFinite(current_challenge.bribe_cost) ? current_challenge.bribe_cost : listed
        const charge = paid > 0 ? "`-📀" + number_with_commas(paid) + "`" : "`free`"
        desc += crossout + "\n💰 (" + bribed.join(", ") + ") " + charge + crossout
    }
    //the verdict goes under the receipt it belongs to. With no bribe line above it this is
    //a challenge rerolled into after fleeing one, which stands on its own.
    const heat_note = exports.penaltyLine(current_challenge)
    if (heat_note) {
        desc += "\n" + heat_note
    }
    return desc
}

exports.getPredictors = function (current_challenge) {
    return current_challenge.predictions ? "🔮 " + Object.values(current_challenge.predictions).map(p => p.name).join(", ") : ""
}

//The card's sponsor lines: who controls this setup, then who else backs it, each with its cut of
//what racers win here and ⏱️ on the Ace. The daily pays no sponsors, so there they're struck through.
exports.getSponsorsString = function (current_challenge, db) {
    const daily = current_challenge.type == 'cotd'
    return exports.sponsorHolders({ current_challenge, db })
        .map(h => {
            const syn = exports.syndicateOf(db, h.id)
            const line = `${h.controls ? 'Controlled' : 'Backed'} by ${syn.emoji} **${syn.name}**${h.ace ? ' ⏱️' : ''} (${exports.cutText(truguts.sponsor_rent * 100 * h.weight)})`
            return daily ? `~~${line}~~` : line
        })
        .join('\n')
}

exports.predictionScore = function (predicted_time, actual_time) {

    let diff = Number(predicted_time) - Number(actual_time)
    let score = 0
    if (diff >= 0) {
        score = Math.round(truguts.prediction_max * (1 - (0.1 * 33.33) / (0.1 * 33.33 + 5)) ** diff)
    }
    return score
}

exports.matchingChallenge = function (challenge1, challenge2) {
    if (Array.isArray(challenge1.track) && Array.isArray(challenge2.track)) {
        if (challenge1.track.length !== challenge2.track.length) {
            return false;
        }

        // Sort both arrays in ascending order
        const sortedArr1 = challenge1.track.slice().sort((a, b) => a - b);
        const sortedArr2 = challenge2.track.slice().sort((a, b) => a - b);

        // Compare the sorted arrays element by element
        for (let i = 0; i < sortedArr1.length; i++) {
            if (sortedArr1[i] !== sortedArr2[i]) {
                return false;
            }
        }

        return challenge1.racer == challenge2.racer &&
            challenge1.conditions.laps == challenge2.conditions.laps &&
            challenge1.conditions.mirror == challenge2.conditions.mirror &&
            challenge1.conditions.nu == challenge2.conditions.nu &&
            challenge1.conditions.skips == challenge2.conditions.skips
        // && challenge1.conditions.backwards == challenge2.conditions.backwards
    } else if (!Array.isArray(challenge1.track) && !Array.isArray(challenge2.track)) {
        return challenge1.track == challenge2.track &&
            challenge1.racer == challenge2.racer &&
            challenge1.conditions.laps == challenge2.conditions.laps &&
            challenge1.conditions.mirror == challenge2.conditions.mirror &&
            challenge1.conditions.nu == challenge2.conditions.nu &&
            challenge1.conditions.skips == challenge2.conditions.skips &&
            challenge1.conditions.backwards == challenge2.conditions.backwards
    } else {
        return false
    }

}

exports.getFeedbackTally = function (db, current_challenge) {
    //tally likes and dislikes
    let like = 0, dislike = 0
    Object.keys(db.ch.feedback).forEach(key => {
        if (exports.matchingChallenge(db.ch.feedback[key], current_challenge)) {
            if (db.ch.feedback[key].feedback == "👍") {
                like++
            } else if (db.ch.feedback[key].feedback == "👎") {
                dislike++
            }
        }
    })
    return (like ? "`👍" + like + "` " : "") + (dislike ? "`👎" + dislike + "` " : "")
}

exports.goalTimeList = function (current_challenge, user_profile, best) {
    //calculate goal time
    let goals = [0, 0, 0, 0, 0]
    if (current_challenge.type == 'cotm') {
        current_challenge.track.forEach(t => {
            let tgoals = exports.getGoalTimes(
                {
                    track: t,
                    racer: current_challenge.racer,
                    skips: current_challenge.conditions.skips,
                    nu: current_challenge.conditions.nu,
                    laps: current_challenge.conditions.laps,
                    backwards: current_challenge.conditions.backwards,
                    best: best?.filter(b => b.date !== current_challenge.created)
                })
            for (let i = 0; i < 5; i++) {
                goals[i] += tgoals[i]
            }
        })
    } else {
        goals = exports.getGoalTimes(
            {
                track: current_challenge.track,
                racer: current_challenge.racer,
                skips: current_challenge.conditions.skips,
                nu: current_challenge.conditions.nu,
                laps: current_challenge.conditions.laps,
                backwards: current_challenge.conditions.backwards,
                best: best?.filter(b => b.date !== current_challenge.created)
            })
    }

    let goal_earnings = []
    for (let i = 0; i < 4; i++) {
        let earning = current_challenge.type == 'cotm' ? current_challenge.track.map(t => circuits[tracks[t].circuit].winnings[1][i]).reduce((a, b) => a + b) :
            Math.round(circuits[tracks[current_challenge.track].circuit].winnings[current_challenge.type == 'private' ? user_profile?.settings?.winnings : 1][i] * (current_challenge.type == 'abandoned' ? (user_profile.effects?.always_move ? 1 : truguts.abandoned) : 1))
        goal_earnings.push(earning)
    }
    goal_earnings.push(0)
    let goalTimes = ''
    let level = current_challenge.type == 'private' ? user_profile.progression ? exports.convertLevel(user_profile.progression[current_challenge.racer]) : null : null
    let levelup = null
    if (level) {
        levelup = level.nextlevel - level.sublevel
    }
    for (let i = 0; i < 5; i++) {
        goalTimes += goal_symbols[i] + " " + time_fix(goals[i]) + (goal_earnings[i] ? "  `+📀" + number_with_commas(goal_earnings[i]) + "`" : '') + (level ? (5 - i) >= levelup ? '<a:guidearrow:891128437354401842>' : '' : '') + "\n"
    }
    return { list: goalTimes, times: goals, earnings: goal_earnings }
}

exports.predictionAchievement = function (db, member) {
    let count = 0
    Object.values(db.ch.challenges).forEach(challenge => {
        if (challenge.type == 'private' && challenge.submissions && challenge.predictions?.[member]) {

            let submitted_time = Number(Object.values(challenge.submissions)[0].time)
            let predicted_time = Number(challenge.predictions?.[member]?.time)
            let diff = predicted_time - submitted_time

            if (diff <= 1 && diff >= 0) {
                count++
            }
        }
    })
    return count
}

//how many challenges a member controls
exports.sponsorAchievement = function (db, member) {
    return Object.values(db.ch.deeds ?? {}).filter(d => exports.leadSponsor(db, d) == String(member)).length
}

//Bankroller Clan, once a member controls enough challenges: by investing
exports.awardBankroller = function ({ interaction, db, member_id, user_profile, profile_ref, name, avatar } = {}) {
    const clan = achievement_data.bankroller_clan
    if (exports.sponsorAchievement(db, member_id) < clan.limit) {
        return
    }
    if (interaction.guildId == swe1r_guild && !interaction.member.roles.cache.some(r => r.id === clan.role)) {
        interaction.member.roles.add(clan.role).catch(error => console.log(error))
    }
    if (!user_profile?.achievements?.bankroller_clan) {
        //investing works from a DM too, where there's no channel to post in
        if (interaction.guildId) {
            postMessage(interaction.client, interaction.channelId, { embeds: [exports.achievementEmbed(name, avatar, clan, interaction.guildId)] })
        }
        profile_ref.child('achievements').child('bankroller_clan').set(true)
    }
}

exports.bountyAchievement = function (db, member) {
    let count = 0
    Object.values(db.ch.bounties).forEach(bounty => {
        if (bounty.player?.member == member && bounty.completed) {
            count++
        }
    })
    return count
}

//The sponsor time is the Ace's own run, so the board marks that run with its syndicate's
//emoji rather than listing the time twice. (⏱️ is only for the sponsor lines, beside the syndicate's name.) Only the first matching row is marked.
exports.sponsorMark = function (current_challenge, run, marked) {
    const sponsor = current_challenge.sponsor
    if (marked.done || !sponsor?.time || String(run.user) != String(sponsor.member) || Number(run.time) != Number(sponsor.time)) {
        return ''
    }
    marked.done = true
    return ` ${sponsor.emoji ?? '📢'}`
}

exports.generateLeaderboard = function ({ best, member, current_challenge, db, user_profile } = {}) {
    const leader = exports.leaderTime(best)
    const gap = (time) => exports.timeGap({ time, leader, show: exports.showsSetting(user_profile, 'timediff') })
    if (!best.length) {
        return firstLine({ db, current_challenge })
    }
    let pos = ["<:P1:671601240228233216> ", "<:P2:671601321257992204> ", "<:P3:671601364794605570> ", "4th ", "5th ", "6th ", "7th ", "8th ", "9th ", "10th "]
    let leaderboard = []
    let already = []
    const marked = { done: false }

    function getUserName(id) {
        let user = Object.values(db.user).find(u => u.discordID == id)
        return user?.random?.name ?? user?.name ?? 'no name'
    }

    let submission = current_challenge.submissions && current_challenge.type == 'private' ? current_challenge.submissions[current_challenge.player.member].time : null
    //runs
    best.forEach(run => {
        if (!already.includes(run.user) || (run.user == member && current_challenge.type == 'private') || run.date == current_challenge.created) {
            let bold = (run.user == member && current_challenge.type == 'private') || run.date == current_challenge.created
            let name = bold ? `<@${run.user}>` : ` ${getUserName(run?.user)}`
            let time = (run.proof ? `[${time_fix(run.time)}](<${run.proof}>)` : time_fix(run.time)) + exports.sponsorMark(current_challenge, run, marked)
            let platform = console_emojis[run.platform] ? ` ${console_emojis[run.platform]}` : ''
            let notes = run.notes ?? ""
            let record = run.date == current_challenge.created ? " <a:newrecord:672640831882133524>" : ""
            let earnings = !['private', 'abandoned'].includes(current_challenge.type) && current_challenge?.earnings?.[run.user] ? " `+📀" + number_with_commas(current_challenge.earnings?.[run.user]?.truguts_earned) + "`" : ""
            leaderboard.push(
                {
                    time: run.time,
                    string: [pos[0], name, time, gap(run.time), platform, notes, record, earnings].filter(e => e).join(" ")
                }
            )
            if (run.user) {
                already.push(run.user)
            }
            pos.splice(0, 1)
            if (pos.length == 0) {
                i = best.length
            }
        }
    })

    //predictions
    if (current_challenge.completed && current_challenge.predictions) {
        Object.values(current_challenge.predictions).forEach(p => {
            leaderboard.push({
                time: p.time,
                string: `🔮 *${time_fix(p.time)} ${p.name}* +📀 ${exports.predictionScore(p.time, submission)}`
            })
        })
    }

    //the sponsor time, only when the Ace's run isn't on the board to carry the emoji
    if (current_challenge.sponsor?.time && !marked.done) {
        leaderboard.push({
            time: current_challenge.sponsor.time,
            string: `${current_challenge.sponsor.emoji ?? '📢'} ${current_challenge.sponsor.name} ${time_fix(current_challenge.sponsor.time)}`
        })
    }

    //goal times
    if (current_challenge.completed && current_challenge.type == 'private') {
        let times = exports.getGoalTimes({
            track: current_challenge.track,
            racer: current_challenge.racer,
            skips: current_challenge.conditions.skips,
            nu: current_challenge.conditions.nu,
            laps: current_challenge.conditions.laps,
            backwards: current_challenge.conditions.backwards,
            best: best.filter(b => b.date !== current_challenge.created)
        })
        times.forEach((time, i) => {
            leaderboard.push({
                time: time,
                string: `${goal_symbols[i]} ${time_fix(time)}`
            })
        })
    }

    return leaderboard.sort((a, b) => a.time - b.time).map(r => r.string).join("\n")


}

exports.achievementProgress = function ({ db, player } = {}) {
    let achievements = { ...achievement_data }

    Object.keys(achievements).forEach(key => {
        achievements[key].count = 0
        achievements[key].collection = {}
        achievements[key].array = []
        achievements[key].missing = []
    })

    function updateProgress(challenge) {
        achievements.galaxy_famous.collection[String(challenge.track)] = 1
        achievements.pod_champ.collection[String(challenge.racer)] = 1
        if (challenge.conditions.skips) {
            achievements.light_skipper.collection[String(challenge.track)] = 1
        }
        if (challenge.conditions.nu) {
            achievements.slow_steady.collection[String(challenge.racer)] = 1
        }
        if (challenge.conditions.mirror) {
            achievements.mirror_dimension.collection[String(challenge.track)] = 1
        }
        if (challenge.conditions.backwards) {
            achievements.backwards_compatible.collection[String(challenge.track)] = 1
        }
        if (challenge.conditions.laps !== 3) {
            achievements.lap_god.count += Number(challenge.conditions.laps)
        }
        if (challenge.racer == tracks[String(challenge.track)].favorite) {
            achievements.crowd_favorite.collection[String(challenge.track)] = 1
        }
        achievements.true_jedi.collection[String(challenge.track + " " + challenge.racer)] = 1
    }

    Object.values(db.ch.times).forEach(challenge => {
        if (challenge.user == player) { //get achievement progress
            if (Array.isArray(challenge.track)) {
                challenge.track.forEach(t => {
                    updateProgress({ ...challenge, track: t })
                })
            } else {
                updateProgress(challenge)
            }
        }
    })

    Object.keys(achievements).forEach(key => {
        if (!achievements[key].count) {
            achievements[key].count = Object.values(achievements[key].collection).length
        }
    })

    achievements.bounty_hunter.count = exports.bountyAchievement(db, player)
    achievements.bankroller_clan.count = exports.sponsorAchievement(db, player)
    //it used to count sponsorships bought; whoever earned it that way keeps it
    if (Object.values(db.user).find(u => u.discordID == player)?.random?.achievements?.bankroller_clan) {
        achievements.bankroller_clan.count = Math.max(achievements.bankroller_clan.count, achievements.bankroller_clan.limit)
    }
    achievements.force_sight.count = exports.predictionAchievement(db, player)
    //challenge truguts live on the user's random profile, not the top-level user
    let user_profile = Object.values(db.user).find(u => u.discordID == player)?.random
    achievements.big_time_swindler.count = (Number(user_profile?.truguts_earned) || 0) + (Number(user_profile?.truguts_spent) || 0)

    return achievements
}

exports.challengeAchievementProgress = function ({ client, current_challenge, user_profile, profile_ref, achievements, name, avatar, member } = {}) {
    let achievement_message_array = []
    if (Object.keys(achievements.galaxy_famous.collection).length < achievements.galaxy_famous.limit && !achievements.galaxy_famous.collection[current_challenge.track]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.galaxy_famous.role + ">" : achievements.galaxy_famous.name,
            count: Object.keys(achievements.galaxy_famous.collection).length,
            limit: achievements.galaxy_famous.limit
        })
    }
    if (Object.keys(achievements.pod_champ.collection).length < achievements.pod_champ.limit && !achievements.pod_champ.collection[current_challenge.racer]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.pod_champ.role + ">" : achievements.pod_champ.name,
            count: Object.keys(achievements.pod_champ.collection).length,
            limit: achievements.pod_champ.limit
        })
    }
    if (Object.keys(achievements.light_skipper.collection).length < achievements.light_skipper.limit && current_challenge.conditions.skips && !achievements.light_skipper.collection[current_challenge.track]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.light_skipper.role + ">" : achievements.light_skipper.name,
            count: Object.keys(achievements.light_skipper.collection).length,
            limit: achievements.light_skipper.limit
        })
    }
    if (Object.keys(achievements.slow_steady.collection).length < achievements.slow_steady.limit && current_challenge.conditions.nu && !achievements.slow_steady.collection[current_challenge.racer]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.slow_steady.role + ">" : achievements.slow_steady.name,
            count: Object.keys(achievements.slow_steady.collection).length,
            limit: achievements.slow_steady.limit
        })
    }
    if (Object.keys(achievements.mirror_dimension.collection).length < achievements.mirror_dimension.limit && current_challenge.conditions.mirror && !achievements.mirror_dimension.collection[current_challenge.track]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.mirror_dimension.role + ">" : achievements.mirror_dimension.name,
            count: Object.keys(achievements.mirror_dimension.collection).length,
            limit: achievements.mirror_dimension.limit
        })
    }
    if (achievements.lap_god.count < achievements.lap_god.limit && current_challenge.conditions.laps !== 3) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.lap_god.role + ">" : achievements.lap_god.name,
            count: achievements.lap_god.count,
            limit: achievements.lap_god.limit
        })
    }
    if (Object.keys(achievements.backwards_compatible.collection).length < achievements.backwards_compatible.limit && current_challenge.conditions.backwards && !achievements.backwards_compatible.collection[current_challenge.track]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.backwards_compatible.role + ">" : achievements.backwards_compatible.name,
            count: Object.keys(achievements.backwards_compatible.collection).length,
            limit: achievements.backwards_compatible.limit
        })
    }
    if (Object.keys(achievements.crowd_favorite.collection).length < achievements.crowd_favorite.limit && current_challenge.racer == tracks[current_challenge.track].favorite && !achievements.crowd_favorite.collection[current_challenge.track]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.crowd_favorite.role + ">" : achievements.crowd_favorite.name,
            count: Object.keys(achievements.crowd_favorite.collection).length,
            limit: achievements.crowd_favorite.limit
        })
    }
    if (Object.keys(achievements.true_jedi.collection).length < achievements.true_jedi.limit && !achievements.true_jedi.collection[current_challenge.track + " " + current_challenge.racer]) {
        achievement_message_array.push({
            name: current_challenge.guild == swe1r_guild ? "<@&" + achievements.true_jedi.role + ">" : achievements.true_jedi.name,
            count: Object.keys(achievements.true_jedi.collection).length,
            limit: achievements.true_jedi.limit
        })
    }
    let achievement_progress = ''
    achievement_message_array.forEach((ach, index) => {
        achievement_progress += "**" + (current_challenge.guild == swe1r_guild ? "" : "🏆 ") + ach.name + "** `" + ach.count + "/" + ach.limit + "` " + (index !== achievement_message_array.length - 1 ? "○ " : "")
    })
    exports.awardAchievements({ current_challenge, client, achievements, user_profile, profile_ref, name, avatar, member })
    return achievement_progress
}

exports.challengeColor = function (current_challenge) {
    //color conditions
    let color = current_challenge.type == 'cotm' ? '#00FF00' : planets[tracks[current_challenge.track].planet].color

    if (current_challenge.rerolled) {
        color = "3B88C3"
    } else if (current_challenge.completed) {
        color = "77B255"
    } else if (current_challenge.type == 'abandoned') {
        color = "4d4d4d"
    }
    return color
}

exports.awardAchievements = function ({ client, achievements, current_challenge, user_profile, profile_ref, name, avatar, member } = {}) {
    Object.keys(achievements).forEach(key => {
        if (Object.keys(achievements[key].collection).length >= achievements[key].limit || achievements[key].count >= achievements[key].limit) { //if player has met condition for achievement
            if (current_challenge.guild == swe1r_guild) {
                let cmember = client.guilds.cache.get(current_challenge.guild).members.cache.get(member)
                if (!cmember.roles.cache.some(r => r.id === achievements[key].role)) { //award role
                    cmember.roles.add(achievements[key].role).catch(error => console.log(error))
                }
            }
            if (!user_profile.achievements?.[key]) { //send congrats
                profile_ref.child("achievements").child(key).set(true)
                postMessage(client, current_challenge.channel, { embeds: [exports.achievementEmbed(name, avatar, achievements[key], current_challenge.guild)] })
            }
        }
    })
}

exports.achievementEmbed = function (name, avatar, achievement, guild) {
    const congratsEmbed = new EmbedBuilder()
        .setAuthor({ name: name + " got an achievement!", iconURL: avatar })
        .setDescription(achievement.description)
        .setColor("FFB900")
        .setTitle("**:trophy: " + achievement.name + "**")
    if (guild == swe1r_guild) {
        congratsEmbed.setDescription("**<@&" + achievement.role + ">** - " + achievement.description)
    }
    return congratsEmbed
}

exports.goalTimeRank = function ({ submitted_time, goals }) {
    return goals.times.filter(g => Number(submitted_time.time) - Number(g) > 0).length
}

//Right-align the amount column of a receipt, like the stock market's trade
//confirmations. Each line leads with a `code span` holding the amount (optionally
//wrapped in ** for totals); pad those to a common width so the figures line up.
//Widths are measured in code points so the 📀 glyph counts as one character.
exports.alignReceipt = function (text) {
    const leading = /^(\*\*)?`([^`]*)`/
    const cellWidth = l => {
        const m = l.match(leading)
        return m ? Array.from(m[2]).length : -1
    }
    const lines = String(text ?? '').split('\n')
    const width = Math.max(-1, ...lines.map(cellWidth))
    if (width < 0) {
        return text
    }
    return lines.map(l => {
        const m = l.match(leading)
        if (!m) {
            return l
        }
        const pad = ' '.repeat(Math.max(0, width - Array.from(m[2]).length))
        return l.replace(leading, `${m[1] ?? ''}\`${pad}${m[2]}\``)
    }).join('\n')
}

//Fit text into an embed field (Discord's hard limit is 1024). Progress bars are
//built from custom emoji, so a naive slice can cut a <:Name:id> token in half and
//dump the raw text into the message -- drop whole trailing lines instead.
exports.fitField = function (text, max = 1024) {
    const s = String(text ?? '')
    if (s.length <= max) {
        return s
    }
    const lines = s.split('\n')
    while (lines.length > 1 && lines.join('\n').length > max) {
        lines.pop()
    }
    const fitted = lines.join('\n')
    return fitted.length <= max ? fitted : fitted.slice(0, max)
}

//Whether a player currently holds a role. Prefers discord.js' member cache, which
//is live; db.user[..].discord.roles is only rewritten by auto/update_users at boot,
//so it can't see a role equipped during this session.
exports.hasRole = function ({ client, db, guild, member, role } = {}) {
    if (!role || !member) {
        return false
    }
    const cached = client?.guilds?.cache?.get(guild)?.members?.cache?.get(member)
    if (cached) {
        return cached.roles.cache.has(role)
    }
    return Object.values(Object.values(db?.user ?? {}).find(u => u.discordID == member)?.discord?.roles ?? {}).includes(role)
}

//no_rival suppresses the Bitter Rivalry bonus. It's set only on the nested call
//that prices the rival's own run -- without it two players who rival each other
//and both hold the collection would recurse into each other's receipt forever.
//settle is set only by the call that actually pays: it prices sponsor rent from the
//sponsors as they stand now. Every other call reads the rent that payout recorded,
//since the sponsor list is rebuilt on every render and a receipt has to show what was
//charged -- not what today's sponsors would charge, and nothing on a challenge settled
//before rent existed.
exports.challengeWinnings = function ({ current_challenge, submitted_time, user_profile, best, goals, member, no_rival, perks, client, settle } = {}) {
    //citizenship prices earnings now, so resolve it if the caller didn't. submit.js
    //passes the version built from the interaction's own member list, which is the
    //freshest there is; this fallback reads the boot-time role cache instead.
    perks = perks ?? exports.bribePerks({ current_challenge, user_profile, member, db, client })
    if (!Object.keys(submitted_time).length) {
        return { earnings: 0, receipt: "Sorry, could not calculate earnings." }
    }
    let earnings = "", earnings_subtotal = 0, earnings_total = 0
    let medal = exports.goalTimeRank({ submitted_time, goals })

    if (goals.earnings[medal] > 0) {
        earnings += `\`+📀${number_with_commas(goals.earnings[medal])}\` ${goal_symbols[medal]}\n`
        earnings_subtotal += goals.earnings[medal]
    }

    if (current_challenge.bounties) {
        let bounty_total = 0
        Object.values(current_challenge.bounties).forEach(bounty => {
            bounty_total += bounty.bonus
        })
        earnings += `\`+📀${number_with_commas(bounty_total)}\` :dart:\n`
        earnings_subtotal += bounty_total
    }
    //beating the sponsor time pays once per racer per setup -- not every run that beats it --
    //and not to the setup's own sponsors, whose times it is
    const sponsor_time = Number(current_challenge.sponsor?.time)
    const beat_sponsor_before = (best ?? []).some(b => String(b.user) == String(member) && b.date < submitted_time.date && Number(b.time) < sponsor_time)
    if (sponsor_time && Number(submitted_time.time) < sponsor_time && !current_challenge.sponsors?.[member] && !beat_sponsor_before) {
        earnings += `\`+📀${number_with_commas(truguts.beat_sponsor)}\` ${current_challenge.sponsor.emoji ?? '📢'} Beat the Ace\n`
        earnings_subtotal += truguts.beat_sponsor
    }

    //streak bonus
    let challengehistory = Object.values(db.ch.times).filter(c => c.user == member && c.date < current_challenge.created).sort((a, b) => b.date - a.date)
    let streak = {
        challenge: {
            streak: 0,
            last: current_challenge.created
        }
    }
    let challenge_streaking = true
    for (let i = 0; i < challengehistory.length; i++) {
        let date = challengehistory[i].date
        if (date > streak.challenge.last - 1000 * 60 * 30) {
            streak.challenge.last = date
            streak.challenge.streak++
        } else {
            challenge_streaking = false
        }
        if (!challenge_streaking) {
            i = challengehistory.length
        }
    }
    const bridges = streakBridges(user_profile, current_challenge)
    const day_streak = streakRuns([...challengehistory.map(c => c.date), current_challenge.created], bridges).at(-1)?.days ?? 0
    //what this race did to the streak: a repair says more than a shield, if it was both
    const saved = ['repair', 'shield'].find(kind => bridges.some(b => b.kind == kind && b.challenge == current_challenge.message))
    const saved_note = { repair: ' (repaired)', shield: ' (🛡️ shield used)' }[saved] ?? ''
    let challenge_streak = streak.challenge.streak + 1

    if (day_streak) {
        earnings += `\`+📀${number_with_commas(truguts.day_streak * day_streak)}\` ${day_streak}-Day Streak${saved_note}\n`
        earnings_subtotal += truguts.day_streak * day_streak
    }
    if (challenge_streak > 1) {
        earnings += `\`+📀${number_with_commas(truguts.challenge_streak * challenge_streak)}\` ${(challenge_streak)}-Challenge Streak\n`
        earnings_subtotal += truguts.challenge_streak * challenge_streak
    }

    //a PB beats every earlier run of theirs, not just one of them
    const time = Number(submitted_time.time)
    const earlier = best.filter(b => b.date < submitted_time.date)
    //the first run of a challenge: worked out when it's paid and read back after, like rent. A daily
    //pays everyone who races it that day, as it always has; anything else pays only the one player
    const pooled = !no_rival && !['cotd', 'cotm'].includes(current_challenge.type) && current_challenge.created >= truguts.first_pot.launch
    const first = !pooled ? { amount: earlier.length ? 0 : truguts.first }
        : !settle ? current_challenge.earnings?.[member]?.first ?? { amount: 0 }
            : best.some(b => b.challenge !== submitted_time.challenge || String(b.user) !== String(member)) ? { amount: 0 }
                : firstBonus({ db, current_challenge })
    const previous = Math.min(...earlier.filter(b => String(b.user) == String(member)).map(b => Number(b.time)))
    const pb = Number.isFinite(previous) && time < previous
    //each opponent's best time, and whether this run beats it. The Bop pays once per time beaten: not
    //again on later runs, until the opponent sets a new one
    const opponents = {}
    best.filter(b => String(b.user) !== String(member)).forEach(b => {
        if (!(Number(opponents[b.user]?.time) <= Number(b.time))) {
            opponents[b.user] = b
        }
    })
    const beat = Object.values(opponents).filter(b => time < Number(b.time))
    const bops = beat.filter(b => !(previous < Number(b.time)))
    if (first.amount) {
        earnings += `\`+📀${number_with_commas(first.amount)}\` :snowflake:${first.rarity ? ` First to race (×${Number(first.rarity.toFixed(1))} rarity)` : ''}\n`
        earnings_subtotal += first.amount
    }

    //non standard bonus
    let winnings_non_standard = 0
    if (submitted_time.conditions.skips && submitted_time.settings.skips <= 25) {
        winnings_non_standard++
    }
    if (submitted_time.conditions.mirror && submitted_time.settings.mirror_mode <= 25) {
        winnings_non_standard++
    }
    if (submitted_time.conditions.laps !== 3 && submitted_time.settings.non_3_lap <= 25) {
        winnings_non_standard++
    }
    if (submitted_time.conditions.nu && submitted_time.settings.no_upgrades <= 25) {
        winnings_non_standard++
    }
    if (submitted_time.conditions.backwards && submitted_time.settings.backwards <= 25) {
        winnings_non_standard++
    }
    if (winnings_non_standard) {
        earnings += `\`+📀${number_with_commas(truguts.non_standard)} × ${winnings_non_standard}\` Non-Standard\n`
        earnings_subtotal += truguts.non_standard * winnings_non_standard
    }

    //misc bonuses
    if (current_challenge.type !== 'cotm' && tracks[current_challenge.track].lengthclass == 'Long' && !current_challenge.conditions.skips) {
        earnings += `\`+📀${number_with_commas(truguts.long)}\` Long\n`
        earnings_subtotal += truguts.long
    }
    if (current_challenge.type !== 'cotm' && tracks[current_challenge.track].lengthclass == 'Extra Long' && !current_challenge.conditions.skips) {
        earnings += `\`+📀${number_with_commas(truguts.extra_long)}\` Extra Long\n`
        earnings_subtotal += truguts.extra_long
    }
    if (bops.length) {
        earnings += `\`+📀${number_with_commas(truguts.beat_opponent)} × ${bops.length}\` Bop\n`
        earnings_subtotal += truguts.beat_opponent * bops.length
    }

    //rival, bitter_rivalry
    let rival = user_profile.rival ? Object.values(user_profile.rival).pop() : null
    if (rival && beat.map(b => String(b.user)).includes(rival.player)) {
        //price the rival's own run for that time and add it as the bonus. this has to
        //be an actual call -- it used to be a bare object literal, so .earnings was
        //undefined and NaN'd the whole receipt.
        let rival_time = beat.find(b => String(b.user) == rival.player)
        let rival_profile = Object.values(db.user).find(u => u.discordID == rival.player)?.random
        let rival_bonus = (!no_rival && user_profile.effects?.bitter_rivalry && rival_time && rival_profile)
            //the rival's own citizenship is beside the point and resolving it would mean a
            //second role lookup for a different member, so price their run without Home Turf
            ? exports.challengeWinnings({ current_challenge, submitted_time: rival_time, user_profile: rival_profile, best, goals, member: rival.player, no_rival: true, perks: { planet: perks?.planet, citizen: false, outlander: false, smuggling: false, title: null } }).earnings
            : null
        if (Number.isFinite(rival_bonus)) {
            earnings += "`+📀" + number_with_commas(rival_bonus) + "` *Bitter Rivalry*\n"
            earnings_subtotal += rival_bonus
        } else {
            earnings += "`+📀" + number_with_commas(truguts.rival) + "` Beat Rival\n"
            earnings_subtotal += truguts.rival
        }
    }

    if (pb) {
        earnings += "`+📀" + number_with_commas(truguts.personal_best) + "` PB\n"
        earnings_subtotal += truguts.personal_best
    }

    //multipliers
    let multipliers = ""
    earnings_total = earnings_subtotal



    if (current_challenge.created - 1000 * 60 * 60 * 24 < user_profile.effects?.trugut_boost) {
        multipliers += `${user_profile.effects?.doubled_powers ? '`×2`' : '`×1.5`'} *⚡Trugut Boost* (expires <t:${Math.round((user_profile.effects?.trugut_boost + 1000 * 60 * 60 * 24) / 1000)}:R>)\n`
        earnings_total *= (user_profile.effects?.doubled_powers ? 2 : 1.5)
    }

    if (current_challenge.racer == tracks[current_challenge.track]?.favorite && user_profile.effects?.fame_fortune) {
        multipliers += "`×2` *Fame and Fortune*\n"
        earnings_total *= 2
    }
    if (Object.values(db.user).find(u => u.discordID == member)?.discord?.roles?.includes(racers[current_challenge.racer].fan) && user_profile.effects?.fan_service) {
        multipliers += "`×2` *Fan Service*\n"
        earnings_total *= 2
    }

    if (user_profile.effects?.trugut_cloner) {
        let cloner = 1
        Object.values(user_profile.effects?.trugut_cloner).forEach(m => {
            earnings_total *= Number(m.multiplier)
            cloner *= Number(m.multiplier)
        })
        multipliers += `\`×${cloner}\` *Trugut Cloner*\n`
    }

    if (exports.anniversaryMonth()) {
        multipliers += "`×2` *<:swr:671547869118988328> Anniversary Month*\n"
        earnings_total *= 2
    }

    //The Cut and Nothing For You were rolled when the bribe was made and the challenge has
    //carried the verdict since. Neither touches the time, the PB or the leaderboard.
    const heat_penalty = current_challenge.heat_penalty
    const penalty_spec = heat_penalty ? heat_tuning.PENALTIES[heat_penalty.key] : null

    //Home Turf: your own planet pays a little better, which is what makes the role
    //worth wearing for a player who never bribes at all
    if (perks?.citizen) {
        multipliers += `\`×${heat_tuning.HOME.earnings}\` *🏡${perks.title}*\n`
        earnings_total *= heat_tuning.HOME.earnings
    }

    //Danger money: heat pays -- but only for getting away with it. A bribe that was caught
    //forfeits the bonus entirely, and so does a challenge rerolled into after fleeing a
    //verdict: walking away isn't getting away with it either, and without that a free
    //reroll loop would launder heat straight into an earnings multiplier.
    //Caught forfeits because otherwise the two multiply: x1.90 Running Hot
    //against The Cut's x0.5 lands a 90-heat player within 5% of a cold one, and a penalty
    //that cancels itself out isn't a penalty. Carrying heat on a challenge you didn't bribe
    //still pays -- that's risk you're holding, and the whole reason to choose to run hot.
    //Read live rather than snapshotted: pumping heat by bribing a different challenge costs
    //far more than the multiplier ever returns.
    const heat_now = exports.heatValue(user_profile)
    if (heat_now > 0 && exports.paysRunningHot(current_challenge)) {
        const running_hot = 1 + heat_now / heat_tuning.MAX
        multipliers += `\`×${running_hot.toFixed(2)}\` *🔥Running Hot* (heat ${heat_now})\n`
        earnings_total *= running_hot
    }

    if (penalty_spec && penalty_spec.earnings !== undefined) {
        multipliers += `\`×${penalty_spec.earnings}\` *💥${heat_penalty.title}*\n`
        earnings_total *= penalty_spec.earnings
    }

    //Played Out: the same challenge again and again pays less, unless it's a new best. Like rent, worked
    //out when the run is paid and read back after, so a receipt keeps saying what was paid
    let wear = { rate: 1 }
    if (!no_rival) {
        wear = settle
            ? exports.challengeWear({ current_challenge, best, member, db })
            : current_challenge.earnings?.[member]?.wear ?? wear
        if (settle && pb) {
            wear.rate = 1
        }
    }
    if (wear.rate < 1) {
        multipliers += `\`×${wear.rate}\` *<:JabbaSleep:850463205611667487>Played Out* (run ${wear.run} in ${truguts.wear.days} days)\n`
        earnings_total *= wear.rate
    }

    earnings_total = Math.round(earnings_total)

    //sabotage, only one can be triggered
    //toFixed(3) keeps trailing zeros so the compared digit is always the milliseconds place
    //(String(95.12) drops the 0 a time of 95.120 ends in)
    let final_digit = Number.isFinite(Number(submitted_time.time)) ? Number(submitted_time.time).toFixed(3).slice(-1) : null
    let sabotagekey = user_profile.effects?.sabotage && final_digit !== null ? (Object.keys(user_profile.effects.sabotage).find(k => user_profile.effects.sabotage[k].millisecond == final_digit && (!user_profile.effects.sabotage[k].used || user_profile.effects.sabotage[k].challenge == current_challenge.message)) ?? null) : null
    let sabotage = '', dp = null, s = null
    if (sabotagekey) {
        s = user_profile.effects.sabotage[sabotagekey]
        dp = db.user[s.player].random?.effects?.doubled_powers
        sabotage += `\`-📀${number_with_commas(earnings_total * (dp ? 1 : 0.5))}\` 💥Sabotaged!\n`
        sabotage += `\`+📀${number_with_commas(earnings_total * (dp ? 1 : 0.5))}\` <@${db.user[s.player].discordID}>\n`
    }
    const kept = earnings_total * (s ? (dp ? 0 : 0.5) : 1)
    const rent = settle
        ? exports.sponsorRent({ current_challenge, amount: kept, member, user_profile, db })
        : { total: Number(current_challenge.earnings?.[member]?.rent) || 0, shares: [] }
    //one line per syndicate the rent went to
    const rent_shares = rent.shares.length ? rent.shares : (rent.total ? exports.savedRentShares({ current_challenge, member, kept }) : [])
    const rent_line = rent.total
        ? (rent_shares.length
            ? rent_shares.map(s => { const syn = exports.syndicateOf(db, s.id); return `\`-📀${number_with_commas(s.amount)}\` ${syn.emoji} ${syn.name} (${exports.cutText(s.pct)})\n` }).join('')
            : `\`-📀${number_with_commas(rent.total)}\` 📢 Sponsors\n`)
        : ''
    const line = "▬▬▬▬▬▬▬▬▬▬▬"
    if (multipliers || sabotage || rent_line) {
        earnings += `${line}\n**\`📀${number_with_commas(earnings_subtotal)}\` Sub-Total**\n${multipliers}${sabotage}${rent_line}${line}\n**\`📀${number_with_commas(kept - rent.total)}\` Total**`
    } else {
        earnings += `${line}\n**\`📀${number_with_commas(earnings_total)}\` Total**`
    }

    if (current_challenge?.ratings?.[member]) {
        earnings += "\n`+📀" + number_with_commas(truguts.rated * (user_profile.effects?.vote_confidence ? 2 : 1)) + "` Rated"
    }

    //earnings stays the pre-sabotage, pre-rent total: the payout splits the saboteur's cut
    //off it first, then takes rent.total out of what's left
    let winnings = { earnings: earnings_total, receipt: exports.alignReceipt(earnings), rent, wear, first }
    if (sabotage) {
        winnings.sabotage = sabotagekey
    }
    return winnings
}

//How worn out this challenge is for one player: the share of winnings and racer XP their next run of
//it pays, and which run in the window that is. `best` is getBest for the challenge. Dailies and
//monthlies never wear, and don't use up a full-pay run of the same challenge either.
exports.challengeWear = function ({ current_challenge, best, member, db } = {}) {
    const { days, free, step, floor, launch } = truguts.wear
    const daily = type => ['cotd', 'cotm'].includes(type)
    if (daily(current_challenge.type)) {
        return { rate: 1, run: 1 }
    }
    const since = Math.max(launch, current_challenge.created - days * 24 * 60 * 60 * 1000)
    const run = 1 + (best ?? []).filter(b => String(b.user) == String(member) && b.date >= since && b.date < current_challenge.created
        && !daily(db.ch.challenges?.[b.challenge]?.type)).length
    return { rate: run > free ? Math.max(floor, step ** (run - free)) : 1, run }
}

//The warning on a private card before it's raced, or nothing if the run pays in full
exports.wearLine = function ({ current_challenge, best, db } = {}) {
    if (current_challenge.type != 'private' || current_challenge.completed || current_challenge.rerolled) {
        return ''
    }
    const { rate, run } = exports.challengeWear({ current_challenge, best, member: current_challenge.player?.member, db })
    return rate < 1 ? `<:JabbaSleep:850463205611667487> **Played Out** · Run ${run} of this challenge in ${truguts.wear.days} days. Winnings and XP pay \`×${rate}\` unless you beat your best time.` : ''
}

exports.getBest = function (db, current_challenge) {
    let best = []
    Object.keys(db.ch.times).forEach(key => {
        if (db.ch.times[key].time == 22.222 && db.ch.times[key].user == '256236315144749059') {
            console.log(key)
        }
        if (exports.matchingChallenge(db.ch.times[key], current_challenge)) { //get leaderboard
            best.push(db.ch.times[key])
        }
    })
    return best.sort(function (a, b) {
        return exports.aprilFoolsDay() ? b.time - a.time : a.time - b.time;
    })
}

exports.flavorText = function ({ current_challenge, db, best } = {}) {

    let flavor_text = ''

    if (current_challenge.type == 'cotd') {
        flavor_text = "COTD: " + exports.generateChallengeTitle(current_challenge)
    } else if (current_challenge.type == 'cotm') {
        flavor_text = "COTM: " + exports.generateChallengeTitle(current_challenge)
    } else if (current_challenge.type == 'open') {
        flavor_text = "Open Challenge: " + exports.generateChallengeTitle(current_challenge)
    } else if (Math.random() < 0.20 && current_challenge?.player?.name) {
        let quotes = Object.values(db.ch.flavor)
        let quote = quotes[Math.floor(Math.random() * quotes.length)]
        flavor_text = `${flavormap[quote.type].emoji} ${quote.text.replaceAll('$player', current_challenge.player.name)}\n└ ${db.user[quote.user].random.name}`
    } else if (Math.random() < 0.20 && best.length > 0) {
        flavor_text = "The current record-holder for this challenge is... " + best[0].name + "!"
    } else if (Math.random() < 0.50 && current_challenge.player) {
        flavor_text = playerPicks[Math.floor(Math.random() * playerPicks.length)].replace("replaceme", current_challenge.player.name)
    } else {
        flavor_text = current_challenge.type == 'multiplayer' ? mpQuotes[Math.floor(Math.random() * mpQuotes.length)] : movieQuotes[Math.floor(Math.random() * movieQuotes.length)]
    }
    return `*${flavor_text}*`
}

exports.updateChallenge = async function ({ client, db, user_profile, current_challenge, current_challengeref, profile_ref, member, name, avatar, interaction } = {}) {
    let player = member
    let player_name = name
    let player_profile = user_profile
    let player_avatar = avatar

    if (current_challenge.type == 'private') {
        player = current_challenge.player.member
        player_name = current_challenge.player.name
        let player_user = current_challenge.player.user
        player_profile = db.user[player_user]?.random ?? null
        player_avatar = current_challenge.player.avatar
    }

    let best = exports.getBest(db, current_challenge)
    let played = best.map(b => b.user).includes(player)
    let record_holder = best.length > 0 && best[0].user == player

    //refund bribe
    if (!current_challenge.refunded && current_challenge.bounties) {
        if (current_challenge.racer_bribe) {
            //profile_ref.update({ truguts_spent: user_profile.truguts_spent - truguts.bribe_racer })
            exports.manageTruguts({ user_profile, profile_ref, transaction: 'r', amount: truguts.bribe_racer })
        }
        if (current_challenge.track_bribe) {
            //profile_ref.update({ truguts_spent: user_profile.truguts_spent - truguts.bribe_track })
            exports.manageTruguts({ user_profile, profile_ref, transaction: 'r', amount: truguts.bribe_track })
        }
        current_challenge.refunded = true
    }

    //get sponsor/bounties
    current_challenge = exports.getSponsors(current_challenge, db, best)

    //Citizenship and Smuggling Routes price both rerolls and bribes, and the card and
    //its buttons have to say so -- so they're resolved once here and passed down
    let perks = null
    if (current_challenge.type == 'private') {
        current_challenge = exports.getBounty(current_challenge, db)
        perks = exports.bribePerks({ current_challenge, user_profile: player_profile, member: player, db, client })
        current_challenge.reroll_cost = (player_profile.effects?.free_rerolls || perks.citizen || current_challenge.sponsors?.[player] || record_holder) ? "free" : played ? "discount" : "full price"
    }

    //record the offer this render is about to print on the card, so refreshDailyReroll
    //can tell a stale button from a current one without re-reading the message
    if (current_challenge.type == 'cotd') {
        current_challenge.reroll_price = exports.dailyRerollOffer(db, current_challenge)
    }

    if (current_challengeref) {
        current_challengeref.update(current_challenge)
    }

    let flavor_text = exports.showsSetting(player_profile, 'flavor') ? exports.flavorText({ current_challenge, db, best }) : ''

    //challenges created with v2: true render as components v2; older messages
    //can't be converted (Discord forbids switching) so they keep the embed
    if (current_challenge.v2) {
        const container = await exports.challengeContainer({ client, current_challenge, user_profile: player_profile, profile_ref, best, name: player_name, member: player, avatar: player_avatar, db, perks })
        const comps = []
        if (flavor_text && !current_challenge.rerolled) {
            comps.push(new TextDisplayBuilder().setContent(flavor_text))
        }
        comps.push(...container)
        if (!current_challenge.rerolled) {
            comps.push(...exports.challengeRows(current_challenge, user_profile, db, perks))
        }
        return {
            components: comps,
            flags: MessageFlags.IsComponentsV2,
            withResponse: true
        }
    }

    const cembed = await exports.challengeEmbed({ client, current_challenge, user_profile: player_profile, profile_ref, best, name: player_name, member: player, avatar: player_avatar, interaction, db })

    let data = {
        content: current_challenge.rerolled ? '' : flavor_text,
        embeds: [cembed],
        components: current_challenge.rerolled ? [] : exports.challengeRows(current_challenge, user_profile, db, perks),
        withResponse: true
    }
    return data
}

exports.rerollReceipt = function (current_challenge, user_profile) {
    let reroll_cost = current_challenge.reroll_cost
    let free = user_profile?.effects?.free_rerolls
    return {
        //receipt is plain for embed footers (they don't render markdown);
        //receipt_md code-formats the amount for components v2 text
        receipt: free ? 'FREE REROLLS FOR LIFE' : reroll_cost == 'discount' ? "-📀" + number_with_commas(truguts.reroll_discount) + " (discounted)" : (reroll_cost == 'free' ? "(no charge)" : "-📀" + number_with_commas(truguts.reroll)),
        receipt_md: free ? 'FREE REROLLS FOR LIFE' : reroll_cost == 'discount' ? "`-📀" + number_with_commas(truguts.reroll_discount) + "` (discounted)" : (reroll_cost == 'free' ? "(no charge)" : "`-📀" + number_with_commas(truguts.reroll) + "`"),
        cost: free ? 0 : reroll_cost == 'discount' ? truguts.reroll_discount : (reroll_cost == 'free' ? 0 : truguts.reroll)
    }
}

// When today's reroll window shuts, as a timestamp, or null if there's no daily
// today yet.
//
// The window is a fixed two hours from the day's FIRST announcement. It has to be
// anchored to that and not to the current challenge's own `created`, because a
// reroll marks the old daily rerolled and posts a replacement with a fresh
// timestamp -- so anchoring to the current one restarts the clock on every reroll
// and lets the window slide forward all day. Every cotd posted today (the
// original and each replacement) carries the same `day`, so the earliest of them
// is the announcement the window should run from.
// `current_challenge` is the daily being rendered, when there is one. It has to be
// counted alongside the mirror because dailyChallenge posts the card *before* writing
// the record (the record is keyed by the message id, which does not exist until the
// post lands) -- so while the day's first daily is being rendered it is not in `db`
// yet, the day looks like it has no daily at all, and the window reads as closed on
// the very card the reroll button belongs on.
exports.dailyRerollDeadline = function (db, current_challenge = null) {
    const today = exports.easternTime().dayOfYear()
    const candidates = Object.values(db?.ch?.challenges || {})
        .filter(c => c && c.type == 'cotd' && c.day == today)
    if (current_challenge && current_challenge.type == 'cotd' && current_challenge.day == today) {
        candidates.push(current_challenge)
    }
    const created = candidates.map(c => Number(c.created)).filter(Number.isFinite)
    if (!created.length) return null
    return Math.min(...created) + 1000 * 60 * 60 * 2
}

// Whether the daily can still be rerolled right now.
exports.dailyRerollOpen = function (db, current_challenge = null) {
    const deadline = exports.dailyRerollDeadline(db, current_challenge)
    return deadline !== null && Date.now() < deadline
}

// Cost to reroll the Random Challenge of the Day. Starts at 📀1,000,000 and
// doubles with each reroll performed on the same day (resets each new daily).
// The count is server-wide, not per player.
exports.dailyRerollCost = function (db) {
    const base = 1000000
    const today = exports.easternTime().dayOfYear()
    const rerollsToday = Object.values(db.ch.challenges).filter(c =>
        c.type == 'cotd' && c.rerolled && c.day == today && c.created > Date.now() - 1000 * 60 * 60 * 24
    ).length
    return base * Math.pow(2, rerollsToday)
}

// Whether the challenge mirror has answered yet (see db.ready in firebase.js). The
// daily and monthly schedulers decide whether to post by looking for a record of the
// last one, so running them against a mirror that has not loaded posts a duplicate.
exports.challengeMirrorReady = function (db) {
    return !!db?.ready?.challenges
}

// The one place that decides whether a daily card carries a reroll button and what
// the button charges -- the renderer and the staleness sweep both read it, so the
// price printed on the card and the price the sweep checks it against cannot drift
// apart. Returns null when there is no offer to make.
exports.dailyRerollOffer = function (db, current_challenge) {
    if (!db || !current_challenge || current_challenge.type !== 'cotd') return null
    if (current_challenge.rerolled || current_challenge.completed) return null
    if (current_challenge.day !== exports.easternTime().dayOfYear()) return null
    if (!exports.dailyRerollOpen(db, current_challenge)) return null
    return exports.dailyRerollCost(db)
}

// A posted card is a snapshot: the reroll button's price and its very presence are
// fixed at render time and never revisited. Nothing is scheduled at the two-hour
// deadline to take the button down, and the price doubles server-wide with each
// reroll of the day -- so a daily nobody has touched keeps advertising an offer that
// has since changed or closed. minuteUpdater calls this every tick; `reroll_price`
// records the offer the card is showing (stamped wherever a daily is persisted), so
// the message is re-rendered only when that no longer matches the live offer.
exports.refreshDailyReroll = async function ({ client, db, challengesref } = {}) {
    const today = exports.easternTime().dayOfYear()
    const live = Object.values(db?.ch?.challenges || {}).filter(c =>
        c && c.type == 'cotd' && c.day == today && !c.rerolled && !c.completed && c.message && c.channel
    )
    for (const current_challenge of live) {
        const offer = exports.dailyRerollOffer(db, current_challenge)
        if ((current_challenge.reroll_price ?? null) === offer) continue
        try {
            const current_challengeref = challengesref.child(current_challenge.message)
            const refreshed = await exports.updateChallenge({ client, db, current_challenge, current_challengeref })
            const message = await client.channels.cache.get(current_challenge.channel)?.messages?.fetch(current_challenge.message)
            await message.edit(refreshed)
        } catch (err) {
            //the stamp is already written by updateChallenge, so a card whose message
            //has gone (deleted, or a channel the bot can no longer read) is logged once
            //rather than retried every minute for the rest of the day
            console.error('[refreshDailyReroll] could not refresh daily', current_challenge.message, err?.message ?? err)
        }
    }
}

exports.checkActive = function (db, member, current_challenge) {
    let occupied = null
    let result = null
    Object.keys(db.ch.challenges).forEach(key => {
        let challenge = db.ch.challenges[key]
        let user_profile = Object.values(db.user).find(u => u.discordID == member)?.random
        if (challenge.player?.member == member && challenge.type == 'private' && exports.isActive(challenge, user_profile) && ((current_challenge && current_challenge.message !== challenge.message) || !current_challenge)) {
            challenge.message = key
            occupied = challenge
        }
    })
    if (occupied && Object.keys(occupied).length) {
        const holdUp = new EmbedBuilder()
            .setTitle("<:WhyNobodyBuy:589481340957753363> A challenge, you have. Impossible, to take on a second.")
            .setDescription(`You have an incomplete active challenge in <#${occupied.channel}>.\n[Click this link](${occupied.url}) to return to your challenge or wait for it to expire <t:${Math.round(occupied.created / 1000) + 15 * 60}:R>`)
        result = holdUp
    }
    return result
}

exports.challengeEmbed = async function ({ current_challenge, user_profile, profile_ref, best, name, member, avatar, db, client } = {}) {
    let submitted_time = db.ch.times[current_challenge?.submissions?.[member]?.id] ?? {}
    let achs = current_challenge.type == 'private' ? exports.achievementProgress({ db, player: member }) : null
    let desc = exports.generateChallengeDescription({ current_challenge, db, user_profile }) + (current_challenge.type == 'private' && exports.showsSetting(user_profile, 'achievements') ? "\n" + exports.challengeAchievementProgress({ client, current_challenge, user_profile, profile_ref, achievements: achs, name, avatar, member }) : '')
    let title = exports.generateChallengeTitle(current_challenge)
    const challengeEmbed = new EmbedBuilder()

        .setColor(exports.challengeColor(current_challenge))
    if (title && !current_challenge.rerolled) {
        challengeEmbed.setTitle(title)
    }
    if (desc) {
        challengeEmbed.setDescription(current_challenge.rerolled ? title : desc)
    }

    const authormap = {
        multiplayer: {
            name: 'Multiplayer Challenge',
            iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/chequered-flag_1f3c1.png'
        },
        abandoned: {
            name: 'Abandoned Challenge',
            iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/dashing-away_1f4a8.png'
        },
        private: {
            name: `${name}'s Random Challenge`,
            iconURL: avatar
        },
        open: {
            name: 'Open Challenge',
            iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/game-die_1f3b2.png'
        },
        cotd: {
            name: `Random Challenge of the Day #${Object.values(db.ch.challenges).filter(challenge => challenge.type == 'cotd' && challenge.created < current_challenge.created).length}`,
            iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/game-die_1f3b2.png'
        },
        cotm: {
            name: `Random Challenge of the Month #${Object.values(db.ch.challenges).filter(challenge => challenge.type == 'cotm' && challenge.created < current_challenge.created).length}`,
            iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/game-die_1f3b2.png'
        }
    }

    challengeEmbed.setAuthor(authormap[current_challenge.type])

    if (current_challenge.type == 'private') {
        challengeEmbed.setFooter({ text: "Truguts: 📀" + exports.currentTruguts(user_profile) })
    } else if (['cotd', 'cotm'].includes(current_challenge.type)) {
        challengeEmbed.setTimestamp(current_challenge.created)
    }

    let goals = exports.goalTimeList(current_challenge, user_profile, best)

    if (current_challenge.rerolled && current_challenge.type !== 'cotd') {
        let reroll = exports.rerollReceipt(current_challenge, user_profile)
        challengeEmbed.setFooter({ text: reroll.receipt + "\nTruguts: 📀" + exports.currentTruguts(user_profile) })
        return challengeEmbed
    }

    let winnings = null
    if (current_challenge.completed && ['private', 'abandoned'].includes(current_challenge.type)) {
        winnings = exports.challengeWinnings({ current_challenge, user_profile, profile_ref, submitted_time, best, goals, member, db, client })
        challengeEmbed
            .addFields({ name: "Winnings", value: winnings.receipt.slice(0, 1024), inline: true })
    } else {
        const wear_line = exports.wearLine({ current_challenge, best, db })
        if (wear_line) {
            challengeEmbed.addFields({ name: '\u200b', value: wear_line, inline: false })
        }
        challengeEmbed.addFields({ name: "Goal Times", value: goals.list.slice(0, 1024), inline: true })
    }

    const image_url = best.find(b => b.proof?.includes('youtu'))?.proof ?? null
    let image = null
    if (image_url && !current_challenge.completed && !current_challenge.rerolled) {
        image = await get_thumbnail(image_url)
    }
    if (image) {
        challengeEmbed.setImage(image)
    }
    challengeEmbed.addFields({ name: "Best Times", value: exports.generateLeaderboard({ best, member, current_challenge, db, user_profile }).slice(0, 1024), inline: true })
    if (current_challenge.completed && ['private', 'abandoned'].includes(current_challenge.type)) {
        if (exports.showsSetting(user_profile, 'level')) {
            let progression = exports.challengeProgression({ current_challenge, submitted_time, goals, user_profile, wear: winnings.wear.rate })
            challengeEmbed
                //the summary names the racer itself
                .addFields({ name: 'Experience', value: exports.fitField(progression.summary), inline: true })
        }

        let item = exports.earnedItem({ current_challenge, member, user_profile, db })
        if (item && exports.showsSetting(user_profile, 'item')) {
            challengeEmbed.addFields({ name: exports.itemString({ item, user_profile }), value: `*${item.description}*`, inline: true })
        }

    }

    //Pole Position: the record holder's avatar and profile color are displayed on the challenge
    const pole_holder = best?.[0] ? Object.values(db.user).find(u => u.discordID == best[0].user) : null
    if (pole_holder?.random?.effects?.pole_position && !current_challenge.completed && !current_challenge.rerolled) {
        if (pole_holder.avatar) {
            challengeEmbed.setThumbnail(pole_holder.avatar)
        }
        if (/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(pole_holder.random.color ?? '')) {
            challengeEmbed.setColor(pole_holder.random.color)
        }
    }
    return challengeEmbed
}

//merged leaderboard for the components v2 card: goal times, player times,
//predictions, and sponsor times sorted together by time. goal, prediction, and
//sponsor rows are small text; every time is a bolded code block. goal rows
//carry no winnings or level-up markers -- those live in the Winnings receipt
exports.challengeLeaderboardV2 = function ({ current_challenge, best, member, db, goals, user_profile } = {}) {
    //Time Difference: each run carries its gap to the fastest time on the board.
    //The leader has no gap, and a DNF (or anything else non-numeric) is skipped
    //rather than rendered as NaN.
    const leader = exports.leaderTime(best)
    const gap = (time) => exports.timeGap({ time, leader, show: exports.showsSetting(user_profile, 'timediff') })
    //player times are bold; small-text rows (-#) keep the code block unbolded
    const t = (time) => `**\`${time_fix(time)}\`**`
    const st = (time) => `\`${time_fix(time)}\``
    let rows = []

    //goal times
    goals.times.forEach((time, i) => {
        rows.push({ time, string: `-# ${goal_symbols[i]} ${st(time)}` })
    })

    //player runs (time before name)
    let pos = ["<:P1:671601240228233216> ", "<:P2:671601321257992204> ", "<:P3:671601364794605570> ", "4th ", "5th ", "6th ", "7th ", "8th ", "9th ", "10th "]
    let already = []
    const marked = { done: false }
    function getUserName(id) {
        let user = Object.values(db.user).find(u => u.discordID == id)
        return user?.random?.name ?? user?.name ?? 'no name'
    }
    best.forEach(run => {
        if (pos.length && (!already.includes(run.user) || (run.user == member && current_challenge.type == 'private') || run.date == current_challenge.created)) {
            let bold = (run.user == member && current_challenge.type == 'private') || run.date == current_challenge.created
            let name = bold ? `<@${run.user}>` : `${getUserName(run?.user)}`
            let time = (run.proof ? `[${t(run.time)}](<${run.proof}>)` : t(run.time)) + exports.sponsorMark(current_challenge, run, marked)
            let platform = console_emojis[run.platform] ? `${console_emojis[run.platform]}` : ''
            let notes = run.notes ?? ""
            let record = run.date == current_challenge.created ? "<a:newrecord:672640831882133524>" : ""
            let earnings = !['private', 'abandoned'].includes(current_challenge.type) && current_challenge?.earnings?.[run.user] ? "`+📀" + number_with_commas(current_challenge.earnings?.[run.user]?.truguts_earned) + "`" : ""
            //notes drop to their own small italic line, matching tourney runs and bets
            rows.push({
                time: run.time,
                string: [pos[0].trim(), time, gap(run.time), name, platform, record, earnings].filter(e => e).join(" ")
                    + (notes ? `\n-# *└ ${notes}*` : '')
            })
            if (run.user) {
                already.push(run.user)
            }
            pos.splice(0, 1)
        }
    })

    //first-time bonus
    if (!best.length) {
        rows.push({ time: Infinity, string: `-# ${firstLine({ db, current_challenge })}` })
    }

    //predictions
    let submission = current_challenge.submissions && current_challenge.type == 'private' ? current_challenge.submissions[current_challenge.player.member]?.time : null
    if (current_challenge.completed && current_challenge.predictions) {
        Object.values(current_challenge.predictions).forEach(p => {
            rows.push({
                time: p.time,
                string: `-# 🔮 ${st(p.time)} *${p.name}* \`+📀${number_with_commas(exports.predictionScore(p.time, submission))}\``
            })
        })
    }

    //the sponsor time, only when the Ace's run isn't on the board to carry the emoji
    if (current_challenge.sponsor?.time && !marked.done) {
        rows.push({
            time: current_challenge.sponsor.time,
            string: `-# ${current_challenge.sponsor.emoji ?? '📢'} ${st(current_challenge.sponsor.time)} ${current_challenge.sponsor.name}`
        })
    }

    return rows.sort((a, b) => a.time - b.time).map(r => r.string).join("\n")
}

//Components v2 rendering of the challenge message. Fields are full-width (no
//thumbnail-forced column squeeze) and the player avatar survives as a section
//thumbnail accessory. Only challenges created with v2: true render this way --
//Discord doesn't allow editing a message between embeds and components v2.
exports.challengeContainer = async function ({ current_challenge, user_profile, profile_ref, best, name, member, avatar, db, client, perks = null } = {}) {
    let submitted_time = db.ch.times[current_challenge?.submissions?.[member]?.id] ?? {}
    let achs = current_challenge.type == 'private' ? exports.achievementProgress({ db, player: member }) : null
    let desc = exports.generateChallengeDescription({ current_challenge, db, user_profile }) + (current_challenge.type == 'private' && exports.showsSetting(user_profile, 'achievements') ? "\n" + exports.challengeAchievementProgress({ client, current_challenge, user_profile, profile_ref, achievements: achs, name, avatar, member }) : '')
    let title = exports.generateChallengeTitle(current_challenge)

    const container = new ContainerBuilder()
    let accent = exports.challengeColor(current_challenge)

    const authormap = {
        multiplayer: '🏁 Multiplayer Challenge',
        abandoned: '💨 Abandoned Challenge',
        private: `🎲 ${name}'s Random Challenge`,
        open: '🎲 Open Challenge',
        cotd: `🎲 Random Challenge of the Day #${Object.values(db.ch.challenges).filter(challenge => challenge.type == 'cotd' && challenge.created < current_challenge.created).length}`,
        cotm: `🎲 Random Challenge of the Month #${Object.values(db.ch.challenges).filter(challenge => challenge.type == 'cotm' && challenge.created < current_challenge.created).length}`
    }

    //Pole Position: the record holder's avatar and profile color take over the card
    const pole_holder = best?.[0] ? Object.values(db.user).find(u => u.discordID == best[0].user) : null
    const pole = pole_holder?.random?.effects?.pole_position && !current_challenge.completed && !current_challenge.rerolled ? pole_holder : null
    if (pole && /^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(pole.random.color ?? '')) {
        accent = pole.random.color
    }
    container.setAccentColor(parseInt(String(accent).replace('#', ''), 16))

    //the track map is the card's thumbnail (cotm carries an array of tracks, so
    //fall back to the first one); the player avatar no longer appears here
    const thumb_track = Array.isArray(current_challenge.track) ? current_challenge.track[0] : current_challenge.track
    const thumbnail = tracks[thumb_track]?.preview ?? null
    //a sponsor's custom title (and the bounty banner) arrive as leading lines of
    //the title -- keep them on their own lines so the race line stays a heading
    const title_lines = title.split("\n")
    const race_line = title_lines.pop()
    const headers = [
        new TextDisplayBuilder().setContent(`-# **${authormap[current_challenge.type]}**`),
        new TextDisplayBuilder().setContent([...title_lines, `### ${race_line}`].join("\n"))
    ]
    //the description shares the header layout (wraps beside the thumbnail)
    const rerolled_out = current_challenge.rerolled && current_challenge.type !== 'cotd'
    if (desc && desc.trim() && !rerolled_out) {
        headers.push(new TextDisplayBuilder().setContent(desc.slice(0, 1000)))
    }
    if (thumbnail) {
        container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(...headers).setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail)))
    } else {
        container.addTextDisplayComponents(...headers)
    }

    if (rerolled_out) {
        let reroll = exports.rerollReceipt(current_challenge, user_profile)
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${reroll.receipt_md}\n-# Truguts: \`📀${exports.currentTruguts(user_profile)}\``))
        return [container]
    }

    let goals = exports.goalTimeList(current_challenge, user_profile, best)
    const completed_view = current_challenge.completed && ['private', 'abandoned'].includes(current_challenge.type)

    const wear_line = exports.wearLine({ current_challenge, best, db })
    if (wear_line) {
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(wear_line))
    }

    //Leaderboard leads every view; Pole Position's avatar sits beside it
    container.addSeparatorComponents(new SeparatorBuilder())
    const leaderboard_text = new TextDisplayBuilder().setContent(`**Leaderboard**\n${exports.challengeLeaderboardV2({ current_challenge, best, member, db, goals, user_profile }).slice(0, 1500)}`)
    if (pole?.avatar) {
        container.addSectionComponents(new SectionBuilder().addTextDisplayComponents(leaderboard_text).setThumbnailAccessory(new ThumbnailBuilder().setURL(pole.avatar)))
    } else {
        container.addTextDisplayComponents(leaderboard_text)
    }

    if (completed_view) {
        //each remaining section gets its own separator and heading
        let winnings = exports.challengeWinnings({ current_challenge, user_profile, profile_ref, submitted_time, best, goals, member, db, perks, client })
        container.addSeparatorComponents(new SeparatorBuilder())
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`**Winnings**\n${winnings.receipt.slice(0, 1000)}`))

        //Leveling and Item Rewards are display settings only -- the xp, the level
        //rewards and the item are all awarded in submit.js either way
        if (exports.showsSetting(user_profile, 'level')) {
            let progression = exports.challengeProgression({ current_challenge, submitted_time, goals, user_profile, wear: winnings.wear.rate })
            //the summary names the racer itself, so no separate name line here
            container.addSeparatorComponents(new SeparatorBuilder())
            container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`**Experience**\n${progression.summary}`))
        }

        let item = exports.earnedItem({ current_challenge, member, user_profile, db })
        if (item && exports.showsSetting(user_profile, 'item')) {
            container.addSeparatorComponents(new SeparatorBuilder())
            const reward = new TextDisplayBuilder().setContent(`**Item Reward**\n${exports.itemString({ item, user_profile })}\n*${item.description}*`)
            //A coffer is the one reward that isn't the reward -- it's four more rolls the
            //player has to go and find in the inventory to collect. Put the Open here and
            //it never has to become a stockpile in the first place. Once it's been opened
            //the accessory goes away and the line reads as history, like every other item.
            if (item.id == exports.COFFER_ID && !item.used) {
                container.addSectionComponents(new SectionBuilder()
                    .addTextDisplayComponents(reward)
                    .setButtonAccessory(new ButtonBuilder()
                        .setCustomId('challenge_random_coffer')
                        .setStyle(ButtonStyle.Primary)
                        .setLabel('Open')))
            } else {
                container.addTextDisplayComponents(reward)
            }
        }
    }

    const image_url = best.find(b => b.proof?.includes('youtu'))?.proof ?? null
    let image = null
    if (image_url && !current_challenge.completed && !current_challenge.rerolled) {
        image = await get_thumbnail(image_url)
    }
    if (image) {
        container.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(image)))
    }

    if (current_challenge.type == 'private') {
        //the citizen role is the one ability with a visible identity, so it gets a
        //badge on the card rather than only surfacing as a discount at bribe time
        const citizen_badge = perks?.citizen ? ` · ${perks.planet.emoji} ${perks.title}` : ''
        //balance, citizen badge and heat all ride one footer line. The verdict is not
        //here -- it sits under the bribe receipt in the description, so the bribe and
        //what it cost read as one transaction
        const subtext = [
            `Truguts: \`📀${exports.currentTruguts(user_profile)}\`${citizen_badge}`,
            exports.heatLine({ user_profile })
        ].filter(Boolean).join(' · ')
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${subtext}`))
    } else if (['cotd', 'cotm'].includes(current_challenge.type)) {
        container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# <t:${Math.round(current_challenge.created / 1000)}:f>`))
    }

    return [container]
}

exports.challengeProgression = function ({ current_challenge, submitted_time, goals, user_profile, xp_boost = 1, wear = 1 }) {
    if (!user_profile.progression) {
        return {
            racer: current_challenge.racer,
            summary: 'Check your profile to enable racer progression'
        }
    }
    let rank = exports.goalTimeRank({ submitted_time, goals })
    let medal = goal_symbols[rank] ?? ""
    //whole points only, so a worn-out challenge ends up giving none
    let points = Math.floor(Math.max(5 - rank, 0) * xp_boost * wear)
    let previous_level = exports.convertLevel(user_profile.progression[current_challenge.racer] - points)
    let level = exports.convertLevel(user_profile.progression[current_challenge.racer])
    let levelup = previous_level.level !== level.level
    let rewards = []
    for (let i = previous_level.level + 1; i < level.level + 1; i++) {
        rewards.push(exports.progressionReward({ racer: current_challenge.racer, level: i }))
    }
    let nextreward = exports.progressionReward({ racer: current_challenge.racer, level: level.level + 1 })
    //flatten reward strings -- they carry a newline between truguts and item
    const flat = s => String(s).replace(/\n/g, ' ')

    //two labelled blocks: this racer's level, then the overall player level.
    //the player bar advances on the fraction of the racer-level average, so it
    //visibly creeps toward the next rank as any racer gains points.
    const player = exports.playerLevel(user_profile.progression)
    //the same average before this submission, for the movement readout
    const previous_player = exports.playerLevel(
        Object.values(user_profile.progression).map((v, i) => i == current_challenge.racer ? v - points : v)
    )
    const moved = Math.round((player.average - previous_player.average) * 100)

    const racer = racers[current_challenge.racer]
    const racer_bar = exports.progressBar({
        value: level.sublevel,
        //a level-up resets the scale, so everything showing is newly earned
        previous: levelup ? 0 : previous_level.sublevel,
        max: level.nextlevel
    })
    const player_bar = exports.progressBar({ value: player.progress, previous: previous_player.progress, max: 1 })

    return {
        racer: current_challenge.racer,
        medal,
        points,
        summary:
            //the running total sits with the label; what this challenge added sits
            //with the bar, alongside the ▓ segments showing it. the footnote closes
            //the racer block and leads into the player one.
            `${racer?.flag ?? ''} **${racer?.name ?? 'Racer'}** · Racer Lv ${level.level + 1} \`${level.sublevel}/${level.nextlevel}\`\n` +
            `${racer_bar}${points ? ` \`+${points}\`${medal}` : ''}` +
            `${levelup ? ` <a:guidearrow:891128437354401842> **LEVEL UP** ${rewards.map(r => flat(r.string)).join(' ')}` : ''}\n` +
            `-# Racer levels average into your player level · next racer reward ${flat(nextreward.string)}\n` +
            `\n` +
            `${player.symbol} **${player.title}** · Player Lv ${player.level} \`${Math.floor(player.progress * 100)}%\`\n` +
            `${player_bar}${moved > 0 ? ` \`+${moved}%\`` : ''}`
    }
}

exports.progressionReward = function ({ racer, level }) {
    const levelmap = {
        5: 'flag',
        10: 'usable',
        15: 'blueprint_cockpit',
        20: 'blueprint_engine',
        25: 'special'
    }
    let truguts = 0
    for (let i = 1; i < level + 1; i++) {
        truguts += i * 80
    }
    let reward = {
        truguts,
        item: level > 25 ? racers[racer].items.usable : levelmap[level] ? racers[racer].items[levelmap[level]] : null,
    }

    let item = items.find(i => i.id == reward.item)
    reward.string = `\`+📀${number_with_commas(reward.truguts)}\`${item ? `\n${raritysymbols[item.rarity]} ${item.name}` : ''}`
    return reward
}

//The card's buttons, with 📢 Sponsor once somebody has raced it. A row holds five, and a finished
//challenge that hasn't been rated yet has five already, so then it gets a row of its own.
exports.challengeRows = function (current_challenge, user_profile, db, perks = null) {
    const row = exports.challengeComponents(current_challenge, user_profile, db, perks)
    const id = exports.deedId(current_challenge)
    //a race from before investing opened doesn't open its challenge
    if (!id || !current_challenge.submissions || !(current_challenge.created >= truguts.invest_launch)) {
        //Discord refuses an empty row, which is what a closed challenge nobody raced has
        return row.components.length ? [row] : []
    }
    const sponsor = new ButtonBuilder()
        .setCustomId(`syndicate_invest_${id}`)
        .setLabel('Sponsor')
        .setStyle(ButtonStyle.Secondary)
        .setEmoji('📢')
    if (row.components.length < 5) {
        row.addComponents(sponsor)
        return [row]
    }
    return [row, new ActionRowBuilder().addComponents(sponsor)]
}

exports.challengeComponents = function (current_challenge, user_profile, db, perks = null) {
    //components
    const row = new ActionRowBuilder()
    let reroll = exports.rerollReceipt(current_challenge, user_profile)

    if ((!current_challenge.submissions || !['abandoned', 'private'].includes(current_challenge.type)) && exports.isActive(current_challenge, user_profile)) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_modal")
                .setLabel("Submit")
                .setStyle(ButtonStyle.Primary)
                .setEmoji("⏱️")
        )
    }
    const daily_reroll = exports.dailyRerollOffer(db, current_challenge)
    if (daily_reroll !== null) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_reroll")
                .setLabel("📀" + number_with_commas(daily_reroll))
                .setStyle(ButtonStyle.Secondary)
                .setEmoji("854097998357987418")
        )
    }
    if (current_challenge.type == "private" && !current_challenge.completed) {
        let current_truguts = user_profile.truguts_earned - user_profile.truguts_spent
        //Rerolling out from under a verdict costs heat, so the button says so before it
        //is pressed, the same way the bribe button carries its own heat clause. A clean
        //challenge costs nothing to reroll, so the usual label is untouched. The
        //forfeited Running Hot is left off and explained by the line on the replacement
        //card instead -- there is no room on a button for both.
        const flee_heat = current_challenge.heat_penalty ? heat_tuning.FLEE.heat : 0
        if (current_truguts >= reroll.cost) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("challenge_random_reroll")
                    .setLabel(((reroll.cost == 0 ? '(Free)' : "📀" + number_with_commas(reroll.cost))
                        + (flee_heat ? ` · 🔥+${flee_heat}` : '')).slice(0, 80))
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji("854097998357987418")
            )
        }
        const bribes_left = !current_challenge.track_bribe || !current_challenge.racer_bribe || (!current_challenge.condition_bribe && user_profile?.effects?.altered_deal)
        //anyone who bribes for free needs the button regardless of balance -- hiding it
        //behind the list price left a citizen, a smuggler, or someone holding Credits WILL
        //Do Fine unable to use an ability they had paid or collected for
        const free_bribe = exports.freeBribes({ user_profile, perks })
            || (!!perks?.smuggling && !current_challenge.track_bribe)
        //Blacklisted: nobody in the pits is taking this player's money for now
        if (bribes_left && !exports.bribeBlacklist(user_profile) && (free_bribe || current_truguts >= truguts.bribe_track || current_truguts >= truguts.bribe_racer)) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("challenge_random_bribe")
                    .setLabel("Bribe")
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji("💰")
            )
        }
        if (user_profile.settings.predictions) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("challenge_random_predict")
                    .setLabel("Predict")
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji("🔮")
            )
        }
    }
    if (current_challenge.completed) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_play")
                .setStyle(ButtonStyle.Danger)
                .setEmoji("🎲"),
            new ButtonBuilder()
                .setCustomId("challenge_random_modal")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji("✏️")

        )
    }
    if (current_challenge.submissions) {
        // row.addComponents(
        //     new ButtonBuilder()
        //         .setCustomId("challenge_random_undo")
        //         .setStyle(ButtonStyle.Secondary)
        //         .setEmoji("↩️")
        // )
        if (!current_challenge.ratings || current_challenge.type !== 'private') {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId("challenge_random_like")
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji("👍"),
                new ButtonBuilder()
                    .setCustomId("challenge_random_dislike")
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji("👎")
            )
        }
    }
    if (current_challenge.completed) {
        row.addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_menu")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji("862620287735955487")
        )
    }


    return row
}

//price, when given, is called with the option's value and returns a short string to
//lead that option's description with, or a falsy value to leave that option alone --
//it's for the rows that differ from whatever the placeholder already said
exports.trackSelector = function ({ customid, placeholder, min, max, descriptions, selected, price } = {}) {
    const tracks = getTracks()
    const trackSelectRow = new ActionRowBuilder()
    const track_selector = new StringSelectMenuBuilder()
        .setCustomId(customid)
        .setPlaceholder(placeholder)
        .setMinValues(min)
        .setMaxValues(max)
    tracks.sort((a, b) => a.tracknum - b.tracknum).forEach((track, i) => {
        const prefix = price ? price(i) : null
        track_selector.addOptions({
            label: track.name,
            value: String(i),
            description: ((prefix ? prefix + " · " : '') + (descriptions ? descriptions[i].substring(0, 50) : (track.circuit.name + " Circuit | Race " + track.cirnum + " | " + track.planet.name).substring(0, 50))).substring(0, 100),
            emoji: {
                name: track.planet.emoji.split(":")[1],
                id: track.planet.emoji.split(":")[2].replace(">", "")
            },
            default: selected ? selected.includes(String(i)) : false
        })
    })
    trackSelectRow.addComponents(track_selector)
    return [trackSelectRow]
}

//price behaves as it does in trackSelector above
exports.racerSelector = function ({ customid, placeholder, min, max, descriptions, selected, price } = {}) {
    const racerSelectRow = new ActionRowBuilder()
    const racer_selector = new StringSelectMenuBuilder()
        .setCustomId(`${customid}`)
        .setPlaceholder(placeholder)
        .setMinValues(min ?? 1)
        .setMaxValues(max ?? 1)

    const racersWithSpeed = racers.slice(0, 23).map(racer => ({ ...racer, avgSpeed: avgSpeed(upgradeTopSpeed(racer.max_speed, 5), racer.boost_thrust, racer.heat_rate, upgradeCooling(racer.cool_rate, 5)) }))
    const racersBySpeed = racersWithSpeed.sort((a, b) => b.avgSpeed - a.avgSpeed)
    racersBySpeed.forEach((racer, i) => {
        const prefix = price ? price(racer.racernum - 1) : null
        racer_selector.addOptions({
            label: racer.name,
            value: String(racer.racernum - 1),
            //descriptions are indexed by racer id, not the speed-sorted index
            description: ((prefix ? prefix + " · " : '') + (descriptions ? descriptions[racer.racernum - 1].substring(0, 50) : racer.pod.substring(0, 50))).substring(0, 100),
            emoji: {
                name: racer.flag.split(":")[1],
                id: racer.flag.split(":")[2].replace(">", "")
            },
            //match against the option's value (racernum - 1), not the speed-sorted index
            default: selected ? selected.includes(String(racer.racernum - 1)) : false
        })
    })

    racerSelectRow.addComponents(racer_selector)
    return [racerSelectRow]
}

exports.partSelector = function ({ customid, placeholder, min, max, descriptions, selected, parts } = {}) {
    const partCategoryRow = new ActionRowBuilder()
    const categorySelector = new StringSelectMenuBuilder()
    const categories = Set(parts.map(p => p.stat)).sort((a, b) => a.localeCompare(b))
    categories.forEach(category => {
        categorySelector.addOptions({
            label: category,
            value: category,
            description: `${parts.filter(p => p.stat == category).length} parts`,
            emoji: {
                name: "🔧"
            }
        })
    })

    const partSelectRow = new ActionRowBuilder()
    const part_selector = new StringSelectMenuBuilder()
        .setCustomId(customid)
        .setPlaceholder(placeholder)
        .setMinValues(min ?? 1)
        .setMaxValues(max ?? 1)

    return [partCategoryRow, partSelectRow]
}

//which bribe-discounting abilities are live on this challenge, and what they are
//called. Citizenship and Smuggling Routes both used to zero delta.cost silently,
//so the player read a 5,000 placeholder next to a free button with nothing saying
//why -- every caller now has the ability's name to print.
exports.bribePerks = function ({ current_challenge, user_profile, member, db, client, member_roles } = {}) {
    //cotm carries an array of tracks and can't be bribed, so there's no planet to read
    const track = Array.isArray(current_challenge?.track) ? null : current_challenge?.track
    const planet_index = track == null ? null : tracks[track]?.planet
    const planet = planet_index == null ? null : planets[planet_index]
    const perks = {
        planet,
        citizen: false,
        outlander: false,
        title: null,
        smuggling: !!user_profile?.effects?.smuggling_routes
    }
    if (!planet) {
        return perks
    }
    //a citizenship counts only while it is both unlocked and actually worn. An
    //interaction's own member list is fresher than any cache -- db.user[..].discord.roles
    //is only refreshed by update_users at boot, so a role equipped this session isn't
    //in it yet
    const held = p => {
        if (!user_profile?.effects?.[exports.planetKey(p)]) {
            return false
        }
        return member_roles
            ? member_roles.some(r => r.id === p.role)
            : exports.hasRole({ client, db, guild: current_challenge.guild, member, role: p.role })
    }
    perks.citizen = held(planet)
    perks.title = perks.citizen ? planet.citizen : null
    //Outlander: a citizenship worn somewhere else marks you as the offworlder who turned
    //up with money. Holding none at all is nobody's problem, so it carries no surcharge
    perks.outlander = !perks.citizen && planets.some((p, i) => i !== planet_index && held(p))
    return perks
}

//the key a planet's collection effect and banishment record are stored under
exports.planetKey = function (planet) {
    return planet.name.toLowerCase().replaceAll(" ", "_")
}

//Everything that zeroes a bribe's price, in one place. Three separate copies of this had
//drifted apart -- the bribe button's own gate had never learned about free_bribes, so
//buying the shop's 384,000,000 "Credits WILL Do Fine" and then spending down below the
//list price took the button away entirely.
exports.freeBribes = function ({ user_profile, perks } = {}) {
    return !!perks?.citizen || !!user_profile?.effects?.free_bribes
}

//Quiet Routes covers a track swap that never leaves the planet the challenge is on
exports.quietSwap = function ({ current_challenge, user_profile, perks, track } = {}) {
    const smuggling = perks ? perks.smuggling : !!user_profile?.effects?.smuggling_routes
    return !!smuggling && tracks[track]?.planet == tracks[current_challenge.track]?.planet
}

//what a bribe adds to the player's heat. Free bribes still run hot -- citizenship and
//Smuggling Routes discount the cost, and only the modifiers in the tuning touch the heat.
//Reads delta.smuggled rather than delta.discounts: the latter is display text.
exports.bribeHeat = function ({ delta, perks, user_profile } = {}) {
    if (!delta?.changes?.length) {
        return 0
    }
    //anything in changes[] that isn't the track or the racer is a condition key
    //(nu, mirror, laps, ...), so GAIN stays the one place the numbers live
    const gains = delta.changes
        .map(change => (heat_tuning.GAIN[change] ?? heat_tuning.GAIN.condition)
            //Quiet Routes: an in-system swap never leaves the planet, so nobody notices
            * (change == 'track' && delta.smuggled ? heat_tuning.MODIFIERS.quiet_routes : 1))
        //a change worth no heat is not a change the host noticed, so it doesn't take up a
        //slot in the ranking below -- see STACKING in the tuning
        .filter(gain => gain > 0)
        //most expensive first, so the order the player happened to stage things in can't
        //decide which element gets the full-price slot
        .sort((a, b) => b - a)

    //diminishing returns within the one bribe: the nth element is billed at falloff^(n-1),
    //floored so nothing is ever free. All of it lives in heat_tuning.STACKING
    const falloff = heat_tuning.STACKING?.falloff ?? 1
    const min_factor = heat_tuning.STACKING?.min_factor ?? 1
    let heat = gains.reduce((sum, gain, i) => sum + gain * Math.max(Math.pow(falloff, i), min_factor), 0)
    if (perks?.citizen) {
        heat *= heat_tuning.MODIFIERS.home_turf
    } else if (perks?.outlander) {
        heat *= heat_tuning.MODIFIERS.outlander
    }
    return Math.round(heat)
}

//compute what a staged bribe selection would change and what it costs.
//selection: { track: ['5']|[], racer: ['2']|[], condition: ['nu','laps_2',...]|null }
//the condition select uses desired-state semantics (its defaults mirror the
//challenge's current conditions); null means the select was never rendered
//full_cost is what the bribe would have cost with no abilities in play, and discounts
//names the ones that brought it down -- both are for display only. smuggled is the
//structured form of "Quiet Routes covered this", which bribeHeat needs.
exports.bribeDelta = function ({ current_challenge, user_profile, selection = {}, perks = null } = {}) {
    const c = current_challenge.conditions ?? {}
    const delta = { cost: 0, full_cost: 0, changes: [], discounts: [], smuggled: false, update: {}, error: null }

    if (selection.track?.length && Number(selection.track[0]) !== current_challenge.track) {
        const t = Number(selection.track[0])
        delta.update.track = t
        delta.update.track_bribe = true
        //Smuggling Routes: same-planet track bribes are free
        const free = exports.quietSwap({ current_challenge, user_profile, perks, track: t })
        delta.full_cost += truguts.bribe_track
        delta.cost += free ? 0 : truguts.bribe_track
        if (free) {
            delta.smuggled = true
            delta.discounts.push('Smuggling Routes')
        }
        delta.changes.push('track')
    }
    const target_track = delta.update.track ?? current_challenge.track

    if (selection.racer?.length && Number(selection.racer[0]) !== current_challenge.racer) {
        delta.update.racer = Number(selection.racer[0])
        delta.update.racer_bribe = true
        delta.full_cost += truguts.bribe_racer
        delta.cost += truguts.bribe_racer
        delta.changes.push('racer')
    }

    //Altered Deal: condition changes cost a track bribe each
    if (selection.condition && user_profile?.effects?.altered_deal && !current_challenge.condition_bribe) {
        const lap_values = selection.condition.filter(v => v.startsWith('laps_'))
        if (lap_values.length > 1) {
            delta.error = 'Select only one lap count'
        }
        const desired = {
            nu: selection.condition.includes('nu'),
            mirror: selection.condition.includes('mirror'),
            backwards: selection.condition.includes('backwards'),
            skips: selection.condition.includes('skips') && !!tracks[target_track]?.parskiptimes,
            laps: lap_values.length == 1 ? Number(lap_values[0].replace('laps_', '')) : 3
        }
        //a track with no skip goal times clears skips for free further down, so don't
        //bill the removal as a condition change on top of the track bribe
        const skips_forced_off = !tracks[target_track]?.parskiptimes
        const changed = ['nu', 'mirror', 'backwards', 'skips'].filter(k => desired[k] !== !!c[k] && !(k == 'skips' && skips_forced_off))
        if (desired.laps !== (c.laps ?? 3)) {
            changed.push('laps')
        }
        if (changed.length) {
            delta.update.conditions = { ...c, ...desired }
            //store which conditions changed (truthy, so the once-per-challenge gate still works)
            delta.update.condition_bribe = changed
            delta.full_cost += changed.length * truguts.bribe_track
            delta.cost += changed.length * truguts.bribe_track
            delta.changes.push(...changed)
        }
    }

    //a track change can strand an active skips condition on a track with no skip goal times
    if (delta.update.track !== undefined && !tracks[target_track]?.parskiptimes && (delta.update.conditions ?? c).skips) {
        delta.update.conditions = { ...(delta.update.conditions ?? c), skips: false }
    }

    //Credits WILL Do Fine: the shop item zeroes every bribe everywhere. It still runs
    //hot, which is the only reason it can be sold at all -- see docs/heat.md 1.
    if (user_profile?.effects?.free_bribes && delta.cost) {
        delta.discounts.push('Credits WILL Do Fine')
        delta.cost = 0
    }

    //Citizenship: free bribes on the citizen planet's tracks while the role is equipped.
    //Only credit it with what it actually saved -- a track bribe already made free by
    //Smuggling Routes isn't its doing
    if (perks?.citizen) {
        if (delta.cost) {
            delta.discounts.push(perks.title ?? 'Citizenship')
        }
        delta.cost = 0
    }
    return delta
}

//staged bribe UI: selections are held in the selects' defaults and only applied
//when the Bribe button is pressed
exports.bribeComponents = function ({ current_challenge, user_profile, selection = {}, perks = null } = {}) {
    let components = []
    const track_sel = selection.track ?? []
    const racer_sel = selection.racer ?? []
    const free = exports.freeBribes({ user_profile, perks })

    //the placeholder carries the baseline price -- citizenship zeroes every bribe on
    //its planet, so that's uniform and belongs there. Options annotate only the rows
    //that differ from it: Smuggling Routes frees exactly the in-system track swaps,
    //which no single placeholder can express, and the challenge's own track and racer
    //are options that cost nothing because bribing to them is a no-op
    const free_note = free ? `Free · ${perks?.title ?? (user_profile?.effects?.free_bribes ? 'Credits WILL Do Fine' : 'Citizenship')}` : null
    const track_price = t => t === current_challenge.track
        ? 'Current'
        : (!free && exports.quietSwap({ current_challenge, user_profile, perks, track: t }) ? 'Free · Smuggling Routes' : null)
    const racer_price = r => r === current_challenge.racer ? 'Current' : null

    if (!current_challenge.track_bribe) {
        components.push(...exports.trackSelector({ customid: 'challenge_random_bribe_track', placeholder: `Bribe Track (${free_note ?? `📀${number_with_commas(truguts.bribe_track)}`})`.slice(0, 150), min: 0, max: 1, selected: track_sel, price: track_price }))
    }
    if (!current_challenge.racer_bribe) {
        components.push(...exports.racerSelector({ customid: 'challenge_random_bribe_racer', placeholder: `Bribe Racer (${free_note ?? `📀${number_with_commas(truguts.bribe_racer)}`})`.slice(0, 150), min: 0, max: 1, selected: racer_sel, price: racer_price }))
    }
    //Altered Deal: multi-select of the challenge's desired conditions
    if (user_profile?.effects?.altered_deal && !current_challenge.condition_bribe) {
        const c = current_challenge.conditions ?? {}
        //skips availability follows the staged target track
        const target_track = track_sel.length ? Number(track_sel[0]) : current_challenge.track
        //until the player edits the set, defaults mirror the current conditions
        const desired = selection.condition ?? [
            ...(c.nu ? ['nu'] : []),
            ...(c.mirror ? ['mirror'] : []),
            ...(c.backwards ? ['backwards'] : []),
            ...(c.skips ? ['skips'] : []),
            ...((c.laps ?? 3) !== 3 ? [`laps_${c.laps}`] : [])
        ]
        const options = [
            { label: 'No Upgrades', value: 'nu', emoji: { name: '🔧' } },
            { label: 'Mirror Mode', value: 'mirror', emoji: { name: '🪞' } },
            { label: 'Backwards', value: 'backwards', emoji: { name: '🔙' } },
            ...(tracks[target_track]?.parskiptimes ? [{ label: 'Skips', value: 'skips', emoji: { name: '⏭' } }] : []),
            ...[1, 2, 4, 5].map(l => ({ label: `${l} Lap${l > 1 ? 's' : ''}`, value: `laps_${l}`, emoji: { name: '🔁' } }))
        ].map(o => ({ ...o, default: desired.includes(o.value) }))
        components.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
            .setCustomId('challenge_random_bribe_condition')
            .setPlaceholder(`Bribe Conditions (${free_note ?? `📀${number_with_commas(truguts.bribe_track)} per change`})`.slice(0, 150))
            .setMinValues(0)
            .setMaxValues(options.length)
            .addOptions(...options)))
    }

    //nothing left to bribe on this challenge
    if (!components.length) {
        return components
    }

    const delta = exports.bribeDelta({ current_challenge, user_profile, selection, perks })
    //the button is where the player reads the final numbers, so it's also where the
    //ability that changed them has to be named. The heat clause is what this bribe adds to
    //the gauge rather than the odds it faces: the gauge itself carries the risk, and a
    //player choosing what to bribe needs to know what it will cost them in heat
    const heat_gain = exports.bribeHeat({ delta, perks, user_profile })
    const label_parts = [delta.cost || !delta.discounts.length
        ? `📀${number_with_commas(delta.cost)}`
        : 'Free']
    if (delta.discounts.length) {
        label_parts.push(...delta.discounts)
    }
    if (heat_gain > 0) {
        label_parts.push(`🔥+${heat_gain}`)
    }
    const bribe_label = `Bribe (${label_parts.join(' · ')})`
    const BribeButton = new ButtonBuilder()
        .setCustomId('challenge_random_bribe_submit')
        .setStyle(ButtonStyle.Success)
        .setLabel((delta.error ?? bribe_label).slice(0, 80))
        .setDisabled(!!delta.error || !delta.changes.length)
    const CancelButton = new ButtonBuilder()
        .setCustomId('challenge_random_bribe_cancel')
        .setStyle(ButtonStyle.Secondary)
        .setLabel('Cancel')
    components.push(new ActionRowBuilder().addComponents(BribeButton, CancelButton))
    return components
}

exports.menuEmbed = function ({ db } = {}) {
    const typemap = {
        cotd: ':game_die: Daily: ',
        cotm: ':game_die: Monthly: ',
        open: '',
        abandoned: ''
    }

    const abandoned_challenges = `${Object.values(db.ch.challenges).filter(c => exports.isActive(c) && c.type == 'abandoned' && c.channel == '551786988861128714' && c.url).slice(-10).map(c => `${typemap[c.type]}[${exports.generateChallengeTitle(c)}](${c.url})`).join("\n")}`
    const open_challenges = `${Object.values(db.ch.challenges).filter(c => exports.isActive(c) && ['open', 'cotd', 'cotm'].includes(c.type) && c.channel == '551786988861128714' && c.url).map(c => `${typemap[c.type]}[${exports.generateChallengeTitle(c)}](${c.url})`).join("\n")}`
    const myEmbed = new EmbedBuilder()
        .setAuthor({ name: "Random Challenge", iconURL: "https://em-content.zobj.net/thumbs/120/twitter/322/game-die_1f3b2.png" })
        .setTitle("<:menu:862620287735955487> Menu")
        .setColor("#ED4245")
        .setDescription(`This is the Random Challenge menu. From here, you can access all options related to random challenges. Press the **Play** button to get rollin'.\n\n${abandoned_challenges.length ? `**Abandoned Challenges**\n${abandoned_challenges}\n\n` : ""}**Open Challenges**\n${open_challenges}\n\n*${tips[Math.floor(Math.random() * tips.length)]}*`)
        .setFooter({ text: "/challenge random" })
    return myEmbed
}

exports.menuComponents = function () {
    const row1 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_play")
                .setLabel("Play")
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🎲')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_shop")
                .setLabel("Shop")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🛒')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_inventory")
                .setLabel("Inventory")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🎒')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_profile")
                .setLabel("Profile")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('👤')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_about")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('❔')
        )
    // .addComponents(
    //     new ButtonBuilder()
    //         .setCustomId("challenge_random_settings_initial")
    //         .setLabel("Settings")
    //         .setStyle(ButtonStyle.Secondary)
    //         .setEmoji('⚙️')
    // )

    const row2 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_leaderboard")
                .setLabel("Leaderboard")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🏆')
        )

    return [row1, row2]
}

exports.shopOptions = function ({ user_profile, player, db, selection } = {}) {
    const banished = exports.banishment(user_profile)
    return [
        {
            label: `Hint`,
            value: 'hint',
            pricemap: true,
            price: truguts.hint,
            description: "Get a hint for incomplete achievements",
            info: "Hints help you narrow down what challenges you need to complete for :trophy: **Achievements**. The more you pay, the better the hint.",
            fields: [{ name: 'Additional Effect', value: "Complete the **Star Wars Episode I: Racer: The Movie** collection to get an additional clue: *Trivia Buff - Get an extra clue on all your Hints and Bounties*" }],
            emoji: {
                name: "💡"
            },
            options: exports.hintComponents({ db, user_profile, player })
        },
        {
            label: `Bounty`,
            value: 'bounty',
            pricemap: true,
            price: truguts.hint,
            description: "Take on a challenge bounty, find it, and claim your prize!",
            info: "Challenge Bounty is a way to earn big truguts fast. Based on your hint selection, Botto hides a large trugut bonus on a random challenge.",
            fields: [{ name: 'Additional Effect', value: "Complete the **Star Wars Episode I: Racer: The Movie** collection to get an additional clue: *Trivia Buff - Get an extra clue on all your Hints and Bounties*" }],
            emoji: {
                name: "🎯"
            },
            options: exports.huntComponents(user_profile)
        },
        {
            label: `Botto Lotto Ticket`,
            value: 'lotto',
            price: truguts.lotto,
            description: "Guess the tracks for the monthly challenge and win big",
            info: "Every month, a random multi-track challenge is generated with 4 - 10 tracks. Enter a Botto Lotto ticket with 7 track guesses.\n• For each track you get correct, earn `📀20,000`.\n• If all tracks on your ticket are in the monthly or vice versa, earn a grand prize of `📀1,000,000!`\n• Only one ticket per user per month.",
            emoji: {
                name: "🎫"
            },
            options: exports.trackSelector({ customid: 'challenge_random_shop_2', placeholder: 'Select Tracks', min: 7, max: 7 })
        },
        {
            label: `Grand Opening`,
            value: 'grandopening',
            pricemap: true,
            pricerow: 3, //the fee is the bonus's, in the second menu
            price: Object.fromEntries(Object.entries(opening_bonuses).map(([key, b]) => [key, b.fee])),
            description: "Open one of your challenges to everyone, with a bonus",
            info: "Open a challenge your syndicate controls to everyone for 24 hours. Investors earn their usual cut from everyone who races it, and a bonus gives people a reason to.\n• Pick one of your 25 most recently invested-in challenges, then one bonus. The fee is charged when it opens.\n• A pot is split evenly between everyone who raced when the opening closes. If nobody does, you get it back.\n• An Ace bounty is a pot for everyone who beats the Ace's time from when it opened.\n• Streak saver repairs a racer's latest day streak if it broke in the last 30 days, once every 30 days. Everyone else gets a 🛡️ shield that covers their next missed day.\n• You don't get your own bonus.\n• One Grand Opening a day.",
            emoji: {
                name: "🎉"
            },
            options: selection?.[1]?.[0] == 'grandopening' ? exports.openingComponents({ db, member: player, selection }) : undefined
        },
        {
            label: `Shuffle Banner`,
            value: 'shuffle_banner',
            price: truguts.shuffle,
            description: "Set a new random banner for the server",
            info: "Tired of the current banner? Give us a new one!\nFree to <@&586060902453739530> (server boosters)",
            emoji: {
                name: "🚩"
            }
        },
        {
            label: `Trendy Transmission`,
            value: 'trendy_transmission',
            price: 5000,
            description: "Send a fancy embed message like Botto",
            info: "Send your own embed message using Botto. This fancy message format is sure to catch a reader's eye.",
            emoji: {
                name: "✉"
            }
        },
        {
            label: `Declare Rival`,
            value: 'rival',
            price: 7000,
            description: "Declare your rival and earn a bonus when you bop them",
            info: "Select a player. When you beat their time on a challenge, you'll earn a special bonus. You can only have one rival at a time.",
            fields: [{ name: 'Additional Effect', value: "Complete the **Grudge Matches** collection to maximize your rival bonus: *Bitter Rivalry - earn what your rival earned as a bonus*" }],
            emoji: {
                name: "🆚"
            },
            options: exports.userPicker({ selection, row: 2, customid: 'challenge_random_shop_2', placeholder: 'Declare your Rival', db })
        },
        {
            label: `Flavor Text`,
            value: 'flavor',
            price: 10000,
            description: "Submit a quote, game tip, or fun fact",
            info: "Submit your own quote, game tip, or fun fact to be randomly used at the top of a challenge.",
            emoji: {
                name: "✒️"
            },
            options: exports.flavorTextComponents({ selection })
        },
        {
            label: `Submit a Banner`,
            value: 'submit_banner',
            price: 20000,
            description: "Submit a banner",
            info: "Submit your own image to be randomly used as the daily banner.",
            emoji: {
                name: "🚩"
            },
        },
        {
            label: `Have a Clue`,
            value: 'clue',
            price: 30000,
            description: "Submit a clue",
            info: "Submit your own clue to be used in Hints and Bounties.",
            emoji: {
                name: "💡"
            },
            options: exports.clueComponents({ selection })
        },
        /* player sponsorship disabled
        {
            label: `Sponsor Player`,
            value: 'sponsorplayer',
            price: truguts.sponsor,
            pricemap: true,
            description: 'Sponsor a player and earn truguts!',
            info: "Contribute truguts to a player of your choice and earn a percentage of their earnings every time they complete a challenge.\n`📀50,000` - 5%\n`📀100,000` - 10%\n`📀200,000` - 20%",
            fields: [{ name: 'Additional Effect', value: "Complete the **Space Bar** collection to maximize your sponsor take: *Sorry About the Mess - Collect up to 10% of what rivals invest in your challenges*" }],
            emoji: {
                name: "📣"
            },
            options: exports.sponsorPlayerComponents({ selection, db })
        },
        */
        {
            label: `Life Debt`,
            value: 'debt',
            price: 99999,
            description: "Go into debt",
            info: "This is a terrible financial decision. As long as you don't already have negative truguts, Botto will allow you to make purchases beyond what you can afford granted your balance doesn't drop below `-📀1,000,000`",
            emoji: {
                name: "💸"
            }
        },
        {
            label: `Botto Buddy`,
            value: 'buddy',
            price: 150000,
            description: "Botto mimics your reactions to messages",
            info: "Every time you react to a message in the Star Wars Episode I: Racer discord, Botto will react with the same emote. One-time purchase.",
            emoji: {
                name: "👥"
            }
        },
        {
            label: `Emoji Role Icon`,
            value: 'roleicon',
            price: 200000,
            description: "Pick a server emoji to use as your role icon",
            info: "Enter the name of a non-animated server emoji to add as an icon next to your name. Multiple icons can be purchased and equiped/unequiped in your **🎒 Inventory**. Racer flag icons are free roles in <id:customize>\nFree to <@&586060902453739530> (server boosters)",
            emoji: {
                name: "✨"
            }
        },
        {
            label: `Change Botto's Color`,
            value: 'bottocolor',
            price: 300000,
            description: "Set a new role color for the Techno-Toydarian",
            info: "Enter a hex code and change Botto's role color.",
            emoji: {
                name: "🌈"
            }
        },
        {
            label: `Extended Timer`,
            value: 'timer',
            price: 500000,
            description: "Extend the time limit for private challenges",
            info: "Extend the time limit for private challenges from 15 minutes to 30 minutes. One-time purchase.",
            emoji: {
                name: "⏳"
            }
        },
        {
            label: `A Friend in Greed`,
            value: 'friend',
            price: 600000,
            description: "Botto will be more cooperative to you in chat",
            info: "Botto will no longer resort to chance cubes and guilting you into giving him truguts when being asked questions in chat. He'll treat you as his favorite customer.",
            emoji: {
                name: "💖"
            }
        },
        {
            label: `Protocol Droid`,
            value: 'protocol',
            price: 800000,
            description: "Botto reacts to messages containing a given phrase",
            info: "Enter a word/phrase and an emoji. Messages containing your input will get a reaction from Botto featuring the selected emoji.",
            emoji: {
                name: "💭"
            }
        },
        {
            label: `Made to Suffer`,
            value: 'suffer',
            price: 1000000,
            description: "Botto replies to messages containing a given phrase",
            info: "Enter a word/phrase and a reply. Botto replies the first time each player says the phrase, and it counts toward the replies they've collected.",
            emoji: {
                name: "💬"
            }
        },
        {
            label: `Trugut Cloner`,
            value: 'multiply',
            pricemap: true,
            price: { "2": 1000000, "4": 2000000, "6": 8000000, "8": 48000000, "10": 384000000 },
            description: "Multiply your trugut winnings",
            info: "Multiply your trugut winnings! Only applies to truguts earned from submitting times. Multipliers stack.",
            emoji: {
                name: "✖️"
            },
            options: exports.multiplierComponents({ selection })
        },
        // {
        //     label: `Nav Computer`,
        //     value: 'homing',
        //     pricemap: true,
        //     price: { "1": 2000000, "2": 8000000, "3": 48000000 },
        //     description: "Navigate your way through a galaxy of random challenges",
        //     info: "Mid Rim Territories: Botto will only roll challenges that apply to unearned achievements.\n" +
        //         "Outer Rim Territories: Botto will only roll challenges that the user has not played.\n" +
        //         "Unknown Regions: Botto will only roll challenges that have no submissions.\n\nAll effects can be enabled or disabled in settings.",
        //     emoji: {
        //         name: "🧭"
        //     },
        //     options: exports.navComponents({ context: 'shop' })
        // },
        // {
        //     label: `Mind Tricks`,
        //     value: 'tricks',
        //     pricemap: true,
        //     price: { "1": 2000000, "2": 8000000, "3": 48000000 },
        //     description: "Wave your hand like a Jedi",
        //     info: "free rerolls\n free bribes\n\n no sabotage\n no sponsorships",
        //     emoji: {
        //         name: "🧠"
        //     },
        //     options: exports.navComponents({ context: 'shop' })
        // },
        // {
        //     label: `No Longer a Slave`,
        //     value: 'rerolls',
        //     price: 384000000,
        //     description: "Never pay for rerolls again",
        //     info: "Rerolls are forever free. One-time purchase.",
        //     emoji: {
        //         name: "🔄"
        //     }
        // },
        //Credits WILL Do Fine stays shelved. Heat made it sellable in principle -- a free
        //bribe still runs just as hot -- but free bribes are worth about 10,000 truguts a
        //challenge, which no penalty tuning can tax back: the best play with it is to bribe
        //every single challenge at max heat for roughly 2.4x what anyone else earns.
        //bribeDelta still honours effects.free_bribes, so anyone already holding the flag
        //gets what it promised. It just isn't on the shelf.
        // {
        //     label: `Credits WILL Do Fine`,
        //     value: 'bribes',
        //     price: 384000000,
        //     description: "Never pay for bribes again",
        //     info: "Go to whatever challenge of your choosing at no charge. Bribes still raise your heat. One-time purchase.",
        //     emoji: {
        //         name: "💰"
        //     }
        // },
        //Amnesty only exists while there is a banishment to lift, and its price is the
        //fine the host set rather than a shop number
        ...(banished ? [{
            label: `Amnesty`,
            value: 'amnesty',
            price: banished.fine ?? heat_tuning.BANISHMENT.fine,
            description: `Buy back your ${banished.title ?? 'citizen'} role`,
            info: `Pay off the host and get your citizen role back. You can also earn it back for free by finishing ${banished.clean_needed} more challenge${banished.clean_needed == 1 ? '' : 's'} on that planet without bribing.`,
            emoji: {
                name: "🏡"
            }
        }] : []),
        // {
        //     label: `Peace Treaty`,
        //     value: 'peace',
        //     price: 384000000,
        //     description: "Protect yourself against trugut sabotage",
        //     info: "Tired of getting sabotaged by your fellow racers? Sign this peace treaty and you can never sabotage or be sabotaged again. One-time purchase.",
        //     emoji: {
        //         name: "🕊"
        //     }
        // },

        {
            label: `Trillion Trugut Tri-Coat`,
            value: 'paint',
            price: 1000000000000,
            description: "Your own custom role color",
            info: "After years of slavery to Botto and the random challenges, you can finally afford a decent paint job. Color can be changed at any time. One-time purchase.",
            emoji: {
                name: "🎨"
            }
        },
    ]
}

exports.shopComponents = function ({ user_profile, selection, shoptions, purchased }) {
    const row1 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_play")
                .setLabel("Play")
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🎲')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_shop")
                .setLabel("Shop")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🛒')
                .setDisabled(true)
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_inventory")
                .setLabel("Inventory")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🎒')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_profile")
                .setLabel("Profile")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('👤')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_about")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('❔')
        )

    const row2 = new ActionRowBuilder()

    const shop_select = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_1')
        .setPlaceholder(exports.currentTruguts(user_profile) < 100 ? 'Get lost! Come back when you got some money!' : shoplines[Math.floor(Math.random() * shoplines.length)])
        .setMinValues(1)
        .setMaxValues(1)
    shoptions.forEach(option => {
        shop_select.addOptions(option)
    })
    row2.addComponents(shop_select)

    const comp = [row1, row2]

    let options = shoptions.find(s => s.value == [selection[1]?.[0]])?.options
    if (options) {
        comp.push(...options)
    }
    let selectable = []

    comp.forEach((row, i) => {
        row.components.filter(c => c.options).forEach(c => {
            let max = c.data.max_values
            c.options?.forEach(o => {
                if (max && (o.data.value == selection[i] || selection[i]?.includes(o.data.value))) {
                    o.setDefault(true)
                    max--
                }
            })
            let selectmap = c.options.map(o => o.data.default)
            selectable.push(selectmap.includes(true) && selectmap.filter(f => f)?.length >= c.data.min_values)
        })
    })

    const purchase = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId("challenge_random_shop_purchase")
            .setLabel("Purchase") //purchased ? 'Purchased' : 
            .setStyle(ButtonStyle.Success)
            .setDisabled(selectable.includes(false)) // || purchased
    )

    comp.push(purchase)
    return comp
}

//Discord's limit for an embed field value. Over it, addFields throws and takes the entire
//embed with it -- so a field that can grow with the player's inventory has to be clamped
//before it gets there, not hoped about.
exports.FIELD_MAX = 1024

//trim to the last whole line that fits, so a truncated list never ends mid-task, and mark
//what was dropped. Returns '' for empty input: an empty field value is rejected too.
exports.clampField = function (text, max = exports.FIELD_MAX) {
    const value = String(text ?? '')
    if (!value.trim()) {
        return ''
    }
    if (value.length <= max) {
        return value
    }
    const tail = '\n-# ...'
    const lines = value.slice(0, max - tail.length).split('\n')
    //drop the line the slice landed in the middle of
    lines.pop()
    return (lines.join('\n').trimEnd() || value.slice(0, max - tail.length)) + tail
}

exports.inventoryEmbed = function ({ user_profile, selection, name, avatar }) {
    let section = selection[1]?.[0]
    let s_selection = selection[2]?.[0]
    let collections = exports.Collections()
    section = inventorySections.find(s => s.value == section)
    let in_repairs = exports.getProfileItems({ user_profile }).filter(i => exports.isDroid({ item: i }) && i.repairing)
    const myEmbed = new EmbedBuilder()
        .setAuthor({ name: `${name}'s Inventory`, iconURL: avatar })
        .setTitle(":school_satchel: Inventory")
        .setDescription("You've got a-lots of junk!")
        .setColor("#ED4245")

    if (section) {
        myEmbed
            .setTitle(`${section.emoji.name} ${section.label}`)
            .setDescription(section.info)
        if (section.value == 'droids' && in_repairs.length) {
            let additional = ''
            let repair_map = in_repairs.map(droid => {
                return ({
                    name: droid.nick ? droid.nick : items.find(i => i.id == droid.id).name,
                    tasks: droid.tasks ? Object.values(droid.tasks).filter(t => !t.complete).map(t => {
                        let profile_item = user_profile.items[t.part]
                        let part = items.find(i => i.id == profile_item.id)
                        let part_obj = { ...part, ...profile_item }
                        if (t.date) {
                            let complete_date = t.date + exports.repairDuration({ repair_speed: exports.repairAbility({ droid, user_profile }).speed, health: profile_item.health })
                            part_obj.end_date = complete_date
                        }
                        return (
                            part_obj
                        )
                    }) : []
                })
            }).sort((a, b) => a.tasks?.[0]?.end_date - b.tasks?.[0]?.end_date)
            if (repair_map.length > 5) {
                additional = `\n\n+${repair_map.slice(5).map(r => r.tasks).length} additional tasks`
                repair_map = repair_map.slice(0, 5)
            }
            repair_map = repair_map.map(droid => `**${droid.name}**\n${droid.tasks.map(t => `<a:sparks:672640526444527647> ${t.name}${t.end_date ? ` <t:${Math.round(t.end_date / 1000)}:R>` : ''}`).join("\n")}`).join("\n")
            //Discord rejects a field value over 1,024 characters and the whole embed
            //throws with it, taking the inventory down rather than the field. Five droids
            //with a long queue each clears that easily -- and a player who has just opened
            //a stockpile of coffers has a lot of damaged parts to queue -- so trim to the
            //last whole task line that fits and say what didn't.
            const tasks_value = exports.clampField(repair_map + additional)
            if (tasks_value) {
                myEmbed.addFields({
                    name: 'Current Tasks',
                    value: tasks_value
                })
            }
        }
        if (section.value == 'duplicates') {
            myEmbed.setFooter({ text: `Scrap: ${Object.values(user_profile.items ?? {}).filter(i => exports.usableItem({ item: i }) && !i.locked && i.id == 70).length}\nTruguts: 📀${number_with_commas(exports.currentTruguts(user_profile))}\n♦ indicates an item is needed for a collection` })
        }
        if (section.value == 'droids') {
            let droid_key = s_selection
            let droid_item = droid_key ? user_profile.items?.[droid_key] : null
            let droid = droid_item ? { ...items.find(i => i.id == droid_item.id), ...droid_item } : null
            if (droid?.display_image) {
                myEmbed.setThumbnail(droid.display_image)
            }

        }
        if (section.value == 'collections' && ![null, undefined, ''].includes(s_selection)) {
            let selected_collection = collections[Number(s_selection)]
            if (selected_collection && !user_profile.effects?.[selected_collection.key] && exports.collectionReward({ user_profile })[selected_collection.key]) {
                let conflicts = exports.collectionClaimConflicts({ user_profile, collection: selected_collection })
                if (conflicts.length) {
                    myEmbed.addFields({
                        name: '⚠️ Claiming locks items other collections need',
                        value: conflicts.map(c => `**${c.name}** — also needed for ${c.collections.join(', ')}`).join('\n').slice(0, 1024)
                    })
                }
            }
        }
        if (section.abilities.length) {
            myEmbed.addFields({
                name: 'Additional Effects', value: section.abilities.map(a => {
                    let col = collections.find(c => c.key == a)
                    return (`${user_profile.effects?.[col.key] ? ':white_check_mark:' : '❌'} ${col.reward}`)
                }).join('\n')
            })
        }
    }


    return myEmbed
}

exports.inventoryComponents = function ({ user_profile, selection, db, interaction }) {

    const row1 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_play")
                .setLabel("Play")
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🎲')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_shop")
                .setLabel("Shop")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🛒')

        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_inventory")
                .setLabel("Inventory")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🎒')
                .setDisabled(true)
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_profile")
                .setLabel("Profile")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('👤')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_about")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('❔')
        )
    const row2 = new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
            .setCustomId('challenge_random_inventory_1')
            .setPlaceholder("Inventory")
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(...inventorySections)
    )
    let comp = [row1, row2]
    if (selection[1]?.[0] == 'collections') {
        comp.push(...exports.collectionComponents({ user_profile }))
        if (![null, undefined, ''].includes(selection[2])) {
            comp.push(...exports.itemComponents({ user_profile, selection }))
        }
        let collections = exports.Collections()
        let selected_collection = collections[Number(selection[2])]
        let rewards = exports.collectionReward({ user_profile })
        let claimable = !rewards[selected_collection?.key]
        let already_claimed = user_profile.effects?.[selected_collection?.key]
        claimable = claimable || (already_claimed ? true : false)
        if (!user_profile.effects?.[selected_collection?.key]) {
            comp.push(new ActionRowBuilder().addComponents(new ButtonBuilder()
                .setCustomId('challenge_random_inventory_claim')
                .setLabel(already_claimed ? 'Already Claimed' : 'Claim Reward')
                .setStyle(ButtonStyle.Success)
                .setDisabled(claimable)))
        }
    } else if (selection[1]?.[0] == 'usables') {
        const usables = new StringSelectMenuBuilder()
            .setCustomId('challenge_random_inventory_2')
            .setPlaceholder("Select a usable item")
            .setMinValues(1)
            .setMaxValues(1)

        let usable_items = exports.getUsables({ user_profile })
        if (usable_items.length) {
            usables.addOptions(...usable_items)
            comp.push(new ActionRowBuilder().addComponents(usables))
        }
        let selected_usable = selection[2]?.[0] ?? null
        if (selected_usable == 'collectible_coffer') {
            const held = exports.cofferKeys({ user_profile }).length
            const OpenButton = new ButtonBuilder()
                .setCustomId("challenge_random_inventory_coffer")
                .setStyle(ButtonStyle.Primary)
                .setLabel('Open')
            const buttons = [OpenButton]
            //The bulk button only appears once there is a stockpile to drain. The count is
            //on the label because that is the number the player is deciding about -- and
            //past the batch ceiling the label says the number it will actually open, so
            //"Open All" never means anything but all of them
            if (held > 1) {
                const capped = held > exports.COFFER_BULK_LIMIT
                buttons.push(new ButtonBuilder()
                    .setCustomId("challenge_random_inventory_cofferall")
                    .setStyle(ButtonStyle.Secondary)
                    .setLabel(capped ? `Open ${number_with_commas(exports.COFFER_BULK_LIMIT)} of ${number_with_commas(held)}` : `Open All (${number_with_commas(held)})`))
            }
            comp.push(new ActionRowBuilder().addComponents(...buttons))
        } else if (selected_usable == 'sabotage_kit') {
            const OpenButton = new ButtonBuilder()
                .setCustomId("challenge_random_inventory_sabotage")
                .setStyle(ButtonStyle.Danger)
                .setLabel('Sabotage')
                .setDisabled([null, undefined, ""].includes(selection[3]?.[0]))
            comp.push(...exports.userPicker({ selection, row: 3, customid: 'challenge_random_inventory_3', placeholder: 'Select a Player to Sabotage', db }), new ActionRowBuilder().addComponents(OpenButton))
        } else if (selected_usable == 'trugut_boost') {
            const OpenButton = new ButtonBuilder()
                .setCustomId("challenge_random_inventory_boost")
                .setStyle(ButtonStyle.Primary)
                .setLabel('Use')
            comp.push(new ActionRowBuilder().addComponents(OpenButton))
        } else if (selected_usable == 'clean_record') {
            //the label carries the number, because wiping 0 heat is a wasted item
            const heat = exports.heatValue(user_profile)
            const OpenButton = new ButtonBuilder()
                .setCustomId("challenge_random_inventory_clean")
                .setStyle(ButtonStyle.Primary)
                .setLabel(heat ? `Wipe 🔥${heat}` : 'Nothing to wipe')
                .setDisabled(!heat)
            comp.push(new ActionRowBuilder().addComponents(OpenButton))
        } else if (selected_usable == 'alibi') {
            const OpenButton = new ButtonBuilder()
                .setCustomId("challenge_random_inventory_alibi")
                .setStyle(ButtonStyle.Primary)
                .setLabel(user_profile.effects?.alibi ? 'Already lined up' : 'Line one up')
                .setDisabled(!!user_profile.effects?.alibi)
            comp.push(new ActionRowBuilder().addComponents(OpenButton))
        }
    } else if (selection[1]?.[0] == 'duplicates') {
        let scrappable_items = exports.availableItemsforScrap({ user_profile })
        let collectible_items = exports.collectibleItems({ user_profile })
        let selected_item = selection[2]?.[0]
        scrappable_items = scrappable_items.map(item => {
            return ({
                label: `${item.name} ${typeof item.health == 'number' ? `(${Math.round(item.health * 100 / 255)}%)` : ''}${collectible_items.map(c => c.key).includes(item.key) ? ' ♦' : ''}`,
                value: item.key,
                description: (`📀${number_with_commas(exports.itemValue({ item }))} | ${item.description}`).slice(0, 100),
                emoji: { name: raritysymbols[item.rarity] },
                id: item.id
            })
        }).sort((a, b) => a.id - b.id)

        let dup_options = exports.paginator({ value: selected_item, array: scrappable_items })
        const dups = new StringSelectMenuBuilder()
            .setCustomId('challenge_random_inventory_2')
            .setPlaceholder("Select an item")
            .setMinValues(1)
            .setMaxValues(1)
            .addOptions(...dup_options)

        comp.push(new ActionRowBuilder().addComponents(dups))
        function getScrapValue(item) {
            return Math.round(items.find(i => i.id == item?.id)?.value * (user_profile.effects?.efficient_scrapper ? 1 : 0.5) * (typeof item?.health == 'number' ? (item.health / 255) : 1))
        }
        let scrap_value = getScrapValue(selected_item ? user_profile.items?.[selected_item] : null)
        const ScrapButton = new ButtonBuilder()
            .setCustomId("challenge_random_inventory_scrap")
            .setStyle(ButtonStyle.Danger)
            .setLabel(`Scrap ${scrap_value ? `(+📀${number_with_commas(scrap_value)})` : ''}`)
            .setDisabled([null, undefined, ""].includes(selected_item) || String(selected_item).startsWith('page_'))
        const SarlaccButton = new ButtonBuilder()
            .setCustomId('challenge_random_inventory_sarlacc')
            .setStyle(ButtonStyle.Secondary)
            .setLabel('Feed to Sarlacc')
            .setDisabled([null, undefined, ""].includes(selected_item) || String(selected_item).startsWith('page_') || !user_profile.effects?.sarlacc_snack)

        const buttonRow = new ActionRowBuilder()
        buttonRow.addComponents(ScrapButton, SarlaccButton)
        comp.push(buttonRow)
    } else if (selection[1]?.[0] == 'trade') {

        let selected_user = selection[2]?.[0]
        let main_user_items = exports.availableItemsforTrade({ user_profile })
        let main_user_needed = exports.getNeededItems({ user_profile })
        let users = Object.keys(db.user).filter(u => db.user[u].random && Object.values(db.ch.times).filter(t => t.user == db.user[u].discordID).length > 0).sort((a, b) => db.user[a].name.localeCompare(db.user[b].name))
        let descriptions = {}
        let selected_user_tradable = [{
            label: 'No Items',
            description: 'This user has no items you need for a collection. However, you can still trade with them.',
            value: 'no'
        }]
        users = users.filter(u => db.user[u].random?.items).forEach(u => {
            let user_items = exports.availableItemsforTrade({ user_profile: db.user[u].random })
            let user_needed = exports.getNeededItems({ user_profile: db.user[u].random })
            let user_tradable = []
            let main_user_tradable = []
            main_user_needed.forEach(id => {
                let needed = user_items.find(i => i.id == id && !user_tradable.map(t => t.key).includes(i.key))
                if (needed) {
                    user_tradable.push(needed)
                }
            })
            user_needed.forEach(id => {
                let needed = main_user_items.find(i => i.id == id && !main_user_tradable.map(t => t.key).includes(i.key))
                if (needed) {
                    main_user_tradable.push(needed)
                }
            })
            if (u == selected_user && user_tradable.length) {
                selected_user_tradable = user_tradable
            }
            descriptions[u] = `[${user_items.length} items] has ${user_tradable.length} item${user_tradable.length !== 1 ? 's' : ''} you need - needs ${main_user_tradable.length} item${main_user_tradable.length !== 1 ? 's' : ''} you have`
        })

        comp.push(...exports.userPicker({ selection, row: 2, customid: 'challenge_random_inventory_2', placeholder: 'Select a Player to Trade', db, descriptions }))
        if (![null, undefined, ''].includes(selected_user)) {
            comp.push(
                new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
                    .setCustomId('challenge_random_inventory_3')
                    .setPlaceholder("Browse tradable items")
                    .setMinValues(1)
                    .setMaxValues(1)
                    .addOptions(...exports.paginator({
                        value: selection[3]?.[0], array: selected_user_tradable.map(i => {
                            if (i.value == 'no') {
                                return i
                            }
                            return (
                                {
                                    label: i.name,
                                    description: i.description,
                                    value: String(i.key),
                                    emoji: { name: raritysymbols[i.rarity] }
                                }
                            )
                        })
                    }))),
                new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId("challenge_random_inventory_trade")
                        .setStyle(ButtonStyle.Primary)
                        .setLabel(`Invite to Trade`)
                        .setDisabled([null, undefined, ""].includes(selected_user) || String(selected_user).startsWith('page_')))
            )
        }
    } else if (selection[1]?.[0] == 'droids') {
        let selected_droid = selection[2]?.[0]
        let selected_part = selection[3]?.[0]
        let repairable_items = exports.availableItemsforRepairs({ user_profile })
        let droids = repairable_items.filter(i => i.repair_speed)
        let parts = repairable_items.filter(i => i.upgrade && i.health < 255)
        droids = droids.map(droid => (
            { ...droid, ...exports.repairAbility({ droid, user_profile }), level: exports.droidLevel({ droid }) }
        ))


        const droid_select = new StringSelectMenuBuilder()
            .setCustomId('challenge_random_inventory_2')
            .setPlaceholder("Select a droid")
            .setMinValues(1)
            .setMaxValues(1)
        if (droids.length) {
            droid_select.addOptions(...exports.paginator({
                value: selected_droid, array: droids.sort((a, b) => a.repair_speed - b.repair_speed).map(d => ({
                    label: `${d.nick ? d.nick : d.name}`,
                    value: d.key,
                    description: `Level ${d.level + 1} ${d.type} - ${(100 / d.speed).toFixed(1)}%/hr - ${d.tasks ? Object.values(d.tasks).filter(t => !t.complete).length : 0}/${d.parts} parts`,
                    emoji: {
                        name: raritysymbols[d.rarity]
                    }
                }))
            }))
        } else {
            droid_select.addOptions({
                value: 'no',
                label: 'No droids available',
                emoji: {
                    id: '589481340957753363'
                }
            })
        }

        comp.push(new ActionRowBuilder().addComponents(droid_select))
        const part_select = new StringSelectMenuBuilder()
            .setCustomId('challenge_random_inventory_3')
            .setPlaceholder("Select a part")
            .setMinValues(1)
            .setMaxValues(1)
        if (parts.length) {
            part_select.addOptions(...exports.paginator({
                value: selected_part, array: parts.sort((a, b) => a.health - b.health).map(p => ({
                    label: `${p.name} [${Math.round(100 * p.health / 255)}%]`,
                    value: p.key,
                    description: p.description,
                    emoji: {
                        name: raritysymbols[p.rarity]
                    }
                }))
            }))
        } else {
            part_select.addOptions({
                label: 'No parts available',
                value: 'no',
                emoji: {
                    id: '589481340957753363'
                }
            })
        }

        comp.push(new ActionRowBuilder().addComponents(part_select))
        const TaskButton = new ButtonBuilder()
            .setCustomId("challenge_random_inventory_task")
            .setStyle(ButtonStyle.Primary)
            .setLabel(`Task Repairs`)
            .setDisabled([null, undefined, "", 'no'].includes(selected_droid) || String(selected_droid).startsWith('page_') || [null, undefined, "", 'no'].includes(selected_part) || String(selected_part).startsWith('page_'))
        const NameButton = new ButtonBuilder()
            .setCustomId('challenge_random_inventory_name')
            .setStyle(ButtonStyle.Secondary)
            .setLabel('Name Droid')
            .setDisabled([null, undefined, "", 'no'].includes(selected_droid) || String(selected_droid).startsWith('page_'))
        comp.push(new ActionRowBuilder().addComponents(TaskButton, NameButton))
    } else if (selection[1]?.[0] == 'roles') {

        comp.push(exports.citizenSelector({ user_profile, interaction, context: 'inventory' }))
        comp.push(exports.emojiRoleSelector({ user_profile, interaction, context: 'inventory' }))
        const ColorButton = new ButtonBuilder()
            .setCustomId('challenge_random_inventory_tricoat')
            .setStyle(ButtonStyle.Secondary)
            .setLabel('Role Color')
        if (user_profile?.roles?.custom) {
            comp.push(new ActionRowBuilder().addComponents(ColorButton))
        }

    }

    let selectable = []
    comp.forEach((row, i) => {
        row.components.filter(c => c.options).forEach(c => {
            c.options?.forEach(o => {
                if (o.data.value.split(":")[0] == selection[i]?.[0]) {
                    o.setDefault(true)
                }
            })
            let selectmap = c.options.map(o => o.data.default)
            selectable.push(selectmap.includes(true) && selectmap.filter(f => f)?.length >= c.data.min_values)
        })
    })

    return comp
}



exports.Collections = function () {
    const coll = [...collections].sort((a, b) => a.items.length - b.items.length)
    //the planet faces carry track data but belong only to the Grand Circuit
    const faces = collections.find(c => c.key == 'grand_circuit')?.items ?? []
    planets.forEach((planet, p) => {
        coll.push({
            name: planet.name,
            value: String(coll.length),
            emoji: planet.emoji.split(":")[2].replace(">", ""),
            reward: 'Citizenship Role; 📀100,000',
            planet: true,
            key: planet.name.toLowerCase().replaceAll(" ", "_"),
            //capped at 25 (Discord select menu limit); membership is the first 25 in
            //item.js order, so append new planet items to the END of item.js or they'll
            //shift the cut-off and retroactively change who has completed the collection
            items: items.filter(i => !faces.includes(i.id) && i.track.map(track => tracks[track].planet == p).includes(true) && i.track.length < 25).slice(0, 25).map(i => i.id)
        })
    })

    return coll
}

exports.itemComponents = function ({ user_profile, selection }) {
    let selected_collection = selection[2]?.[0]
    if ([null, undefined, ""].includes(selected_collection) || isNaN(Number(selected_collection))) {
        return []
    }
    let coll = exports.Collections()
    const raritymap = {
        common: { score: 0, emoji: '🟢' },
        uncommon: { score: 1, emoji: '🔵' },
        rare: { score: 2, emoji: '🟪' },
        legendary: { score: 3, emoji: '🟡' }
    }
    //a name is revealed once ever owned, but only a free copy counts toward the collection
    const owned = Object.values(user_profile.items ?? {})
    const free_ids = exports.availableItemsforCollection({ user_profile }).map(i => i.id)
    let options = items.filter(i => coll[selected_collection]?.items.includes(i.id))
        .sort((a, b) => raritymap[a.rarity].score - raritymap[b.rarity].score)
        .map(i => (
            {
                label: owned.some(o => o.id == i.id) ? free_ids.includes(i.id) ? i.name : `${i.name} (${owned.some(o => o.id == i.id && o.locked && exports.usableItem({ item: o })) ? 'locked' : 'gone'})` : '???',
                value: String(i.id),
                emoji: raritymap[i.rarity].emoji,
                description: `📀${number_with_commas(i.value)} (${i.rarity}) `
            }))
    const item_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_inventory_3')
        .setPlaceholder("View Items")
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(...exports.paginator({ value: selection[3]?.[0], array: options }))
    const row = new ActionRowBuilder().addComponents(item_selector)
    return [row]
}

exports.collectionComponents = function ({ user_profile }) {

    let coll = exports.Collections()
    let rewards = exports.collectionReward({ user_profile })

    const collection_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_inventory_2')
        .setPlaceholder("View Collections")
        .setMinValues(1)
        .setMaxValues(1)

    let collectible_items = exports.availableItemsforCollection({ user_profile })

    coll.forEach((collection, i) => {
        const owned = collection.key == 'chance_cube' ? Math.min(3, collectible_items.filter(i => i.id == 95).length) + Math.min(3, collectible_items.filter(i => i.id == 96).length) : [...new Set(Object.values(collectible_items).map(i => i.id))].filter(i => collection.items.includes(i)).length
        const option = new StringSelectMenuOptionBuilder()
            .setLabel(`${rewards[collection.key] && !user_profile.effects?.[collection.key] ? '[CLAIM REWARD] ' : ''}${collection.name}`)
            .setValue(String(i))
            .setEmoji(user_profile.effects?.[collection.key] ? '✅' : collection.emoji)
        if (!user_profile.effects?.[collection.key]) {
            option.setDescription(`Items: ${owned}/${collection.key == 'chance_cube' ? 6 : collection.items.length} | Reward: ${collection.reward.split(" - ")[0]}`)
        }
        collection_selector.addOptions(option)
    })

    const row = new ActionRowBuilder().addComponents(collection_selector)
    return [row]
}

exports.usableItem = function ({ item } = {}) {
    return ![item.used ? true : false, item.fed ? true : false, item.scrapped ? true : false].includes(true)
}

exports.profileEmbed = function ({ name, avatar, ach_report, user_profile, stats, db, player } = {}) {
    let bet_wins = []
    // Object.values(db.ty.bets).forEach(b => {
    //     ['outcome_a', 'outcome_b'].forEach(o => {
    //         if (b[o].bets && Object.values(b[o].bets).map(i => i.discordId).includes(player)) {
    //             bet_wins.push(b[o].winner)
    //         }
    //     })
    // })
    let level = exports.playerLevel(Object.values(stats.racers).map(r => r.level))
    const replies = repliesCollected(db, player)
    const profileEmbed = new EmbedBuilder()
        .setAuthor({ name: user_profile.name, iconURL: avatar })
        .setFooter({ text: '/challenge random: profile' })
        .setColor(user_profile.color ? user_profile.color : '#DA373C')
        .setDescription(`${user_profile.bio ? `${user_profile.bio}\n\n` : ""}**Level ${level.level}**\n${level.string}\n\`📀${exports.currentTruguts(user_profile)}\``)
        .addFields({
            name: 'Overview',
            value: `Challenges: \`${stats.totals.total}\`
Playtime: \`${time_fix(stats.times.total)}\`
Longest Streak: \`${Math.max(0, ...stats.totals.streaks)} Days\`${user_profile.streak_shield ? ' 🛡️' : ''}
Achievements: \`${Object.values(ach_report).filter(a => a.count >= a.limit).length}/${Object.values(ach_report).length}\`
Items: \`${user_profile.items ? [...new Set(Object.values(user_profile.items).map(i => i.id))].length : 0}/218\`
Botto Replies: \`${replies.count}/${replies.total}\`` +
                `${bet_wins.length ? `\nBets: \`${bet_wins.filter(b => b).length}/${bet_wins.length}\`` : ''}`,
            inline: true
        }, {
            name: "Conditions",
            value: "Standard: `" + stats.totals.standard +
                "`\nSkips: `" + stats.totals.skips +
                "`\nNo Upgrades: `" + stats.totals.no_upgrades +
                "`\nNon 3-Lap: `" + stats.totals.non_3_lap +
                "`\nMirrored: `" + stats.totals.mirrored +
                "`\nBackwards: `" + stats.totals.backwards + "`",
            inline: true
        }, {
            name: "Times",
            value: "<:diamond:1136554333723435068> `" + stats.times.elite + "`\n" +
                "<:platinum:1136554336705597510> `" + stats.times.pro + "`\n" +
                "<:gold:1136554335426318406> `" + stats.times.rookie + "`\n" +
                "<:silver:1136554338895011850> `" + stats.times.amateur + "`\n" +
                "<:bronze:1136554332586786879> `" + stats.times.youngling + "`",
            inline: true
        }, {
            name: "Bonuses",
            value: `:snowflake: \`${stats.bonuses.first}\`
Bop \`${stats.bonuses.opponents_beat}\`
PB \`${stats.bonuses.pbs}\`
Non-Standard: \`${stats.bonuses.non_standard}\``,
            inline: true
        }, {
            name: "Purchases",
            value: "Rerolls: `" + stats.purchases.rerolls + "`\n" +
                "Track Bribes: `" + stats.purchases.track_bribes + "`\n" +
                "Racer Bribes: `" + stats.purchases.racer_bribes + "`\n" +
                "Hints: `" + stats.purchases.hints + "`\n",
            inline: true
        })

    return profileEmbed
}

exports.profileComponents = function ({ stats, ach_report, user_profile }) {

    const row1 = new ActionRowBuilder()

        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_play")
                .setLabel("Play")
                .setStyle(ButtonStyle.Danger)
                .setEmoji('🎲')
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_shop")
                .setLabel("Shop")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🛒')

        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_inventory")
                .setLabel("Inventory")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🎒')

        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_profile")
                .setLabel("Profile")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('👤')
                .setDisabled(true)
        )
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_about")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('❔')
        )


    const achievement_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_profile_ach')
        .setPlaceholder("View Achievement Progress")
        .setMinValues(1)
        .setMaxValues(1)

    Object.keys(ach_report).forEach(key => {
        achievement_selector.addOptions({
            label: ach_report[key].name,
            value: key,
            description: (ach_report[key].description + ": " + number_with_commas(ach_report[key].count) + "/" + number_with_commas(ach_report[key].limit)).substring(0, 50),
            emoji: {
                name: ach_report[key].count >= ach_report[key].limit ? "✅" : "🏆"
            }
        })
    })

    const row2 = new ActionRowBuilder().addComponents(achievement_selector)
    const row3 = exports.racerSelector({ customid: 'challenge_random_profile_racer', placeholder: 'View Racer Progression', min: 1, max: 1, descriptions: Object.values(stats.racers).map((r, i) => (`▶${r.plays} 👍${r.likes} 👎${r.dislikes} | ${exports.convertLevel(r.level).string}: ${levels[exports.convertLevel(r.level).level]}`).replaceAll("`", "")) })
    const row4 = exports.trackSelector({ customid: 'challenge_random_profile_track', placeholder: 'View Track Stats', min: 1, max: 1, descriptions: Object.values(stats.tracks).map(r => `▶${r.plays} 👍${r.likes} 👎${r.dislikes}`) })
    const row5 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_settings_initial")
                .setLabel("Settings")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('⚙️'),
            new ButtonBuilder()
                .setCustomId("challenge_random_profile_bio")
                .setLabel("Customize Profile")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('🏷')
        )
    return [row1, row2, row3, row4, row5].flat()
}

exports.playerLevel = function (progression) {
    function average(array) {
        return array.reduce((x, y) => x + y) / array.length
    }
    //Average *fractional* racer levels (level + progress through it) rather than
    //whole levels. Averaging whole levels discarded sub-level progress, so the
    //player level only ever moved when some racer crossed a level -- making it
    //impossible to see a rank approaching. A fractional average is never lower
    //than the whole-level one, so this can only ever raise a player's level.
    const racer_levels = Object.values(progression).map(r => {
        const l = exports.convertLevel(r)
        return l.level + (l.nextlevel > 0 ? l.sublevel / l.nextlevel : 0)
    })
    const avg = average(racer_levels)
    let level = Math.floor(avg)
    return {
        level: level + 1,
        //the fractional part of the average is progress toward the next player
        //level, which is what makes the overall bar move between challenges
        average: avg,
        progress: avg - level,
        racers: racer_levels.length,
        symbol: level_symbols[Math.min(Math.floor(level / 4), 6)],
        title: levels[Math.min(level, 24)],
        string: `${level_symbols[Math.min(Math.floor(level / 4), 6)]} *${levels[Math.min(level, 24)]}*`
    }
}

//A progress meter built from custom emoji. Pass `previous` to render the
//progress earned by this challenge in the "new" segment, so the gain is visible
//at a glance. Resolution is half a segment: the half glyphs cover a boundary
//that lands mid-segment (held->gained, gained->empty).
//NOTE: the result is emoji, so it must NOT be wrapped in backticks.
exports.progressBar = function ({ value = 0, previous = null, max = 1, width = 10 } = {}) {
    const halves = v => {
        const ratio = max > 0 ? Math.min(1, Math.max(0, v / max)) : 0
        //floor so the bar only reads full at an actual 100%
        return Math.min(width * 2, Math.floor(ratio * width * 2))
    }
    const filled = halves(value)
    //a level-up resets the scale, so clamp: everything filled now counts as new
    const held = previous == null ? filled : Math.min(filled, halves(previous))

    const state = h => h < held ? 'h' : h < filled ? 'n' : 'e'
    //every boundary has a glyph, so a bar is exact to half a segment
    const glyphs = {
        hh: bar_segments.filled,
        hn: bar_segments.filled_new_half,
        he: bar_segments.filled_half,
        nn: bar_segments.new,
        ne: bar_segments.new_half,
        ee: bar_segments.empty
    }
    let out = ''
    for (let i = 0; i < width; i++) {
        out += glyphs[state(i * 2) + state(i * 2 + 1)] ?? bar_segments.empty
    }
    return out
}

exports.convertLevel = function (int) {
    let acc = 0
    let level = { level: 0, nextlevel: 0, sublevel: 0 }
    if (int > 324) {
        let l = 25 + Math.floor((int - 325) / 25)
        //levels past 25 are a flat 25 points wide -- nextlevel is that width, not the
        //level number (consumers scale progress bars and the x/y label off it)
        level = { level: l, nextlevel: 25, sublevel: (int - 325) % 25 }
        level.string = `Level ${level.level + 1} \`${level.sublevel}/25\``
        return level
    }
    for (let i = 0; i < 25; i++) {
        if (int >= acc) {
            level = { level: i, nextlevel: (i + 1), sublevel: int - acc }
        }
        acc += (i + 1)
    }
    level.string = `Level ${level.level + 1} \`${level.sublevel}/${level.nextlevel}\``
    return level
}

exports.getStats = function ({ db, member_id, user_profile } = {}) {

    //initialize stat structure
    let stats = {
        totals: {
            total: 0,
            standard: 0,
            skips: 0,
            no_upgrades: 0,
            non_3_lap: 0,
            mirrored: 0,
            backwards: 0,
            streaks: []
        },
        times: {
            total: 0,
            elite: 0,
            pro: 0,
            rookie: 0,
            amateur: 0,
            youngling: 0
        },
        bonuses: {
            first: 0,
            opponents_beat: 0,
            pbs: 0,
            non_standard: 0,
            total_earnings: 0
        },
        purchases: {
            rerolls: 0,
            track_bribes: 0,
            racer_bribes: 0,
            hints: 0,
            total_spending: 0
        },
        racers: {},
        tracks: {}
    }
    for (let i = 0; i < 25; i++) {
        if (i < 23) {
            stats.racers[i] = { plays: 0, likes: 0, dislikes: 0, level: 0 }
        }
        stats.tracks[i] = { plays: 0, likes: 0, dislikes: 0 }
    }

    //get trugut stats
    stats.bonuses.total_earnings = user_profile.truguts_earned
    stats.purchases.total_spending = user_profile.truguts_spent

    //get purchase data
    if (user_profile.purchases) {
        Object.values(user_profile.purchases).forEach(purchase => {
            if (["Basic Hint", "Standard Hint", "Deluxe Hint"].includes(purchase.purchased_item)) {
                stats.purchases.hints++
            }
            if (purchase.purchased_item == "track bribe") {
                stats.purchases.track_bribes++
            }
            if (purchase.purchased_item == "racer bribe") {
                stats.purchases.racer_bribes++
            }
            if (purchase.purchased_item == "reroll") {
                stats.purchases.rerolls++
            }
        })
    }

    const times = Object.values(db.ch.times)

    const raced = times.filter(challenge => !Array.isArray(challenge.track) && challenge.user == member_id)
    stats.totals.streaks = streakRuns(raced.map(c => c.date), streakBridges(user_profile)).map(s => s.days)
    raced.forEach(challenge => {
        //generic stats
        stats.totals.total++
        stats.times.total += Number(challenge.time)

        stats.racers[String(challenge.racer)].plays++
        if (!Array.isArray(challenge.track)) {
            stats.tracks[String(challenge.track)].plays++
        }

        //goal times
        var goals = exports.getGoalTimes({ racer: challenge.racer, track: challenge.track, skips: challenge.conditions.skips, nu: challenge.conditions.nu, laps: challenge.conditions.laps, backwards: challenge.conditions.backwards, best: Object.values(db.ch.times).filter(c => exports.matchingChallenge(c, challenge) && c.date < challenge.date) })
        var goal_array = ["elite", "pro", "rookie", "amateur", "youngling"]
        var goal_time = null
        for (var j = goals.length - 1; j > -1; j--) {
            if (challenge.time < goals[j]) {
                goal_time = j
            }
        }
        if (goal_time !== null) {
            stats.times[goal_array[goal_time]]++
            stats.racers[String(challenge.racer)].level += (5 - goal_time)
        }

        //conditions
        if (!challenge.conditions.mirror && !challenge.conditions.nu && !challenge.conditions.skips && challenge.conditions.laps == 3 && !challenge.conditions.backwards) {
            stats.totals.standard++
        } else {
            if (challenge.conditions.skips) {
                stats.totals.skips++
                stats.bonuses.non_standard++
            }
            if (challenge.conditions.nu) {
                stats.totals.no_upgrades++
                stats.bonuses.non_standard++
            }
            if (challenge.conditions.laps !== 3) {
                challenge
                stats.totals.non_3_lap++
                stats.bonuses.non_standard++
            }
            if (challenge.conditions.mirror) {
                stats.totals.mirrored++
                stats.bonuses.non_standard++
            }
            if (challenge.conditions.backwards) {
                stats.totals.backwards++
                stats.bonuses.non_standard++
            }
        }

        hasraced = true
        var first = true
        var pb = false
        var beat = []
        times.filter(c => exports.matchingChallenge(c, challenge) && c.date < challenge.date).forEach(c => {
            first = false
            if (c.user == member_id) {
                pb = true
                if (c.time - challenge.time < 0) {
                    pb = false
                }
            } else if (c.time - challenge.time > 0 && !beat.includes(c.user)) {
                beat.push(c.user)
            }
        })
        stats.bonuses.opponents_beat += beat.length
        if (first) {
            stats.bonuses.first++
        }
        if (pb) {
            stats.bonuses.pbs++
        }
    })
    Object.values(db.ch.feedback).filter(f => f.user == member_id).forEach(f => {
        if (f.feedback == '👍') {
            stats.racers[String(f.racer)].likes++
            if (!Array.isArray(f.track)) {
                stats.tracks[String(f.track)].likes++
            }

        } else {
            stats.racers[String(f.racer)].dislikes++
            if (!Array.isArray(f.track)) {
                stats.tracks[String(f.track)].dislikes++
            }

        }
    })

    return stats
}

exports.shopEmbed = function ({ shoptions, selection, user_profile }) {
    const selected = shoptions.find(o => o.value == selection[1]?.[0])

    const myEmbed = new EmbedBuilder()
        .setAuthor({ name: "Random Challenge", iconURL: "https://em-content.zobj.net/thumbs/120/twitter/322/game-die_1f3b2.png" })
        .setTitle(":shopping_cart: " + (selected ? selected.label : 'Shop'))
        .setColor("#ED4245")
        .setDescription((selected ? selected.info : "Welcome to Botto's Shop!"))
        .setFooter({ text: `Truguts: 📀${exports.currentTruguts(user_profile)}` })

    if (selected?.fields) {
        myEmbed.addFields(...selected.fields)
    }
    return myEmbed
}

exports.playButton = function () {
    return new ButtonBuilder()
        .setCustomId("challenge_random_play")
        .setLabel("New Challenge")
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🎲')
}

exports.notYoursEmbed = function () {
    const noMoney = new EmbedBuilder()
        .setTitle("<:WhyNobodyBuy:589481340957753363> Get Your Own Challenge!")
        .setDescription("This is not your challenge. The option you selected is only available to the player who rolled this challenge. You may roll your own with the button below.")
    return noMoney
}

exports.hintComponents = function ({ user_profile, player, db } = {}) {

    const achievement_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_3')
        .setPlaceholder("Select Achievement")
        .setMinValues(1)
        .setMaxValues(1)

    const ach = exports.achievementProgress({ db, player })

    Object.keys(ach).filter(key => !user_profile.achievements?.[key] && !['big_time_swindler', 'bounty_hunter', 'bankroller_clan', 'force_sight', 'lap_god'].includes(key)).forEach(key => {
        achievement_selector.addOptions({
            label: ach[key].name,
            value: key,
            description: ach[key].description + ": " + ach[key].count + "/" + ach[key].limit,
            emoji: {
                name: "🏆"
            }
        })
    })
    const hint_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder("Select Hint")
        .setMinValues(1)
        .setMaxValues(1)
    for (i = 0; i < hints.length; i++) {
        hint_selector.addOptions(
            {
                label: hints[i].name,
                value: hints[i].value,
                description: "📀" + number_with_commas(hints[i].price) + " | " + hints[i].description,
                emoji: {
                    name: "💡"
                }
            }
        )
    }

    const row1 = new ActionRowBuilder().addComponents(achievement_selector)
    const row2 = new ActionRowBuilder().addComponents(hint_selector)
    return achievement_selector.options.length ? [row2, row1] : []
}

exports.huntComponents = function (user_profile) {
    const hint_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder("Select Bounty Type")
        .setMinValues(1)
        .setMaxValues(1)
    for (i = 0; i < hints.length; i++) {
        hint_selector.addOptions(
            {
                label: hints[i].hunt,
                value: hints[i].value,
                description: "Price: 📀" + number_with_commas(hints[i].price) + " | " + hints[i].description + " | Bonus: 📀" + number_with_commas(hints[i].bonus),
                emoji: {
                    name: "🎯"
                }
            }
        )
    }
    const row1 = new ActionRowBuilder().addComponents(hint_selector)
    return [row1]
}

exports.leaderTime = function (best) {
    const times = (best ?? []).map(b => Number(b?.time)).filter(n => Number.isFinite(n))
    return times.length ? Math.min(...times) : null
}

//The gap reads as a duration, so it reuses time_fix -- a gap over a minute comes
//out as 1:02.500 rather than 62.500.
exports.timeGap = function ({ time, leader, show } = {}) {
    if (!show || leader === null) {
        return ''
    }
    const n = Number(time)
    if (!Number.isFinite(n) || n <= leader) {
        return ''
    }
    return '`+' + time_fix(n - leader) + '`'
}

//A profile that has never touched the dropdown has no key at all, so an absent
//setting falls back to its default rather than to plain "on" -- Time Difference
//ships off, the rest ship on. The selector's checkmarks read the same function,
//so what the dropdown shows is always what the renderer does.
exports.showsSetting = function (user_profile, setting) {
    return (user_profile?.settings?.[setting] ?? settings_default[setting]) !== false
}

//Discord rejects a select whose default count is over its own max_values, and it
//rejects the entire message with it -- so a menu whose defaults are read off live
//state (the roles a member is wearing right now) can't assume that state stayed
//within the menu's limit. Keep the first `max` defaults and clear the rest.
exports.clampDefaults = function (options, max = 1) {
    let left = max
    return (options ?? []).map(o => {
        if (!o?.default) {
            return o
        }
        if (left > 0) {
            left--
            return o
        }
        return { ...o, default: false }
    })
}

//The citizen and emoji-icon role selectors are shared by the inventory's Roles
//section and the settings panel, so the same menu appears wherever roles are
//managed. `context` only picks the custom id prefix -- both routes run the same
//equip helpers below.
exports.citizenSelector = function ({ user_profile, interaction, context } = {}) {
    //the menu takes one value, so it can carry one default. A player wearing two
    //citizen roles -- a removal that errored out mid-switch, or a role handed out by
    //hand -- used to send Discord two defaults for a single-select, and Discord
    //rejects the whole message for it. The recorded citizenship is the authoritative
    //one; fall back to whichever worn role comes first
    const worn = planets.filter(p => interaction.member?.roles?.cache?.some(r => r.id === p.role))
    const equipped = worn.find(p => exports.planetKey(p) == user_profile?.citizenship?.planet) ?? worn[0] ?? null
    const citizen_select = new StringSelectMenuBuilder()
        .setCustomId(`challenge_random_${context}_citizen`)
        .setPlaceholder("Citizen roles")
        .setMinValues(0)
        .setMaxValues(1)
        .addOptions(planets.map(p => {
            let id = p.name.toLowerCase().replaceAll(" ", "_")
            return ({
                label: `${p.citizen}`,
                value: p.role,
                description: user_profile.effects?.[id] ? `Free bribes and rerolls on ${p.name} tracks` : `Unlocked by completing the ${p.name} Collection`,
                emoji: {
                    id: p.emoji.split(":")[2].replace(">", "")
                },
                default: p.role === equipped?.role
            })
        }))
    return new ActionRowBuilder().addComponents(citizen_select)
}

exports.emojiRoleSelector = function ({ user_profile, interaction, context } = {}) {
    //a role whose emoji has since left the server has no entry in emojimap --
    //skip it rather than splitting undefined
    let emoji_roles = user_profile.roles?.emoji ? Object.values(user_profile.roles.emoji).map(role => {
        let emoji = Object.values(emojimap).find(e => e.includes(role.emoji_id))
        if (!emoji) {
            return null
        }
        return ({
            label: emoji.split(":")[1],
            value: role.id,
            emoji: {
                id: role.emoji_id
            },
            default: interaction.member?.roles?.cache?.some(r => r.id === role.id) ?? false
        })
    }).filter(r => r) : []
    //same single-select rule as the citizen menu above: a player wearing two icon
    //roles, or a duplicate entry in their owned list, is one default too many
    emoji_roles = exports.clampDefaults(emoji_roles, 1)
    if (emoji_roles.length) {
        emoji_roles.push(
            {
                label: 'No icon',
                value: 'no',
                description: "Clear your role icon",
            }
        )
    } else {
        emoji_roles.push(
            {
                label: 'No emoji roles',
                value: 'no',
                description: "You haven't bought an emoji icon role",
                emoji: {
                    id: '589481340957753363'
                }
            }
        )
    }
    const emoji_role_select = new StringSelectMenuBuilder()
        .setCustomId(`challenge_random_${context}_icon`)
        .setPlaceholder("Emoji icon roles")
        .setMinValues(0)
        .setMaxValues(1)
        .addOptions(emoji_roles)
    return new ActionRowBuilder().addComponents(emoji_role_select)
}

//Equipping a citizen role. Shared by the inventory's Roles section and the
//settings panel, so both get the same refusals and the same cooldown bookkeeping.
//Returns false when it has already answered the interaction, so the caller skips
//its own re-render.
exports.equipCitizenRole = async function ({ interaction, member_id, user_profile, profile_ref } = {}) {
    if (interaction.guild.id !== swe1r_guild) {
        return true
    }
    //force the fetch: the switch below decides what to strip from what the member is
    //actually wearing, and a gateway event this shard missed would otherwise let a
    //stale citizen role survive the change
    const Member = await interaction.guild.members.fetch({ user: member_id, force: true })
    const claimed = planets.find(p => interaction.values.includes(p.role)) ?? null
    const claimed_key = claimed ? exports.planetKey(claimed) : null
    //the player already wears this one, so re-selecting it is not a switch
    const already = !!claimed && user_profile.citizenship?.planet == claimed_key
        && Member.roles.cache.some(r => r.id === claimed.role)

    //Every refusal has to be decided before a single role is touched. The loop
    //below unequips as it goes, so returning from inside it used to strip the
    //citizenship the player already had and then refuse the new one -- losing them
    //a role they'd ground a collection for, with the cooldown still running.
    const refuse = (title, description) => {
        interaction.reply({ embeds: [new EmbedBuilder().setTitle(title).setDescription(description)], ephemeral: true })
        return false
    }
    const allowed = () => {
        if (!claimed) {
            return true
        }
        //citizenship must be unlocked by completing the planet's collection
        if (!user_profile.effects?.[claimed_key]) {
            return refuse("<:WhyNobodyBuy:589481340957753363> Citizenship must be earned!",
                `Complete the ${claimed.name} Collection to unlock the ${claimed.citizen} role.`)
        }
        //Banished: the host isn't having you back until it's settled
        const banished = exports.banishment(user_profile)
        if (banished?.planet == claimed_key) {
            return refuse("<:WhyNobodyBuy:589481340957753363> You've been banished!",
                `${claimed.name} won't have you back yet. Pay the \`📀${number_with_commas(banished.fine)}\` fine at Botto's shop or finish ${banished.clean_needed} more challenge${banished.clean_needed == 1 ? '' : 's'} on ${claimed.name} without bribing.`)
        }
        //a claim has to sit for a day before another will take, so Home Turf can't
        //be hot-swapped onto whatever planet the challenge landed on
        const cooldown = exports.citizenshipCooldown(user_profile)
        if (cooldown && !already) {
            return refuse("<:WhyNobodyBuy:589481340957753363> Not so fast",
                `Someone has to vouch for you. You can claim a new citizenship <t:${Math.round(cooldown / 1000)}:R>.`)
        }
        return true
    }
    if (!allowed()) {
        return false
    }

    //One citizenship at a time. Every other citizen role comes off before the claimed
    //one goes on, rather than adding first and trusting the removals to keep up -- a
    //removal that failed mid-switch used to leave the player wearing two, which the
    //selectors then rendered as two defaults on a menu that allows one, and Discord
    //rejected the whole message for it.
    const wears = p => Member.roles.cache.some(r => r.id === p.role)
    let stripped = true
    for (const p of planets.filter(p => p.role !== claimed?.role && wears(p))) {
        await Member.roles.remove(p.role).catch(error => {
            console.log(error)
            stripped = false
        })
    }
    //granting on top of a strip that didn't finish is what puts two roles on a player,
    //so don't. The citizenship isn't recorded either -- the player keeps the cooldown
    //they came in with and can try the switch again
    if (claimed && !stripped) {
        return refuse("<:WhyNobodyBuy:589481340957753363> The paperwork didn't go through",
            `Your old citizenship is still on the books, so ${claimed.name} won't stamp you in. Try again in a moment.`)
    }
    if (claimed && !wears(claimed)) {
        await Member.roles.add(claimed.role).catch(error => console.log(error))
    }
    if (claimed && !already) {
        profile_ref.child('citizenship').update({ planet: claimed_key, switched: Date.now() })
    }
    return true
}

exports.equipEmojiRole = async function ({ interaction, member_id, user_profile } = {}) {
    if (user_profile?.roles?.emoji && interaction.guild.id == swe1r_guild) {
        const Member = await interaction.guild.members.fetch(member_id)
        Object.values(user_profile.roles.emoji).forEach(role => {
            if (interaction.values.includes(role.id)) {
                Member.roles.add(role.id)
            } else {
                Member.roles.remove(role.id)
            }
        })
    }
    return true
}

exports.settingsEmbed = function ({ user_profile, name, avatar } = {}) {
    const settingsEmbed = new EmbedBuilder()
        .setAuthor({ name: "My Random Challenge Settings" })
        //.setDescription("Customize the odds for your random challenge conditions to adjust the frequency of different conditions. Set your winnings pattern and enable/disable other settings in the drop down. Non-standard bonuses are only awarded if condition odds are less than or equal to 25%.")
        //.setFooter({ text: name, iconURL: avatar })
        .setColor("#ED4245")
    let winnings = Number(user_profile.settings.winnings)
    settingsEmbed
        .addFields(
            {
                name: "Your Odds",
                value: ['skips', 'no_upgrades', 'non_3_lap', 'mirror_mode', 'backwards'].map(odd =>
                    `${user_profile.settings[odd]}% ${capitalize(odd).replaceAll("_", " ")} ${user_profile.settings[odd] > 0 && user_profile.settings[odd] <= 25 ? `\`+📀${truguts.non_standard}\`` : ''}`
                ).join("\n"),
                inline: true
            })
        .addFields({ name: "Your Winnings: " + winnings_map[winnings].name, value: winnings_map[winnings].text, inline: true })
    return settingsEmbed
}

exports.settingsComponents = function (user_profile, interaction) {
    const row1 = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId("challenge_random_settings_odds")
                .setLabel("Customize Odds")
                .setStyle(ButtonStyle.Secondary)
                .setEmoji('⚖️'),
            new ButtonBuilder()
                .setCustomId("challenge_random_settings_default")
                .setLabel("Reset to Default")
                .setStyle(ButtonStyle.Secondary)
        )
    const row2 = new ActionRowBuilder()
    const winnings_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_settings_winnings')
        .setPlaceholder("Set Winnings")
        .setMinValues(1)
        .setMaxValues(1)
    for (i = 0; i < winnings_map.length; i++) {
        winnings_selector.addOptions({
            label: "Winnings: " + winnings_map[i].name,
            value: String(i),
            description: i == settings_default.winnings ? 'Default' : ' ',
            default: user_profile.settings.winnings == i
        })
    }
    row2.addComponents(winnings_selector)

    const settings = [
        {
            value: 'predictions',
            label: 'Predictions',
            description: 'Players can make predictions on my challenges',
            emoji: {
                name: '🔮'
            }
        },
        {
            value: 'timediff',
            label: 'Time Difference',
            description: 'Display time difference on challenge leaderboard',
            emoji: {
                name: '⏱️'
            }
        },
        {
            value: 'flavor',
            label: 'Flavor Text',
            description: 'Display flavor text on my random challenges',
            emoji: {
                name: '✒'
            }
        },
        {
            value: 'level',
            label: 'Leveling',
            description: 'Display racer/player XP and level rewards on my challenges',
            emoji: {
                id: '891128437354401842'
            }
        },
        {
            value: 'item',
            label: 'Item Rewards',
            description: 'Display item rewards on my random challenges',
            emoji: {
                name: '🎁'
            }
        },
        {
            value: 'achievements',
            label: 'Achievements',
            description: 'Display achievement stats on my random challenges',
            emoji: {
                name: '🏆'
            }
        }
    ]
    const other_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_settings_other')
        .setPlaceholder("Other Settings")
        .setMinValues(0)
        .setMaxValues(settings.length)
        .addOptions(settings.map(option => { return { ...option, default: exports.showsSetting(user_profile, option.value) } }))
    const row3 = new ActionRowBuilder().addComponents(other_selector)
    let comp = [row1, row2, row3]
    //The same citizen and emoji icon selectors the inventory's Roles section uses,
    //shown on the same terms it shows them: always. Both menus describe what is
    //still locked, which is the point of seeing them, and the guild check lives in
    //the equip helpers rather than here -- gating the rows on it only meant they
    //never appeared in the test guild.
    if (interaction?.member) {
        comp.push(exports.citizenSelector({ user_profile, interaction, context: 'settings' }))
        comp.push(exports.emojiRoleSelector({ user_profile, interaction, context: 'settings' }))
    }
    if (user_profile.effects?.nav_computer) {
        comp.push(...exports.navComponents({ context: 'settings', user_profile }))
    }
    //Discord allows five action rows per message. Nav sits last because it is the
    //one selector that still does nothing, so it is the one that can be spared.
    return comp.slice(0, 5)
}

exports.racerHint = function ({ racer, count, db } = {}) {
    let hints = racer_hints[racer]
    let userhints = Object.values(db.ch.clues).filter(h => h.type == 'racer' && h.selection == racer).map(h => h.clue)
    const hint_shuffle = [...hints, ...userhints].sort(() => 0.5 - Math.random())
    return hint_shuffle.slice(0, count + 1)
}

exports.trackHint = function ({ track, count, db } = {}) {
    let hints = track_hints[track]
    let userhints = Object.values(db.ch.clues).filter(h => h.type == 'track' && h.selection == track).map(h => h.clue)
    const hint_shuffle = [...hints, ...userhints].sort(() => 0.5 - Math.random())
    return hint_shuffle.slice(0, count + 1)
}

exports.sponsorPlayerComponents = function ({ selection, db }) {
    let take_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder('Select Sponsorship Level')
        .setMinValues(1)
        .setMaxValues(1)
    take_selector.addOptions({
        label: '📀50,000 Sponsorship',
        value: '5',
        description: '5% Kickback'
    }, {
        label: '📀100,000 Sponsorship',
        value: '10',
        description: '10% Kickback'
    }, {
        label: '📀200,000 Sponsorship',
        value: '20',
        description: '20% Kickback'
    })

    const row = new ActionRowBuilder().addComponents(take_selector)
    return [row, ...exports.userPicker({ selection, row: 3, customid: 'challenge_random_shop_3', placeholder: 'Select a Player to Sponsor', db })]

}

exports.clueComponents = function ({ selection }) {
    const type_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder("Select Clue Type")
        .setMinValues(1)
        .setMaxValues(1)

    type_selector.addOptions({
        label: 'Racer',
        value: 'racer',
        description: 'submit a racer clue'
    },
        {
            label: 'Track',
            value: 'track',
            description: 'submit a track clue'
        })

    const row1 = new ActionRowBuilder().addComponents(type_selector)
    let comp = [row1]
    if (selection[2]?.[0] == 'track') {
        comp.push(...exports.trackSelector({ customid: 'challenge_random_shop_3', placeholder: 'Select a Track', min: 1, max: 1 }))
    } else if (selection[2]?.[0] == 'racer') {
        comp.push(...exports.racerSelector({ customid: 'challenge_random_shop_3', placeholder: 'Select a Racer', min: 1, max: 1 }))
    }
    return comp
}

exports.flavorTextComponents = function ({ selection }) {
    const type_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder("Select Flavor Text Type")
        .setMinValues(1)
        .setMaxValues(1)

    type_selector.addOptions(
        {
            label: 'Quote',
            value: 'quote',
            description: 'submit a quote',
            emoji: {
                name: "quotes",
                id: "1211508813824524380"
            }
        },
        {
            label: 'Game Tip',
            value: 'tip',
            description: 'submit a gameplay tip',
            emoji: {
                name: "💡"
            }
        },
        {
            label: 'Fun Fact',
            value: 'fact',
            description: 'submit a fun fact about the movie or game',
            emoji: {
                name: "💬"
            }
        }
    )

    const row1 = new ActionRowBuilder().addComponents(type_selector)
    return [row1]
}

exports.multiplierComponents = function ({ selection }) {
    const multi_selector = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder('Select a Multiplier')
        .setMinValues(1)
        .setMaxValues(1)
    let titles = ['Di', 'Tetra', 'Hexa', 'Octa', 'Deca']
    let prices = [1000000, 2000000, 8000000, 48000000, 384000000]
    for (let i = 0; i < 5; i++) {
        multi_selector.addOptions({
            label: `${titles[i]}-Cloner (📀${number_with_commas(prices[i])})`,
            value: String((i + 1) * 2),
            description: `${(i + 1) * 2}× Multiplier | Must be level ${(i + 1) * 5} or greater`
        })
    }

    const row1 = new ActionRowBuilder().addComponents(multi_selector)
    return [row1]
}

exports.navComponents = function ({ context, user_profile } = {}) {
    const multi_selector = new StringSelectMenuBuilder()
        .setCustomId(context == 'shop' ? 'challenge_random_shop_2' : 'challenge_random_settings_nav')
        .setPlaceholder('Nav Computer')
        .setMinValues(context == 'settings' ? 0 : 1)
        .setMaxValues(1)

    let options = [{
        label: `Mid Rim Territories${context == 'shop' ? '(📀2,000,000)' : ''}`,
        value: "1",
        description: `Botto will only roll challenges that apply to unearned achievements.`
    },
    {
        label: `Outer Rim Territories${context == 'shop' ? '(📀8,000,000)' : ''}`,
        value: "2",
        description: `Botto will only roll challenges that the user has not played.`
    },
    {
        label: `Unknown Regions${context == 'shop' ? '(📀48,000,000)' : ''}`,
        value: "3",
        description: `Botto will only roll challenges that have no submissions.`
    }]

    if (context == 'settings') {
        options = options.filter(o => user_profile.effects?.nav_computer?.[o.value]).map(o => ({
            ...o, default: user_profile?.settings?.nav && Object.values(user_profile?.settings?.nav).includes(o.value)
        }))
    }
    multi_selector.addOptions(options)
    const row1 = new ActionRowBuilder().addComponents(multi_selector)
    return [row1]
}

//A Grand Opening's two menus: which challenge, then which bonus
exports.openingComponents = function ({ db, member, selection } = {}) {
    //required here because opening.js needs this file
    const choices = require('../syndicate/opening.js').openable(db, member)
    const challenge_select = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder(choices.length ? 'Which challenge?' : "You don't control any challenges yet")
        .setMinValues(1)
        .setMaxValues(1)
        .setDisabled(!choices.length)
        .addOptions(choices.length ? choices.map(({ id, deed }) => {
            const title = deed.title?.trim()
            return {
                label: (title || exports.setupName(deed)).slice(0, 100),
                value: id,
                description: ((title ? exports.setupName(deed) + ' · ' : '') + `📀${number_with_commas(deed.stakes[member])} invested`).slice(0, 100)
            }
        }) : [{ label: 'Race a challenge, then press Sponsor on its card', value: 'none' }])
    const bonus_select = new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_3')
        .setPlaceholder('Which bonus?')
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions(Object.entries(opening_bonuses).map(([value, b]) => ({
            label: b.label,
            value,
            description: `${b.fee ? '📀' + number_with_commas(b.fee) : 'Free'} · ${b.description}`,
            emoji: { name: b.emoji }
        })))
    return [new ActionRowBuilder().addComponents(challenge_select), new ActionRowBuilder().addComponents(bonus_select)]
}

exports.validateTime = function (time) {
    //time_to_seconds is the sole authority; it returns null for anything unparseable
    return time_to_seconds(time) ?? ''
}

exports.easternTime = function () {
    return moment().tz('America/New_York')
}

exports.monthlyChallenge = async function ({ client, challengesref, db, database } = {}) {
    //this one treats a missing record as "no monthly posted yet" and posts, so an
    //unloaded mirror does not throw here -- it posts a second monthly challenge
    if (!exports.challengeMirrorReady(db)) {
        console.log('[monthlyChallenge] challenge mirror not ready yet, skipping this tick')
        return
    }

    let recent = null
    let lastfive = []
    if (db.ch.challenges) {
        Object.values(db.ch.challenges).filter(c => c.type == 'cotm').sort((a, b) => b.created - a.created).slice(0, 5).forEach(challenge => {
            lastfive.push(challenge)
            if (!recent || recent.created - challenge.created < 0) {
                recent = { ...challenge }
            }
        })
    }
    if (exports.easternTime().month() !== recent?.month || recent === null) { //exports.easternHour() == 0 && 
        let current_challenge = exports.initializeChallenge({ type: "cotm", db })
        if (recent?.conditions.laps !== 3 && current_challenge.conditions.laps !== 3 && Math.random() < .9) {
            current_challenge.conditions.laps = 3
        }
        ['nu', 'skips', 'mirror', 'backwards'].forEach(con => {
            if (recent?.conditions[con] && current_challenge.conditions[con] && Math.random() < .9) {
                current_challenge.conditions[con] = false
            }
        })
        const cotmmessage = await postMessage(client, '551786988861128714', await exports.updateChallenge({ client, current_challenge, db })) //551786988861128714
        current_challenge.message = cotmmessage.id
        current_challenge.guild = cotmmessage.guildId
        current_challenge.channel = cotmmessage.channelId
        current_challenge.url = cotmmessage.url
        challengesref.child(cotmmessage.id).set(current_challenge)
        cotmmessage.pin()
    }
    //the lotto settles tickets against the *previous* monthly (its month, its tracks,
    //its record), so with no monthly on record there is nothing to settle -- and
    //`recent` is null in exactly that case
    if (recent && !recent.lotto) {
        function trackMatch(a, b) {
            return a.map(i => b.includes(Number(i))).filter(i => i).length
        }

        let tickets = Object.values(db.ch.lotto).filter(t => moment(t.date).tz('America/New_York').month() == (recent.month - 1) && trackMatch(t.tracks, recent.track) > 0).sort((a, b) => trackMatch(a.tracks, recent.track) - trackMatch(b.tracks, recent.track))
        function winner(count, tracks) {
            return count >= Math.min(7, tracks.length)
        }
        let winners = tickets.map(t => ({ user: t.user, count: trackMatch(t.tracks, recent.track) }))
        winners.forEach(w => w.winner = winner(w.count, recent.track))

        //award truguts
        winners.forEach(w => {
            let userkey = Object.keys(db.user).find(u => db.user[u].discordID == w.user)
            w.winnings = w.winner ? 1000000 : w.count * 20000
            exports.manageTruguts({ user_profile: db.user[userkey].random, profile_ref: database.ref(`users/${userkey}/random`), transaction: 'd', amount: w.winnings })
        })
        challengesref.child(recent.message).update({ lotto: true })
        if (winners.length == 0) {
            return
        }
        const winnersEmbed = new EmbedBuilder()
            .setTitle("🎰 This Month's Botto Lotto Winners")
            .setDescription(
                winners.map(w =>
                    `<@${w.user}> - ${w.winner ? 'WINNER <a:sparks:672640526444527647> `+📀1,000,000`' : `\`+📀${number_with_commas(w.winnings)}\``}`).join("\n"))
        postMessage(client, '551786988861128714', { embeds: [winnersEmbed] })
    }
}

exports.dailyChallenge = async function ({ client, challengesref, db } = {}) {
    //an unloaded mirror looks exactly like a day with no daily on record, so waiting a
    //tick is the only safe reading -- and without it the unpin sweep below throws on a
    //null challenges node every minute until the listener fires
    if (!exports.challengeMirrorReady(db)) {
        console.log('[dailyChallenge] challenge mirror not ready yet, skipping this tick')
        return
    }

    let recent = null
    let lastfive = []

    //unpin last
    Object.values(db.ch.challenges).filter(challenge => ['cotd', 'cotm', 'open'].includes(challenge.type) && !exports.isActive(challenge) && Date.now() - 48 * 60 * 60 * 1000 < challenge.created && challenge.channel == '551786988861128714' && challenge.message).forEach(challenge => {
        try {
            client.channels.cache.get('551786988861128714').messages.fetch(challenge.message).then(msg => { if (msg.pinned) { msg.unpin().catch(console.error) } })
        } catch (err) {
            console.log(err)
        }
    })

    if (db.ch.challenges) {
        Object.values(db.ch.challenges).filter(c => c.type == 'cotd' && !c.rerolled).sort((a, b) => b.created - a.created).slice(0, 5).forEach(challenge => {
            lastfive.push(challenge)
            if (!recent || recent.created - challenge.created < 0) {
                recent = { ...challenge }
            }
        })
    }
    if (!recent || exports.easternTime().dayOfYear() !== recent.day) {
        const SWE1R_Guild = await client.guilds.cache.get("441839750555369474")
        if (exports.anniversaryMonth()) {
            await SWE1R_Guild.edit({ banner: 'https://drive.usercontent.google.com/download?id=12A6WQBQCPRFVvUkdpMjT4noQGIn9hpdR' })
        } else {
            await SWE1R_Guild.edit({ banner: banners[Math.floor(Math.random() * banners.length)] })
        }
        let current_challenge = exports.initializeChallenge({ type: "cotd", db })


        //check for last five
        if (lastfive.map(c => c.racer).includes(current_challenge.racer)) {
            if (Math.random() < 0.9) {
                let leftoverracers = []
                for (let i = 0; i < 23; i++) {
                    if (!lastfive.map(c => c.racer).includes(i)) {
                        leftoverracers.push(i)
                    }
                }
                current_challenge.racer = leftoverracers[Math.floor(Math.random() * leftoverracers.length)]
            }
        }
        if (lastfive.map(c => c.track).includes(current_challenge.track)) {
            if (Math.random() < 0.9) {
                let leftovertracks = []
                for (let i = 0; i < 25; i++) {
                    if (!lastfive.map(c => c.track).includes(i)) {
                        leftovertracks.push(i)
                    }
                }
                current_challenge.track = leftovertracks[Math.floor(Math.random() * leftovertracks.length)]
            }
        }
        //these only avoid repeating yesterday, so with no previous daily to compare
        //against (or one stored before `conditions`) there is nothing to avoid
        if (recent?.conditions && recent.conditions.laps !== 3 && current_challenge.conditions.laps !== 3 && Math.random() < .9) {
            current_challenge.conditions.laps = 3
        }
        ['nu', 'skips', 'mirror', 'backwards'].forEach(con => {
            if (recent?.conditions?.[con] && current_challenge.conditions[con] && Math.random() < .9) {
                current_challenge.conditions[con] = false
            }
        })

        if (exports.anniversaryMonth() && exports.easternTime().date() < 26) {
            let day = exports.easternTime().date() - 1
            current_challenge.racer = tracks[day].favorite,
                current_challenge.track = day
            current_challenge.conditions = {
                laps: 3,
                nu: false,
                skips: false,
                mirror: false,
                backwards: false,
            }

        }

        //the offer the render below prints on the card. Recorded here because this
        //daily is persisted with .set() rather than through updateChallenge's own
        //stamp, and read before the post so a reroll landing mid-post cannot leave
        //the record claiming a price the card never showed
        current_challenge.reroll_price = exports.dailyRerollOffer(db, current_challenge)
        const cotdmessage = await postMessage(client, '551786988861128714', await exports.updateChallenge({ client, current_challenge, db })) //551786988861128714
        current_challenge.message = cotdmessage.id
        current_challenge.guild = cotdmessage.guildId
        current_challenge.channel = cotdmessage.channelId
        current_challenge.url = cotdmessage.url
        challengesref.child(cotdmessage.id).set(current_challenge)
        cotdmessage.pin()
    }
}

exports.dailyBounty = async function ({ client, db, bountyref } = {}) {
    let recent = null
    if (db.ch.bounties) {
        Object.values(db.ch.bounties).filter(b => b.type == 'botd').forEach(bounty => {
            if (!recent || recent.created - bounty.created < 0) {
                recent = { ...bounty }
            }
        })
    }

    Object.values(db.ch.bounties).forEach(bounty => {
        if (bounty.type == 'botd' && Date.now() - 24 * 60 * 60 * 1000 > bounty.created && bounty.channel == '551786988861128714' && bounty.message) {
            client.channels.cache.get('551786988861128714').messages.fetch(bounty.message).then(msg => { if (msg.pinned) { msg.unpin().catch(console.error) } })
        }
    })

    //console.log("bounty", exports.easternHour(), moment().utc().dayOfYear(), recent.message, recent.day, exports.easternHour() == 12, moment().utc().dayOfYear() !== recent.day)
    if ((exports.easternTime() == 12 && exports.easternTime().dayOfYear() !== recent.day)) { //
        let bounty = exports.initializeBounty('botd')
        let message = await postMessage(client, '551786988861128714', { embeds: [exports.bountyEmbed({ bounty, user_profile, db })] }) //551786988861128714
        bounty.url = message.url
        bounty.message = message.id
        bounty.channel = message.channelId
        bountyref.push(bounty)
        message.pin()
    }

}

exports.bountyEmbed = function ({ bounty, user_profile, db } = {}) {
    //tier drives name/price/bonus; r_hints/t_hints are lead counts (tier + trivia_buff).
    //older bounties predate the tier field, so fall back to the (clamped) lead count
    const tier = hints[Math.min(bounty.tier ?? bounty.r_hints, hints.length - 1)]
    const bEmbed = new EmbedBuilder()
        .setTitle(":dart: " + (bounty.type == 'botd' ? "Bounty of the Day" : tier.hunt))
        .setColor("#ED4245")
        .addFields(
            { name: "Track Leads", value: exports.trackHint({ track: bounty.track, count: bounty.t_hints, db }).map(h => "○ *" + h + "*").join("\n") },
            { name: "Racer Leads", value: exports.racerHint({ racer: bounty.racer, count: bounty.r_hints, db }).map(h => "○ *" + h + "*").join("\n") }
        )

    if (bounty.type == 'private') {
        bEmbed
            .setFooter({ text: "Truguts: 📀" + exports.currentTruguts(user_profile) })
            .setDescription("`-📀" + number_with_commas(tier.price) + "`\nBounty expires: <t:" + Math.round((Date.now() + 1000 * 60 * 60) / 1000) + ":R>\n" +
                "Reward: `📀" + number_with_commas(bounty.bonus ?? tier.bonus) + "`")
            .setAuthor({ name: bounty.player.name + "'s Random Challenge Bounty", iconURL: bounty.player.avatar })
    } else {
        bEmbed
            .setTimestamp(bounty.created)
            //.setAuthor({ name: "Random Challenge Bounty", iconURL: 'https://em-content.zobj.net/thumbs/120/twitter/322/direct-hit_1f3af.png' })
            .setDescription("Bounty expires: <t:" + Math.round((bounty.created + 1000 * 60 * 60 * 24) / 1000) + ":R>\n" +
                "Reward: `📀" + number_with_commas(bounty.bonus) + "`")
    }

    return bEmbed
}

exports.initializeBounty = function (type, h, player, user_profile) {
    let bounty = {
        track: Math.floor(Math.random() * 25),
        racer: Math.floor(Math.random() * 23),
        created: Date.now(),
        completed: false,
        r_hints: h,
        t_hints: h,
        type: type
    }
    if (type == 'botd') {
        bounty.day = exports.easternTime().dayOfYear()
        bounty.r_hints = Math.floor(Math.random() * 3)
        bounty.t_hints = Math.floor(Math.random() * 3)
        bounty.bonus = Math.floor(Math.random() * 35) * 1000
    } else if (type == 'private') {
        bounty.player = player
        //tier is what was purchased (drives name/price/bonus); trivia_buff only adds a lead
        bounty.tier = h
        bounty.r_hints = h + (user_profile.effects?.trivia_buff ? 1 : 0)
        bounty.t_hints = h + (user_profile.effects?.trivia_buff ? 1 : 0)
        bounty.bonus = hints[h].bonus
    }
    return bounty
}

exports.manageTruguts = function ({ user_profile, profile_ref, transaction, amount, purchase } = {}) {
    console.log(`${user_profile.name} ${transaction} ${amount}`)
    amount = Number(amount)
    if (!Number.isFinite(amount)) {
        console.error(`manageTruguts received invalid amount for ${user_profile.name}: ${amount} (transaction: ${transaction})`)
        return user_profile
    }
    if (transaction == 'w') {
        user_profile.truguts_spent += amount
    } else if (transaction == 'd') {
        user_profile.truguts_earned += amount
    } else if (transaction == 'r') {
        user_profile.truguts_spent -= amount
    }
    profile_ref.update({
        truguts_spent: user_profile.truguts_spent,
        truguts_earned: user_profile.truguts_earned
    })
    if (transaction == 'w' && purchase) {
        profile_ref.child("purchases").push(purchase)
    }
    return user_profile
}

exports.currentTruguts = function (user_profile) {
    return number_with_commas(user_profile.truguts_earned - user_profile.truguts_spent)
}

//Heat drains continuously, so the stored number is only true as of heat.updated --
//nothing may use user_profile.heat.value directly, it has to be aged forward first.
//A profile that has never been hot has no heat node at all and reads as 0, so no
//migration is needed for existing players.
exports.heatValue = function (user_profile) {
    const heat = user_profile?.heat
    if (!heat?.value) {
        return 0
    }
    const hours = Math.max(0, (Date.now() - (heat.updated ?? Date.now())) / 3600000)
    //rounded here rather than at every call site. The stored value is always an integer
    //and the float only exists inside this decay, so nobody downstream wants it -- and a
    //caller comparing a raw 24.999 against a threshold of 25 was already one shipped bug
    return Math.round(Math.max(0, Math.min(heat_tuning.MAX, heat.value - hours * heat_tuning.DECAY.per_hour)))
}

//mirrors manageTruguts: mutate the in-memory profile and write the same values, so a
//caller holding user_profile sees the change without waiting for the cache listener
//to echo the write back. Negative amounts cool the player off.
exports.applyHeat = function ({ user_profile, profile_ref, amount } = {}) {
    amount = Number(amount)
    if (!Number.isFinite(amount)) {
        console.error(`applyHeat received invalid amount for ${user_profile?.name}: ${amount}`)
        return user_profile
    }
    //age the stored value forward before adding to it -- writing on top of a stale
    //value would silently refund however long the player had been cooling off
    const value = Math.max(0, Math.min(heat_tuning.MAX, exports.heatValue(user_profile) + amount))
    const heat = { value, updated: Date.now() }
    console.log(`${user_profile?.name} heat ${amount > 0 ? '+' : ''}${amount} -> ${value}`)
    user_profile.heat = heat
    profile_ref?.child('heat').update(heat)
    return user_profile
}

//the gauge as it reads on a challenge card. Empty until the player has some heat, so
//anyone who has never bribed never meets the mechanic at all. The host of the
//challenge's planet is the one taking an interest -- heat is their patience, not a
//police meter, so it is always somebody by name doing the watching.
exports.heatLine = function ({ user_profile } = {}) {
    const value = exports.heatValue(user_profile)
    if (!value) {
        return ''
    }
    return `Heat: 🔥${value}/${heat_tuning.MAX}`
        + (heat_tuning.PREVIEW_NOTE ? ` · ${heat_tuning.PREVIEW_NOTE}` : '')
}

//which tier a heat value falls in, as an index into heat_tuning.TIERS, or -1 for none
exports.heatTier = function (value) {
    //TIERS is coldest-first, so the last one whose floor we've reached is the one we're in
    return heat_tuning.TIERS.findLastIndex(t => value >= t.min)
}

//is the player barred from bribing, and until when? Blacklisted writes a timestamp;
//anything in the past is spent.
exports.bribeBlacklist = function (user_profile) {
    const until = user_profile?.effects?.bribe_blacklist
    return until && until > Date.now() ? until : null
}

//Roll a bribe for a penalty. Returns null for a clean bribe, otherwise a descriptor the
//caller applies: extra_cost is added to what the bribe charges, update is merged into the
//challenge, and the whole thing is stamped on the challenge as heat_penalty so the card
//can say what happened and challengeWinnings can price it.
//
//The chance is the heat the player walked in with, *before* this bribe's own gain -- a
//first bribe from a cold profile is always safe. Rolled here rather than at submit time
//because the player has to see the outcome before deciding whether to race (docs/heat.md 4).
exports.rollHeatPenalty = function ({ user_profile, perks, delta, current_challenge, available = Infinity } = {}) {
    const heat = exports.heatValue(user_profile)

    //One chance roll decides whether anything happens at all; what happens is chosen after.
    //Banished respects this cap like everything else -- docs/heat.md 4.1 promises you are
    //always getting away with one bribe in five, and the harshest penalty in the game is
    //the last place to break that promise.
    if (Math.random() * 100 >= Math.min(heat, heat_tuning.ROLL.cap)) {
        return null
    }

    const host = perks?.planet?.host ?? null
    //every verdict is the same record whichever path built it, including how a host gets
    //written into its flavour
    const verdict = (key, tier, extra = {}) => {
        const spec = heat_tuning.PENALTIES[key]
        return {
            key,
            tier,
            title: spec.title,
            host,
            flavor: getRandomElement(spec.flavor).replace('${host}', host ?? 'Somebody'),
            extra_cost: 0,
            update: {},
            rolled: Date.now(),
            ...extra
        }
    }

    //Banished is a threshold rather than a weighted pick, and it is chosen before the tier
    //because Friends in High Places below would otherwise make it unreachable: a citizen's
    //tier is always softened below Busted, so a Tier III entry could never fire. Pushing it
    //to the cap on your own planet is its own answer -- being a local is exactly why the
    //host takes it personally, and no favour covers this one.
    if (perks?.citizen && heat >= heat_tuning.MAX && !exports.banishment(user_profile)) {
        return verdict('banished', 'Banished', {
            banish: {
                planet: exports.planetKey(perks.planet),
                name: perks.planet.name,
                role: perks.planet.role,
                title: perks.planet.citizen,
                clean_needed: heat_tuning.BANISHMENT.clean_challenges,
                fine: heat_tuning.BANISHMENT.fine,
                since: Date.now()
            }
        })
    }

    let tier_index = exports.heatTier(heat)
    //Friends in High Places: a citizen on their own planet has someone to soften it, and
    //the softest tier softens into nothing at all
    if (perks?.citizen) {
        tier_index -= 1
    }
    if (tier_index < 0) {
        return null
    }
    const tier = heat_tuning.TIERS[tier_index]

    //weighted pick within the tier
    const total = tier.penalties.reduce((sum, p) => sum + p.weight, 0)
    let draw = Math.random() * total
    let key = tier.penalties[tier.penalties.length - 1].key
    for (const p of tier.penalties) {
        draw -= p.weight
        if (draw < 0) {
            key = p.key
            break
        }
    }

    //a penalty that can't apply substitutes the tier's fallback rather than being thrown
    //away -- a wasted roll is a roll the player would learn to retry for
    const bribed_picks = ['track', 'racer'].filter(k => delta.changes.includes(k))
    const staged_conditions = delta.update.conditions ?? current_challenge.conditions ?? {}
    const open_conditions = (heat_tuning.PENALTIES.handicap.conditions ?? []).filter(k => !staged_conditions[k])
    //what a cost penalty adds, read straight off the tuning, so the affordability check
    //and the charge can never disagree about it
    const surcharge = k => {
        const spec = heat_tuning.PENALTIES[k]
        //rounded: cost_times can be fractional and manageTruguts writes whatever it is
        //given, so an odd bribe price would otherwise put decimals in the ledger
        return spec.cost_of ? Math.round(delta[spec.cost_of] * spec.cost_times) : 0
    }
    const applies = k => {
        if (k == 'wrong_guy') {
            return bribed_picks.length > 0
        }
        if (k == 'handicap') {
            return open_conditions.length > 0
        }
        return available >= delta.cost + surcharge(k)
    }
    if (!applies(key)) {
        key = applies(tier.fallback) ? tier.fallback : tier.penalties.map(p => p.key).find(applies)
    }
    if (!key) {
        return null
    }

    const penalty = verdict(key, tier.name, { extra_cost: surcharge(key) })

    if (key == 'wrong_guy') {
        //misdeliver exactly one of the things they bribed for, so the bribe isn't wholly
        //wasted -- this is the coldest tier
        const swap = getRandomElement(bribed_picks)
        if (swap == 'track') {
            const pool = getTracks().map((t, i) => i).filter(i => i !== delta.update.track)
            penalty.update.track = pool.length ? getRandomElement(pool) : delta.update.track
            //bribeDelta clears a stranded skips condition when the player changes track,
            //but this swap happens after that ran -- and 13 of the 25 tracks have no skip
            //goal times, so a misdelivery would otherwise leave a challenge demanding
            //skips on a track the bot doesn't believe has any
            if (!tracks[penalty.update.track]?.parskiptimes) {
                const conditions = delta.update.conditions ?? current_challenge.conditions ?? {}
                if (conditions.skips) {
                    penalty.update.conditions = { ...conditions, skips: false }
                }
            }
        } else {
            const pool = racers.slice(0, 23).map(r => r.racernum - 1).filter(i => i !== delta.update.racer)
            penalty.update.racer = pool.length ? getRandomElement(pool) : delta.update.racer
        }
        penalty.swapped = swap
    } else if (key == 'handicap') {
        penalty.forced = getRandomElement(open_conditions)
        penalty.update.conditions = { ...staged_conditions, [penalty.forced]: true }
    } else if (key == 'blacklisted') {
        penalty.until = Date.now() + heat_tuning.PENALTIES.blacklisted.minutes * 60 * 1000
    }
    //cut and nothing_for_you carry no update at all -- challengeWinnings reads the key, and
    //short_count and fine are already priced by surcharge()
    return penalty
}

//what heat did to this challenge, as one subtext line under the gauge -- either the
//verdict rolled on its bribe, or the fact that it is the replacement for one the player
//rerolled away from and so pays no Running Hot
//Running Hot is payment for getting away with it, so a challenge heat has already touched
//doesn't pay it: a verdict that stuck, or one the player rerolled away from. An Alibi is
//deliberately not in that list -- it means they *did* get away with it. Kept here beside
//penaltyLine so a fourth outcome only has to be reasoned about in one place.
exports.paysRunningHot = function (current_challenge) {
    return !current_challenge?.heat_penalty && !current_challenge?.heat_fled
}

exports.penaltyLine = function (current_challenge) {
    //heat_alibi and heat_fled carry the same { from, host } shape: whose shakedown it was
    const whose = record => record.host && record.from ? `${record.host}'s ${record.from}` : 'a shakedown'
    const penalty = current_challenge?.heat_penalty
    if (!penalty) {
        if (current_challenge?.heat_alibi) {
            return `\u{1FAAA} **Alibi** · ${whose(current_challenge.heat_alibi)} didn't stick.`
        }
        if (current_challenge?.heat_fled) {
            return `\u{1F4A8} Rerolled away from ${whose(current_challenge.heat_fled)}. No Running Hot on this challenge.`
        }
        return ''
    }
    const detail = penalty.key == 'blacklisted' && penalty.until
        ? ` No bribes until <t:${Math.round(penalty.until / 1000)}:t>.`
        : penalty.key == 'banished' && penalty.banish
            ? ` Pay \`\u{1F4C0}${number_with_commas(penalty.banish.fine)}\` at the shop or finish ${penalty.banish.clean_needed} challenges on ${penalty.banish.name ?? penalty.banish.planet.replaceAll('_', ' ')} without bribing to get it back.`
            : ''
    return `\u{1F4A5} **${penalty.title}** · *${penalty.flavor}*${detail}`
}

//when a timestamped effect comes off cooldown, or null if it already has. Returning the
//expiry rather than a boolean is what lets callers render "<t:...:R>" without repeating
//the arithmetic to work it out
exports.effectCooldown = function (since, hours) {
    if (!since) {
        return null
    }
    const until = since + hours * 60 * 60 * 1000
    return until > Date.now() ? until : null
}

//when the player may next claim a citizenship, or null if they may now
exports.citizenshipCooldown = function (user_profile) {
    return exports.effectCooldown(user_profile?.citizenship?.switched, heat_tuning.CITIZENSHIP.switch_cooldown_hours)
}

//the standing banishment, if any. Holds the planet key it applies to and what's left to do
exports.banishment = function (user_profile) {
    const b = user_profile?.banishment
    return b?.planet ? b : null
}

//a challenge finished without bribing it cools the player off
exports.decayHeat = function ({ user_profile, profile_ref } = {}) {
    //nothing to cool: skip the write rather than stamping a new timestamp on a zero
    if (!exports.heatValue(user_profile)) {
        return user_profile
    }
    const amount = heat_tuning.DECAY.per_clean_challenge
        + (user_profile?.effects?.smuggling_routes ? heat_tuning.DECAY.cover_your_tracks : 0)
    return exports.applyHeat({ user_profile, profile_ref, amount: -amount })
}

//`context` is an optional pre-computed bundle for a caller rolling many items in a row --
//see rollContext below. Both of the figures it carries are scans of collections that dwarf
//the item list (every recorded challenge time; the player's whole inventory), and a bulk
//coffer open rolls thousands of times against the same two. Left in here they turn one
//click into minutes of blocked event loop, which is how a big Open All started timing out
//every *other* interaction in the guild.
exports.randomChallengeItem = function ({ user_profile, current_challenge, db, member_id, coffer, sarlacc, context, rarity_up = 0 } = {}) {
    const challenges_completed = context ? context.challenges_completed : Object.values(db.ch.times).filter(time => time.user == member_id).length
    let item_pool = []
    //A coffer inside a coffer is the one roll that hands back another four rolls, and it
    //compounds: a player who already owns everything of a given rarity falls through to
    //the special-item fallback below on most rolls, and one special in five was a coffer.
    //Four rolls a coffer, that is ~0.7 new coffers per coffer opened -- a geometric series
    //that turned a handful of drops into a stockpile of three hundred. Coffers still drop
    //from challenges, which is the faucet that was always meant to fill them; they just
    //can no longer fill themselves.
    const special_ids = ['collectible_coffer', 'trugut_boost', 'sabotage_kit', 'clean_record', 'alibi']
        .filter(id => !(coffer && id == 'collectible_coffer'))
    let special_items = special_ids.map(id => items.find(i => i.id == id)).filter(Boolean)
    items.forEach(item => {
        if (coffer && item.id == 'collectible_coffer') {
            return
        }
        if (coffer || sarlacc || (item.challenges !== null && challenges_completed > item.challenges) || current_challenge.conditions[item.condition] || item.track.includes(current_challenge.track) || item.racer.includes(current_challenge.racer)) {
            item_pool.push(item)
        }
    })

    //item rarity roll
    const rarity = Math.random()
    const tiers = ['common', 'uncommon', 'rare', 'legendary']
    let tier = Math.min((rarity < 0.60 ? 0 : rarity < 0.85 ? 1 : rarity < 0.95 ? 2 : 3) + rarity_up, tiers.length - 1)
    let rarity_pool = []

    //if no items are available of the rolled rarity, cascade down the tiers
    for (let t = tier; t >= 0 && rarity_pool.length == 0; t--) {
        rarity_pool = item_pool.filter(i => i.rarity == tiers[t])
    }
    //last resort: anything in the pool
    if (rarity_pool.length == 0) {
        rarity_pool = item_pool
    }

    //get random item
    let random_item = rarity_pool[Math.floor(Math.random() * rarity_pool.length)]

    //if it's a dup, there's a chance it will be replaced with a new item
    //(only live items count -- scrapped/fed/used copies aren't dups, and neither are
    //copies locked into a claimed collection, since another collection may still need one)
    let owned_ids = context ? context.owned_ids : new Set(user_profile.items ? Object.values(user_profile.items).filter(item => exports.usableItem({ item }) && !item.locked).map(item => item.id) : [])
    if (owned_ids.has(random_item.id) && Math.random() < (sarlacc || user_profile.effects?.favor_ancients ? 0.85 : 0.15)) {
        let new_pool = rarity_pool.filter(item => !owned_ids.has(item.id))
        if (new_pool.length) {
            random_item = new_pool[Math.floor(Math.random() * new_pool.length)]
        } else {
            //if there are no new items, give player a special item
            random_item = special_items[Math.floor(Math.random() * special_items.length)]
        }
    }

    //clone before setting health -- item_pool holds references to the shared
    //definitions in data/challenge/item.js, and writing through would corrupt
    //them for every later roll (a rolled 0 would even stick permanently)
    if (random_item.upgrade) {
        random_item = { ...random_item, health: Math.floor(Math.random() * 256) }
    }

    return random_item
}

//The two expensive lookups randomChallengeItem would otherwise redo on every single roll.
//`owned_ids` is a Set the caller keeps up to date as it rolls, which is also what makes a
//batch roll against what the earlier items in the same batch already handed over.
exports.rollContext = function ({ user_profile, db, member_id } = {}) {
    return {
        challenges_completed: Object.values(db.ch.times).filter(time => time.user == member_id).length,
        owned_ids: new Set(user_profile?.items ? Object.values(user_profile.items).filter(item => exports.usableItem({ item }) && !item.locked).map(item => item.id) : [])
    }
}

//How many coffers one press of the bulk button will drain. The rolling itself is cheap
//now, but a press still costs a claim transaction per coffer and one write carrying four
//items each, so an unbounded stockpile is an unbounded round trip. A player holding more
//than this just presses again.
exports.COFFER_BULK_LIMIT = 100

exports.COFFER_ID = 'collectible_coffer'

//every unopened coffer on the profile, newest last -- the count the buttons carry and the
//pool Open All draws from
exports.cofferKeys = function ({ user_profile } = {}) {
    const owned = user_profile?.items ?? {}
    return Object.keys(owned).filter(key => owned[key].id == exports.COFFER_ID && exports.usableItem({ item: owned[key] }))
}

//claim a set of items, each one atomically, so a double-click can't consume the same item
//twice. Deliberately one transaction per item child rather than one over the whole `items`
//node: the node holds a heavy player's entire inventory, and a read-modify-write of all of
//it is both slow enough to blow Discord's three-second window on the single-item path and
//a rewrite of every unrelated item on the profile. The children don't conflict with each
//other, so they go out in parallel and cost about one round trip per batch.
//
//Returns only the keys it actually got: a double-click, or the inventory and a challenge
//card racing each other, finds them already stamped and comes back with fewer (or none)
//rather than spending anything twice.
exports.claimProfileItems = async function ({ profile_ref, keys, stamp, batch = 50 } = {}) {
    const claimed = []
    for (let i = 0; i < keys.length; i += batch) {
        const results = await Promise.all(keys.slice(i, i + batch).map(async key => {
            let consumed = false
            const result = await profile_ref.child('items').child(key).transaction(item => {
                consumed = false
                if (item === null) {
                    return item //not in the local cache yet; the SDK retries with server data
                }
                if (item.used || item.scrapped || item.fed || item.locked) {
                    return //already consumed -> abort
                }
                consumed = true
                return { ...item, ...stamp }
            })
            return consumed && result.committed && result.snapshot.exists() ? key : null
        }))
        claimed.push(...results.filter(Boolean))
    }
    return claimed
}

//consume up to `limit` coffers and hand back everything that was inside them. One place
//for the whole operation -- claim, roll, write -- so the challenge card's Open, the
//inventory's Open and its Open All are the same thing at different counts, and a bulk
//open can't drift from a single one.
exports.openCoffers = async function ({ user_profile, profile_ref, db, member_id, limit = 1, keys: only = null } = {}) {
    //`only` is for a caller that means one particular copy -- the challenge card's Open
    //button, which must consume the coffer that dropped there and not the first one that
    //happens to be sitting in the inventory
    const keys = (only ?? exports.cofferKeys({ user_profile })).slice(0, Math.max(0, limit))
    if (!keys.length) {
        return { opened: 0, items: [] }
    }
    const used = Date.now()
    const claimed = await exports.claimProfileItems({ profile_ref, keys, stamp: { used } })
    if (!claimed.length) {
        return { opened: 0, items: [] }
    }

    //stamp the in-memory profile too. The listener that refreshes the cache from the write
    //above lands whenever it lands, and every caller here re-renders immediately -- without
    //this the card can repaint with its Open button still on, and the inventory with a
    //count that hasn't moved. Same pattern applyHeat uses.
    claimed.forEach(key => {
        if (user_profile?.items?.[key]) {
            user_profile.items[key].used = used
        }
    })

    //grow the owned-items snapshot as we roll so the duplicate-avoidance logic can see
    //what the earlier coffers in this same batch already handed over -- otherwise a bulk
    //open rolls all of them against the profile as it stood before the first one. It's one
    //Set that the loop adds to rather than a fresh copy of the inventory per roll: Open All
    //on a stockpile is thousands of rolls, and re-deriving it each time is quadratic in the
    //size of the very profile that got big enough to want the button.
    const context = exports.rollContext({ user_profile, db, member_id })
    const rolled = []
    const writes = {}
    claimed.forEach(key => {
        for (let j = 0; j < 4; j++) {
            const item = exports.randomChallengeItem({ user_profile, current_challenge: null, db, member_id, coffer: true, context })
            let condensed = { coffer: key, date: Date.now(), id: item.id }
            if (item.upgrade) {
                condensed = { ...condensed, upgrade: item.upgrade, health: item.health }
            }
            //push() with no argument only mints the key, it doesn't write -- so the whole
            //batch lands in the one update below instead of 1,208 separate round trips
            const new_key = profile_ref.child('items').push().key
            writes[new_key] = condensed
            context.owned_ids.add(item.id)
            rolled.push(item)
        }
    })
    await profile_ref.child('items').update(writes)
    return { opened: claimed.length, items: rolled }
}

//what came out of an open, as one embed. A single coffer gets the four items spelled out
//the way it always has; a bulk open can't -- three hundred coffers is 1,200 items against
//Discord's 25-field, 6,000-character ceiling -- so it collapses to counts by rarity with
//the legendaries and rares named, which are the only ones anybody reads the list for.
exports.cofferEmbed = function ({ items: rolled, opened, user_profile, name, avatar } = {}) {
    const embed = new EmbedBuilder()
        .setAuthor({ name: `${name} opened ${opened > 1 ? `${number_with_commas(opened)} 🎁Collectible Coffers` : 'a 🎁Collectible Coffer'}`, iconURL: avatar })

    if (opened <= 1) {
        return embed.addFields(...rolled.map(item => ({ name: exports.itemString({ item, user_profile }), value: `\`📀${number_with_commas(item.value)}\` | ${item.description}` })))
    }

    //tally by id so the named lines read "Ratts Tyerell ×3" rather than repeating
    const tally = new Map()
    rolled.forEach(item => tally.set(item.id, { item, count: (tally.get(item.id)?.count ?? 0) + 1 }))
    const by_rarity = rarity => [...tally.values()].filter(t => t.item.rarity == rarity)
    const named = t => `${raritysymbols[t.item.rarity]} ${t.item.name}${t.count > 1 ? ` ×${t.count}` : ''}`

    const headline = ['legendary', 'rare'].flatMap(r => by_rarity(r).map(named))
    const counts = ['legendary', 'rare', 'uncommon', 'common']
        .map(r => ({ r, n: by_rarity(r).reduce((sum, t) => sum + t.count, 0) }))
        .filter(c => c.n)
        .map(c => `${raritysymbols[c.r]} ${number_with_commas(c.n)}`)
        .join(' · ')

    const total = rolled.reduce((sum, item) => sum + exports.itemValue({ item }), 0)
    //4,096 is the description ceiling; drop whole names off the end rather than slicing
    //one in half, and say how many didn't fit
    let shown = headline, dropped = 0
    while (shown.join('\n').length > 3600) {
        shown = shown.slice(0, -1)
        dropped++
    }

    return embed.setDescription([
        `**${number_with_commas(rolled.length)} items** · ${counts}`,
        shown.length ? shown.join('\n') : '',
        dropped ? `-# +${number_with_commas(dropped)} more` : '',
        `-# Total value \`📀${number_with_commas(total)}\``
    ].filter(Boolean).join('\n\n'))
}

exports.userPicker = function ({ selection, row, customid, placeholder, db, descriptions } = {}) {
    //let selected_user = selection[2].sel
    const userselector = new StringSelectMenuBuilder()
        .setCustomId(customid)
        .setPlaceholder(placeholder)
        .setMinValues(1)
        .setMaxValues(1)
    let users = Object.keys(db.user).filter(u => db.user[u].random && Object.values(db.ch.times).filter(t => t.user == db.user[u].discordID).length > 0).sort((a, b) => db.user[a].name.localeCompare(db.user[b].name))


    users = users.filter(u => descriptions ? descriptions[u] : true).map(u => {
        return (
            {
                label: db.user[u].name,
                value: String(u),
                description: descriptions ? descriptions[u] : `${Object.values(db.ch.times).filter(t => t.user == db.user[u].discordID).length} submissions | 📀${number_with_commas(db.user[u].random.truguts_earned)} earned`,
                emoji: db.user[u].random.progression ?
                    {
                        id: level_symbols[Math.min(Math.floor(exports.playerLevel(db.user[u].random.progression).level / 4), 6)].split(":")[2].replace(">", "")
                    } :
                    {
                        name: '◼'
                    }
            }
        )
    })

    userselector.addOptions(
        ...exports.paginator({
            value: selection[row]?.[0], array: users
        })
    )

    const row1 = new ActionRowBuilder().addComponents(userselector)
    return [row1]
}

exports.collectionReward = function ({ user_profile }) {
    let rewards = {}
    let collections = exports.Collections()
    if (!user_profile.items) {
        return rewards
    }
    collections.forEach(collection => {
        let collection_items = Object.values(user_profile.items).filter(i => ![i.scrapped, i.fed, i.used, i.locked].includes(true)).map(i => i.id).filter(item => collection.items.includes(item))
        if (collection.key == 'chance_cube') {
            if (collection_items.filter(i => i == 95).length >= 3 && collection_items.filter(i => i == 96).length >= 3) {
                rewards.chance_cube = true
            }
        } else if ([...new Set(collection_items)].length >= collection.items.length) {
            rewards[collection.key] = true
        }
    })
    return rewards
}

//the specific live items a claim locks
//(the chance cube needs 3 of each side; other collections one of each id)
exports.collectionLockKeys = function ({ user_profile, collection }) {
    let available = exports.availableItemsforCollection({ user_profile })
    let lock_keys = []
    if (collection.key == 'chance_cube') {
        [95, 96].forEach(id => {
            lock_keys.push(...available.filter(i => i.id == id).slice(0, 3).map(i => i.key))
        })
    } else {
        [...new Set(collection.items)].forEach(id => {
            let match = available.find(i => i.id == id && !lock_keys.includes(i.key))
            if (match) {
                lock_keys.push(match.key)
            }
        })
    }
    return lock_keys
}

//items a claim would lock the last free copy of, with the other unclaimed collections that still need them
//(shared items are by design: the player chooses which collection to redeem, or finds duplicates)
exports.collectionClaimConflicts = function ({ user_profile, collection }) {
    let lock_keys = exports.collectionLockKeys({ user_profile, collection })
    let remaining = exports.availableItemsforCollection({ user_profile }).filter(i => !lock_keys.includes(i.key))
    let others = exports.Collections().filter(c => c.key != collection.key && !user_profile.effects?.[c.key])
    let conflicts = []
    ;[...new Set(lock_keys.map(k => user_profile.items[k].id))].forEach(id => {
        let left = remaining.filter(i => i.id == id).length
        let needing = others.filter(c => c.key == 'chance_cube' ? [95, 96].includes(id) && left < 3 : c.items.includes(id) && !left)
        if (needing.length) {
            conflicts.push({ name: items.find(i => i.id == id)?.name ?? String(id), collections: needing.map(c => c.name) })
        }
    })
    return conflicts
}

exports.collectionRewardEmbed = function ({ key, name, avatar }) {
    let collection = exports.Collections().find(c => c.key == key)
    const congratsEmbed = new EmbedBuilder()
        .setAuthor({ name: name + " completed a collection!", iconURL: avatar })
        .setDescription(`Reward: ${collection.reward}`)
        .setColor("FFB900")
        .setTitle(`${collection.emoji} ${collection.name}`)
    return congratsEmbed
}

//The item a player earned on a challenge, as the rolled instance rather than the
//stock definition. earnings only records the item id, and the base definitions in
//item.js carry health: 255 -- so rendering the definition shows every part at
//[100%]. The instance is stamped with the challenge message it dropped from, so
//find it on the earner's profile and merge it over the definition. Falls back to a
//health-less definition when the copy is gone (traded, scrapped, fed) so the card
//shows no percentage instead of a wrong one.
exports.earnedItem = function ({ current_challenge, member, user_profile, db } = {}) {
    const id = current_challenge?.earnings?.[member]?.item
    if ([undefined, null, ""].includes(id)) {
        return null
    }
    const base = items.find(i => i.id == id)
    if (!base) {
        return null
    }
    const owner = Object.values(db?.user ?? {}).find(u => u.discordID == member)?.random ?? user_profile
    //carry the profile key back with it -- the card's Open button has to consume this
    //exact copy, not merely some item on the profile that shares its id
    const key = Object.keys(owner?.items ?? {}).find(k => owner.items[k].id == id && owner.items[k].challenge == current_challenge.message)
    return key ? { ...base, ...owner.items[key], key } : { ...base, health: undefined }
}

exports.itemString = function ({ item, user_profile }) {
    //only live copies count as duplicates -- scrapped/fed/used items are gone
    let dup = (user_profile?.items ? Object.values(user_profile.items).filter(i => i.id == item.id && exports.usableItem({ item: i })).length > 1 : false) && !['collectible_coffer', 'trugut_boost', 'sabotage_kit', 'clean_record', 'alibi'].includes(item.id)
    return `${raritysymbols[item.rarity]} ${item.name}` + (typeof item.health == 'number' ? ` [${Math.round(item.health * 100 / 255)}%]` : '') + (dup ? " (duplicate)" : "")
}

exports.collectionRewardUpdater = function ({ user_profile, client, interaction, profile_ref, name, avatar } = {}) {
    //collection rewards
    let collection_rewards = exports.collectionReward({ user_profile })
    let planet_keys = planets.map(p => p.name.toLowerCase().replaceAll(" ", "_"))
    Object.keys(collection_rewards).forEach(key => {
        if (!user_profile[key]) {
            postMessage(client, interaction.channelId, { embeds: [exports.collectionRewardEmbed({ key, name, avatar })] })
            if (planet_keys.includes(key)) {
                exports.manageTruguts({ user_profile, profile_ref, transaction: 'd', amount: 100000 })
            }
        }
    })
    profile_ref.child('effects').update(collection_rewards)
}

exports.paginator = function ({ value, array } = {}) {
    if (array.length < 25) {
        return array
    } else {
        let index = array.map(a => a.value).indexOf(value) ?? 0
        let page_length = 21
        let page = Math.max(0, value?.includes('page_') ? Number(value.replace('page_', '')) : Math.floor(index / page_length))
        let max_pages = Math.floor(array.length / page_length)

        return [
            page > 1 ? {
                label: `Page 1`,
                value: `page_${0}`,
                emoji: {
                    name: '⏮'
                }
            } : null,
            page > 0 ? {
                label: `Page ${page}`,
                value: `page_${page - 1}`,
                emoji: {
                    name: '◀'
                }
            } : null,
            ...array.slice(page_length * page, page_length * (page + 1)),
            page < max_pages ? {
                label: `Page ${page + 2}`,
                value: `page_${page + 1}`,
                emoji: {
                    name: '▶'
                }
            } : null,
            page < max_pages - 1 ? {
                label: `Page ${max_pages + 1}`,
                value: `page_${max_pages}`,
                emoji: {
                    name: '⏭'
                }
            } : null,
        ].filter(o => o !== null)

    }
}

exports.tradeEmbed = function ({ trade, db } = {}) {
    let traders = Object.keys(trade.traders)
    const tradeEmbed = new EmbedBuilder()
        .setTitle(trade.completed ? ':handshake: Successful Trade :handshake:' : ':warning: Trade Offer :warning:')
        .setColor("#ED4245")

    if (!trade.completed) {
        tradeEmbed
            .setFooter({ text: '♦ indicates item is needed for a collection by its current owner' })
            .setImage("https://media.discordapp.net/attachments/1135800422066556940/1152866985391161384/trade_image.png")
    }
    traders.forEach(key => {
        let other = traders.filter(k => k !== key)
        let other_name = db.user[other].name
        let trade_items = (trade.traders[key].items ? Object.values(trade.traders[key].items).map(i => {
            let item = db.user[trade.completed ? other : key].random.items[i]
            let enriched_item = { ...items.find(j => j.id == item?.id), ...item }
            return (
                {
                    string: exports.itemString({ item: enriched_item }),
                    value: exports.itemValue({ item: enriched_item })
                }
            )
        }) : null)
        tradeEmbed.addFields({
            name: `${other_name} receive${trade.completed ? 'd' : 's'}:`,
            value: (trade.traders[key].truguts ? `\`📀${number_with_commas(trade.traders[key].truguts)}\`\n` : '') +
                (trade_items ? `${trade_items.map(i => i.string).join("\n")}\n\nTotal value: \`📀${number_with_commas(trade_items.reduce((a, b) => a + Number(b.value), 0) + trade.traders[key].truguts)}\`` : '') +
                (!trade.traders[key].truguts && !trade.traders[key].items ? 'nothing' : ''), inline: true
        })
    })
    return tradeEmbed
}

exports.tradeComponents = function ({ trade, db, selection } = {}) {
    let comp = []
    let traders = Object.keys(trade.traders)
    let tradables = {}
    let collections = exports.Collections()
    traders.forEach(key => {
        let player_items = db.user[key].random.items ?? {}
        tradables[key] = {
            name: db.user[key].name,
            selected: trade.traders[key].items ? Object.values(trade.traders[key].items) : [],
            items: Object.keys(player_items).map(k => ({ ...items.find(i => i.id == player_items[k].id), ...player_items[k], key: k })).filter(i => exports.usableItem({ item: i }) && !i.locked),
        }
    })

    traders.forEach(key => {
        let other_player = traders.filter(k => k !== key)[0]
        let other_items = tradables[other_player].items
        tradables[key].tradable = tradables[key].items.filter(i => !other_items.map(j => j.id).includes(i.id) || (['trugut_boost', 'sabotage_kit', 'collectible_coffer', 'clean_record', 'alibi'].includes(i.id)))
        let collectible = []
        collections.filter(c => !db.user[key].random.effects?.[c.key]).forEach(c => {
            c.items.forEach(i => {
                let collect = tradables[key].tradable.find(j => j.id == i && !collectible.includes(j.key))
                if (collect) {
                    collectible.push(collect.key)
                }
            })
        })
        tradables[key].tradable = tradables[key].tradable.map(i => ({ ...i, collectible: collectible.includes(i.key) }))
    })
    const raritymap = {
        'common': 0,
        'uncommon': 1,
        'rare': 2,
        'legendary': 3
    }
    traders.forEach((key, index) => {
        let options = exports.paginator({
            value: selection?.[index]?.[0], array: tradables[key].tradable.sort((a, b) => a.rarity == b.rarity ? a.name == b.name ? a.date - b.date : a.name.localeCompare(b.name) : raritymap[b.rarity] - raritymap[a.rarity]).map(t => (
                {
                    label: `${tradables[key].selected.includes(t.key) ? '[TRADING] ' : ''}${t.name} ${typeof t.health == 'number' ? `(${Math.round(t.health * 100 / 255)}%)` : ``}${t.collectible ? ' ♦' : ''}`,
                    value: t.key,
                    description: (`📀${number_with_commas(exports.itemValue({ item: t }))} | ${tradables[key].selected.includes(t.key) ? 'Select to remove' : t.description}`).slice(0, 100),
                    emoji: { name: tradables[key].selected.includes(t.key) ? '↔' : raritysymbols[t.rarity] },
                }
            ))
        })
        //a select menu can't be empty -- show a placeholder when there's nothing to trade
        if (!options.length) {
            options = [{
                label: 'No items',
                value: 'no',
                description: 'This player has no tradable items, but can still offer truguts',
                emoji: { name: '❌' }
            }]
        }
        comp.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
            .setCustomId(`challenge_random_trade_${index}`)
            .setPlaceholder(`Select items from ${tradables[key].name}`)
            .setMinValues(0)
            .addOptions(...options)))
    })

    const TrugutButton = new ButtonBuilder()
        .setCustomId("challenge_random_trade_truguts")
        .setStyle(ButtonStyle.Secondary)
        .setLabel(`Truguts`)
    const AgreeButton = new ButtonBuilder()
        .setCustomId("challenge_random_trade_agree")
        .setStyle(ButtonStyle.Success)
        .setLabel(`Agree to Trade [${Object.values(trade.traders).map(t => t.agreed).filter(t => t).length}/2]`)
        .setDisabled(!Object.values(trade.traders).map(t => t.truguts > 0).includes(true) && !Object.values(trade.traders).map(t => t.items ? true : false).includes(true))
    const ResetButton = new ButtonBuilder()
        .setCustomId("challenge_random_trade_reset")
        .setStyle(ButtonStyle.Secondary)
        .setLabel(`Reset`)

    const CancelButton = new ButtonBuilder()
        .setCustomId("challenge_random_trade_cancel")
        .setStyle(ButtonStyle.Danger)
        .setLabel(`Cancel`)

    comp.push(new ActionRowBuilder().addComponents(AgreeButton, TrugutButton, ResetButton, CancelButton))
    return comp
}

exports.itemValue = function ({ item } = {}) {
    //typeof check: a part rolled at 0 health is worth 0, not full price
    return Math.round(item.value * (typeof item.health == 'number' ? (item.health / 255) : 1))
}

exports.getProfileItems = function ({ user_profile } = {}) {
    return user_profile.items ? Object.keys(user_profile.items).map(key => {
        let item = items.find(i => i.id == user_profile.items[key].id)
        return ({ ...item, ...user_profile.items[key], key })
    }
    ).filter(i => exports.usableItem({ item: i })) : []
}

exports.availableItemsforCollection = function ({ user_profile } = {}) {
    return exports.getProfileItems({ user_profile }).filter(i => !i.locked)
}

exports.collectibleItems = function ({ user_profile } = {}) {
    let profile_items = exports.availableItemsforCollection({ user_profile })
    let collections = exports.Collections()
    let collectible_items = []
    collections.filter(c => !user_profile.effects?.[c.key]).forEach(c => {
        c.items.forEach(i => {
            let collectible = profile_items.find(p => p.id == i && !collectible_items.map(c => c.key).includes(p.key))
            if (collectible) {
                collectible_items.push(collectible)
            }
        })
    })
    return collectible_items
}

exports.availableItemsforTrade = function ({ user_profile } = {}) {
    return exports.getProfileItems({ user_profile }).filter(i => ![i.locked ? true : false, i.repairing ? true : false].includes(true))
}

exports.availableItemsforScrap = function ({ user_profile } = {}) {
    return exports.getProfileItems({ user_profile }).filter(i => ![i.locked ? true : false, i.repairing ? true : false].includes(true) && !['trugut_boost', 'sabotage_kit', 'collectible_coffer', 'clean_record', 'alibi', 70].includes(i.id))
}

exports.availableItemsforRepairs = function ({ user_profile } = {}) {
    return exports.getProfileItems({ user_profile }).filter(i => !(i.upgrade && i.repairing) && !(exports.isDroid({ item: i }) && (i.tasks ? Object.values(i.tasks).filter(t => !t.complete).length : 0) >= exports.repairAbility({ droid: i, user_profile }).parts))
}

exports.getUsables = function ({ user_profile } = {}) {
    let usables = exports.getProfileItems({ user_profile })
    const specials = [
        {
            value: 'collectible_coffer',
            emoji: {
                name: '🎁'
            }
        },
        {
            value: 'sabotage_kit',
            emoji: {
                name: '💥'
            }
        },
        {
            value: 'trugut_boost',
            emoji: {
                name: '⚡'
            }
        },
        {
            value: 'clean_record',
            emoji: {
                name: '🧽'
            }
        },
        {
            value: 'alibi',
            emoji: {
                name: '🪪'
            }
        }
    ]
    return [...specials].map(i => ({ ...i, label: `${items.find(j => j.id == i.value).name} (${usables.filter(j => j.id == i.value).length})`, description: items.find(j => j.id == i.value).description }))
}

exports.isDroid = function ({ item } = {}) {
    return [102, 103, 104, 105, 106, 107, 141, 184].includes(item.id)
}

exports.anniversaryMonth = function () {
    return exports.easternTime().month() == 4
}

exports.aprilFoolsDay = function () {
    return exports.easternTime().month() == 3 && exports.easternTime().date() == 1
}

exports.getNeededItems = function ({ user_profile } = {}) {
    let collections = exports.Collections()
    let profile_items = exports.availableItemsforTrade({ user_profile })
    let needed = []
    collections.filter(c => !user_profile.effects?.[c.key]).forEach(c => {
        if (c.key == 'chance_cube') {
            //count-aware: the chance cube needs 3 of each side
            [95, 96].forEach(id => {
                let owned = profile_items.filter(j => j.id == id).length
                for (let n = owned; n < 3; n++) {
                    needed.push(id)
                }
            })
        } else {
            c.items.forEach(i => {
                if (!profile_items.map(j => j.id).includes(i)) {
                    needed.push(i)
                }
            })
        }
    })
    return needed
}

exports.droidLevel = function ({ droid } = {}) {
    let raw_level = droid.level ?? 0
    let level = Math.floor(raw_level / 255)
    return level
}

exports.repairAbility = function ({ droid, user_profile } = {}) {
    let repair_speed = droid.repair_speed * (user_profile.effects?.pitdroid_team ? 0.5 : 1)
    let droid_level = exports.droidLevel({ droid })
    for (let i = 0; i < droid_level; i++) {
        repair_speed *= 0.9
    }
    return {
        speed: repair_speed,
        parts: Math.floor(droid_level / 5) + 1
    }
}

exports.repairDuration = function ({ repair_speed, health } = {}) {
    return 1000 * 60 * 60 * repair_speed * (255 - health) / 255
}

exports.completeRepairs = function ({ user_profile, profile_ref, client, member } = {}) {
    if (!user_profile.items) {
        return
    }
    let repairing_droids = Object.keys(user_profile.items).filter(i => exports.isDroid({ item: user_profile.items[i] }) && user_profile.items[i].repairing)
    repairing_droids.forEach(key => {
        let droid = user_profile.items[key]
        let droid_info = items.find(i => i.id == droid.id)
        let repair_ability = exports.repairAbility({ droid: { ...droid_info, ...droid }, user_profile })
        if (droid.tasks) {
            let task_key = Object.keys(droid.tasks).find(t => !droid.tasks[t].complete && droid.tasks[t].date)
            if (task_key) {
                let task = droid.tasks[task_key]
                let repaired_health = 255 - user_profile.items[task.part].health
                let task_finished = task.date + exports.repairDuration({ repair_speed: repair_ability.speed, health: user_profile.items[task.part].health })
                if (Date.now() > task_finished) {
                    //update task
                    task.complete = true
                    profile_ref.child('items').child(key).child('tasks').child(task_key).update({ complete: true, date: false })

                    //update part health
                    profile_ref.child('items').child(task.part).update({ health: 255, repairing: false })

                    //level up pitdroid
                    profile_ref.child('items').child(key).update({ level: (user_profile.items[key].level ?? 0) + repaired_health })

                    //start next task
                    let next_task = Object.keys(droid.tasks).find(t => !droid.tasks[t].complete && !droid.tasks[t].date)
                    if (next_task) {
                        profile_ref.child('items').child(key).child('tasks').child(next_task).update({ date: Date.now() })
                    } else {
                        profile_ref.child('items').child(key).update({ repairing: false })
                    }

                    postMessage(client, '551786988861128714', {
                        content: `<@${member}> ${droid.nick ? droid.nick : 'your ' + items.find(i => i.id == droid.id).name} finished repairing a ${items.find(i => i.id == user_profile.items[task.part].id).name}`,
                        flags: [4096]
                    })
                }
            }

        }
    })
}
