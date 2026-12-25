

exports.flavormap = {
    quote: {
        label: 'Quote',
        emoji: '<:quotes:1211508813824524380>',
        placeholder: '(if desired, type $player to insert the name of the player)'
    },
    tip: {
        label: 'Game Tip',
        emoji: '💡',
        placeholder: 'write a gameplay tip to help players race better'
    },
    fact: {
        label: 'Fun Fact',
        emoji: '💬',
        placeholder: 'write a fun fact about the game or movie'
    },
}

exports.settings_default = {
    winnings: 1,
    skips: 25,
    no_upgrades: 15,
    non_3_lap: 5,
    mirror_mode: 5,
    backwards: 5,
    predictions: true,
    flavor: true,
    timediff: false,
    item: true,
    level: true,
    achievements: true
}

exports.winnings_map = [
    { name: "Fair", text: "<:diamond:1136554333723435068> 36%\n<:platinum:1136554336705597510> 32%\n<:gold:1136554335426318406> 27%\n<:silver:1136554338895011850> 5%\n<:bronze:1136554332586786879> 0%" },
    { name: "Skilled", text: "<:diamond:1136554333723435068> 55%\n<:platinum:1136554336705597510> 27%\n<:gold:1136554335426318406> 14%\n<:silver:1136554338895011850> 5%\n<:bronze:1136554332586786879> 0%" },
    { name: "Winner Takes All", text: "<:diamond:1136554333723435068> 100%\n<:platinum:1136554336705597510> 0%\n<:gold:1136554335426318406> 0%\n<:silver:1136554338895011850> 0%\n<:bronze:1136554332586786879> 0%" }
]

// Every option in the leaderboard's Conditions select, shared with the challenge map. Keys sharing a `group` are alternatives:
// picking none of a group means "either" rather than "nothing matches". The
// nu, skips, mirror, backwards and laps groups describe the run itself; the rest
// (My Runs Only, Has Proof) just narrow the leaderboard and are handled on their own there.
exports.condition_options = {
    mu: { label: "Upgrades", group: "nu", match: false },
    nu: { label: "No Upgrades", group: "nu", match: true },
    ft: { label: "Full Track", group: "skips", match: false },
    skips: { label: "Skips", group: "skips", match: true },
    unmirr: { label: "Unmirrored", group: "mirror", match: false },
    mirr: { label: "Mirrored", group: "mirror", match: true },
    fwd: { label: "Forward", group: "backwards", match: false },
    bwd: { label: "Backwards", group: "backwards", match: true },
    lap1: { label: "1-Lap", group: "laps", match: 1 },
    lap2: { label: "2-Laps", group: "laps", match: 2 },
    lap3: { label: "3-Laps", group: "laps", match: 3 },
    lap4: { label: "4-Laps", group: "laps", match: 4 },
    lap5: { label: "5-Laps", group: "laps", match: 5 },
    proof: { label: "Has Proof", group: "proof" },
    user: { label: "My Runs Only", group: "user" }
}
