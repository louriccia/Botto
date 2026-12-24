// Copies each sponsored challenge's title from its sponsorship records onto its deed, where stage 3a
// reads it (docs/sponsorship.md). A setup with several titled records gets the newest title, which is
// the one its cards already show. A deed that already has a title is left alone, so it's safe to run
// again -- run it before the deploy, and once more after it for any title set in between.
//
// Usage:
//   node scripts/deedTitles.js          # dry run
//   node scripts/deedTitles.js --apply  # write it
//
// Requires the same Firebase env vars the bot uses, e.g. from a local .env file.

require('dotenv').config({ path: `${__dirname}/../.env` });
const admin = require('firebase-admin');

admin.initializeApp({
    credential: admin.credential.cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL
    }),
    databaseURL: 'https://botto-efbfd.firebaseio.com'
});
const database = admin.database();
const apply = process.argv.includes('--apply');

// the same key as deedId() in src/interactions/challenge/functions.js
const deedId = c => (Array.isArray(c?.track) || !c?.conditions) ? null
    : [c.track, c.racer, c.conditions.laps, c.conditions.nu ? 1 : 0, c.conditions.mirror ? 1 : 0, c.conditions.skips ? 1 : 0, c.conditions.backwards ? 1 : 0].join('_');

(async () => {
    const [records, deeds] = await Promise.all(['challenge/sponsorships', 'challenge/deeds'].map(p => database.ref(p).once('value').then(s => s.val() ?? {})));
    const newest = {};
    Object.values(records).filter(r => r?.title?.trim()).forEach(r => {
        const id = deedId(r);
        if (id && !(newest[id]?.created > (Number(r.created) || 0))) newest[id] = { title: r.title.trim(), created: Number(r.created) || 0 };
    });
    const update = {};
    let kept = 0;
    const missing = [];
    Object.entries(newest).forEach(([id, { title }]) => {
        if (!deeds[id]) return missing.push(id);
        if (deeds[id].title) return kept++;
        update[`${id}/title`] = title;
    });
    console.log(`${apply ? 'APPLYING' : 'DRY RUN'}: ${Object.keys(update).length} titles to write, ${kept} deeds already titled, ${missing.length} titled setups with no deed`);
    if (apply && Object.keys(update).length) {
        await database.ref('challenge/deeds').update(update);
        const after = (await database.ref('challenge/deeds').once('value')).val();
        const bad = Object.entries(update).filter(([path, title]) => after[path.split('/')[0]]?.title !== title);
        console.log(bad.length ? `${bad.length} did not save` : 'all saved');
    }
    process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
