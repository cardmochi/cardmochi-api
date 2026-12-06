# CardMochi Price API

Prices for **Japanese Pokémon and One Piece card prints**, in yen, with US-dollar and euro figures where those markets have one. Japanese prints only: English prints are not in the API. Every card version (regular print, each parallel, each finish) is its own record, and so is every sealed box, pack and deck. Each figure carries a confidence (`high`, `medium`, `low`) and a date.

- API page (plans, keys, terms in brief): https://cardmochi.com/api/
- OpenAPI 3.1 spec: [`openapi.yaml`](openapi.yaml)
- Moving from pokemontcg.io: [`MIGRATING-FROM-POKEMONTCG-IO.md`](MIGRATING-FROM-POKEMONTCG-IO.md)
- MCP server for AI assistants (Claude, Cursor): [`mcp.md`](mcp.md)

This repository holds the spec, the docs and small examples. The API itself runs at `https://cardmochi.com/api/v1/`.

## What a record looks like

`GET /cards/SV2a-201/` (Charizard ex, Special illustration rare, Pokémon Card 151, Japanese print). The figures below come from a real weekly build; live values move every week.

```json
{
  "data": {
    "id": "SV2a-201",
    "game": "pokemon",
    "set": "SV2a",
    "number": "201",
    "name": { "en": "Charizard ex", "ja": "リザードンex" },
    "rarity": "Special illustration rare",
    "version": "regular",
    "language": "ja",
    "kind": "card",
    "price": {
      "jp": { "value": 44460, "currency": "JPY", "confidence": "high", "date": "2026-11-29", "approx": false },
      "us": { "value": 350, "currency": "USD", "confidence": "low", "date": "2026-11-30", "approx": true },
      "eu": { "value": 340, "currency": "EUR", "confidence": "low", "date": "2026-11-30", "approx": true }
    },
    "converted": {
      "at": "2026-12-02",
      "note": "converted at the European Central Bank rate: not a market price",
      "jp": { "approx": false, "USD": 275.54, "EUR": 253.81 },
      "us": { "approx": true, "JPY": 56500, "EUR": 320 },
      "eu": { "approx": true, "JPY": 59600, "USD": 370 }
    }
  },
  "meta": {
    "api": "v1",
    "published": "2026-12-03",
    "tier": "free",
    "licence": "Non-commercial use only. Attribution required: \"Prices from CardMochi\" with a link to cardmochi.com.",
    "attribution": "Prices from CardMochi (cardmochi.com)"
  }
}
```

- `price.jp`, `price.us`, `price.eu`: the CardMochi price in that market, from that market's own data only, or `null` when the market has no figure. A converted Japanese price is never passed off as a US or Europe price.
- `confidence`: `high` and `medium` figures rest on several agreeing data points, `low` on a single one or on ones that disagree. A low figure is rounded and has `"approx": true`. Add `?min_confidence=medium` to blank out the low ones (`"value": null`, the rest of the figure kept).
- `date`: the oldest read behind the figure (Japan time).
- `converted`: each figure in other currencies at the European Central Bank rate. `?currency=GBP` (or AUD, CAD, HKD, KRW, MYR, PHP, SGD, THB…; `GET /meta` lists them) converts into that one currency instead.

The CardMochi price is CardMochi's own estimate. The method is proprietary: the API never returns a source, a shop, a listing or a raw sale.

## Endpoints

Base URL `https://cardmochi.com/api/v1/`. JSON. Every path takes an optional trailing slash.

| Endpoint | What | Plan |
|---|---|---|
| `GET /cards/{id}` | One card version or sealed product (`?id=` form: `GET /cards/?id=E3-088%7C1ed`) | All |
| `GET /search?q=…` | Versions by name, number or id, English or Japanese (`game`, `set`, `limit` 1 to 50) | All |
| `GET /sets` | Every set, its names and how many versions it has | All |
| `GET /sets/{game}/{set}` | One set with all its version records | All |
| `GET /sealed` | Every booster box, pack and deck | All |
| `GET /cards/{id}/history` | Each published change of a version's figures: the last 7 days on Free, 90 days on Developer, everything since 1 Dec 2026 on Pro | All |
| `GET /bulk/{game}?page=N` | Every version of a game, 2,000 a page | Pro |
| `GET /meta` | When the data was last published, how many versions have a figure | No key |

`game` is `pokemon` or `onepiece`. Ids: One Piece uses Bandai's id (`OP05-119`, `OP05-119_p1` for the first parallel); Pokémon uses the set code and number (`SV2a-201`), plus `|<finish>` for a finish other than regular (`E3-088|1ed`, URL-encoded `%7C`).

## MCP server (AI assistants)

The same data as a remote MCP server at `https://cardmochi.com/mcp/` (Streamable HTTP), with the same key as a Bearer header: six read-only tools (`search_cards`, `get_card_price`, `list_sets`, `get_set`, `get_sealed_prices`, `get_price_history`: its history window depends on your plan, Free 7 days, Developer 90, Pro full). Each tool call is one call on your plan's day. Setup for Claude Code, Claude Desktop and Cursor: [`mcp.md`](mcp.md); registry entry: [`server.json`](server.json).

## Webhooks (Developer and Pro)

After each publish (Japan weekly, US & Europe daily), one signed `POST` per endpoint with the price moves your filters and `markets` match (`"markets": ["jp"]` = no daily US / Europe deliveries): `price_moved` (your threshold, in % or yen, up, down or any), `confidence_changed`, `card_added`, `card_delisted`, per market. Create and manage endpoints with your key (`POST /webhooks`, `GET /webhooks`, `PATCH` / `DELETE /webhooks/{id}`, `POST /webhooks/{id}/test`, `POST /webhooks/{id}/rotate-secret`) or in My Account → API & billing. Developer: 2 endpoints, 10 filter rules each, 500 versions, 2,000 changes a publish; Pro: 10 endpoints, 100 rules, every card, 50,000 changes. Over the cap the payload says `"truncated": true`.

- An endpoint starts after its test ping: answer `2xx` with the ping's `challenge` in your body.
- `https` on port 443 and a public address only (checked again at every delivery). No redirect is followed.
- Answer `2xx` within 10 s. We retry after 1 min, 10 min, 1 h and 6 h; `410 Gone` stops deliveries; two publishes in a row that failed every attempt disable the endpoint (no backfill once re-enabled).
- A week whose data looks broken (over 20% of a market's figures gone, or over half the versions changed) sends nothing rather than a flood.
- More than 500 changes = several POSTs (`batch_seq` of `batch_total`, at most 1 MB each). Dedupe on `event_id` + `batch_seq`.

Verify every delivery (`X-CardMochi-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, t + "." + raw body)>`; during a secret rotation there are two `v1`, one per secret, for 24 hours):

```js
const crypto = require('crypto');
function verify(secret, header, rawBody, toleranceSec = 300) {
  const parts = header.split(',').map(p => p.split('=')), t = Number((parts.find(p => p[0] === 't') || [])[1]);
  if (!Number.isInteger(t) || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;   // the 5-minute replay window
  const want = Buffer.from(crypto.createHmac('sha256', secret).update(t + '.' + rawBody).digest('hex'));
  return parts.some(([k, v]) => k === 'v1' && v && v.length === want.length && crypto.timingSafeEqual(Buffer.from(v), want));
}
```

## Plans

| Plan | Price | Calls a day | Calls a minute | Price history | Bulk | Use |
|---|---|---|---|---|---|---|
| Free | ¥0 | 1,000 | 10 | 7 days (200 history calls a day) | no | non-commercial, attribution required |
| Developer | ¥2,900 / month | 20,000 | 120 | 90 days | no | commercial |
| Pro | ¥7,400 / month | 200,000 | 600 | full | yes | commercial |
| Business | contact us | agreed | agreed | full | yes | written licence |

The history window counts calendar days in Japan time (JST) back from today; a cut answer says so (`window_days`, `truncated`, `earliest_available`, `upgrade`). Improvements to a plan apply to existing users at once. Reductions apply only after at least 30 days' email notice and, for a paid plan, from your next renewal after that notice.

A day runs 00:00 to 24:00 UTC. Every keyed answer carries `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`; a 429 adds `Retry-After`. Current plans and terms: https://cardmochi.com/api/#plans and https://cardmochi.com/legal.html#api-plans.

## Quick start

1. Sign in on cardmochi.com with a confirmed email and create a key in **My Account → API & billing** (https://cardmochi.com/account/api.html). It is shown once: keep it in an environment variable.
2. Call the API with the key in a header, never in the URL:

```sh
export CARDMOCHI_KEY=cm_live_...
curl https://cardmochi.com/api/v1/cards/OP05-119_p1/ -H "Authorization: Bearer $CARDMOCHI_KEY"
```

```js
const res = await fetch("https://cardmochi.com/api/v1/cards/OP05-119_p1/", {
  headers: { Authorization: `Bearer ${process.env.CARDMOCHI_KEY}` },
});
const { data } = await res.json();
console.log(data.price.jp); // { value: 23540, currency: "JPY", confidence: "medium", ... }
```

`X-API-Key: <key>` works too. Browser calls are allowed (CORS), but a key in a public web page can be read by its visitors: call the API from your server.

Examples you can run: [`examples/python`](examples/python) (standard library only), [`examples/javascript`](examples/javascript) (Node 18+, no dependencies), [`examples/discord-bot`](examples/discord-bot) (a `/price` slash command, discord.js).

## Freshness and caching

**Japan weekly, US & Europe daily, every figure dated.** The Japan figures are rebuilt every Sunday (Japan time), the US and Europe figures every day. Every figure has its own `date`, and `GET /meta` (no key, no quota) tells you when the data was last published and when each market was last refreshed (`last_jp_update`, `last_us_update`, `last_eu_update`): check it before you refetch. Answers carry an `ETag`; send `If-None-Match` to get a `304` (it still counts as a call). Cache freely on your side.

## Attribution (Free plan)

The Free plan requires a visible, linked "Prices from CardMochi" wherever the prices appear. Copy one of these:

```html
<a href="https://cardmochi.com">Prices from CardMochi</a>
```

```md
[Prices from CardMochi](https://cardmochi.com)
```

In a Discord embed, put the Markdown link in the description (embed footers can't hold links). Paid plans don't need it.

## Errors

```json
{ "error": { "status": 401, "code": "invalid_key", "message": "This API key is not valid." } }
```

| Status | Codes |
|---|---|
| 400 | `bad_request`, `bad_currency`, `bad_min_confidence`, `key_in_url` |
| 401 | `missing_key`, `invalid_key`, `key_revoked` |
| 403 | `tier_required` (bulk below Pro; not counted) |
| 404 | `not_found` |
| 405 | `method_not_allowed` |
| 429 | `rate_limited` (wait `Retry-After`), `quota_exceeded` (resets 00:00 UTC), `history_quota_exceeded` (Free's 200 history calls a day; other endpoints still work) |
| 503 | `not_configured`, `unavailable` (retry shortly) |

## Licence

The code in this repository (the spec, the examples) is under the [MIT licence](LICENSE). The price data the API returns is not: it is licensed under the CardMochi API terms, https://cardmochi.com/legal.html#api-plans (no resale or redistribution as a feed; Free is non-commercial with attribution).

Questions and bug reports about the spec or the examples: open an issue. See [`CONTRIBUTING.md`](CONTRIBUTING.md).

Community: Discord https://discord.gg/jPnJWQDZZd
