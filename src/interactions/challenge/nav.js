// The Nav Computer: buy charts, load one (two with the upgrade), and random challenges are rolled
// from what they match. A roll is still the usual random one, just redrawn until it fits: the player's
// condition odds keep their weight, so a condition set to 0% never comes up however good the match.
//
// On the profile, `effects/nav_computer` holds what's owned and `settings/nav` what's loaded:
// { slot1, slot2, medal, racer, track }. Someone who bought the old version has { "1": true, ... } in the
// first and an array in the second; the levels count as the charts that replaced them.

const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ContainerBuilder, LabelBuilder, MessageFlags, ModalBuilder, SectionBuilder, SeparatorBuilder, StringSelectMenuBuilder, TextDisplayBuilder } = require('discord.js');
const { charts, upgrade, crowd_size, medals, marathon_time, sprint_time } = require('../../data/challenge/nav.js');
const { settings_default } = require('./data.js');
const { tracks } = require('../../data/sw_racer/track.js');
const { racers } = require('../../data/sw_racer/racer.js');
const { items } = require('../../data/challenge/item.js');
const { planets } = require('../../data/sw_racer/planet.js');
const { circuits } = require('../../data/sw_racer/circuit.js');
const { goal_symbols } = require('../../data/discord/emoji.js');
const { truguts } = require('../../data/challenge/trugut.js');
const { number_with_commas, big_number } = require('../../generic.js');

const playable = racers.slice(0, 23)
const bools = [false, true]

// functions.js requires this file, so its exports can only be read once both have loaded
const functions = () => require('./functions.js')

const owns = exports.owns = function (user_profile, key) {
    const owned = user_profile?.effects?.nav_computer
    return !!(owned?.[key] || (charts[key]?.legacy && owned?.[charts[key].legacy]))
}

// What's loaded, with anything the player doesn't own or that no longer exists left out
const loaded = exports.loaded = function (user_profile) {
    const nav = user_profile?.settings?.nav ?? {}
    const slot = key => charts[key] && owns(user_profile, key) ? key : null
    const index = (value, list) => value != null && list[value] ? Number(value) : null
    const slot1 = slot(nav.slot1)
    const slot2 = owns(user_profile, 'upgrade') ? slot(nav.slot2) : null
    return {
        slot1,
        slot2: slot2 == slot1 ? null : slot2,
        medal: index(nav.medal, medals) ?? 0,
        racer: index(nav.racer, playable),
        track: index(nav.track, tracks)
    }
}

// The charts that narrow the roll: a Tractor Beam with nothing picked doesn't yet
const active = nav => [nav.slot1, nav.slot2].filter(key => key && (key != 'beam' || nav.racer !== null || nav.track !== null))

// Every challenge this player's settings can roll, with how likely each is on a normal roll
function rollable(user_profile) {
    const odds = key => Math.min(1, Math.max(0, Number(user_profile?.settings?.[key] ?? settings_default[key]) / 100))
    const chance = key => bools.map(on => [on, on ? odds(key) : 1 - odds(key)]).filter(([, p]) => p > 0)
    const laps = [1, 2, 3, 4, 5].map(l => [l, l == 3 ? 1 - odds('non_3_lap') : odds('non_3_lap') / 4]).filter(([, p]) => p > 0)
    const nus = chance('no_upgrades'), mirrors = chance('mirror_mode'), backs = chance('backwards')
    const list = []
    tracks.forEach((t, track) => {
        const skips = t.skips ? chance('skips') : [[false, 1]]
        for (const [l, pl] of laps) for (const [nu, pn] of nus) for (const [mirror, pm] of mirrors) for (const [s, ps] of skips) for (const [backwards, pb] of backs) {
            const conditions = { laps: l, nu, skips: s, mirror, backwards }
            const variant = [l, +nu, +mirror, +s, +backwards].join('_'), weight = pl * pn * pm * ps * pb
            for (let racer = 0; racer < playable.length; racer++) {
                list.push({ id: `${track}_${racer}_${variant}`, track, racer, conditions, weight })
            }
        }
    })
    return list
}

// How long a race takes: its record, or a diamond run for one nobody has raced
const lengths = []
const raceLength = c => lengths[((c.track * playable.length + c.racer) * 5 + c.conditions.laps - 1) * 2 + (c.conditions.nu ? 1 : 0)]
    ??= functions().goalTime({ track: c.track, racer: c.racer, laps: c.conditions.laps, nu: c.conditions.nu })

// Works out every race length ahead of time, a few at a time. It's a couple of seconds of simulating, which
// would otherwise hold up whoever opened the shop first
exports.warmLengths = function () {
    const setups = tracks.flatMap((t, track) => playable.flatMap((r, racer) => [1, 2, 3, 4, 5].flatMap(laps => bools.map(nu => ({ track, racer, conditions: { laps, nu } })))))
    const next = () => {
        setups.splice(0, 25).forEach(raceLength)
        if (setups.length) {
            setTimeout(next, 50).unref()
        }
    }
    next()
}

// The player's rival, if they've declared one
const rivalOf = user_profile => Object.values(user_profile?.rival ?? {}).pop()?.player ?? null

// Which of the player's racers are at their lowest level
function rookies(user_profile) {
    const levels = playable.map((r, i) => functions().convertLevel(user_profile?.progression?.[i] ?? 0).level)
    return levels.flatMap((level, i) => level == Math.min(...levels) ? [i] : [])
}

// The unclaimed collections closest to done, with the missing items that only drop in certain challenges.
// An item that already drops anywhere can't be aimed for, and neither can a part that only comes with more races
// raced, so a collection missing nothing else is passed over.
function wanted({ db, member_id, user_profile }) {
    const { Collections, availableItemsforCollection } = functions()
    const unclaimed = Collections().filter(c => !user_profile?.effects?.[c.key])
    if (!unclaimed.length) {
        return []
    }
    const held = {}
    availableItemsforCollection({ user_profile }).forEach(i => held[i.id] = (held[i.id] ?? 0) + 1)
    const raced = Object.values(db.ch.times).filter(t => t.user == member_id).length
    const aimable = item => !(item.challenges !== null && raced > item.challenges) && item.track.length < tracks.length && item.racer.length < playable.length
        && (item.track.length > 0 || item.racer.length > 0 || !!item.condition)
    const open = unclaimed.map(c => {
        //copies still needed, since Red vs Blue takes three of each
        const short = id => Math.max(0, c.items.filter(i => i == id).length - (held[id] ?? 0))
        const missing = [...new Set(c.items)].filter(id => short(id) > 0)
        return { name: c.name, left: missing.reduce((sum, id) => sum + short(id), 0), items: missing.map(id => items.find(i => i.id == id)).filter(i => i && aimable(i)) }
    }).filter(c => c.items.length)
    return open.filter(c => c.left == Math.min(...open.map(o => o.left)))
}

// The achievements for racing certain things that the player hasn't earned, as tests for whether a challenge helps
function unearned({ db, member_id, user_profile }) {
    const progress = functions().achievementProgress({ db, player: member_id })
    const counts = {
        galaxy_famous: c => [true, c.track],
        pod_champ: c => [true, c.racer],
        light_skipper: c => [c.conditions.skips, c.track],
        slow_steady: c => [c.conditions.nu, c.racer],
        mirror_dimension: c => [c.conditions.mirror, c.track],
        backwards_compatible: c => [c.conditions.backwards, c.track],
        crowd_favorite: c => [c.racer == tracks[c.track].favorite, c.track],
        true_jedi: c => [true, `${c.track} ${c.racer}`],
        lap_god: c => [c.conditions.laps != 3, null]
    }
    return Object.keys(counts).filter(key => !user_profile?.achievements?.[key] && progress[key].count < progress[key].limit).map(key => {
        const done = progress[key].collection
        return c => {
            const [fits, goal] = counts[key](c)
            return fits && !done[goal]
        }
    })
}

// Whether a challenge is on each of the charts in `keys`
function matchers({ db, member_id, user_profile, nav, keys }) {
    const { bestTimesByDeed, deedId, leadSponsor, goalTime } = functions()
    const best = bestTimesByDeed(db.ch.times), deeds = db.ch.deeds ?? {}, me = String(member_id)
    const record = c => best[c.id] ? Math.min(...Object.values(best[c.id])) : raceLength(c)
    //each is made only when it's asked for, since some have a lot to look up first
    const make = {
        crowd: () => c => Object.keys(best[c.id] ?? {}).length >= crowd_size,
        liked: () => {
            const net = {}
            Object.values(db.ch.feedback ?? {}).forEach(f => {
                const id = deedId(f)
                net[id] = (net[id] ?? 0) + (f.feedback == '👍' ? 1 : f.feedback == '👎' ? -1 : 0)
            })
            return c => net[c.id] > 0
        },
        throwback: () => {
            const days = Object.values(db.ch.challenges ?? {}).filter(c => c?.type == 'cotd' && !c.rerolled)
            const today = Math.max(...days.map(c => c.created))
            const past = new Set(days.filter(c => c.created < today).map(deedId))
            return c => past.has(c.id)
        },
        marathon: () => c => record(c) > marathon_time,
        sprint: () => c => record(c) < sprint_time,
        rivalry: () => {
            const rival = rivalOf(user_profile)
            return c => rival !== null && best[c.id]?.[rival] > 0
        },
        trophy: () => {
            const helps = unearned({ db, member_id, user_profile })
            return c => helps.some(test => test(c))
        },
        rookie: () => {
            const lowest = new Set(rookies(user_profile))
            return c => lowest.has(c.racer)
        },
        scavenger: () => {
            const find = wanted({ db, member_id, user_profile }).flatMap(c => c.items)
            const on = new Set(find.flatMap(i => i.track)), as = new Set(find.flatMap(i => i.racer))
            const under = [...new Set(find.map(i => i.condition).filter(Boolean))]
            return c => on.has(c.track) || as.has(c.racer) || under.some(condition => c.conditions[condition])
        },
        new: () => c => !(best[c.id]?.[me] > 0),
        rematch: () => c => best[c.id]?.[me] > 0 && Object.values(best[c.id]).some(time => time < best[c.id][me]),
        medal: () => c => {
            const time = best[c.id]?.[me]
            return time > 0 && time > goalTime({ ...c.conditions, track: c.track, racer: c.racer, record: Math.min(...Object.values(best[c.id])) }, nav.medal)
        },
        takeover: () => c => {
            const lead = deeds[c.id] ? leadSponsor(db, c) : null
            return !!lead && String(lead) != me
        },
        uncharted: () => c => !best[c.id],
        beam: () => c => (nav.racer === null || c.racer == nav.racer) && (nav.track === null || c.track == nav.track)
    }
    return Object.fromEntries(keys.map(key => [key, make[key]()]))
}

// How many challenges each chart matches on its own right now
exports.counts = function ({ db, member_id, user_profile, keys = Object.keys(charts) }) {
    keys = keys.filter(key => key != 'beam')
    const list = rollable(user_profile), match = matchers({ db, member_id, user_profile, nav: loaded(user_profile), keys })
    return Object.fromEntries(keys.map(key => [key, list.filter(match[key]).length]))
}

// "Roll 488 challenges that..."; the Tractor Beam and the upgrade have no count
const describe = (key, item, count) => key in count ? item.description.replace('challenges', `${number_with_commas(count[key])} challenge${count[key] == 1 ? '' : 's'}`) : item.description

const matching = exports.matching = function ({ db, member_id, user_profile, nav = loaded(user_profile) }) {
    const on = active(nav), match = matchers({ db, member_id, user_profile, nav, keys: on })
    return rollable(user_profile).filter(c => on.every(key => match[key](c)))
}

// A roll off the loaded charts: { pick, nav }, or null with nothing loaded or nothing to roll. `nav` goes on
// the challenge for its card, and `avoid` is the challenge being rerolled, which doesn't come straight back.
// Play and reroll stop at navEmpty before rolling, so a player with charts never gets a roll that ignores them.
exports.plot = function ({ db, member_id, user_profile, avoid = null }) {
    const nav = loaded(user_profile), on = active(nav)
    if (!on.length) {
        return null
    }
    const all = matching({ db, member_id, user_profile, nav })
    const list = all.filter(c => c.id != avoid)
    if (!list.length) {
        return null
    }
    let at = Math.random() * list.reduce((sum, c) => sum + c.weight, 0)
    const pick = list.find(c => (at -= c.weight) < 0) ?? list[list.length - 1]
    return { pick, nav: { charts: on, matches: all.length } }
}

const matches = n => `${number_with_commas(n)} challenge${n == 1 ? ' matches' : 's match'}`

// The line on an open card saying which charts it came from
exports.navLine = function (current_challenge) {
    const nav = current_challenge.nav
    if (!nav?.matches || current_challenge.completed || current_challenge.rerolled || current_challenge.track_bribe || current_challenge.racer_bribe || current_challenge.condition_bribe) {
        return ''
    }
    const names = Object.values(nav.charts).map(key => charts[key]?.label).filter(Boolean).join(' + ')
    return `🧭 ${names} · ${matches(nav.matches)}`
}

const button = (id, label, emoji = null) => {
    const made = new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Secondary)
    return emoji ? made.setEmoji(emoji) : made
}
const navButton = exports.navButton = (label = 'Nav Computer') => button('challenge_random_nav_open', label, '🧭')

// What a loaded chart is aimed at, for the ones where that depends on the player
function target({ db, member_id, user_profile, key }) {
    const few = names => names.length <= 3 ? names.join(', ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`
    if (key == 'rivalry') {
        const rival = rivalOf(user_profile), user = Object.values(db.user).find(u => u.discordID == rival)
        return rival === null ? 'declare a rival in the shop first' : `against ${user?.random?.name ?? user?.name ?? 'your rival'}`
    } else if (key == 'rookie') {
        return few(rookies(user_profile).map(i => playable[i].name))
    } else if (key == 'scavenger') {
        const near = wanted({ db, member_id, user_profile })
        return near.length ? `${few(near.map(c => c.name))} (${near[0].left} to go${near.length > 1 ? ' each' : ''})` : 'no collection items left to aim for'
    }
    return null
}

const menu = (id, placeholder, min = 0) => new StringSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).setMinValues(min).setMaxValues(1)

const customEmoji = tag => ({ name: tag.trim().split(':')[1], id: tag.trim().split(':')[2].replace('>', '') })

// The charts with something to pick: what the button that changes the pick says, which is the pick itself
const picks = {
    beam: nav => {
        const racer = playable[nav.racer], track = tracks[nav.track]
        return racer ? [racer.name, customEmoji(racer.flag)] : track ? [track.name, customEmoji(planets[track.planet].emoji)] : ['Pick a racer or track', charts.beam.emoji]
    },
    medal: nav => [`Below ${medals[nav.medal]}`, customEmoji(goal_symbols[nav.medal])]
}

const pickModal = exports.pickModal = function (user_profile, key) {
    const nav = loaded(user_profile)
    const label = (text, select) => new LabelBuilder().setLabel(text).setStringSelectMenuComponent(select)
    const modal = new ModalBuilder().setCustomId(`challenge_random_nav_set_${key}`).setTitle(charts[key].label)
    if (key == 'medal') {
        return modal.addLabelComponents(label('Find challenges where your time is', menu('medal', 'Pick a medal', 1).setRequired(true).addOptions(medals.map((name, i) => ({
            label: `Below ${name}`, value: String(i), emoji: customEmoji(goal_symbols[i]), default: i === nav.medal
        })))))
    }
    return modal.addLabelComponents(
        label('Racer', menu('racer', 'Pick a racer').setRequired(false).addOptions(playable.map((r, i) => ({
            label: r.name, value: String(i), description: r.pod.substring(0, 50), emoji: customEmoji(r.flag), default: i === nav.racer
        })))),
        label('Or track', menu('track', 'Pick a track').setRequired(false).addOptions(tracks.map((t, i) => ({
            label: t.name, value: String(i), description: `${circuits[t.circuit].name} Circuit | Race ${t.cirnum} | ${planets[t.planet].name}`.substring(0, 50),
            emoji: customEmoji(planets[t.planet].emoji), default: i === nav.track
        }))))
    )
}

const odds_names = exports.odds_names = { skips: 'Skips', no_upgrades: 'No Upgrades', non_3_lap: 'Non 3-Lap', mirror_mode: 'Mirror Mode', backwards: 'Backwards' }
const oddsOf = exports.oddsOf = (user_profile, key) => user_profile?.settings?.[key] ?? settings_default[key]

// A settings tab as a components v2 message: the title and tabs, then `parts`. A part is text, a component for a
// row of its own, an array of buttons, { text, button } for a button beside its text, or null for a divider.
// `show` answers with one.
exports.settingsPage = function (on, parts) {
    const box = new ContainerBuilder().setAccentColor(0xED4245)
    const text = content => new TextDisplayBuilder().setContent(content);
    ['## ⚙️ Settings', settingsTabs(on), ...parts].forEach(part => {
        if (part === null) {
            box.addSeparatorComponents(new SeparatorBuilder())
        } else if (typeof part == 'string') {
            box.addTextDisplayComponents(text(part))
        } else if (part.button) {
            box.addSectionComponents(new SectionBuilder().addTextDisplayComponents(text(part.text)).setButtonAccessory(part.button))
        } else {
            box.addActionRowComponents(part instanceof ActionRowBuilder ? part : new ActionRowBuilder().addComponents(part))
        }
    })
    return { flags: MessageFlags.IsComponentsV2, components: [box] }
}

// Redraws the settings where they are. A message is v2 for good or not at all, so from a slash command or an
// old-style page (the menu, the shop) they open as a private reply instead.
const isV2 = interaction => !!interaction.message?.flags?.has(MessageFlags.IsComponentsV2)
const show = exports.show = (interaction, page) => isV2(interaction) ? interaction.update(page)
    : interaction.reply({ ...page, flags: page.flags | MessageFlags.Ephemeral })

// The settings' tabs: what gets rolled on one tab, everything else on the other
const settingsTabs = function (on) {
    const tab = (key, id, label, emoji) => button(id, label, emoji).setStyle(on == key ? ButtonStyle.Primary : ButtonStyle.Secondary).setDisabled(on == key)
    return new ActionRowBuilder().addComponents(
        tab('rolls', 'challenge_random_nav_rolls', 'Rolls', '🎲'),
        tab('general', 'challenge_random_settings_general', 'General', '⚙️')
    )
}

// The Rolls tab of the settings: the Nav Computer and the condition odds, since a roll has to fit both
const navMessage = exports.navMessage = function ({ db, member_id, user_profile, error = null, note = null, buying = false }) {
    const nav = loaded(user_profile)
    const mine = Object.keys(charts).filter(key => owns(user_profile, key))
    const second = owns(user_profile, 'upgrade')
    const on = active(nav), count = on.length ? matching({ db, member_id, user_profile, nav }).length : 0
    const problem = (title, text) => `### <:WhyNobodyBuy:589481340957753363> ${title}\n${text}`
    const status = error ? problem(...error) : !on.length ? 'No chart is set, so you get normal rolls.'
        : count ? `**${matches(count)}**\n-# Counts only what your odds can roll`
            : [problem('No challenges match your settings', `You can't start a new challenge until you change them. Load a different chart, ${on.length > 1 ? 'clear a slot' : 'clear your slot'}, or raise your odds.`),
                //with both slots in use, which chart is the empty one
                on.length > 1 ? `-# On their own: ${on.map(key => `${charts[key].label} ${number_with_commas(matching({ db, member_id, user_profile, nav: { ...nav, slot1: key, slot2: null } }).length)}`).join(' · ')}` : null].filter(Boolean).join('\n')
    const each = mine.length ? exports.counts({ db, member_id, user_profile, keys: mine }) : {}
    const chartMenu = suffix => menu(`challenge_random_nav_${suffix}`, 'Pick a chart', 1).addOptions(mine.map(key => ({
        label: charts[key].label, value: key, description: describe(key, charts[key], each), emoji: charts[key].emoji, default: nav[suffix] == key
    }))).addOptions({
        label: 'No chart', value: 'none', description: 'Leave this slot empty', emoji: '🚫'
    })
    //a chart with something to pick has the button for it beside its slot
    const slot = (suffix, name) => {
        const key = nav[suffix], aim = target({ db, member_id, user_profile, key }), text = `**${name}**${aim ? ` · ${aim}` : ''}`
        return [picks[key] ? { text, button: button(`challenge_random_nav_pick_${key}`, ...picks[key](nav)) } : text, chartMenu(suffix)]
    }
    const odds = Object.entries(odds_names).map(([key, name]) => {
        const odd = oddsOf(user_profile, key)
        return `${odd}% ${name}${odd > 0 && odd <= 25 ? ` \`+📀${truguts.non_standard}\`` : ''}`
    })
    return exports.settingsPage('rolls', [
        `### 🧭 Nav Computer\n-# Load charts to choose what kind of challenges you roll\n${mine.length ? status : "You don't have any charts yet, but the shop does."}${note ? `\n\n${note}` : ''}`,
        null,
        ...(mine.length ? [
            ...slot('slot1', 'Slot 1'),
            ...(second ? slot('slot2', 'Slot 2') : [{
                text: `**Slot 2** · 🔒 \`📀${big_number(upgrade.price)}\`\n-# The ${upgrade.label} lets you load two charts at once`,
                //a second press to confirm, since a stray one would be expensive
                button: buying ? button('challenge_random_nav_upgrade_confirm', `Confirm 📀${big_number(upgrade.price)}`).setStyle(ButtonStyle.Success) : button('challenge_random_nav_upgrade', 'Purchase')
            }]),
            null
        ] : []),
        { text: `**Odds**\n${odds.join('\n')}`, button: button('challenge_random_settings_odds', 'Customize...') },
        null,
        [
            functions().playButton().setDisabled(on.length > 0 && !count),
            button('challenge_random_shop_nav', 'Shop', '🛒'),
            button('challenge_random_nav_reset', 'Reset to Default')
        ]
    ])
}

// The reply in place of a challenge when the loaded charts have nothing to roll: the Nav Computer itself, to
// adjust on the spot. Null when there's something to roll or nothing is loaded.
exports.navEmpty = function ({ db, member_id, user_profile, avoid = null }) {
    const nav = loaded(user_profile)
    const list = active(nav).length ? matching({ db, member_id, user_profile, nav }) : null
    if (!list || list.some(c => c.id != avoid)) {
        return null
    }
    const page = navMessage({
        db, member_id, user_profile,
        //with nothing at all matching, the page says so itself
        error: list.length ? ['Nothing else matches your settings', "The only match is the challenge you're on, so there's nothing to reroll to. Change your settings, then reroll again."] : null,
        note: avoid ? 'Your challenge is still open and you paid nothing.' : null
    })
    return { ...page, flags: page.flags | MessageFlags.Ephemeral }
}

// What's loaded after a slot's menu is used. A chart is only ever in one slot, so picking it in the other moves it
exports.change = function ({ user_profile, suffix, value }) {
    const nav = loaded(user_profile), other = suffix == 'slot1' ? 'slot2' : 'slot1'
    return { ...nav, [suffix]: value, [other]: value && nav[other] == value ? null : nav[other] }
}

// What's loaded after a pick is submitted, or null if it can't be used. The Tractor Beam pulls toward one
// thing: with both filled in, the one that was changed wins, and changing both is no answer
exports.picked = function ({ user_profile, key, values }) {
    const nav = loaded(user_profile), number = value => value == null ? null : Number(value)
    if (key == 'medal') {
        return { ...nav, medal: number(values.medal) ?? nav.medal }
    }
    let racer = number(values.racer), track = number(values.track)
    if (racer !== null && track !== null) {
        if (racer === nav.racer) {
            racer = null
        } else if (track === nav.track) {
            track = null
        } else {
            return null
        }
    }
    return { ...nav, racer, track }
}

exports.nav = async function ({ interaction, args = [], db, member_id, user_key, user_profile, profile_ref }) {
    const [, , action, key] = args
    //written whole: the old version left an array here, which an update would merge into
    const save = nav => profile_ref.child('settings').child('nav').set(nav)
    const panel = note => navMessage({ db, member_id, user_profile: db.user[user_key].random, note })
    if (action == 'slot1' || action == 'slot2') {
        const value = charts[interaction.values?.[0]] ? interaction.values[0] : null
        save(exports.change({ user_profile, suffix: action, value }))
        if (!picks[value]) {
            await show(interaction, panel())
            return
        }
        //the chart is loaded already, so the panel behind the modal shows it even if the modal is closed
        await interaction.showModal(pickModal(db.user[user_key].random, value))
        if (isV2(interaction)) {
            await interaction.webhook.editMessage(interaction.message.id, panel()).catch(error => console.log('nav panel not refreshed:', error.message))
        }
    } else if (action == 'pick' && picks[key]) {
        await interaction.showModal(pickModal(user_profile, key))
    } else if (action == 'set' && picks[key]) {
        const value = id => interaction.fields.getStringSelectValues(id)?.[0] ?? null
        const next = exports.picked({ user_profile, key, values: key == 'medal' ? { medal: value('medal') } : { racer: value('racer'), track: value('track') } })
        if (next) {
            save(next)
        }
        await show(interaction, panel(next ? null : '⚠️ The Tractor Beam locks onto a racer or a track, not both. Nothing was changed.'))
    } else if (action == 'upgrade') {
        const { canAfford, noTruguts } = require('./shop.js')
        if (owns(user_profile, 'upgrade') || !Object.keys(charts).some(c => owns(user_profile, c))) {
            await show(interaction, panel())
        } else if (!canAfford(user_profile, upgrade.price)) {
            await interaction.reply({ embeds: [noTruguts(user_profile, upgrade.price)], flags: MessageFlags.Ephemeral })
        } else if (key != 'confirm') {
            await show(interaction, navMessage({ db, member_id, user_profile, buying: true }))
        } else {
            //recorded the way the shop records it
            profile_ref.child('effects').child('nav_computer').child('upgrade').set(true)
            functions().manageTruguts({
                user_profile, profile_ref, transaction: 'w', amount: upgrade.price, purchase: {
                    date: Date.now(), purchased_item: 'navcomputer', selection: 'upgrade', cost: upgrade.price
                }
            })
            await show(interaction, panel('Your Nav Computer is upgraded. You can now load two charts at once.'))
        }
    } else if (action == 'reset') {
        //the odds, and nothing loaded or picked
        profile_ref.child('settings').update({ ...Object.fromEntries(Object.keys(odds_names).map(odd => [odd, settings_default[odd]])), nav: null })
        await show(interaction, panel())
    } else if (action == 'rolls') {
        await show(interaction, panel())
    } else {
        const page = panel()
        await interaction.reply({ ...page, flags: page.flags | MessageFlags.Ephemeral })
    }
}

// The shop's menu: every chart, then the upgrade
exports.navShopComponents = function ({ db, member_id, user_profile }) {
    const count = exports.counts({ db, member_id, user_profile })
    const option = (key, item) => ({
        label: `${item.label} (📀${big_number(item.price)})`,
        value: key,
        emoji: owns(user_profile, key) ? '✅' : item.emoji,
        description: describe(key, item, count)
    })
    return [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
        .setCustomId('challenge_random_shop_2')
        .setPlaceholder('Select a Chart')
        .setMinValues(1)
        .setMaxValues(1)
        .addOptions([...Object.entries(charts), ['upgrade', upgrade]].map(([key, item]) => option(key, item))))]
}
