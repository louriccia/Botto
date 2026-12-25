// Day streaks: races with less than 36 hours between them. A missed day can be bridged, by a Grand
// Opening that repairs a broken streak or by a shield (docs/sponsorship.md §5.4). Bridges are kept at
// users/{key}/random/streak_bridges as { from, to, made, challenge, kind }: that time neither breaks a
// streak nor counts toward its days. Streaks are always worked out from the times and the bridges.

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const WINDOW = 36 * HOUR
const REPAIR_WITHIN = 30 * DAY //a streak can be repaired for this long after it broke
const REPAIR_EVERY = 30 * DAY

//how much of from..to is bridged; bridges can overlap
const bridged = (from, to, bridges) => {
    let total = 0, reached = from
    bridges.slice().sort((a, b) => a.from - b.from).forEach(b => {
        const start = Math.max(reached, b.from), end = Math.min(to, b.to)
        if (end > start) {
            total += end - start
            reached = end
        }
    })
    return total
}

//every streak in these race dates, oldest first
const streakRuns = (dates, bridges = []) => {
    const runs = []
    dates.map(Number).filter(Number.isFinite).sort((a, b) => a - b).forEach(date => {
        const run = runs.at(-1)
        if (run && date - run.end - bridged(run.end, date, bridges) < WINDOW) {
            run.end = date
        } else {
            runs.push({ start: date, end: date })
        }
    })
    return runs.map(r => ({ ...r, days: Math.floor((r.end - r.start - bridged(r.start, r.end, bridges)) / DAY) }))
}
exports.streakRuns = streakRuns

//a player's bridges; with a challenge, the ones that counted when it was raced, so that a later
//repair doesn't change what an older receipt says was paid
exports.streakBridges = function (user_profile, current_challenge) {
    return Object.values(user_profile?.streak_bridges ?? {})
        .filter(b => !current_challenge || b.challenge == current_challenge.message || b.made <= current_challenge.created)
}

//What a race does to its racer's streak. `dates` are their other races and `saver` is whether it was a
//Grand Opening with Streak saver. Returns the bridges it adds, whether they hold a shield afterwards,
//the streak they're on, and for a saver what they got: 'repaired', 'shield', or 'held' if they
//already had a shield and nothing could be repaired.
exports.raceStreak = function ({ dates, date, user_profile, challenge, saver, now = Date.now() } = {}) {
    const others = dates.filter(d => d !== date)
    const existing = exports.streakBridges(user_profile)
    const added = []
    const bridges = () => [...existing, ...added]
    let shield = !!user_profile?.streak_shield
    let outcome = null

    //a shield covers one missed day, if there's a streak to keep
    const before = streakRuns(others, existing).at(-1)
    if (shield && before?.days && date > before.end) {
        const gap = date - before.end - bridged(before.end, date, existing)
        if (gap >= WINDOW && gap < WINDOW + DAY) {
            added.push({ from: before.end, to: before.end + DAY, made: now, challenge, kind: 'shield' })
            shield = false
        }
    }

    if (saver) {
        const runs = streakRuns([...others, date], bridges())
        const repaired_lately = existing.some(b => b.kind == 'repair' && b.made > now - REPAIR_EVERY)
        //the latest streak before this one, past any one-off races in between
        const lost = repaired_lately ? null : runs.slice(0, -1).reverse().find(r => r.days >= 1)
        if (lost && lost.end + WINDOW > now - REPAIR_WITHIN) {
            added.push({ from: lost.end, to: runs.at(-1).start, made: now, challenge, kind: 'repair' })
            outcome = 'repaired'
        } else {
            outcome = shield ? 'held' : 'shield'
            shield = true
        }
    }
    return { added, shield, outcome, run: streakRuns([...others, date], bridges()).at(-1) }
}
