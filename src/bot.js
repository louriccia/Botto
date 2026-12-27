require('dotenv').config({ path: __dirname + '/../.env' })

const { testing } = require('../config.js')

const { dailyChallenge, monthlyChallenge, completeRepairs, refreshDailyReroll } = require("./interactions/challenge/functions.js")
const { settleOpenings } = require('./interactions/syndicate/opening.js')
const { swe1r_guild, test_guild } = require('./data/discord/guild.js')
const { scan_streams } = require('./twitch.js')
const { drops } = require('./auto/drops.js')
const { scam, fakeStream } = require('./auto/scam.js')
const { update_users } = require('./auto/update_users.js')
const { botto_chat } = require('./auto/chat.js')
const { join_message } = require('./auto/join.js')
const { get_user_key_by_discord_id, initializePlayer, initializeUser } = require('./user.js')
const { loadStaticData } = require('./loadStaticData');
const cache = require('./cache.js');
const { leaderboardCache } = require('./services/tourneyCache.js')

//openai
const OpenAI = require("openai")
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY // This is also the default, can be omitted
});

const fs = require('fs');
const { Client, Events, GatewayIntentBits, Partials, Collection } = require('discord.js')
const { errorMessage } = require('./data/flavor/error.js')
const { log_preview } = require('./papertrail.js')
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.MessageContent
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

client.channelToMatch = new Map()

//add commands to client
const commandFiles = fs.readdirSync(__dirname + '/commands/').filter(file => file.endsWith('.js'));
client.commands = new Collection();
for (const file of commandFiles) {
    const command = require(__dirname + `/commands/${file}`);
    if ('data' in command && 'execute' in command) {
        client.commands.set(command.data.name, command);
    } else {
        console.log(`[WARNING] The command at ${file} is missing a required "data" or "execute" property.`);
    }
}

//add buttons to client
const buttonFiles = fs.readdirSync(__dirname + '/interactions').filter(file => file.endsWith('.js'));
client.buttons = new Collection();
for (const file of buttonFiles) {
    const button = require(__dirname + `/interactions/${file}`);
    client.buttons.set(button.name, button);
}

//firebase
const { db, database } = require('./firebase.js')
const { WhyNobodyBuy } = require('./data/discord/emoji.js')
const { requestWithUser, axiosClient } = require('./axios.js')
const { initSseClient, onAction } = require('./sseClient.js')
const { startApi } = require('./api/index.js')
const { registerSseHandlers } = require('./sseHandlers.js')

//banned
const banned = []

function switchGuard(guildId) {
    if (testing) {
        return guildId == test_guild
    }
    return guildId !== test_guild
}

//interactions
client.on(Events.InteractionCreate, async interaction => {
    try {
    if (!switchGuard(interaction.guildId)) return;

    if (interaction.isAutocomplete()) return;
    //log command
    console.log(interaction.isChatInputCommand() ? 'slash' :
        interaction.isButton() ? 'button' :
            interaction.isMessageComponent() ? 'message_component' :
                interaction.isModalSubmit() ? 'modal_submit' :
                    'other', interaction.isChatInputCommand() ? interaction?.commandName?.toLowerCase() : interaction.customId, interaction.member?.displayName ?? interaction.user.displayName)

    const member_id = interaction.member?.id ?? interaction.user.id

    if (banned.includes(member_id)) {
        await interaction.reply({ content: `${WhyNobodyBuy} Get lost!`, ephemeral: true })
        return
    }

    //prepare profile

    const member_name = interaction.member?.displayName
    const member_avatar = await interaction.member?.displayAvatarURL() ?? await interaction.user.displayAvatarURL()

    //database might be down
    if (!database) {
        await interaction.reply({ content: 'Impossible, the archives must be... down?', ephemeral: true })
        return
    }

    //find player in userbase
    let user_key = get_user_key_by_discord_id(db, member_id)
    if (!user_key) {
        user_key = await initializeUser(database.ref('users'), member_id, member_name)
    }
    let user_profile = db.user[user_key]?.random
    if (!user_profile) {
        user_profile = initializePlayer(database.ref(`users/${user_key}/random`), member_name)
    }

    const userSnapshot = {
        username: interaction.member?.displayName ?? interaction.user.username,
        avatar: member_avatar,
        id: member_id
    }

    //command handler
    //
    // An Activity's entry point is a command, but *not* a chat input one — `isChatInputCommand()`
    // is false for it, so without this branch it would fall through to the component handler below
    // and throw on a `customId` that command interactions do not have.
    if (interaction.isCommand() && !interaction.isChatInputCommand() && !interaction.isContextMenuCommand()) {
        const command = interaction.commandName?.toLowerCase();
        if (!command || !client.commands.has(command)) return;
        try {
            await client.commands.get(command).execute({ client, interaction, database, db, member_id, member_name, member_avatar, user_key, user_profile, userSnapshot });
        } catch (error) {
            reportError(`Entry point: ${command}`, error);
        }
    } else if (interaction.isChatInputCommand()) {
        const command = interaction.commandName.toLowerCase();

        if (!client.commands.has(command)) {
            console.log('command does not exist')
            return;
        }
        try {
            await client.commands.get(command).execute({ client, interaction, database, db, member_id, member_name, member_avatar, user_key, user_profile, userSnapshot });
        } catch (error) {
            reportError(`Command: ${command}`, error);
            try {
                const msg = { content: "`Error: Command failed to execute `\n" + errorMessage[Math.floor(Math.random() * errorMessage.length)] };
                if (interaction.replied || interaction.deferred) {
                    await interaction.followUp({ ...msg, ephemeral: true });
                } else {
                    await interaction.reply({ ...msg, ephemeral: true });
                }
            } catch (_) {}
        }
    } else {
        let split = interaction.customId.split("_")
        const name = split[0]
        const args = split.slice(1)

        try {
            await client.buttons.get(name).execute({ client, interaction, args, database, db, member_id, member_name, member_avatar, user_key, user_profile, userSnapshot });
        } catch (error) {
            reportError(`Button: ${name}`, error);
        }
    }
    } catch (error) {
        reportError('Interaction', error);
    }
})

//autocomplete
client.on(Events.InteractionCreate, async interaction => {
    if (!switchGuard(interaction.guildId)) return;

    if (interaction.isAutocomplete()) {
        const command = interaction.client.commands.get(interaction.commandName);

        if (!command) {
            console.error(`No command matching ${interaction.commandName} was found.`);
            return;
        }

        try {
            await command.autocomplete(interaction);
        } catch (error) {
            console.error(error);
        }
    }
});

client.once(Events.ClientReady, async () => {
    console.log('Ready!')
    require('./interactions/challenge/nav.js').warmLengths()

    // reset bot nickname and avatar on startup
    try {
        const guild = await client.guilds.fetch(testing ? test_guild : swe1r_guild)
        const me = await guild.members.fetchMe()
        if (me.nickname) await me.setNickname(null)
    } catch (err) {
        console.error('Failed to reset nickname/avatar:', err)
    }

    //delete last bot message in bot log channel
    if (!testing) {
        client.channels.cache.get("444208252541075476").messages.fetch({ limit: 1 }).then(messages => {
            let lastMessage = messages.first();

            if (lastMessage.author.bot) {
                lastMessage.delete().catch(err => console.log(err));
            }
        }).catch(console.error);
    }

    log_preview(client)
    update_users(client)

    // Fire-and-forget: triggers the API to walk all matches once and precompute every
    // leaderboard bucket so the first user-triggered race view is a hot cache hit.
    leaderboardCache.warm().catch(() => { })

    // The bot's own HTTP surface, backing the chance cube Discord Activity. Started here rather
    // than at module load so it can answer for the client's readiness, and because everything it
    // serves reads the Firebase mirror that is warm by now. See src/api/index.js for why it lives
    // in this process rather than in botto-api.
    startApi({ client, db, database })

    const minuteUpdater = async () => {
        try {
            //botto-api may have been unreachable at boot; without tracks the
            //track selectors render with zero options, which Discord rejects
            if (!cache.tracks.length) {
                loadStaticData().catch(err => console.error('[minuteUpdater] loadStaticData retry failed:', err?.message ?? err))
            }
            Object.keys(db.user).filter(key => db.user[key]?.random?.items).forEach(key => completeRepairs({ user_profile: db.user[key].random, profile_ref: database.ref(`users/${key}/random`), client, member: db.user[key].discordID }))

            if (!testing) {
                scan_streams(client);
                dailyChallenge({ client, db, challengesref: database.ref('challenge/challenges') })
                monthlyChallenge({ client, db, challengesref: database.ref('challenge/challenges'), database })
                //the daily's reroll button is a snapshot of a price and a window that
                //both move on without it; this takes it down when the window closes and
                //corrects the label when a reroll changes the price
                refreshDailyReroll({ client, db, challengesref: database.ref('challenge/challenges') })
                    .catch(err => console.error('[minuteUpdater] refreshDailyReroll failed:', err?.message ?? err))
                settleOpenings({ client, db, database })
                    .catch(err => console.error('[minuteUpdater] settleOpenings failed:', err?.message ?? err))
            }
        } catch (error) {
            reportError('Minute Updater', error);
        }
    }

    // Non-fatal: if botto-api is unreachable at boot, log and continue so the
    // rest of startup (cron, stream scanning, match hydration) still runs.
    try {
        await loadStaticData();
    } catch (err) {
        console.error('[startup] loadStaticData failed, continuing:', err?.message ?? err);
    }
    setInterval(minuteUpdater, 1000 * 60)

    // hydrate match cache so post-restart button presses don't fall back to the selector.
    // Cold-start API calls can exceed the default 10s axios timeout, so use a longer
    // per-request timeout and retry with backoff in the background instead of giving up.
    const TOURNEY_STATE_CANCELLED = 99
    const TOURNEY_STATE_POST_MATCH = 6
    // Marks hydration completion so tourney interaction handlers can short-circuit during
    // startup and ask the user to wait, instead of racing the API for /matches and timing
    // out (which would otherwise hand them the match-selector and orphan the live match).
    client.matchCacheHydrated = false
    const hydrateMatches = async (attempt = 1) => {
        try {
            // Unfinished matches only: the full list is 22MB and holds up botto-api for ~40s
            const res = await axiosClient.get('/matches', {
                params: { status_in: '0,1,2,3,4,5', _limit: 100, _sort: 'displayDate', _order: 'desc' },
                timeout: 30_000,
            })
            const matches = res.data?.data ?? []
            let count = 0
            for (const m of matches) {
                if (m.channelId && ![TOURNEY_STATE_CANCELLED, TOURNEY_STATE_POST_MATCH].includes(m.status)) {
                    client.channelToMatch.set(m.channelId, m)
                    count++
                }
            }
            console.log(`[startup] hydrated ${count} active matches (attempt ${attempt})`)
            // Prime the play-side matches cache so the first "Change Match" click after
            // restart doesn't pay the cold-start API cost re-fetching this same list.
            client.matchesListCache = { matches: matches.slice(0, 24), expiresAt: Date.now() + 10_000 }
            client.matchCacheHydrated = true
        } catch (err) {
            const willRetry = attempt < 5
            console.error(`[startup] match cache hydrate attempt ${attempt} failed${willRetry ? ', will retry' : ''}: ${err.message}`)
            if (willRetry) {
                const delaySec = Math.min(60, 5 * attempt)
                setTimeout(() => { hydrateMatches(attempt + 1).catch(() => { }) }, delaySec * 1000)
            } else {
                // Out of retries — let the cache start serving (selector flow remains the
                // backstop) so users aren't blocked indefinitely.
                client.matchCacheHydrated = true
            }
        }
    }
    hydrateMatches().catch(() => { })

    if (process.env.ENABLE_CRON === 'true') {
        // Register jobs from src/cron/jobs/* then start the scheduler.
        // Jobs are expected to self-register with scheduler.register() on require.
        require('./cron/jobs')
        require('./cron/scheduler').start(client)

        // Reactive (SSE) cron subscriptions — e.g. post match results on
        // match.verifyResults. Only attach if the SSE client is also running.
        if (process.env.ENABLE_SSE === 'true') {
            require('./cron/sseSubscriptions').start(client)
        }
    }

    if (process.env.ENABLE_SSE === 'true') {
        const logEvent = (event) => {
            console.log(`[sse] seq=${event.seq} ${event.entity}.${event.action} topic=${event.topic ?? '-'} source=${event.payload?.source ?? '-'}`)
        }
        for (const prefix of ['match.*', 'tournament.*', 'ruleset.*', 'user.*', 'racer.*', 'track.*']) {
            onAction(prefix, logEvent)
        }
        registerSseHandlers(client)
        initSseClient()
    }
})

client.on(Events.GuildMemberAdd, (guildMember) => { //join log
    if (testing) return;
    join_message(client, guildMember)
})

client.on(Events.MessageReactionAdd, async (reaction, user) => {

    // When a reaction is received, check if the structure is partial
    if (user.bot || banned.includes(user.id)) {
        return
    }

    if (reaction.partial) {
        // If the message this reaction belongs to was removed, the fetching might result in an API error which should be handled
        try {
            await reaction.fetch();
        } catch (error) {
            console.error('Something went wrong when fetching the message:', error);
            // Return as `reaction.message.author` may be undefined/null
            return;
        }
    }

    if (!switchGuard(reaction.message.guild.id)) return;

    const authorProfile = Object.values(db.user).find(u => u.discordID == user.id)
    if (!authorProfile?.random?.effects?.botto_buddy) {
        return
    }

    try {
        requestWithUser({
            method: 'get',
            url: '/users',
            query: { discordId: reaction.message.author.id },
        }).then(async data => {
            const user = data?.data?.[0]
            if (user?.settings?.botto?.allowReactions === false) {
                return
            }
            await reaction.message.react(reaction.emoji);
        }).catch(err => {
            console.error('Error fetching user settings:', err)
            return
        })
    } catch (error) {
        console.error('Failed to react to message:', error);
        return;
    }
});

client.on(Events.MessageDelete, async messageDelete => {
    if (!switchGuard(messageDelete.guild.id)) return;

    if (messageDelete.author?.bot || messageDelete.channel.type !== "text") {
        return
    }

    if (messageDelete.guild.id == swe1r_guild && messageDelete.channelId !== "444208252541075476") {
        var channelname = ""
        for (var i = 0; i < discordchannels.length; i++) {
            if (discordchannels[i].id == messageDelete.channel.id) {
                channelname = discordchannels[i].name
            }
        }
        var data = {
            user: messageDelete.author.id,
            name: messageDelete.author.username,
            date: messageDelete.createdTimestamp,
            action: "deleted message",
            message: messageDelete.content,
            channel: messageDelete.channel.id,
            channel_name: channelname
        }
        database.ref('log').push(data);
    }
});

client.on(Events.MessageCreate, async function (message) {
    if (!switchGuard(message.guild.id)) return;

    if (message.author.bot || banned.includes(message.author.id)) return; //trumps any command from executing from a bot message

    if (message.partial) {
        // If the message this reaction belongs to was removed, the fetching might result in an API error which should be handled
        try {
            await message.fetch();
        } catch (error) {
            console.error('Something went wrong when fetching the message:', error);
            // Return as `reaction.message.author` may be undefined/null
            return;
        }
    }

    // custom kill command
    if (message.content.toLowerCase() == `!kill` && message.channelId == "444208252541075476") {
        message.channel.send("Come back when you got some money!")
        client.destroy()
        return
    }

    //drops
    try { await drops(client, message) } catch (error) { reportError('Drops', error) }
    try { await scam(client, message) } catch (error) { reportError('Scam', error) }
    try { await fakeStream(client, message) } catch (error) { reportError('Fake Stream', error) }
    try { await botto_chat(message, db, openai) } catch (error) { reportError('Chat', error) }
})


// Global error handling — prevent crashes and report to droid testing channel when live
//Discord stops listening for a response three seconds after it hands us an interaction,
//and it only accepts one. A press that arrives while the process is busy -- or a second
//press of a button whose first press is still working -- comes back 10062/40060 no matter
//what we do, and there is nothing left to do about it by the time we hear. Console only,
//so the log channel stays readable for the errors that are actually ours to fix.
const EXPECTED_INTERACTION_CODES = [10062, 40060];

async function reportError(label, error) {
    console.error(`[${label}]`, error);
    if (EXPECTED_INTERACTION_CODES.includes(error?.code)) {
        return;
    }
    if (!testing) {
        try {
            const channel = client.channels?.cache?.get("444208252541075476");
            if (channel) {
                const stack = error?.stack || String(error);
                await channel.send(`**${label}**\n\`\`\`\n${stack.slice(0, 1900)}\n\`\`\``);
            }
        } catch (e) {
            console.error('Failed to report error to Discord:', e);
        }
    }
}

process.on('uncaughtException', (error) => {
    reportError('Uncaught Exception', error);
});

process.on('unhandledRejection', (error) => {
    reportError('Unhandled Rejection', error);
});

client.on('error', (error) => {
    reportError('Client Error', error);
});

client.login(process.env.token);