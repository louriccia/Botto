const { settings_default } = require('./data.js');
const { settingsPanel, display_settings, showsSetting, equipCitizenRole, equipEmojiRole } = require('./functions.js');
const { navMessage, odds_names, oddsOf, show } = require('./nav.js');
const { ActionRowBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');

exports.settings = async function ({ interaction, db, botto_name, user_profile, member_avatar, member_id, profile_ref, user_key, args } = {}) {
    //`/challenge settings` arrives with no action segment, so treat it the same as
    //the Settings button on the profile panel
    if (args[2] == 'initial' || interaction.isChatInputCommand()) {
        user_profile = db.user[user_key].random
        const page = settingsPanel(user_profile, interaction)
        interaction.reply({ ...page, flags: page.flags | MessageFlags.Ephemeral })
        return
    }
    if (args[2] == "winnings") {
        profile_ref.child("settings").update({ winnings: Number(interaction.values[0]) })
    } else if (args[2] == 'toggle' && display_settings[args[3]]) {
        profile_ref.child('settings').update({ [args[3]]: !showsSetting(user_profile, args[3]) })
    } else if (args[2] == 'citizen') {
        //the role selectors are shared with the inventory's Roles section
        if (!await equipCitizenRole({ interaction, member_id, user_profile, profile_ref })) {
            return
        }
    } else if (args[2] == 'icon') {
        await equipEmojiRole({ interaction, member_id, user_profile })
    } else if (args[2] == "odds") {
        if (interaction.isModalSubmit()) {
            const odds = Object.fromEntries(Object.keys(odds_names).map(key => {
                const value = Number(interaction.fields.getTextInputValue(key).replace('%', ''))
                return [key, isNaN(value) ? settings_default[key] : Math.min(100, Math.max(0, Math.round(value)))]
            }))
            profile_ref.child('settings').update(odds)
            //the odds are on the Rolls tab, beside what they leave the Nav Computer to roll
            show(interaction, navMessage({ db, member_id, user_profile: db.user[user_key].random }))
        } else {
            await interaction.showModal(new ModalBuilder()
                .setCustomId('challenge_random_settings_odds')
                .setTitle('Customize Odds')
                .addComponents(Object.entries(odds_names).map(([key, name]) => new ActionRowBuilder().addComponents(new TextInputBuilder()
                    .setCustomId(key)
                    .setLabel(`${name} (0-100%)`)
                    .setStyle(TextInputStyle.Short)
                    .setMaxLength(3)
                    .setMinLength(1)
                    .setValue(String(oddsOf(user_profile, key)))
                    .setRequired(true)))))
        }
        return
    } else if (args[2] == "default") {
        profile_ref.child("settings").update({
            winnings: settings_default.winnings,
            predictions: settings_default.predictions,
            flavor: settings_default.flavor,
            timediff: settings_default.timediff,
            item: settings_default.item,
            level: settings_default.level,
            achievements: settings_default.achievements
        })
    }
    user_profile = db.user[user_key].random
    show(interaction, settingsPanel(user_profile, interaction))
}