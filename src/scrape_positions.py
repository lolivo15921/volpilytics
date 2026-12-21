"""Scrapea posiciones reales (PG/SG/SF/PF/C -> Base/Exterior/Interior) desde Latinbasket para LNB y Liga Argentina."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import re
import unicodedata
from typing import Any

import httpx
from bs4 import BeautifulSoup

from src.config import BASE_DIR

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}

LEAGUE_URLS = {
    "lnb": "https://basketball.latinbasket.com/Argentina/basketball-Liga-Nacional.aspx",
    "la": "https://basketball.latinbasket.com/Argentina/basketball-La-Liga-Argentina.aspx",
}

POS_MAP = {
    "pos_pg": "Base",
    "pos_sg": "Exterior",
    "pos_sf": "Exterior",
    "pos_pf": "Interior",
    "pos_c": "Interior",
}


def norm_name(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zA-Z0-9\s]", " ", s).lower()
    return " ".join(s.split())


def _scrape_team(url: str, league: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    r = httpx.get(url, headers=HEADERS, timeout=20.0, follow_redirects=True)
    if r.status_code != 200:
        return rows
    soup = BeautifulSoup(r.text, "lxml")
    team_slug = url.rstrip("/").split("/")[-2] if "/team/" in url else ""

    seen_names: set[str] = set()
    for pos_cls, pos_grp in POS_MAP.items():
        for div in soup.select(f"div.{pos_cls}"):
            # Starter card
            name_div = div.select_one(".player-name")
            if name_div:
                nm = " ".join(name_div.get_text(" ", strip=True).split())
                meta = div.select_one(".meta")
                ht = None
                if meta:
                    hm = re.search(r"(\d{3})", meta.get_text(" ", strip=True))
                    if hm:
                        ht = int(hm.group(1))
                key = norm_name(nm)
                if key and key not in seen_names:
                    seen_names.add(key)
                    rows.append({
                        "name": nm,
                        "norm_name": key,
                        "pos_raw": pos_cls.replace("pos_", "").upper(),
                        "position_group": pos_grp,
                        "height_cm": ht,
                        "team_slug": team_slug,
                        "league": league,
                    })

            # Reserves in popDiv
            for td in div.select(".popDiv table table td"):
                txt = " ".join(td.get_text(" ", strip=True).split())
                m = re.match(r"^([A-Za-zÀ-ÿ'\-\.\s]+?)\s*\((\d{3})-", txt)
                if not m:
                    m = re.match(r"^([A-Za-zÀ-ÿ'\-\.\s]+?)\s*\(", txt)
                if m:
                    nm = " ".join(m.group(1).split())
                    ht = int(m.group(2)) if m.lastindex and m.lastindex >= 2 else None
                    key = norm_name(nm)
                    if key and key not in seen_names:
                        seen_names.add(key)
                        rows.append({
                            "name": nm,
                            "norm_name": key,
                            "pos_raw": pos_cls.replace("pos_", "").upper(),
                            "position_group": pos_grp,
                            "height_cm": ht,
                            "team_slug": team_slug,
                            "league": league,
                        })
    return rows


def scrape_league(league: str, url: str) -> list[dict[str, Any]]:
    r = httpx.get(url, headers=HEADERS, timeout=20.0, follow_redirects=True)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "lxml")
    team_links = sorted({
        a.get("href") for a in soup.find_all("a")
        if a.get("href") and "/team/" in a.get("href")
    })
    team_links = [
        u if u.startswith("http") else f"https://basketball.latinbasket.com{u}"
        for u in team_links
    ]
    all_rows: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(_scrape_team, u, league) for u in team_links]
        for fut in as_completed(futs):
            try:
                all_rows.extend(fut.result())
            except Exception:
                pass
    return all_rows


def main() -> None:
    out_all: list[dict[str, Any]] = []
    for lg, url in LEAGUE_URLS.items():
        rows = scrape_league(lg, url)
        print(f"[{lg.upper()}] jugadores extraidos de Latinbasket: {len(rows)}", flush=True)
        out_dir = BASE_DIR / ("data_lnb" if lg == "lnb" else "data_la")
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "latinbasket_positions.json").write_text(
            json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        out_all.extend(rows)
    print(f"Total extraidos: {len(out_all)}", flush=True)


if __name__ == "__main__":
    main()
