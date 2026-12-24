const { big_number } = require('../../generic.js')

//What a Grand Opening can offer (docs/sponsorship.md §5.4). One each, at a one-time fee. A boost's fee
//is destroyed; a pot's is held and split between the racers when the opening closes.
const bonuses = {
    none: { label: 'No bonus', card: null, description: 'Just the challenge, open to everyone', emoji: '🎉', fee: 0 },
    item: { label: 'Item boost', card: '🎁 Item boost', description: 'Every racer gets an item, one rarity up', emoji: '🎁', fee: 25000 },
    xp: { label: 'XP boost', card: '⭐ Double racer XP', description: 'Racers earn double racer XP', emoji: '⭐', fee: 50000 },
}
for (const pot of [1e5, 1e6, 1e7, 1e8, 1e9]) {
    bonuses[`pot${pot}`] = { label: `📀${big_number(pot)} pot`, card: `📀${big_number(pot)} pot`, description: 'Split evenly between everyone who races it', emoji: '📀', fee: pot, pot }
}
exports.opening_bonuses = bonuses

//the card's line for a Grand Opening, and how its pot ended
exports.openingLine = function (current_challenge) {
    const opening = current_challenge.opening
    if (!opening) {
        return ''
    }
    const paid = opening.paid
    const ending = !paid ? '' : paid.racers ? ` · paid 📀${big_number(paid.each)}${paid.racers > 1 ? ` each to ${paid.racers} racers` : ' to 1 racer'}` : ' · refunded, nobody else raced it'
    return ['🎉 **Grand Opening**', bonuses[opening.bonus]?.card].filter(Boolean).join(' · ') + ending
}

//what a racer gets from it: nothing for whoever opened it
exports.racerBonus = function (current_challenge, member) {
    const opening = current_challenge.opening
    return opening && String(opening.member) !== String(member) ? opening.bonus : null
}
