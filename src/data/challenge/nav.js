// The Nav Computer's charts, cheapest first. A loaded chart narrows what a random challenge can be;
// what each one matches is in interactions/challenge/nav.js. `legacy` is the level of the old,
// never-released Nav Computer that a chart replaces: anyone who bought that level owns the chart.
exports.charts = {
    crowd: { label: 'Crowd Favorites', emoji: '🎪', price: 100000000, description: 'Roll challenges that many racers have raced' },
    liked: { label: 'Well Liked', emoji: '👍', price: 100000000, description: "Roll challenges with more likes than dislikes" },
    throwback: { label: 'Throwback', emoji: '📅', price: 100000000, description: "Roll challenges that were once a Challenge of the Day" },
    marathon: { label: 'Marathon', emoji: '🛣️', price: 100000000, description: "Roll challenges that take over 5 minutes" },
    new: { label: 'New to Me', emoji: '🆕', price: 250000000, description: "Roll challenges you haven't raced yet", legacy: 2 },
    rematch: { label: 'Rematch', emoji: '🥊', price: 250000000, description: 'Roll challenges where someone has beaten your time' },
    medal: { label: 'Medal Hunt', emoji: '🏅', price: 250000000, description: "Roll challenges where you're short of a medal you pick" },
    rivalry: { label: 'Rivalry', emoji: '⚔️', price: 250000000, description: "Roll challenges your rival has raced" },
    takeover: { label: 'Hostile Takeover', emoji: '🏴', price: 500000000, description: 'Roll challenges another syndicate controls' },
    trophy: { label: 'Trophy Case', emoji: '🏆', price: 500000000, description: "Roll challenges that count toward achievements you're missing", legacy: 1 },
    rookie: { label: 'Rookie Season', emoji: '🐣', price: 500000000, description: "Roll challenges with your lowest-level racer" },
    sprint: { label: 'Sprint', emoji: '⚡', price: 500000000, description: "Roll challenges that take under a minute" },
    uncharted: { label: 'Uncharted', emoji: '❄️', price: 1000000000, description: 'Roll challenges nobody has raced yet', legacy: 3 },
    scavenger: { label: 'Scavenger', emoji: '🧰', price: 1000000000, description: "Roll challenges that can drop an item for the collection you're closest to finishing" },
    beam: { label: 'Tractor Beam', emoji: '🧲', price: 2500000000, description: 'Roll challenges with one racer or on one track, your pick' }
}

// The upgrade that opens slot 2. Sold beside the charts, and stored with them
exports.upgrade = { label: 'Nav Computer Upgrade', emoji: '⬆️', price: 1000000000, description: 'Opens slot 2, so two charts work together' }

//how long a race has to be for Marathon, and how short for Sprint, in seconds
exports.marathon_time = 300
exports.sprint_time = 60

exports.crowd_size = 6 //how many players must have raced a challenge for Crowd Favorites

exports.medals = ['Diamond', 'Platinum', 'Gold', 'Silver', 'Bronze'] //in goal time order
