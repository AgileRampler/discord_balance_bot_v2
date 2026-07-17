/**
 * DONKBOT - MIGRATED TO MONGOOSE (MONGODB)
 * Save this code as `bot.js` or copy-paste it into your text file.
 */

require("dotenv").config();
const { 
  Client, 
  GatewayIntentBits, 
  Collection, 
  EmbedBuilder, 
  REST, 
  Routes, 
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");
const mongoose = require("mongoose");

// Initialize Discord Client
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.commands = new Collection();

// ==========================================
//         DATABASE CONNECTION & SCHEMAS
// ==========================================

mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ Connected to MongoDB successfully."))
  .catch(err => console.error("❌ MongoDB connection error:", err));

// --- Schemas ---

const UserSchema = new mongoose.Schema({
  guild_id: { type: String, required: true },
  user_id: { type: String, required: true },
  balance: { type: Number, default: 0 },
  coinflip_streak: { type: Number, default: 0 }
});
UserSchema.index({ guild_id: 1, user_id: 1 }, { unique: true });
const User = mongoose.model("User", UserSchema);

const SettingsSchema = new mongoose.Schema({
  guild_id: { type: String, required: true, unique: true },
  coinflip_enabled: { type: Boolean, default: true },
  blackjack_enabled: { type: Boolean, default: true },
  raid_enabled: { type: Boolean, default: true }
});
const Settings = mongoose.model("Settings", SettingsSchema);

const CoinflipSchema = new mongoose.Schema({
  game_id: { type: String, required: true, unique: true },
  guild_id: { type: String, required: true },
  channel_id: { type: String, required: true },
  message_id: String,
  creator_id: { type: String, required: true },
  choice: { type: String, required: true }, // "heads" or "tails"
  bet: { type: Number, required: true },
  status: { type: String, default: "open" }, // "open", "completed", "cancelled"
  created_at: { type: Number, default: Date.now }
});
const Coinflip = mongoose.model("Coinflip", CoinflipSchema);

const DuelSchema = new mongoose.Schema({
  duel_id: { type: String, required: true, unique: true },
  guild_id: { type: String, required: true },
  channel_id: { type: String, required: true },
  message_id: String,
  creator_id: { type: String, required: true },
  opponent_id: { type: String, required: true },
  bet: { type: Number, required: true },
  creator_hp: { type: Number, default: 100 },
  opponent_hp: { type: Number, default: 100 },
  turn_user_id: String,
  status: { type: String, default: "pending" }, // "pending", "active", "finished", "declined"
  winner_id: String,
  last_action_at: Number,
  expires_at: Number,
  created_at: { type: Number, default: Date.now }
});
const Duel = mongoose.model("Duel", DuelSchema);

const RaidBossSchema = new mongoose.Schema({
  raid_id: { type: String, required: true, unique: true },
  guild_id: { type: String, required: true },
  raid_channel_id: { type: String, required: true },
  raid_message_id: String,
  boss_name: { type: String, required: true },
  boss_hp: { type: Number, required: true },
  boss_max_hp: { type: Number, required: true },
  join_fee: { type: Number, required: true },
  reward_pool: { type: Number, default: 0 },
  status: { type: String, default: "open" }, // "open", "active", "defeated", "escaped"
  started_at: Number,
  ends_at: Number,
  created_at: { type: Number, default: Date.now }
});
const RaidBoss = mongoose.model("RaidBoss", RaidBossSchema);

const RaidPlayerSchema = new mongoose.Schema({
  raid_id: { type: String, required: true },
  guild_id: { type: String, required: true },
  user_id: { type: String, required: true },
  damage: { type: Number, default: 0 },
  healing: { type: Number, default: 0 },
  tanking: { type: Number, default: 0 },
  actions: { type: Number, default: 0 },
  last_action_at: { type: Number, default: 0 },
  joined_at: { type: Number, default: Date.now }
});
RaidPlayerSchema.index({ raid_id: 1, user_id: 1 }, { unique: true });
const RaidPlayer = mongoose.model("RaidPlayer", RaidPlayerSchema);

const BlackjackGameSchema = new mongoose.Schema({
  game_id: { type: String, required: true, unique: true },
  guild_id: { type: String, required: true },
  channel_id: { type: String, required: true },
  message_id: String,
  host_id: { type: String, required: true },
  buyin: { type: Number, required: true },
  status: { type: String, default: "open" }, // "open", "playing", "finished"
  dealer_hand: { type: Array, default: [] },
  deck: { type: Array, default: [] },
  pot: { type: Number, default: 0 },
  created_at: { type: Number, default: Date.now }
});
const BlackjackGame = mongoose.model("BlackjackGame", BlackjackGameSchema);

const BlackjackPlayerSchema = new mongoose.Schema({
  game_id: { type: String, required: true },
  guild_id: { type: String, required: true },
  user_id: { type: String, required: true },
  hand: { type: Array, default: [] },
  status: { type: String, default: "waiting" }, // "waiting", "playing", "stood", "busted", "blackjack"
  joined_at: { type: Number, default: Date.now }
});
BlackjackPlayerSchema.index({ game_id: 1, user_id: 1 }, { unique: true });
const BlackjackPlayer = mongoose.model("BlackjackPlayer", BlackjackPlayerSchema);

const TransactionSchema = new mongoose.Schema({
  guild_id: { type: String, required: true },
  user_id: { type: String, required: true },
  type: { type: String, required: true },
  amount: { type: Number, required: true },
  reason: String,
  created_at: { type: Number, default: Date.now }
});
const Transaction = mongoose.model("Transaction", TransactionSchema);


// ==========================================
//          DATABASE CORE UTILITIES
// ==========================================

async function getBal(guildId, userId) {
  let user = await User.findOne({ guild_id: guildId, user_id: userId });
  if (!user) {
    user = await User.create({ guild_id: guildId, user_id: userId, balance: 0 });
  }
  return user.balance;
}

async function addBal(guildId, userId, amount) {
  await User.findOneAndUpdate(
    { guild_id: guildId, user_id: userId },
    { $inc: { balance: amount } },
    { upsert: true, new: true }
  );
}

async function logTransaction(guildId, userId, type, amount, reason = "") {
  await Transaction.create({
    guild_id: guildId,
    user_id: userId,
    type,
    amount,
    reason,
    created_at: Date.now()
  });
}

async function changeBalance(guildId, userId, amount, type, reason = "") {
  await addBal(guildId, userId, amount);
  await logTransaction(guildId, userId, type, amount, reason);
}

async function getCoinflipStreak(guildId, userId) {
  const user = await User.findOne({ guild_id: guildId, user_id: userId });
  return user ? Number(user.coinflip_streak || 0) : 0;
}

async function setCoinflipStreak(guildId, userId, streak) {
  await User.findOneAndUpdate(
    { guild_id: guildId, user_id: userId },
    { $set: { coinflip_streak: streak } },
    { upsert: true }
  );
}

async function transferBalance(guildId, fromUserId, toUserId, amount, sentType, receivedType, reason) {
  if (amount <= 0) throw new Error("Amount must be more than 0.");
  if (fromUserId === toUserId) throw new Error("You cannot transfer to the same user.");

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const fromBalance = await getBal(guildId, fromUserId);
    if (fromBalance < amount) throw new Error("Insufficient balance.");

    await User.findOneAndUpdate(
      { guild_id: guildId, user_id: fromUserId },
      { $inc: { balance: -amount } },
      { session }
    );
    await Transaction.create([{ guild_id: guildId, user_id: fromUserId, type: sentType, amount: -amount, reason, created_at: Date.now() }], { session });

    await User.findOneAndUpdate(
      { guild_id: guildId, user_id: toUserId },
      { $inc: { balance: amount } },
      { upsert: true, session }
    );
    await Transaction.create([{ guild_id: guildId, user_id: toUserId, type: receivedType, amount: amount, reason, created_at: Date.now() }], { session });

    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
}

// --- Settings Utilities ---

async function checkEnabled(guildId, moduleName) {
  const settings = await Settings.findOne({ guild_id: guildId });
  if (!settings) {
    const defaultSettings = { guild_id: guildId };
    defaultSettings[`${moduleName}_enabled`] = true;
    await Settings.create(defaultSettings);
    return true;
  }
  return settings[`${moduleName}_enabled`] !== false;
}

async function setEnabled(guildId, moduleName, enabled) {
  const update = {};
  update[`${moduleName}_enabled`] = enabled;
  await Settings.findOneAndUpdate(
    { guild_id: guildId },
    { $set: update },
    { upsert: true }
  );
}

// --- Leaderboard formatting ---

async function makeLeaderboardPage(guildId, page = 0) {
  const perPage = 10;
  const total = await User.countDocuments({ guild_id: guildId });
  const maxPage = Math.max(0, Math.ceil(total / perPage) - 1);
  const safePage = Math.max(0, Math.min(page, maxPage));

  const rows = await User.find({ guild_id: guildId })
    .sort({ balance: -1 })
    .skip(safePage * perPage)
    .limit(perPage);

  const text = rows.length
    ? rows.map((r, i) => {
        const rank = safePage * perPage + i + 1;
        return `**#${rank}** <@${r.user_id}> — **${r.balance.toLocaleString()} coins**`;
      }).join("\n")
    : "No balance data found.";

  const embed = new EmbedBuilder()
    .setTitle("🏆 Balance Leaderboard")
    .setDescription(text)
    .setColor(0xffaa00)
    .setFooter({ text: `Page ${safePage + 1}/${maxPage + 1} • Total users: ${total}` });

  return { embed, page: safePage, maxPage };
}

// ==========================================
//         COMMAND DEFINITIONS & REGISTER
// ==========================================

const commandsData = [
  new SlashCommandBuilder()
    .setName("balance")
    .setDescription("Check your current balance.")
    .addUserOption(option => option.setName("target").setDescription("User to inspect")),

  new SlashCommandBuilder()
    .setName("addcoins")
    .setDescription("Admin: Grant coins to a user.")
    .addUserOption(option => option.setName("target").setDescription("User to get coins").setRequired(true))
    .addIntegerOption(option => option.setName("amount").setDescription("Amount of coins").setRequired(true)),

  new SlashCommandBuilder()
    .setName("leaderboard")
    .setDescription("Display top richest server users."),

  new SlashCommandBuilder()
    .setName("coinflip")
    .setDescription("Flip a coin and bet your coins!")
    .addIntegerOption(option => option.setName("bet").setDescription("Amount to wager").setRequired(true))
    .addStringOption(option => option.setName("choice").setDescription("Heads or Tails").setRequired(true)
      .addChoices({ name: "Heads", value: "heads" }, { name: "Tails", value: "tails" })),

  new SlashCommandBuilder()
    .setName("duel")
    .setDescription("Challenge another player to a 1v1 turn-based battle.")
    .addUserOption(option => option.setName("opponent").setDescription("User to fight").setRequired(true))
    .addIntegerOption(option => option.setName("bet").setDescription("Amount to wager").setRequired(true))
];

client.once("ready", async () => {
  console.log(`🤖 Bot online as ${client.user.tag}`);
  
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);
  try {
    console.log("🔄 Re-registering application (/) commands globally...");
    await rest.put(
      Routes.applicationCommands(client.user.id),
      { body: commandsData }
    );
    console.log("✅ Command synchronization complete!");
  } catch (error) {
    console.error("❌ Failed to sync slash commands:", error);
  }
});

// ==========================================
//          INTERACTION EXECUTION
// ==========================================

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand() && !interaction.isButton()) return;

  const { guildId, user } = interaction;

  // --- Handling Button Clicks ---
  if (interaction.isButton()) {
    const [action, duelId, targetId] = interaction.customId.split("_");

    if (action === "duelaccept") {
      await interaction.deferReply();
      const duel = await Duel.findOne({ duel_id: duelId });

      if (!duel) {
        return interaction.editReply("❌ Duel not found or expired.");
      }
      if (user.id !== duel.opponent_id) {
        return interaction.editReply("❌ You are not the opponent invited to this duel!");
      }
      if (duel.status !== "pending") {
        return interaction.editReply(`❌ This duel has already been processed (Status: ${duel.status}).`);
      }

      // Verify and remove funds from opponent
      const opponentBalance = await getBal(guildId, user.id);
      if (opponentBalance < duel.bet) {
        return interaction.editReply("❌ You do not have enough coins to match this wager.");
      }

      try {
        await changeBalance(guildId, duel.creator_id, -duel.bet, "duel_creator_bet", `Accepted duel: ${duelId}`);
        await changeBalance(guildId, duel.opponent_id, -duel.bet, "duel_opponent_bet", `Accepted duel: ${duelId}`);
      } catch (err) {
        return interaction.editReply("❌ Transaction failure occurred during matchmaking setup.");
      }

      duel.status = "active";
      duel.turn_user_id = duel.creator_id;
      await duel.save();

      const actionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`duelattack_${duelId}`).setLabel("⚔️ Attack").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`duelheal_${duelId}`).setLabel("❤️ Heal").setStyle(ButtonStyle.Success)
      );

      return interaction.editReply({
        content: `⚔️ **The Duel has begun!**\n<@${duel.creator_id}> (HP: 100) vs <@${duel.opponent_id}> (HP: 100)\n\nIt is <@${duel.creator_id}>'s turn!`,
        components: [actionRow]
      });
    }

    if (action === "duelattack" || action === "duelheal") {
      await interaction.deferReply();
      const duel = await Duel.findOne({ duel_id: duelId });

      if (!duel || duel.status !== "active") {
        return interaction.editReply("❌ Game not active or has already ended.");
      }
      if (user.id !== duel.turn_user_id) {
        return interaction.editReply("❌ It is not your turn!");
      }

      const isCreatorTurn = (user.id === duel.creator_id);
      const nextTurnUserId = isCreatorTurn ? duel.opponent_id : duel.creator_id;

      let logMessage = "";
      if (action === "duelattack") {
        const damage = Math.floor(Math.random() * 21) + 10; // 10-30 DMG
        if (isCreatorTurn) {
          duel.opponent_hp = Math.max(0, duel.opponent_hp - damage);
        } else {
          duel.creator_hp = Math.max(0, duel.creator_hp - damage);
        }
        logMessage = `⚔️ <@${user.id}> attacked and dealt **${damage}** damage!`;
      } else {
        const heal = Math.floor(Math.random() * 16) + 10; // 10-25 Heal
        if (isCreatorTurn) {
          duel.creator_hp = Math.min(100, duel.creator_hp + heal);
        } else {
          duel.opponent_hp = Math.min(100, duel.opponent_hp + heal);
        }
        logMessage = `❤️ <@${user.id}> healed for **${heal}** HP!`;
      }

      // Check Match Finish Conditions
      if (duel.creator_hp <= 0 || duel.opponent_hp <= 0) {
        const winnerId = duel.creator_hp > 0 ? duel.creator_id : duel.opponent_id;
        const reward = duel.bet * 2;

        await changeBalance(guildId, winnerId, reward, "duel_win_payout", `Won duel ${duelId}`);
        duel.status = "finished";
        duel.winner_id = winnerId;
        await duel.save();

        return interaction.editReply({
          content: `${logMessage}\n\n🏆 **MATCH OVER!** <@${winnerId}> defeated their opponent and won **${reward.toLocaleString()}** coins!`,
          components: []
        });
      }

      duel.turn_user_id = nextTurnUserId;
      await duel.save();

      const actionRow = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`duelattack_${duelId}`).setLabel("⚔️ Attack").setStyle(ButtonStyle.Danger),
        new ButtonBuilder().setCustomId(`duelheal_${duelId}`).setLabel("❤️ Heal").setStyle(ButtonStyle.Success)
      );

      return interaction.editReply({
        content: `${logMessage}\n\n🟢 Current Status:\n<@${duel.creator_id}> HP: **${duel.creator_hp}**\n<@${duel.opponent_id}> HP: **${duel.opponent_hp}**\n\nIt is now <@${nextTurnUserId}>'s turn!`,
        components: [actionRow]
      });
    }
  }

  // --- Handling Slash Commands ---
  const { commandName } = interaction;

  // 1. BALANCE
  if (commandName === "balance") {
    await interaction.deferReply();
    const targetUser = interaction.options.getUser("target") || user;
    const balance = await getBal(guildId, targetUser.id);
    return interaction.editReply({
      content: `💰 **${targetUser.username}** possesses **${balance.toLocaleString()}** coins.`
    });
  }

  // 2. ADD COINS (Admin/Config)
  if (commandName === "addcoins") {
    await interaction.deferReply();
    const targetUser = interaction.options.getUser("target");
    const amount = interaction.options.getInteger("amount");

    await changeBalance(guildId, targetUser.id, amount, "admin_deposit", `Deposited by ${user.tag}`);
    return interaction.editReply(`✅ Credited **${amount.toLocaleString()}** coins to <@${targetUser.id}>.`);
  }

  // 3. LEADERBOARD
  if (commandName === "leaderboard") {
    await interaction.deferReply();
    const { embed } = await makeLeaderboardPage(guildId, 0);
    return interaction.editReply({ embeds: [embed] });
  }

  // 4. COINFLIP
  if (commandName === "coinflip") {
    await interaction.deferReply();
    if (!(await checkEnabled(guildId, "coinflip"))) {
      return interaction.editReply("❌ The Coinflip game is currently disabled on this server.");
    }

    const bet = interaction.options.getInteger("bet");
    const choice = interaction.options.getString("choice");

    if (bet <= 0) return interaction.editReply("❌ Wager value must be positive.");

    const currentBal = await getBal(guildId, user.id);
    if (currentBal < bet) return interaction.editReply("❌ Insufficient balance.");

    const outcome = Math.random() < 0.5 ? "heads" : "tails";
    const won = outcome === choice;

    if (won) {
      const currentStreak = await getCoinflipStreak(guildId, user.id);
      const newStreak = currentStreak + 1;
      await setCoinflipStreak(guildId, user.id, newStreak);
      await changeBalance(guildId, user.id, bet, "coinflip_win", `Coinflip Win! Streak: ${newStreak}`);

      return interaction.editReply(`🪙 The coin landed on **${outcome}**!\n🎉 **You Won!** You gained **${bet.toLocaleString()}** coins! (Current Streak: **${newStreak}**)`);
    } else {
      await setCoinflipStreak(guildId, user.id, 0);
      await changeBalance(guildId, user.id, -bet, "coinflip_lose", `Coinflip Loss`);

      return interaction.editReply(`🪙 The coin landed on **${outcome}**.\n😢 **You Lost.** You lost **${bet.toLocaleString()}** coins.`);
    }
  }

  // 5. DUEL CHALLENGE
  if (commandName === "duel") {
    await interaction.deferReply();
    const opponent = interaction.options.getUser("opponent");
    const bet = interaction.options.getInteger("bet");

    if (opponent.id === user.id) return interaction.editReply("❌ You cannot duel yourself!");
    if (bet <= 0) return interaction.editReply("❌ Minimum duel wager must be greater than 0.");

    const userBal = await getBal(guildId, user.id);
    if (userBal < bet) return interaction.editReply("❌ You do not have enough coins to cover your own bet.");

    const opponentBal = await getBal(guildId, opponent.id);
    if (opponentBal < bet) return interaction.editReply("❌ Your opponent does not have enough coins to accept this bet.");

    const duelId = `duel_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    await Duel.create({
      duel_id: duelId,
      guild_id: guildId,
      channel_id: interaction.channelId,
      creator_id: user.id,
      opponent_id: opponent.id,
      bet,
      status: "pending"
    });

    const actionRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`duelaccept_${duelId}_${opponent.id}`)
        .setLabel("Accept Duel Request")
        .setStyle(ButtonStyle.Primary)
    );

    return interaction.editReply({
      content: `⚔️ <@${user.id}> has challenged <@${opponent.id}> to a match for **${bet.toLocaleString()}** coins!\nClick the button below within 5 minutes to accept!`,
      components: [actionRow]
    });
  }
});

// Start the Bot Instance
client.login(process.env.DISCORD_TOKEN);