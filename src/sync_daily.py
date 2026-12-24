"""Orquestador diario de La Liga Federal: actualiza fixture, ingesta partidos nuevos y calcula métricas NBA."""

from __future__ import annotations

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from typing import Any

from src.analytics import (
    compute_player_advanced_metrics,
    compute_team_advanced_metrics,
    extract_pbp_deep_metrics,
    infer_game_minutes,
    reconstruct_lineup_stints,
)
from src.config import DATA_DIR, LEAGUE_SEASON_CONFIG, TRACKED_TEAMS
from src.db import StorageClient
from src.json_store import load_json, merge_by_game_id, merge_rows, save_json
from src.scraper import FixtureMatch, LigaFederalScraper


def _aggregate_team_box(
    players: list[dict[str, Any]],
    team_id: int,
    pts_for: int,
    pts_against: int,
    is_home: bool,
    opp_id: int,
) -> dict[str, Any]:
    """Suma las estadísticas de los jugadores de un equipo para armar team_game_stats."""
    keys = (
        "fg2_made", "fg2_att", "fg3_made", "fg3_att", "ft_made", "ft_att",
        "orb", "drb", "trb", "ast", "stl", "blk", "tov", "pf", "pfd", "val",
    )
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
    fed_cfg = LEAGUE_SEASON_CONFIG["federal"]
    season_start = str(fed_cfg["season_start"])
    season_end = str(fed_cfg["season_end"])
    today_iso = date.today().isoformat()

    try:
        print("[1/3] Sincronizando equipos y zonas oficiales (La Liga Federal)...")
        existing_teams = load_json(DATA_DIR / "teams.json", [])
        existing_logos = {int(t["id"]): t["logo_url"] for t in existing_teams if t.get("id") and t.get("logo_url")}
        try:
            logo_map = scraper.fetch_team_logos()
        except Exception:
            logo_map = {}
        try:
            conf_map = scraper.fetch_team_conferences()
        except Exception as exc:
            print(f"    ! Aviso: no se pudo leer tabla de zonas ({exc}); se preservan zonas locales.")
            conf_map = {}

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
        if team_rows:
            if storage.enabled:
                storage.upsert("teams", team_rows, on_conflict="id")
            save_json(DATA_DIR / "teams.json", merge_rows(existing_teams, team_rows, lambda r: r["id"]))

        print("[2/3] Descargando fixture de La Liga Federal...")
        matches = [
            m
            for m in scraper.fetch_fixture(only_tracked=only_tracked)
            if season_start <= str(m.game_date or "")[:10] <= season_end
        ]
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
            if m.status == "scheduled" and str(m.game_date or "")[:10] >= today_iso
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
            m
            for m in matches
            if m.status == "finished"
            and m.game_id not in ingested_ids
            and (str(m.game_date or "")[:10], int(m.home_team_id), int(m.away_team_id)) not in existing_sigs
        ]
        pending.sort(key=lambda m: str(m.game_date or ""))
        if max_games_per_run is not None:
            pending = pending[:max_games_per_run]
        print(f"    -> Partidos encontrados: {len(matches)} | Próximos: {len(upcoming_rows)} | Pendientes a procesar ahora: {len(pending)}")

        if not pending:
            print("Ingesta Liga Federal al día (sin partidos nuevos).")
            return

        print("[3/3] Extrayendo fichas y calculando métricas avanzadas NBA...")
        existing_players = load_json(DATA_DIR / "players.json", [])
        known_jersey_map: dict[tuple[int, int], tuple[int, str]] = {}
        for p in existing_players:
            pid = int(p.get("id") or 0)
            tid = p.get("team_id")
            jn = p.get("jersey_number")
            if 0 < pid <= 10_000_000 and tid is not None and jn is not None and int(jn) >= 0:
                known_jersey_map[(int(tid), int(jn))] = (pid, str(p.get("full_name") or ""))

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
            except Exception as exc:
                print(f"    ! Error en {m.game_id}: {exc}")
                return m, {"box_scores": [], "play_by_play": [], "shots": []}
            finally:
                local_scraper.close()

        with ThreadPoolExecutor(max_workers=8) as pool:
            fetched_results = list(pool.map(_fetch_one, pending))

        for match, details in fetched_results:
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

            # Solo guardar partido, tiros y jugadores una vez validados ambos box scores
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
                if pid > 10_000_000 and (row.get("seconds_played") or 0) <= 0:
                    continue
                all_players[pid] = {
                    "id": pid,
                    "team_id": int(row["team_id"]),
                    "full_name": row["full_name"],
                    "jersey_number": row["jersey_number"],
                }
                if pid <= 10_000_000 and row["jersey_number"] >= 0:
                    known_jersey_map[(int(row["team_id"]), int(row["jersey_number"]))] = (pid, row["full_name"])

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
            for agg, adv in ((home_agg, home_adv), (away_agg, away_adv)):
                t_row = {"game_id": match.game_id, **agg, **adv, "game_minutes": int(g_min)}
                if is_incomp:
                    t_row["incomplete_box"] = True
                team_stats_rows.append(t_row)

            for team_plist, t_agg, o_agg in ((home_players, home_agg, away_agg), (away_players, away_agg, home_agg)):
                for p in team_plist:
                    if int(p["player_id"]) > 10_000_000 and (p.get("seconds_played") or 0) <= 0:
                        continue
                    p_adv = compute_player_advanced_metrics(p, t_agg, o_agg)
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

        if not games_rows:
            print("Sin partidos válidos nuevos para guardar en Liga Federal.")
            return

        if storage.enabled:
            storage.upsert("players", list(all_players.values()), on_conflict="id")
            storage.upsert("team_game_stats", team_stats_rows, on_conflict="game_id,team_id")
            storage.upsert("player_game_stats", player_stats_rows, on_conflict="game_id,player_id")
            storage.upsert("shots", shots_rows)
            storage.upsert("lineup_stints", lineup_stints_rows)

        processed_ids = {str(g["id"]) for g in games_rows}
        save_json(DATA_DIR / "players.json", merge_rows(existing_players, list(all_players.values()), lambda r: r["id"]))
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
            f"    -> Guardados {len(games_rows)} partidos, {len(team_stats_rows)} team_game_stats, "
            f"{len(player_stats_rows)} player_game_stats, {len(shots_rows)} tiros y {len(lineup_stints_rows)} stints."
        )
    finally:
        scraper.close()


if __name__ == "__main__":
    run_daily_sync()
