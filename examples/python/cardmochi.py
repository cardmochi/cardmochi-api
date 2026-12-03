"""Minimal CardMochi Price API client: standard library only (Python 3.8+).

    export CARDMOCHI_KEY=cm_live_...        # from https://cardmochi.com/account/api.html
    python3 cardmochi.py                     # looks up SV2a-201 and searches for a One Piece card
    python3 cardmochi.py "ルフィ OP05"        # your own search

Free plan: show "Prices from CardMochi" with a link to https://cardmochi.com wherever you display the prices.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

BASE = os.environ.get("CARDMOCHI_BASE", "https://cardmochi.com/api/v1")


def call(path, **params):
    """GET a path; returns the parsed JSON. Waits once on a 429 burst limit, raises on any other error."""
    key = os.environ.get("CARDMOCHI_KEY")
    if not key:
        sys.exit("Set CARDMOCHI_KEY to your API key (never put it in the URL).")
    url = BASE + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + key, "Accept": "application/json"})
    for attempt in range(2):
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            body = json.load(e) if e.headers.get_content_type() == "application/json" else {}
            err = body.get("error", {})
            if e.code == 429 and err.get("code") == "rate_limited" and attempt == 0:
                time.sleep(int(e.headers.get("Retry-After", "6")))
                continue
            raise RuntimeError(f"{e.code} {err.get('code')}: {err.get('message')}") from None


def fmt(fig):
    """One market figure as text, e.g. '¥44,460 (high, 2026-11-29)'; None = no figure in that market."""
    if not fig:
        return "no figure"
    if fig["value"] is None:
        return f"below the confidence floor ({fig['confidence']})"
    sym = {"JPY": "¥", "USD": "$", "EUR": "€"}[fig["currency"]]
    val = f"{fig['value']:,.0f}" if fig["currency"] == "JPY" else f"{fig['value']:,.2f}"
    return f"{'≈' if fig['approx'] else ''}{sym}{val} ({fig['confidence']}, {fig['date']})"


def show(rec):
    name = rec["name"]["en"] or rec["name"]["ja"]
    print(f"{rec['id']}  {name}  [{rec['rarity']}, {rec['version']}]")
    for market in ("jp", "us", "eu"):
        print(f"  {market}: {fmt(rec['price'][market])}")


if __name__ == "__main__":
    status = call("/meta/")["data"]          # no key needed for /meta; cheap way to see if the weekly data moved
    print(f"Data published {status['published']}, {status['versions']:,} versions\n")

    show(call("/cards/SV2a-201/")["data"])   # Charizard ex SAR, Pokémon Card 151 (Japanese)

    q = sys.argv[1] if len(sys.argv) > 1 else "Luffy OP05"
    res = call("/search/", q=q, limit=5, min_confidence="medium")
    print(f"\nSearch '{q}': {res['meta']['total']} matches (min_confidence=medium)")
    for rec in res["data"]:
        show(rec)
    if "attribution" in res["meta"]:
        print("\n" + res["meta"]["attribution"])
