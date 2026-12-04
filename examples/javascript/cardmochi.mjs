// Minimal CardMochi Price API client: Node 18+ (built-in fetch), no dependencies.
//   export CARDMOCHI_KEY=cm_live_...      (from https://cardmochi.com/account/api.html)
//   node cardmochi.mjs                     looks up a One Piece parallel and lists a set
// Call the API from your server, not from a public web page: a key in a page can be read by its visitors.
// Free plan: show "Prices from CardMochi" with a link to https://cardmochi.com wherever you display the prices.

const BASE = process.env.CARDMOCHI_BASE || 'https://cardmochi.com/api/v1';
const KEY = process.env.CARDMOCHI_KEY;
if (!KEY) { console.error('Set CARDMOCHI_KEY to your API key.'); process.exit(1); }

export async function call(path, params = {}, retried = false) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${KEY}` } });
  const body = await res.json().catch(() => ({}));
  if (res.ok) return body;
  // a burst over the minute's limit: wait the Retry-After seconds once; a day's quota (quota_exceeded) is not retried
  if (res.status === 429 && body.error?.code === 'rate_limited' && !retried) {
    await new Promise(r => setTimeout(r, Number(res.headers.get('Retry-After') || 6) * 1000));
    return call(path, params, true);
  }
  throw new Error(`${res.status} ${body.error?.code}: ${body.error?.message}`);
}

const SYM = { JPY: '¥', USD: '$', EUR: '€' };
export const fmt = f => !f || f.value == null ? 'no figure'
  : `${f.approx ? '≈' : ''}${SYM[f.currency]}${f.value.toLocaleString('en', { maximumFractionDigits: f.currency === 'JPY' ? 0 : 2 })} (${f.confidence}, ${f.date})`;

if (import.meta.url === `file://${process.argv[1]}`) {
  // one version: Monkey.D.Luffy OP05-119, first parallel; ?currency=GBP adds the figures in pounds (a conversion, not a market price)
  const { data: card, meta } = await call('/cards/OP05-119_p1/', { currency: 'GBP' });
  console.log(`${card.id} ${card.name.en} / ${card.name.ja}`);
  for (const m of ['jp', 'us', 'eu']) console.log(`  ${m}: ${fmt(card.price[m])}${card.converted[m] ? `  ~£${card.converted[m].GBP}` : ''}`);

  // a whole set in one call; the data changes daily at most, so cache it on your side (send If-None-Match for a 304)
  const { data: set } = await call('/sets/onepiece/OP-05/');
  const top = set.cards.filter(c => c.price.jp).sort((a, b) => b.price.jp.value - a.price.jp.value).slice(0, 5);
  console.log(`\n${set.name.en}: ${set.versions} versions, top 5 in Japan`);
  for (const c of top) console.log(`  ${c.id.padEnd(14)} ${fmt(c.price.jp)}`);
  if (meta.attribution) console.log('\n' + meta.attribution);
}
