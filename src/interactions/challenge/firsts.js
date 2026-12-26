// First to race: what the first run of a challenge pays, and the milestones on the way to racing them
// all. Every challenge belongs to a set, the ones with the same conditions on every racer and track
// ("3 laps, no upgrades"). The bonus is a shared pot times how rare unraced challenges are in the set:
//   pot: grows by the hour since anyone's last first, and starts over when somebody takes it
//   rarity: the set's size over how many are left, so half gone is ×2
// All of it is worked out from the times, so removing a time puts everything back. The daily and the
// monthly pay a flat bonus and leave the pot alone, but a daily still counts toward its set.

const { MessageFlags } = require('discord.js');
const { testing } = require('../../../config.js');
const { channels, test_channel } = require('../../data/discord/channel.js');
const { postMessage } = require('../../discord.js');
const { truguts } = require('../../data/challenge/trugut.js');
const { tracks } = require('../../data/sw_racer/track.js');
const { racers } = require('../../data/sw_racer/racer.js');
const { number_with_commas } = require('../../generic.js');

const HOUR = 60 * 60 * 1000
const RACERS = 23
const MILESTONES = [0.25, 0.5, 0.75, 0.9, 1]
const junkyard_channel = channels.find(c => c.name == 'bottos-junkyard').id

const isDaily = type => ['cotd', 'cotm'].includes(type)

// functions.js requires this file, so its deedId can only be read once both have loaded
const deedId = challenge => require('./functions.js').deedId(challenge)

// A set's key is the conditions part of a deed id: laps, no upgrades, mirrored, skips, backwards
const setKey = exports.setKey = id => id.split('_').slice(2).join('_')
const setSize = exports.setSize = set => RACERS * (set.split('_')[3] == '1' ? tracks.filter(t => t.skips).length : tracks.length)
const setName = exports.setName = set => {
    const [laps, nu, mirror, skips, backwards] = set.split('_').map(Number)
    return [`${laps} lap${laps == 1 ? '' : 's'}`, nu && 'no upgrades', skips && 'skips', mirror && 'mirrored', backwards && 'backwards'].filter(Boolean).join(', ')
}

// Each set's raced count and who got there first on each, as of `before`, and when the pot last reset
const progress = exports.progress = function (db, before = Infinity) {
    const firsts = {}
    Object.values(db.ch.times ?? {}).forEach(t => {
        const id = t?.conditions ? deedId(t) : null
        if (!id || t.user == null || !(Number(t.time) > 0) || !(t.date < before) || (t.conditions.skips && !tracks[t.track]?.skips)) {
            return
        }
        if (!(firsts[id]?.date <= t.date)) {
            firsts[id] = t
        }
    })
    const raced = {}
    let since = truguts.first_pot.launch
    Object.entries(firsts).forEach(([id, t]) => {
        raced[setKey(id)] = (raced[setKey(id)] ?? 0) + 1
        if (t.date > since && !isDaily(db.ch.challenges?.[t.challenge]?.type)) {
            since = t.date
        }
    })
    return { firsts, raced, since }
}

const potAt = exports.potAt = function (since, now = Date.now()) {
    const { base, hourly, cap } = truguts.first_pot
    return Math.min(cap, base + hourly * Math.max(0, now - since) / HOUR)
}

// What a first in this set pays, to the nearest 10
const worth = exports.worth = function (set, raced, pot) {
    const left = setSize(set) - (raced[set] ?? 0)
    const rarity = left > 0 ? Math.min(truguts.first_pot.rarity, setSize(set) / left) : 0
    return { amount: Math.round(pot * rarity / 10) * 10, rarity, left }
}

// What being first on this challenge pays. It's fixed when the challenge is rolled, so what the card
// shows is what's paid
exports.firstBonus = function ({ db, current_challenge } = {}) {
    const id = deedId(current_challenge)
    if (!id || isDaily(current_challenge.type) || current_challenge.created < truguts.first_pot.launch) {
        return { amount: truguts.first }
    }
    const { raced, since } = progress(db, current_challenge.created)
    const set = setKey(id)
    return { ...worth(set, raced, potAt(since, current_challenge.created)), set }
}

// The unraced line on a card
exports.firstLine = function ({ db, current_challenge } = {}) {
    const { amount, left, set } = exports.firstBonus({ db, current_challenge })
    return `:snowflake: \`📀 ${number_with_commas(amount)}\`${set ? ` First to race · ${number_with_commas(left)} left in ${setName(set)}` : ''}`
}

// The milestone this run took its set past, if it was the first on its challenge
exports.milestone = function ({ db, submission } = {}) {
    const id = deedId(submission)
    if (!id) {
        return null
    }
    const { firsts, raced } = progress(db)
    if (firsts[id]?.challenge !== submission.challenge || String(firsts[id]?.user) !== String(submission.user)) {
        return null
    }
    const set = setKey(id), size = setSize(set), now = raced[set]
    const mark = MILESTONES.filter(m => now - 1 < m * size && now >= m * size).pop()
    if (!mark) {
        return null
    }
    const by = {}
    Object.entries(firsts).filter(([i]) => setKey(i) == set).forEach(([, t]) => { by[t.user] = (by[t.user] ?? 0) + 1 })
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 3)
        .map(([user, n]) => `<@${user}> (${number_with_commas(n)})`).join(', ')
    const racer = `<@${submission.user}> with ${racers[submission.racer].name} on ${tracks[submission.track].name}`
    const { left, rarity } = worth(set, raced, 0)
    const content = mark == 1
        ? `🎉 **${setName(set)}** is complete! All ${number_with_commas(size)} challenges have been raced. The last one went to ${racer}.\nMost firsts: ${top}`
        : `❄️ **${setName(set)}** is ${mark * 100}% raced, thanks to ${racer}. ${number_with_commas(left)} left, and being first on one pays ×${Number(rarity.toFixed(1))}.\nMost firsts: ${top}\n-# See what's left with \`/challenge map\``
    return { set, mark, content }
}

// One message in #bottos-junkyard with no ping. The local test bot shares the live database, so it
// posts to its own channel instead
exports.announceMilestone = async function ({ client, db, submission } = {}) {
    try {
        const reached = exports.milestone({ db, submission })
        if (reached) {
            await postMessage(client, testing ? test_channel : junkyard_channel, {
                content: reached.content, allowedMentions: { parse: [] }, flags: MessageFlags.SuppressNotifications
            })
        }
    } catch (err) {
        console.error('[firsts] milestone post failed:', err?.message ?? err)
    }
}
