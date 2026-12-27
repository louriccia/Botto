const { ActionRowBuilder, EmbedBuilder } = require('discord.js');
const { alreadyPurchased } = require('./functions');
const { charts, upgrade } = require('../../../data/challenge/nav.js');
const { owns, navButton } = require('../nav.js');

exports.navcomputer = async function ({ interaction, user_profile, profile_ref, selection } = {}) {
    const key = selection[2]?.[0]
    const item = key == 'upgrade' ? upgrade : charts[key]
    if (!item) {
        return false
    }
    if (owns(user_profile, key)) {
        alreadyPurchased(interaction)
        return false
    }
    if (key == 'upgrade' && !Object.keys(charts).some(c => owns(user_profile, c))) {
        interaction.reply({
            embeds: [new EmbedBuilder()
                .setTitle("<:WhyNobodyBuy:589481340957753363> Nothing for it to navigate")
                .setDescription('The Nav Computer Upgrade opens a second slot for charts, and you have none yet. Buy a chart first.')], ephemeral: true
        })
        return false
    }
    profile_ref.child('effects').child('nav_computer').child(key).set(true)
    interaction.reply({
        embeds: [new EmbedBuilder()
            .setTitle(`${item.emoji} ${item.label}`)
            .setDescription(key == 'upgrade' ? 'Your Nav Computer is upgraded. You can now load two charts at once.' : `${item.description}. Load it in your Nav Computer to get started.`)],
        components: [new ActionRowBuilder().addComponents(navButton())], ephemeral: true
    })
    return true
}
