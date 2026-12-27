const { manageTruguts, currentTruguts, shopEmbed, shopComponents, shopOptions } = require('./functions.js');
const { editMessage } = require('../../discord.js');
const { number_with_commas } = require('../../generic.js');
const { EmbedBuilder, MessageFlags } = require('discord.js');
const { optionLabel } = require('./shop/functions.js');

//Whether a player can pay a price: a Life Debt lets them go a million under, but nobody buys while in the red
exports.canAfford = function (user_profile, price) {
    const balance = user_profile.truguts_earned - user_profile.truguts_spent
    return balance >= 0 && balance - price >= (user_profile.effects?.life_debt ? -1000000 : 0)
}

exports.noTruguts = function (user_profile, price) {
    return new EmbedBuilder()
        .setTitle("<:WhyNobodyBuy:589481340957753363> Insufficient Truguts")
        .setDescription("*'No money, no parts, no deal!'*\nYou do not have enough truguts to buy the selected option.\nCost: `📀" + number_with_commas(price) + "`")
        .setFooter({ text: "Truguts: 📀" + currentTruguts(user_profile) })
}

exports.shop = async function ({ interaction, args, db, database, member_id, member_avatar, user_key, user_profile, profile_ref, botto_name } = {}) {
    const playerdata = db.user[user_key]

    //what's picked is read off the shop's own message; a components v2 message, like the settings, isn't one
    const v2 = interaction.message?.flags?.has(MessageFlags.IsComponentsV2)
    const rows = v2 ? [] : interaction.message?.components ?? []
    const selection = [0, 1, 2, 3, 4].map(i => (i == interaction.customId?.split("_")[3] ? interaction.values : undefined) ?? rows[i]?.components[0]?.data?.options?.filter(o => o.default).map(o => o.value) ?? (rows[i]?.components[0]?.data?.options ? '' : null))

    //the settings' Shop button goes straight to the charts
    if (args[2] == 'nav') {
        selection[1] = ['navcomputer']
    }

    const stock = user_profile => shopOptions({ user_profile, selection, player: member_id, db }).map(o => ({ ...o, label: optionLabel(o) })).sort((a, b) => (Array.isArray(a.price) ? a.price[0] : a.price) - (Array.isArray(b.price) ? b.price[0] : b.price))
    const shoptions = stock(user_profile)
    const shoption = shoptions.find(o => o.value == selection[1]?.[0])
    const price = shoption?.pricemap ? shoption.price[selection[shoption.pricerow ?? 2]?.[0]] : shoption?.price

    //just update the shop if not buying
    if (args[2] !== 'purchase') {
        //a components v2 message can't be turned into this one, so the shop opens beside it
        if (interaction.isChatInputCommand() || v2) {
            interaction.reply({ embeds: [shopEmbed({ shoptions, selection, user_profile })], components: shopComponents({ user_profile, selection, shoptions, purchased: false }), ephemeral: !!v2 && interaction.message.flags.has(MessageFlags.Ephemeral) })
        } else {
            interaction.update({ embeds: [shopEmbed({ shoptions, selection, user_profile })], components: shopComponents({ user_profile, selection, shoptions, purchased: false }) })
        }
        return
    }

    //stale message guard: the selected item may have been removed from the shop
    //(e.g. 'rerolldaily'/'sponsorplayer' on messages posted before those options
    //were retired) — without this, shoption is undefined and the purchase throws.
    if (!shoption) {
        const notAvailable = new EmbedBuilder()
            .setTitle("<:WhyNobodyBuy:589481340957753363> Out of stock")
            .setDescription("That item is no longer sold here. Reopen the shop to browse the current stock.")
        interaction.reply({ embeds: [notAvailable], ephemeral: true })
        return
    }

    //check if nitro booster
    let afterblasterperk = playerdata.discord?.roles &&
        Object.values(playerdata.discord.roles).includes("586060902453739530") &&
        ['shuffle_banner', 'roleicon'].includes(shoption.value)

    //can't afford
    if (!exports.canAfford(user_profile, price)) {
        if (!afterblasterperk) {
            interaction.reply({ embeds: [exports.noTruguts(user_profile, price)], ephemeral: true })
            return
        }
    }

    //process purchase
    let shop_purchase = shoption.value
    if (['protocol', 'suffer'].includes(shoption.value)) {
        shop_purchase = 'autobot'
    }
    const shop_purchase_function = require(`./shop/${shop_purchase}`)
    //handlers refuse a purchase by returning false, and most of them are async -- without
    //awaiting, that false arrived as a pending Promise, which is truthy, so a refused
    //purchase was charged anyway. Every handler already returns true on success, so
    //awaiting only ever stops a charge that shouldn't have happened.
    const successful_purchase = await shop_purchase_function[shop_purchase]({ interaction, args, db, database, member_id, member_avatar, user_key, user_profile, profile_ref, botto_name, selection, shoption })

    //charge user
    if (!afterblasterperk && successful_purchase) {
        manageTruguts({
            user_profile, profile_ref, transaction: 'w', amount: price, purchase: {
                date: Date.now(),
                purchased_item: shoption.value,
                selection: shoption.pricemap ? selection[2]?.[0] ?? "" : "",
                cost: price
            }
        })
    }

    //read again, so the listing shows what was just bought
    user_profile = db.user[user_key].random
    const restocked = stock(user_profile)
    const listing = { embeds: [shopEmbed({ shoptions: restocked, selection, user_profile })], components: shopComponents({ user_profile, selection, shoptions: restocked }) }
    if (interaction.message.flags?.has(MessageFlags.Ephemeral)) {
        //a private message can't be fetched from its channel, only edited through the interaction
        await interaction.webhook.editMessage(interaction.message.id, listing).catch(error => console.log('shop listing not refreshed:', error.message))
    } else {
        editMessage(interaction.client, interaction.channel.id, interaction.message.id, listing)
    }
}