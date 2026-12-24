const { updateChallenge, sponsorComponents, sponsorEmbed, sponsorAchievement, achievementEmbed, deedId, leadSponsor, syndicateOf } = require('./functions.js');
const { postMessage } = require('../../discord.js');
const { EmbedBuilder, ActionRowBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const { achievement_data } = require('../../data/challenge/achievement.js');
const { swe1r_guild } = require('../../data/discord/guild.js');

exports.sponsor = async function ({ interaction, args, db, member_id, botto_name, database, user_key, user_profile, member_avatar, profile_ref } = {}) {

    const sponsor_ref = database.ref('challenge/sponsorships')
    const challenges_ref = database.ref('challenge/challenges')

    if (args[2] == 'details') { //set title -- the sponsor time is a sponsor's real time, never typed
        let sponsorchallenge = db.ch.sponsors[interaction.message.id]
        //the title belongs to the challenge, and only its controller sets it
        const controller = leadSponsor(db, sponsorchallenge)
        if (controller && controller !== String(member_id)) {
            const syn = syndicateOf(db, controller)
            const notYours = new EmbedBuilder()
                .setTitle("<:WhyNobodyBuy:589481340957753363> Not your title to give")
                .setDescription(`${syn.emoji} **${syn.name}** controls this challenge, so its title is theirs to set. You still earn your cut of it.`)
            interaction.reply({ embeds: [notYours], ephemeral: true })
            return
        }
        if (interaction.isModalSubmit()) {
            let title = interaction.fields.getTextInputValue('customTitle')

            sponsor_ref.child(interaction.message.id).update({ title })
            database.ref(`challenge/deeds/${deedId(sponsorchallenge)}/title`).set(title.trim() || null)

            user_profile = db.user[user_key].random
            sponsorchallenge = db.ch.sponsors[interaction.message.id]
            interaction.update({ embeds: [sponsorEmbed(sponsorchallenge, user_profile, db)], components: sponsorComponents(user_profile, 1) })
        } else {
            const sponsorModal = new ModalBuilder()
                .setCustomId('challenge_random_sponsor_details')
                .setTitle('Sponsor Customization')
            const customTitle = new TextInputBuilder()
                .setCustomId('customTitle')
                .setLabel('Custom Title')
                .setStyle(TextInputStyle.Short)
                .setMaxLength(70)
                .setValue(sponsorchallenge.title ?? "")
                .setRequired(false)
            const ActionRow1 = new ActionRowBuilder().addComponents(customTitle)
            sponsorModal.addComponents(ActionRow1)
            await interaction.showModal(sponsorModal)
        }

    } else if (args[2] == 'publish') { //post challenge
        //a copy: rendering the card rewrites its sponsor fields, and this one is the shared cache's
        let sponsorchallenge = JSON.parse(JSON.stringify(db.ch.sponsors[interaction.message.id]))
        if (sponsorchallenge.published) {
            const cantSponsor = new EmbedBuilder()
                .setTitle("<:WhyNobodyBuy:589481340957753363> You what?")
                .setDescription("This sponsorship was already published at " + sponsorchallenge.url)
            interaction.reply({ embeds: [cantSponsor], ephemeral: true })
            return
        }
        const pub_response = await updateChallenge({ client: interaction.client, user_profile, current_challenge: sponsorchallenge, profile_ref, member_id, name: botto_name, avatar: member_avatar, interaction, db })
        let publishmessage_reply = await interaction.reply(pub_response)
        const publishmessage = publishmessage_reply.resource.message
        if (interaction.guildId == swe1r_guild) {
            publishmessage.pin()
        }

        sponsorchallenge.message = publishmessage.id
        sponsorchallenge.url = publishmessage.url
        sponsor_ref.child(interaction.message.id).update({ published: true, url: publishmessage.url })
        challenges_ref.child(publishmessage.id).set(sponsorchallenge)

        if (sponsorAchievement(db, member_id) >= achievement_data.bankroller_clan.limit) { //award achievement
            if (interaction.guildId == swe1r_guild) {
                if (!interaction.member.roles.cache.some(r => r.id === achievement_data.bankroller_clan.role)) { //award role
                    interaction.member.roles.add(achievement_data.bankroller_clan.role).catch(error => console.log(error))
                }
            }
            if (!user_profile?.achievements?.bankroller_clan) {
                postMessage(interaction.client, interaction.channelId, { embeds: [achievementEmbed(botto_name, member_avatar, achievement_data.bankroller_clan, interaction.guildId)] })
                profile_ref.child('achievements').child("bankroller_clan").set(true)
            }
        }
    } else {
        interaction.reply({ embeds: [sponsorEmbed(null, user_profile, db)], components: sponsorComponents(user_profile, cselection, 0), ephemeral: true })
    }
}