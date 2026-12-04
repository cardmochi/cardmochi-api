// A minimal Discord bot: /price <card> answers with the CardMochi price of the best match.
//   npm install
//   DISCORD_TOKEN=... DISCORD_APP_ID=... DISCORD_GUILD_ID=... CARDMOCHI_KEY=cm_live_... node bot.js
// The slash command is registered on one server (DISCORD_GUILD_ID) so it shows up at once.
// Free plan: the "Prices from CardMochi" link in each answer is required; the Free plan is for non-commercial bots.
const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder } = require('discord.js');

const { DISCORD_TOKEN, DISCORD_APP_ID, DISCORD_GUILD_ID, CARDMOCHI_KEY } = process.env;
if (!DISCORD_TOKEN || !DISCORD_APP_ID || !DISCORD_GUILD_ID || !CARDMOCHI_KEY) {
  console.error('Set DISCORD_TOKEN, DISCORD_APP_ID, DISCORD_GUILD_ID and CARDMOCHI_KEY.');
  process.exit(1);
}

const SYM = { JPY: '¥', USD: '$', EUR: '€' };
const fmt = f => !f || f.value == null ? '—'
  : `${f.approx ? '≈' : ''}${SYM[f.currency]}${f.value.toLocaleString('en', { maximumFractionDigits: f.currency === 'JPY' ? 0 : 2 })} · ${f.confidence}`;

// the data changes daily (US / Europe) and weekly (Japan): a small in-memory cache saves calls (Free = 1,000 a day, 10 a minute)
const cache = new Map();
async function search(q) {
  const k = q.toLowerCase(), hit = cache.get(k);
  if (hit && Date.now() - hit.at < 6 * 3600e3) return hit.body;
  const url = new URL('https://cardmochi.com/api/v1/search/');
  url.searchParams.set('q', q); url.searchParams.set('limit', '3');
  const res = await fetch(url, { headers: { Authorization: `Bearer ${CARDMOCHI_KEY}` } });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ? body.error.message : `HTTP ${res.status}`);
  cache.set(k, { body, at: Date.now() });
  return body;
}

const command = new SlashCommandBuilder().setName('price').setDescription('CardMochi price of a Japanese Pokémon or One Piece card')
  .addStringOption(o => o.setName('card').setDescription('Name, number or id, e.g. "リザードン SV2a" or OP05-119').setRequired(true).setMinLength(2).setMaxLength(100));

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.on('interactionCreate', async i => {
  if (!i.isChatInputCommand() || i.commandName !== 'price') return;
  await i.deferReply();
  try {
    const { data, meta } = await search(i.options.getString('card'));
    if (!data.length) return i.editReply('No card found.');
    const c = data[0];
    const embed = new EmbedBuilder()
      .setTitle(`${c.name.en || c.name.ja} · ${c.id}`)
      .setDescription(`${c.rarity || ''} · ${c.version}${meta.total > 1 ? ` · ${meta.total} matches, showing the first` : ''}\n[Prices from CardMochi](https://cardmochi.com)`)
      .addFields(
        { name: 'Japan', value: fmt(c.price.jp), inline: true },
        { name: 'US', value: fmt(c.price.us), inline: true },
        { name: 'Europe', value: fmt(c.price.eu), inline: true },
      )
      .setFooter({ text: `Data published ${meta.published}` });
    await i.editReply({ embeds: [embed] });
  } catch (e) {
    await i.editReply(`Could not get a price: ${e.message}`);
  }
});

(async () => {
  await new REST().setToken(DISCORD_TOKEN).put(Routes.applicationGuildCommands(DISCORD_APP_ID, DISCORD_GUILD_ID), { body: [command.toJSON()] });
  await client.login(DISCORD_TOKEN);
  console.error('Bot ready: try /price in your server.');
})();
