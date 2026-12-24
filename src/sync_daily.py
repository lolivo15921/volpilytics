"""Orquestador diario: actualiza fixture, ingesta partidos nuevos, calcula métricas NBA y genera informes."""

from __future__ import annotations

import json
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

from src.analytics import (
    build_prematch_report,
    compute_player_advanced_metrics,
    compute_team_advanced_metrics,
    extract_pbp_deep_metrics,
    reconstruct_lineup_stints,
)
from src.config import DATA_DIR, PREMATCH_HOURS_AHEAD, REPORTS_DIR, TRACKED_TEAMS
from src.db import StorageClient
from src.json_store import load_json, merge_by_game_id, merge_rows, save_json
from src.scraper import FixtureMatch, LigaFederalScraper


def _is_client_match(match: FixtureMatch) -> bool:
    return "EL TALAR" in (match.home_team_name, match.away_team_name)


def _aggregate_team_box(players: list[dict[str, Any]], team_id: int, pts_for: int, pts_against: int, is_home: bool, opp_id: int) -> dict[str, Any]:
    """Suma las estadísticas de los jugadores de un equipo para armar team_game_stats."""
    keys = ("fg2_made", "fg2_att", "fg3_made", "fg3_att", "ft_made", "ft_att", "orb", "drb", "trb", "ast", "stl", "blk", "tov", "pf", "pfd", "val")
    agg: dict[str, Any] = {k: sum(p[k] for p in players) for k in keys}
    agg["total_seconds"] = sum(p["seconds_played"] for p in players)
    agg["team_id"] = team_id
    agg["opponent_id"] = opp_id
    agg["is_home"] = is_home
    agg["won"] = pts_for > pts_against
    agg["pts_for"] = pts_for
    agg["pts_against"] = pts_against
    return agg


def run_daily_sync(max_games_per_run: int | None = None, only_tracked: bool = False) -> None:
    storage = StorageClient()
    scraper = LigaFederalScraper()
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

    try:
        print("[1/4] Sincronizando equipos y zonas oficiales (La Liga Federal)...")
        existing_teams = load_json(DATA_DIR / "teams.json", [])
        existing_logos = {int(t["id"]): t["logo_url"] for t in existing_teams if t.get("id") and t.get("logo_url")}
        try:
            logo_map = scraper.fetch_team_logos()
        except Exception:
            logo_map = {}
        conf_map = scraper.fetch_team_conferences()
        tracked_by_id = {t.team_id: t for t in TRACKED_TEAMS if t.team_id is not None}
        team_rows_map: dict[int, dict[str, Any]] = {}

        for tid, info in conf_map.items():
            conf_clean = info["conference"].upper() if info["conference"].upper() in ("NEA", "NOA") else info["conference"]
            t_cfg = tracked_by_id.get(tid)
            team_rows_map[tid] = {
                "id": tid,
                "name": info["name"],
                "slug": info["name"].lower().replace(" ", "-"),
                "conference": conf_clean,
                "logo_url": logo_map.get(tid) or existing_logos.get(tid, ""),
                "is_client": t_cfg.is_client if t_cfg else False,
                "is_tracked": True,
            }

        for t in TRACKED_TEAMS:
            if t.team_id is not None and t.team_id not in team_rows_map:
                team_rows_map[t.team_id] = {
                    "id": t.team_id,
                    "name": t.name,
                    "slug": t.name.lower().replace(" ", "-"),
                    "conference": "Metropolitana",
                    "logo_url": logo_map.get(t.team_id) or existing_logos.get(t.team_id, ""),
                    "is_client": t.is_client,
                    "is_tracked": True,
                }
        team_rows = list(team_rows_map.values())
        if storage.enabled:
            storage.upsert("teams", team_rows, on_conflict="id")
        save_json(DATA_DIR / "teams.json", merge_rows(existing_teams, team_rows, lambda r: r["id"]))

        print("[2/4] Descargando fixture de La Liga Federal...")
        matches = scraper.fetch_fixture(only_tracked=only_tracked)
        upcoming_rows = [
            {
                "id": m.game_id,
                "game_date": m.game_date,
                "venue": m.venue,
                "home_team_id": m.home_team_id,
                "home_team_name": m.home_team_name,
                "away_team_id": m.away_team_id,
                "away_team_name": m.away_team_name,
                "match_url": m.match_url,
            }
            for m in matches
            if m.status == "scheduled"
        ]
        save_json(DATA_DIR / "upcoming_games.json", upcoming_rows)

        existing_games_meta = load_json(DATA_DIR / "games_meta.json", [])
        ingested_ids = storage.get_ingested_game_ids() | {str(g["id"]) for g in existing_games_meta if g.get("id")}
        existing_sigs = {
            (str(g.get("game_date") or "")[:10], int(g["home_team_id"]), int(g["away_team_id"]))
            for g in existing_games_meta
            if g.get("home_team_id") is not None and g.get("away_team_id") is not None
        }

        pending = [
            m for m in matches
            if m.status == "finished"
            and m.game_id not in ingested_ids
            and (str(m.game_date or "")[:10], int(m.home_team_id), int(m.away_team_id)) not in existing_sigs
        ]
        if max_games_per_run is not None:
            pending = pending[:max_games_per_run]
        print(f"    -> Partidos encontrados: {len(matches)} | Próximos: {len(upcoming_rows)} | Pendientes a procesar ahora: {len(pending)}")

        print("[3/4] Extrayendo fichas y calculando métricas avanzadas NBA...")
        all_players: dict[int, dict[str, Any]] = {}
        pbp_player_names: dict[str, str] = {}
        team_stats_rows: list[dict[str, Any]] = []
        player_stats_rows: list[dict[str, Any]] = []
        shots_rows: list[dict[str, Any]] = []
        lineup_stints_rows: list[dict[str, Any]] = []
        deep_metrics_rows: list[dict[str, Any]] = []
        games_rows: list[dict[str, Any]] = []

        def _fetch_one(m: FixtureMatch) -> tuple[FixtureMatch, dict[str, Any]]:
            local_scraper = LigaFederalScraper(delay_seconds=0.1)
            try:
                return m, local_scraper.fetch_match_details(m)
            finally:
                local_scraper.close()

        with ThreadPoolExecutor(max_workers=8) as pool:
            fetched_results = list(pool.map(_fetch_one, pending))

        for match, details in fetched_results:
            shots_rows.extend(details.get("shots", []))
            pbp = details.get("play_by_play", [])
            # Mapa (team_id, jersey_number) -> (official_player_id, full_name)
            jersey_map: dict[tuple[int, int], tuple[int, str]] = {}
            for ev in pbp:
                if ev.get("player_id") and ev.get("player_name"):
                    pbp_player_names[str(ev["player_id"])] = ev["player_name"]
                    if ev.get("team_id") and ev.get("jersey_number", -1) >= 0:
                        jersey_map[(int(ev["team_id"]), int(ev["jersey_number"]))] = (
                            int(ev["player_id"]),
                            str(ev["player_name"]),
                        )

            box = details["box_scores"]
            if not box:
                continue

            games_rows.append({
                "id": match.game_id,
                "game_date": match.game_date,
                "venue": match.venue,
                "home_team_id": match.home_team_id,
                "home_team_name": match.home_team_name,
                "away_team_id": match.away_team_id,
                "away_team_name": match.away_team_name,
                "home_score": match.home_score,
                "away_score": match.away_score,
                "match_url": match.match_url,
            })

            by_team: dict[int, list[dict[str, Any]]] = defaultdict(list)
            for row in box:
                mapped = jersey_map.get((int(row["team_id"]), int(row["jersey_number"])))
                if mapped:
                    row["player_id"], row["full_name"] = mapped
                by_team[row["team_id"]].append(row)
                all_players[row["player_id"]] = {
                    "id": row["player_id"],
                    "team_id": row["team_id"],
                    "full_name": row["full_name"],
                    "jersey_number": row["jersey_number"],
                }

            home_players = by_team.get(match.home_team_id, [])
            away_players = by_team.get(match.away_team_id, [])
            if not home_players or not away_players:
                continue

            lineup_stints_rows.extend(
                reconstruct_lineup_stints(
                    pbp,
                    game_id=match.game_id,
                    home_team_id=match.home_team_id,
                    away_team_id=match.away_team_id,
                )
            )
            deep = extract_pbp_deep_metrics(
                pbp,
                match.game_id,
                match.home_team_id,
                match.away_team_id,
                shots=details.get("shots", []),
            )
            if deep:
                deep_metrics_rows.append(deep)

            home_agg = _aggregate_team_box(home_players, match.home_team_id, match.home_score or 0, match.away_score or 0, True, match.away_team_id)
            away_agg = _aggregate_team_box(away_players, match.away_team_id, match.away_score or 0, match.home_score or 0, False, match.home_team_id)

            home_adv = compute_team_advanced_metrics(home_agg, away_agg)
            away_adv = compute_team_advanced_metrics(away_agg, home_agg)

            for agg, adv in ((home_agg, home_adv), (away_agg, away_adv)):
                row = {"game_id": match.game_id, **agg, **adv}
                row.pop("total_seconds", None)
                team_stats_rows.append(row)

            for p in home_players:
                p_adv = compute_player_advanced_metrics(p, home_agg, away_agg)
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
                    **p_adv,
                })

            for p in away_players:
                p_adv = compute_player_advanced_metrics(p, away_agg, home_agg)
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
                    **p_adv,
                })

        if pending:
            if storage.enabled:
                storage.upsert("players", list(all_players.values()), on_conflict="id")
                storage.upsert("team_game_stats", team_stats_rows, on_conflict="game_id,team_id")
                storage.upsert("player_game_stats", player_stats_rows, on_conflict="game_id,player_id")
                storage.upsert("shots", shots_rows)
                storage.upsert("lineup_stints", lineup_stints_rows)

            processed_ids = {str(g["id"]) for g in games_rows}
            save_json(
                DATA_DIR / "players.json",
                merge_rows(load_json(DATA_DIR / "players.json", []), list(all_players.values()), lambda r: r["id"]),
            )
            save_json(
                DATA_DIR / "team_game_stats.json",
                merge_rows(load_json(DATA_DIR / "team_game_stats.json", []), team_stats_rows, lambda r: (str(r["game_id"]), int(r["team_id"]))),
            )
            save_json(
                DATA_DIR / "player_game_stats.json",
                merge_rows(load_json(DATA_DIR / "player_game_stats.json", []), player_stats_rows, lambda r: (str(r["game_id"]), int(r["player_id"]))),
            )
            save_json(
                DATA_DIR / "shots.json",
                merge_by_game_id(load_json(DATA_DIR / "shots.json", []), shots_rows, processed_ids),
            )
            save_json(
                DATA_DIR / "lineup_stints.json",
                merge_by_game_id(load_json(DATA_DIR / "lineup_stints.json", []), lineup_stints_rows, processed_ids),
            )
            merged_names = {**load_json(DATA_DIR / "pbp_player_names.json", {}), **pbp_player_names}
            save_json(DATA_DIR / "pbp_player_names.json", merged_names)
            save_json(
                DATA_DIR / "pbp_deep_metrics.json",
                merge_rows(load_json(DATA_DIR / "pbp_deep_metrics.json", []), deep_metrics_rows, lambda r: str(r["game_id"])),
            )
            save_json(
                DATA_DIR / "games_meta.json",
                merge_rows(existing_games_meta, games_rows, lambda r: str(r["id"])),
            )
            save_json(DATA_DIR / "ingested_games.json", sorted(ingested_ids | processed_ids))
        print(
            f"    -> Guardados {len(team_stats_rows)} team_game_stats, "
            f"{len(player_stats_rows)} player_game_stats, {len(shots_rows)} tiros y {len(lineup_stints_rows)} stints de quintetos."
        )

        print("[4/4] Verificando próximos partidos de El Talar para Informe Pre-Partido...")
        now = datetime.now()
        horizon = now + timedelta(hours=PREMATCH_HOURS_AHEAD)
        upcoming_client = [
            m for m in matches
            if m.status == "scheduled"
            and _is_client_match(m)
            and now <= datetime.fromisoformat(m.game_date) <= horizon
        ]
        print(f"    -> Próximos partidos de El Talar en {PREMATCH_HOURS_AHEAD}h: {len(upcoming_client)}")
        for m in upcoming_client:
            opp = m.away_team_name if m.home_team_name == "EL TALAR" else m.home_team_name
            md, _ = build_prematch_report(
                {"team_name": "EL TALAR"},
                {"team_name": opp},
                [],
            )
            (REPORTS_DIR / f"prematch_{m.game_id}.md").write_text(md, encoding="utf-8")
    finally:
        scraper.close()


if __name__ == "__main__":
    run_daily_sync()
