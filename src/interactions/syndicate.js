// Syndicates: a player's sponsoring body (docs/sponsorship.md §7): the name, the ledger and the
// views. What investing does is in syndicate/investing.js.
//
// One view, reached from /syndicates [name]. Under the syndicate's card:
//   1. every syndicate, by earnings, paginated        syndicate_nav_<memberId>      (select)
//   2. its top 25 sponsored challenges, by earnings   syndicate_setup               (select, value = deed id)
//   3. ⚙️ manage and ❔ help                          syndicate_manage_<memberId> / syndicate_help (buttons)
// Behind them:
//   syndicate_save               (modal submit) -> validate and save the name, emoji and motto
//   syndicate_reset_<memberId>   (button)       -> moderators: back to the default name
//   syndicate_invest_<deedId>    (button)       -> a challenge's page: from its card, a DM, or /syndicates
//   syndicate_page_<deedId>      (button)       -> the same page, back in place of a preview
//   syndicate_amount_<deedId>    (button)       -> modal asking how much
//   syndicate_preview_<deedId>   (modal submit) -> what that amount would change, with a confirm button
//   syndicate_confirm_<amount>_<total>_<deedId> (button) -> invest it. <total> is what was invested when
//                                the preview was drawn: if it has moved, the preview is shown again instead,
//                                which also makes a double click harmless
//   syndicate_title_<deedId>     (button, then modal submit) -> the controller (or a moderator) names it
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
const { parseAmount, setupOf, nameOf, totalStaked, canInvest, previewInvestment, invest } = require('./syndicate/investing.js');
const {
    setupName, syndicateOf, syndicateNameTaken, defaultSyndicateName, leadSponsor, aceOf,
    sponsorHolders, cutText, generateChallengeTitle, bestTimesByDeed, awardBankroller,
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
    `**1.** Race a challenge, and you can invest in it with 📜 **Sponsor** on its card: any amount from ${tg(truguts.invest_min)}, spent for good. The 🛒 shop also sells sponsorships of random challenges.`,
    `**2.** Whenever someone else races that exact challenge, its investors split **${Math.round(truguts.sponsor_rent * 100)}% of what they win** by how much each invested. It comes out of their winnings, never on top.`,
    `**3.** The fastest investor is the **Ace** ⏱️. The Ace takes **${Math.round(truguts.sponsor_ace * 100)}%** of those earnings off the top, and sets the time to beat: racers who beat it get a bonus, once each.`,
    '**4.** Whoever invested the most **controls** the challenge and names it. Nobody earns on the Challenge of the Day, from players below level 5, or from their own runs.',
    '**5.** Your sponsorships are held through your **syndicate**. Name it, and give it an emoji and a motto, with ⚙️ in `/syndicates`.',
].join('\n');

function helpEmbed() {
    return new EmbedBuilder()
        .setTitle('📢 How sponsoring works')
        .setDescription(HELP + '\n\n-# Coming next: Grand Openings, Garages, and signing racers to contracts.')
        .setColor(COLOR);
}

// ---- data

// Every ledger payout, grouped by the member it paid. Built once per version of the ledger: the
// listener swaps in a new object on every change, so the cache follows it.
// Every kind counts as earnings: rent, reroll costs, and 'legacy' (what sponsorships paid before
// 27 Sep 2026, when sponsors were paid in new truguts).
const ledgerCache = new WeakMap();
function ledgerIndex(db) {
    const ledger = db.ch.ledger ?? {};
    let index = ledgerCache.get(ledger);
    if (!index) {
        index = { byMember: {} };
        Object.values(ledger).forEach(e => Object.entries(e?.shares ?? {}).forEach(([m, v]) => {
            const amount = Number(v) || 0;
            if (amount <= 0) return;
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

// Every started syndicate, ranked by earnings (then by what's been invested, then by name)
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

// every setup a member has invested in, with their share, whether they control it or are its Ace,
// and what it's paid them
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
                ace: aceOf(db, d)?.member == String(member_id),
                earned: entries.reduce((a, e) => a + e.amount, 0),
                earned30: entries.filter(e => e.date > now - DAY30).reduce((a, e) => a + e.amount, 0),
            };
        })
        .sort((a, b) => b.earned - a.earned || b.stake - a.stake);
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
        description: `${tg(s.earned)} earned · ${tg(s.staked)} invested`.slice(0, 100),
        value: `m:${s.member}`,
        emoji: optionEmoji(s.syndicate.emoji),
        default: s.member == String(member_id),
    }));
    if (page > 0) options.unshift({ label: `Previous page (${page} of ${pages})`, value: `page:${page - 1}`, emoji: '⬅️' });
    if (page < pages - 1) options.push({ label: `Next page (${page + 2} of ${pages})`, value: `page:${page + 1}`, emoji: '➡️' });
    const select = new StringSelectMenuBuilder()
        .setCustomId(`syndicate_nav_${member_id}`)
        .setPlaceholder(pages > 1 ? `Syndicates by earnings · page ${page + 1} of ${pages}` : 'Syndicates by earnings');
    if (!options.length) {
        select.addOptions({ label: 'No syndicates yet', value: 'none' }).setDisabled(true);
    } else {
        select.addOptions(options);
    }
    return new ActionRowBuilder().addComponents(select);
}

// What a sponsored challenge is called in a list: its title, or else the challenge's own as
// generateChallengeTitle writes it, made plain -- a select option can't render its bold, its custom
// emoji or its emoji shortcodes.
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
        .setPlaceholder(holdings.length > 25 ? `Top 25 of ${holdings.length} sponsored challenges, by earnings` : `${plural(holdings.length, 'sponsored challenge')}, by earnings`)
        .addOptions(holdings.slice(0, 25).map(h => ({
            label: (h.deed.title?.trim() || challengeName(h.deed)).slice(0, 100),
            description: `${tg(h.earned)} earned · ${Math.round(h.share * 100)}% invested${h.lead ? ' · controls it' : ''}${h.ace ? ' · Ace ⏱️' : ''}`.slice(0, 100),
            value: h.id,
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
            .setTitle(own ? "📢 You haven't started a syndicate yet" : `📢 ${user?.name ?? 'That player'} hasn't started a syndicate`)
            .setDescription((own ? 'Start one with ⚙️ below — it\'s free. ' : '') + 'Investing in a challenge starts one too.\n\n' + HELP)
            .setColor(COLOR);
        return { embeds: [embed], components: [navSelect(db, member_id, page), buttonRow(member_id)] };
    }

    const ranked = rankedSyndicates(db);
    const rank = ranked.findIndex(s => s.member == member_id) + 1;
    const holdings = holdingsOf(db, member_id);
    const now = Date.now();
    const earned = holdings.reduce((a, h) => a + h.earned, 0);
    const earned30 = (ledgerByMember(db)[member_id]?.entries ?? []).filter(e => e.date > now - DAY30).reduce((a, e) => a + e.amount, 0);

    const embed = new EmbedBuilder()
        .setTitle(`${syndicate.emoji || '📢'} ${syndicate.name}`)
        .setDescription([
            syndicate.motto ? `*${escapeMarkdown(syndicate.motto)}*` : null,
            `-# Run by <@${member_id}>${syndicate.founded ? ` · started <t:${Math.round(syndicate.founded / 1000)}:D>` : ''}${rank ? ` · #${rank} of ${ranked.length} by earnings` : ''}`,
        ].filter(Boolean).join('\n'))
        .setColor(COLOR)
        .addFields(
            {
                name: 'Earnings',
                value: `**${tg(ledgerByMember(db)[member_id]?.total ?? earned)}** in all · ${tg(earned30)} in the last 30 days`,
                inline: false,
            },
            { name: 'Sponsorships', value: holdings.length ? `**${plural(holdings.length, 'challenge')}** · controls **${holdings.filter(h => h.lead).length}** · Ace ⏱️ on **${holdings.filter(h => h.ace).length}** · ${tg(holdings.reduce((a, h) => a + h.stake, 0))} invested` : 'None yet. Race a challenge, then press 📜 Sponsor on its card.', inline: false },
        );

    return { embeds: [embed], components: [navSelect(db, member_id, page), setupSelect(db, member_id, holdings), buttonRow(member_id)] };
}

// A challenge's page. `viewer_id` decides which buttons it has: investing for whoever has raced it, its
// title for whoever controls it.
function setupView(db, id, { viewer_id = null, moderator = false } = {}) {
    const deed = setupOf(db, id);
    if (!deed) {
        return { embeds: [errorEmbed('Not found', "That challenge doesn't exist.")], components: [] };
    }
    const holders = sponsorHolders({ current_challenge: deed, db });
    const total = holders.reduce((a, h) => a + h.stake, 0);
    const ace = aceOf(db, deed);
    const now = Date.now();
    const entries = Object.values(db.ch.ledger ?? {}).filter(e => e?.deed == id && e.kind != 'invest'); // what racing paid, not Sorry About the Mess
    const runs30 = Object.values(db.ch.times ?? {}).filter(t => t.date > now - DAY30 && t.track == deed.track && t.racer == deed.racer && t.conditions && ['laps', 'nu', 'mirror', 'skips', 'backwards'].every(k => (t.conditions[k] ?? false) == (deed.conditions?.[k] ?? false)));

    const sponsorLines = holders.map(h => {
        const s = syndicateOf(db, h.id);
        return `${h.controls ? 'Controlled' : 'Backed'} by ${s.emoji} **${s.name}**${h.ace ? ' ⏱️' : ''} (${cutText(truguts.sponsor_rent * 100 * h.weight)}) · ${tg(h.stake)} invested, ${Math.round(h.stake / total * 100)}%`;
    });

    const embed = new EmbedBuilder()
        .setTitle(deed.title?.trim() ? `"${escapeMarkdown(deed.title.trim())}"` : setupName(deed))
        .setDescription(deed.title?.trim() ? setupName(deed) : null)
        .setColor(COLOR)
        .addFields(
            { name: 'Investors', value: sponsorLines.join('\n').slice(0, 1024) || 'Nobody yet. The first to invest controls it.', inline: false },
            { name: 'Earnings', value: `${tg(entries.reduce((a, e) => a + Number(e.amount), 0))} in all · ${Math.round(truguts.sponsor_rent * 100)}% of what other racers win here, none on the daily or below level 5`, inline: false },
            { name: 'Ace ⏱️', value: ace ? `${syndicateOf(db, ace.member).emoji} **${syndicateOf(db, ace.member).name}**, \`${time_fix(ace.time)}\`` : 'Nobody yet: an investor has to race it', inline: true },
            { name: 'Last 30 days', value: `${plural(runs30.length, 'run')} · ${tg(entries.filter(e => e.date > now - DAY30).reduce((a, e) => a + Number(e.amount), 0))} earned`, inline: true },
        );
    if (!viewer_id) {
        return { embeds: [embed], components: [] };
    }
    const open = canInvest(db, viewer_id, deed);
    if (!open) {
        const raced = bestTimesByDeed(db.ch.times)[id]?.[viewer_id] > 0;
        embed.addFields({ name: 'Want in?', value: raced ? `Race it again and you can invest. Only runs since <t:${Math.round(truguts.invest_launch / 1000)}:D>, when investing opened, count.` : 'Race it and you can invest in it.', inline: false });
    }
    const buttons = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`syndicate_amount_${id}`).setLabel(holders.some(h => h.id == viewer_id) ? 'Invest more' : 'Invest').setEmoji('📜').setStyle(ButtonStyle.Primary).setDisabled(!open),
    );
    if (canTitle(db, id, viewer_id, moderator)) {
        buttons.addComponents(new ButtonBuilder().setCustomId(`syndicate_title_${id}`).setLabel(deed.title ? 'Change title' : 'Set title').setEmoji('🏷️').setStyle(ButtonStyle.Secondary));
    }
    return { embeds: [embed], components: [buttons] };
}

// The controller names a challenge; a moderator can too, to clear one that shouldn't be there
const canTitle = (db, id, member_id, moderator) => !!db.ch.deeds?.[id] && (moderator || leadSponsor(db, db.ch.deeds[id]) == String(member_id));
const isModerator = interaction => !!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
const balanceOf = profile => (Number(profile?.truguts_earned) || 0) - (Number(profile?.truguts_spent) || 0);

function oneInput({ customId, title, label, placeholder, value, max, required }) {
    const input = new TextInputBuilder().setCustomId('value').setLabel(label).setStyle(TextInputStyle.Short).setMaxLength(max).setRequired(required);
    if (placeholder) input.setPlaceholder(placeholder);
    return new ModalBuilder().setCustomId(customId).setTitle(title).addComponents(new ActionRowBuilder().addComponents(prefill(input, value)));
}

// What an amount would change, before it's spent
function investView(db, id, member_id, user_profile, amount) {
    const setup = setupOf(db, id);
    const p = previewInvestment({ db, setup, member: member_id, amount });
    const { before, after } = p;
    const synd = m => { const s = syndicateOf(db, m); return `${s.emoji} **${s.name}**`; };
    const pct = v => `${Math.round(v * 100)}%`;

    let control;
    if (after.controls) {
        control = before.controls ? 'You already control it, and still will.'
            : before.controller ? `**You take control** from ${synd(before.controller.id)}, and its title is yours to set.`
                : "**You'll control it**, and its title is yours to set.";
    } else {
        control = `${synd(after.controller.id)} still controls it. Taking control would need ${tg(p.to_control)}.`;
    }
    const you = String(member_id);
    const ace = !after.ace ? 'Nobody: no investor has raced it.'
        : after.ace.member == you ? (before.ace?.member == you ? `Still you, with \`${time_fix(after.ace.time)}\`.` : `**You become the Ace** with \`${time_fix(after.ace.time)}\`.`)
            : `${synd(after.ace.member)} with \`${time_fix(after.ace.time)}\`${p.best ? ` · your best is \`${time_fix(p.best)}\`` : ''}`;

    const embed = new EmbedBuilder()
        .setTitle(`📜 Invest ${tg(amount)}?`)
        .setDescription(nameOf(setup))
        .setColor(COLOR)
        .addFields(
            { name: 'Your share', value: `${pct(before.share)} → **${pct(after.share)}** of what's invested`, inline: true },
            { name: 'Your cut', value: `${cutText(before.cut)} → **${cutText(after.cut)}** of what racers win here`, inline: true },
            { name: 'Control', value: control, inline: false },
            { name: 'Ace ⏱️', value: ace, inline: false },
            { name: 'Last 30 days', value: p.month > 0 ? `Investors earned ${tg(p.month)} here. At that pace your cut would be about **${tg(p.month * after.weight)} a month**.` : "It didn't earn anything, so there's no pace to go by.", inline: false },
        );
    if (p.cuts.length) {
        embed.addFields({ name: 'Sorry About the Mess', value: p.cuts.map(c => `${tg(c.amount)} of this goes to ${synd(c.id)}`).join('\n').slice(0, 1024), inline: false });
    }
    const short = balanceOf(user_profile) < amount;
    embed.addFields({ name: '\u200b', value: short ? `You only have ${tg(balanceOf(user_profile))}.` : `⚠️ **This is spent for good.** You can't take it back out. You'll have ${tg(balanceOf(user_profile) - amount)} left.`, inline: false });
    return {
        content: '',
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(`syndicate_confirm_${amount}_${totalStaked(db, id)}_${id}`).setLabel(`Invest ${tg(amount)}`).setStyle(ButtonStyle.Success).setDisabled(short),
            new ButtonBuilder().setCustomId(`syndicate_amount_${id}`).setLabel('Change amount').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`syndicate_page_${id}`).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
        )],
    };
}

function foundModal(syndicate) {
    return new ModalBuilder()
        .setCustomId('syndicate_save')
        .setTitle(syndicate?.name ? 'Your syndicate' : 'Start a syndicate')
        .addComponents(
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('name').setLabel('Name').setStyle(TextInputStyle.Short).setMinLength(2).setMaxLength(32).setRequired(true), syndicate?.name)),
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('emoji').setLabel('Emoji').setStyle(TextInputStyle.Short).setMaxLength(64).setRequired(false).setPlaceholder('📢'), syndicate?.emoji)),
            new ActionRowBuilder().addComponents(prefill(new TextInputBuilder().setCustomId('motto').setLabel('Motto').setStyle(TextInputStyle.Short).setMaxLength(100).setRequired(false), syndicate?.motto)),
        );
}

// Prefill only what's there: a prefilled value is checked against the field's min length, so an
// empty name (min 2) would fail the whole modal for a player starting their first syndicate.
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
    async execute({ client, interaction, args, database, db, member_id, member_name, member_avatar, user_key, user_profile } = {}) {
        const action = args[0];
        const pageFor = id => setupView(db, id, { viewer_id: member_id, moderator: isModerator(interaction) });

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
            return interaction.reply({ ...pageFor(interaction.values[0]), ephemeral: true });
        }

        if (action == 'invest') {
            return interaction.reply({ ...pageFor(args.slice(1).join('_')), ephemeral: true });
        }

        if (action == 'page') {
            return interaction.update({ content: '', ...pageFor(args.slice(1).join('_')) });
        }

        if (action == 'amount') {
            const id = args.slice(1).join('_');
            const setup = setupOf(db, id);
            if (!setup || !canInvest(db, member_id, setup)) {
                return interaction.reply({ embeds: [errorEmbed('Not yet', 'Race this challenge first, then you can invest in it.')], ephemeral: true });
            }
            return interaction.showModal(oneInput({
                customId: `syndicate_preview_${id}`, title: 'Invest in this challenge', label: `How much? (at least ${number_with_commas(truguts.invest_min)})`,
                placeholder: 'e.g. 20,000 or 1.5m', max: 24, required: true,
            }));
        }

        if (action == 'preview' && interaction.isModalSubmit()) {
            const id = args.slice(1).join('_');
            const amount = parseAmount(interaction.fields.getTextInputValue('value'));
            if (!amount) {
                return interaction.reply({ embeds: [errorEmbed("That's not an amount", 'Type a number of truguts, like `20,000`, `20k` or `1.5m`.')], ephemeral: true });
            }
            if (amount < truguts.invest_min) {
                return interaction.reply({ embeds: [errorEmbed('Too little', `The smallest investment is ${tg(truguts.invest_min)}.`)], ephemeral: true });
            }
            return interaction.update(investView(db, id, member_id, user_profile, amount));
        }

        if (action == 'confirm') {
            const amount = Number(args[1]);
            const id = args.slice(3).join('_');
            // somebody (or this player's first click) invested since the preview was drawn
            if (totalStaked(db, id) != Number(args[2])) {
                return interaction.update({ ...investView(db, id, member_id, user_profile, amount), content: 'What\'s invested here just changed, so nothing was spent. This is how it looks now:' });
            }
            await interaction.deferUpdate();
            const setup = setupOf(db, id);
            const name = user_profile?.name ?? member_name;
            const result = await invest({ client, database, db, setup, member: member_id, user_key, name, amount });
            if (result.error == 'busy') return;
            if (result.error) {
                const why = { funds: `You need ${tg(amount)} and have ${tg(balanceOf(user_profile))}.`, unraced: 'Race this challenge first, then you can invest in it.' }[result.error] ?? `The smallest investment is ${tg(truguts.invest_min)}.`;
                return interaction.editReply({ content: '', embeds: [errorEmbed('Nothing was spent', why)], components: [] });
            }
            awardBankroller({ interaction, db, member_id, user_profile, profile_ref: database.ref(`users/${user_key}/random`), name, avatar: member_avatar });
            return interaction.editReply({ content: `✅ Invested ${tg(amount)}.`, ...pageFor(id) });
        }

        if (action == 'title') {
            const id = args.slice(1).join('_');
            if (!canTitle(db, id, member_id, isModerator(interaction))) {
                return interaction.reply({ embeds: [errorEmbed('Not your title to give', 'Only the syndicate that controls a challenge can name it.')], ephemeral: true });
            }
            if (!interaction.isModalSubmit()) {
                return interaction.showModal(oneInput({ customId: `syndicate_title_${id}`, title: 'Name this challenge', label: 'Title (leave empty for none)', value: db.ch.deeds[id].title, max: 70, required: false }));
            }
            const title = interaction.fields.getTextInputValue('value').replace(/\s+/g, ' ').trim();
            if (/[@<>]|https?:\/\//i.test(title)) {
                return interaction.reply({ embeds: [errorEmbed("That won't do", 'Titles can’t contain links, mentions or `@ < >`.')], ephemeral: true });
            }
            await database.ref(`challenge/deeds/${id}/title`).set(title || null);
            return interaction.update({ content: title ? '✅ Title saved.' : '✅ Title cleared.', ...pageFor(id) });
        }

        if (action == 'manage') {
            const owner = args[1] || member_id;
            if (owner == member_id) {
                return interaction.showModal(foundModal(user_profile?.syndicate));
            }
            const syndicate = syndicateOf(db, owner);
            const isMod = interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages);
            const row = new ActionRowBuilder().addComponents(
                new ButtonBuilder().setCustomId(`syndicate_manage_${member_id}`).setLabel(user_profile?.syndicate?.name ? 'Manage mine' : 'Start mine').setEmoji('⚙️').setStyle(ButtonStyle.Primary),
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
                return interaction.reply({ embeds: [errorEmbed('Nothing to reset', "That player hasn't started a syndicate.")], ephemeral: true });
            }
            const name = defaultSyndicateName(db.user[key].name, db, key);
            await database.ref(`users/${key}/random/syndicate`).update({ name, motto: '', renamed: null, reset_by: member_id, reset_at: Date.now() });
            return interaction.update({ content: `Reset <@${args[1]}>'s syndicate to **${escapeMarkdown(name)}** and cleared its motto.`, components: [], allowedMentions: { parse: [] } });
        }
    },
};
