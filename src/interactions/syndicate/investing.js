// Investing in a challenge (docs/sponsorship.md §5, §8): who may, what it would change, the write,
// and the DMs it sets off. The screens are in ../syndicate.js.

const { ServerValue } = require('firebase-admin').database;
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown } = require('discord.js');
const { testing } = require('../../../config.js');
const { dmUser } = require('../../cron/dmHelper.js');
const { truguts } = require('../../data/challenge/trugut.js');
const { number_with_commas, time_fix } = require('../../generic.js');
const { deedId, setupName, syndicateOf, defaultSyndicateName, sponsorHolders, aceOf, cutText, showsSetting, bestTimesByDeed } = require('../challenge/functions.js');

const ALERT_GAP = 60 * 60 * 1000; // one investment alert per challenge per hour, later ones folded in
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
        const others = sponsorHolders({ current_challenge: setup, db }).filter(h => h.id != member);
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
        // a DM that fails must never look like an investment that did
        await alertInvestors({ client, database, db, id, investor: member, amount, others, cuts })
            .catch(err => console.error('[investing] alerts failed:', err?.message ?? err));
        return { cuts };
    } finally {
        inFlight.delete(member);
    }
};

// ---- alerts

// The local test bot shares the live database, so it must not message real players
const dm = (client, member, payload, context) => {
    if (testing) {
        console.log(`[investing] test bot, DM to ${member} not sent: ${payload.content}`);
        return true;
    }
    return dmUser(client, member, { ...payload, allowedMentions: { parse: [] } }, { context });
};
const wantsAlerts = (db, member) => showsSetting(Object.values(db.user ?? {}).find(u => u?.discordID == member)?.random, 'alerts');
const alertButton = (id, label, emoji) => [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`syndicate_invest_${id}`).setLabel(label).setEmoji(emoji).setStyle(ButtonStyle.Secondary)
)];

function investmentMessage(db, id, member, investors) {
    const deed = db.ch.deeds[id];
    const holders = sponsorHolders({ current_challenge: deed, db });
    const total = holders.reduce((a, h) => a + h.stake, 0);
    const mine = holders.find(h => h.id == member);
    const lead = holders.find(h => h.controls);
    const synd = m => { const s = syndicateOf(db, m); return `${s.emoji} **${s.name}**` };
    const cut = Object.values(investors).reduce((a, i) => a + (Number(i.cut) || 0), 0);
    return {
        content: [
            ...Object.entries(investors).map(([m, i]) => `${synd(m)} invested ${tg(i.amount)} in ${exports.nameOf(deed)}.`),
            `Your syndicate now holds **${Math.round((mine?.stake ?? 0) / total * 100)}%** of it and earns **${cutText((mine?.weight ?? 0) * truguts.sponsor_rent * 100)}** of what racers win there. ${lead?.id == member ? 'You still control it.' : `${synd(lead.id)} controls it.`}`,
            cut > 0 ? `*Sorry About the Mess* paid you ${tg(cut)}.` : null,
        ].filter(Boolean).join('\n'),
        components: alertButton(id, 'Top up', '📜'),
    };
}

async function alertInvestors({ client, database, db, id, investor, amount, others, cuts }) {
    const now = Date.now();
    for (const h of others) {
        if (!wantsAlerts(db, h.id)) continue;
        const cut = cuts.find(c => c.id == h.id)?.amount ?? 0;
        if (testing) { // and it must not mark a real alert as sent, either
            dm(client, h.id, investmentMessage(db, id, h.id, { [investor]: { amount, cut } }), 'investment');
            continue;
        }
        const ref = database.ref(`challenge/deeds/${id}/alerts/${h.id}`);
        if (Number(db.ch.deeds?.[id]?.alerts?.[h.id]?.sent) > now - ALERT_GAP) {
            await ref.child(`pending/${investor}`).update({ amount: ServerValue.increment(amount), cut: ServerValue.increment(cut) });
        } else {
            await ref.set({ sent: now });
            await dm(client, h.id, investmentMessage(db, id, h.id, { [investor]: { amount, cut } }), 'investment');
        }
    }
}

// Every minute: send what was held back over the last hour, and clear alerts that are done with
exports.flushAlerts = async function ({ client, database, db }) {
    const now = Date.now();
    for (const [id, deed] of Object.entries(db.ch.deeds ?? {})) {
        for (const [member, alert] of Object.entries(deed?.alerts ?? {})) {
            if (Number(alert.sent) > now - ALERT_GAP) continue;
            const ref = database.ref(`challenge/deeds/${id}/alerts/${member}`);
            if (!alert.pending) {
                await ref.remove();
                continue;
            }
            // marked sent first, so a slow DM can't be picked up again by the next minute
            await ref.set({ sent: now });
            if (wantsAlerts(db, member)) await dm(client, member, investmentMessage(db, id, member, alert.pending), 'investment');
        }
    }
};

// A run just went in: if it took the Ace from somebody, tell them. `before` is aceOf() from before it.
exports.aceAlert = async function ({ client, db, setup, before }) {
    const after = aceOf(db, setup);
    if (!before || !after || before.member == after.member || !(after.time < before.time) || !wantsAlerts(db, before.member)) return;
    const s = syndicateOf(db, after.member);
    const id = deedId(setup);
    await dm(client, before.member, {
        content: `⏱️ ${s.emoji} **${s.name}** took the Ace on ${exports.nameOf(db.ch.deeds[id])} with \`${time_fix(after.time)}\`, ${(before.time - after.time).toFixed(3)}s faster than you. They now take the Ace's ${Math.round(truguts.sponsor_ace * 100)}% of its earnings.`,
        components: alertButton(id, 'See the challenge', '📜'),
    }, 'ace');
};
