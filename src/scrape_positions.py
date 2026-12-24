"""Scrapea posiciones reales y alturas desde las páginas /Roster de Latinbasket para las 4 ligas (LNB, LA, LDD/LLP, Federal/TFB)."""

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

LEAGUE_CONFIGS: dict[str, tuple[str, str]] = {
    "lnb": ("https://basketball.latinbasket.com/Argentina/basketball-Liga-Nacional.aspx", "data_lnb"),
    "la": ("https://basketball.latinbasket.com/Argentina/basketball-La-Liga-Argentina.aspx", "data_la"),
    "ldd": ("https://basketball.latinbasket.com/Argentina/basketball-League-LLP.aspx", "data_ldd"),
    "fed": ("https://basketball.latinbasket.com/Argentina/basketball-League-TFB.aspx", "data"),
}

EXACT_POS_MAP: dict[str, str] = {
    "PG": "Base",
    "1": "Base",
    "SG": "Exterior",
    "SF": "Exterior",
    "G/F": "Exterior",
    "F/G": "Exterior",
    "SG/SF": "Exterior",
    "SF/SG": "Exterior",
    "2": "Exterior",
    "3": "Exterior",
    "PF": "Interior",
    "C": "Interior",
    "F/C": "Interior",
    "C/F": "Interior",
    "PF/C": "Interior",
    "C/PF": "Interior",
    "4": "Interior",
    "5": "Interior",
}

PARTIAL_POS_MAP: dict[str, list[str]] = {
    "G": ["Base", "Exterior"],
    "PG/SG": ["Base", "Exterior"],
    "SG/PG": ["Base", "Exterior"],
    "1/2": ["Base", "Exterior"],
    "F": ["Exterior", "Interior"],
    "SF/PF": ["Exterior", "Interior"],
    "PF/SF": ["Exterior", "Interior"],
    "3/4": ["Exterior", "Interior"],
}


def norm_name(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zA-Z0-9\s]", " ", s).lower()
    return " ".join(s.split())


def classify_raw_pos(pos_raw: str) -> tuple[str | None, list[str] | None, str]:
    """Devuelve (position_group, allowed_groups, pos_precision) para una sigla de Latinbasket."""
    p = re.sub(r"\s+", "", (pos_raw or "").upper()).replace("-", "/")
    if p in EXACT_POS_MAP:
        grp = EXACT_POS_MAP[p]
        return grp, [grp], "exact"
    if p in PARTIAL_POS_MAP:
        return None, list(PARTIAL_POS_MAP[p]), "partial"
    return None, None, "none"


def _canonical_team_url(href: str) -> str | None:
    if not href or "/team/" not in href:
        return None
    u = href if href.startswith("http") else f"https://basketball.latinbasket.com{href}"
    u = u.split("?", 1)[0].split("#", 1)[0].rstrip("/")
    u = re.sub(r"/(Roster|Stats|Schedule|Games|Players|News)$", "", u, flags=re.I)
    if not re.search(r"/team/[^/]+/\d+$", u):
        return None
    return u


def _scrape_team_roster(team_url: str, league: str) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    roster_url = f"{team_url}/Roster"
    r = None
    for _ in range(2):
        try:
            r = httpx.get(roster_url, headers=HEADERS, timeout=20.0, follow_redirects=True)
            if r.status_code == 200:
                break
        except Exception:
            r = None
    if r is None or r.status_code != 200:
        return rows

    soup = BeautifulSoup(r.text, "lxml")
    parts_url = team_url.rstrip("/").split("/")
    team_slug = parts_url[-2] if len(parts_url) >= 2 else ""

    seen_names: set[str] = set()
    for card in soup.select("div.ArRosterplayer"):
        name_box = card.select_one("div.ArRostername")
        if not name_box:
            continue
        links = name_box.select("a[href*='/player/']")
        if links:
            cands = [" ".join(a.get_text(" ", strip=True).split()) for a in links]
            nm = max(cands, key=len)
        else:
            nm = " ".join(name_box.get_text(" ", strip=True).split())
        key = norm_name(nm)
        if not key or key in seen_names:
            continue
        seen_names.add(key)

        pos_el = card.select_one("div.ArRosterpos")
        pos_raw = re.sub(r"\s+", "", (pos_el.get_text(" ", strip=True) if pos_el else "").upper()).replace("-", "/")
        pos_grp, allowed_grps, pos_prec = classify_raw_pos(pos_raw)

        ht: int | None = None
        ht_el = card.select_one("div.ArRosterheight")
        if ht_el:
            hm = re.search(r"\b(1[5-9]\d|2[0-3]\d)\b", ht_el.get_text(" ", strip=True))
            if hm:
                ht = int(hm.group(1))

        age: int | None = None
        age_el = card.select_one("div.ArRosterage")
        if age_el:
            am = re.search(r"\b(\d{2})\b", age_el.get_text(" ", strip=True))
            if am and 14 <= int(am.group(1)) <= 55:
                age = int(am.group(1))

        jersey = ""
        j_el = card.select_one("div.ArRosterjersey")
        if j_el:
            jt = j_el.get_text(" ", strip=True)
            if jt.isdigit():
                jersey = jt

        # Guardar siempre si trae al menos posicion o altura (para enriquecer fichas y modelo)
        if pos_prec != "none" or ht is not None:
            rows.append({
                "name": nm,
                "norm_name": key,
                "pos_raw": pos_raw,
                "position_group": pos_grp,
                "allowed_groups": allowed_grps,
                "pos_precision": pos_prec,
                "height_cm": ht,
                "age": age,
                "jersey": jersey,
                "team_slug": team_slug,
                "league": league,
            })
    return rows


def scrape_league(league: str, url: str) -> list[dict[str, Any]]:
    r = httpx.get(url, headers=HEADERS, timeout=25.0, follow_redirects=True)
    r.raise_for_status()
    soup = BeautifulSoup(r.text, "lxml")
    team_urls = sorted({
        cu for a in soup.find_all("a")
        if (cu := _canonical_team_url(a.get("href") or "")) is not None
    })
    print(f"[{league.upper()}] equipos detectados en Latinbasket: {len(team_urls)}", flush=True)
    all_rows: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=10) as pool:
        futs = [pool.submit(_scrape_team_roster, u, league) for u in team_urls]
        for fut in as_completed(futs):
            try:
                all_rows.extend(fut.result())
            except Exception:
                pass
    return all_rows


def main() -> None:
    tot = 0
    for lg, (url, dname) in LEAGUE_CONFIGS.items():
        rows = scrape_league(lg, url)
        n_exact = sum(1 for r in rows if r["pos_precision"] == "exact")
        n_part = sum(1 for r in rows if r["pos_precision"] == "partial")
        n_ht = sum(1 for r in rows if r["height_cm"] is not None)
        print(
            f"[{lg.upper()}] extraidos: {len(rows)} jugadores "
            f"(exact={n_exact}, partial_GF={n_part}, con_altura={n_ht})",
            flush=True,
        )
        out_dir = BASE_DIR / dname
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "latinbasket_positions.json").write_text(
            json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        tot += len(rows)
    print(f"Total registros extraidos en las 4 ligas: {tot}", flush=True)


if __name__ == "__main__":
    main()
