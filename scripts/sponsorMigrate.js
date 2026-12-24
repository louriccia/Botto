// Moves challenge sponsorships onto syndicates (docs/sponsorship.md, stage 2).
//
// Each sponsorship record becomes a stake of its circuit's sponsor price in its setup, at
// challenge/deeds/{deedId}. A setup several people sponsored becomes a proportional split; one
// sponsored several times by one person becomes a larger stake. Sponsors are identified by member
// id, never by the name stored on the record, which is often stale. Every sponsor without a
// syndicate gets one, named "{player}'s Syndicate" until they rename it. Sponsor payouts made
// between the stage 0 deploy and the ledger going live -- rent and reroll costs -- are backfilled
// onto the ledger.
//
// Run it with --apply AFTER the deploy (or run it again after): any payout the bot made without
// writing the ledger is backfilled, and only the part the ledger doesn't already hold.
//
// It's safe to run again: stakes are recomputed from the sponsorship records every time (the bot
// adds a stake whenever a sponsorship is bought, so the two agree), existing syndicates are never
// renamed, and backfill entries are recomputed against the live ledger, so nothing counts twice.
//
// Usage:
//   node scripts/sponsorMigrate.js                 # dry run: report what it would write
//   node scripts/sponsorMigrate.js --out=plan.json # dry run, plus the full plan in a local file
//   node scripts/sponsorMigrate.js --apply         # write it
//   node scripts/sponsorMigrate.js --apply --notify  # also DM each new syndicate's owner (needs the bot token)
//
// Requires the same Firebase env vars the bot uses, e.g. from a local .env file.

require('dotenv').config({ path: `${__dirname}/../.env` });
const fs = require('fs');
const admin = require('firebase-admin');
const { tracks } = require('../src/data/sw_racer/track.js');
const { circuits } = require('../src/data/sw_racer/circuit.js');

admin.initializeApp({
    credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL
    }),
    databaseURL: 'https://botto-efbfd.firebaseio.com'
});
const database = admin.database();

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const notify = args.includes('--notify');
// Stage 3a made the deeds the only source for stakes and titles. This rebuilds them from the old
// sponsorship records and overwrites them, so it would undo every later investment and title.
if (apply) {
    console.error('This migration ran on 2026-12-12 and must not run again: it would overwrite the deeds. A dry run still works.');
    process.exit(1);
}
const outArg = args.find(a => a.startsWith('--out='))?.split('=')[1];

// stage 0 (PR #45) went live here: every sponsor payout since is rent, and belongs on the ledger
const STAGE0 = Date.parse('2026-09-27T21:49:19Z');

// the same key as deedId() in src/interactions/challenge/functions.js
const deedId = c => (Array.isArray(c?.track) || !c?.conditions) ? null
    : [c.track, c.racer, c.conditions.laps, c.conditions.nu ? 1 : 0, c.conditions.mirror ? 1 : 0, c.conditions.skips ? 1 : 0, c.conditions.backwards ? 1 : 0].join('_');

(async () => {
    const [sponsorships, users, challenges, ledger, playerArchive] = await Promise.all(
        ['challenge/sponsorships', 'users', 'challenge/challenges', 'challenge/ledger', 'challenge/archive/player_sponsorships'].map(p => database.ref(p).once('value').then(s => s.val() ?? {}))
    );
    // Some Discord ids have several user records. The bot always uses the first (see
    // get_user_key_by_discord_id), so the syndicate has to go on that one too.
    const accountByMember = {};
    Object.entries(users).forEach(([key, u]) => { if (u?.discordID && !accountByMember[u.discordID]) accountByMember[u.discordID] = { key, name: u.name } });

    // ---- stakes
    const deeds = {};
    const members = new Set();
    const unplaced = [];
    Object.entries(sponsorships).forEach(([record, s]) => {
        const id = deedId(s);
        if (!id) { unplaced.push({ record, reason: 'multi-track: keeps its title, pays nothing' }); return; }
        // a member id stored as a number loses precision; the record's account key is the fallback
        let member = String(s.sponsor?.member ?? s.sponsor?.member_id ?? '');
        if (!accountByMember[member] && users[s.sponsor?.user]?.discordID) member = users[s.sponsor.user].discordID;
        if (!accountByMember[member]) { unplaced.push({ record, reason: `no account for member ${member}` }); return; }
        const d = deeds[id] = deeds[id] ?? { track: s.track, racer: s.racer, conditions: { ...s.conditions }, created: s.created ?? Date.now(), stakes: {} };
        d.stakes[member] = (d.stakes[member] ?? 0) + (circuits[tracks[s.track]?.circuit]?.sponsor ?? 0);
        d.created = Math.min(d.created, s.created ?? Infinity);
        members.add(member);
    });

    // ---- syndicates for sponsors who don't have one
    const taken = new Set(Object.values(users).map(u => u?.random?.syndicate?.name?.trim().toLowerCase()).filter(Boolean));
    const founding = [];
    members.forEach(member => {
        const { key, name } = accountByMember[member];
        if (users[key]?.random?.syndicate?.name) return;
        const player = name ?? 'Someone';
        const base = `${player}'s Syndicate`.length <= 32 ? `${player}'s Syndicate` : player.slice(0, 32);
        let candidate = base, n = 2;
        while (taken.has(candidate.toLowerCase())) candidate = `${base.slice(0, 29)} ${n++}`;
        taken.add(candidate.toLowerCase());
        founding.push({ member, key, syndicate: { name: candidate, emoji: '📢', motto: '', founded: Date.now() } });
    });

    // ---- ledger backfill: stage 0 payouts the bot paid but never put on the ledger
    // A challenge records what it paid each sponsor -- rent in sponsor_earnings, reroll costs in
    // sponsors[member].earnings. Whatever of that the live ledger doesn't already account for is
    // backfilled, per challenge, per kind, per member. That covers payouts from before the ledger
    // existed and any made between this script running and the deploy, so running it again after
    // the deploy closes the gap. Backfill entries are recomputed (and overwritten) every run.
    // Each entry names the racer who paid it, as the bot's own entries do: rent is split between the
    // challenge's racers by the rent each was charged (saved on their earnings), a reroll is the
    // challenge's player's.
    const liveShares = {}; // `${challenge}|${kind}` -> member -> amount, from entries the bot wrote
    const liveRent = {};   // challenge -> racer -> rent the bot's entries already hold
    let liveEntries = 0;
    Object.entries(ledger).forEach(([key, e]) => {
        if (!e?.challenge || e.backfilled || key.startsWith('backfill_')) return;
        liveEntries++;
        const k = `${e.challenge}|${e.kind}`;
        liveShares[k] = liveShares[k] ?? {};
        Object.entries(e.shares ?? {}).forEach(([m, v]) => { liveShares[k][m] = (liveShares[k][m] ?? 0) + (Number(v) || 0) });
        if (e.kind == 'rent' && e.racer) {
            liveRent[e.challenge] = liveRent[e.challenge] ?? {};
            liveRent[e.challenge][e.racer] = (liveRent[e.challenge][e.racer] ?? 0) + (Number(e.amount) || 0);
        }
    });
    const unaccounted = (paid, k) => Object.fromEntries(Object.entries(paid)
        .map(([m, v]) => [m, Math.round((Number(v) || 0) - (liveShares[k]?.[m] ?? 0))])
        .filter(([, v]) => v > 0));
    const backfill = [];
    const staleBackfill = new Set(Object.keys(ledger).filter(k => k.startsWith('backfill_')));
    const addBackfill = (key, id, c, kind, racer, shares) => {
        if (!Object.keys(shares).length) return;
        staleBackfill.delete(key);
        backfill.push({ key, entry: { deed: deedId(c), challenge: id, date: c.created, kind, racer: racer ?? null, amount: Object.values(shares).reduce((a, b) => a + b, 0), shares, backfilled: true } });
    };
    // split each member's amount between racers by weight, rounding so the parts add up exactly
    const splitShares = (shares, weights) => {
        const racers = Object.keys(weights);
        const total = racers.reduce((a, r) => a + weights[r], 0);
        const out = Object.fromEntries(racers.map(r => [r, {}]));
        Object.entries(shares).forEach(([m, amount]) => {
            let left = amount;
            racers.forEach((r, i) => {
                const part = i == racers.length - 1 ? left : Math.round(amount * weights[r] / total);
                left -= part;
                if (part > 0) out[r][m] = part;
            });
        });
        return out;
    };
    Object.entries(challenges).forEach(([id, c]) => {
        if (!c) return;
        // stage 0 saves the rent on each submission; minted payouts before it never did. That also
        // catches a challenge rolled just before the deploy and raced just after.
        const rentEra = c.created >= STAGE0 || Object.values(c.earnings ?? {}).some(e => Number(e?.rent) > 0);
        if (rentEra) {
            const shares = unaccounted(c.sponsor_earnings ?? {}, `${id}|rent`);
            const weights = Object.fromEntries(Object.entries(c.earnings ?? {})
                .map(([r, e]) => [r, (Number(e?.rent) || 0) - (liveRent[id]?.[r] ?? 0)])
                .filter(([, v]) => v > 0));
            if (Object.keys(weights).length) {
                Object.entries(splitShares(shares, weights)).forEach(([r, part]) => addBackfill(`backfill_${id}_${r}`, id, c, 'rent', r, part));
            } else {
                addBackfill(`backfill_${id}`, id, c, 'rent', null, shares);
            }
        }
        // a reroll before stage 0 paid every sponsor the full cost, minted; only split ones count
        if (c.created >= STAGE0) {
            const paid = Object.fromEntries(Object.entries(c.sponsors ?? {}).map(([m, s]) => [m, s?.earnings ?? 0]));
            addBackfill(`backfill_reroll_${id}`, id, c, 'reroll', c.player?.member, unaccounted(paid, `${id}|reroll`));
        }
    });

    // ---- legacy: what challenge sponsorships paid before stage 0
    // Those payouts were minted on top of the racer's winnings, not rent, so they go on the ledger
    // as kind 'legacy', which the bot keeps out of rent totals, rankings and the racers list.
    // A challenge's sponsor_earnings mixed two payouts: its setup's sponsors (revenue × take) and the
    // racers' player sponsors, retired and refunded in 2026. The challenge's own sponsors list, set
    // at the roll, says which members were setup sponsors; everyone else was a player sponsor and
    // is left out. Reroll costs paid to sponsors (sponsors[member].earnings) count too.
    const memberOfAccount = key => users[key]?.discordID ? String(users[key].discordID) : null;
    // a member id saved as a number lost its last digits; the sponsor's account key fixes it
    const realMember = (m, s) => accountByMember[m] ? m : (memberOfAccount(s?.user) ?? m);
    // player sponsorships, archived when they were refunded (and any still on a profile):
    // `${buyerAccount}|${sponsoredAccount}` -> [{ take (percent), date bought }]
    const playerTakes = {};
    const notePlayer = (sponsored, r) => { if (r?.player) (playerTakes[`${r.player}|${sponsored}`] = playerTakes[`${r.player}|${sponsored}`] ?? []).push({ take: Number(r.take) || 0, date: Number(r.date) || 0 }) };
    Object.entries(playerArchive).forEach(([sponsored, records]) => Object.values(records ?? {}).forEach(r => notePlayer(sponsored, r)));
    Object.entries(users).forEach(([sponsored, u]) => Object.values(u?.random?.sponsors ?? {}).forEach(r => notePlayer(sponsored, r)));

    // The setup sponsor's part of a payout that also held a player sponsorship. The old code paid a
    // setup sponsor revenue × take, and a player sponsor that racer's revenue × take%, both into one
    // sum, with the same doubling for Sorry About the Mess. So the setup's part is its weight's
    // share of the two. Revenue is each racer's last recorded winnings.
    const setupPart = (c, buyer, setupTake, paid) => {
        let setupWeight = 0, playerWeight = 0;
        Object.entries(c.earnings ?? {}).forEach(([r, e]) => {
            const revenue = Number(e?.truguts_earned) || 0;
            setupWeight += revenue * setupTake;
            const account = accountByMember[r]?.key;
            const pct = (playerTakes[`${buyer}|${account}`] ?? []).filter(p => !p.date || p.date <= c.created).reduce((a, p) => a + p.take, 0);
            playerWeight += revenue * pct / 100;
        });
        return playerWeight > 0 ? { amount: Math.round(paid * setupWeight / (setupWeight + playerWeight)), mixed: true } : { amount: paid, mixed: false };
    };

    // The setup a legacy payout belongs to. A challenge's sponsors were set at the roll, so on an
    // unbribed challenge they sponsored exactly the setup raced. A bribe left the rolled setup's
    // sponsors in place: theirs is the setup they hold that matches it on everything the bribe
    // didn't change, when there's exactly one.
    const legacyDeed = (c, holders) => {
        if (Array.isArray(c.track) || !c.conditions) return { deed: null, how: 'multi-track' };
        const keep = [!c.track_bribe && 'track', !c.racer_bribe && 'racer', !c.condition_bribe && 'conditions'].filter(Boolean);
        if (keep.length == 3) return { deed: deedId(c), how: 'raced' };
        const same = (d, k) => k == 'conditions'
            ? ['laps', 'nu', 'mirror', 'skips', 'backwards'].every(x => (k == 'laps' ? d.conditions?.[x] == c.conditions?.[x] : !!d.conditions?.[x] == !!c.conditions?.[x]))
            : d[k] == c[k];
        const candidates = Object.entries(deeds).filter(([, d]) => holders.some(m => Number(d?.stakes?.[m]) > 0) && keep.every(k => same(d, k)));
        if (candidates.length == 1) return { deed: candidates[0][0], how: 'bribed' };
        return { deed: null, how: 'unplaced' };
    };

    const legacy = [];
    const legacyReport = { challenges: 0, total: 0, player_sponsor_payouts_left_out: 0, player_sponsor_total_left_out: 0, raced: 0, bribed: 0, 'multi-track': 0, unplaced: 0, ids_repaired: 0, mixed_payouts_split: 0, player_part_split_off: 0, unknown_member_dropped: 0 };
    const staleLegacy = new Set(Object.keys(ledger).filter(k => k.startsWith('legacy_')));
    Object.entries(challenges).forEach(([id, c]) => {
        if (!c || !(c.created < STAGE0)) return;
        const shares = {};
        const add = (m, s, v) => {
            const member = realMember(m, s);
            if (member != m) legacyReport.ids_repaired++;
            if (!accountByMember[member]) { legacyReport.unknown_member_dropped++; return; }
            shares[member] = (shares[member] ?? 0) + v;
        };
        Object.entries(c.sponsor_earnings ?? {}).forEach(([m, v]) => {
            v = Math.round(Number(v) || 0);
            if (v <= 0) return;
            const s = c.sponsors?.[m];
            if (!s) { legacyReport.player_sponsor_payouts_left_out++; legacyReport.player_sponsor_total_left_out += v; return; }
            const buyer = accountByMember[realMember(m, s)]?.key;
            const part = setupPart(c, buyer, Number(s.take) || 0, v);
            if (part.mixed) { legacyReport.mixed_payouts_split++; legacyReport.player_part_split_off += v - part.amount; }
            if (part.amount > 0) add(m, s, part.amount);
        });
        Object.entries(c.sponsors ?? {}).forEach(([m, s]) => { const v = Math.round(Number(s?.earnings) || 0); if (v > 0) add(m, s, v) });
        if (!Object.keys(shares).length) return;
        const { deed, how } = legacyDeed(c, Object.keys(shares));
        legacyReport[how]++;
        legacyReport.challenges++;
        const amount = Object.values(shares).reduce((a, b) => a + b, 0);
        legacyReport.total += amount;
        staleLegacy.delete(`legacy_${id}`);
        legacy.push({ key: `legacy_${id}`, entry: { deed, challenge: id, date: c.created, kind: 'legacy', racer: null, amount, shares, backfilled: true } });
    });

    const shared = Object.entries(deeds).filter(([, d]) => Object.keys(d.stakes).length > 1);
    console.log(`${apply ? 'APPLYING' : 'DRY RUN'}:`);
    console.log(JSON.stringify({
        setups: Object.keys(deeds).length,
        shared_setups: shared.length,
        sponsors: members.size,
        syndicates_to_found: founding.map(f => `${f.syndicate.name} (${accountByMember[f.member].name})`),
        sponsors_who_already_have_one: members.size - founding.length,
        total_staked: Object.values(deeds).reduce((a, d) => a + Object.values(d.stakes).reduce((x, y) => x + y, 0), 0),
        ledger_backfill: backfill.map(b => `${b.entry.challenge} ${b.entry.kind}: 📀${b.entry.amount.toLocaleString()}`),
        ledger_backfill_total: backfill.reduce((a, b) => a + b.entry.amount, 0),
        stale_backfill_to_remove: [...staleBackfill],
        legacy: { ...legacyReport, stale_to_remove: staleLegacy.size },
        legacy_by_syndicate: Object.entries(legacy.reduce((a, l) => { Object.entries(l.entry.shares).forEach(([m, v]) => { a[m] = (a[m] ?? 0) + v }); return a; }, {}))
            .sort((a, b) => b[1] - a[1]).map(([m, v]) => `${accountByMember[m]?.name ?? m}: 📀${v.toLocaleString()}`),
        not_migrated: unplaced,
    }, null, 2));
    if (outArg) fs.writeFileSync(outArg, JSON.stringify({ deeds, founding, backfill, legacy, unplaced }, null, 2));
    if (!liveEntries) {
        console.log('\nThe ledger has no entries from the bot yet: the bot that writes it is not deployed, or nothing has paid since.' +
            '\nRun this again with --apply after the deploy, so payouts made in between are backfilled too.');
    }

    if (!apply) {
        console.log('\nNothing written. Run with --apply to write it.');
        process.exit(0);
    }

    await database.ref('challenge/deeds').set(deeds);
    for (const f of founding) await database.ref(`users/${f.key}/random/syndicate`).set(f.syndicate);
    for (const b of backfill) await database.ref(`challenge/ledger/${b.key}`).set(b.entry);
    for (const key of staleBackfill) await database.ref(`challenge/ledger/${key}`).remove();
    // legacy entries go in one multi-path update: there are hundreds
    const legacyUpdate = Object.fromEntries([...legacy.map(l => [l.key, l.entry]), ...[...staleLegacy].map(k => [k, null])]);
    if (Object.keys(legacyUpdate).length) await database.ref('challenge/ledger').update(legacyUpdate);
    console.log(`\nWrote ${Object.keys(deeds).length} setups, founded ${founding.length} syndicates, backfilled ${backfill.length} ledger entries` +
        (staleBackfill.size ? `, removed ${staleBackfill.size} stale backfill entries` : '') +
        `, wrote ${legacy.length} legacy entries` + (staleLegacy.size ? `, removed ${staleLegacy.size} stale legacy entries.` : '.'));

    if (notify) {
        if (!process.env.token) { console.log('--notify needs the bot token (token) in the environment; no DMs sent.'); process.exit(0); }
        const { REST, Routes } = require('discord.js');
        const rest = new REST({ version: '10' }).setToken(process.env.token);
        for (const f of founding) {
            try {
                const channel = await rest.post(Routes.userChannels(), { body: { recipient_id: f.member } });
                await rest.post(Routes.channelMessages(channel.id), { body: { content:
                    `📢 Your challenge sponsorships are now held by your syndicate, **${f.syndicate.name}**.\n` +
                    `See what your sponsorships earn with \`/syndicates\`, and rename it or give it an emoji and a motto with ⚙️ there.` } });
                console.log(`  DM sent to ${accountByMember[f.member].name}`);
            } catch (e) {
                console.log(`  couldn't DM ${accountByMember[f.member].name}: ${e.message}`);
            }
        }
    }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
