const { SlashCommandBuilder, escapeMarkdown } = require('discord.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('syndicates')
        .setDescription('Sponsoring syndicates: what they hold, what they earn, and who pays them')
        .addStringOption(option => option
            .setName('name')
            .setDescription('Look up a syndicate by name (leave empty for yours)')
            .setAutocomplete(true)),
    async autocomplete(interaction) {
        const { db } = require('../firebase.js');
        const { autocompleteChoices } = interaction.client.buttons.get('syndicate');
        await interaction.respond(autocompleteChoices(db, interaction.options.getFocused()));
    },
    execute({ interaction, database, db, member_id, member_name, member_avatar, user_key, user_profile, userSnapshot } = {}) {
        const handler = interaction.client.buttons.get('syndicate');
        const query = interaction.options.getString('name');
        let target = member_id;
        if (query) {
            const found = handler.findSyndicate(db, query);
            if (!found) {
                return interaction.reply({ content: `No syndicate called **${escapeMarkdown(query)}**. Pick one from the list as you type.`, ephemeral: true, allowedMentions: { parse: [] } });
            }
            target = found.member;
        }
        // Return the handler's promise so bot.js's await + try/catch sees rejections.
        return handler.execute({
            client: interaction.client, interaction, args: ['view', target],
            database, db, member_id, member_name, member_avatar, user_key, user_profile, userSnapshot,
        });
    },
};
