// Grand Openings (docs/sponsorship.md §5.4): which challenges a syndicate can open, the daily limit,
// and paying out a pot when its opening closes. Opening one is in ../challenge/shop/grandopening.js.

const { ServerValue } = require('firebase-admin').database;
const { editMessage } = require('../../discord.js');
const { opening_bonuses, racerBonus, beatsBounty } = require('../../data/challenge/opening.js');
const { get_user_key_by_discord_id } = require('../../user.js');
const functions = require('../challenge/functions.js');

const DAY = 24 * 60 * 60 * 1000;
const LIMIT = 23 * 60 * 60 * 1000;
exports.OPEN_FOR = DAY;

// The syndicate's 25 most recently invested-in challenges that it controls, newest first. What was
// invested before the ledger recorded it is dated by the sponsorship that bought it.
exports.openable = function (db, member) {
    member = String(member);
    const last = {};
    const saw = (id, date) => { last[id] = Math.max(last[id] ?? 0, Number(date) || 0) };
    Object.values(db.ch.ledger ?? {}).forEach(e => { if (e?.kind == 'invest' && e.member == member) saw(e.deed, e.date) });
    Object.values(db.ch.sponsors ?? {}).forEach(s => { if ((s?.player?.member ?? s?.sponsor?.member) == member) saw(functions.deedId(s), s.created) });
    return Object.entries(db.ch.deeds ?? {})
        .filter(([, d]) => Number(d?.stakes?.[member]) > 0 && functions.leadSponsor(db, d) == member)
        .map(([id, deed]) => ({ id, deed, invested: last[id] || Number(deed.created) || 0 }))
        .sort((a, b) => b.invested - a.invested)
        .slice(0, 25);
};

// When a syndicate may open its next one, or null if it can now. Sponsored challenges published
// from the shop before Grand Openings count too.
exports.nextOpening = function (db, member) {
    const mine = [
        ...Object.values(db.ch.challenges ?? {}).filter(c => c?.opening?.member == member),
        ...Object.values(db.ch.sponsors ?? {}).filter(s => s?.published && s.sponsor?.member == member),
    ].map(c => Number(c.created) || 0);
    const next = Math.max(0, ...mine) + LIMIT;
    return next > Date.now() ? next : null;
};

// Every minute: split each pot whose opening has closed between whoever raced it, or for
// a bounty whoever beat its target, or give it back
exports.settleOpenings = async function ({ client, database, db }) {
    if (!functions.challengeMirrorReady(db)) return;
    // a minute's grace, so a time sent in at the last second is in
    const due = Object.entries(db.ch.challenges).filter(([, c]) => c?.opening && opening_bonuses[c.opening.bonus]?.pot && !c.opening.paid && c.created + DAY + 60000 < Date.now());
    for (const [id, challenge] of due) {
        // Claimed on a node of its own, which rendering a card never writes to. Only one claim can
        // win, so a pot can't be paid twice by two bots or two ticks.
        const claim = database.ref(`challenge/pots/${id}`);
        const { committed } = await claim.transaction(current => current ? undefined : Date.now());
        if (!committed) continue;
        try {
            const { pot, bounty } = opening_bonuses[challenge.opening.bonus];
            // the time on record, not the submission's copy, which an edited time doesn't change
            const racers = Object.entries(challenge.submissions ?? {})
                .filter(([m, s]) => racerBonus(challenge, m) && (!bounty || beatsBounty(challenge, db.ch.times[s.id]?.time)))
                .map(([m]) => m)
                .map(m => ({ user: get_user_key_by_discord_id(db, m), weight: 1 }))
                .filter(r => r.user);
            const update = {};
            const paid = { date: Date.now(), racers: racers.length, each: racers.length ? Math.floor(pot / racers.length) : 0 };
            functions.splitByWeight(racers, pot).forEach(r => { update[`users/${r.user}/random/truguts_earned`] = ServerValue.increment(r.amount) });
            if (!racers.length) update[`users/${challenge.opening.user}/random/truguts_spent`] = ServerValue.increment(-pot);
            update[`challenge/challenges/${id}/opening/paid`] = paid;
            await database.ref().update(update);
            const current_challenge = structuredClone({ ...challenge, opening: { ...challenge.opening, paid } });
            const card = await functions.updateChallenge({ client, current_challenge, db });
            await editMessage(client, challenge.channel, challenge.message, card);
        } catch (err) {
            console.error(`[opening] settling ${id} failed:`, err?.message ?? err);
            // nothing was paid: let the next minute try again
            if (!db.ch.challenges[id]?.opening?.paid) await claim.remove();
        }
    }
};
