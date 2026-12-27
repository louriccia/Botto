
exports.about = {
    rchallenge: {
        name: "Random Challenge", emoji: "🎲", desc: "A random challenge is a randomly generated configuration of track, racer, and other conditions for you to race. For challenges that don't specify conditions, it is implied that you race forwards with upgrades, for 3-laps, using no skips. Specified conditions may include no upgrades, mirror mode, skips, backwards, and alternate lap counts. The odds of rolling a challenge that has one of these special conditions can be adjusted in your ⚙️ Settings. Private challenges must be completed in 15 minutes to earn full winnings. After 15 minutes, a private challenge is marked 💨 Abandoned and can be completed by anyone for half the original winnings."
    },
    swinnings: {
        name: "Submissions and Winnings", emoji: "⏱️", desc: "When you've finished the challenge and you're happy with your time, you can click the submit button and a modal should pop up. Submit your time in the same format as it appears in the results screen and you may add a small note as well. Truguts are awarded depending on how fast your submitted time is compared to the given goal times and how your winnings are set up. In addition to the goal time winnings, bonuses are available for beating other players' best times, beating your own time, rating challenges, daily streaks, and completing non-standard or long challenges. You'll also earn a random item the first time you complete any given challenge configuration -- replays of a track/racer/condition combo you've already played don't drop items. Racing the same challenge more than 3 times in 7 days is **<:JabbaSleep:850463205611667487> Played Out**: each run after that halves its winnings and racer XP, down to a tenth, unless you beat your best time. The Random Challenge of the Day is exempt.\n\n❄️ Being the **first to race** a challenge pays a bonus from a shared pot. It grows every hour until someone takes it, and it's multiplied up to 5× in sets of conditions that are nearly all raced. See what's left under **Firsts** in `/challenge map`."
    },
    reroll: {
        name: "Rerolls", emoji: "🔄", desc: "Once you have rolled a challenge, you will be locked out of starting a new one until 15 minutes has elapsed or you spend truguts to reroll the challenge. Rerolls are useful for avoiding difficult or tedious challenges. Rerolls are discounted if you already have a time submitted for the challenge or free if you are the current record holder."
    },
    settings: {
        name: "Settings", emoji: "⚙️", desc: "Settings has two tabs. Under Rolls, you can modify the odds that each special condition will be added to your challenges and load your Nav Computer. Under General is everything else. In order to be eligible for the non-standard bonus, any given odd must be less than or equal to 25%. Your winnings pattern which determines the share of truguts your submitted time will earn can be adjusted as well as the ability for other players to make predictions on your times."
    },
    nav: {
        name: "Nav Computer", emoji: "🧭", desc: "Buy charts in the shop to choose what kind of random challenges you roll, like ones you haven't raced or ones where someone has beaten your time. Load a chart and it applies to every roll until you change it. The Nav Computer Upgrade opens a second slot, and a challenge then has to match both charts.\n\nCharts follow your odds, which are on the same page: if skips are at 0%, no chart will roll skips. If nothing matches, Botto asks you to adjust your Nav Computer instead of rolling. Charts don't change random challenges of the day or multiplayer challenges."
    },
    predictions: {
        name: "Predictions", emoji: "🔮", desc: "While a private challenge is in progress, onlookers can guess what time the current challenger is going to get and submit a prediction by clicking 🔮. The closer a prediction is to the submitted time (without underbidding), the more truguts earned. You can disable predictions on your private challenges in your random challenge settings."
    },
    bribes: {
        name: "Bribes", emoji: "💰", desc: "If you slip a few truguts under the table, Botto will let you change the track and/or racer of any active challenge once. Press 💰 Bribe, stage your changes with the dropdowns, then press **Bribe** to apply them all at once -- nothing is charged until you do. Bribes are useful for finding achievement-specific challenges, bounties, or beating the awful RNG. Submitting a bribe will reset the 15 minute timer on private challenges. Completing the **Arrow Dynamics** collection also unlocks condition bribes (no upgrades, mirror, backwards, skips, and lap count) at the track-bribe price per change."
    },
    hints: {
        name: "Hints", emoji: "💡", desc: "Hints can be used to help figure out what challenges remain for specific achievements. There are 3 tiers of hints, ranging from giving a 1-part hint to a 3-part hint. The hints often apply to more than one track or racer, but if you're feeling lucky there's a chance that a 1-part hint is specific enough to guide you to the right challenge."
    },
    bounties: {
        name: "Bounties", emoji: "🎯", desc: "Bounties are a way to earn big truguts fast. Based on your bounty selection, you'll receive a number of leads for a randomly generated challenge. You have one hour to find this bounty by rolling and bribing to get to a challenge that fits the description of the bounty's track and racer. You'll receive the bounty bonus only when you complete the challenge marked **:dart: Challenge Bounty**. Bounties are only available for private challenges."
    },
    sponsorships: {
        name: "Sponsorships", emoji: "📢", desc: "• Once you've raced a challenge, press 📢 Sponsor on its card to invest any amount from 📀1,000 in it. What you invest is spent for good, and the biggest investor controls the challenge.\n• A challenge's investors split 10% of what other racers win on it, by how much each invested. The fastest investor is the Ace ⏱️ and takes a fifth of that off the top. Whoever invested the most controls the challenge. Rerolling a sponsored challenge is always free to its investors, and they split what anyone else pays to reroll it. \n• The Ace's time is the one to beat: racers who beat it get a bonus, once each.\n• If your syndicate controls a challenge, you can give it a title, and hold its 🎉 Grand Opening from the shop: it's open to everyone for 24 hours, with a bonus for racers if you pay for one. One a day.\n• See what yours earn with `/syndicates`."
    },
    achievements: {
        name: "Achievements", emoji: "🏆", desc: "Who doesn't want to earn achievements? There are achievements for just about any type of challenge. In your challenge description, you will see if a challenge counts toward any achievements which is a good thing to know before considering any rerolls or bribes. Special achievement roles are automatically awarded to applicable players in the Star Wars Episode I: Racer Discord."
    },
    multiplayer: {
        name: "Multiplayer Challenges", emoji: "🏁", desc: "When a player is in the Multiplayer Lobby voice channel and rolls a challenge, a full track/max upgrade challenge will appear. Like a private challenge, a multiplayer challenge is available to anyone to complete once within 15 minutes."
    },
    rcotd: {
        name: "Random Challenge of the Day", emoji: "🎲", desc: "Every day at 12am ET, a new random challenge is rolled in #bottos-junkyard. This challenge is available to anyone to complete once for 24 hours."
    },
    dbounty: {
        name: "Daily Bounty", emoji: "🎯", desc: "Every day at 12pm ET, a new random challenge bounty is started in #bottos-junkyard. This bounty has a random number of hints and a randomly generated bonus. The first player to find this challenge will earn a large trugut bonus upon completing the challenge. This bounty is available for 24 hrs.}"
    }
}