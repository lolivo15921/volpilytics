"""Motor unificado de ingesta para las 3 ligas AdC (LNB, Liga Argentina y Liga de Desarrollo)."""

from __future__ import annotations

import calendar
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import date
from pathlib import Path
import re
from typing import Any
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup

from src.analytics import (
    compute_player_advanced_metrics,
    compute_team_advanced_metrics,
    extract_pbp_deep_metrics,
    infer_game_minutes,
    reconstruct_lineup_stints,
)
from src.config import BASE_DIR, DEFAULT_HEADERS, LEAGUE_SEASON_CONFIG
from src.json_store import load_json, merge_by_game_id, merge_rows, next_prefixed_id, save_json
from src.scraper import FixtureMatch, LigaFederalScraper
from src.sync_daily import _aggregate_team_box

ADC_BASE = "https://www.laliganacional.com.ar"


@dataclass(frozen=True)
class AdcLeagueConfig:
    league_key: str
    label: str
    url_slug: str
    id_prefix: str
    data_subdir: str
    default_conference: str
    has_north_south_conferences: bool = False

    @property
    def comp_url(self) -> str:
        return f"{ADC_BASE}/{self.url_slug}/estadisticas/comparativa-equipos"

    @property
    def fixture_url(self) -> str:
        return f"{ADC_BASE}/{self.url_slug}/fixture"

    @property
    def data_dir(self) -> Path:
        return BASE_DIR / self.data_subdir


ADC_LEAGUES: dict[str, AdcLeagueConfig] = {
    "argentina": AdcLeagueConfig(
        league_key="argentina",
        label="La Liga Argentina",
        url_slug="laligaargentina",
        id_prefix="la",
        data_subdir="data_la",
        default_conference="Liga Argentina",
        has_north_south_conferences=True,
    ),
    "lnb": AdcLeagueConfig(
        league_key="lnb",
        label="La Liga Nacional",
        url_slug="laliga",
        id_prefix="lnb",
        data_subdir="data_lnb",
        default_conference="Liga Nacional",
    ),
    "desarrollo": AdcLeagueConfig(
        league_key="desarrollo",
        label="Liga de Desarrollo (Liga Próximo)",
        url_slug="ligaproximo",
        id_prefix="ldd",
        data_subdir="data_ldd",
        default_conference="Liga de Desarrollo",
    ),
}


def _iter_season_months(season_start: str, season_end: str) -> list[tuple[int, int]]:
    """Devuelve la lista (año, mes) cubierta por el rango de temporada [season_start, season_end]."""
    y1, m1 = int(season_start[:4]), int(season_start[5:7])
    y2, m2 = int(season_end[:4]), int(season_end[5:7])
    months: list[tuple[int, int]] = []
    y, m = y1, m1
    while (y, m) <= (y2, m2):
        months.append((y, m))
        m += 1
        if m > 12:
            m = 1
            y += 1
    return months


def _extract_fixture_scores(tr: Any, cells: list[str]) -> list[int]:
    """Extrae el par de marcadores de una fila de fixture evitando confundir números de fecha/jornada."""
    # En AdC los marcadores suelen aparecer en celdas cortas sin texto adicional junto a los equipos o al final.
    numeric_cells = [int(c) for c in cells if re.fullmatch(r"\d{2,3}", c) and 20 <= int(c) <= 180]
    if len(numeric_cells) >= 2:
        # Si hay más de 2 números (p. ej. número de fecha al inicio), los marcadores son los últimos dos.
        return numeric_cells[-2:]
    # También soportar formato compacto '82 - 75' en una sola celda
    for c in cells:
        m = re.fullmatch(r"(\d{2,3})\s*[-–:]\s*(\d{2,3})", c)
        if m:
            a, b = int(m.group(1)), int(m.group(2))
            if 20 <= a <= 180 and 20 <= b <= 180:
                return [a, b]
    return []


def fetch_adc_teams_and_photos(cfg: AdcLeagueConfig) -> tuple[list[dict[str, Any]], dict[int, dict[str, str]]]:
    """Extrae equipos, escudos, conferencias y fotos de /roster para una liga AdC."""
    client = httpx.Client(headers=DEFAULT_HEADERS, timeout=20.0, follow_redirects=True)
    teams_map: dict[int, dict[str, Any]] = {}
    player_roster_meta: dict[int, dict[str, str]] = {}
    try:
        r = client.get(cfg.comp_url)
        r.raise_for_status()
        soup = BeautifulSoup(r.text, "lxml")

        logos: dict[int, str] = {}
        for img in soup.select("img"):
            src = img.get("src") or img.get("data-src") or ""
            m = re.search(r"/escudos/\d+/(\d+)", src)
            if m:
                logos[int(m.group(1))] = urljoin(ADC_BASE, src)

        for row in soup.select("table tbody tr"):
            link = row.select_one("a[href*='/equipo/']")
            if not link:
                continue
            href = link.get("href", "")
            m = re.search(r"/equipo/\d+/(\d+)/([^/]+)/", href)
            if not m:
                continue
            tid = int(m.group(1))
            slug = m.group(2)
            name = link.get_text(" ", strip=True).upper()
            roster_url = urljoin(ADC_BASE, re.sub(r"/inicio$", "/roster", href))
            teams_map[tid] = {
                "id": tid,
                "name": name,
                "slug": slug,
                "conference": cfg.default_conference,
                "logo_url": logos.get(tid, ""),
                "roster_url": roster_url,
                "is_client": False,
                "is_tracked": True,
            }

        if cfg.has_north_south_conferences:
            for pos_url in (f"{ADC_BASE}/{cfg.url_slug}/posiciones", f"{ADC_BASE}/{cfg.url_slug}"):
                try:
                    rp = client.get(pos_url)
                    if rp.status_code != 200:
                        continue
                    sp = BeautifulSoup(rp.text, "lxml")
                    for hdr in sp.select("h2, h3, h4, .titulo-grupo"):
                        htxt = hdr.get_text(" ", strip=True)
                        if any(k in htxt.upper() for k in ("NORTE", "SUR")):
                            tbl = hdr.find_next("table")
                            if tbl:
                                conf = "Conferencia Norte" if "NORTE" in htxt.upper() else "Conferencia Sur"
                                for a in tbl.select("a[href*='/equipo/']"):
                                    mm = re.search(r"/equipo/\d+/(\d+)/", a.get("href", ""))
                                    if mm and int(mm.group(1)) in teams_map:
                                        teams_map[int(mm.group(1))]["conference"] = conf
                except Exception:
                    pass

        def _fetch_roster(t: dict[str, Any]) -> list[tuple[int, str, str]]:
            out: list[tuple[int, str, str]] = []
            try:
                rr = httpx.get(t["roster_url"], headers=DEFAULT_HEADERS, timeout=20.0, follow_redirects=True)
                if rr.status_code != 200:
                    return out
                sr = BeautifulSoup(rr.text, "lxml")
                for a in sr.select("a[href*='/jugador/']"):
                    jm = re.search(r"/jugador/\d+/\d+/(\d+)/", a.get("href", ""))
                    if not jm:
                        continue
                    pid = int(jm.group(1))
                    pname = " ".join(a.get_text(" ", strip=True).split())
                    photo_url = f"{ADC_BASE}/fotos/{pid}"
                    out.append((pid, pname, photo_url))
            except Exception:
                pass
            return out

        with ThreadPoolExecutor(max_workers=8) as pool:
            for plist in pool.map(_fetch_roster, list(teams_map.values())):
                for pid, pname, purl in plist:
                    player_roster_meta[pid] = {"full_name": pname, "photo_url": purl}
    finally:
        client.close()

    teams_out = [{k: v for k, v in t.items() if k != "roster_url"} for t in teams_map.values()]
    return teams_out, player_roster_meta


def fetch_adc_matches(
    cfg: AdcLeagueConfig,
    existing_url_to_id: dict[str, str] | None = None,
    alloc_id: Any = None,
) -> tuple[list[FixtureMatch], list[dict[str, Any]]]:
    """Descarga partidos finalizados y próximos estrictamente dentro de la temporada configurada."""
    season_cfg = LEAGUE_SEASON_CONFIG[cfg.league_key]
    season_start = str(season_cfg["season_start"])
    season_end = str(season_cfg["season_end"])
    today_iso = date.today().isoformat()

    client = httpx.Client(headers=DEFAULT_HEADERS, timeout=25.0, follow_redirects=True)
    seen_urls: set[str] = set()
    matches: list[FixtureMatch] = []
    upcoming: list[dict[str, Any]] = []
    existing_url_to_id = existing_url_to_id or {}
    if alloc_id is None:
        alloc_id = next_prefixed_id(list(existing_url_to_id.values()), cfg.id_prefix)

    try:
        for year, month in _iter_season_months(season_start, season_end):
            last_day = calendar.monthrange(year, month)[1]
            d1 = f"{year}-{month:02d}-01"
            d2 = f"{year}-{month:02d}-{last_day:02d}"
            r = client.get(cfg.fixture_url, params={"handler": "ProximosPartidos", "fechaInicio": d1, "fechaFin": d2})
            if r.status_code != 200:
                continue
            soup = BeautifulSoup(r.text, "lxml")
            for tr in soup.select("tr"):
                m_link = tr.select_one("a[href*='/partido/']")
                if not m_link:
                    continue
                m_url = urljoin(ADC_BASE, m_link["href"])
                if m_url in seen_urls:
                    continue

                t_entries: list[tuple[int, str]] = []
                seen_tid: set[int] = set()
                for a in tr.select("a[href*='/equipo/']"):
                    tm = re.search(r"/equipo/\d+/(\d+)/", a.get("href", ""))
                    if not tm:
                        continue
                    tid = int(tm.group(1))
                    txt = a.get_text(" ", strip=True).upper()
                    if tid not in seen_tid:
                        seen_tid.add(tid)
                        t_entries.append((tid, txt))
                    elif txt:
                        for i_e, (etid, etxt) in enumerate(t_entries):
                            if etid == tid and not etxt:
                                t_entries[i_e] = (tid, txt)
                                break
                if len(t_entries) < 2:
                    continue

                cells = [c.get_text(" ", strip=True) for c in tr.select("td")]
                date_str = next((c for c in cells if re.search(r"\d{2}/\d{2}/\d{4}", c)), f"{year}-{month:02d}-01")
                m_date = re.search(r"(\d{2})/(\d{2})/(\d{4})", date_str)
                iso_date = f"{m_date.group(3)}-{m_date.group(2)}-{m_date.group(1)}" if m_date else f"{year}-{month:02d}-01"

                if iso_date < season_start or iso_date > season_end:
                    continue

                scores = _extract_fixture_scores(tr, cells)
                seen_urls.add(m_url)

                if len(scores) >= 2:
                    gid = existing_url_to_id.get(m_url) or alloc_id()
                    matches.append(
                        FixtureMatch(
                            game_id=gid,
                            home_team_id=t_entries[0][0],
                            home_team_name=t_entries[0][1] or f"Equipo {t_entries[0][0]}",
                            away_team_id=t_entries[1][0],
                            away_team_name=t_entries[1][1] or f"Equipo {t_entries[1][0]}",
                            home_score=scores[0],
                            away_score=scores[1],
                            game_date=iso_date,
                            venue="",
                            status="finished",
                            match_url=m_url,
                        )
                    )
                elif iso_date >= today_iso:
                    time_m = re.search(r"\b(\d{1,2}:\d{2})\b", " ".join(cells))
                    upcoming.append({
                        "id": f"{cfg.id_prefix}_up_{len(upcoming) + 1:04d}",
                        "game_date": f"{iso_date}T{time_m.group(1)}:00" if time_m else iso_date,
                        "venue": "",
                        "home_team_id": t_entries[0][0],
                        "home_team_name": t_entries[0][1] or f"Equipo {t_entries[0][0]}",
                        "away_team_id": t_entries[1][0],
                        "away_team_name": t_entries[1][1] or f"Equipo {t_entries[1][0]}",
                        "match_url": m_url,
                    })
    finally:
        client.close()
    return matches, upcoming


def _build_known_jersey_map(existing_players: list[dict[str, Any]]) -> dict[tuple[int, int], tuple[int, str]]:
    """Mapa (team_id, jersey_number) -> (real_player_id, full_name) para evitar crear IDs sintéticos duplicados en DNPs."""
    jmap: dict[tuple[int, int], tuple[int, str]] = {}
    for p in existing_players:
        pid = int(p.get("id") or 0)
        tid = p.get("team_id")
        jn = p.get("jersey_number")
        if 0 < pid <= 10_000_000 and tid is not None and jn is not None and int(jn) >= 0:
            jmap[(int(tid), int(jn))] = (pid, str(p.get("full_name") or ""))
    return jmap


def run_adc_ingest(league_key: str) -> None:
    cfg = ADC_LEAGUES[league_key]
    data_dir = cfg.data_dir
    data_dir.mkdir(parents=True, exist_ok=True)

    print(f"[1/3] Descargando equipos, escudos y fotos (/roster) de {cfg.label}...")
    existing_teams = load_json(data_dir / "teams.json", [])
    existing_logos = {int(t["id"]): t["logo_url"] for t in existing_teams if t.get("id") and t.get("logo_url")}
    existing_confs = {int(t["id"]): t["conference"] for t in existing_teams if t.get("id") and t.get("conference")}

    teams_out, roster_meta = fetch_adc_teams_and_photos(cfg)
    for t in teams_out:
        if not t.get("logo_url") and t["id"] in existing_logos:
            t["logo_url"] = existing_logos[t["id"]]
        if t.get("conference") == cfg.default_conference and t["id"] in existing_confs:
            t["conference"] = existing_confs[t["id"]]

    save_json(
        data_dir / "teams.json",
        merge_rows(existing_teams, teams_out, lambda r: r["id"]),
    )
    print(f"    -> {len(teams_out)} equipos | {len(roster_meta)} fotos de jugadores en roster")

    existing_games = load_json(data_dir / "games_meta.json", [])
    existing_url_to_id = {g["match_url"]: str(g["id"]) for g in existing_games if g.get("match_url") and g.get("id")}
    existing_sigs = {
        (str(g.get("game_date") or "")[:10], int(g["home_team_id"]), int(g["away_team_id"]))
        for g in existing_games
        if g.get("home_team_id") is not None and g.get("away_team_id") is not None
    }
    alloc_id = next_prefixed_id([str(g["id"]) for g in existing_games if g.get("id")], cfg.id_prefix)

    print(f"[2/3] Descargando fixture de {cfg.label}...")
    matches, upcoming = fetch_adc_matches(cfg, existing_url_to_id=existing_url_to_id, alloc_id=alloc_id)
    save_json(data_dir / "upcoming_games.json", upcoming)

    pending = [
        m
        for m in matches
        if m.match_url not in existing_url_to_id
        and (str(m.game_date or "")[:10], int(m.home_team_id), int(m.away_team_id)) not in existing_sigs
    ]
    pending.sort(key=lambda m: str(m.game_date or ""))
    print(f"    -> {len(matches)} finalizados | {len(upcoming)} próximos | {len(pending)} nuevos a procesar")

    if not pending:
        print(f"Ingesta {cfg.label} al día (sin partidos nuevos).")
        return

    def _fetch_one(m: FixtureMatch) -> tuple[FixtureMatch, dict[str, Any]]:
        sc = LigaFederalScraper(delay_seconds=0.05)
        try:
            return m, sc.fetch_match_details(m)
        except Exception as exc:
            print(f"    ! Error en {m.game_id}: {exc}")
            return m, {"box_scores": [], "play_by_play": [], "shots": []}
        finally:
            sc.close()

    print("[3/3] Procesando box scores, play-by-play, quintetos y mapas de tiro...")
    with ThreadPoolExecutor(max_workers=12) as pool:
        results = list(pool.map(_fetch_one, pending))

    existing_players = load_json(data_dir / "players.json", [])
    existing_players_by_id = {int(p["id"]): p for p in existing_players if p.get("id") is not None}
    known_jersey_map = _build_known_jersey_map(existing_players)

    all_players: dict[int, dict[str, Any]] = {}
    pbp_player_names: dict[str, str] = {}
    team_stats_rows: list[dict[str, Any]] = []
    player_stats_rows: list[dict[str, Any]] = []
    shots_rows: list[dict[str, Any]] = []
    lineup_stints_rows: list[dict[str, Any]] = []
    deep_metrics_rows: list[dict[str, Any]] = []
    games_rows: list[dict[str, Any]] = []

    for match, details in results:
        box = details.get("box_scores", [])
        if not box:
            continue
        pbp = details.get("play_by_play", [])
        jersey_map: dict[tuple[int, int], tuple[int, str]] = {}
        for ev in pbp:
            if ev.get("player_id") and ev.get("player_name"):
                pbp_player_names[str(ev["player_id"])] = ev["player_name"]
                if ev.get("team_id") and ev.get("jersey_number", -1) >= 0:
                    jersey_map[(int(ev["team_id"]), int(ev["jersey_number"]))] = (
                        int(ev["player_id"]),
                        str(ev["player_name"]),
                    )

        by_team: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for row in box:
            tid_i = int(row["team_id"])
            jn_i = int(row["jersey_number"])
            mapped = jersey_map.get((tid_i, jn_i))
            if mapped:
                row["player_id"], row["full_name"] = mapped
            elif int(row["player_id"]) > 10_000_000 and (tid_i, jn_i) in known_jersey_map:
                row["player_id"], row["full_name"] = known_jersey_map[(tid_i, jn_i)]
            by_team[tid_i].append(row)

        home_players = by_team.get(match.home_team_id, [])
        away_players = by_team.get(match.away_team_id, [])
        if not home_players or not away_players:
            continue

        # Solo registrar partido, tiros y jugadores una vez validados ambos box scores
        h_sum = sum(p["pts"] for p in home_players)
        a_sum = sum(p["pts"] for p in away_players)
        h_score = match.home_score if (match.home_score is not None and (match.home_score > 0 or match.away_score)) else h_sum
        a_score = match.away_score if (match.away_score is not None and (match.home_score or match.away_score > 0)) else a_sum

        games_rows.append({
            "id": match.game_id,
            "game_date": match.game_date,
            "venue": match.venue,
            "home_team_id": match.home_team_id,
            "home_team_name": match.home_team_name,
            "away_team_id": match.away_team_id,
            "away_team_name": match.away_team_name,
            "home_score": h_score,
            "away_score": a_score,
            "match_url": match.match_url,
        })
        shots_rows.extend(details.get("shots", []))

        for row in home_players + away_players:
            pid = int(row["player_id"])
            # Evitar registrar DNPs fantasma con ID sintético en players.json si nunca jugó
            if pid > 10_000_000 and (row.get("seconds_played") or 0) <= 0:
                continue
            rmeta = roster_meta.get(pid, {})
            prev_p = existing_players_by_id.get(pid, {})
            all_players[pid] = {
                "id": pid,
                "full_name": rmeta.get("full_name") or row["full_name"],
                "photo_url": rmeta.get("photo_url") or prev_p.get("photo_url") or f"{ADC_BASE}/fotos/{pid}",
                "team_id": int(row["team_id"]),
                "jersey_number": row["jersey_number"],
                "position_group": prev_p.get("position_group"),
            }
            if pid <= 10_000_000 and row["jersey_number"] >= 0:
                known_jersey_map[(int(row["team_id"]), int(row["jersey_number"]))] = (pid, all_players[pid]["full_name"])

        home_agg = _aggregate_team_box(home_players, match.home_team_id, h_score, a_score, True, match.away_team_id)
        away_agg = _aggregate_team_box(away_players, match.away_team_id, a_score, h_score, False, match.home_team_id)

        g_min = infer_game_minutes(home_agg["total_seconds"], away_agg["total_seconds"])
        home_adv = compute_team_advanced_metrics(home_agg, away_agg, minutes=g_min)
        away_adv = compute_team_advanced_metrics(away_agg, home_agg, minutes=g_min)
        is_incomp = (
            (home_adv["possessions"] < 48.0 and max(h_score, a_score) >= 40)
            or abs(h_sum - h_score) > 10
            or abs(a_sum - a_score) > 10
        )
        h_row = {"game_id": match.game_id, **home_agg, **home_adv, "game_minutes": int(g_min)}
        a_row = {"game_id": match.game_id, **away_agg, **away_adv, "game_minutes": int(g_min)}
        if is_incomp:
            h_row["incomplete_box"] = True
            a_row["incomplete_box"] = True
        team_stats_rows.append(h_row)
        team_stats_rows.append(a_row)

        for team_plist, t_agg, o_agg in ((home_players, home_agg, away_agg), (away_players, away_agg, home_agg)):
            for p in team_plist:
                if int(p["player_id"]) > 10_000_000 and (p.get("seconds_played") or 0) <= 0:
                    continue
                padv = compute_player_advanced_metrics(p, t_agg, o_agg)
                player_stats_rows.append({
                    "game_id": match.game_id,
                    "player_id": p["player_id"],
                    "team_id": p["team_id"],
                    "starter": p["starter"],
                    "seconds_played": p["seconds_played"],
                    "pts": p["pts"],
                    "fg2_made": p["fg2_made"],
                    "fg2_att": p["fg2_att"],
                    "fg3_made": p["fg3_made"],
                    "fg3_att": p["fg3_att"],
                    "ft_made": p["ft_made"],
                    "ft_att": p["ft_att"],
                    "orb": p["orb"],
                    "drb": p["drb"],
                    "trb": p["trb"],
                    "ast": p["ast"],
                    "stl": p["stl"],
                    "blk": p["blk"],
                    "tov": p["tov"],
                    "pf": p["pf"],
                    "pfd": p["pfd"],
                    "plus_minus": p["plus_minus"],
                    "val": p["val"],
                    **padv,
                })

        if pbp:
            deep = extract_pbp_deep_metrics(pbp, match.game_id, match.home_team_id, match.away_team_id, shots=details.get("shots", []))
            if deep:
                deep_metrics_rows.append(deep)
            lineup_stints_rows.extend(
                reconstruct_lineup_stints(pbp, game_id=match.game_id, home_team_id=match.home_team_id, away_team_id=match.away_team_id)
            )

    for pid, pinfo in all_players.items():
        if str(pid) in pbp_player_names and not roster_meta.get(pid):
            pinfo["full_name"] = pbp_player_names[str(pid)]

    if not games_rows:
        print(f"Sin partidos válidos nuevos para guardar en {cfg.label}.")
        return

    processed_ids = {str(g["id"]) for g in games_rows}
    save_json(data_dir / "players.json", merge_rows(existing_players, list(all_players.values()), lambda r: r["id"]))
    save_json(data_dir / "games_meta.json", merge_rows(existing_games, games_rows, lambda r: str(r["id"])))
    save_json(data_dir / "team_game_stats.json", merge_rows(load_json(data_dir / "team_game_stats.json", []), team_stats_rows, lambda r: (str(r["game_id"]), int(r["team_id"]))))
    save_json(data_dir / "player_game_stats.json", merge_rows(load_json(data_dir / "player_game_stats.json", []), player_stats_rows, lambda r: (str(r["game_id"]), int(r["player_id"]))))
    save_json(data_dir / "team_deep_metrics.json", merge_rows(load_json(data_dir / "team_deep_metrics.json", []), deep_metrics_rows, lambda r: str(r["game_id"])))
    save_json(data_dir / "shots.json", merge_by_game_id(load_json(data_dir / "shots.json", []), shots_rows, processed_ids))
    save_json(data_dir / "lineup_stints.json", merge_by_game_id(load_json(data_dir / "lineup_stints.json", []), lineup_stints_rows, processed_ids))
    print(f"Ingesta {cfg.label} lista en {data_dir}: +{len(games_rows)} partidos nuevos, {len(upcoming)} próximos, +{len(shots_rows)} tiros, +{len(lineup_stints_rows)} stints.")
