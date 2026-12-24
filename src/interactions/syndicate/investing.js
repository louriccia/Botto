// Investing in a challenge (docs/sponsorship.md §5, §8): who may, what it would change, the write,
// and the posts it sets off. The screens are in ../syndicate.js.

const { ServerValue } = require('firebase-admin').database;
const { MessageFlags, escapeMarkdown } = require('discord.js');
const { testing } = require('../../../config.js');
const { channels, test_channel } = require('../../data/discord/channel.js');
const { postMessage } = require('../../discord.js');
const { truguts } = require('../../data/challenge/trugut.js');
const { number_with_commas, time_fix } = require('../../generic.js');
const { deedId, setupName, syndicateOf, defaultSyndicateName, sponsorHolders, aceOf, leadSponsor, bestTimesByDeed } = require('../challenge/functions.js');

const junkyard_channel = channels.find(c => c.name == 'bottos-junkyard').id;
const tg = v => `📀${number_with_commas(Math.round(Number(v) || 0))}`;

// "20,000", "20k", "1.5m" -> a whole number of truguts, or null
exports.parseAmount = function (text) {
    const m = /^(\d+(?:\.\d+)?|\.\d+)([kmbt]?)$/i.exec(String(text ?? '').replace(/[📀,_\s]/gu, ''));
    if (!m) return null;
    const amount = Math.round(Number(m[1]) * { '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 }[m[2].toLowerCase()]);
    return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
};

// a deed id back into the setup it names, or null if it isn't one
exports.setupOf = function (db, id) {
    const deed = db.ch.deeds?.[id];
    if (deed) return deed;
    const parts = String(id ?? '').split('_').map(Number);
    if (parts.length != 7 || parts.some(p => !Number.isInteger(p) || p < 0) || parts[0] > 24 || parts[1] > 22) return null;
    const [track, racer, laps, nu, mirror, skips, backwards] = parts;
    return { track, racer, conditions: { laps, nu: !!nu, mirror: !!mirror, skips: !!skips, backwards: !!backwards } };
};

// what to call a challenge in a sentence
exports.nameOf = setup => setup?.title?.trim() ? `"${escapeMarkdown(setup.title.trim())}" (${setupName(setup)})` : setupName(setup);

const stakeOf = (db, id, member) => Number(db.ch.deeds?.[id]?.stakes?.[member]) || 0;
exports.totalStaked = (db, id) => Object.values(db.ch.deeds?.[id]?.stakes ?? {}).reduce((a, v) => a + (Number(v) || 0), 0);

// You have to have raced a challenge since investing opened; topping up what you hold always works
exports.canInvest = function (db, member, setup) {
    const id = deedId(setup);
    if (!id) return false;
    if (stakeOf(db, id, member) > 0) return true;
    return Object.values(db.ch.times ?? {}).some(t => t?.user == member && t.date >= truguts.invest_launch && deedId(t) == id);
};

// Sorry About the Mess: each other holder with the effect gets 10% of the investment × their share of
// what was invested just before it. It comes out of what would have been destroyed.
exports.messCuts = function ({ db, setup, member, amount }) {
    const holders = sponsorHolders({ current_challenge: setup, db });
    const total = holders.reduce((a, h) => a + h.stake, 0);
    return holders
        .filter(h => h.id != String(member) && db.user[h.user]?.random?.effects?.sorry_mess)
        .map(h => ({ id: h.id, user: h.user, amount: Math.floor(amount * truguts.mess_cut * h.stake / total) }))
        .filter(c => c.amount > 0);
};

// Everything an investment would change, worked out by the same code that will pay it: the challenge
// is copied with the new stake on it and its holders are asked for again
exports.previewInvestment = function ({ db, setup, member, amount }) {
    member = String(member);
    const id = deedId(setup);
    const stakes = { ...(db.ch.deeds?.[id]?.stakes ?? {}) };
    stakes[member] = (Number(stakes[member]) || 0) + amount;
    const after = { ...db, ch: { ...db.ch, deeds: { ...db.ch.deeds, [id]: { ...setup, stakes } } } };
    const side = view => {
        const holders = sponsorHolders({ current_challenge: setup, db: view });
        const total = holders.reduce((a, h) => a + h.stake, 0);
        const mine = holders.find(h => h.id == member);
        return { share: mine ? mine.stake / total : 0, weight: mine?.weight ?? 0, cut: (mine?.weight ?? 0) * truguts.sponsor_rent * 100, controls: !!mine?.controls, controller: holders.find(h => h.controls) ?? null, ace: aceOf(view, setup) };
    };
    const rival = Math.max(0, ...Object.entries(stakes).filter(([m]) => m != member).map(([, v]) => Number(v) || 0));
    const month = Object.values(db.ch.ledger ?? {})
        .filter(e => e?.deed == id && e.kind != 'invest' && e.racer != member && e.date > Date.now() - 30 * 864e5)
        .reduce((a, e) => a + (Number(e.amount) || 0), 0);
    return {
        before: side(db),
        after: side(after),
        // what it would take, from what they hold now, to be ahead of the biggest other investor
        to_control: Math.max(0, rival - stakeOf(db, id, member) + 1),
        month,
        best: bestTimesByDeed(db.ch.times)[id]?.[member] ?? null,
        cuts: exports.messCuts({ db, setup, member, amount }),
    };
};

// Record an investment: the stake, the ledger entry, any Sorry About the Mess cuts, a syndicate if
// they have none, and the truguts spent, all in one write, so none of it can land without the rest.
// `paid` means the caller has charged for it already (the shop does).
const inFlight = new Set();
exports.invest = async function ({ client, database, db, setup, member, user_key, name, amount, paid = false }) {
    member = String(member);
    const id = deedId(setup);
    if (!id || !Number.isSafeInteger(amount) || amount <= 0) return { error: 'amount' };
    const profile = db.user[user_key]?.random;
    if (!paid) {
        if (amount < truguts.invest_min) return { error: 'minimum' };
        if (!exports.canInvest(db, member, setup)) return { error: 'unraced' };
        if (!(profile.truguts_earned - profile.truguts_spent >= amount)) return { error: 'funds' };
    }
    if (!paid && inFlight.has(member)) return { error: 'busy' }; // already charged for: never dropped
    inFlight.add(member);
    try {
        const cuts = exports.messCuts({ db, setup, member, amount });
        const rivals = sponsorHolders({ current_challenge: setup, db }).some(h => h.id != member);
        const lead = leadSponsor(db, setup);
        const add = ServerValue.increment;
        const now = Date.now();
        const update = { [`challenge/deeds/${id}/stakes/${member}`]: add(amount) };
        if (!db.ch.deeds?.[id]) {
            const c = setup.conditions;
            Object.assign(update, {
                [`challenge/deeds/${id}/track`]: setup.track,
                [`challenge/deeds/${id}/racer`]: setup.racer,
                [`challenge/deeds/${id}/conditions`]: { laps: c.laps, nu: !!c.nu, mirror: !!c.mirror, skips: !!c.skips, backwards: !!c.backwards },
                [`challenge/deeds/${id}/created`]: now,
            });
        }
        // `amount` and `shares` mean what they do on every other entry: truguts paid to syndicates.
        // What was invested is on its own field, so it never counts as somebody's earnings.
        update[`challenge/ledger/${database.ref('challenge/ledger').push().key}`] = {
            deed: id, date: now, kind: 'invest', member, invested: amount,
            amount: cuts.reduce((a, c) => a + c.amount, 0),
            ...(cuts.length ? { shares: Object.fromEntries(cuts.map(c => [c.id, c.amount])) } : {}),
        };
        cuts.forEach(c => { update[`users/${c.user}/random/truguts_earned`] = add(c.amount) });
        if (!profile?.syndicate?.name) {
            update[`users/${user_key}/random/syndicate`] = { name: defaultSyndicateName(name, db), emoji: '📢', motto: '', founded: now };
        }
        if (!paid) {
            update[`users/${user_key}/random/truguts_spent`] = add(amount);
            update[`users/${user_key}/random/purchases/${database.ref('users').push().key}`] = { date: now, purchased_item: 'investment', selection: id, amount };
        }
        await database.ref().update(update);
        // only when it's a rival's challenge. A post that fails must never look like an investment that did.
        if (rivals) {
            const took = lead != member && leadSponsor(db, setup) == member;
            await post(client, `${synd(db, member)} invested ${tg(amount)} in ${exports.nameOf(db.ch.deeds[id])}${took ? ` and took control from ${synd(db, lead)}` : ''}`)
                .catch(err => console.error('[investing] post failed:', err?.message ?? err));
        }
        return { cuts };
    } finally {
        inFlight.delete(member);
    }
};

// ---- posts

// One short line in #bottos-junkyard, with no ping. The local test bot shares the live database, so it
// posts to its own channel instead.
const post = (client, content) => postMessage(client, testing ? test_channel : junkyard_channel, {
    content, allowedMentions: { parse: [] }, flags: MessageFlags.SuppressNotifications,
});
const synd = (db, member) => { const s = syndicateOf(db, member); return `${s.emoji} **${s.name}**` };

// A run just went in: say so if it took the Ace from somebody. `before` is aceOf() from before it.
exports.aceAlert = async function ({ client, db, setup, before }) {
    const after = aceOf(db, setup);
    if (!before || !after || before.member == after.member || !(after.time < before.time)) return;
    await post(client, `⏱️ ${synd(db, after.member)} took the Ace from ${synd(db, before.member)} on ${exports.nameOf(db.ch.deeds[deedId(setup)])} with \`${time_fix(after.time)}\``);
};
