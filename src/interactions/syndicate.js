// Syndicates: a player's sponsoring body (docs/sponsorship.md §7). This is stage 2 -- the name,
// the ledger and the views. Rent still works as stage 0 set it up; nothing here moves truguts.
//
// One view, reached from /syndicates [name]. Under the syndicate's card:
//   1. every syndicate, by rent earned, paginated     syndicate_nav_<memberId>      (select)
//   2. its top 25 sponsored challenges, by rent       syndicate_setup               (select, value = deed id)
//   3. its top 25 racers, by the rent their runs paid  syndicate_racer_<memberId>    (select, value = racer id)
//   4. ⚙️ manage and ❔ help                          syndicate_manage_<memberId> / syndicate_help (buttons)
// Behind them:
//   syndicate_save               (modal submit) -> validate and save the name, emoji and motto
//   syndicate_reset_<memberId>   (button)       -> moderators: back to the default name
// Routing (see bot.js): a custom_id is split on "_"; "syndicate" selects this handler.
//
// Whoever ran the command moves through syndicates in place; anyone else clicking a public view
// gets their own ephemeral copy, so one player browsing doesn't change the message under another.

const {
    EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
    ModalBuilder, TextInputBuilder, TextInputStyle, PermissionFlagsBits, escapeMarkdown,
} = require('discord.js');
const { WhyNobodyBuy } = require('../data/discord/emoji.js');
const { truguts } = require('../data/challenge/trugut.js');
const { number_with_commas, time_fix } = require('../generic.js');
const { get_user_key_by_discord_id } = require('../user.js');
const {
    setupName, syndicateOf, syndicateNameTaken, defaultSyndicateName, leadSponsor, getSponsors,
    generateChallengeTitle, deedId,
} = require('./challenge/functions.js');

const COLOR = '#FAA61A';
const RENAME_COOLDOWN = 7 * 864e5;
const DAY30 = 30 * 864e5;
const PAGE = 23; // a select holds 25 options; two go to "previous" and "next" when there's more than one page
const tg = v => `📀${number_with_commas(Math.round(Number(v) || 0))}`;
const plural = (n, word) => `${n} ${word}${n == 1 ? '' : 's'}`;

// custom emoji markup, a flag (two regional indicators), a keycap (1️⃣ #️⃣ *️⃣), or one unicode
// emoji with any modifiers and joiners
const EMOJI = /^(<a?:\w{2,32}:\d{17,20}>|\p{Regional_Indicator}{2}|[0-9#*]️?⃣|\p{Extended_Pictographic}(️|⃣|[\u{1F3FB}-\u{1F3FF}]|‍\p{Extended_Pictographic}️?)*)$/u;

const errorEmbed = (title, desc) => new EmbedBuilder().setTitle(`${WhyNobodyBuy} ${title}`).setDescription(desc).setColor('#ED4245');

const HELP = [
    '**1.** Sponsor a challenge from the 🛒 shop: pick a circuit, and you get a random setup to sponsor.',
    `**2.** Whenever someone else races that exact setup, its sponsors split **${Math.round(truguts.sponsor_rent * 100)}% of what they win** — taken from their winnings, never added on top.`,
    '**3.** Your fastest time on it is the **sponsor time**. Racers who beat it get a bonus, once each.',
    '**4.** No rent is charged on the Challenge of the Day, from players below level 5, or on your own runs.',
    '**5.** Your sponsorships are held through your **syndicate**. Name it, and give it an emoji and a motto, with ⚙️ in `/syndicates`.',
].join('\n');

function helpEmbed() {
    return new EmbedBuilder()
        .setTitle('📢 How sponsoring works')
        .setDescription(HELP + '\n\n-# Coming next: investing any amount, the Ace for the fastest sponsor, Garages, and signing racers to contracts.')
        .setColor(COLOR);
}

// ---- data

// Every ledger payout, grouped by the member it paid. Built once per version of the ledger: the
// listener swaps in a new object on every change, so the cache follows it.
// Rent and reroll payouts are the entries; 'legacy' payouts -- what challenge sponsorships paid
// before rent, minted on top of winnings -- are only totalled, by member and by setup, so they
// never count as rent, in rankings or in the racers list.
const ledgerCache = new WeakMap();
function ledgerIndex(db) {
    const ledger = db.ch.ledger ?? {};
    let index = ledgerCache.get(ledger);
    if (!index) {
        index = { byMember: {}, legacyByMember: {}, legacyByDeed: {} };
        Object.values(ledger).forEach(e => Object.entries(e?.shares ?? {}).forEach(([m, v]) => {
            const amount = Number(v) || 0;
            if (amount <= 0) return;
            if (e.kind == 'legacy') {
                index.legacyByMember[m] = (index.legacyByMember[m] ?? 0) + amount;
                if (e.deed) index.legacyByDeed[e.deed] = (index.legacyByDeed[e.deed] ?? 0) + amount;
                return;
            }
            const mine = index.byMember[m] = index.byMember[m] ?? { total: 0, entries: [] };
            mine.total += amount;
            mine.entries.push({ deed: e.deed, racer: e.racer ?? null, kind: e.kind, date: Number(e.date) || 0, amount });
        }));
        ledgerCache.set(ledger, index);
    }
    return index;
}
const ledgerByMember = db => ledgerIndex(db).byMember;

const ownerOf = (db, member_id) => Object.values(db.user ?? {}).find(u => u?.discordID == member_id);

// Every founded syndicate, ranked by rent earned (then by what's been put in, then by name)
function rankedSyndicates(db) {
    const ledger = ledgerByMember(db);
    const staked = {};
    Object.values(db.ch.deeds ?? {}).forEach(d => Object.entries(d?.stakes ?? {}).forEach(([m, v]) => { staked[m] = (staked[m] ?? 0) + (Number(v) || 0) }));
    const seen = new Set();
    return Object.values(db.user ?? {})
        .filter(u => u?.discordID && u?.random?.syndicate?.name && !seen.has(String(u.discordID)) && seen.add(String(u.discordID)))
        .map(u => ({ member: String(u.discordID), syndicate: u.random.syndicate, earned: ledger[u.discordID]?.total ?? 0, staked: staked[u.discordID] ?? 0 }))
        .sort((a, b) => b.earned - a.earned || b.staked - a.staked || a.syndicate.name.localeCompare(b.syndicate.name));
}

// every sponsored setup a member holds, with their share, whether they lead it, and what it's paid them
function holdingsOf(db, member_id) {
    const now = Date.now();
    const byDeed = {};
    (ledgerByMember(db)[member_id]?.entries ?? []).forEach(e => { if (e.deed) (byDeed[e.deed] = byDeed[e.deed] ?? []).push(e) });
    return Object.entries(db.ch.deeds ?? {})
        .filter(([, d]) => Number(d?.stakes?.[member_id]) > 0)
        .map(([id, d]) => {
            const total = Object.values(d.stakes).reduce((a, v) => a + (Number(v) || 0), 0);
            const entries = byDeed[id] ?? [];
            return {
                id, deed: d,
                stake: Number(d.stakes[member_id]),
                share: Number(d.stakes[member_id]) / total,
                lead: leadSponsor(db, d) == String(member_id),
                earned: entries.reduce((a, e) => a + e.amount, 0),
                earned30: entries.filter(e => e.date > now - DAY30).reduce((a, e) => a + e.amount, 0),
            };
        })
        .sort((a, b) => b.earned - a.earned || b.stake - a.stake);
}

// the racers whose runs have paid a member rent (and reroll costs), most first
function racersOf(db, member_id) {
    const byRacer = {};
    (ledgerByMember(db)[member_id]?.entries ?? []).forEach(e => {
        if (!e.racer) return;
        const r = byRacer[e.racer] = byRacer[e.racer] ?? { racer: String(e.racer), paid: 0, runs: 0, deeds: {} };
        r.paid += e.amount;
        r.runs += 1;
        if (e.deed) r.deeds[e.deed] = (r.deeds[e.deed] ?? 0) + e.amount;
    });
    return Object.values(byRacer).sort((a, b) => b.paid - a.paid || b.runs - a.runs);
}

// ---- views

// a select option's emoji: unicode only, since a custom emoji from another server can't be shown
const optionEmoji = e => (e && !e.startsWith('<')) ? e : '📢';

function navSelect(db, member_id, page) {
    const ranked = rankedSyndicates(db);
    const pages = ranked.length > 25 ? Math.ceil(ranked.length / PAGE) : 1;
    const here = ranked.findIndex(s => s.member == String(member_id));
    page = Number.isInteger(page) ? Math.min(Math.max(page, 0), pages - 1) : Math.max(0, pages > 1 ? Math.floor(Math.max(here, 0) / PAGE) : 0);
    const size = pages > 1 ? PAGE : 25;
    const start = page * size;
    const options = ranked.slice(start, start + size).map((s, i) => ({
        label: `${start + i + 1}. ${s.syndicate.name}`.slice(0, 100),
        description: `${tg(s.earned)} earned · ${tg(s.staked)} put in`.slice(0, 100),
        value: `m:${s.member}`,
        emoji: optionEmoji(s.syndicate.emoji),
        default: s.member == String(member_id),
    }));
    if (page > 0) options.unshift({ label: `Previous page (${page} of ${pages})`, value: `page:${page - 1}`, emoji: '⬅️' });
    if (page < pages - 1) options.push({ label: `Next page (${page + 2} of ${pages})`, value: `page:${page + 1}`, emoji: '➡️' });
    const select = new StringSelectMenuBuilder()
        .setCustomId(`syndicate_nav_${member_id}`)
        .setPlaceholder(pages > 1 ? `Syndicates by rent earned · page ${page + 1} of ${pages}` : 'Syndicates by rent earned');
    if (!options.length) {
        select.addOptions({ label: 'No syndicates yet', value: 'none' }).setDisabled(true);
    } else {
        select.addOptions(options);
    }
    return new ActionRowBuilder().addComponents(select);
}

// What a sponsored challenge is called in a list: the title the sponsor gave it, or else the
// challenge's own title as generateChallengeTitle writes it, made plain -- a select option can't
// render its bold, its custom emoji or its emoji shortcodes.
function sponsorTitle(db, id, member_id) {
    const mine = Object.values(db.ch.sponsors ?? {})
        .filter(s => s?.title && deedId(s) == id && (String(s.sponsor?.member ?? s.sponsor?.member_id ?? '') == String(member_id) || db.user?.[s.sponsor?.user]?.discordID == member_id))
        .sort((a, b) => (Number(b.created) || 0) - (Number(a.created) || 0))[0];
    return mine?.title?.trim() || null;
}
function challengeName(deed) {
    return generateChallengeTitle({ track: deed.track, racer: deed.racer, conditions: { laps: 3, ...deed.conditions } })
        .replace(/<a?:\w+:\d+>/g, '')
        .replace(/:[a-z0-9_+-]+:/gi, '')
        .replace(/[*_~]/g, '')
        .replace(/\s+,/g, ',')
        .replace(/\s+/g, ' ')
        .trim();
}

function setupSelect(db, member_id, holdings) {
    const select = new StringSelectMenuBuilder().setCustomId('syndicate_setup');
    if (!holdings.length) {
        return new ActionRowBuilder().addComponents(select.setPlaceholder('No sponsored challenges yet').addOptions({ label: 'None', value: 'none' }).setDisabled(true));
    }
    return new ActionRowBuilder().addComponents(select
        .setPlaceholder(holdings.length > 25 ? `Top 25 of ${holdings.length} sponsored challenges, by rent` : `${plural(holdings.length, 'sponsored challenge')}, by rent`)
        .addOptions(holdings.slice(0, 25).map(h => ({
            label: (sponsorTitle(db, h.id, member_id) ?? challengeName(h.deed)).slice(0, 100),
            description: `${tg(h.earned)} earned · ${Math.round(h.share * 100)}% share${h.lead ? ' · lead sponsor' : ''}`.slice(0, 100),
            value: h.id,
        }))));
}

function racerSelect(db, member_id, racers) {
    const select = new StringSelectMenuBuilder().setCustomId(`syndicate_racer_${member_id}`);
    if (!racers.length) {
        return new ActionRowBuilder().addComponents(select.setPlaceholder('No racers have paid it rent yet').addOptions({ label: 'None', value: 'none' }).setDisabled(true));
    }
    return new ActionRowBuilder().addComponents(select
        .setPlaceholder(racers.length > 25 ? `Top 25 of ${racers.length} racers who've paid it rent` : `${plural(racers.length, 'racer')} who've paid it rent`)
        .addOptions(racers.slice(0, 25).map(r => ({
            label: (ownerOf(db, r.racer)?.name ?? 'Unknown racer').slice(0, 100),
            description: `${tg(r.paid)} paid · ${plural(r.runs, 'run')} · ${plural(Object.keys(r.deeds).length, 'setup')}`.slice(0, 100),
            value: r.racer,
        }))));
}

function buttonRow(member_id) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`syndicate_manage_${member_id}`).setEmoji('⚙️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId('syndicate_help').setEmoji('❔').setStyle(ButtonStyle.Secondary),
    );
}

function syndicateView(db, member_id, { viewer_id = null, page } = {}) {
    member_id = String(member_id);
    const user = ownerOf(db, member_id);
    const syndicate = user?.random?.syndicate;

    if (!syndicate?.name) {
        const own = member_id == String(viewer_id);
        const embed = new EmbedBuilder()
            .setTitle(own ? "📢 You haven't founded a syndicate yet" : `📢 ${user?.name ?? 'That player'} hasn't founded a syndicate`)
            .setDescription((own ? 'Found one with ⚙️ below — it\'s free. ' : '') + 'Sponsoring a challenge from the 🛒 shop founds one too.\n\n' + HELP)
            .setColor(COLOR);
        return { embeds: [embed], components: [navSelect(db, member_id, page), buttonRow(member_id)] };
    }

    const ranked = rankedSyndicates(db);
    const rank = ranked.findIndex(s => s.member == member_id) + 1;
    const holdings = holdingsOf(db, member_id);
    const racers = racersOf(db, member_id);
    const now = Date.now();
    const earned = holdings.reduce((a, h) => a + h.earned, 0);
    const earned30 = (ledgerByMember(db)[member_id]?.entries ?? []).filter(e => e.date > now - DAY30).reduce((a, e) => a + e.amount, 0);

    const embed = new EmbedBuilder()
        .setTitle(`${syndicate.emoji || '📢'} ${syndicate.name}`)
        .setDescription([
            syndicate.motto ? `*${escapeMarkdown(syndicate.motto)}*` : null,
            `-# Run by <@${member_id}>${syndicate.founded ? ` · founded <t:${Math.round(syndicate.founded / 1000)}:D>` : ''}${rank ? ` · #${rank} of ${ranked.length} by rent` : ''}`,
        ].filter(Boolean).join('\n'))
        .setColor(COLOR)
        .addFields(
            {
                name: 'Rent earned',
                value: `**${tg(ledgerByMember(db)[member_id]?.total ?? earned)}** in all · ${tg(earned30)} in the last 30 days` +
                    (ledgerIndex(db).legacyByMember[member_id] ? `\n-# Before rent: ${tg(ledgerIndex(db).legacyByMember[member_id])} minted by the old payouts, Feb 2023 – Sep 2026` : ''),
                inline: false,
            },
            { name: 'Sponsorships', value: holdings.length ? `**${holdings.length}** setups · lead sponsor on **${holdings.filter(h => h.lead).length}** · ${tg(holdings.reduce((a, h) => a + h.stake, 0))} put in` : 'None yet. Sponsor a challenge from the 🛒 shop.', inline: false },
        )
        .setFooter({ text: 'Rent is counted from 27 Sep 2026, when sponsors started being paid in rent. Before that, sponsors were paid in new truguts.' });

    return { embeds: [embed], components: [navSelect(db, member_id, page), setupSelect(db, member_id, holdings), racerSelect(db, member_id, racers), buttonRow(member_id)] };
}

function setupView(db, id) {
    const deed = db.ch.deeds?.[id];
    if (!deed) {
        return { embeds: [errorEmbed('Not found', "That sponsorship doesn't exist any more.")] };
    }
    const stakes = Object.entries(deed.stakes ?? {}).filter(([, v]) => Number(v) > 0);
    const total = stakes.reduce((a, [, v]) => a + Number(v), 0);
    const lead = leadSponsor(db, deed);
    const setup = getSponsors({ track: deed.track, racer: deed.racer, conditions: deed.conditions }, db);
    const now = Date.now();
    const entries = Object.values(db.ch.ledger ?? {}).filter(e => e?.deed == id && e.kind != 'legacy');
    const legacy = ledgerIndex(db).legacyByDeed[id] ?? 0;
    const runs30 = Object.values(db.ch.times ?? {}).filter(t => t.date > now - DAY30 && t.track == deed.track && t.racer == deed.racer && t.conditions && ['laps', 'nu', 'mirror', 'skips', 'backwards'].every(k => (t.conditions[k] ?? false) == (deed.conditions?.[k] ?? false)));

    const sponsorLines = stakes
        .sort((a, b) => Number(b[1]) - Number(a[1]))
        .map(([m, v]) => { const s = syndicateOf(db, m); return `${s.emoji} **${s.name}** — ${Math.round(Number(v) / total * 100)}% (${tg(v)})${m == lead ? ' · lead' : ''}`; });

    const embed = new EmbedBuilder()
        .setTitle(setupName(deed))
        .setColor(COLOR)
        .addFields(
            { name: 'Sponsors', value: sponsorLines.join('\n').slice(0, 1024) || 'None', inline: false },
            { name: 'Rent', value: `${Math.round(truguts.sponsor_rent * 100)}% of what other racers win here · none on the daily or below level 5 · ${tg(entries.reduce((a, e) => a + Number(e.amount), 0))} paid in all` +
                (legacy ? `
-# Before rent: ${tg(legacy)} minted by the old payouts` : ''), inline: false },
            { name: 'Sponsor time', value: setup.sponsor?.time ? `\`${time_fix(setup.sponsor.time)}\` by ${escapeMarkdown(setup.sponsor.name ?? '')}` : 'None yet: a sponsor has to race it', inline: true },
            { name: 'Last 30 days', value: `${plural(runs30.length, 'run')} · ${tg(entries.filter(e => e.date > now - DAY30).reduce((a, e) => a + Number(e.amount), 0))} rent`, inline: true },
        );
    return { embeds: [embed] };
}

// what one racer's runs have paid one syndicate, and where
function racerView(db, member_id, racer_id) {
    const r = racersOf(db, member_id).find(x => x.racer == String(racer_id));
    const syndicate = syndicateOf(db, member_id);
    const name = escapeMarkdown(ownerOf(db, racer_id)?.name ?? 'Unknown racer');
    if (!r) {
        return { embeds: [errorEmbed('Nothing yet', `${name} hasn't paid ${syndicate.name} any rent.`)] };
    }
    const now = Date.now();
    const paid30 = (ledgerByMember(db)[member_id]?.entries ?? []).filter(e => e.racer == r.racer && e.date > now - DAY30).reduce((a, e) => a + e.amount, 0);
    const lines = Object.entries(r.deeds).sort((a, b) => b[1] - a[1]).slice(0, 10)
        .map(([id, v]) => `• ${db.ch.deeds?.[id] ? setupName(db.ch.deeds[id]) : 'A setup no longer sponsored'} — ${tg(v)}`);
    const embed = new EmbedBuilder()
        .setTitle(`${name} → ${syndicate.emoji} ${syndicate.name}`.slice(0, 256))
        .setDescription(`<@${r.racer}>'s runs have paid **${tg(r.paid)}** to this syndicate over ${plural(r.runs, 'payout')} · ${tg(paid30)} in the last 30 days`)
        .setColor(COLOR)
        .addFields({ name: Object.keys(r.deeds).length > 10 ? 'Top 10 setups' : 'Setups', value: lines.join('\n').slice(0, 1024) || 'None', inline: false });
    return { embeds: [embed] };
}

function foundModal(syndicate) {
    return new ModalBuilder()
        .setCustomId('syndicate_save')
        .setTitle(syndicate?.name ? 'Your syndicate' : 'Found a syndicate')
        .addComponents(
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('name').setLabel('Name').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(32).setRequired(true), syndicate?.name)),
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('emoji').setLabel('Emoji').setStyle(TextInputStyle.Short).setMaxLength(64).setRequired(false).setPlaceholder('📢'), syndicate?.emoji)),
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('motto').setLabel('Motto').setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(false), syndicate?.motto)),
        );
}

// Prefill only what's there: a prefilled value is checked against the field's min length, so an
// empty name (min 2) would fail the whole modal for a player founding their first syndicate.
function prefill(input, value) {
    return value ? input.setValue(String(value)) : input;
}

// ---- lookup, for the command

// a syndicate from what was typed or picked: autocomplete sends the member id, free text a name
function findSyndicate(db, query) {
    const q = String(query ?? '').trim();
    if (!q) return null;
    const ranked = rankedSyndicates(db);
    const lower = q.toLowerCase();
    return ranked.find(s => s.member == q)
        ?? ranked.find(s => s.syndicate.name.toLowerCase() == lower)
        ?? ranked.find(s => s.syndicate.name.toLowerCase().includes(lower))
        ?? null;
}

function autocompleteChoices(db, query) {
    const lower = String(query ?? '').trim().toLowerCase();
    return rankedSyndicates(db)
        .filter(s => !lower || s.syndicate.name.toLowerCase().includes(lower) || (ownerOf(db, s.member)?.name ?? '').toLowerCase().includes(lower))
        .slice(0, 25)
        .map(s => ({ name: `${s.syndicate.name} · ${tg(s.earned)} earned`.slice(0, 100), value: s.member }));
}

// ---- handler

// Navigation from the player who ran the command (or on an ephemeral copy) updates the view in
// place; anyone else clicking a public view gets their own copy.
function ownsMessage(interaction, member_id) {
    const m = interaction.message;
    if (!m) return false;
    if (m.flags?.has?.(64)) return true; // ephemeral: only its viewer can click it
    const invoker = m.interactionMetadata?.user?.id ?? m.interaction?.user?.id;
    return invoker == member_id;
}
const show = (interaction, member_id, payload) => ownsMessage(interaction, member_id)
    ? interaction.update(payload)
    : interaction.reply({ ...payload, ephemeral: true });

module.exports = {
    name: 'syndicate',
    syndicateView, findSyndicate, autocompleteChoices,
    async execute({ interaction, args, database, db, member_id, user_key, user_profile } = {}) {
        const action = args[0];

        if (action == 'help') {
            return interaction.reply({ embeds: [helpEmbed()], ephemeral: true });
        }

        // from /syndicates: args[1] is the syndicate's member id, already looked up
        if (action == 'view') {
            return interaction.reply(syndicateView(db, args[1] || member_id, { viewer_id: member_id }));
        }

        if (action == 'nav' && interaction.isStringSelectMenu()) {
            const [kind, value] = interaction.values[0].split(':');
            const target = kind == 'page' ? args[1] : value;
            return show(interaction, member_id, syndicateView(db, target, { viewer_id: member_id, page: kind == 'page' ? Number(value) : undefined }));
        }

        if (action == 'setup' && interaction.isStringSelectMenu()) {
            return interaction.reply({ ...setupView(db, interaction.values[0]), ephemeral: true });
        }

        if (action == 'racer' && interaction.isStringSelectMenu()) {
            return interaction.reply({ ...racerView(db, args[1], interaction.values[0]), ephemeral: true });
        }

        if (action == 'manage') {
            const owner = args[1] || member_id;
            if (owner == member_id) {
                return interaction.showModal(foundModal(user_profile?.syndicate));
            }
            const syndicate = syndicateOf(db, owner);
            const isMod = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`syndicate_manage_${member_id}`).setLabel(user_profile?.syndicate?.name ? 'Manage mine' : 'Found mine').setEmoji('⚙️').setStyle(ButtonStyle.Primary),
                ...(isMod && syndicate.founded ? [new ButtonBuilder().setCustomId(`syndicate_reset_${owner}`).setLabel('Reset name and motto').setStyle(ButtonStyle.Danger)] : []),
            );
            return interaction.reply({
                content: `Only <@${owner}> can manage **${syndicate.name}**.` + (isMod && syndicate.founded ? ' As a moderator you can reset its name and motto.' : ''),
                components: [row], ephemeral: true, allowedMentions: { parse: [] },
            });
        }

        if (action == 'save' && interaction.isModalSubmit()) {
            const current = user_profile?.syndicate ?? null;
            const name = interaction.fields.getTextInputValue('name').replace(/\s+/g, ' ').trim();
            const emoji = interaction.fields.getTextInputValue('emoji').trim() || '📢';
            const motto = interaction.fields.getTextInputValue('motto').replace(/\s+/g, ' ').trim();
            const renaming = !current?.name || current.name != name;

            if (name.length < 2 || /[@<>]|https?:\/\//i.test(name) || /[<>]|https?:\/\//i.test(motto)) {
                return interaction.reply({ embeds: [errorEmbed("That won't do", 'Names and mottos can’t contain links, mentions or `@ < >`.')], ephemeral: true });
            }
            if (!EMOJI.test(emoji)) {
                return interaction.reply({ embeds: [errorEmbed("That's not an emoji", 'Use a single emoji, or a custom one from this server.')], ephemeral: true });
            }
            if (renaming && syndicateNameTaken(db, name, user_key)) {
                return interaction.reply({ embeds: [errorEmbed('Name taken', `There's already a syndicate called **${escapeMarkdown(name)}**.`)], ephemeral: true });
            }
            if (renaming && current?.renamed && Date.now() - current.renamed < RENAME_COOLDOWN) {
                return interaction.reply({ embeds: [errorEmbed('Not yet', `A syndicate can be renamed once a week. You can rename yours <t:${Math.round((current.renamed + RENAME_COOLDOWN) / 1000)}:R>. Its emoji and motto can change any time.`)], ephemeral: true });
            }

            const saved = {
                ...(current ?? {}),
                name, emoji, motto,
                founded: current?.founded ?? Date.now(),
                ...(renaming && current?.name ? { renamed: Date.now() } : {}),
            };
            await database.ref(`users/${user_key}/random/syndicate`).set(saved);
            if (db.user?.[user_key]?.random) db.user[user_key].random.syndicate = saved; // the listener catches up; the reply shouldn't wait for it
            const view = syndicateView(db, member_id, { viewer_id: member_id });
            // opened from the player's own view: refresh it in place
            if (interaction.isFromMessage() && ownsMessage(interaction, member_id)) {
                return interaction.update(view);
            }
            return interaction.reply({ content: current?.name ? 'Saved.' : `**${saved.emoji} ${escapeMarkdown(saved.name)}** is open for business.`, ...view, ephemeral: true });
        }

        if (action == 'reset') {
            if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
                return interaction.reply({ embeds: [errorEmbed('Moderators only', 'Resetting a syndicate is for moderators.')], ephemeral: true });
            }
            const key = get_user_key_by_discord_id(db, args[1]);
            const syndicate = db.user?.[key]?.random?.syndicate;
            if (!syndicate?.name) {
                return interaction.reply({ embeds: [errorEmbed('Nothing to reset', "That player hasn't founded a syndicate.")], ephemeral: true });
            }
            const name = defaultSyndicateName(db.user[key].name, db, key);
            await database.ref(`users/${key}/random/syndicate`).update({ name, motto: '', renamed: null, reset_by: member_id, reset_at: Date.now() });
            return interaction.update({ content: `Reset <@${args[1]}>'s syndicate to **${escapeMarkdown(name)}** and cleared its motto.`, components: [], allowedMentions: { parse: [] } });
        }
    },
};
