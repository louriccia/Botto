// /challenge map: a picture of every single-track challenge there is, one square each. Three menus
// zoom and filter it: with no racer or track it's the whole board, with one of them it's a labelled
// row per track or racer, and with both it's one grid of that pair's variants (its Garage, see
// docs/sponsorship.md §6.3).

const path = require('path');
const { ActionRowBuilder, AttachmentBuilder, EmbedBuilder, StringSelectMenuBuilder } = require('discord.js');
const Jimp = require('jimp');
const { tracks } = require('../../data/sw_racer/track.js')
const { racers } = require('../../data/sw_racer/racer.js')
const { planets } = require('../../data/sw_racer/planet.js')
const { circuits } = require('../../data/sw_racer/circuit.js')
const { number_with_commas, time_fix } = require('../../generic.js');
const { condition_options } = require('./data.js')
const { progress, potAt, worth, setKey, setSize, setName } = require('./firsts.js')
const { truguts } = require('../../data/challenge/trugut.js')
const { bestTimesByDeed, deedId, leadSponsor, aceOf, syndicateOf } = require('./functions.js')

const playable = racers.slice(0, 23)
const bools = [false, true]

const views = {
    mine: { label: 'My Times', emoji: '👤', description: "What you've raced, your records and your rival" },
    coverage: { label: 'Players', emoji: '🗺️', description: 'Heat map: how many players have raced each challenge', unit: 'player' },
    runs: { label: 'Runs', emoji: '🔥', description: 'Heat map: how many times each challenge has been raced', unit: 'run' },
    firsts: { label: 'Firsts', emoji: '❄️', description: "What's left to race, and what being first pays" },
    syndicates: { label: 'Syndicates', emoji: '📢', description: 'Who controls what' },
    syndicate: { label: 'My Syndicate', emoji: '💼', description: "What you control, share, and where you're Ace" }
}

// matched to Discord's square emojis, so the legend can be text
const colors = { '🟦': 0x55ACEEFF, '🟥': 0xDD2E44FF, '🟨': 0xFDCB58FF, '🟩': 0x78B159FF, '🟪': 0xAA8ED6FF, '🟧': 0xF4900CFF, '⬜': 0xE6E7E8FF }
const back = 0x1E1F22FF, unraced = 0x303238FF, raced = 0x73767DFF, ink = 0xB5BAC1FF

// The heat maps' scale, cold to hot. It climbs fastest at the low end, since most challenges
// have only been raced once or twice.
const heat_stops = [[0x5B, 0x54, 0xF5], [0xA0, 0x59, 0xB7], [0xE8, 0x5C, 0x57]]
function heat(amount, most) {
    const at = (most > 1 ? ((Math.min(amount, most) - 1) / (most - 1)) ** 0.65 : 0) * (heat_stops.length - 1)
    const i = Math.min(Math.floor(at), heat_stops.length - 2)
    const [r, g, b] = heat_stops[i].map((v, k) => Math.round(v + (heat_stops[i + 1][k] - v) * (at - i)))
    return Jimp.rgbaToInt(r, g, b, 255)
}

const plural = (n, word) => `${number_with_commas(n)} ${word}${n == 1 ? '' : 's'}`

// The filters live in the message's own menus: whatever is marked default is the current state
function currentSelection(interaction, suffix) {
    for (const row of interaction.message?.components ?? []) {
        for (const component of row.components ?? []) {
            if (component.customId?.startsWith(`challenge_random_map_${suffix}_`)) {
                return (component.options ?? []).filter(o => o.default).map(o => o.value)
            }
        }
    }
    return []
}

// The values a condition can take under the current filter; picking none of a kind, or all, is no filter
function allowed(conditions, group, all) {
    const picked = conditions.map(key => condition_options[key]).filter(o => o?.group == group).map(o => o.match)
    return picked.length ? all.filter(v => picked.includes(v)) : all
}

// Works out one view: which challenges are on it, and the color and legend each one gets
function survey({ db, member_id, user_profile, show, track, racer, conditions }) {
    const laps = allowed(conditions, 'laps', [1, 2, 3, 4, 5])
    const skips = allowed(conditions, 'skips', bools)
    const nus = allowed(conditions, 'nu', bools)
    const mirrors = allowed(conditions, 'mirror', bools)
    const backs = allowed(conditions, 'backwards', bools)
    const shown_tracks = tracks.map((t, i) => i).filter(i => (track === null || i == track) && (tracks[i].skips || skips.includes(false)))
    const shown_racers = playable.map((r, i) => i).filter(i => racer === null || i == racer)
    const shown_skips = skips.filter(s => !s || shown_tracks.some(t => tracks[t].skips))

    const best = bestTimesByDeed(db.ch.times)
    const deeds = db.ch.deeds ?? {}
    const me = String(member_id)
    const rival = Object.values(user_profile?.rival ?? {}).sort((a, b) => b.date - a.date)[0]?.player ?? null

    // a syndicate keeps its color whatever is filtered, so they're ranked on the whole board
    const controllers = {}
    const held = {}
    if (show == 'syndicates' || show == 'syndicate') {
        Object.entries(deeds).forEach(([id, deed]) => {
            const lead = leadSponsor(db, deed)
            if (lead) {
                controllers[id] = lead
                held[lead] = (held[lead] ?? 0) + 1
            }
        })
    }
    const ranked = Object.keys(held).sort((a, b) => held[b] - held[a] || a.localeCompare(b))
    const swatches = Object.keys(colors).filter(c => c != '⬜')
    const swatchOf = member => swatches[ranked.indexOf(member)] ?? '⬜'

    // the heat maps count players, or every run including a player's repeats. The scale is set
    // by the whole board, so filtering never recolors it. Players tops out at the busiest challenge; Runs
    // at about the busiest 1 in 200, since one challenge alone has hundreds and would leave the rest cold.
    let heats = null
    if (show == 'coverage') {
        heats = Object.fromEntries(Object.entries(best).map(([id, times]) => [id, Object.keys(times).length]))
    } else if (show == 'runs') {
        heats = {}
        Object.values(db.ch.times ?? {}).forEach(run => {
            const id = run?.conditions ? deedId(run) : null
            if (best[id]?.[String(run.user)]) heats[id] = (heats[id] ?? 0) + 1
        })
    }
    let most = null, capped = false
    if (heats) {
        const sorted = Object.values(heats).sort((a, b) => b - a)
        most = sorted[0] ?? 1
        const typical = Math.ceil((sorted[Math.floor(sorted.length / 200)] ?? 1) / 10) * 10
        if (show == 'runs' && typical < most) {
            most = typical
            capped = true
        }
    }

    // what being first pays right now, set by set
    const frontier = show == 'firsts' ? progress(db) : null
    const pot = frontier ? potAt(frontier.since) : 0
    const sets = {}

    const cells = {}
    const tally = {}
    const totals = { all: 0, raced: 0, controlled: 0, others: new Set(), single: 0, busiest: 0, sum: 0, rival_shared: 0, rival_ahead: 0 }
    const count = key => tally[key] = (tally[key] ?? 0) + 1

    for (const t of shown_tracks) for (const r of shown_racers) for (const l of laps) for (const s of shown_skips) {
        if (s && !tracks[t].skips) continue
        for (const nu of nus) for (const m of mirrors) for (const b of backs) {
            const id = [t, r, l, +nu, +m, +s, +b].join('_')
            const times = best[id] ?? {}
            const players = Object.keys(times)
            const record = players.length ? Math.min(...Object.values(times)) : null
            const cell = cells[id] = { color: players.length ? raced : unraced, time: record }
            totals.all++
            if (players.length) totals.raced++

            let mark = null
            if (show == 'mine') {
                cell.time = times[me] ?? null
                if (times[me]) {
                    const behind = rival && rival != me && times[rival] < times[me]
                    if (rival && rival != me && times[rival]) totals.rival_shared++
                    if (behind) totals.rival_ahead++
                    mark = times[me] <= record ? '🟩' : behind ? '🟥' : '⬜'
                }
            } else if (heats) {
                const amount = heats[id] ?? 0
                if (amount) {
                    cell.label = number_with_commas(amount)
                    cell.color = heat(amount, most)
                }
                if (amount == 1) totals.single++
                totals.sum += amount
                totals.busiest = Math.max(totals.busiest, amount)
            } else if (frontier) {
                const set = setKey(id)
                const pays = sets[set] ??= worth(set, frontier.raced, pot)
                cell.time = null
                cell.color = unraced
                if (!players.length) {
                    cell.label = number_with_commas(pays.amount)
                    cell.color = heat(pays.rarity, truguts.first_pot.rarity)
                }
            } else if (controllers[id]) {
                totals.controlled++
                if (show == 'syndicates') {
                    const lead = controllers[id]
                    mark = swatchOf(lead)
                    if (mark == '⬜') totals.others.add(lead)
                } else if (Number(deeds[id].stakes?.[me]) > 0) {
                    const ace = aceOf(db, deeds[id])?.member == me
                    mark = controllers[id] == me ? (ace ? '🟩' : '🟦') : (ace ? '🟪' : '⬜')
                }
            }
            if (mark) {
                cell.color = colors[mark]
                count(mark)
            }
        }
    }

    const n = key => number_with_commas(tally[key] ?? 0)
    const board = `**${number_with_commas(totals.raced)}** of **${plural(totals.all, 'challenge')}** raced`
    const grey = '-# Grey: raced · Dark: not raced yet'
    let lines = []
    if (show == 'mine') {
        const done = Object.values(tally).reduce((a, v) => a + v, 0)
        lines = [
            `<@${me}> has raced **${number_with_commas(done)}** of **${plural(totals.all, 'challenge')}** and holds the record on **${n('🟩')}**.`,
            totals.rival_shared ? `<@${rival}>, their rival, is faster on **${number_with_commas(totals.rival_ahead)}** of the **${number_with_commas(totals.rival_shared)}** both have raced.` : null,
            '',
            `🟩 Your record · ⬜ Raced${rival && rival != me ? ' · 🟥 Rival is faster' : ''}`,
            '-# Grey: raced by others · Dark: not raced yet'
        ]
    } else if (heats) {
        const single = number_with_commas(totals.single), busiest = plural(totals.busiest, views[show].unit)
        lines = [
            show == 'runs' ? `${board}, **${plural(totals.sum, 'run')}** in all.` : `${board}.`,
            !totals.raced ? null : show == 'runs' ? `**${single}** just once. The busiest has **${busiest}**.`
                : `**${single}** by just one player. The busiest has been raced by **${busiest}**.`,
            '',
            `-# Redder: more ${views[show].unit}s · Dark: not raced yet`
        ]
    } else if (frontier) {
        const { hourly, cap, rarity } = truguts.first_pot
        const open = Object.keys(sets).filter(set => sets[set].left).sort((a, b) => sets[a].left / setSize(a) - sets[b].left / setSize(b))
        const done = Object.keys(sets).filter(set => !sets[set].left)
        lines = [
            `${board}. Being first on one pays the pot, times how rare they're getting.`,
            `The pot is \`📀${number_with_commas(Math.round(pot / 10) * 10)}\`${pot < cap ? ` and grows \`📀${hourly}\` an hour until someone takes it.` : ', as high as it goes.'}`,
            '',
            ...done.map(set => `✅ **${setName(set)}**: all ${number_with_commas(setSize(set))} raced`),
            ...open.slice(0, 8).map(set => `**${Math.floor(100 * (1 - sets[set].left / setSize(set)))}%** ${setName(set)} · ${number_with_commas(sets[set].left)} left · \`📀${number_with_commas(sets[set].amount)}\``),
            open.length > 8 ? `-# And ${plural(open.length - 8, 'more set')}` : null,
            '',
            `-# Redder: pays more, up to ×${rarity} · Dark: already raced`
        ]
    } else if (show == 'syndicates') {
        lines = [
            `${board}, **${number_with_commas(totals.controlled)}** controlled by a syndicate.`,
            '',
            ...ranked.filter(member => tally[swatchOf(member)] && swatchOf(member) != '⬜').map(member => {
                const s = syndicateOf(db, member)
                return `${swatchOf(member)} ${s.emoji} **${s.name}**: ${n(swatchOf(member))}`
            }),
            totals.others.size ? `⬜ ${plural(totals.others.size, 'other syndicate')}: ${n('⬜')}` : null,
            grey
        ]
    } else {
        const s = syndicateOf(db, me)
        const invested = ['🟩', '🟦', '🟪', '⬜'].reduce((a, k) => a + (tally[k] ?? 0), 0)
        const control = (tally['🟩'] ?? 0) + (tally['🟦'] ?? 0)
        lines = invested ? [
            `${s.emoji} **${s.name}** has invested in **${plural(invested, 'challenge')}** here and controls **${number_with_commas(control)}**.`,
            '',
            `🟩 You control it and you're the Ace: **${n('🟩')}**`,
            `🟦 You control it: **${n('🟦')}**`,
            `🟪 You're the Ace: **${n('🟪')}**`,
            `⬜ You have a share: **${n('⬜')}**`,
            grey
        ] : [`${s.emoji} **${s.name}** hasn't invested in any of these challenges.`, grey]
    }

    return { cells, shown_tracks, shown_racers, laps, skips: shown_skips, nus, mirrors, backs, most, capped, scale: frontier ? truguts.first_pot.rarity : null, totals, tally, text: lines.filter(l => l !== null).join('\n') }
}

let font_load = null
const loadFont = () => font_load ??= Jimp.loadFont(Jimp.FONT_SANS_16_WHITE)
    .catch(error => { font_load = null; throw error })

// the racers' flags, named by racer index like the website's, at the two sizes the map uses
let flag_load = null
const loadFlags = () => flag_load ??= Promise.all(playable.map(async (r, i) => {
    const flag = await Jimp.read(path.join(__dirname, '../../resources/img/flags', `${i}.png`))
    return { large: flag.clone().resize(44, 34, Jimp.RESIZE_BICUBIC), small: flag.resize(28, 22, Jimp.RESIZE_BICUBIC) }
})).catch(error => { flag_load = null; throw error })

// writes straight to the bitmap: the whole board is 35,880 squares
function rect(image, x, y, w, h, color) {
    const { width, height, data } = image.bitmap
    for (let j = Math.max(0, y); j < Math.min(height, y + h); j++) {
        for (let i = Math.max(0, x); i < Math.min(width, x + w); i++) {
            data.writeUInt32BE(color, (j * width + i) * 4)
        }
    }
}

const code = thing => (thing.nickname?.[0] ?? thing.name).toUpperCase()

async function draw(map, { track, racer }) {
    const [font, flags] = await Promise.all([loadFont(), loadFlags()])
    const { cells, shown_tracks, shown_racers, laps, skips, nus, mirrors, backs } = map
    const variants = nus.flatMap(nu => mirrors.flatMap(mirror => backs.map(backwards => ({ nu, mirror, backwards }))))
    const idOf = (t, r, l, s, v) => [t, r, l, +v.nu, +v.mirror, +s, +v.backwards].join('_')
    const canvas = (w, h) => new Jimp(Math.max(w, 480), h, back)
    const text = (image, words, x, y, w, h, align = Jimp.HORIZONTAL_ALIGN_CENTER) =>
        image.print(font, x, y, { text: words, alignmentX: align, alignmentY: Jimp.VERTICAL_ALIGN_MIDDLE }, w, h)
    const right = Jimp.HORIZONTAL_ALIGN_RIGHT

    // the whole board: a block for each racer and track, laid out like the zoomed grid
    if (track === null && racer === null) {
        const cw = Math.floor(50 / (laps.length * skips.length)), ch = Math.floor(40 / variants.length)
        const bw = cw * laps.length * skips.length, bh = ch * variants.length
        const left = 56, top = 40, gap = 3
        const image = canvas(left + shown_racers.length * (bw + gap), top + shown_tracks.length * (bh + gap))
        shown_racers.forEach((r, i) => image.composite(flags[r].large, left + i * (bw + gap) + Math.floor((bw - 44) / 2), 2))
        shown_tracks.forEach((t, j) => {
            const y = top + j * (bh + gap)
            text(image, code(tracks[t]), 0, y, left - 8, bh, right)
            shown_racers.forEach((r, i) => laps.forEach((l, a) => skips.forEach((s, b) => variants.forEach((v, c) => {
                const cell = cells[idOf(t, r, l, s, v)]
                if (cell) rect(image, left + i * (bw + gap) + (a * skips.length + b) * cw, y + c * ch, cw, ch, cell.color)
            }))))
        })
        return image
    }

    // one racer on one track: big squares with the time in each
    if (track !== null && racer !== null) {
        const left = 260, top = 34, cw = 92, ch = 40, gap = 3
        const columns = laps.flatMap(l => skips.map(s => ({ l, s })))
        const image = canvas(left + columns.length * (cw + gap), top * (skips.length > 1 ? 2 : 1) + variants.length * (ch + gap))
        const head = top * (skips.length > 1 ? 2 : 1)
        laps.forEach((l, i) => text(image, plural(l, 'lap'), left + i * skips.length * (cw + gap), 0, skips.length * (cw + gap) - gap, top))
        if (skips.length > 1) columns.forEach(({ s }, i) => text(image, s ? 'Skips' : 'Full track', left + i * (cw + gap), top, cw, top))
        variants.forEach((v, j) => {
            const y = head + j * (ch + gap)
            const name = [v.nu ? 'No upgrades' : 'Upgrades', v.mirror ? 'Mirrored' : null, v.backwards ? 'Backwards' : null].filter(Boolean).join(', ')
            text(image, name, 0, y, left - 12, ch, right)
            columns.forEach(({ l, s }, i) => {
                const cell = cells[idOf(track, racer, l, s, v)]
                if (!cell) return
                const x = left + i * (cw + gap)
                rect(image, x, y, cw, ch, cell.color)
                const label = cell.label ?? (cell.time ? time_fix(cell.time) : null)
                if (label) {
                    // white type on a dark plate, readable over every color
                    const pw = cell.label?.length < 4 ? 32 : cw - 12
                    rect(image, x + (cw - pw) / 2, y + 9, pw, ch - 18, back)
                    text(image, label, x + (cw - pw) / 2, y + 9, pw, ch - 18)
                }
            })
        })
        return image
    }

    // one racer or one track: a row for each of the other, a column for each set of conditions
    const rows = racer !== null ? shown_tracks.map(t => ({ t, r: racer, name: tracks[t].name.replace('The Boonta Training', 'Boonta Training') }))
        : shown_racers.map(r => ({ t: track, r, name: playable[r].name }))
    const n = variants.length
    const cw = Math.max(Math.ceil(80 / n), Math.min(28, Math.floor(1000 / (n * laps.length * skips.length))))
    const flagged = track !== null
    const left = flagged ? 230 : 250, name_width = left - (flagged ? 46 : 12), gap = 6, wide = 18, rh = 24, tick = 20
    const group = n * cw
    const half = laps.length * (group + gap) - gap
    const ticks = [['No upgrades', 'nu'], ['Mirrored', 'mirror'], ['Backwards', 'backwards']].filter(([, key]) => variants.some(v => v[key]))
    const head = 28 * 2 + ticks.length * tick + 8
    const image = canvas(left + skips.length * (half + wide), head + rows.length * (rh + 2))
    ticks.forEach(([name], k) => text(image, name, 0, 56 + k * tick, left - 12, tick, right))
    rows.forEach((row, j) => {
        text(image, row.name, 0, head + j * (rh + 2), name_width, rh, right)
        if (flagged) image.composite(flags[row.r].small, left - 38, head + j * (rh + 2) + 1)
    })
    skips.forEach((s, a) => {
        const sx = left + a * (half + wide)
        text(image, s ? 'Skips' : 'Full track', sx, 0, half, 28)
        laps.forEach((l, b) => {
            const lx = sx + b * (group + gap)
            text(image, plural(l, 'lap'), lx, 28, group, 28)
            variants.forEach((v, c) => {
                const x = lx + c * cw
                ticks.forEach(([, key], k) => rect(image, x + 1, 56 + k * tick + 4, cw - 2, tick - 8, v[key] ? ink : unraced))
                rows.forEach((row, j) => {
                    const cell = cells[idOf(row.t, row.r, l, s, v)]
                    if (cell) rect(image, x + 1, head + j * (rh + 2), cw - 2, rh, cell.color)
                })
            })
        })
    })
    return image
}

// a heat map's key, along the bottom: a square for each count, or 24 steps if there are more
async function addKey(image, { most: top, capped, scale }, unit) {
    const most = scale ?? top
    const font = await loadFont()
    const { width, height } = image.bitmap
    const out = new Jimp(width, height + 40, back)
    image.bitmap.data.copy(out.bitmap.data) //same width, so the rows line up; composite() takes seconds here
    const steps = scale ? 24 : Math.min(most, 24), w = Math.floor(240 / steps), bar = steps * w
    const x = Math.floor((width - bar) / 2), y = height + 12
    for (let i = 0; i < steps; i++) rect(out, x + i * w, y, w, 18, heat(1 + (most - 1) * i / Math.max(1, steps - 1), most))
    const label = (words, lx, align) => out.print(font, lx, y, { text: words, alignmentX: align, alignmentY: Jimp.VERTICAL_ALIGN_MIDDLE }, 110, 18)
    label(scale ? 'x1' : plural(1, unit), x - 120, Jimp.HORIZONTAL_ALIGN_RIGHT)
    label(scale ? `x${scale}` : capped ? `${most}+ ${unit}s` : plural(most, unit), x + bar + 10, Jimp.HORIZONTAL_ALIGN_LEFT)
    return out
}

function menus({ show, track, racer, conditions, member_id }) {
    const menu = (suffix, placeholder, min, max) => new StringSelectMenuBuilder()
        .setCustomId(`challenge_random_map_${suffix}_${member_id}`)
        .setPlaceholder(placeholder)
        .setMinValues(min)
        .setMaxValues(max)
    const emoji = tag => ({ name: tag.trim().split(':')[1], id: tag.trim().split(':')[2].replace('>', '') })
    const show_menu = menu('show', 'Show', 1, 1).addOptions(Object.entries(views).map(([value, v]) => ({
        label: v.label, value, description: v.description, emoji: v.emoji, default: value == show
    })))
    const racer_menu = menu('racer', 'All Racers', 0, 1).addOptions(playable.map((r, i) => ({
        label: r.name, value: String(i), description: r.pod.substring(0, 50), emoji: emoji(r.flag), default: i === racer
    })))
    const track_menu = menu('track', 'All Tracks', 0, 1).addOptions(tracks.map((t, i) => ({
        label: t.name.replace('The Boonta Training Course', 'Boonta Training Course'), value: String(i),
        description: `${circuits[t.circuit].name} Circuit | Race ${t.cirnum} | ${planets[t.planet].name}`.substring(0, 50),
        emoji: emoji(planets[t.planet].emoji), default: i === track
    })))
    const filters = Object.entries(condition_options).filter(([, o]) => 'match' in o)
    const condition_menu = menu('conditions', 'All Conditions', 0, filters.length).addOptions(filters.map(([value, o]) => ({
        label: o.label, value, default: conditions.includes(value)
    })))
    return [show_menu, racer_menu, track_menu, condition_menu].map(m => new ActionRowBuilder().addComponents(m))
}

// Everything the message needs for one state of the menus
exports.mapMessage = async function ({ db, member_id, user_profile, show = 'mine', track = null, racer = null, conditions = [] } = {}) {
    const map = survey({ db, member_id, user_profile, show, track, racer, conditions })
    const embed = new EmbedBuilder()
        .setAuthor({ name: `Challenge Map · ${views[show].label}` })
        .setTitle([racer === null ? null : playable[racer].name, track === null ? null : tracks[track].name].filter(Boolean).join(' · ') || 'Every Challenge')
        .setColor('#ED4245')
        .setDescription(map.totals.all ? map.text : "This track doesn't have skips, so there's nothing to show. Try different conditions.")
    const files = []
    if (map.totals.all) {
        let image = await draw(map, { track, racer })
        if (map.most || map.scale) image = await addKey(image, map, views[show].unit)
        files.push(new AttachmentBuilder(await image.deflateLevel(3).getBufferAsync(Jimp.MIME_PNG), { name: 'map.png' }))
        embed.setImage('attachment://map.png')
    }
    return { map, message: { embeds: [embed], components: menus({ show, track, racer, conditions, member_id }), files, attachments: [] } }
}

exports.map = async function ({ interaction, args = [], db, member_id, user_profile }) {
    const [, , changed, owner] = args
    if (changed && owner != member_id) {
        await interaction.reply({ content: "This is someone else's map. Use `/challenge map` to open your own.", ephemeral: true })
        return
    }
    const pick = suffix => changed == suffix ? interaction.values : currentSelection(interaction, suffix)
    const index = (value, list) => value !== undefined && list[value] ? Number(value) : null
    const show = pick('show')[0]
    const state = {
        show: views[show] ? show : 'mine',
        racer: index(pick('racer')[0], playable),
        track: index(pick('track')[0], tracks),
        conditions: pick('conditions').filter(key => condition_options[key])
    }

    if (changed) await interaction.deferUpdate()
    else await interaction.deferReply()
    const { message } = await exports.mapMessage({ db, member_id, user_profile, ...state })
    await interaction.editReply(message)
}
