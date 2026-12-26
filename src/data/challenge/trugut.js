exports.truguts = {
    starter: 400,
    mp: 100,
    non_standard: 200,
    beat_opponent: 150,
    personal_best: 500,
    first: 200, //the daily and monthly; everything else pays from first_pot
    //the first run of a challenge pays the pot, which grows by the hour until someone takes it, times how
    //rare unraced challenges are in its set, up to `rarity` (interactions/challenge/firsts.js)
    first_pot: { base: 500, hourly: 100, cap: 5000, rarity: 5, launch: Date.parse('2026-12-26T22:07:00Z') },
    rated: 50,
    bribe_track: 5000,
    bribe_racer: 5000,
    hint: {
        basic: 100,
        standard: 500,
        deluxe: 1200
    },
    reroll: 1200,
    reroll_discount: 600,
    bonus: {
        basic: 20000,
        standard: 10000,
        deluxe: 5000
    },
    sponsor: {
        "5": 50000,
        "10": 100000,
        "20": 200000
    },
    long: 200,
    extra_long: 400,
    prediction_max: 500,
    day_streak: 25,
    challenge_streak: 10,
    beat_sponsor: 1200,
    sponsor_rent: 0.10, //share of a player's winnings paid to the setup's investors
    sponsor_ace: 0.20, //the fastest investor's part of that, off the top; the rest splits by what each invested
    invest_min: 1000, //the smallest investment in a challenge
    invest_launch: Date.parse('2026-12-24T03:24:00Z'), //only races from here on open a challenge to investing
    mess_cut: 0.10, //Sorry About the Mess: this much of a rival's investment, times your share before it
    sponsor_level: 5, //player level at which a player starts paying sponsor rent
    abandoned: 0.5,
    shuffle: 1200,
    lotto: 200,
    sabotage: 15000,
    rival: 500,
    //racing one challenge over and over: the first `free` runs in any `days` pay in full, then winnings
    //and racer XP are multiplied by `step` for each run after, down to `floor`. Only races from
    //`launch` on count
    wear: { days: 7, free: 3, step: 0.5, floor: 0.1, launch: Date.parse('2026-12-26T22:07:00Z') },
    bet_house_fee: 0.05
}