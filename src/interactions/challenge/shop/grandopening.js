const { initializeChallenge, updateChallenge, aceOf } = require('../functions.js');
const { openable, nextOpening } = require('../../syndicate/opening.js');
const { opening_bonuses } = require('../../../data/challenge/opening.js');
const { swe1r_guild } = require('../../../data/discord/guild.js');
const { EmbedBuilder } = require('discord.js');

const opening_now = new Set()

//posts a challenge the player's syndicate controls as an open challenge with a bonus. The shop
//charges the fee when this returns true.
exports.grandopening = async function ({ interaction, db, database, member_id, member_avatar, user_key, user_profile, botto_name, selection } = {}) {
    const refuse = (title, description) => {
        interaction.reply({ embeds: [new EmbedBuilder().setTitle(`<:WhyNobodyBuy:589481340957753363> ${title}`).setDescription(description)], ephemeral: true })
        return false
    }
    const bonus = selection[3]?.[0]
    const pick = openable(db, member_id).find(o => o.id == selection[2]?.[0])
    if (!opening_bonuses[bonus] || !pick) {
        return refuse('Not yours to open', "Only the syndicate that controls a challenge can hold its Grand Opening. Pick another one.")
    }
    const next = nextOpening(db, member_id)
    if (next) {
        return refuse('Patience Viceroy, patience.', `A syndicate can hold one Grand Opening a day. Your next one can be <t:${Math.round(next / 1000)}:R>.`)
    }
    //a bounty's target is the Ace's time now: it stays put if a faster investor turns up later
    const target = opening_bonuses[bonus].bounty ? aceOf(db, pick.deed)?.time : null
    if (opening_bonuses[bonus].bounty && !target) {
        return refuse('No Ace to beat', "None of this challenge's investors has a time on it, so there's nothing to beat. Race it first, or pick another bonus.")
    }
    if (opening_now.has(member_id)) {
        return refuse('One at a time', 'Your Grand Opening is already on its way.')
    }
    opening_now.add(member_id)
    try {
        await interaction.deferReply()
        const { track, racer, conditions } = pick.deed
        const current_challenge = {
            ...initializeChallenge({ user_profile, member_id, type: 'private', name: botto_name, avatar: member_avatar, user: user_key, db, interaction }),
            type: 'open', track, racer, conditions: { ...conditions },
            opening: { member: String(member_id), user: user_key, bonus, ...(target ? { target } : {}) },
        }
        delete current_challenge.player

        const message = await interaction.editReply(await updateChallenge({ client: interaction.client, user_profile, current_challenge, member: member_id, name: botto_name, avatar: member_avatar, interaction, db }))
        current_challenge.message = message.id
        current_challenge.url = message.url
        await database.ref('challenge/challenges').child(message.id).set(current_challenge)
        if (interaction.guildId == swe1r_guild) {
            message.pin().catch(console.error)
        }
        return true
    } finally {
        opening_now.delete(member_id)
    }
}
