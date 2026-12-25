# Sponsorship — Game Design

> *"Everything in Mos Espa has an owner. The trick is being the one who collects."*

One system for everything sponsors do in the random challenge system. Today there are two
unrelated features — challenge sponsorships (live) and player sponsorships (disabled) — and both
were built to pay sponsors truguts that nobody paid in. This replaces them with **syndicates**
that invest in **deeds** to exact challenge setups and sign **racers** to contracts, where every
trugut a sponsor earns is one somebody else spent.

**Status: stages 0 and 1 shipped 2026-09-27 (PRs #45, #46); stage 2 shipped 2026-12-12 (PR #47); stage 3a shipped 2026-12-23 (PR #49); stage 3b shipped 2026-12-23 (PR #50); stages 3c and 3d shipped 2026-12-24.**
Everything past stage 3d (§13) is plan. Every number is a starting value, not a measurement; the ones most likely to move are
called out where they appear.

---

## 1. The problem

### 1.1 Challenge sponsorships print truguts

Before stage 0, `submit.js` paid each sponsor `total_revenue × take` **on top of** what the player
earned. Nobody was charged for it:

- `take` stacked: every sponsorship of the same setup added `sponsor_cut` (20%) in `getSponsors`,
  and *Sorry About the Mess* doubled it. Five sponsorships with the effect paid out 200% of the
  challenge's revenue, all of it new money.
- `total_revenue` included prediction payouts, so sponsors took a cut of other people's bets.
- Sponsorships never expire. A one-off `2,200`–`5,500` purchase (`circuits[n].sponsor`) earned on
  that setup forever.
- `reroll.js` paid the **full** reroll cost to **every** sponsor. One sponsor was a transfer; two
  or more was money printing.
- The sponsor typed their own sponsor time, and beating it pays `+1,200` from the house — so a
  deliberately slow one minted `1,200` for every racer.

### 1.2 Player sponsorships printed truguts too

The disabled `sponsorplayer` paid the sponsor `take%` of a player's revenue on top of it, the same
bug. It's commented out in `submit.js` and the shop, but `users/*/random/sponsors` still holds the
records.

### 1.3 What the live data shows

Read from Firebase on 2026-09-27:

- **300 challenge sponsorships** on 280 setups, from 11 accounts; 20 setups sponsored twice. About
  📀1.19M was spent on them in all.
- **They paid out 📀20.19B**, all of it minted — about 17,000× what was spent. One account took 40%.
- **Player sponsorships paid out 📀507.68B** before they were retired — 25× more. Together, sponsors
  minted 📀528B, about 4.9% of every trugut in circulation.
- **Bribed challenges pay the sponsors of the setup they were rolled on.** A challenge's saved
  sponsors list is set at the roll; a bribe that changes the setup leaves it in place, and payouts
  read it. Since player sponsorships were retired on 2026-07-27, 📀3.67B went this way — 41 payouts,
  every one on a bribed challenge — against 📀3.20B to the sponsors of the setups actually raced.
  (It first looked like player sponsorships were still paying; they aren't.) The card keeps the old
  setup's title and sponsor time too, so `beat_sponsor` is paid against the wrong time.
- **Racers land on a setup that's already sponsored 6.2% of the time**, and on those runs the old
  code paid sponsors 27% on top of what the racers earned.
- **Most racing on sponsored setups is by the setup's own sponsor.** Run over the last 90 days of
  live challenges, stage 0 charges 📀0.09B of rent where the old code paid 📀24.49B: sponsoring has
  mostly been a way to multiply your own winnings.
- **The economy's scale:** the median payout per run over the last 90 days is 📀40.1M (15 active
  racers); the median balance is 📀120k, and one account holds 92.9% of the 📀10.76 trillion in
  circulation. Flat amounts in this design — the 📀1,000 minimum, `beat_sponsor`'s 📀1,200 — are rounding errors to active racers and real money to everyone else.
  **They stay flat by design:** investment is uncapped, so what a setup costs to hold scales with
  what the rich put into it. The minimum is just the door.
- **Data problems:** sponsorship records carry stale names (key by member id, never name); one
  stored a Discord id as a number, which rounded it to an id that matches no account; and 155
  payouts landed on challenges whose saved `sponsors` list was empty, because that list is rebuilt
  at render. Migration has to work from the sponsorship records.

### 1.4 Everything that's missing

- No way to choose what you sponsor — the shop rolls a random setup and that's it.
- No identity: no sponsor name, no ledger of what you hold or what it earned.
- No way to accept, refuse, negotiate or end a sponsorship.
- No way to settle co-sponsors of one setup, or outbid them.

---

## 2. Two bodies: racers and syndicates

- **A racer** races. Times, XP, challenge winnings, contracts.
- **A syndicate** sponsors. A name, an emoji, a motto, **stakes in deeds**, and a **roster** of
  racers: its founder plus everyone it has signed.

Every player is a racer; any player can also found one syndicate. **Only syndicates invest, and
only syndicates collect rent. Contracts only ever bind racers.** So a player can race for someone
else's syndicate and run their own at the same time; the conflict of interest that creates is
handled in §9.9.

Rolling a random challenge is rolling the dice. Racing a setup is what lets your syndicate invest
in it. Landing on one somebody else has invested in means paying them rent.

---

## 3. The rule

**Sponsors are paid in truguts that already exist. Nothing is minted.**

| Flow | From → to | Effect on the economy |
|---|---|---|
| Investing in a deed (§5.1) | syndicate → nobody | sink |
| Grand Opening trugut pot (§5.4) | syndicate → racers | transfer (refunded if nobody races) |
| Grand Opening XP or item boost fee (§5.4) | syndicate → nobody | sink (set above what the boost pays out) |
| Training Program charge (§9.6) | syndicate → nobody | sink |
| Interest on contract debt (§9.3, proposed) | racer → nobody | sink |
| Rent (§6) | racer's winnings → the deed's investing syndicates | transfer |
| *Sorry About the Mess* cut (§8) | part of a new investment → existing holders | transfer (shrinks that investment's sink) |
| Contract fee, take, shortfall repayment (§9) | between syndicate and racer | transfer |
| Reroll cost on a deed with investors (§6.6) | racer → investors | transfer (the cost was a sink before) |

The one exception is the house bonus for beating a sponsor time (`beat_sponsor`, `+1,200`). It pays
the racer, not the sponsor, and stays — but only against a real time: the Ace's (§5.3), once per
racer per deed.

Any payout goes through `splitByWeight` or an equivalent that guarantees the shares add up to the
amount taken.

---

## 4. The board

### 4.1 What a deed is

A deed is **one exact single-track setup** — exactly what `matchingChallenge` compares:

```
track · racer · laps · nu · mirror · skips · backwards
```

| Axis | Values |
|---|---|
| Racer | 23 |
| Track, with its skips options | 39 (14 tracks with and without skips, 11 without only) |
| Laps | 5 |
| Upgrades, Mirror, Backwards | on / off each |

**23 × 39 × 5 × 2 × 2 × 2 = 35,880 deeds.** Multi-track challenges (Challenge of the Month) can't
be sponsored.

Deed id, used as the Firebase key: `{track}_{racer}_{laps}_{nu}_{mirror}_{skips}_{backwards}`,
e.g. `5_12_3_0_1_0_0`. Every existing entry in `challenge/sponsorships` is already a deed.

### 4.2 How often each deed lands

Racer and track are uniform (1/575 per pair). Conditions follow the roller's odds; with
`settings_default` — skips 25% (tracks that have them), no upgrades 15%, non-3-lap 5%, mirror 5%,
backwards 5% — the most common deed (3 laps, upgrades on, not mirrored, forwards) lands about
**once in 790 rolls**, and the rarest about **once in 490 million**. Players who change their own
odds move this a lot, which is what makes the board more than a fixed table.

---

## 5. Investing

### 5.1 Stakes and control

**A deed's rent is split by how much each investing syndicate has put in, out of everything
invested in it.**

> Your syndicate invests 📀10k in a deed: it gets 100% of the rent. Hutt & Sons invests 📀20k: the
> deed now holds 📀30k, so Hutt & Sons gets 67% and you get 33%.

- **Investments are sunk** — destroyed, never refunded or withdrawn. Otherwise a rich syndicate
  could park huge amounts on the best deeds, collect rent risk-free, and pull out when it liked.
- **Minimum 📀1,000 per investment**, first or not.
- **Control:** the syndicate that has invested the most. It sets the title on the deed's cards,
  is the only one that can Grand Open it (§5.4), and counts the deed toward its Garages (§6.3). Ties go to the
  faster time, then to whoever reached that amount first.
- **Every deed levels itself out.** Rent is a fixed share of racers' winnings, so every trugut
  invested lowers everyone's return. Popular deeds attract money until they pay no better than
  anything else. Nobody sets prices.
- **Hoarding is impossible.** Any syndicate that races a deed can dilute its investors.

**Whale risk, and the fallback.** A linear split lets the richest syndicate take most of any deed
it reaches. Having to race a deed first (§5.2) is the limit on how fast it reaches them. If that's
not enough, weight stakes by `sqrt(invested)` — 10k against 20k then splits 41/59. Start linear.

### 5.2 You have to race a deed to sponsor it

A syndicate can make its first investment in a deed once **one of its racers** — its founder, or a
racer under contract — has submitted a time on that exact deed. Topping up a deed it already holds
works any time.

- **The 📢 Sponsor button** shows on a challenge card once you've submitted a time on it, for your
  own syndicate and for every syndicate you're signed to, and on the deed's page in
  `/syndicates name:` for any deed your racers have raced.
- **Only times submitted after investing launches count.** Otherwise veterans would open with
  access to thousands of deeds on day one.
- **Signing racers widens a syndicate's reach.** Every deed a signed racer races during their
  contract opens to their sponsor. A whale can reach far more deeds that way — but only by paying
  real contracts, which is money moving to active racers. When a contract ends, the syndicate keeps
  its stakes and can still top them up.
- **The Challenge of the Day** works the same way: race it, and your syndicates can invest in it.
  The daily itself pays no rent (§6.4).
- **Bribed challenges count like any other.** Bribing is how a racer aims at a deed; heat is what
  that costs, and the deed still has to be raced.
- **No cooldown, no limit on amount.** Racing is the limit.

**Why a race and not a cooldown.** Today's one-sponsorship-per-23-hours rule throttled a faucet:
each sponsorship minted forever, so the clock capped how fast the leak grew. With sunk investments
and transferred rent, that job is gone. What's left is fishing — free rerolls let a player roll as
fast as they can click — and a clock would stop a whale only by punishing everyone else equally.
**A submitted time ties the limit to play:** each entry costs a real race. It fits the fiction —
you know what you're buying — and it means every investing syndicate has a racer's time on record
for the Ace. Times are on the honor system (§10).

### 5.3 The Ace

Every investing syndicate got in through a racer's time, so a deed's investors can be ranked by
time as well as by money:

- **Controller:** the syndicate that has invested the most. Money.
- **Ace:** the investing syndicate whose racer has the fastest time. Skill.

**The Ace takes 20% of the deed's rent off the top;** the other 80% is split by stake, the Ace's
included. It's carved out of the same rent, so racers pay nothing extra.

> Hutt & Sons has 📀90k in a deed; your syndicate has 📀10k, and your time is the fastest. Racers
> pay 📀1,000 of rent: you get 📀200 as Ace plus 📀80 as a 10% investor, Hutt & Sons gets 📀720.
> Without the Ace you'd get 📀100.

- **A syndicate's times** are its founder's and those of every racer it has under contract, for
  the term (with one exception, §9.9).
- **Skill counters money.** Buying control doesn't buy the Ace — but signing fast racers can.
- **The Ace changes** whenever an investing syndicate's racer posts a faster time. Nothing is posted about it.
- **The Ace's time is the deed's sponsor time.** Racers chase the fastest time among the
  investors; beating it pays `beat_sponsor` once per racer per deed. The typed *Custom Time* field
  goes away. No time among the investors means no sponsor time.

### 5.4 Grand Openings

The existing *Sponsor Challenge* shop item becomes **Grand Opening**: a syndicate publishes one of
the challenges it controls as an open challenge — pinned, open 24 hours, with its title and the
Ace's time, as today's publish flow does. Only the controller can open one; every investor still
earns their cut from the traffic.

**Two dropdowns, then it's open:**
1. **Which challenge** — of your syndicate's 25 most recently invested-in challenges, the ones it
   controls, newest investment first.
2. **Which bonus** — one option per bonus, each with a fixed one-time fee charged when it opens.
   One bonus per opening; no combining.

| Option | What each racer gets | Fee, and where it goes |
|---|---|---|
| **No bonus** | the challenge, open to everyone | free |
| 🎁 **Item boost** | an item drop one rarity up, even if they've raced this challenge before | 📀25,000, destroyed |
| ⭐ **XP boost** | double racer XP, so up to 5 extra | 📀50,000, destroyed |
| 📀 **Trugut pot** | an even share of the pot, paid when it closes | 📀100k, 📀1M, 📀10M, 📀100M or 📀1B — a transfer; refunded if nobody else races |
| 🛡️ **Streak saver** | their broken day streak back, or a shield for their next missed day | 📀25,000, destroyed |
| 🎯 **Ace bounty** | an even share of the bounty if they beat the Ace's time, paid when it closes | 📀100k, 📀1M or 📀10M — a transfer; refunded if nobody beats it |

**Streak saver.** It's for racers who have drifted away: a personal reason to come back, which costs
the economy little (a day streak pays 📀25 a day before multipliers).
- **Repair:** the racer's latest streak of a day or more comes back if it broke in the last 30 days.
  The missed days don't count toward it. Once per racer every 30 days.
- **Shield:** anyone with nothing to repair gets a 🛡️ instead. It's spent by itself the next time they
  miss one day, and kept if they miss more. They hold one at most.
- Bridged gaps are kept at `users/{key}/random/streak_bridges`; the payout and the profile both work
  streaks out from the times and those (`src/interactions/challenge/streaks.js`). An old receipt
  ignores later repairs.

**Ace bounty.** Pots reward turning up; this rewards speed.
- **The target is the Ace's time when it opens**, saved on the challenge, so it doesn't move when a
  faster investor posts a time. With no Ace there's no bounty, and nothing is charged.
- Times are read when it closes, so a racer can keep improving until then. A tie doesn't win.
- A sponsor with a slow time makes it easy to win, but it's their own money.

The bonus is on the card (`🎉 Grand Opening · 📀10M pot`) and on each racer's receipt. The numbers
come from the 2026-12-23 audit below.

**Rules that keep it balanced:**
- **The opener doesn't get its own bonus.** No share of the pot, no boosted drop or XP. Otherwise an
  XP boost on your own best racer could return several times its fee, every day.
- **One opening per syndicate per day** — the 23-hour limit *Sponsor Challenge* already has. Openings
  are free, and only 8 people raced in the last 90 days; more at once would split the same few racers
  and bury the channel in pins.
- **One bonus per racer per opening.** Editing a time doesn't pay again.
- **The pot is outside the cut.** The investors' 10% is taken from what the racer won on the
  challenge, not from their share of the pot, so a sponsor can't take back a slice of its own bonus.
- **Moving truguts is fine.** A pot can pay friends or alts; that's the sponsor's own money.

**What a boost creates against its fee.** Open challenges drew a median of 1 racer and at most 3 over
the last year; the daily's 90th percentile is 3–4. At 3 racers besides the opener:

| Boost | Worth per racer | At 3 racers | Fee |
|---|---|---|---|
| Item | about 📀3,000 at full item value (📀1,350 for a normal drop) | 📀9,000 | 📀25,000 |
| XP | 📀2,700 median, 📀14,300 at the 90th percentile | 📀8,000–43,000 | 📀50,000 |

The exception is a racer far past level 25: rewards keep growing, and 5 XP on the highest-level racer
in the game is worth about 📀300,000. Its owner makes over a thousand times that per run, so it
doesn't matter to the economy.

**What an opening earns.** Payouts per run fall into two groups, so the return depends on who shows up:

| Racer | Median payout per run | The investors' 10% |
|---|---|---|
| The two busiest racers | 📀258M and 📀466M | 📀26M–47M |
| One more with a full Trugut Cloner | 📀11M | 📀1.1M |
| Everyone else | 📀540–19,100 | 📀50–1,900 |

- One visit from a top racer pays for either boost hundreds of times over.
- A pot never pays for itself on newer racers alone: 📀100k spent brings back a few thousand at most.
  There it's a gift that gets people racing. Up to 📀10M, one top racer wins it back; 📀100M takes
  exceptional runs, and 📀1B is pure prestige.
- So the boosts are the shrewd choice and the pots are the generous one. XP and items are also the
  only bonuses worth a top racer's time below 📀100M.
- **The tension:** everyone who races a Grand Opening can then invest in it (§5.2). A popular
  opening draws rivals — and pays a holder with *Sorry About the Mess* when they buy in (§8).
- For a sponsor's signed racers, an opening is also a training camp (§9.6).

### 5.5 Takeover posts

When control of a challenge changes hands, the bot posts one short line in #bottos-junkyard: *"Hutt & Sons
took control of Anakin on Boonta Training from Pod Pals with a 📀20,000 investment"*. No DMs, no pings, and
nothing for investments that don't change control or for a new Ace.

---

## 6. Rent

### 6.1 Money buys share, Garages buy rate

**How much is invested in a deed never changes what racers pay on it.** Investment only decides the
split. The rate depends on one thing: the Garage its controller has built (§6.3). A whale pouring
📀10M into one deed takes the rent from the deed's other investors; racers don't notice.

### 6.2 Base rent — shipped in stage 0

When someone submits to a challenge on a deed with investors, the investors split **10% of what the
racer keeps** (`sponsor_rent`), after any sabotage cut and before anything else. It's deducted on
the receipt one line per syndicate — `-📀X 📢 Hutt & Sons (10%)` — and the total is saved at
`earnings/{member}/rent`, so re-rendered receipts show what was charged. Prediction payouts aren't part of rent.

### 6.3 Garages (the Monopoly part)

A deed's **Garage** is the other deeds with the same racer and track — its other condition
variants: 40 in all, or 80 on a track with skips.

```
rent = 10% + 0.375% × (other deeds in the Garage the controller also controls)      capped at 25%
```

| Controller also controls | Rent |
|---|---|
| Nothing else | 10.0% |
| 4 other variants | 11.5% |
| 20 other variants | 17.5% |
| All 40 (the **Full Garage**) | 24.6% |
| 40 or more on a track with skips | 25.0% (cap) |

A **Full Garage** also makes that syndicate the pair's named sponsor on its cards. Every step is
small, so rent never jumps, and a player can work it out in their head. Rare variants are the hard
part of a Full Garage: they have to be raced to be invested in (§5.2).

### 6.4 Limits and exemptions

- **25% of a payout, per deed.** For comparison, sabotage takes 50%.
- **The rate is shown on the card** when it's rolled (`Controlled by 📢 Hutt & Sons (15%)`), before
  the racer commits.
- **No rent on the Challenge of the Day.** Most of the server races it; whoever held its deed would
  collect from everyone.
- **No rent below player level 5** (`sponsor_level`). A new player's first brush with sponsorship
  shouldn't be a bill. Level 5 is 230 racer XP in total — about 10 per podracer, roughly 80–115
  challenges.
- **A racer never pays their own syndicate's share,** and a signed racer never pays their sponsor's
  (Team rate, §9.6).

### 6.5 Keeping the bite honest

- **Taking one deed breaks a Garage.** When control of a deed changes hands, every other deed in
  the old controller's Garage drops a step. Racers annoyed by a high-rent Garage can fight it: race
  one of its deeds and out-invest its controller.
- **Minority investors ride along** at the controller's rate, which draws money to strong Garages
  — and that money can flip control.
- **An economy-wide measure:** rent paid ÷ everything racers kept, reported by the stage 1 audit
  and tracked from then on. With no limit on how many deeds a syndicate holds, most deeds that get
  raced will soon have an investor, so **rent on most rolls is the intended state and about 10% is
  the intended bite** — enough to notice, not enough to hurt. The measure is there to catch Garages
  pushing it much above that; if they do, lower the step, not the base.

### 6.6 Rerolls — shipped in stage 0

Rerolling a challenge on a deed with investors pays the reroll cost to them, split by stake,
instead of the full cost to each. A racer whose own syndicate has invested in the deed rerolls it
free.

---

## 7. The syndicate

- **Separate from its founder's racer**, one per player. Its roster is its founder plus everyone
  under contract. It can't sign its own founder.
- **Starting one:** free, from ⚙️ in `/syndicates` or the first time you invest. Name (≤32 characters, unique),
  emoji, motto (≤100). Stored at `users/{key}/random/syndicate`.
- **Wallet:** spends and earns from its founder's trugut balance.
- **Ledger:** every deed and contract, with lifetime invested and earned and 30-day earnings,
  appended to `challenge/deeds/{id}/ledger` and `challenge/contracts/{id}/ledger`.
- **`/syndicates`:** holdings and shares, where it controls and where it's Ace, Garages, top
  earners, the roster, recent outbids. **`/syndicates name:`:** anyone else's.
- **Leaderboards:** by earnings, and a team leaderboard by the racer XP its roster earns each
  month.
- **On challenge cards:** `Controlled by {emoji} {Syndicate} (12%)` for the controller, then
  `Backed by {emoji} {Syndicate} (3%)` for each other investor (§11.3).
- `bankroller_clan` becomes "control N deeds".

---

## 8. Sorry About the Mess

The *Space Bar* collection's effect used to double the sponsor's take. Under proportional stakes,
doubled weight would mean outbidding at half price, so it gets a new job:

**When another syndicate invests in a deed you hold, you get a cut of their investment: 10% × your
share of the deed just before they invested.**

- Paid once, at the moment of the investment. It has nothing to do with rent.
- Never on your own top-ups. The investor's stake counts their full investment; the cut comes out
  of what would have been destroyed.
- With several holders, each with the effect gets 10% × their share. The total never exceeds 10%.

| Step | Action | Cut paid | Stakes after | Split |
|---|---|---|---|---|
| 1 | You invest 📀10k | nothing | 10k / 0 | 100 / 0 |
| 2 | Hutt & Sons invests 📀20k | **you get 📀2,000** (10% × 100%) | 10k / 20k | 33 / 67 |
| 3 | You top up 📀15k | **they get 📀1,000** (10% × 67%) | 25k / 20k | 56 / 44 |
| 4 | They top up 📀10k | **you get 📀555** (10% × 55.6%, rounded down) | 25k / 30k | 45 / 55 |

It doesn't escalate — a bidding war between two holders costs both about 10% less — and it can't
be farmed: every alt loop destroys at least 90% of what goes in. It doesn't help you attack; it
makes being attacked pay. **Stage 0:** the effect does nothing yet, and the collection text says so.

---

## 9. Contracts

**The syndicate pays you a fee now. You race a quota, and it takes a share of what you win in
it.** A contract binds the racer only — never rent, and never the racer's own syndicate.

### 9.1 Who can be signed

**Player level 5 or higher**, which keeps fresh and alt accounts out. A syndicate can't sign its
own founder, and a racer who still owes on a contract (§9.3) can't sign a new one.

### 9.2 The deal

- **A fee,** paid at signing. **Minimum: `1.25 × take × expected winnings over the quota`.** At the
  form they're already in, a racer who meets the quota comes out 25% ahead.
- **A take:** 5–25% of all the racer's random challenge winnings — every challenge type, plus
  prediction and bounty payouts — **after rent and after every multiplier**, the racer's own
  included (*Trugut Boost*, *Fame and Fortune*, *Fan Service*). Never level-up rewards, market
  trades, refunds or shop sales.
- **A quota,** one of two kinds:

| | **Races** (paid by the mile) | **Days** (paid by the hour) |
|---|---|---|
| Quota | N races, 20–300 | D qualifying days, 7–30 |
| Window | 60 days | D days |
| A day qualifies when | — | the racer completes the daily minimum |
| Expected winnings | average payout per race × N | average winnings per racing day × D |
| Suits | Grinders who race in bursts | Players who do a careful run or two a day |

- **The daily minimum** (days quotas only) defaults to the racer's average races per racing day. A
  racer can counter it lower, and the minimum fee drops in proportion — one race a day instead of
  five means a fifth of the fee. It's a real bargaining term rather than a loophole.
- **Optionally, exclusivity:** the racer can't sign any other contract while it runs.

Averages come from the racer's last 30 days.

### 9.3 Falling short

When the window closes, or the racer leaves early, the **shortfall** is races not raced ÷ N, or
qualifying days missed ÷ D, and the racer **repays `fee × shortfall`** to the syndicate.

- **The syndicate gets back exactly the shortfall, never more.** It's made whole, and it never
  profits from a racer falling short. If it could, the best business would be signing racers you
  expect to fail.
- **The racer chooses how to repay:** in full straight away, or a share of every challenge payout
  that they set (10–100%), shown on receipts as `-📀X ↩️ {Syndicate}`.
- **Proposed: interest on what's still owed, destroyed.** A small daily rate on the outstanding
  balance, paid by the racer and sunk rather than paid to the syndicate. Repaying slowly costs
  something, so the knob is a real trade-off; the syndicate still only ever gets its shortfall.
- **No new contracts while owing** (§9.1).

The quota is where the racer's stake lies. The fee is theirs to keep only if they race for it.

### 9.4 The bargaining axis

The two kinds of quota are the same deal priced for different play styles, like truckers paid by
the mile or by the hour:

- **A races quota rewards volume.** A grinder burns through it quickly. The syndicate's risk is
  sloppy runs: the fee is fixed while its take shrinks with worse results.
- **A days quota rewards showing up.** The syndicate's risk is thin days, which the daily minimum
  prices: a syndicate that wants volume asks for more races a day; a racer who wants an easy daily
  rhythm takes less money for fewer.
- **The take keeps both honest.** It's a share of winnings, so the syndicate always wants good
  runs, and it prices each racer on what kind of racer they are.
- **Timing is its own game.** The take applies after multipliers, so a racer will save their own
  *Trugut Boost* for after a contract ends, and a syndicate will want contracts running through
  Anniversary Month.

### 9.5 Who wins when

| The racer's… | Result |
|---|---|
| Form improves | **Syndicate** wins — its take outgrows the fee |
| Form stays the same | **Racer** wins — the 25% margin |
| Form drops, or runs get sloppy | **Racer** wins — the fee cushions them |
| Quota falls short | About even — the shortfall is repaid |
| Winnings get multiplied during the contract | **Syndicate** wins, unless the racer times their boosts around it |

A contract is the syndicate **buying a share of the racer's upside and selling them protection on
the downside.** The syndicate bets on the racer; the racer bets the syndicate overpaid, and has to
race to keep the fee.

### 9.6 What's in it for the racer

- **Money up front, ahead of their pace.**
- **Team rate** — automatic. Their sponsor's share of rent is waived on every deed it's invested
  in. A syndicate with a big portfolio is a better sponsor.
- **Training Program** — automatic. Double racer XP on challenges whose deed the sponsor
  **controls**, checked at submission. A syndicate controlling 10 common deeds triggers it on about
  1% of a racer's rolls; one controlling 100, about 13%. Grand Openings become training camps. The
  sponsor pays a flat charge each time it triggers, destroyed — level-ups pay truguts, so extra XP
  is indirectly minted money, and the charge is set above what it pulls forward.
- **Status:** *Racing for {emoji} {Syndicate}* on their cards, leaderboard entries and profile, and
  a place on the team leaderboard.
- **A launchpad:** the fee is capital for their own syndicate.

### 9.7 What's in it for the syndicate

- **The growth bet.** The minimum is priced on the racer's last 30 days, so it underprices exactly
  the racers who are about to get better. Spotting them first is the scouting game.
- **The Ace.** A signed racer's times count for their sponsor (§5.3), so signing fast racers makes
  your syndicate the Ace on your own deeds: the 20% stays home, and your deeds carry a hard sponsor
  time. This is the works team, and it needs no special rule.
- **Reach.** Every deed a signed racer races opens up for investing (§5.2).
- **Standing:** the team leaderboard and the *Racing for* tag.

### 9.8 Offers, running and renewing

- **Offers are unlimited.** They arrive as a DM plus a post in the challenge channel, with **Accept
  · Counter · Decline**; a counter changes any term and passes it back. Offers expire after 48
  hours, and every round is kept on `challenge/contracts/{id}/offers`. A racer can mute offers or
  set a minimum fee below which they're declined automatically.
- **Every offer carries a scouting report:** the racer's races per day, average payout, medal mix
  and trend, **for the last 30 days and lifetime**, side by side — so a returning veteran isn't
  priced on a quiet month — plus the conflict-of-interest disclosure (§9.9).
- **Several contracts at once**, unless one is exclusive, up to a **combined take of 75%** of the
  post-rent payout. One race counts toward every quota it falls under.
- **Receipts** show one line per contract: `-📀X 🤝 {Syndicate}`.
- **Renewal:** in a contract's last few days, the syndicate can send a renewal — the same terms,
  with the fee re-checked against the racer's new minimum. The racer accepts in one click or
  counters. It matters most for works Aces, whose times stop counting for the sponsor the moment a
  contract ends.

### 9.9 Conflicts of interest

A signed racer can still run their own syndicate, and the two can meet on the same deeds.

- **One team at a time.** On a deed both the racer's own syndicate and their sponsor have invested
  in, the racer's times count for the sponsor only, for the term. One time can't make two
  syndicates the Ace. With several sponsors on the same deed, the contract signed first gets the
  racer's times.
- **Disclosure.** Every offer shows the racer's own syndicate and every deed where it has invested
  alongside the sponsor, so the sponsor sees the conflict before pricing the deal.

Beyond that, the racer's syndicate competing with its sponsor for control is ordinary competition.

### 9.10 The shapes contracts take

Worked examples at the minimum fee unless noted. Illustrative numbers.

| Shape | Terms | How it plays out |
|---|---|---|
| **Rookie Scout** — a small syndicate signs a racer who just hit level 5 | 50 races, 15%, fee 📀12,000 (min 11,250); averages 📀1,200 and climbing | Breakout to 📀2,000: syndicate +3,000. Plateau: racer +3,000. Stops after 20: repays 60%, racer +1,200. **Venture capital** — many small bets, won on the breakouts. |
| **Works Ace** — a tycoon signs a fast, proven racer | 14 days at 2 races, 10%, exclusive, fee 📀40,000 (min 10,500) | The tycoon is buying the Ace on its deeds, not the take. Aces lapse when the contract does, so **renewal** is the real negotiation. |
| **Volume Deal** — a grinder who races in bursts | 300 races, 25%, fee 📀168,750; averages 📀1,800 | Usual form: racer +33,750. Rushes to 📀1,300: racer +71,250. Hot streak or Anniversary Month to 📀3,600: syndicate +101,250. **Big and swingy.** |
| **Daily Regular** — one or two careful runs a day | 30 days, minimum 1, 20%, fee 📀26,250; average day 📀3,500 | All 30 days: racer +5,250. Misses 6: repays 20%, racer +4,200. A steady presence for reach and the team leaderboard. |
| **Comeback** — a strong veteran back from a break | Near-zero 30-day form; offered 📀5,000 for 100 races at 25% | Back to 📀2,500 a race: syndicate +57,500. The lifetime column of the scouting report is the racer's defence: they counter to what they're worth. |
| **Stack** — three non-exclusive contracts | 3 × 100 races at 25%, 📀62,500 each; averages 📀2,000 | Steady form: racer +37,500 across all three, one set of races filling every quota. Improves: three syndicates share the upside. Why exclusivity has a price. |
| **Friendly Deal** — friends, or an alt | A fee far above the minimum, 5%, 20 races | A gift dressed as a contract (§10). |

### 9.11 The old player sponsorships

`users/*/random/sponsors` holds purchases of 📀50k, 📀100k and 📀200k (a 5%, 10% or 20% take) that
stopped paying out when the feature was turned off. **They're refunded in full** (`take × 10,000`
each, as a `manageTruguts` refund) in stage 1, and the records are archived. Earlier payouts aren't
deducted — they were minted, so there's no one to return them to.

---

## 10. Exploits and the honor system

**Times are on the honor system, and this design keeps it that way.** The random challenge system
has always trusted what racers submit, and the community polices it as it polices the leaderboards.
Nothing here adds verification — the Ace needs no proof link, like every other time.

**Accepted by design** — each needs a fake time: unlocking the 📢 Sponsor button on a deed you
haven't raced, taking the Ace, earning Training Program XP from runs that didn't happen.

**The one mechanical check** is the existing impossible-time check: a time faster than the time
since the challenge was rolled is rejected and counted as `funny_business`. It had been silently
disabled by an operator-precedence bug; stage 0 fixes it.

**Guards**

- **Takeover-post spam** — each post costs more than the last leader invested, and nobody is pinged (§5.5).
- **Contracts as a gift pipe** — the fee has a floor but no ceiling, so any syndicate can move any
  amount to any racer at level 5+. **Open:** accept it, or cap fees at about 3× the minimum.
- **Fees as free loans** — without a cost to repaying slowly, a racer could fall short and repay a
  sliver of each payout forever. The proposed interest on outstanding debt (§9.3) is the guard.

**Watching**

- **Alts and *Sorry About the Mess*:** every loop loses at least 90% (§8).
- **Rookie alts** playing rent-free: their winnings are minted by the house either way, and rookies
  are a small share of payouts.

---

## 11. How players see it

The rules above are for building it. Players should never need them: **every screen shows the
result of an action before the player takes it**, in plain words, and each feature appears only
when it becomes relevant.

### 11.1 Vocabulary

| In this doc | On screen |
|---|---|
| Deed | **the challenge** — "Anakin · Boonta Training · 3 laps · mirrored", or its sponsor's title |
| Stake | **invested** — "you've invested 📀10k" |
| Rent | **earnings** for the syndicates; racers just see who took what on their receipt. The word "rent" never appears on screen (it stays the code's name: `sponsor_rent`, ledger kind `rent`) |
| Controller | **Controlled by**; every other investor is **Backed by** |
| Founding a syndicate | **Starting** one |
| Ace | **Ace** |
| Garage | **Garage** — "21 of 40 variants" |
| Sponsor's rent waiver (§9.6) | **Team rate** — "your team takes nothing from your winnings" |
| Fee, take, quota | the deal in a sentence: "they pay you X now, you race N, they take Y%" |
| Shortfall | **Payback** |

### 11.2 The five lines

The whole system, for the ❔ in `/syndicates` and the first-time popup. A player who can repeat these
back can play; everything else is detail they meet as it comes up.

> 1. Race a challenge, and you can invest in it.
> 2. Its investors earn 10% of what other racers win on it, split by how much each invested.
> 3. Whoever invested the most controls it. Control more variants of that racer and track, and the
>    cut climbs to 25%.
> 4. The fastest investor is the **Ace** and takes a fifth of the earnings.
> 5. Syndicates sign racers: pay them now, take a share of their next races.

Before building, try these on a few community members and see which line they get wrong.

### 11.3 Surfaces

**Challenge card** — one line per investor, controller first, each with its cut of what the racer
wins (shipped in stage 2 without the Ace; struck through on the daily):
```
Controlled by 📢 Hutt & Sons (11.2%)
Backed by 🛸 Your Syndicate ⏱️ (6.3%)
```
The biggest investor reads "Controlled by", every other investor "Backed by". The Ace's run carries
its syndicate's emoji on the leaderboard, so the card doesn't repeat the time. ⏱️ is only beside the
syndicate's name in these lines.

**Receipt** — one line per syndicate paid, with its cut:
```
-📀224  📢 Hutt & Sons (11.2%)
-📀126  🛸 Your Syndicate (6.3%)
-📀400  🤝 Hutt & Sons (20%, contract)
```

**The 📢 Sponsor preview** — a calculator, not a form:
```
Invest in  Anakin · Boonta Training · 3 laps · mirrored
Invested: 📀100,000 in total — Hutt & Sons 90% (controls it), you 10%
Last 30 days: 12 runs, 📀4,200 earned by its investors
Cut here: 17.5%  (Hutt's Garage: 21 of 40 variants)
Ace: Hutt & Sons (Kiro 1:02.345) · your best: 1:02.745

Invest 📀[ 20,000 ] →
  your share 10% → 25%  ·  ≈📀1,000/month at last month's pace
  Not enough to take control (need 📀80,001)
  Truguts invested are spent for good. They can't be withdrawn.
```
When an amount would give you control, it says what that does: *"You'd control this challenge.
The cut here drops to 10% (your Garage: 0 of 40)."* That surfaces the cost of taking control (§6.5)
exactly when it matters, with no explanation needed.

**The challenge's page** in `/syndicates`: its investors and shares, who controls it and their
Garage, the Ace and their time, and 30 days of runs and earnings.

**Contract offer:**
```
🤝 Hutt & Sons offers you 📀50,000 now.
   Race 100 challenges within 60 days. They take 20% of your winnings on them.
   At your usual pace: you hand over ≈📀40,000 → ≈📀10,000 ahead.
   Fall short: pay back the unraced share (60 of 100 raced → 📀20,000).
   Perks: their syndicate takes nothing from your winnings · double XP on the 34 challenges they control
[Accept] [Counter] [Decline]
```
The scouting report (§9.8) sits under it for the syndicate's side.

**Alerts** say what happened, what it did, and what you can do:
- *"Hutt & Sons invested 📀20k in Anakin · Boonta Training · 3 laps · mirrored. You're now at 33%.
  [Top up]"*
- *"Kiro took control of Anakin · Boonta Training · 1 lap. Your Garage is now 20 of 40 — the cut on
  your other variants drops to 17.1%."*
- *"Hutt & Sons took Ace on … — Kiro, 1:02.345, 0.4s faster than you."*

**`/syndicates`** always shows what you owe and to whom, if anything.

### 11.4 Features appear when they're relevant

- **Most racers** only ever see the sponsor lines, the Ace's ⏱️ and their receipt. That's enough to
  play.
- **Investing** appears once you've raced a challenge — the 📢 Sponsor button — and the rest of
  `/syndicates` once you've started a syndicate.
- **Contracts** appear at level 5.
- **Rare rules explain themselves where they apply.** The conflict-of-interest rule is one line on
  the screen it affects: *"Your times count for Hutt & Sons here while your contract runs."*

### 11.5 Where confusion is still likely

- **"I paid — why can't I get it back?"** The spent-for-good warning is on the confirm step every
  time, not once.
- **"My cut went down and I didn't do anything."** Someone took control of one of your variants;
  the alert says so, with the new rate.
- **Payback from several contracts** — always visible in `/syndicates`, with who it's owed to.

---

## 12. Personas

| Persona | Who | Wants | Where they live in the design |
|---|---|---|---|
| **Newcomer** | Below level 5 | To race and level up without getting fleeced | Pays no rent; can found a syndicate and invest in anything they've raced; can't be signed yet |
| **Up-and-comer** | Level 5+, improving fast | Money, momentum, a way in | The main contract target; their own small syndicate can hold the Ace on deeds nobody fast has raced |
| **Ace hunter** | Fast, not necessarily rich | Money for skill | Small stakes in many deeds, holding the Ace; the most valuable signing |
| **Grinder** | Races in long bursts | Pay for volume | Races quotas |
| **Daily racer** | One or two careful runs a day | Pay for showing up | Days quotas; the daily is rent-free |
| **Tycoon** | Rich, established syndicate | Rent, Garages, prestige | Controls Garages, signs racers to be its Aces and widen its reach |
| **Collector** | Devoted to one racer and track | A Full Garage | Races every variant; *Sorry About the Mess* pays them when raided |
| **Raider** | Wants to break a rival's Garage, or pay less rent | One key deed | Races it and out-invests its controller (§6.5) |
| **Casual** | Plays now and then | To race without thinking about this | Barely touched: rent-free daily, rent capped and shown up front |

**Why a tycoon signs an up-and-comer:** the growth bet, the Ace on its own deeds, reach, and
standing (§9.7). **Why an up-and-comer signs:** money up front and ahead of their pace, perks that
grow with the sponsor's portfolio — which pulls them toward established syndicates — faster levels,
status, and capital for their own syndicate (§9.6). **What they give up** is a share of their
growth, and short quotas keep that from being a trap. §9.10 walks through the shapes this takes.

**The other way round:** a small syndicate rarely signs an established star — the star's minimum
is high, there's little growth left to bet on, and a small portfolio makes thin perks. So small
syndicates scout racers the moment they reach level 5, when they're cheapest, and renew the ones
who improve before a tycoon outbids them. Scouting early is a small syndicate's business model.

| Persona | Threat | Protection |
|---|---|---|
| Newcomer, Casual | Rent eating their winnings | 25% cap, rate shown up front, rent-free daily, no rent below level 5 |
| Up-and-comer | Signing away their growth | Short quotas, the minimum fee, the lifetime column of the scouting report |
| Ace hunter | A whale buying their deeds out from under them | Control can be bought; the Ace can't |
| Collector | A raider taking one deed from their Garage | *Sorry About the Mess*, takeover posts, topping up any time |
| Tycoon | A racer who signs and coasts | The quota and shortfall repayment; the daily minimum; the take |
| Everyone | A whale clicking through setups | Having to race a deed before investing |

---

## 13. Implementation plan

### Stage 0 — Stop the printing · **shipped 2026-09-27 (PR #45)**
Branch `challenge/sponsor-rent`, rebased on `master`; merging deploys it. **It's urgent:** every
challenge-sponsor payout still mints, and bribed challenges pay the sponsors of the setup they were
rolled on (§1.3). Stage 0 works sponsors out from the sponsorship records and the setup actually
raced, at payout time. The stale title and sponsor time on a bribed card are left for stage 1's
sponsor-time fix. Sponsor income is 10% of the racer's winnings, split by weight
(`sponsorHolders`, `splitByWeight`, `sponsorRent`). No stacking, no prediction revenue, no rent on
the daily or below level 5, no *Sorry About the Mess* doubling, and reroll costs are split instead of
paid to each sponsor. Rent is saved per submission for receipts. Also fixes the impossible-time
check in `submit.js` (§10).

### Stage 1 — Data and audit · **shipped 2026-09-27 (PR #46)**
- **Sponsor time from real runs.** The card's sponsor line is rebuilt from the setup as it stands,
  so a bribe that moves a challenge off a sponsored setup clears the old title and time. The sponsor
  time is the fastest time any of the setup's sponsors has submitted on it — no proof link, and no
  typed times (the modal's *Custom Time* field is gone). Until stage 3's Ace this is the same rule
  the Ace will use. `beat_sponsor` pays once per racer per setup, and never to the setup's own
  sponsors. Over the last 90 days of live runs it would have paid 12 times instead of 183; 189 of
  the 281 sponsored setups get a real sponsor time, the rest none until a sponsor races them.
- **`deedId(challenge)`**, the key the new design uses.
- **`scripts/sponsorAudit.js`** — the audit, read-only and kept runnable. `--since=<date>` checks that
  every sponsor payout since then equals the rent racers were charged.
- **`scripts/sponsorMigrate.js`** (then a dry run only) — what the migration would write: 281 setups, 11
  syndicates, 16 even splits, 193 titles carried over, nothing left unplaced.
- **`scripts/refundPlayerSponsorships.js`** — the refund (§9.11): 72 records, 📀14.25M to 12 buyers.
  A dry run by default; `--apply` pays, archiving each record first so a crash can't pay twice.
- The old player sponsorships were refunded the same day: 📀14,250,000 to 12 buyers, every balance
  checked against a snapshot, all 72 records archived.

### Stage 2 — Syndicates · **shipped 2026-12-12 (PR #47)**
Syndicates exist and can be seen; nothing about how money moves changes. Rent still splits by
sponsorship count, as stage 0 set it up — which within one setup is the same as splitting by stake,
because every sponsorship of a setup costs its circuit's price.

- **Migration** (`scripts/sponsorMigrate.js --apply`): every sponsorship becomes a stake of its
  circuit price at `challenge/deeds/{deedId}`, and every sponsor gets a syndicate. It's safe to run
  again: stakes are recomputed from the sponsorship records each time. Some Discord ids have several
  user records; the syndicate goes on the first, the one the bot uses. **Run it after the deploy**
  (or again after it): the backfill adds whatever rent and reroll payouts the live ledger doesn't
  already hold, so payouts made between a run and the deploy are picked up, and none count twice.
  Applied 2026-12-12 before the deploy; a dry run after it found nothing left to backfill.
- **A stake is recorded when a sponsorship is bought,** and buying one founds a syndicate if the
  player doesn't have one. The *Sponsor Challenge* shop item keeps selling until stage 3 turns it into
  Grand Opening.
- **The ledger** (`challenge/ledger`): every rent and reroll payout from now on, by setup and
  syndicate, and the racer who paid it. Payouts since the stage 0 deploy are backfilled, rent split
  between a challenge's racers by the rent each was charged. A syndicate's rent starts at the stage
  0 deploy.
- **Legacy payouts:** what challenge sponsorships paid before stage 0 (Feb 2023 – Sep 2026) is on
  the ledger too, as kind `legacy`: 762 challenges, 📀12.70B. Those truguts were minted on top of
  winnings, but `/syndicates` counts them in a syndicate's earnings like any other payout. A challenge's `sponsor_earnings` mixed setup sponsors with the
  racers' player sponsors (📀509.9B, left out); its sponsors list, set at the roll, tells them apart.
  Where one member was both, the payout is split by the old formulas (setup `take` × revenue against
  the player sponsorship's take% × that racer's revenue), which took 📀5.29B off 277 payouts. A
  bribed challenge kept its rolled setup's sponsors, so its payout goes on the setup they held that
  matches on everything the bribe didn't change; 46 with no single match count toward the syndicate
  but sit on no setup. Member ids that lost digits are repaired from the sponsor's account.
- **`/syndicates [name]`** — one view; `name` autocompletes, and empty shows your own. A card with
  the syndicate's earnings (in all and the last 30 days, rent, rerolls and legacy alike), its rank,
  when it started, its sponsored challenges, lead positions and what it's invested. Under it:
  1. every syndicate, ranked by earnings, paginated past 25 — picking one opens it;
  2. its top 25 sponsored challenges by earnings, each by its sponsor's title or else the generated
     challenge name — each opens that sponsorship's page: its sponsors and shares, its earnings, its
     sponsor time, and its last 30 days;
  3. ⚙️ and ❔. ⚙️ is the owner's name (unique, 2–32 characters, renamed at most once a week),
     emoji and motto; emoji and motto change any time. Starting one is free and doesn't need a
     sponsorship. On someone else's syndicate it offers a moderator the reset (default name, motto
     cleared). ❔ is the explainer, written for how sponsoring works today.

  Whoever ran the command browses in place; anyone else clicking gets their own ephemeral copy.
- **Default names:** "{player}'s Syndicate", or the player's name alone where that runs past 32
  characters.
- **The card** lists every sponsoring syndicate on its own line with its cut — `Controlled by 📢
  **Hutt & Sons** (10%)` — struck through on the daily. The sponsor's own run carries 📢 on the
  leaderboard instead of a second row, and the receipt names each syndicate paid with its cut.
- **Wording on screen:** earnings (never "rent"), started, invested, challenges (§11.1).

### Stage 3 — Investing · **planned**
The race-to-invest rule and the 📢 Sponsor button, stakes and control, the Ace and its sponsor time,
Grand Openings in the shop, takeover posts, *Sorry About the Mess*. Rent splits by stake. The
📢 Sponsor preview calculator and the challenge's page ship with it — they're what makes investing
readable, not a finishing touch (§11).

**What's already there.** Stakes live at `challenge/deeds/{id}/stakes` and `leadSponsor` already
ranks by stake, then time. But rent is still split by `sponsorHolders`, which weights each
*sponsorship record* equally (`take`), and the sponsor time is the fastest of those records'
sponsors. Titles live on the records, not the deed. Stage 3 makes the deed the only source.

**Three PRs, each live and checked before the next.**

**3a — Stakes drive everything (no new way to spend).** **Shipped 2026-12-23 (PR #49).**
- `sponsorHolders` reads `deeds/{id}/stakes`; rent splits by stake. For today's holders this
  barely moves anything, since every stake is still a circuit price.
- The Ace: the investing syndicate whose racer (founder, until contracts) has the fastest time on
  the deed. It takes 20% of the rent off the top; the other 80% splits by stake, the Ace's
  included (`sponsorRent` and `rentShares`). Its time is the sponsor time, replacing the fastest
  record's.
- Titles move to `deeds/{id}/title`, set by the controller; the migration copies each deed's
  newest record title.
- Card and receipt: "Controlled by" for the controller first, "Backed by" for the rest (stage 2
  shipped "Controlled by" on every line), the Ace marked ⏱️ with its larger cut, and the
  syndicate's emoji on the Ace's run on the board. The challenge's page in `/syndicates` shows control, the Ace and its time.
- `bankroller_clan` counts challenges controlled; whoever already earned it keeps it.
- A run saves who it paid and at what cut (`earnings/{member}/rent_shares`), so its receipt doesn't
  change when stakes or the Ace do. A run that takes the Ace counts straight away.
- Deploy: run `scripts/deedTitles.js --apply` first (the live bot ignores deed titles), and once more
  after. `sponsorMigrate.js --apply` is locked: it would overwrite the deeds.
- Setting a title is only offered when a challenge is sponsored. A controller who takes over later
  needs a way to rename it, which comes with 3b.

**3b — Investing.** **Shipped 2026-12-23.** In `src/interactions/syndicate/investing.js`; the screens are in
`syndicate.js`. `truguts.invest_launch` is the moment it shipped. The controller can also
rename a challenge from its page. The test bot posts takeovers (§5.5) to its own channel, because it
shares the live database.

- `INVEST_LAUNCH` timestamp; `canInvest(db, member, deedId)`: a time on the deed by one of the
  syndicate's racers dated after launch, or an existing stake (top-ups always work).
- 📢 Sponsor button on the challenge card once you've submitted, and on the challenge's page. It
  opens the preview (§11.3); an amount modal (📀1,000 minimum); a confirm step that says the
  truguts are spent for good, every time. Writes the stake, an `invest` ledger entry and the
  trugut spend in one update. Starts a syndicate if the player has none.
- One line in #bottos-junkyard when control changes hands (§5.5).
- *Sorry About the Mess* pays holders with the effect 10% × their share of each rival investment,
  out of what would have been destroyed (§8).

**3c — Grand Openings.** **Shipped 2026-12-24.** The bonuses and fees are in `src/data/challenge/opening.js`,
the limit and pot payouts in `src/interactions/syndicate/opening.js`, and the shop item in
`shop/grandopening.js`. The old random sponsorship (`shop/sponsorchallenge.js`, `sponsor.js`) is gone. When
a pot is paid, the card says so; nothing is posted.

- The shop's *Sponsor Challenge* stops rolling random challenges and loses its price. It keeps
  its 23-hour limit, counted from the syndicate's last opening. *Grand Opening* is two selects: the syndicate's 25 most recently invested-in challenges
  that it controls (newest investment first, from the `invest` ledger entries), then the bonus, each option labelled
  with its fee. Picking both charges the fee and publishes — today's publish flow, with the
  controller's title and the Ace's time.
- Bonuses (§5.4) are stored on the challenge (`challenges/{id}/bonus`). The pot is held at publish
  and split among submitters by the minute task that unpins expired openings, or refunded. The XP
  boost doubles racer XP in `challengeProgression`; the item boost raises the rarity in the submit
  flow's drop, and drops one even on a setup the racer has played. None apply to the opener. Each
  shows on the card and on the receipt.
- The 23-hour limit is checked again at publish.
- Existing published open challenges keep paying under the new split.

**Decided:**
- Only times submitted after `INVEST_LAUNCH` open a challenge to investing (§5.2); existing
  stakes can always be topped up.
- Cards read "Controlled by" for the controller and "Backed by" for every other investor.
- Grand Openings are two dropdowns: one of the syndicate's 25 most recently invested-in
  challenges that it controls, then one bonus at a fixed one-time fee (§5.4). Only the controller
  can open a challenge.

- The minimum investment is 📀1,000, and the Ace takes 20%.
- Grand Opening fees: item boost 📀25,000, XP boost 📀50,000, pots of 📀100k to 📀1B. One opening per
  syndicate every 23 hours, and no bonus for the opener (§5.4).

Nothing is left open before building.

**3d — Streak saver and Ace bounty.** **Shipped 2026-12-24.** Two more Grand Opening bonuses (§5.4).
The profile's Longest Streak now sorts races by date first; some were stored out of order, which cut
those streaks short.

### Stage 4 — Garages
The Garage rate, the cap and the rate shown on cards. Tuned once stage 3 has built real holdings.

### Stage 5 — Contracts
The fee, take and quota, the minimum fee, the daily minimum, shortfall repayment and its knob,
exclusivity, Team rate and the Training Program, offers with the scouting report, counters and
renewals, the 75% ceiling, conflict of interest, the team leaderboard.

**Why this order:** each stage moves money only through pieces already live and measured. Rent had
to stop minting first; investing has to run before Garages can be tuned; contracts depend on
investing for the Team rate, the Training Program, reach and the Ace.

---

## 14. Migration

- Every player with a sponsorship gets a syndicate, named after them until they rename it.
- Each `challenge/sponsorships` record becomes an investment of its circuit's sponsor price in its
  deed. A deed several people sponsored becomes a proportional split; one sponsored several times by
  one person becomes a larger stake. Multi-track entries keep their titles and pay nothing.
- Titles go to the controller. Typed sponsor times are dropped.
- Published open challenges stay as they are and pay rent under the new rules.
- **No clawback** of truguts earned under the old payouts.

---

## 15. Cut on purpose

- **Tracks as properties.** Too coarse: it would erase the exact sponsorships that already exist.
- **Fixed shares, self-assessed prices, a holding tax.** Proportional stakes settle outbidding,
  co-ownership and hoarding with nothing to price or collect.
- **Withdrawable investments.** Risk-free rent for whoever has the most money.
- **A rent rate tied to how much is invested.** One wallet would raise what every racer pays.
- **Opening prices.** A probability-based price on the first investment only; anyone who races the
  deed can outbid it straight away. A flat 📀1,000 minimum does the job.
- **Circuit, Stable and Territory boosts, and a rent curve.** Small weights, costly to compute, hard
  to explain. The Garage and a straight line carry the idea.
- **Scouting without racing.** It needed its own cooldown. The shop item became Grand Opening.
- **A bribe surcharge.** A bribed challenge still has to be raced, and heat already prices aiming.
- **Money perks** — expense accounts, performance bonuses, sabotage insurance, stake grants. Each was
  a fee in disguise, and together they caused most of the exploits: refund laundering, reroll
  drains, alt sabotage, fake-PB bonuses, a stake market. A syndicate that wants to be generous pays
  more.
- **Daily salary, per-race pay, buyouts and escrow.** A fee paid against a take mostly cancels out
  and was hard to read. One fee up front plus a quota says the same thing plainly, and the
  shortfall repayment does the job a buyout did.
- **Interest paid to the syndicate.** It would pay sponsors for racers failing.
- **Portfolio and roster limits.** Capping how many deeds a syndicate can hold, or how many racers it
  can sign, would make each one a sharper choice — but it would also cap how far a syndicate can
  grow, and racing already paces how fast it reaches new deeds. So a syndicate that races widely,
  or signs widely, holds widely.
- **Poaching and non-compete terms.** Racers can leave freely, and a racer's syndicate competing
  with its sponsor is ordinary competition. Either can come back if it turns out to matter.
- **Minted rent paid by the house.** That's the bug.
- **Multi-track deeds.** Too few COTM rolls to be worth owning.

---

## 16. Future: Wald Street listing

Parked, not planned — it comes after stage 5 and needs real rent history to price from. Sketched here
so the earlier stages don't close it off.

- **A syndicate is a royalty business.** Its value is its future rent — base rent, Ace cuts, Garage
  rates — and its contracts' takes. Investments are sunk and can't be sold, so they have no value
  beyond what they'll earn. A share of a syndicate is a share of its future rent.
- **It needs its own treasury first.** A listed syndicate can't spend from its founder's balance: the
  founder would pay all of every investment and keep only part of the income. On listing, rent and
  contract takes go into the treasury, investments and contract fees come out of it, and the founder
  takes money out only as dividends on their own shares.
- **Listing.** Open to syndicates with a track record (e.g. 60 days and meaningful 30-day rent). The
  founder picks a ticker and sells up to 49%; buyers pay into the **treasury**, not the founder, so a
  listing raises money to grow. Keeping 51% means nobody takes a syndicate over through its stock.
- **Price, on the existing `stockTick` engine.** The anchor is `(treasury + 90 days of trailing
  rent) ÷ shares` instead of a fixed one; the trend follows this week's rent against last week's;
  news comes from `news.js`, driven by what the syndicate actually did — a Full Garage completed, a
  rival taking lead on three variants, a star signed — and player trades push the price as today.
- **Dividends** at the 6pm tick: a declared share of the treasury's rent, split by shares held.
- **Manipulation guard:** no single racer counts for more than about 5% of the rent the anchor uses,
  so alts racing a syndicate's own deeds can't pump it. Founders already can't trade their own ticker.
- **Delisting:** a syndicate whose rent dries up drifts to the minimum price; after enough days there
  it's delisted, and shareholders get the treasury, split by shares.
- **Nothing is minted:** the listing is buyers paying the treasury, dividends are rent passed on,
  trades are transfers, and broker fees are destroyed as today.
- **What it takes:** the treasury is the real work, and the exchange has to accept companies being
  added and removed rather than a fixed 21. The anchor, trend, news and pressure reuse the engine.

---

## 17. Decisions

**Made**

- Deeds are exact single-track setups; multi-track challenges can't be sponsored.
- Racers and syndicates are separate bodies. Only syndicates invest and collect rent; contracts
  bind racers.
- Rent comes out of the racer's winnings, 10% base, split by proportional, non-refundable stakes;
  the biggest investor controls the deed.
- A syndicate can invest in a deed once one of its racers has raced it (after launch). No cooldown.
  Minimum 📀1,000.
- The Ace: the investing syndicate with the fastest time (no proof link) takes 20% of rent off the
  top, and its time is the sponsor time. `beat_sponsor` pays once per racer per deed.
- Garages: +0.375% per other controlled variant of the same racer and track, capped at 25%.
- No rent on the Challenge of the Day or below level 5.
- *Sorry About the Mess* is a cut of rivals' investments.
- The shop item becomes Grand Opening: the controller picks one of its 25 most recently invested-in
  challenges that it controls and one bonus at a fixed fee — none (free), a trugut pot, an XP boost or an item boost.
  Pots may move truguts between players.
- Cards read "Controlled by" for the controller and "Backed by" for every other investor.
- Contracts are a fee up front, a take and a quota of races or days. Level 5+; minimum fee 1.25×
  the expected take; take 5–25% of all random challenge winnings, after every multiplier; a daily
  minimum on days quotas that defaults to the racer's average and scales the minimum fee; optional
  exclusivity; a 75% combined ceiling; unlimited offers.
- A shortfall is repaid to the syndicate at exactly its share of the fee, never more. The racer
  chooses how fast, and can't sign a new contract while owing.
- Offers carry a scouting report with 30-day and lifetime form. Syndicates can send renewals.
- Team rate and the Training Program are automatic for signed racers.
- No limit on how many deeds a syndicate holds or how many racers it signs.
- 10% base rent, and about 10% economy-wide is the intended bite.
- On deeds a racer's own syndicate shares with their sponsor, the racer's times count for the
  sponsor; offers disclose the overlap. A syndicate can't sign its founder.
- Old player sponsorships are refunded in full (done 2026-09-27).
- The *Sponsor Challenge* shop item keeps selling through stage 2, each purchase recording a stake.
- Syndicate earnings include the legacy payouts from before stage 0 (kind `legacy`), so rankings
  reach back to Feb 2023.
- Default syndicate names are "{player}'s Syndicate"; names are unique, renamed at most weekly, and
  moderators can reset one. Starting one is free.
- Times stay on the honor system; only the impossible-time check is enforced. The Ace and the
  sponsor time need no proof link.
- Flat amounts stay flat: uncapped investment is how a setup's price scales.

**Open**

1. Cap contract fees at about 3× the minimum, or leave them uncapped (§10).
2. Interest on outstanding contract debt, destroyed, and its rate (§9.3).

**Set from the audit**

3. The Garage step, checked against the economy-wide rate (§6).
4. The Training Program charge per trigger (§9.6).
5. The *Sorry About the Mess* rate, 10% to start (§8).
6. Contract bounds: take and quota sizes (§9.2).

**Only if needed**

7. Square-root stake weighting, if racing to enter isn't enough to contain whales (§5.1).

---

## References

- Rent and payout: `sponsorHolders`, `splitByWeight`, `sponsorRent`, `challengeWinnings`
  (`src/interactions/challenge/functions.js`); `src/interactions/challenge/submit.js`;
  `src/interactions/challenge/reroll.js`
- Matching and rolls: `matchingChallenge`, `getSponsors`, `initializeChallenge` (`functions.js`);
  `settings_default` (`src/interactions/challenge/data.js`)
- Levels: `playerLevel`, `challengeProgression`, `progressionReward` (`functions.js`)
- Current sponsorship flow: `src/interactions/challenge/sponsor.js`,
  `src/interactions/challenge/shop/sponsorchallenge.js`,
  `src/interactions/challenge/shop/sponsorplayer.js`
- Rates: `sponsor_cut`, `sponsor_rent`, `sponsor_level`, `beat_sponsor`
  (`src/data/challenge/trugut.js`); circuit prices (`src/data/sw_racer/circuit.js`)
- *Sorry About the Mess*: `src/data/challenge/collection.js` (`sorry_mess`)
- Bribes and heat: `docs/heat.md`
