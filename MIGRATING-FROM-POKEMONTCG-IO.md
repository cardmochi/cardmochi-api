# Migrating from pokemontcg.io to the CardMochi Price API

Also on the CardMochi site: https://cardmochi.com/guides/migrating-from-pokemontcg-io.html

The Pokémon TCG API (api.pokemontcg.io) is scheduled to go offline on **1 March 2027**. Its developer portal says new registrations are closed and existing keys work through that date (dev.pokemontcg.io and the PokemonTCG/pokemon-tcg-data README, read 3 Dec 2026). Check those pages yourself: they are the source, not this guide.

This guide is for one case: **your app needs prices for Japanese prints** (Pokémon, and now One Piece too). Read the scope section first: for some apps CardMochi is the right move, for others it is not.

## Scope: what CardMochi covers and what it doesn't

| | pokemontcg.io | CardMochi |
|---|---|---|
| Games | Pokémon | Pokémon and One Piece Card Game |
| Prints | English (international) sets | Japanese prints only, each version its own record (regular, parallels, finishes such as 1st edition and reverse holo). English prints are not in the API |
| Sealed products | no | booster boxes, packs and decks, with the official list price apart |
| Prices | per marketplace, copied from that marketplace | one CardMochi price per market (Japan ¥, US $, Europe €), with a confidence and a date |
| Price updates | as the upstream marketplace data changed | weekly; every figure dated |
| Card details (HP, attacks, abilities, weaknesses, legalities, Pokédex numbers, artist) | yes | **no** |
| Card images | yes | **no** |
| Search syntax | Lucene-like `q=name:charizard set.id:base1` | plain words over id, number, English and Japanese name: `q=charizard SV2a` |
| Access | new sign-ups closed; offline from 1 Mar 2027 | Free plan open: 1,000 calls a day, non-commercial, with a linked "Prices from CardMochi" |

Not a fit if your app needs:

- **English-print prices.** The API covers Japanese prints only; English prints are not in it.
- **Gameplay data** (attacks, HP, rules text, format legality) or **card images**. Keep a card-data source for those, and join CardMochi's price on the card number.

A fit if your app tracks, sells, values or alerts on Japanese cards: a collection tracker, a Discord price bot, a shop tool, an import calculator.

## Requests side by side

| pokemontcg.io | CardMochi |
|---|---|
| `https://api.pokemontcg.io/v2/` | `https://cardmochi.com/api/v1/` |
| `X-Api-Key: <key>` | `Authorization: Bearer <key>` (or `X-Api-Key: <key>`, also accepted) |
| `GET /cards/{id}` | `GET /cards/{id}` |
| `GET /cards?q=name:charizard` | `GET /search?q=charizard&game=pokemon` |
| `GET /cards?q=set.id:sv3pt5` | `GET /sets/pokemon/SV2a` (a whole set in one call, no paging) |
| `GET /sets` | `GET /sets?game=pokemon` |
| `GET /sets/{id}` | `GET /sets/{game}/{set}` (the set and all its records) |
| `page`, `pageSize` (max 250) | `/search`: `limit` (max 50); a whole set: `/sets/{game}/{set}`; a whole game: `/bulk/{game}?page=N`, 2,000 a page (Pro) |
| `orderBy`, `select` | none: sort and pick fields on your side |
| `/types`, `/subtypes`, `/supertypes`, `/rarities` | none |
| none | `GET /sealed`, `GET /cards/{id}/history` (Pro), `GET /meta` (no key) |

Ids are different. A pokemontcg.io id is the English set id and number (`sv3pt5-199`); a CardMochi id is the Japanese set code and number (`SV2a-201`). The English and Japanese releases of a set are numbered differently, so there is no formula from one to the other: look a card up by name with `/search` once and store the CardMochi id.

## Fields side by side

| pokemontcg.io card field | CardMochi version field | Note |
|---|---|---|
| `id` | `id` | different id scheme, see above |
| `name` | `name.en`, `name.ja` | both languages; either may be null |
| `number` | `number` | the printed number (`201`; One Piece: `OP05-119`) |
| `rarity` | `rarity` | Japanese rarity names (`Special illustration rare`, One Piece `SEC`, `L`…) |
| `set.id` | `set` | the Japanese set code (`SV2a`, `OP-05`) |
| `set.name` | `GET /sets`: `name.en`, `name.ja` | not repeated on each card |
| none | `version` | `regular`, `parallel-1`, a Pokémon finish: one record per version |
| none | `language` | `ja` on every card, null on sealed |
| none | `kind`, `sealedKind`, `listPrice` | `card` or `sealed`; sealed adds its kind and its official list price |
| the per-marketplace price objects (`…prices.holofoil.market`, `…averageSellPrice`, `updatedAt`) | `price.jp`, `price.us`, `price.eu` | one estimate per market: `value`, `currency`, `confidence`, `date`, `approx`. Not a copy of any single marketplace's figure, so don't relabel it as one |
| price variants per finish (`normal`, `holofoil`, `reverseHolofoil`, `1stEditionHolofoil`) | separate records | each finish is its own version id (`E3-088|1ed`) |
| none | `converted` | each figure in other currencies at the European Central Bank rate (`?currency=GBP` for one currency); a conversion, never a market price |
| `supertype`, `subtypes`, `hp`, `types`, `attacks`, `abilities`, `weaknesses`, `resistances`, `retreatCost`, `legalities`, `nationalPokedexNumbers`, `artist`, `flavorText` | none | not in the API |
| `images.small`, `images.large`, `set.images` | none | not in the API |

The envelope: pokemontcg.io returns `{ data, page, pageSize, count, totalCount }`; CardMochi returns `{ data, meta }`, where `meta` holds `published` (the last weekly publish), your plan, its licence, on Free the attribution, and on lists their own counts (`meta.total` on search, `meta.pages` on bulk).

## Code diff

```diff
-const res = await fetch("https://api.pokemontcg.io/v2/cards?q=name:charizard&pageSize=5", {
-  headers: { "X-Api-Key": process.env.POKEMONTCG_IO_API_KEY },
-});
-const { data } = await res.json();
-for (const c of data) console.log(c.id, c.name, c.number);
+const res = await fetch("https://cardmochi.com/api/v1/search/?q=charizard&game=pokemon&limit=5", {
+  headers: { Authorization: `Bearer ${process.env.CARDMOCHI_KEY}` },
+});
+const { data, meta } = await res.json();
+for (const c of data) console.log(c.id, c.name.en, c.version, c.price.jp?.value, c.price.jp?.confidence);
+// Free plan: show meta.attribution as a link, "Prices from CardMochi" → https://cardmochi.com
```

## Things that behave differently

- **Japan weekly, US & Europe daily, every figure dated.** The Japan figures are rebuilt every Sunday, the US and Europe figures every day. Poll `GET /meta` (no key, no quota) and refetch only when `published` changes. Answers have an `ETag`: send `If-None-Match` for a `304` (still counted).
- **Confidence.** Many figures are `low` (a single data point, rounded, `approx: true`). Show them as estimates, or add `?min_confidence=medium` to blank them out (`value: null`, the confidence and date kept).
- **Nulls.** A market with no figure is `null`. A Japanese print usually has a Japan figure and often no US or Europe one.
- **Limits.** Free: 1,000 calls a day and 10 a minute, per account. Over the minute: `429 rate_limited` with `Retry-After`. Over the day: `429 quota_exceeded`, reset at 00:00 UTC. Read `X-RateLimit-Remaining` on every answer.
- **Keys stay out of URLs.** `?key=` is refused (`400 key_in_url`).
- **Licence.** Free is non-commercial and needs the linked "Prices from CardMochi". Commercial use needs Developer, Pro or Business. No plan allows reselling the data as a feed. Terms: https://cardmochi.com/legal.html#api-plans

## Checklist

1. Create a free key: https://cardmochi.com/account/api.html (a CardMochi account with a confirmed email).
2. Map your cards once with `/search` and store the CardMochi `id` next to yours.
3. Replace the base URL and header; read `data.price.jp` (and `us`, `eu`) instead of marketplace objects.
4. Handle `null` markets, `approx`, and `429` with `Retry-After`.
5. Cache: refetch after `GET /meta` shows a new `published`.
6. Free plan: add the linked "Prices from CardMochi".

Full reference: [`openapi.yaml`](openapi.yaml) · https://cardmochi.com/api/
