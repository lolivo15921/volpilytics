"""Genera la plataforma independiente Talar Analytics (enfoque por equipos, ancho completo).

Lee los datos de las 4 competencias (`data_lnb/`, `data_la/`, `data_ldd/`, `data/`)
y genera `talar_analytics/talar_analytics.html` más los bundles optimizados en `talar_analytics/data/`.
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import re
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

TALAR_DIR = Path(__file__).resolve().parent
BASE_DIR = TALAR_DIR.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.analytics import (  # noqa: E402
    classify_player_archetype,
    classify_role_tier,
    compute_on_off_splits,
    compute_team_rotations,
    infer_game_minutes,
    infer_position_group,
    map_zone_family,
)
from src.config import DATA_DIR, LEAGUE_SEASON_CONFIG  # noqa: E402
from src.position_features import (  # noqa: E402
    build_player_position_features,
    map_shot_zone_geo,
    predict_position_cascade,
)

WEB_DIR = TALAR_DIR / "web"
ASSETS_DIR = TALAR_DIR / "assets"

ACRONYMS = {"GEVP", "APV", "CEPA", "CASA", "CABB"}
LOWER_WORDS = {"de", "del", "la", "las", "los", "y", "e"}
TEAM_EXPANSIONS = {
    "PTE. DERQUI": "Presidente Derqui",
    "SP. PILAR": "Sportivo Pilar",
    "SP. ESCOBAR": "Sportivo Escobar",
    "ATL. PILAR": "Atlético Pilar",
    "CASA (PADUA)": "CASA de Padua",
    "ESTUDIANTIL PORTEÑO": "Estudiantil Porteño",
    "NAUTICO HACOAJ": "Náutico Hacoaj",
    "GIMNASIA (ITUZAINGO)": "Gimnasia (Ituzaingó)",
    "SAN ANDRES": "San Andrés",
    "REGATAS (SAN NICOLAS)": "Regatas (San Nicolás)",
    "BELGRANO (SAN NICOLAS)": "Belgrano (San Nicolás)",
    "RIVER": "River Plate",
}

SHOT_FAMILIES = [
    "Aro / Restringido",
    "Pintura",
    "Media Dist. Izq",
    "Media Dist. Der",
    "3P Esquina Izq",
    "3P Esquina Der",
    "3P 45° Izq",
    "3P Eje (Top)",
    "3P 45° Der",
]
SHOT_FAMILY_IDX = {f: i for i, f in enumerate(SHOT_FAMILIES)}


def _map_shot_zone_geo(
    zone_code: str | None,
    coord_x: float | None = None,
    coord_y: float | None = None,
    shot_value: int | None = None,
) -> str:
    """Delega en la fuente única de verdad compartida con el clasificador de posiciones."""
    return map_shot_zone_geo(zone_code, coord_x, coord_y, shot_value)

MONTHS_ES = [
    "", "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
]


def _encode_asset_uri(filename: str) -> str:
    p = ASSETS_DIR / filename
    if not p.exists():
        return ""
    ext = p.suffix.lower().lstrip(".")
    mime = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext or 'png'}"
    b64 = base64.b64encode(p.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _format_team_name(raw: str) -> str:
    upper = raw.strip().upper()
    if upper in TEAM_EXPANSIONS:
        return TEAM_EXPANSIONS[upper]

    def _cap_word(w: str, idx: int) -> str:
        clean = w.strip("()")
        if clean.upper() in ACRONYMS:
            return w.upper()
        if idx > 0 and not w.startswith("(") and clean.lower() in LOWER_WORDS:
            return w.lower()
        return re.sub(r"[A-Za-zÁÉÍÓÚÑáéíóúñ]+", lambda m: m.group(0).capitalize(), w)

    parts = upper.split()
    return " ".join(_cap_word(p, i) for i, p in enumerate(parts))


def _format_player_name(full_name: str, compact: bool = False) -> str:
    raw = full_name.strip()
    if "," in raw:
        last, first = [x.strip() for x in raw.split(",", 1)]
        last_clean = " ".join(w.capitalize() for w in last.split())
        first_tokens = first.split()
        if compact:
            init = f"{first_tokens[0][0].upper()}." if first_tokens else ""
            return f"{last_clean} {init}".strip()
        first_clean = first_tokens[0].capitalize() if first_tokens else ""
        if first_clean.endswith("."):
            return f"{last_clean}, {first_clean}"
        return f"{first_clean} {last_clean}".strip()
    return " ".join(w.capitalize() for w in raw.split())


def _format_date_es(iso_str: str | None) -> str:
    if not iso_str:
        return "—"
    s = str(iso_str)[:10]
    try:
        dt = datetime.strptime(s, "%Y-%m-%d")
        return f"{dt.day:02d}-{MONTHS_ES[dt.month]}"
    except Exception:
        return s


def _sanitize_for_json(obj: Any) -> Any:
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if isinstance(obj, dict):
        return {k: _sanitize_for_json(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_sanitize_for_json(v) for v in obj]
    return obj


def _assign_percentiles(rows: list[dict[str, Any]], specs: list[tuple[str, bool]]) -> None:
    if not rows:
        return
    qualified = [r for r in rows if (r.get("mpg") or 0) >= 10 and (r.get("gp") or 0) >= 5]
    ref_rows = qualified if len(qualified) >= 5 else rows
    for col, higher_is_better in specs:
        vals = sorted(r[col] for r in ref_rows if r.get(col) is not None)
        n = len(vals)
        if n <= 1:
            for r in rows:
                r[f"{col}_pct"] = 50
            continue
        for r in rows:
            v = r.get(col)
            if v is None:
                r[f"{col}_pct"] = 50
                continue
            rank = sum(1 for x in vals if x < v) + 0.5 * sum(1 for x in vals if x == v)
            pct = int(round((rank / n) * 100))
            r[f"{col}_pct"] = max(1, min(99, pct if higher_is_better else (100 - pct)))


def _aggregate_teams(
    team_stats: list[dict[str, Any]],
    deep_metrics: list[dict[str, Any]],
    shots: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    grouped: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in team_stats:
        grouped[row["team_id"]].append(row)

    sec_agg: dict[int, dict[str, int]] = defaultdict(
        lambda: {"pts_off_tov": 0, "second_chance_pts": 0, "assisted_fgm": 0, "total_fgm": 0, "max_run": 0, "games": 0}
    )
    q_agg: dict[int, dict[int, dict[str, int]]] = defaultdict(
        lambda: {q: {"pts_for": 0, "pts_ag": 0, "fga": 0, "fgm": 0, "fg3m": 0} for q in (1, 2, 3, 4)}
    )
    clutch_agg: dict[int, dict[str, int]] = defaultdict(
        lambda: {"pts_for": 0, "pts_ag": 0, "fga": 0, "fgm": 0, "fg3m": 0}
    )
    tempo_agg: dict[int, dict[str, float]] = defaultdict(
        lambda: {
            "poss_sec_sum": 0.0, "poss_cnt": 0,
            "opp_poss_sec_sum": 0.0, "opp_poss_cnt": 0,
            "shot_sec_sum": 0.0, "shot_cnt": 0,
            "score_sec_sum": 0.0, "score_cnt": 0,
            "early_shots": 0, "mid_shots": 0, "late_shots": 0,
            "early_fgm": 0, "early_fg3m": 0,
            "mid_fgm": 0, "mid_fg3m": 0,
            "late_fgm": 0, "late_fg3m": 0,
            "opp_early_shots": 0, "opp_late_shots": 0, "opp_shot_cnt": 0,
            "punish_sec_sum": 0.0, "punish_cnt": 0,
            "force_punish_sec_sum": 0.0, "force_punish_cnt": 0,
        }
    )
    fatigue_agg: dict[int, dict[str, dict[str, int]]] = defaultdict(
        lambda: {
            "fresh": {"pts_for": 0, "pts_ag": 0, "fga": 0, "fta": 0, "orb": 0, "tov": 0},
            "tired": {"pts_for": 0, "pts_ag": 0, "fga": 0, "fta": 0, "orb": 0, "tov": 0},
        }
    )
    assist_pairs: dict[tuple[int, str, str], dict[str, Any]] = {}
    syn_totals: dict[tuple[int, int], dict[str, int]] = defaultdict(lambda: {"sec": 0, "fga": 0})
    syn_pairs: dict[tuple[int, int, int], dict[str, int]] = defaultdict(lambda: {"sec": 0, "fga": 0, "fgm": 0, "fg3m": 0})

    # Índice de tiros convertidos por (game_id, player_id) para vincular coordenadas exactas a cada asistencia
    made_shots_by_gp: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)
    for s in shots:
        if s.get("made") and s.get("player_id") is not None and s.get("game_id"):
            made_shots_by_gp[(str(s["game_id"]), int(s["player_id"]))].append(s)
    used_shot_idx: dict[tuple[str, int], set[int]] = defaultdict(set)

    for dm in deep_metrics:
        dm_gid = str(dm.get("game_id") or "")
        for tid_str, d in dm.get("secondary", {}).items():
            tid = int(tid_str)
            sec_agg[tid]["pts_off_tov"] += d.get("pts_off_tov", 0)
            sec_agg[tid]["second_chance_pts"] += d.get("second_chance_pts", 0)
            sec_agg[tid]["assisted_fgm"] += d.get("assisted_fgm", 0)
            sec_agg[tid]["total_fgm"] += d.get("total_fgm", 0)
            sec_agg[tid]["max_run"] = max(sec_agg[tid]["max_run"], d.get("max_run", 0))
            sec_agg[tid]["games"] += 1

        for tid_str, qmap in dm.get("quarters", {}).items():
            tid = int(tid_str)
            for q_str, qd in qmap.items():
                q = int(q_str)
                for k in ("pts_for", "pts_ag", "fga", "fgm", "fg3m"):
                    q_agg[tid][q][k] += qd.get(k, 0)

        for tid_str, cd in dm.get("clutch", {}).items():
            tid = int(tid_str)
            for k in ("pts_for", "pts_ag", "fga", "fgm", "fg3m"):
                clutch_agg[tid][k] += cd.get(k, 0)

        for tid_str, td in dm.get("tempo", {}).items():
            tid = int(tid_str)
            for k in (
                "poss_sec_sum", "poss_cnt", "opp_poss_sec_sum", "opp_poss_cnt",
                "shot_sec_sum", "shot_cnt", "score_sec_sum", "score_cnt",
                "early_shots", "mid_shots", "late_shots",
                "early_fgm", "early_fg3m", "mid_fgm", "mid_fg3m", "late_fgm", "late_fg3m",
                "opp_early_shots", "opp_late_shots", "opp_shot_cnt",
                "punish_sec_sum", "punish_cnt", "force_punish_sec_sum", "force_punish_cnt",
            ):
                tempo_agg[tid][k] += td.get(k, 0)

        for tid_str, fd in dm.get("fatigue", {}).items():
            tid = int(tid_str)
            for fk in ("fresh", "tired"):
                sub = fd.get(fk, {})
                for k in ("pts_for", "pts_ag", "fga", "fta", "orb", "tov"):
                    fatigue_agg[tid][fk][k] += sub.get(k, 0)

        for link in dm.get("assist_links", []):
            tid = int(link["team_id"])
            a_name = _format_player_name(link.get("assister_name") or f"#{link.get('assister_id')}")
            s_name = _format_player_name(link.get("scorer_name") or f"#{link.get('scorer_id')}")
            key = (tid, a_name, s_name)
            if key not in assist_pairs:
                assist_pairs[key] = {
                    "team_id": tid,
                    "assister": a_name,
                    "scorer": s_name,
                    "scorer_id": link.get("scorer_id"),
                    "ast": 0,
                    "ast_2": 0,
                    "ast_3": 0,
                    "pts": 0,
                    "zones": defaultdict(int),
                    "zone_pts": defaultdict(int),
                    "exact_shots": [],
                }
            assist_pairs[key]["ast"] += 1
            pts_val = int(link.get("pts", 2))
            if pts_val == 3:
                assist_pairs[key]["ast_3"] += 1
            else:
                assist_pairs[key]["ast_2"] += 1
            assist_pairs[key]["pts"] += pts_val

            # Buscar el tiro exacto convertido en ese mismo partido por el anotador
            link_gid = str(link.get("game_id") or dm_gid)
            sid = link.get("scorer_id")
            old_zf = link.get("zone_family")
            matched_shot = None
            if sid is not None and link_gid:
                gp_key = (link_gid, int(sid))
                cands = made_shots_by_gp.get(gp_key, [])
                used = used_shot_idx[gp_key]
                # 1) Match exacto por pts + zona antigua
                for i_c, cs in enumerate(cands):
                    if i_c in used:
                        continue
                    if cs.get("shot_value") == pts_val and (not old_zf or map_zone_family(cs.get("zone_code")) == old_zf):
                        matched_shot = cs
                        used.add(i_c)
                        break
                # 2) Fallback: mismo partido y mismo valor (2P/3P)
                if matched_shot is None:
                    for i_c, cs in enumerate(cands):
                        if i_c in used:
                            continue
                        if cs.get("shot_value") == pts_val:
                            matched_shot = cs
                            used.add(i_c)
                            break

            if matched_shot is not None:
                geo_fam = _map_shot_zone_geo(
                    matched_shot.get("zone_code"),
                    matched_shot.get("coord_x"),
                    matched_shot.get("coord_y"),
                    matched_shot.get("shot_value"),
                )
                assist_pairs[key]["zones"][geo_fam] += 1
                assist_pairs[key]["zone_pts"][geo_fam] += pts_val
                cx_v = matched_shot.get("coord_x")
                cy_v = matched_shot.get("coord_y")
                if cx_v is not None and cy_v is not None and 1 <= cx_v <= 50 and 1 <= cy_v <= 99:
                    assist_pairs[key]["exact_shots"].append([
                        round(float(cx_v), 1),
                        round(float(cy_v), 1),
                        SHOT_FAMILY_IDX.get(geo_fam, 1),
                        pts_val,
                    ])
            elif old_zf:
                assist_pairs[key]["zones"][old_zf] += 1
                assist_pairs[key]["zone_pts"][old_zf] += pts_val

        syn = dm.get("shot_synergy", {})
        for k_str, tot in syn.get("player_totals", {}).items():
            t_s, p_s = k_str.split(":")
            syn_totals[(int(t_s), int(p_s))]["sec"] += tot.get("sec", 0)
            syn_totals[(int(t_s), int(p_s))]["fga"] += tot.get("fga", 0)
        for pr in syn.get("pairs", []):
            pk = (int(pr["team_id"]), int(pr["creator_id"]), int(pr["shooter_id"]))
            syn_pairs[pk]["sec"] += pr.get("sec", 0)
            syn_pairs[pk]["fga"] += pr.get("fga", 0)
            syn_pairs[pk]["fgm"] += pr.get("fgm", 0)
            syn_pairs[pk]["fg3m"] += pr.get("fg3m", 0)

    opp_by_game = {(r["game_id"], r["team_id"]): r for r in team_stats}
    diet_agg: dict[int, dict[str, int]] = defaultdict(lambda: {"rim": 0, "mid": 0, "c3": 0, "atb3": 0, "tot": 0})
    def_rim_agg: dict[int, dict[str, int]] = defaultdict(lambda: {"tot": 0, "rim_att": 0, "rim_made": 0})
    for s in shots:
        tid = s.get("team_id")
        if not tid:
            continue
        fam = _map_shot_zone_geo(s.get("zone_code"), s.get("coord_x"), s.get("coord_y"), s.get("shot_value"))
        diet_agg[tid]["tot"] += 1
        if "Aro" in fam:
            diet_agg[tid]["rim"] += 1
        elif "Pintura" in fam or "Media" in fam:
            diet_agg[tid]["mid"] += 1
        elif "Esquina" in fam:
            diet_agg[tid]["c3"] += 1
        else:
            diet_agg[tid]["atb3"] += 1

        def_id = s.get("defending_team_id")
        if def_id:
            def_rim_agg[def_id]["tot"] += 1
            if "Aro" in fam:
                def_rim_agg[def_id]["rim_att"] += 1
                if s.get("made"):
                    def_rim_agg[def_id]["rim_made"] += 1

    summary = []
    quarters_by_team: dict[str, list[dict[str, Any]]] = {}
    for tid, rows in grouped.items():
        n = len(rows)
        wins = sum(1 for r in rows if r.get("won"))
        sec = sec_agg[tid]
        g_pbp = max(1, sec["games"])
        ast_fg_pct = round((sec["assisted_fgm"] / sec["total_fgm"]) * 100.0, 1) if sec["total_fgm"] > 0 else 0.0
        cl = clutch_agg[tid]

        # Excluir boxscores oficialmente corruptos/incompletos (p. ej. sin tiros fallados registrados) de tasas de eficiencia,
        # manteniendo el resultado oficial en PJ, G/P y PPG/OPPG.
        rate_rows = [r for r in rows if not r.get("incomplete_box")] or rows
        opp_rate_rows = [
            opp_by_game[(r["game_id"], r.get("opponent_id"))]
            for r in rate_rows
            if (r["game_id"], r.get("opponent_id")) in opp_by_game
        ]

        # Totales de tiro y distribución de plays (estilo ficha de equipo)
        fg2_m = int(sum(r.get("fg2_made", 0) for r in rate_rows))
        fg2_a = int(sum(r.get("fg2_att", 0) for r in rate_rows))
        fg3_m = int(sum(r.get("fg3_made", 0) for r in rate_rows))
        fg3_a = int(sum(r.get("fg3_att", 0) for r in rate_rows))
        ft_m = int(sum(r.get("ft_made", 0) for r in rate_rows))
        ft_a = int(sum(r.get("ft_att", 0) for r in rate_rows))
        tov_tot = int(sum(r.get("tov", 0) for r in rate_rows))
        fgm_tot = fg2_m + fg3_m
        fga_tot = fg2_a + fg3_a

        fg_pct = round((fgm_tot / fga_tot) * 100.0, 1) if fga_tot > 0 else 0.0
        fg2_pct = round((fg2_m / fg2_a) * 100.0, 1) if fg2_a > 0 else 0.0
        fg3_pct = round((fg3_m / fg3_a) * 100.0, 1) if fg3_a > 0 else 0.0
        ft_pct = round((ft_m / ft_a) * 100.0, 1) if ft_a > 0 else 0.0

        ft_trips = 0.44 * ft_a
        plays_den = max(1.0, fg2_a + fg3_a + ft_trips + tov_tot)
        play_dist = {
            "fg2": round((fg2_a / plays_den) * 100.0, 1),
            "fg3": round((fg3_a / plays_den) * 100.0, 1),
            "ft": round((ft_trips / plays_den) * 100.0, 1),
            "tov": round((tov_tot / plays_den) * 100.0, 1),
        }

        dt = diet_agg[tid]
        dtot = max(1, dt["tot"])
        rim_pct = round((dt["rim"] / dtot) * 100.0, 1)
        mid_pct = round((dt["mid"] / dtot) * 100.0, 1)
        c3_pct = round((dt["c3"] / dtot) * 100.0, 1)
        atb3_pct = round(max(0.0, 100.0 - rim_pct - mid_pct - c3_pct), 1)

        tname = rows[0]["team_name"]
        quarters_by_team[tname] = [
            {
                "q": f"Q{q}",
                "pts_for": q_agg[tid][q]["pts_for"],
                "pts_ag": q_agg[tid][q]["pts_ag"],
                "diff": q_agg[tid][q]["pts_for"] - q_agg[tid][q]["pts_ag"],
                "efg": round(((q_agg[tid][q]["fgm"] + 0.5 * q_agg[tid][q]["fg3m"]) / q_agg[tid][q]["fga"]) * 100.0, 1)
                if q_agg[tid][q]["fga"] > 0
                else 0.0,
            }
            for q in (1, 2, 3, 4)
        ]

        tm = tempo_agg[tid]
        tot_sh_t = tm["early_shots"] + tm["mid_shots"] + tm["late_shots"]
        sec_poss_off = round(tm["poss_sec_sum"] / tm["poss_cnt"], 1) if tm["poss_cnt"] > 0 else None
        sec_poss_def = round(tm["opp_poss_sec_sum"] / tm["opp_poss_cnt"], 1) if tm["opp_poss_cnt"] > 0 else None
        sec_to_shot = round(tm["shot_sec_sum"] / tm["shot_cnt"], 1) if tm["shot_cnt"] > 0 else None
        sec_to_score = round(tm["score_sec_sum"] / tm["score_cnt"], 1) if tm["score_cnt"] > 0 else None
        early_shot_pct = round((tm["early_shots"] / tot_sh_t) * 100.0, 1) if tot_sh_t > 0 else None
        late_shot_pct = round((tm["late_shots"] / tot_sh_t) * 100.0, 1) if tot_sh_t > 0 else None
        early_efg = round(((tm["early_fgm"] + 0.5 * tm["early_fg3m"]) / tm["early_shots"]) * 100.0, 1) if tm["early_shots"] > 0 else None
        mid_efg = round(((tm["mid_fgm"] + 0.5 * tm["mid_fg3m"]) / tm["mid_shots"]) * 100.0, 1) if tm["mid_shots"] > 0 else None
        late_efg = round(((tm["late_fgm"] + 0.5 * tm["late_fg3m"]) / tm["late_shots"]) * 100.0, 1) if tm["late_shots"] > 0 else None
        opp_early_pct = round((tm["opp_early_shots"] / tm["opp_shot_cnt"]) * 100.0, 1) if tm["opp_shot_cnt"] > 0 else None
        opp_late_pct = round((tm["opp_late_shots"] / tm["opp_shot_cnt"]) * 100.0, 1) if tm["opp_shot_cnt"] > 0 else None
        punish_def = round(tm["punish_sec_sum"] / tm["punish_cnt"], 1) if tm["punish_cnt"] > 0 else None
        punish_off = round(tm["force_punish_sec_sum"] / tm["force_punish_cnt"], 1) if tm["force_punish_cnt"] > 0 else None

        ft_ag = fatigue_agg[tid]

        def _fat_net(b: dict[str, int]) -> tuple[float | None, float | None]:
            poss = max(0.0, b["fga"] + 0.44 * b["fta"] - b["orb"] + b["tov"])
            if poss < 10:
                return None, None
            net = round(((b["pts_for"] - b["pts_ag"]) / poss) * 100.0, 1)
            tov_den = b["fga"] + 0.44 * b["fta"] + b["tov"]
            tov_p = round((b["tov"] / tov_den) * 100.0, 1) if tov_den > 0 else 0.0
            return net, tov_p

        net_fresh, tov_fresh = _fat_net(ft_ag["fresh"])
        net_tired, tov_tired = _fat_net(ft_ag["tired"])
        fatigue_delta = round(net_tired - net_fresh, 1) if (net_fresh is not None and net_tired is not None) else None

        tot_pts_for_all = sum(r.get("pts_for", 0) for r in rows)
        tot_pts_ag_all = sum(r.get("pts_against", 0) for r in rows)
        tot_pts_for_r = sum(r.get("pts_for", 0) for r in rate_rows)
        tot_pts_ag_r = sum(r.get("pts_against", 0) for r in rate_rows)
        tot_orb = sum(r.get("orb", 0) for r in rate_rows)
        tot_drb = sum(r.get("drb", 0) for r in rate_rows)
        tot_poss_off = sum(float(r.get("possessions", 0) or 0) for r in rate_rows)
        if tot_poss_off <= 0:
            tot_poss_off = max(1.0, fga_tot + 0.44 * ft_a - tot_orb + tov_tot)
        tot_poss_def = sum(float(o.get("possessions", 0) or 0) for o in opp_rate_rows) if opp_rate_rows else tot_poss_off
        if tot_poss_def <= 0:
            tot_poss_def = tot_poss_off
        tot_team_min = sum(
            float(
                r.get("game_minutes")
                or infer_game_minutes(
                    r.get("total_seconds", 0),
                    opp_by_game.get((r["game_id"], r.get("opponent_id")), {}).get("total_seconds", 0),
                )
            )
            for r in rate_rows
        )

        pace_w = round(((0.5 * (tot_poss_off + tot_poss_def)) / max(1.0, tot_team_min)) * 40.0, 1)
        ortg_w = round((tot_pts_for_r / max(1.0, tot_poss_off)) * 100.0, 1)
        drtg_w = round((tot_pts_ag_r / max(1.0, tot_poss_def)) * 100.0, 1)
        net_rtg_w = round(ortg_w - drtg_w, 1)
        efg_w = round(((fgm_tot + 0.5 * fg3_m) / max(1, fga_tot)) * 100.0, 1)
        ts_w = round((tot_pts_for_r / max(1.0, 2.0 * (fga_tot + 0.44 * ft_a))) * 100.0, 1)
        tov_w = round((tov_tot / max(1.0, fga_tot + 0.44 * ft_a + tov_tot)) * 100.0, 1)
        ftr_w = round(ft_a / max(1, fga_tot), 3)

        opp_fg2_m = sum(o.get("fg2_made", 0) for o in opp_rate_rows)
        opp_fg2_a = sum(o.get("fg2_att", 0) for o in opp_rate_rows)
        opp_fg3_m = sum(o.get("fg3_made", 0) for o in opp_rate_rows)
        opp_fg3_a = sum(o.get("fg3_att", 0) for o in opp_rate_rows)
        opp_ft_a = sum(o.get("ft_att", 0) for o in opp_rate_rows)
        opp_orb_tot = sum(o.get("orb", 0) for o in opp_rate_rows)
        opp_drb_tot = sum(o.get("drb", 0) for o in opp_rate_rows)
        opp_fga_tot = opp_fg2_a + opp_fg3_a
        opp_fgm_tot = opp_fg2_m + opp_fg3_m
        tot_opp_tov = sum(o.get("tov", 0) for o in opp_rate_rows)

        orb_w = round((tot_orb / max(1, tot_orb + opp_drb_tot)) * 100.0, 1) if opp_rate_rows else round(sum(r["orb_pct"] for r in rate_rows) / len(rate_rows), 1)
        drb_w = round((tot_drb / max(1, tot_drb + opp_orb_tot)) * 100.0, 1) if opp_rate_rows else round(sum(r.get("drb_pct", 0) for r in rate_rows) / len(rate_rows), 1)
        opp_efg_pct = round(((opp_fgm_tot + 0.5 * opp_fg3_m) / opp_fga_tot) * 100.0, 1) if opp_fga_tot > 0 else None
        opp_fg3_pct = round((opp_fg3_m / opp_fg3_a) * 100.0, 1) if opp_fg3_a > 0 else None
        opp_fg3_rate = round((opp_fg3_a / opp_fga_tot) * 100.0, 1) if opp_fga_tot > 0 else None
        opp_ftr = round(opp_ft_a / opp_fga_tot, 3) if opp_fga_tot > 0 else None
        opp_tov_pct = round((tot_opp_tov / (opp_fga_tot + 0.44 * opp_ft_a + tot_opp_tov)) * 100.0, 1) if (opp_fga_tot + tot_opp_tov) > 0 else None

        pts_per_orb = round(sec["second_chance_pts"] / tot_orb, 2) if tot_orb > 0 else 0.0
        tot_stl = sum(r.get("stl", 0) for r in rate_rows)
        live_tov_pct = round((tot_stl / tot_opp_tov) * 100.0, 1) if tot_opp_tov > 0 else None
        pf_pg = round(sum(r.get("pf", 0) for r in rate_rows) / len(rate_rows), 1)
        pfd_pg = round(sum(r.get("pfd", 0) for r in rate_rows) / len(rate_rows), 1)
        foul_diff = round(pfd_pg - pf_pg, 1)
        dr = def_rim_agg[tid]
        opp_rim_freq = round((dr["rim_att"] / dr["tot"]) * 100.0, 1) if dr["tot"] > 0 else None
        opp_rim_fg = round((dr["rim_made"] / dr["rim_att"]) * 100.0, 1) if dr["rim_att"] > 0 else None

        close_rows = [r for r in rows if abs(int(r.get("pts_for", 0)) - int(r.get("pts_against", 0))) <= 5]
        close_w = sum(1 for r in close_rows if r.get("won"))
        close_l = len(close_rows) - close_w

        def _team_split(sub: list[dict[str, Any]]) -> dict[str, Any]:
            cnt = len(sub)
            if cnt == 0:
                return {"gp": 0, "wins": 0, "losses": 0, "ortg": None, "drtg": None, "net_rtg": None, "efg_pct": None, "fg3_pct": None}
            sw = sum(1 for r in sub if r.get("won"))
            sub_r = [r for r in sub if not r.get("incomplete_box")] or sub
            s_pf = sum(r.get("pts_for", 0) for r in sub_r)
            s_pa = sum(r.get("pts_against", 0) for r in sub_r)
            s_po = sum(float(r.get("possessions", 0) or 0) for r in sub_r)
            s_opps = [opp_by_game[(r["game_id"], r.get("opponent_id"))] for r in sub_r if (r["game_id"], r.get("opponent_id")) in opp_by_game]
            s_pd = sum(float(o.get("possessions", 0) or 0) for o in s_opps) if s_opps else s_po
            s_o = round((s_pf / max(1.0, s_po)) * 100.0, 1)
            s_d = round((s_pa / max(1.0, s_pd)) * 100.0, 1)
            s_fg2m = sum(r.get("fg2_made", 0) for r in sub_r)
            s_fg2a = sum(r.get("fg2_att", 0) for r in sub_r)
            s_fg3m = sum(r.get("fg3_made", 0) for r in sub_r)
            s_fg3a = sum(r.get("fg3_att", 0) for r in sub_r)
            s_fga = s_fg2a + s_fg3a
            return {
                "gp": cnt,
                "wins": sw,
                "losses": cnt - sw,
                "ortg": s_o,
                "drtg": s_d,
                "net_rtg": round(s_o - s_d, 1),
                "efg_pct": round(((s_fg2m + 1.5 * s_fg3m) / s_fga) * 100.0, 1) if s_fga > 0 else 0.0,
                "fg3_pct": round((s_fg3m / s_fg3a) * 100.0, 1) if s_fg3a > 0 else 0.0,
            }

        home_split = _team_split([r for r in rows if r.get("is_home") is True])
        away_split = _team_split([r for r in rows if r.get("is_home") is False])
        rows_recent = sorted(rows, key=lambda r: str(r.get("game_date") or ""), reverse=True)
        last5_split = _team_split(rows_recent[:5])
        trend_net = round(last5_split["net_rtg"] - net_rtg_w, 1) if last5_split["net_rtg"] is not None else None

        summary.append({
            "team_id": tid,
            "team_name": tname,
            "gp": n,
            "wins": wins,
            "losses": n - wins,
            "ppg": round(tot_pts_for_all / n, 1),
            "oppg": round(tot_pts_ag_all / n, 1),
            "pace": pace_w,
            "ortg": ortg_w,
            "drtg": drtg_w,
            "net_rtg": net_rtg_w,
            "efg_pct": efg_w,
            "ts_pct": ts_w,
            "tov_pct": tov_w,
            "orb_pct": orb_w,
            "drb_pct": drb_w,
            "ftr": ftr_w,
            "opp_efg_pct": opp_efg_pct,
            "opp_fg3_pct": opp_fg3_pct,
            "opp_fg3_rate": opp_fg3_rate,
            "opp_ftr": opp_ftr,
            "fgm": fgm_tot,
            "fga": fga_tot,
            "fg2_m": fg2_m,
            "fg2_a": fg2_a,
            "fg3_m": fg3_m,
            "fg3_a": fg3_a,
            "ft_m": ft_m,
            "ft_a": ft_a,
            "tov_total": tov_tot,
            "fg_pct": fg_pct,
            "fg2_pct": fg2_pct,
            "fg3_pct": fg3_pct,
            "ft_pct": ft_pct,
            "play_dist": play_dist,
            "pts_off_tov": round(sec["pts_off_tov"] / g_pbp, 1),
            "second_chance": round(sec["second_chance_pts"] / g_pbp, 1),
            "pts_per_orb": pts_per_orb,
            "opp_tov_pct": opp_tov_pct,
            "live_tov_pct": live_tov_pct,
            "opp_rim_freq": opp_rim_freq,
            "opp_rim_fg": opp_rim_fg,
            "pf_pg": pf_pg,
            "pfd_pg": pfd_pg,
            "foul_diff": foul_diff,
            "ast_fg_pct": ast_fg_pct,
            "max_run": sec["max_run"],
            "clutch_diff": cl["pts_for"] - cl["pts_ag"],
            "close_w": close_w,
            "close_l": close_l,
            "home_split": home_split,
            "away_split": away_split,
            "last5_split": last5_split,
            "trend_net": trend_net,
            "sec_poss_off": sec_poss_off,
            "sec_poss_def": sec_poss_def,
            "sec_to_shot": sec_to_shot,
            "sec_to_score": sec_to_score,
            "early_shot_pct": early_shot_pct,
            "late_shot_pct": late_shot_pct,
            "early_efg": early_efg,
            "mid_efg": mid_efg,
            "late_efg": late_efg,
            "opp_early_pct": opp_early_pct,
            "opp_late_pct": opp_late_pct,
            "punish_def": punish_def,
            "punish_off": punish_off,
            "net_fresh": net_fresh,
            "net_tired": net_tired,
            "fatigue_delta": fatigue_delta,
            "tov_fresh": tov_fresh,
            "tov_tired": tov_tired,
            "diet": {"rim": rim_pct, "mid": mid_pct, "c3": c3_pct, "atb3": atb3_pct},
        })

    # Fuerza de Calendario (SOS) y Net Rating Ajustado (SRS estabilizado)
    raw_net_map = {t["team_id"]: float(t["net_rtg"]) for t in summary}
    gp_map = {t["team_id"]: int(t["gp"]) for t in summary}
    opps_by_tid: dict[int, list[int]] = {
        tid: [r.get("opponent_id") for r in rows if r.get("opponent_id") in raw_net_map]
        for tid, rows in grouped.items()
    }
    srs_map = {tid: raw_net_map[tid] * (gp_map[tid] / (gp_map[tid] + 2.0)) for tid in raw_net_map}
    for _ in range(30):
        next_srs: dict[int, float] = {}
        for tid in raw_net_map:
            olist = opps_by_tid.get(tid) or []
            avg_opp = (sum(srs_map[o] for o in olist) / len(olist)) if olist else 0.0
            shrink = gp_map[tid] / (gp_map[tid] + 2.0)
            next_srs[tid] = (raw_net_map[tid] + 0.85 * avg_opp) * shrink
        mean_srs = sum(next_srs.values()) / max(1, len(next_srs))
        srs_map = {tid: val - mean_srs for tid, val in next_srs.items()}

    for t in summary:
        tid = t["team_id"]
        olist = opps_by_tid.get(tid) or []
        sos_val = round((sum(srs_map[o] for o in olist) / len(olist)), 1) if olist else 0.0
        t["sos"] = sos_val
        t["adj_net_rtg"] = round(t["net_rtg"] + sos_val, 1)

    _assign_percentiles(
        summary,
        [
            ("pace", True), ("ortg", True), ("drtg", False), ("net_rtg", True),
            ("adj_net_rtg", True), ("sos", True),
            ("efg_pct", True), ("ts_pct", True), ("tov_pct", False), ("orb_pct", True), ("drb_pct", True), ("ftr", True),
            ("opp_efg_pct", False), ("opp_tov_pct", True), ("opp_ftr", False),
        ],
    )
    summary.sort(key=lambda x: x["net_rtg"], reverse=True)

    assist_list = []
    for item in sorted(assist_pairs.values(), key=lambda x: x["ast"], reverse=True):
        zmap = dict(item.pop("zones", {}))
        zpts = dict(item.pop("zone_pts", {}))
        if zmap:
            sorted_z = sorted(zmap.items(), key=lambda kv: kv[1], reverse=True)
            top_z, top_cnt = sorted_z[0]
            top_pct = int(round((top_cnt / item["ast"]) * 100))
            item["top_zone"] = f"{top_z} ({top_pct}%)"
            item["zones_breakdown"] = [
                {
                    "zone": z,
                    "ast": cnt,
                    "pct": round((cnt / item["ast"]) * 100.0, 1),
                    "pts": zpts.get(z, 0),
                }
                for z, cnt in sorted_z
            ]
        else:
            item["top_zone"] = "—"
            item["zones_breakdown"] = []
        assist_list.append(item)

    synergy_list = []
    for (tid, cid, sid), d in syn_pairs.items():
        sh_tot = syn_totals.get((tid, sid), {"sec": 0, "fga": 0})
        sec_with = d["sec"]
        sec_without = max(0, sh_tot["sec"] - sec_with)
        if sec_with < 900 or sec_without < 480:
            continue
        fga_with_40 = (d["fga"] / sec_with) * 2400.0
        fga_without = max(0, sh_tot["fga"] - d["fga"])
        fga_without_40 = (fga_without / sec_without) * 2400.0
        delta_40 = round(fga_with_40 - fga_without_40, 1)
        efg_with = round(min(100.0, ((d["fgm"] + 0.5 * d["fg3m"]) / d["fga"]) * 100.0), 1) if d["fga"] > 0 else 0.0
        if d["fga"] < 3:
            continue
        synergy_list.append({
            "team_id": tid,
            "creator_id": cid,
            "shooter_id": sid,
            "min_together": round(sec_with / 60.0, 1),
            "fga_together": d["fga"],
            "fga_with_40": round(fga_with_40, 1),
            "fga_without_40": round(fga_without_40, 1),
            "delta_fga_40": delta_40,
            "efg_together": efg_with,
        })
    synergy_list.sort(key=lambda x: x["delta_fga_40"], reverse=True)

    return summary, {"quarters_by_team": quarters_by_team, "assist_links": assist_list, "shot_synergy": synergy_list}


def _aggregate_players(
    player_stats: list[dict[str, Any]],
    shots: list[dict[str, Any]] | None = None,
    assist_links: list[dict[str, Any]] | None = None,
    teams_summary: list[dict[str, Any]] | None = None,
    players_meta: dict[int, dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    grouped: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for row in player_stats:
        if row.get("seconds_played", 0) > 0:
            grouped[row["player_id"]].append(row)

    assisted_by_scorer: dict[int, int] = defaultdict(int)
    assisted_2_by_scorer: dict[int, int] = defaultdict(int)
    assisted_3_by_scorer: dict[int, int] = defaultdict(int)
    for link in (assist_links or []):
        if link.get("scorer_id") is not None:
            sid_int = int(link["scorer_id"])
            assisted_by_scorer[sid_int] += int(link.get("ast", 0))
            assisted_2_by_scorer[sid_int] += int(link.get("ast_2", 0))
            assisted_3_by_scorer[sid_int] += int(link.get("ast_3", 0))

    zone_counts: dict[int, dict[str, int]] = defaultdict(lambda: {"rim": 0, "paint": 0, "mid": 0, "c3": 0, "perim": 0, "tot": 0})
    for s in (shots or []):
        pid = s.get("player_id")
        if pid is None:
            continue
        fam = s.get("shot_family", "")
        zc = zone_counts[int(pid)]
        zc["tot"] += 1
        if fam == "Aro / Restringido":
            zc["rim"] += 1
        elif fam == "Pintura":
            zc["paint"] += 1
        elif fam in ("Media Dist. Izq", "Media Dist. Der"):
            zc["mid"] += 1
        elif fam in ("3P Esquina Izq", "3P Esquina Der"):
            zc["c3"] += 1
        else:
            zc["perim"] += 1

    team_ctx = {
        t["team_id"]: {
            "team_pace": t.get("pace", 72.0),
            "team_ast_fg_pct": t.get("ast_fg_pct", 55.0),
        }
        for t in (teams_summary or [])
    }

    top_n_teams = max(1, int(round(len(teams_summary or []) * 0.25))) if teams_summary else 0
    top_team_ids = {t["team_id"] for t in (teams_summary or [])[:top_n_teams]}

    def _split_agg(sub_rows: list[dict[str, Any]]) -> dict[str, Any]:
        cnt = len(sub_rows)
        if cnt == 0:
            return {"gp": 0, "ppg": None, "ts": None, "gmsc": None, "tov": None}
        s_pts = sum(r.get("pts", 0) for r in sub_rows)
        s_fga = sum(r.get("fg2_att", 0) + r.get("fg3_att", 0) for r in sub_rows)
        s_fta = sum(r.get("ft_att", 0) for r in sub_rows)
        s_tov = sum(r.get("tov", 0) for r in sub_rows)
        s_tsa = s_fga + 0.44 * s_fta
        s_poss = s_tsa + s_tov
        return {
            "gp": cnt,
            "ppg": round(s_pts / cnt, 1),
            "ts": round((s_pts / (2.0 * s_tsa)) * 100.0, 1) if s_tsa > 0 else 0.0,
            "gmsc": round(sum(r["game_score"] for r in sub_rows) / cnt, 1),
            "tov": round((s_tov / s_poss) * 100.0, 1) if s_poss > 0 else 0.0,
        }

    summary = []
    for pid, rows in grouped.items():
        n = len(rows)
        mpg = round(sum(r["seconds_played"] for r in rows) / (n * 60.0), 1)
        fg2_m = sum(r["fg2_made"] for r in rows)
        fg2_a = sum(r["fg2_att"] for r in rows)
        fg3_m = sum(r["fg3_made"] for r in rows)
        fg3_a = sum(r["fg3_att"] for r in rows)
        ft_m = sum(r.get("ft_made", 0) for r in rows)
        ft_a = sum(r.get("ft_att", 0) for r in rows)
        fga = fg2_a + fg3_a
        fgm = fg2_m + fg3_m
        tot_ast = sum(r["ast"] for r in rows)
        tot_tov = sum(r["tov"] for r in rows)
        gmsc_vals = [r["game_score"] for r in rows]
        gmsc_mean = sum(gmsc_vals) / n
        gmsc_std = round(math.sqrt(sum((v - gmsc_mean) ** 2 for v in gmsc_vals) / n), 1) if n > 1 else 0.0
        tot_sec = max(1, sum(r["seconds_played"] for r in rows))
        w_avg = lambda key, cap=None: round(
            sum(min(cap, max(0.0, r.get(key, 0))) * r["seconds_played"] for r in rows) / tot_sec, 1
        ) if cap else round(sum(r.get(key, 0) * r["seconds_played"] for r in rows) / tot_sec, 1)

        apg_val = round(tot_ast / n, 1)
        ast_pct_val = w_avg("ast_pct", 100.0)
        ast_40_val = round((tot_ast * 2400.0) / tot_sec, 1)
        reb_40_val = round((sum(r["trb"] for r in rows) * 2400.0) / tot_sec, 1)
        fg3_share = (fg3_a / fga * 100.0) if fga > 0 else 0.0
        zc = zone_counts.get(int(pid), {"rim": 0, "paint": 0, "mid": 0, "c3": 0, "perim": 0, "tot": 0})
        pmeta = (players_meta or {}).get(int(pid), {})
        locked_pos = pmeta.get("resolved_position") or pmeta.get("position_group")
        if locked_pos in ("Base", "Exterior", "Interior"):
            pos_group = locked_pos
        else:
            pos_group = infer_position_group(apg_val, ast_pct_val, reb_40_val, fg3_share, ast_40_val)
        height_cm = pmeta.get("height_cm")
        ppg_val = round(sum(r["pts"] for r in rows) / n, 1)
        usg_val = w_avg("usg_pct", 100.0)
        ppt3_val = round((3.0 * fg3_m / fg3_a), 2) if fg3_a > 0 else 0.0
        archetype = classify_player_archetype(pos_group, usg_val, ast_pct_val, ppt3_val, fg3_share, reb_40_val, ppg_val)
        sorted_by_date = sorted(rows, key=lambda r: str(r.get("game_date") or ""), reverse=True)
        latest_row = sorted_by_date[0]
        tctx = team_ctx.get(latest_row["team_id"], {"team_pace": 72.0, "team_ast_fg_pct": 55.0})

        top_rows = [r for r in rows if r.get("opponent_id") in top_team_ids]
        rest_rows = [r for r in rows if r.get("opponent_id") is not None and r.get("opponent_id") not in top_team_ids]
        home_rows = [r for r in rows if r.get("is_home") is True]
        away_rows = [r for r in rows if r.get("is_home") is False]
        last5_rows = sorted_by_date[:5]

        sp_top = _split_agg(top_rows)
        sp_rest = _split_agg(rest_rows)
        sp_home = _split_agg(home_rows)
        sp_away = _split_agg(away_rows)
        sp_last5 = _split_agg(last5_rows)
        d_top_gmsc = round(sp_top["gmsc"] - sp_rest["gmsc"], 1) if (sp_top["gmsc"] is not None and sp_rest["gmsc"] is not None) else None
        d_top_ts = round(sp_top["ts"] - sp_rest["ts"], 1) if (sp_top["ts"] is not None and sp_rest["ts"] is not None) else None
        trend_gmsc = round(sp_last5["gmsc"] - gmsc_mean, 1) if sp_last5["gmsc"] is not None else None

        tot_pts = sum(r["pts"] for r in rows)
        tot_trb = sum(r["trb"] for r in rows)
        tot_stl = sum(r.get("stl", 0) for r in rows)
        tot_blk = sum(r.get("blk", 0) for r in rows)
        tot_tsa = fga + 0.44 * ft_a
        tot_poss_used = tot_tsa + tot_tov
        ts_exact = round((tot_pts / (2.0 * tot_tsa)) * 100.0, 1) if tot_tsa > 0 else 0.0
        tov_exact = round((tot_tov / tot_poss_used) * 100.0, 1) if tot_poss_used > 0 else 0.0
        ppp_exact = round(tot_pts / tot_poss_used, 2) if tot_poss_used > 0 else 0.0

        summary.append({
            "player_id": pid,
            "full_name": latest_row["full_name"],
            "team_id": latest_row["team_id"],
            "team_name": latest_row["team_name"],
            "gp": n,
            "mpg": mpg,
            "tot_min": round(tot_sec / 60.0, 1),
            "tot_pts": int(tot_pts),
            "tot_trb": int(tot_trb),
            "tot_ast": int(tot_ast),
            "tot_stl": int(tot_stl),
            "tot_blk": int(tot_blk),
            "tot_tov": int(tot_tov),
            "pts_40": round((tot_pts * 2400.0) / tot_sec, 1),
            "ast_40": ast_40_val,
            "tov_40": round((tot_tov * 2400.0) / tot_sec, 1),
            "fga_40": round((fga * 2400.0) / tot_sec, 1),
            "fg3a_40": round((fg3_a * 2400.0) / tot_sec, 1),
            "position_group": pos_group,
            "height_cm": height_cm,
            "player_archetype": archetype,
            "role_tier": classify_role_tier(mpg),
            "ppg": ppg_val,
            "rpg": round(tot_trb / n, 1),
            "orb_pg": round(sum(r.get("orb", 0) for r in rows) / n, 1),
            "drb_pg": round(sum(r.get("drb", r.get("trb", 0) - r.get("orb", 0)) for r in rows) / n, 1),
            "apg": apg_val,
            "stl_pg": round(tot_stl / n, 1),
            "blk_pg": round(tot_blk / n, 1),
            "tov_pg": round(tot_tov / n, 1),
            "pf_pg": round(sum(r.get("pf", 0) for r in rows) / n, 1),
            "fg2_pct": round((fg2_m / fg2_a) * 100.0, 1) if fg2_a > 0 else 0.0,
            "fg3_pct": round((fg3_m / fg3_a) * 100.0, 1) if fg3_a > 0 else 0.0,
            "ft_pct": round((ft_m / ft_a) * 100.0, 1) if ft_a > 0 else 0.0,
            "fg2_m": int(fg2_m),
            "fg2_a": int(fg2_a),
            "fg2_mpg": round(fg2_m / n, 1),
            "fg2_apg": round(fg2_a / n, 1),
            "fg3_m": int(fg3_m),
            "fg3_a": int(fg3_a),
            "fg3_mpg": round(fg3_m / n, 1),
            "fg3_apg": round(fg3_a / n, 1),
            "ft_m": int(ft_m),
            "ft_a": int(ft_a),
            "ft_mpg": round(ft_m / n, 1),
            "ft_apg": round(ft_a / n, 1),
            "ast_tov": round(tot_ast / tot_tov, 2) if tot_tov > 0 else float(tot_ast),
            "avg_ast_pct": ast_pct_val,
            "avg_ts_pct": ts_exact,
            "avg_usg_pct": usg_val,
            "avg_tov_pct": tov_exact,
            "avg_orb_pct": w_avg("orb_pct", 100.0),
            "avg_drb_pct": w_avg("drb_pct", 100.0),
            "ftr": round(ft_a / fga, 2) if fga > 0 else 0.0,
            "ftr_pct": round((ft_a / fga) * 100.0, 1) if fga > 0 else 0.0,
            "stocks": round((tot_stl + tot_blk) / n, 1),
            "plus_minus_pg": round(sum(r.get("plus_minus", 0) for r in rows) / n, 1),
            "fg3_rate": round((fg3_a / fga) * 100.0, 1) if fga > 0 else 0.0,
            "stl_40": round((tot_stl * 2400.0) / tot_sec, 1),
            "blk_40": round((tot_blk * 2400.0) / tot_sec, 1),
            "pfd_40": round((sum(r.get("pfd", 0) for r in rows) * 2400.0) / tot_sec, 1),
            "pf_40": round((sum(r.get("pf", 0) for r in rows) * 2400.0) / tot_sec, 1),
            "foul_diff_40": round((sum(r.get("pfd", 0) - r.get("pf", 0) for r in rows) * 2400.0) / tot_sec, 1),
            "foul_trouble_pct": round((sum(1 for r in rows if r.get("pf", 0) >= 4) / n) * 100.0, 1),
            "assisted_fg_pct": round(min(100.0, (assisted_by_scorer.get(int(pid), 0) / fgm) * 100.0), 1) if fgm > 0 else 0.0,
            "assisted_fg2_pct": round(min(100.0, (assisted_2_by_scorer.get(int(pid), 0) / fg2_m) * 100.0), 1) if fg2_m > 0 else None,
            "assisted_fg3_pct": round(min(100.0, (assisted_3_by_scorer.get(int(pid), 0) / fg3_m) * 100.0), 1) if fg3_m > 0 else None,
            "_raw_zones": zc,
            "team_pace": tctx["team_pace"],
            "team_ast_fg_pct": tctx["team_ast_fg_pct"],
            "avg_ppt2": round((2.0 * fg2_m / fg2_a), 2) if fg2_a > 0 else 0.0,
            "avg_ppt3": ppt3_val,
            "avg_pptc": round(((2.0 * fg2_m + 3.0 * fg3_m) / fga), 2) if fga > 0 else 0.0,
            "avg_shot_share_fg": w_avg("shot_share_fg", 100.0),
            "ppp": ppp_exact,
            "game_score": round(gmsc_mean, 1),
            "gmsc_std": gmsc_std,
            "reb_per_40": reb_40_val,
            "q_splits": {
                "top": sp_top,
                "rest": sp_rest,
                "home": sp_home,
                "away": sp_away,
                "last5": sp_last5,
                "delta_top_gmsc": d_top_gmsc,
                "delta_top_ts": d_top_ts,
                "trend_gmsc": trend_gmsc,
            },
        })

    pos_zone_tot: dict[str, dict[str, int]] = defaultdict(lambda: {"rim": 0, "paint": 0, "mid": 0, "c3": 0, "perim": 0, "tot": 0})
    for p in summary:
        pz = pos_zone_tot[p["position_group"]]
        rz = p["_raw_zones"]
        for k in ("rim", "paint", "mid", "c3", "perim", "tot"):
            pz[k] += rz[k]
    k_prior = 15.0
    for p in summary:
        pz = pos_zone_tot[p["position_group"]]
        ptot = max(1, pz["tot"])
        rz = p.pop("_raw_zones")
        rtot = rz["tot"]
        for zk, field in (("rim", "shot_freq_rim"), ("paint", "shot_freq_paint"), ("mid", "shot_freq_mid"), ("c3", "shot_freq_c3"), ("perim", "shot_freq_perim")):
            prior = (pz[zk] / ptot) * 100.0
            raw_pct = (rz[zk] / rtot) * 100.0 if rtot > 0 else prior
            p[field] = round((rtot * raw_pct + k_prior * prior) / (rtot + k_prior), 1)

    _assign_percentiles(
        summary,
        [
            ("ppg", True),
            ("avg_ts_pct", True),
            ("avg_usg_pct", True),
            ("avg_pptc", True),
            ("avg_ast_pct", True),
            ("avg_shot_share_fg", True),
            ("reb_per_40", True),
            ("game_score", True),
        ],
    )
    summary.sort(key=lambda x: x["game_score"], reverse=True)
    return summary


def _classify_game_phases(games_meta: list[dict[str, Any]], league_key: str = "federal") -> dict[str, str]:
    playoff_start = str(LEAGUE_SEASON_CONFIG.get(league_key, {}).get("playoff_start") or "2099-01-01")
    phases: dict[str, str] = {}
    for g in games_meta:
        gid = g.get("id")
        if not gid:
            continue
        explicit = str(g.get("phase") or g.get("stage") or "").lower()
        if any(k in explicit for k in ("playoff", "elimin", "cuartos", "semi", "final", "reclasif")):
            phases[gid] = "PLAYOFF"
        elif "regular" in explicit:
            phases[gid] = "REGULAR"
        else:
            d = str(g.get("game_date") or "")[:10]
            phases[gid] = "PLAYOFF" if d >= playoff_start else "REGULAR"
    return phases


def _build_phase_bundle(
    team_stats: list[dict[str, Any]],
    player_stats: list[dict[str, Any]],
    shots: list[dict[str, Any]],
    stints: list[dict[str, Any]],
    deep_metrics: list[dict[str, Any]],
    teams: dict[int, str],
    team_confs: dict[int, str],
    team_logos: dict[int, str],
    players_meta: dict[int, dict[str, Any]],
) -> dict[str, Any]:
    teams_summary, pbp_insights = _aggregate_teams(team_stats, deep_metrics, shots)
    for t in teams_summary:
        t["conference"] = team_confs.get(t["team_id"], "Sin Zona")
        t["logo_url"] = team_logos.get(t["team_id"], "")

    players_summary = _aggregate_players(
        player_stats,
        shots=shots,
        assist_links=pbp_insights.get("assist_links"),
        teams_summary=teams_summary,
        players_meta=players_meta,
    )
    for p in players_summary:
        p["conference"] = team_confs.get(p["team_id"], "Sin Zona")
        p["photo_url"] = players_meta.get(p["player_id"], {}).get("photo_url", "")

    for link in pbp_insights["assist_links"]:
        link["team_name"] = teams.get(link["team_id"], f"Equipo {link['team_id']}")
        link["conference"] = team_confs.get(link["team_id"], "Sin Zona")

    clean_synergy = []
    for syn in pbp_insights["shot_synergy"]:
        c_raw = players_meta.get(syn["creator_id"], {}).get("full_name")
        s_raw = players_meta.get(syn["shooter_id"], {}).get("full_name")
        if not c_raw or not s_raw:
            continue
        syn["team_name"] = teams.get(syn["team_id"], f"Equipo {syn['team_id']}")
        syn["conference"] = team_confs.get(syn["team_id"], "Sin Zona")
        syn["creator_name"] = _format_player_name(c_raw)
        syn["shooter_name"] = _format_player_name(s_raw)
        clean_synergy.append(syn)
    pbp_insights["shot_synergy"] = clean_synergy

    lineup_agg: dict[tuple[int, str], dict[str, Any]] = {}
    for s in stints:
        key = (s["team_id"], s["lineup_key"])
        if key not in lineup_agg:
            pids = s.get("player_ids") or [int(x) for x in s["lineup_key"].split("-") if x.isdigit()]
            names = [_format_player_name(players_meta.get(pid, {}).get("full_name", f"#{pid}"), compact=True) for pid in pids]
            lineup_agg[key] = {
                "team_id": s["team_id"],
                "team_name": teams.get(s["team_id"], f"Equipo {s['team_id']}"),
                "lineup_names": " · ".join(names),
                "lineup_players": [{"id": pid, "name": nm} for pid, nm in zip(pids, names)],
                "seconds": 0, "poss_for": 0.0, "poss_ag": 0.0, "pts_for": 0, "pts_against": 0,
                "fgm": 0, "fga": 0, "fg3m": 0, "fg3a": 0, "orb": 0, "tov": 0,
            }
        lineup_agg[key]["seconds"] += s.get("seconds_played", 0)
        lineup_agg[key]["poss_for"] += s.get("possessions_for", 0.0)
        lineup_agg[key]["poss_ag"] += s.get("possessions_ag", 0.0)
        lineup_agg[key]["pts_for"] += s.get("pts_for", 0)
        lineup_agg[key]["pts_against"] += s.get("pts_against", 0)
        lineup_agg[key]["fgm"] += s.get("fg_made", 0)
        lineup_agg[key]["fga"] += s.get("fg_att", 0)
        lineup_agg[key]["fg3m"] += s.get("fg3_made", 0)
        lineup_agg[key]["fg3a"] += s.get("fg3_att", 0)
        lineup_agg[key]["orb"] += s.get("orb", 0)
        lineup_agg[key]["tov"] += s.get("tov", 0)

    lineups_summary = []
    for item in lineup_agg.values():
        pf, pa = item["poss_for"], item["poss_ag"]
        mins = round(item["seconds"] / 60.0, 1)
        if mins < 0.5 or pf <= 0 or pa <= 0:
            continue
        ortg = round((item["pts_for"] / pf) * 100.0, 1)
        drtg = round((item["pts_against"] / pa) * 100.0, 1)
        net = round(ortg - drtg, 1)
        pace = round(((0.5 * (pf + pa)) / (item["seconds"] / 60.0)) * 40.0, 1) if item["seconds"] > 0 else 0.0
        efg = round(((item["fgm"] + 0.5 * item["fg3m"]) / item["fga"]) * 100.0, 1) if item["fga"] > 0 else None
        tov_pct = round((item["tov"] / pf) * 100.0, 1) if pf > 0 else None
        lineups_summary.append({
            "team_name": item["team_name"],
            "conference": team_confs.get(item["team_id"], "Sin Zona"),
            "lineup_names": item["lineup_names"],
            "lineup_players": item["lineup_players"],
            "minutes": mins,
            "pace": pace,
            "poss": round(pf, 1),
            "poss_def": round(pa, 1),
            "pts_for": item["pts_for"],
            "pts_against": item["pts_against"],
            "ortg": ortg,
            "drtg": drtg,
            "net_rtg": net,
            "efg_pct": efg,
            "tov_pct": tov_pct,
            "orb": item["orb"],
        })
    lineups_summary.sort(key=lambda x: (x["minutes"], x["net_rtg"] or -999), reverse=True)

    on_off_rows: list[dict[str, Any]] = []
    rotations_by_team: dict[str, Any] = {}
    for tid in sorted({s["team_id"] for s in stints}):
        tname = teams.get(tid, f"Equipo {tid}")
        df_oo = compute_on_off_splits(stints, tid)
        if not df_oo.empty:
            for rec in df_oo.to_dict("records"):
                pid = int(rec["player_id"])
                raw_name = players_meta.get(pid, {}).get("full_name")
                if not raw_name or (rec.get("on_poss") or 0) <= 0:
                    continue
                rec["team_name"] = tname
                rec["conference"] = team_confs.get(tid, "Sin Zona")
                rec["player_name"] = _format_player_name(raw_name)
                on_off_rows.append(rec)

        rot = compute_team_rotations(stints, tid)
        if rot:
            for p_row in rot["players"]:
                raw_nm = players_meta.get(int(p_row["player_id"]), {}).get("full_name") or f"J{p_row['player_id']}"
                p_row["player_name"] = _format_player_name(raw_nm)
            pname_map = {str(p_row["player_id"]): p_row["player_name"] for p_row in rot["players"]}
            for tl in rot["top_lineup_by_min"]:
                for pid in tl["pids"]:
                    if str(pid) not in pname_map:
                        raw_nm = players_meta.get(pid, {}).get("full_name") or f"J{pid}"
                        pname_map[str(pid)] = _format_player_name(raw_nm)
            rot["player_names"] = pname_map
            rotations_by_team[tname] = rot

    oo_by_pid = {int(r["player_id"]): r for r in on_off_rows}
    stint_pace: dict[int, list[float]] = defaultdict(lambda: [0.0, 0.0])
    for s in stints:
        p_avg = 0.5 * (float(s.get("possessions_for", 0.0)) + float(s.get("possessions_ag", s.get("possessions_for", 0.0))))
        sec = float(s.get("seconds_played", 0.0))
        for pid in s.get("player_ids", []):
            stint_pace[int(pid)][0] += p_avg
            stint_pace[int(pid)][1] += sec

    for p in players_summary:
        pid = int(p["player_id"])
        oo = oo_by_pid.get(pid)
        p["on_ortg"] = oo.get("on_ortg") if oo else None
        p["on_drtg"] = oo.get("on_drtg") if oo else None
        p["on_net"] = oo.get("on_net_rtg") if oo else None
        sp = stint_pace.get(pid)
        p["on_pace40"] = round((sp[0] / (sp[1] / 60.0)) * 40.0, 1) if (sp and sp[1] > 60.0) else None
        raw_score = 0.5 * (p.get("game_score_pct") or 50) + 0.3 * (p.get("avg_ts_pct_pct") or 50) + 0.2 * (50 + max(-30, min(30, p["on_net"] or 0)))
        p["_raw_rank"] = raw_score
    _assign_percentiles(players_summary, [("_raw_rank", True)])
    for p in players_summary:
        p["rank_99"] = p.pop("_raw_rank_pct", 50)
        p.pop("_raw_rank", None)

    return {
        "teams_summary": teams_summary,
        "quarters_by_team": pbp_insights["quarters_by_team"],
        "assist_links": pbp_insights["assist_links"],
        "shot_synergy": pbp_insights["shot_synergy"],
        "players_summary": players_summary,
        "lineups_summary": lineups_summary,
        "on_off_rows": on_off_rows,
        "rotations_by_team": rotations_by_team,
    }


def _build_team_games_map(
    games_meta: list[dict[str, Any]],
    upcoming_raw: list[dict[str, Any]],
    teams: dict[int, str],
    team_logos: dict[int, str],
    game_phases: dict[str, str],
) -> tuple[dict[str, list[dict[str, Any]]], dict[str, list[dict[str, Any]]]]:
    """Construye el historial de partidos jugados y la lista de próximos partidos por equipo."""
    played: dict[str, list[dict[str, Any]]] = defaultdict(list)
    upcoming: dict[str, list[dict[str, Any]]] = defaultdict(list)

    def _add_played(tid: int, opp_id: int, is_home: bool, pts_for: int, pts_ag: int, g: dict[str, Any]) -> None:
        tname = teams.get(tid, f"Equipo {tid}")
        opp_name = teams.get(opp_id, f"Equipo {opp_id}")
        played[tname].append({
            "game_id": g.get("id", ""),
            "date": str(g.get("game_date") or "")[:19],
            "date_fmt": _format_date_es(g.get("game_date")),
            "is_home": is_home,
            "won": pts_for > pts_ag,
            "pts_for": int(pts_for),
            "pts_against": int(pts_ag),
            "opp_id": opp_id,
            "opp_name": opp_name,
            "opp_logo": team_logos.get(opp_id, ""),
            "phase": game_phases.get(g.get("id", ""), "REGULAR"),
            "venue": g.get("venue") or "",
            "match_url": g.get("match_url") or "",
        })

    def _add_upcoming(tid: int, opp_id: int, is_home: bool, g: dict[str, Any]) -> None:
        tname = teams.get(tid, f"Equipo {tid}")
        opp_name = teams.get(opp_id, f"Equipo {opp_id}")
        upcoming[tname].append({
            "game_id": g.get("id", ""),
            "date": str(g.get("game_date") or "")[:19],
            "date_fmt": _format_date_es(g.get("game_date")),
            "time_fmt": str(g.get("game_date") or "")[11:16] if len(str(g.get("game_date") or "")) >= 16 else "",
            "is_home": is_home,
            "opp_id": opp_id,
            "opp_name": opp_name,
            "opp_logo": team_logos.get(opp_id, ""),
            "venue": g.get("venue") or "",
            "match_url": g.get("match_url") or "",
        })

    for g in games_meta:
        hid = g.get("home_team_id")
        aid = g.get("away_team_id")
        hs = g.get("home_score")
        as_ = g.get("away_score")
        if hid is None or aid is None:
            continue
        if hs is not None and as_ is not None and (hs > 0 or as_ > 0):
            _add_played(hid, aid, True, hs, as_, g)
            _add_played(aid, hid, False, as_, hs, g)
        else:
            _add_upcoming(hid, aid, True, g)
            _add_upcoming(aid, hid, False, g)

    # Soporte para archivo dedicado `upcoming_games.json` cuando el backend sume el fixture futuro
    for g in upcoming_raw:
        hid = g.get("home_team_id")
        aid = g.get("away_team_id")
        if hid is None or aid is None:
            continue
        _add_upcoming(hid, aid, True, g)
        _add_upcoming(aid, hid, False, g)

    for tname in played:
        played[tname].sort(key=lambda x: x["date"], reverse=True)
    for tname in upcoming:
        upcoming[tname].sort(key=lambda x: x["date"])

    return dict(played), dict(upcoming)


def _encode_shots_compact(
    shots: list[dict[str, Any]],
    teams: dict[int, str],
    team_confs: dict[int, str],
    players_meta: dict[int, dict[str, Any]],
) -> tuple[list[list[Any]], dict[str, Any]]:
    """Codifica los tiros de forma compacta (reduce el HTML ~85% sin perder precisión)."""
    game_id_map: dict[str, int] = {}
    player_names_used: dict[str, str] = {}
    compact: list[list[Any]] = []

    for s in shots:
        gid = s.get("game_id", "")
        if gid not in game_id_map:
            game_id_map[gid] = len(game_id_map)
        g_idx = game_id_map[gid]

        pid = s.get("player_id") or 0
        if pid and str(pid) not in player_names_used:
            raw_pn = players_meta.get(pid, {}).get("full_name", f"#{pid}")
            player_names_used[str(pid)] = _format_player_name(raw_pn)

        fam = s.get("shot_family", "Pintura")
        fam_idx = SHOT_FAMILY_IDX.get(fam, 1)
        cy_v = float(s.get("coord_y") or 50.0)
        side_idx = 1 if cy_v < 45.0 else (2 if cy_v > 55.0 else 0)
        ph_idx = 1 if s.get("phase") == "PLAYOFF" else 0

        compact.append([
            int(s.get("team_id") or 0),
            int(s.get("defending_team_id") or 0),
            int(pid),
            int(s.get("period") or 1),
            int(s.get("shot_value") or 2),
            1 if s.get("made") else 0,
            round(float(s.get("coord_x") or 0.0), 1),
            round(float(s.get("coord_y") or 0.0), 1),
            fam_idx,
            ph_idx,
            side_idx,
            g_idx,
        ])

    lookups = {
        "families": SHOT_FAMILIES,
        "teams": {str(k): v for k, v in teams.items()},
        "team_confs": {str(k): v for k, v in team_confs.items()},
        "players": player_names_used,
    }
    return compact, lookups


def _build_league_payload(data_dir: Path, league_key: str, league_label: str, league_subtitle: str, logo_uri: str) -> dict[str, Any]:
    def _lj(fname: str) -> list[dict[str, Any]]:
        p = data_dir / fname
        return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []

    teams_raw = _lj("teams.json")
    teams = {t["id"]: _format_team_name(t["name"]) for t in teams_raw}
    team_confs = {t["id"]: (t.get("conference") or "Sin Zona") for t in teams_raw}
    team_logos = {t["id"]: (t.get("logo_url") or "") for t in teams_raw}

    games_meta_raw = _lj("games_meta.json")
    seen_sig: set[tuple[str, int, int]] = set()
    games_meta: list[dict[str, Any]] = []
    valid_gids: set[str] = set()
    for g in games_meta_raw:
        gid = str(g.get("id") or "")
        hid, aid = g.get("home_team_id"), g.get("away_team_id")
        if hid is not None and aid is not None:
            sig = (str(g.get("game_date") or "")[:10], int(hid), int(aid))
            if sig in seen_sig:
                continue
            seen_sig.add(sig)
        games_meta.append(g)
        if gid:
            valid_gids.add(gid)

    upcoming_raw = _lj("upcoming_games.json")
    for g in games_meta:
        teams.setdefault(g["home_team_id"], _format_team_name(g["home_team_name"]))
        teams.setdefault(g["away_team_id"], _format_team_name(g["away_team_name"]))
        team_confs.setdefault(g["home_team_id"], "Sin Zona")
        team_confs.setdefault(g["away_team_id"], "Sin Zona")

    players_meta = {p["id"]: p for p in _lj("players.json")}
    matched_pos_path = data_dir / "positions_matched.json"
    if matched_pos_path.exists():
        for k, v in json.loads(matched_pos_path.read_text(encoding="utf-8")).items():
            pid = int(k)
            prev = players_meta.get(pid, {"id": pid})
            if isinstance(v, dict):
                prev["matched_pos_info"] = v
                if v.get("pos_precision") == "exact" and v.get("position_group") in ("Base", "Exterior", "Interior"):
                    prev["position_group"] = v["position_group"]
                if v.get("height_cm"):
                    prev["height_cm"] = int(v["height_cm"])
                if v.get("age"):
                    prev["age"] = int(v["age"])
            elif isinstance(v, str) and v in ("Base", "Exterior", "Interior"):
                prev["position_group"] = v
                prev["matched_pos_info"] = {"position_group": v, "pos_precision": "exact", "allowed_groups": [v]}
            players_meta[pid] = prev
    pbp_names_path = data_dir / "pbp_player_names.json"
    if pbp_names_path.exists():
        for k, v in json.loads(pbp_names_path.read_text(encoding="utf-8")).items():
            pid = int(k)
            prev = players_meta.get(pid, {"id": pid})
            prev["full_name"] = v
            players_meta[pid] = prev

    team_stats = [r for r in _lj("team_game_stats.json") if not valid_gids or str(r.get("game_id")) in valid_gids]
    player_stats = [r for r in _lj("player_game_stats.json") if not valid_gids or str(r.get("game_id")) in valid_gids]
    shots = [r for r in _lj("shots.json") if not valid_gids or str(r.get("game_id")) in valid_gids]
    stints = [r for r in _lj("lineup_stints.json") if not valid_gids or str(r.get("game_id")) in valid_gids]
    deep_metrics = [r for r in (_lj("pbp_deep_metrics.json") or _lj("team_deep_metrics.json")) if not valid_gids or str(r.get("game_id")) in valid_gids]

    game_phases = _classify_game_phases(games_meta, league_key)
    game_dates = {g.get("id"): str(g.get("game_date") or "")[:19] for g in games_meta if g.get("id")}
    game_opponents = {(t["game_id"], t["team_id"]): t["opponent_id"] for t in team_stats}
    game_is_home = {(t["game_id"], t["team_id"]): bool(t.get("is_home")) for t in team_stats}

    for s in shots:
        s["team_name"] = teams.get(s.get("team_id"), f"Equipo {s.get('team_id')}")
        s["conference"] = team_confs.get(s.get("team_id"), "Sin Zona")
        s["phase"] = game_phases.get(s.get("game_id"), "REGULAR")
        def_id = game_opponents.get((s.get("game_id"), s.get("team_id")))
        s["defending_team_id"] = def_id
        s["defending_team_name"] = teams.get(def_id, f"Equipo {def_id}") if def_id else None
        s["defending_conference"] = team_confs.get(def_id, "Sin Zona") if def_id else "Sin Zona"
        raw_pn = players_meta.get(s.get("player_id"), {}).get("full_name", f"#{s.get('player_id')}")
        s["player_name"] = _format_player_name(raw_pn) if s.get("player_id") else "Sin registro"
        s["shot_family"] = _map_shot_zone_geo(s.get("zone_code"), s.get("coord_x"), s.get("coord_y"), s.get("shot_value"))

    for t in team_stats:
        t["team_name"] = teams.get(t.get("team_id"), f"Equipo {t.get('team_id')}")
        t["opp_name"] = teams.get(t.get("opponent_id"), f"Equipo {t.get('opponent_id')}")
        t["phase"] = game_phases.get(t.get("game_id"), "REGULAR")
        t["game_date"] = game_dates.get(t.get("game_id"), "")

    for p in player_stats:
        raw_pn = players_meta.get(p.get("player_id"), {}).get("full_name", f"Jugador {p.get('player_id')}")
        p["full_name"] = _format_player_name(raw_pn)
        p["team_name"] = teams.get(p.get("team_id"), f"Equipo {p.get('team_id')}")
        p["phase"] = game_phases.get(p.get("game_id"), "REGULAR")
        p["game_date"] = game_dates.get(p.get("game_id"), "")
        p["opponent_id"] = game_opponents.get((p.get("game_id"), p.get("team_id")))
        p["is_home"] = game_is_home.get((p.get("game_id"), p.get("team_id")))

    # Fijar posición táctica UNA sola vez sobre toda la temporada (ALL) con cascada v2 (Exacta -> Parcial/Altura -> ML Quintetos)
    # Así un jugador nunca cambia de posición al cambiar el filtro a Playoffs o Top 25%.
    full_pos_feats = build_player_position_features(
        player_stats, shots=shots, stints=stints, deep_metrics=deep_metrics, min_seconds=0.0
    )
    for pid_int, fvec in full_pos_feats.items():
        pmeta = players_meta.get(pid_int, {"id": pid_int})
        pos_res, pos_conf, pos_src = predict_position_cascade(fvec, pmeta.get("matched_pos_info"))
        if pos_res in ("Base", "Exterior", "Interior"):
            pmeta["resolved_position"] = pos_res
            pmeta["pos_confidence"] = pos_conf
            pmeta["pos_source"] = pos_src
        players_meta[pid_int] = pmeta

    bundle_all = _build_phase_bundle(team_stats, player_stats, shots, stints, deep_metrics, teams, team_confs, team_logos, players_meta)

    playoff_games_count = len({t["game_id"] for t in team_stats if t["phase"] == "PLAYOFF"})
    regular_games_count = len({t["game_id"] for t in team_stats if t["phase"] == "REGULAR"})

    def _filter_phase(ph: str) -> dict[str, Any]:
        ts_f = [t for t in team_stats if t["phase"] == ph]
        ps_f = [p for p in player_stats if p["phase"] == ph]
        sh_f = [s for s in shots if s["phase"] == ph]
        st_f = [s for s in stints if game_phases.get(s.get("game_id"), "REGULAR") == ph]
        dm_f = [d for d in deep_metrics if game_phases.get(d.get("game_id"), "REGULAR") == ph]
        return _build_phase_bundle(ts_f, ps_f, sh_f, st_f, dm_f, teams, team_confs, team_logos, players_meta)

    # Evitar duplicar el bundle completo de Fase Regular o Playoffs vacíos cuando aún no hay Playoffs
    phases_out: dict[str, Any] = {}
    if playoff_games_count > 0:
        phases_out["REGULAR"] = _filter_phase("REGULAR")
        phases_out["PLAYOFF"] = _filter_phase("PLAYOFF")

    # Filtro especial: partidos jugados frente a rivales del Top 25% (por Net Rating)
    all_ts_sorted = bundle_all["teams_summary"]
    top_n_teams = max(1, int(round(len(all_ts_sorted) * 0.25))) if all_ts_sorted else 0
    top_team_ids = {t["team_id"] for t in all_ts_sorted[:top_n_teams]}
    ts_top = [t for t in team_stats if t.get("opponent_id") in top_team_ids]
    ps_top = [p for p in player_stats if p.get("opponent_id") in top_team_ids]
    sh_top = [s for s in shots if s.get("defending_team_id") in top_team_ids]
    st_top = [s for s in stints if game_opponents.get((s.get("game_id"), s.get("team_id"))) in top_team_ids]
    top_game_ids = {t["game_id"] for t in ts_top}
    dm_top = [d for d in deep_metrics if d.get("game_id") in top_game_ids]
    bundle_top25 = _build_phase_bundle(ts_top, ps_top, sh_top, st_top, dm_top, teams, team_confs, team_logos, players_meta)
    # Conservar q_splits del conjunto completo en los jugadores de TOP25 para mostrarlo en la ficha
    full_q_map = {p["player_id"]: p.get("q_splits") for p in bundle_all["players_summary"]}
    for p in bundle_top25["players_summary"]:
        p["q_splits"] = full_q_map.get(p["player_id"], p.get("q_splits"))
    phases_out["TOP25"] = bundle_top25

    for p in bundle_all["players_summary"]:
        p["league"] = league_label
        p["league_key"] = league_key

    for b in phases_out.values():
        for p in b["players_summary"]:
            p["league"] = league_label
            p["league_key"] = league_key

    team_games, upcoming_games = _build_team_games_map(games_meta, upcoming_raw, teams, team_logos, game_phases)
    shots_compact, shots_lookups = _encode_shots_compact(shots, teams, team_confs, players_meta)
    zones_list = sorted({t["conference"] for t in bundle_all["teams_summary"] if t.get("conference")})

    # Boxscores compactos por partido (para Modal de Boxscore y Game Log por jugador)
    # Formato fila jugador: [pid, min, pts, trb, ast, stl, blk, tov, fg2m, fg2a, fg3m, fg3a, ftm, fta, pm, gmsc]
    ts_by_gid: dict[str, dict[int, dict[str, Any]]] = defaultdict(dict)
    for t_r in team_stats:
        ts_by_gid[str(t_r.get("game_id"))][int(t_r["team_id"])] = t_r
    ps_by_gid_tid: dict[tuple[str, int], list[list[Any]]] = defaultdict(list)
    for p_r in player_stats:
        if (p_r.get("seconds_played") or 0) <= 0:
            continue
        ps_by_gid_tid[(str(p_r.get("game_id")), int(p_r["team_id"]))].append([
            int(p_r["player_id"]),
            round(float(p_r.get("seconds_played", 0)) / 60.0, 1),
            int(p_r.get("pts", 0)),
            int(p_r.get("trb", 0)),
            int(p_r.get("ast", 0)),
            int(p_r.get("stl", 0)),
            int(p_r.get("blk", 0)),
            int(p_r.get("tov", 0)),
            int(p_r.get("fg2_made", 0)),
            int(p_r.get("fg2_att", 0)),
            int(p_r.get("fg3_made", 0)),
            int(p_r.get("fg3_att", 0)),
            int(p_r.get("ft_made", 0)),
            int(p_r.get("ft_att", 0)),
            int(p_r.get("plus_minus", 0)),
            round(float(p_r.get("game_score", 0.0)), 1),
        ])
    q_by_gid: dict[str, dict[str, Any]] = {str(dm.get("game_id")): dm.get("quarters", {}) for dm in deep_metrics if dm.get("game_id")}

    game_boxscores: dict[str, Any] = {}
    for g in games_meta:
        gid = str(g.get("id") or "")
        hid, aid = g.get("home_team_id"), g.get("away_team_id")
        if not gid or hid is None or aid is None:
            continue
        h_box = sorted(ps_by_gid_tid.get((gid, int(hid)), []), key=lambda x: x[2], reverse=True)
        a_box = sorted(ps_by_gid_tid.get((gid, int(aid)), []), key=lambda x: x[2], reverse=True)
        if not h_box and not a_box:
            continue
        hts = ts_by_gid.get(gid, {}).get(int(hid), {})
        ats = ts_by_gid.get(gid, {}).get(int(aid), {})
        qm = q_by_gid.get(gid, {})
        hq = [int(qm.get(str(hid), {}).get(str(q), {}).get("pts_for", 0)) for q in (1, 2, 3, 4)] if str(hid) in qm else []
        aq = [int(qm.get(str(aid), {}).get(str(q), {}).get("pts_for", 0)) for q in (1, 2, 3, 4)] if str(aid) in qm else []
        is_incomp = bool(hts.get("incomplete_box") or ats.get("incomplete_box"))
        g_min = int(hts.get("game_minutes") or ats.get("game_minutes") or 40)
        game_boxscores[gid] = {
            "d": _format_date_es(g.get("game_date")),
            "iso": str(g.get("game_date") or "")[:10],
            "h": int(hid),
            "a": int(aid),
            "hs": int(g.get("home_score") or hts.get("pts_for") or 0),
            "as": int(g.get("away_score") or ats.get("pts_for") or 0),
            "gm": g_min,
            "hq": hq,
            "aq": aq,
            "hff": [
                round(float(hts.get("ortg", 0)), 1),
                round(float(hts.get("efg_pct", 0)), 1),
                round(float(hts.get("tov_pct", 0)), 1),
                round(float(hts.get("orb_pct", 0)), 1),
                round(float(hts.get("ftr", 0)), 2),
                round(float(hts.get("pace", 0)), 1),
            ] if (hts and not is_incomp) else [],
            "aff": [
                round(float(ats.get("ortg", 0)), 1),
                round(float(ats.get("efg_pct", 0)), 1),
                round(float(ats.get("tov_pct", 0)), 1),
                round(float(ats.get("orb_pct", 0)), 1),
                round(float(ats.get("ftr", 0)), 2),
                round(float(ats.get("pace", 0)), 1),
            ] if (ats and not is_incomp) else [],
            "hb": h_box,
            "ab": a_box,
        }
        if is_incomp:
            game_boxscores[gid]["incomp"] = 1

    played_dates = [str(g.get("game_date") or "")[:10] for g in games_meta if g.get("home_score") is not None and g.get("game_date")]
    last_game_iso = max(played_dates) if played_dates else ""
    last_game_fmt = _format_date_es(last_game_iso) if last_game_iso else ""

    return {
        "meta": {
            "league_key": league_key,
            "league_name": league_label,
            "subtitle": league_subtitle,
            "logo_uri": logo_uri,
            "teams_count": len(bundle_all["teams_summary"]),
            "zones_count": len(zones_list),
            "has_zones": len(zones_list) > 1,
            "games_count": len({t["game_id"] for t in team_stats}),
            "regular_games_count": regular_games_count,
            "playoff_games_count": playoff_games_count,
            "stints_count": len(stints),
            "shots_count": len(shots),
            "last_updated": last_game_fmt,
            "last_game_date": last_game_fmt,
        },
        "shots_compact": shots_compact,
        "shots_lookups": shots_lookups,
        "game_boxscores": game_boxscores,
        "team_games": team_games,
        "upcoming_games": upcoming_games,
        **bundle_all,
        "phases": phases_out,
    }


def _write_split_data_bundles(datasets: dict[str, Any], data_dir: Path) -> dict[str, Any]:
    data_dir.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, Any] = {}
    search_teams: list[dict[str, Any]] = []
    search_players: list[dict[str, Any]] = []

    for key, ds in datasets.items():
        phases = ds.get("phases") or {}
        base_payload = {k: v for k, v in ds.items() if k != "phases"}
        base_file = data_dir / f"{key}.json"
        base_file.write_text(
            json.dumps(_sanitize_for_json(base_payload), ensure_ascii=False, allow_nan=False, separators=(",", ":")),
            encoding="utf-8",
        )

        phase_urls: dict[str, str] = {}
        for ph in ("REGULAR", "PLAYOFF", "TOP25"):
            ph_file = data_dir / f"{key}_phase_{ph}.json"
            if ph in phases:
                ph_file.write_text(
                    json.dumps(_sanitize_for_json(phases[ph]), ensure_ascii=False, allow_nan=False, separators=(",", ":")),
                    encoding="utf-8",
                )
                phase_urls[ph] = f"data/{key}_phase_{ph}.json"
            else:
                if ph_file.exists():
                    ph_file.unlink()
                if ph == "REGULAR":
                    phase_urls[ph] = "__BASE__"
                elif ph == "PLAYOFF":
                    phase_urls[ph] = "__EMPTY__"

        manifest[key] = {
            "meta": _sanitize_for_json(ds.get("meta") or {}),
            "players_count": len(ds.get("players_summary") or []),
            "dataUrl": f"data/{key}.json",
            "phaseUrls": phase_urls,
        }

        for t in (ds.get("teams_summary") or []):
            search_teams.append({
                "team_name": t.get("team_name"),
                "conference": t.get("conference") or "",
                "logo_url": t.get("logo_url") or "",
                "wins": t.get("wins", 0),
                "losses": t.get("losses", 0),
                "gp": t.get("gp", 0),
                "net_rtg": t.get("net_rtg", 0),
                "leagueKey": key,
            })
        for p in (ds.get("players_summary") or []):
            search_players.append({
                "player_id": p.get("player_id"),
                "full_name": p.get("full_name") or "",
                "team_name": p.get("team_name") or "",
                "position_group": p.get("position_group") or "",
                "player_archetype": p.get("player_archetype") or "",
                "photo_url": p.get("photo_url") or "",
                "ppg": p.get("ppg", 0),
                "avg_ts_pct": p.get("avg_ts_pct", 0),
                "game_score": p.get("game_score", 0),
                "leagueKey": key,
            })

    (data_dir / "search_index.json").write_text(
        json.dumps(
            _sanitize_for_json({"teams": search_teams, "players": search_players}),
            ensure_ascii=False,
            allow_nan=False,
            separators=(",", ":"),
        ),
        encoding="utf-8",
    )
    (data_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, allow_nan=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return manifest


def build_talar_analytics_html(
    output_path: Path | None = None,
    ui_only: bool = False,
    single_file: bool = False,
) -> Path:
    out = output_path or (TALAR_DIR / "talar_analytics.html")
    out.parent.mkdir(parents=True, exist_ok=True)
    data_out_dir = out.parent / "data"

    def _asset_ref(filename: str) -> str:
        if single_file:
            return _encode_asset_uri(filename)
        return f"assets/{filename}" if (ASSETS_DIR / filename).exists() else ""

    logo_fed_uri = _asset_ref("logo_federal.png")
    logo_arg_uri = _asset_ref("logo_argentina.png")
    logo_lnb_uri = _asset_ref("logo_lnb.png")
    logo_ldd_uri = _asset_ref("logo_desarrollo.png") or logo_lnb_uri
    logo_talar_uri = _asset_ref("logo_el_talar.jpg")
    favicon_svg = (
        "data:image/svg+xml,"
        "%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E"
        "%3Ccircle cx='32' cy='32' r='29' fill='%23ea580c' stroke='%231e293b' stroke-width='4'/%3E"
        "%3Cline x1='3' y1='32' x2='61' y2='32' stroke='%231e293b' stroke-width='3.5'/%3E"
        "%3Cline x1='32' y1='3' x2='32' y2='61' stroke='%231e293b' stroke-width='3.5'/%3E"
        "%3Cpath d='M13 11 C25 22 25 42 13 53' fill='none' stroke='%231e293b' stroke-width='3.5'/%3E"
        "%3Cpath d='M51 11 C39 22 39 42 51 53' fill='none' stroke='%231e293b' stroke-width='3.5'/%3E"
        "%3C/svg%3E"
    )

    datasets: dict[str, Any] = {}
    manifest: dict[str, Any] | None = None
    datasets_json = "{}"

    manifest_file = data_out_dir / "manifest.json"
    if ui_only and not single_file and manifest_file.exists():
        manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
        for key in manifest.keys():
            datasets[key] = True
    elif ui_only and out.exists():
        prev_html = out.read_text(encoding="utf-8")
        s_mark = "const DATASETS = "
        e_mark = ";\n    let DATA ="
        s_idx = prev_html.find(s_mark)
        e_idx = prev_html.find(e_mark, s_idx + len(s_mark)) if s_idx != -1 else -1
        if s_idx != -1 and e_idx != -1:
            candidate = prev_html[s_idx + len(s_mark):e_idx]
            if candidate.startswith("{") and candidate.endswith("}") and len(candidate) > 1000:
                if single_file:
                    datasets_json = candidate
                    for key in ("lnb", "argentina", "desarrollo", "federal"):
                        if f'"{key}":' in candidate:
                            datasets[key] = True
                else:
                    parsed = json.loads(candidate)
                    manifest = _write_split_data_bundles(parsed, data_out_dir)
                    for key in manifest.keys():
                        datasets[key] = True

    if manifest is None and (not single_file or datasets_json == "{}"):
        lnb_dir = BASE_DIR / "data_lnb"
        if (lnb_dir / "teams.json").exists():
            datasets["lnb"] = _build_league_payload(
                lnb_dir,
                "lnb",
                "La Liga Nacional",
                f"Asociación de Clubes (AdC) · {LEAGUE_SEASON_CONFIG['lnb']['season_label']}",
                logo_lnb_uri,
            )
        la_dir = BASE_DIR / "data_la"
        if (la_dir / "teams.json").exists():
            datasets["argentina"] = _build_league_payload(
                la_dir,
                "argentina",
                "La Liga Argentina",
                f"Asociación de Clubes (AdC) · {LEAGUE_SEASON_CONFIG['argentina']['season_label']}",
                logo_arg_uri,
            )
        ldd_dir = BASE_DIR / "data_ldd"
        if (ldd_dir / "teams.json").exists():
            datasets["desarrollo"] = _build_league_payload(
                ldd_dir,
                "desarrollo",
                "Liga de Desarrollo",
                f"Liga Próximo (AdC) · {LEAGUE_SEASON_CONFIG['desarrollo']['season_label']}",
                logo_ldd_uri,
            )
        datasets["federal"] = _build_league_payload(
            DATA_DIR,
            "federal",
            "La Liga Federal",
            f"Confederación Argentina de Básquetbol (CAB) · {LEAGUE_SEASON_CONFIG['federal']['season_label']}",
            logo_fed_uri,
        )

        if single_file:
            datasets_json = json.dumps(
                _sanitize_for_json(datasets),
                ensure_ascii=False,
                allow_nan=False,
                separators=(",", ":"),
            )
            manifest = {
                k: {
                    "meta": _sanitize_for_json(v.get("meta") or {}),
                    "players_count": len(v.get("players_summary") or []),
                    "dataUrl": None,
                    "phaseUrls": {},
                }
                for k, v in datasets.items()
            }
        else:
            manifest = _write_split_data_bundles(datasets, data_out_dir)

    if manifest is None:
        manifest = {}

    manifest_json = json.dumps(manifest, ensure_ascii=False, allow_nan=False, separators=(",", ":"))

    css_text = (WEB_DIR / "styles.css").read_text(encoding="utf-8")
    js_text = (WEB_DIR / "app.js").read_text(encoding="utf-8")
    css_v = hashlib.sha256(css_text.encode("utf-8")).hexdigest()[:10]
    js_v = hashlib.sha256(js_text.encode("utf-8")).hexdigest()[:10]
    style_tag = f"<style>{css_text}</style>" if single_file else f'<link rel="stylesheet" href="web/styles.css?v={css_v}" />'
    app_script_tag = (
        f"<script>\n    const LEAGUE_MANIFEST = {manifest_json};\n    const DATASETS = {datasets_json};\n    let DATA = DATASETS.federal || DATASETS.argentina || DATASETS.lnb || {{}};\n    {js_text}\n  </script>"
        if single_file
        else f'<script>\n    const LEAGUE_MANIFEST = {manifest_json};\n    const DATASETS = {datasets_json};\n    let DATA = DATASETS.federal || DATASETS.argentina || DATASETS.lnb || {{}};\n  </script>\n  <script src="web/app.js?v={js_v}"></script>'
    )

    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Talar Analytics · Plataforma de Inteligencia en Básquet</title>
  <link rel="icon" type="image/svg+xml" href="{favicon_svg}" />
  {style_tag}
</head>
<body>
  <!-- ========== PANTALLA DE ACCESO CON CONTRASEÑA (WEBGL 4K 3D BASKETBALL) ========== -->
  <div id="authGateScreen" class="auth-gate">
    <canvas id="gateBallsCanvas" class="auth-balls-canvas" aria-hidden="true"></canvas>

    <div class="auth-stage">
      <div id="authCard" class="auth-card">
        <div class="auth-brand-row">
          <img class="brand-crest-img lg" src="{logo_talar_uri}" alt="Escudo Club El Talar" />
          <div>
            <span class="auth-eyebrow">CLUB ATLÉTICO EL TALAR · ACCESO PRIVADO</span>
            <h1 class="auth-title">Talar Analytics</h1>
          </div>
        </div>

        <p class="auth-subtitle">Plataforma de inteligencia deportiva, scouting avanzado y mapas de tiro FIBA.</p>

        <form id="authForm" class="auth-form" onsubmit="submitGatePassword(event)" autocomplete="off">
          <label class="auth-label" for="authPasswordInput">Contraseña de acceso</label>
          <div class="auth-input-wrap">
            <svg class="auth-lock-ico" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            <input id="authPasswordInput" class="auth-input" type="password" placeholder="Ingresá la clave..." autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="go" />
            <button type="button" class="auth-eye-btn" onclick="toggleGatePassVisibility()" title="Mostrar / ocultar contraseña" aria-label="Mostrar contraseña">
              <svg id="authEyeIcon" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
          </div>
          <div id="authErrorMsg" class="auth-error" role="alert"></div>
          <button type="submit" class="auth-submit-btn">
            <span>Ingresar a Talar Analytics</span>
            <span class="auth-btn-arrow">→</span>
          </button>
        </form>

        <div class="auth-meta-strip">
          <span>La Liga Nacional</span>
          <span>·</span>
          <span>La Liga Argentina</span>
          <span>·</span>
          <span>Liga de Desarrollo</span>
          <span>·</span>
          <span>La Liga Federal</span>
        </div>
      </div>
    </div>
  </div>

  <!-- ========== PANTALLA 0: SELECTOR DE LIGA ========== -->
  <div id="landingScreen" class="landing-screen" style="display:none">
    <button type="button" class="landing-logout-btn" onclick="lockGate()" title="Cerrar sesión y volver a la pantalla de contraseña">
      <svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
      <span>Salir</span>
    </button>
    <div class="landing-inner">
      <div class="landing-masthead">
        <div class="landing-brand-lockup">
          <img class="brand-crest-img lg" src="{logo_talar_uri}" alt="Escudo Club El Talar" />
          <div class="landing-brand-meta">
            <span class="landing-eyebrow">CLUB ATLÉTICO EL TALAR · DEPARTAMENTO DE ANÁLISIS</span>
            <h1 class="landing-title">Talar Analytics</h1>
          </div>
        </div>
        <p class="landing-subtitle">Inteligencia deportiva, evaluación de rivales, mapas de tiro FIBA y scouting de mercado sobre las cuatro categorías del básquet argentino.</p>
      </div>
      <div id="landingLeagueCards" class="landing-cards"></div>
      <div class="landing-footnote">
        <span>Four Factors &amp; Play-by-Play</span>
        <span class="fn-sep">·</span>
        <span>Mapas de Tiro FIBA</span>
        <span class="fn-sep">·</span>
        <span>Quintetos &amp; On/Off</span>
        <span class="fn-sep">·</span>
        <span>Scouting &amp; Encaje de Plantel</span>
      </div>
    </div>
  </div>

  <!-- ========== APLICACIÓN PRINCIPAL (ANCHO COMPLETO, SIN BARRA LATERAL) ========== -->
  <div id="appWorkspace" class="app-workspace" style="display:none">
    <!-- BARRA SUPERIOR HORIZONTAL -->
    <header class="top-navbar no-print">
      <div class="nav-left">
        <button class="brand-home-btn" onclick="goToLanding()" title="Volver a la selección de competencia">
          <img class="brand-crest-img sm" src="{logo_talar_uri}" alt="Escudo El Talar" />
          <div class="brand-wordmark">
            <strong>TALAR ANALYTICS</strong>
            <span id="navLeagueSub">Inteligencia Deportiva</span>
          </div>
        </button>

        <div class="league-switch-wrap">
          <img id="navLeagueLogo" class="nav-league-logo" src="" alt="" />
          <select id="globalLeagueSelect" class="pro-select league-select" onchange="onGlobalLeagueChange()" title="Cambiar torneo">
            {"<option value=\"lnb\">La Liga Nacional</option>" if "lnb" in datasets else ""}
            {"<option value=\"argentina\">La Liga Argentina</option>" if "argentina" in datasets else ""}
            {"<option value=\"desarrollo\">Liga de Desarrollo</option>" if "desarrollo" in datasets else ""}
            <option value="federal">La Liga Federal</option>
          </select>
        </div>
      </div>

      <nav class="top-nav-tabs" aria-label="Navegación principal">
        <button class="top-tab active" data-view="teams-hub" onclick="switchMainView('teams-hub')">
          <svg viewBox="0 0 24 24"><path d="M12 2L4 5v6.09c0 5.05 3.41 9.76 8 10.91 4.59-1.15 8-5.86 8-10.91V5l-8-3z"/></svg>
          Equipos
        </button>
        <button class="top-tab" data-view="overview" onclick="switchMainView('overview')">
          <svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>
          Panorama de Liga
        </button>
        <button class="top-tab" data-view="scouting" onclick="switchMainView('scouting')">
          <svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          Scouting
        </button>
        <button class="top-tab" data-view="compare" onclick="switchMainView('compare')">
          <svg viewBox="0 0 24 24"><path d="M16 3h5v5"/><path d="M4 20L21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/></svg>
          Comparador
        </button>
        <button class="top-tab" data-view="prematch" onclick="switchMainView('prematch')">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
          Informe Pre-Partido
        </button>
      </nav>

      <div class="nav-right">
        <button class="quick-search-trigger" onclick="openQuickSearch()" title="Buscar cualquier club o jugador en las 4 ligas (Ctrl+K o /)">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <span class="qs-lbl">Buscar club o jugador…</span>
          <kbd class="qs-kbd">Ctrl K</kbd>
        </button>
        <select id="globalZoneSelect" class="pro-select zone-select" onchange="onGlobalZoneChange()" title="Filtrar por Zona" style="display:none"></select>
        <span class="status-chip"><span class="status-dot"></span><span id="statusChipText">Sincronizado</span></span>
        <button type="button" class="nav-logout-btn" onclick="lockGate()" title="Cerrar sesión y volver a la pantalla de contraseña">
          <svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          <span>Salir</span>
        </button>
      </div>
    </header>

    <!-- CONTENIDO A ANCHO COMPLETO -->
    <main class="main-container">
      <!-- ==================== VIEW 1: EQUIPOS (SELECTOR + PERFIL DE EQUIPO) ==================== -->
      <section id="view-teams-hub" class="view active">
        <!-- SUBVISTA A: SELECTOR DE EQUIPOS CON LOGOS -->
        <div id="teamDirectoryPane">
          <div class="dir-hero">
            <div class="dir-hero-left">
              <img id="dirLeagueLogo" class="dir-league-logo" src="" alt="" />
              <div>
                <h2 id="dirLeagueTitle" class="dir-title">Equipos</h2>
                <p id="dirLeagueMeta" class="dir-sub">Seleccioná un equipo para ver su perfil estadístico completo</p>
              </div>
            </div>
            <div class="dir-controls">
              <div class="search-box-lg">
                <svg viewBox="0 0 24 24" class="search-ico"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                <input id="teamDirSearch" type="text" class="search-input-lg" placeholder="Buscar equipo por nombre o zona..." oninput="renderTeamDirectory()" autocomplete="off" />
                <button id="teamDirClear" class="search-clear-btn" onclick="clearTeamDirSearch()" style="display:none" title="Limpiar">&times;</button>
              </div>
              <div class="segmented" title="Ordenar equipos">
                <button class="seg-btn active" onclick="setTeamDirSort('RANK', this)">Por Rendimiento</button>
                <button class="seg-btn" onclick="setTeamDirSort('ALPHA', this)">A – Z</button>
              </div>
            </div>
          </div>

          <div id="dirZonePills" class="zone-pills-bar" style="display:none"></div>
          <div id="teamDirGridContainer"></div>
        </div>

        <!-- SUBVISTA B: PERFIL COMPLETO DEL EQUIPO -->
        <div id="teamProfilePane" style="display:none">
          <div class="profile-crumb-bar no-print">
            <div class="control-group">
              <button class="btn-back" onclick="closeTeamProfile()">
                <svg viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                Todos los equipos
              </button>
              <div class="quick-team-jump">
                <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600">Cambiar club:</span>
                <select id="profileTeamJump" class="pro-select" onchange="openTeamProfile(this.value)"></select>
              </div>
            </div>
            <div class="control-group">
              <div class="segmented" id="profilePhaseSeg" title="Filtrar todo el perfil por instancia">
                <button class="seg-btn active" data-phase="ALL" onclick="setProfilePhase('ALL', this)">Todos</button>
                <button class="seg-btn" data-phase="REGULAR" onclick="setProfilePhase('REGULAR', this)">Fase Regular</button>
                <button class="seg-btn" data-phase="PLAYOFF" onclick="setProfilePhase('PLAYOFF', this)">Playoffs</button>
              </div>
              <button type="button" class="btn-ghost-sm" onclick="copyCurrentShareLink()" title="Copiar enlace directo a este equipo">Copiar enlace</button>
            </div>
          </div>

          <!-- CABECERA ESTILO TUBSCOUT + PALETA TALAR -->
          <div id="teamHeroHeader" class="team-hero-card"></div>

          <!-- SUB-SOLAPAS HORIZONTALES DEL EQUIPO -->
          <div class="profile-subtabs no-print" id="profileSubtabs">
            <button class="profile-subtab active" data-sub="resumen" onclick="switchProfileSubTab('resumen')">Resumen</button>
            <button class="profile-subtab" data-sub="estadisticas" onclick="switchProfileSubTab('estadisticas')">Estadísticas por Temática</button>
            <button class="profile-subtab" data-sub="tiros" onclick="switchProfileSubTab('tiros')">Mapa de Tiros</button>
            <button class="profile-subtab" data-sub="plantel" onclick="switchProfileSubTab('plantel')">Plantel y Jugadores</button>
            <button class="profile-subtab" data-sub="quintetos" onclick="switchProfileSubTab('quintetos')">Quintetos y Química</button>
          </div>

          <!-- SUB-TAB 1: RESUMEN (ESTILO IMAGEN 1) -->
          <div id="ptab-resumen" class="ptab-pane active">
            <div id="resumenSplitsBar" class="splits-strip"></div>
            <div class="grid-2-eq">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Distribución de Plays</h3>
                    <p class="card-desc">Cómo finaliza sus posesiones el equipo (Tiros de 2, Tiros de 3, Tiros Libres y Pérdidas)</p>
                  </div>
                </div>
                <div id="resumenPlayDistBox"></div>
              </div>
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Perfil Comparativo (Radar)</h3>
                    <p class="card-desc">6 dimensiones clave normalizadas frente al torneo, la zona o cualquier rival</p>
                  </div>
                  <div class="control-group">
                    <span style="font-size:0.75rem;color:var(--text-muted);font-weight:600">Equipo vs.</span>
                    <select id="resumenRadarVs" class="pro-select" onchange="renderResumenRadar()"></select>
                  </div>
                </div>
                <div id="resumenRadarBox"></div>
              </div>
            </div>

            <div class="grid-2-eq">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Eficiencia de Lanzamiento</h3>
                    <p class="card-desc">Porcentajes acumulados y volumen (Convertidos / Intentados) en tiros de campo, dobles, triples y libres</p>
                  </div>
                </div>
                <div id="resumenShootingRings"></div>
              </div>
              <div class="card">
                <div class="card-header" style="margin-bottom:8px">
                  <div class="inline-subtabs">
                    <button class="inline-subtab active" id="gamesTabRecent" onclick="switchGamesCardTab('RECENT')">Últimos partidos</button>
                    <button class="inline-subtab" id="gamesTabUpcoming" onclick="switchGamesCardTab('UPCOMING')">Próximos 5</button>
                  </div>
                  <button id="viewAllFixtureBtn" class="fixture-pill-btn" onclick="openTeamFixtureModal()">Ver fixture</button>
                </div>
                <div id="resumenGamesList"></div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Quintetos Más Utilizados</h3>
                  <p class="card-desc">Top 5 alineaciones por minutos compartidos · Hacé clic en cualquier jugador para ver su ficha</p>
                </div>
                <button class="btn-outline-sm" onclick="switchProfileSubTab('quintetos')">Ver todos los quintetos y química →</button>
              </div>
              <div class="table-wrap"><table id="resumenTopLineupsTable" class="pro-table"></table></div>
            </div>
          </div>

          <!-- SUB-TAB 2: ESTADÍSTICAS GENERALES AGRUPADAS POR TEMÁTICAS -->
          <div id="ptab-estadisticas" class="ptab-pane">
            <div id="teamThematicStatsContainer"></div>
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Rendimiento por Cuarto</h3>
                  <p class="card-desc">Saldo promedio por partido, acumulado y efectividad ajustada (eFG%) por período del equipo</p>
                </div>
              </div>
              <div id="profileQuartersGrid" class="quarter-grid"></div>
            </div>
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Percentiles del Equipo frente a la Competencia</h3>
                  <p class="card-desc">Ubicación del club en cada métrica · Pasá el mouse por cualquier punto para ver otro equipo, o hacé clic para abrir su perfil</p>
                </div>
                <span id="profilePctSampleTag" class="status-chip"></span>
              </div>
              <div id="profileTeamPercentiles"></div>
            </div>
          </div>

          <!-- SUB-TAB 3: MAPA DE TIROS DEL EQUIPO -->
          <div id="ptab-tiros" class="ptab-pane">
            <div class="toolbar">
              <div class="control-group">
                <select id="shotPlayerSelect" class="pro-select" onchange="renderTeamShots()"></select>
                <button id="shotPlayerCardBtn" class="seg-btn" style="display:none;border:1px solid var(--accent-border);color:var(--accent);background:var(--accent-soft)" onclick="openSelectedShotPlayer()">Ver ficha del jugador</button>
                <select id="shotPeriodSelect" class="pro-select" onchange="renderTeamShots()">
                  <option value="ALL">Todos los cuartos</option>
                  <option value="1">1er Cuarto</option><option value="2">2do Cuarto</option>
                  <option value="3">3er Cuarto</option><option value="4">4to Cuarto</option>
                </select>
              </div>
              <div class="control-group">
                <div class="segmented">
                  <button class="seg-btn active" onclick="setShotSide('OFF', this)">Ataque (Propios)</button>
                  <button class="seg-btn" onclick="setShotSide('DEF', this)">Defensa (Concedidos)</button>
                </div>
                <div class="segmented">
                  <button class="seg-btn active" onclick="setShotScale('PER_GAME', this)">Por Partido</button>
                  <button class="seg-btn" onclick="setShotScale('TOTAL', this)">Totales</button>
                </div>
                <div class="segmented">
                  <button class="seg-btn active" onclick="setShotMode('ZONES', this)">Zonas de Eficiencia</button>
                  <button class="seg-btn" onclick="setShotMode('BOTH', this)">Combinado</button>
                  <button class="seg-btn" onclick="setShotMode('DOTS', this)">Mapa de Puntos</button>
                </div>
              </div>
            </div>

            <div class="kpi-grid-6" id="shotKpis"></div>
            <div id="shotSplitCards" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px"></div>

            <div class="grid-shots">
              <div class="card">
                <div class="card-header">
                  <div>
                    <h3 class="card-title">Media Cancha FIBA</h3>
                    <p class="card-desc">Zonas comparadas contra el promedio de la liga · Clic en la cancha para ampliar</p>
                  </div>
                </div>
                <div class="legend-row" style="margin-bottom:12px">
                  <span><i class="legend-dot" style="background:rgba(239,68,68,0.55)"></i>Zona Caliente (+3% vs Liga)</span>
                  <span><i class="legend-dot" style="background:rgba(148,163,184,0.35)"></i>Promedio / Muestra baja</span>
                  <span><i class="legend-dot" style="background:rgba(2,132,199,0.5)"></i>Zona Fría (-3% vs Liga)</span>
                </div>
                <div class="svg-container">
                  <svg id="fibaCourtSvg" class="fiba-court" style="cursor:zoom-in" title="Clic para ampliar la cancha" onclick="openCourtZoom('fibaCourtSvg')" viewBox="0 0 500 467"></svg>
                </div>
              </div>

              <div>
                <div class="card">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">Puntos Álgidos y Eficiencia por Zona (9 Zonas)</h3>
                      <p class="card-desc">Distribución sobre el total de tiros (Freq% y Δ vs Liga) + Acierto relativo (FG% vs Liga)</p>
                    </div>
                  </div>
                  <div class="table-wrap"><table id="zoneTable" class="pro-table"></table></div>
                </div>

                <div class="card">
                  <div class="card-header">
                    <div>
                      <h3 class="card-title">Balance Espacial (Izquierda vs. Derecha)</h3>
                      <p class="card-desc">Detección automática de sesgo de perfil para ajustes defensivos</p>
                    </div>
                  </div>
                  <div id="asymmetryCard"></div>
                </div>
              </div>
            </div>
          </div>

          <!-- SUB-TAB 4: PLANTEL Y DETALLE DE JUGADOR CON MAPA DE TIRO -->
          <div id="ptab-plantel" class="ptab-pane">
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Estadísticas del Plantel</h3>
                  <p class="card-desc">Hacé clic en cualquier jugador de la tabla para abrir abajo su detalle completo y su mapa de tiro FIBA</p>
                </div>
                <div class="control-group">
                  <div class="segmented" id="rosterPosSeg">
                    <button class="seg-btn active" onclick="setRosterPosFilter('ALL', this)">Todas</button>
                    <button class="seg-btn" onclick="setRosterPosFilter('Base', this)">Base</button>
                    <button class="seg-btn" onclick="setRosterPosFilter('Exterior', this)">Exterior</button>
                    <button class="seg-btn" onclick="setRosterPosFilter('Interior', this)">Interior</button>
                  </div>
                  <div class="segmented" id="rosterScaleSeg" title="Escala estadística de volumen">
                    <button class="seg-btn active" data-scale="PER_GAME" onclick="setPlayerStatScale('PER_GAME')">Por PJ</button>
                    <button class="seg-btn" data-scale="PER_40" onclick="setPlayerStatScale('PER_40')">Por 40m</button>
                    <button class="seg-btn" data-scale="TOTAL" onclick="setPlayerStatScale('TOTAL')">Totales</button>
                  </div>
                  <div class="segmented" id="rosterPresetSeg" title="Agrupación de columnas">
                    <button class="seg-btn active" data-preset="CORE" onclick="setRosterPreset('CORE', this)">Resumen</button>
                    <button class="seg-btn" data-preset="SHOOTING" onclick="setRosterPreset('SHOOTING', this)">Tiro</button>
                    <button class="seg-btn" data-preset="ADVANCED" onclick="setRosterPreset('ADVANCED', this)">Avanzadas</button>
                    <button class="seg-btn" data-preset="ALL" onclick="setRosterPreset('ALL', this)">Todo</button>
                  </div>
                  <button type="button" class="btn-ghost-sm" onclick="exportActiveTableCsv('roster')" title="Descargar tabla del plantel en CSV">CSV</button>
                </div>
              </div>
              <div class="table-wrap"><table id="rosterTable" class="pro-table"></table></div>
            </div>

            <!-- PANEL INTEGRADO DE DETALLE + MAPA DE TIRO DEL JUGADOR SELECCIONADO -->
            <div id="rosterPlayerSpotlight" class="card spotlight-card"></div>
          </div>

          <!-- SUB-TAB 5: QUINTETOS Y QUÍMICA DEL EQUIPO -->
          <div id="ptab-quintetos" class="ptab-pane">
            <div class="toolbar">
              <div class="control-group">
                <span style="font-size:0.8rem;font-weight:600;color:var(--text-secondary)">Filtro de minutos compartidos:</span>
                <div class="segmented">
                  <button class="seg-btn active" onclick="setMinLineupMin(0, this)">Todos</button>
                  <button class="seg-btn" onclick="setMinLineupMin(4, this)">≥ 4 min</button>
                  <button class="seg-btn" onclick="setMinLineupMin(8, this)">≥ 8 min</button>
                </div>
              </div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Alineaciones de Cinco Jugadores</h3>
                  <p class="card-desc">Minutos compartidos, ritmo, eficiencia ofensiva/defensiva y rendimiento neto por 100 posesiones</p>
                </div>
              </div>
              <div class="table-wrap"><table id="lineupsTable" class="pro-table"></table></div>
              <div id="lineupsMoreWrap" style="margin-top:12px;text-align:center"></div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Impacto On / Off por Jugador</h3>
                  <p class="card-desc">Rendimiento del equipo con el jugador en cancha (ON) frente a en el banco (OFF) · Con &lt; 50 posesiones se marca como muestra reducida</p>
                </div>
              </div>
              <div class="table-wrap"><table id="onOffTable" class="pro-table onoff-pro-table"></table></div>
            </div>

            <div class="card" id="rotationsCard">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Rotaciones Minuto a Minuto</h3>
                  <p class="card-desc">Quién está en cancha minuto a minuto · Más oscuro = en más partidos · Deslizá el slider o pasá el mouse por el mapa</p>
                </div>
                <div id="rotationsHeaderBadges" class="rot-header-badges"></div>
              </div>
              <div id="rotationsContainer"></div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Red de Asistencias (Química Ofensiva)</h3>
                  <p class="card-desc">Principales conexiones Asistente → Anotador detectadas en el Play-by-Play · Clic en una fila para ver mapa y zonas</p>
                </div>
              </div>
              <div class="table-wrap"><table id="assistNetTable" class="pro-table"></table></div>
            </div>

            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">Creación Oculta · Volumen de Tiro del Compañero (On / Off)</h3>
                  <p class="card-desc">Cómo cambia el volumen total de tiros de un tirador cuando comparte cancha con un compañero (≥15 min juntos y ≥8 min sin él)</p>
                </div>
              </div>
              <div class="table-wrap"><table id="shotSynergyTable" class="pro-table"></table></div>
            </div>
          </div>
        </div>
      </section>

      <!-- ==================== VIEW 2: PANORAMA DE LIGA ==================== -->
      <section id="view-overview" class="view">
        <div class="section-head-row">
          <div>
            <h2 class="section-h2">Panorama de Liga</h2>
            <p class="section-sub">Mapa de eficiencia colectiva, hallazgos automáticos, líderes y ranking completo de equipos (clic en cualquier club para abrir su perfil)</p>
          </div>
          <div class="segmented" id="overviewPhaseSeg" title="Filtrar Panorama por instancia">
            <button class="seg-btn active" data-phase="ALL" onclick="setSectionPhase('overview', 'ALL', this)">Todos</button>
            <button class="seg-btn" data-phase="REGULAR" onclick="setSectionPhase('overview', 'REGULAR', this)">Fase Regular</button>
            <button class="seg-btn" data-phase="PLAYOFF" onclick="setSectionPhase('overview', 'PLAYOFF', this)">Playoffs</button>
          </div>
        </div>

        <div class="kpi-grid" id="overviewKpis"></div>

        <div class="card" id="overviewStandingsCard">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tabla de Posiciones</h3>
              <p class="card-desc">Posiciones por porcentaje de victorias, récord Local/Visitante, diferencia de puntos, racha y últimos 5 · Clic en un club para abrir su perfil</p>
            </div>
            <div class="control-group" id="standingsModeWrap" style="display:none">
              <div class="segmented">
                <button class="seg-btn active" onclick="setStandingsView('ZONES', this)">Por Zonas</button>
                <button class="seg-btn" onclick="setStandingsView('GENERAL', this)">Tabla General</button>
              </div>
            </div>
          </div>
          <div id="overviewStandingsWrap"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Tabla Integral de Equipos</h3>
              <p class="card-desc">Celdas con lectura por percentil · Elegí una vista temática para analizar sin scroll infinito · Clic en un club para entrar a su perfil</p>
            </div>
            <div class="control-group">
              <div class="segmented" id="teamTablePresetSeg" title="Vista de columnas">
                <button class="seg-btn active" data-preset="CORE" onclick="setTeamTablePreset('CORE', this)">Resumen</button>
                <button class="seg-btn" data-preset="FACTORS" onclick="setTeamTablePreset('FACTORS', this)">Four Factors</button>
                <button class="seg-btn" data-preset="DEFENSE" onclick="setTeamTablePreset('DEFENSE', this)">Defensa y Faltas</button>
                <button class="seg-btn" data-preset="TEMPO" onclick="setTeamTablePreset('TEMPO', this)">Reloj 24s y Desgaste</button>
                <button class="seg-btn" data-preset="ALL" onclick="setTeamTablePreset('ALL', this)">Todo (45)</button>
              </div>
              <button type="button" class="btn-ghost-sm" onclick="exportActiveTableCsv('teams')" title="Descargar tabla de equipos en CSV">CSV</button>
            </div>
          </div>
          <div id="overviewDietLegend" class="legend-row" style="margin-bottom:10px">
            <span><i class="legend-dot d-rim"></i>Aro</span>
            <span><i class="legend-dot d-mid"></i>Pintura / Media</span>
            <span><i class="legend-dot d-c3"></i>3P Esquina</span>
            <span><i class="legend-dot d-atb3"></i>3P 45° / Eje</span>
          </div>
          <div class="table-wrap"><table id="overviewTeamsTable" class="pro-table"></table></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Líderes de Impacto Individual (Top 15)</h3>
              <p class="card-desc">Los 15 mejores jugadores ordenados por Game Score promedio · Hacé clic en cualquier jugador para abrir su ficha completa</p>
            </div>
          </div>
          <div id="overviewLeaders"></div>
        </div>

        <div class="grid-12-8">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Mapa de Eficiencia Colectiva (ORtg vs. DRtg)</h3>
                <p class="card-desc">Cuadrante superior derecho = élite en ambos costados · Clic en cualquier club para entrar a su perfil</p>
              </div>
            </div>
            <div class="svg-container">
              <svg id="landscapeSvg" class="landscape-svg" viewBox="0 0 760 370"></svg>
            </div>
          </div>
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Hallazgos Clave</h3>
                <p class="card-desc">Síntesis automática generada desde el Play-by-Play</p>
              </div>
            </div>
            <div id="overviewInsights"></div>
          </div>
        </div>
      </section>

      <!-- ==================== VIEW 3: SCOUTING (TODOS LOS JUGADORES + SIMILARES DINÁMICOS) ==================== -->
      <section id="view-scouting" class="view">
        <div class="section-head-row">
          <div>
            <h2 class="section-h2">Scouting de Jugadores y Mercado</h2>
            <p class="section-sub">Base completa de jugadores, buscador dinámico de perfiles similares y distribución por percentiles</p>
          </div>
          <div class="control-group">
            <div class="segmented" id="playersSubTabSegmented">
              <button class="seg-btn active" data-sub="table" onclick="switchPlayersSubTab('table', this)">Todos los Jugadores</button>
              <button class="seg-btn" data-sub="similar" onclick="switchPlayersSubTab('similar', this)">Jugadores Similares</button>
              <button class="seg-btn" data-sub="fit" onclick="switchPlayersSubTab('fit', this)">Simulador de Encaje</button>
              <button class="seg-btn" data-sub="shortlist" onclick="switchPlayersSubTab('shortlist', this)">Mi Shortlist <span id="shortlistTabCount" class="sl-count-badge">0</span></button>
              <button class="seg-btn" data-sub="percentiles" onclick="switchPlayersSubTab('percentiles', this)">Percentiles</button>
            </div>
            <div class="segmented" id="playersPhaseSeg" title="Filtrar Scouting por instancia o jerarquía del rival">
              <button class="seg-btn active" data-phase="ALL" onclick="setSectionPhase('players', 'ALL', this)">Todos</button>
              <button class="seg-btn" data-phase="REGULAR" onclick="setSectionPhase('players', 'REGULAR', this)">Fase Regular</button>
              <button class="seg-btn" data-phase="PLAYOFF" onclick="setSectionPhase('players', 'PLAYOFF', this)">Playoffs</button>
              <button class="seg-btn" data-phase="TOP25" onclick="setSectionPhase('players', 'TOP25', this)">Top 25%</button>
            </div>
          </div>
        </div>

        <!-- SUB-TAB 1: TODOS LOS JUGADORES -->
        <div id="playersMainWrap">
          <div class="toolbar">
            <div class="control-group">
              <div class="segmented">
                <button class="seg-btn active" onclick="setPosFilter('ALL', this)">Todas</button>
                <button class="seg-btn" onclick="setPosFilter('Base', this)">Base</button>
                <button class="seg-btn" onclick="setPosFilter('Exterior', this)">Exterior</button>
                <button class="seg-btn" onclick="setPosFilter('Interior', this)">Interior</button>
              </div>
              <div class="segmented">
                <button class="seg-btn active" onclick="setRoleFilter('ALL', this)">Todos Roles</button>
                <button class="seg-btn" onclick="setRoleFilter('Top', this)">Top (+25m)</button>
                <button class="seg-btn" onclick="setRoleFilter('Importante', this)">Importante</button>
                <button class="seg-btn" onclick="setRoleFilter('Normal', this)">Normal</button>
                <button class="seg-btn" onclick="setRoleFilter('Secundario', this)">Secundario</button>
              </div>
            </div>
            <div class="control-group">
              <div class="segmented" id="playersScaleSeg" title="Escala estadística de volumen">
                <button class="seg-btn active" data-scale="PER_GAME" onclick="setPlayerStatScale('PER_GAME')">Por PJ</button>
                <button class="seg-btn" data-scale="PER_40" onclick="setPlayerStatScale('PER_40')">Por 40m</button>
                <button class="seg-btn" data-scale="TOTAL" onclick="setPlayerStatScale('TOTAL')">Totales</button>
              </div>
              <div class="segmented" id="playersPresetSeg" title="Vista de columnas">
                <button class="seg-btn active" data-preset="CORE" onclick="setPlayersPreset('CORE', this)">Resumen</button>
                <button class="seg-btn" data-preset="SHOOTING" onclick="setPlayersPreset('SHOOTING', this)">Tiro</button>
                <button class="seg-btn" data-preset="ADVANCED" onclick="setPlayersPreset('ADVANCED', this)">Avanzadas</button>
                <button class="seg-btn" data-preset="ALL" onclick="setPlayersPreset('ALL', this)">Todo</button>
              </div>
              <select id="playerTeamSelect" class="pro-select" onchange="renderPlayers()"></select>
              <input id="playerSearchInput" class="pro-input" type="text" placeholder="Buscar jugador o club..." oninput="renderPlayers()" />
              <label style="font-size:0.77rem;display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--text-secondary)">
                <input type="checkbox" id="playerIncludeLowSample" onchange="renderPlayers()" /> Incluir &lt;10 min o &lt;5 PJ
              </label>
              <span id="playersCountTag" class="status-chip"></span>
              <button type="button" class="btn-ghost-sm" onclick="exportActiveTableCsv('players')" title="Descargar tabla filtrada en CSV">CSV</button>
            </div>
          </div>

          <div class="card">
            <div class="table-wrap"><table id="playersTable" class="pro-table"></table></div>
            <div id="playersPaginationWrap" class="table-pagination"></div>
          </div>
        </div>

        <!-- SUB-TAB 2: BUSCADOR DINÁMICO DE JUGADORES SIMILARES -->
        <div id="playersSimilarWrap" style="display:none">
          <div class="sim-studio-grid">
            <!-- PANEL IZQUIERDO: CONTROLES EN VIVO -->
            <div class="card sim-controls-panel">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
                <h3 class="card-title" style="margin:0">Configurar Perfil Buscado</h3>
                <button class="btn-outline-sm" style="padding:4px 9px;font-size:0.72rem" onclick="resetSimControls()">Resetear</button>
              </div>

              <div class="sim-ctrl-block">
                <div class="sim-ctrl-label">1. Jugador Referencia</div>
                <div class="ac-wrap" style="width:100%">
                  <input id="simSearchInput" class="pro-input" style="width:100%" type="text" placeholder="Escribí un jugador o club (cualquier liga cargada)..." autocomplete="off" oninput="onSimSearchInput()" onfocus="onSimSearchInput()" />
                  <div id="simSuggestions" class="ac-list"></div>
                </div>
                <div id="simTargetMiniCard" class="sim-target-mini"></div>

                <div style="margin-top:10px">
                  <div style="font-size:0.71rem;font-weight:700;color:var(--text-secondary);margin-bottom:5px">Buscar candidatos en:</div>
                  <div id="simLeagueChips" class="sim-league-chips"></div>
                </div>

                <div class="sim-checks-row">
                  <label><input type="checkbox" id="simSamePos" checked onchange="renderSimExplorer()" /> Misma Posición</label>
                  <label><input type="checkbox" id="simSameRole" onchange="renderSimExplorer()" /> Mismo Rol</label>
                  <label title="Oculta jugadores del mismo club que la referencia"><input type="checkbox" id="simExcludeTeam" onchange="renderSimExplorer()" /> Otro club</label>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:9px">
                  <div>
                    <label style="display:block;font-size:0.69rem;font-weight:700;color:var(--text-muted);margin-bottom:3px">Mín. Min/PJ</label>
                    <select id="simMinMpg" class="pro-select" style="width:100%;font-size:0.76rem;padding:5px 8px" onchange="renderSimExplorer()">
                      <option value="8">≥ 8 min/PJ</option>
                      <option value="12" selected>≥ 12 min/PJ</option>
                      <option value="18">≥ 18 min/PJ</option>
                      <option value="24">≥ 24 min/PJ</option>
                    </select>
                  </div>
                  <div>
                    <label style="display:block;font-size:0.69rem;font-weight:700;color:var(--text-muted);margin-bottom:3px" title="Intra-liga compara el nivel relativo de cada jugador dentro de su propio torneo; Bruto compara números absolutos">Escala Multi-Liga</label>
                    <select id="simNormMode" class="pro-select" style="width:100%;font-size:0.76rem;padding:5px 8px" onchange="renderSimExplorer()">
                      <option value="INTRA" selected>Relativa a su liga</option>
                      <option value="RAW">Números brutos</option>
                    </select>
                  </div>
                </div>
              </div>

              <div class="sim-ctrl-block">
                <div class="sim-ctrl-label">2. ¿Qué pilares priorizás? (Pesos)</div>
                <div class="sim-presets-row">
                  <button class="sim-preset-btn active" data-preset="balanced" onclick="applySimPreset('balanced', this)">Balanceado</button>
                  <button class="sim-preset-btn" data-preset="shooter" onclick="applySimPreset('shooter', this)">Tirador</button>
                  <button class="sim-preset-btn" data-preset="creator" onclick="applySimPreset('creator', this)">Generador</button>
                  <button class="sim-preset-btn" data-preset="defender" onclick="applySimPreset('defender', this)">Defensor</button>
                  <button class="sim-preset-btn" data-preset="big" onclick="applySimPreset('big', this)">Interior</button>
                </div>
                <div id="simWeightsSliders"></div>
              </div>

              <div class="sim-ctrl-block" style="border-bottom:none;padding-bottom:0;margin-bottom:0">
                <div class="sim-ctrl-label">3. Similar a la referencia, pero con…</div>
                <p style="margin:0 0 8px;font-size:0.73rem;color:var(--text-muted)">Hacia la derecha pide <strong>más</strong> (superar el objetivo no penaliza); hacia la izquierda pide menos</p>
                <div id="simTraitSliders"></div>
                <label class="sim-strict-toggle">
                  <input type="checkbox" id="simStrictMode" onchange="renderSimExplorer()" />
                  <span><strong>Exigir estrictamente superar al referencia</strong> en los rasgos ajustados</span>
                </label>
              </div>
            </div>

            <!-- PANEL DERECHO: RESULTADOS EN TIEMPO REAL -->
            <div>
              <div id="simSummaryBanner" class="card" style="padding:14px 18px;margin-bottom:14px"></div>
              <div class="card">
                <div class="card-header" style="margin-bottom:10px">
                  <div>
                    <h3 class="card-title">Resultados Ordenados por Coincidencia Dinámica</h3>
                    <p class="card-desc">Incluye desglose por pilares, coincidencia/diferencia principal y chips de delta respecto a la referencia · Clic para abrir ficha</p>
                  </div>
                </div>
                <div id="simExplorerBox"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- SUB-TAB 3: SIMULADOR DE ENCAJE (FIT ANALYZER) -->
        <div id="playersFitWrap" style="display:none">
          <div class="card">
            <div class="card-header" style="margin-bottom:0;gap:12px">
              <div>
                <h3 class="card-title">Simulador de Encaje en un Equipo (Fit Analyzer v2)</h3>
                <p class="card-desc">Evalúa cobertura de déficits según incumbencia posicional, necesidad de plantel, complemento de uso/recepción, zonas frías y simulación de reemplazo</p>
              </div>
              <div class="control-group" style="flex-wrap:wrap">
                <label style="font-size:0.75rem;font-weight:700;color:var(--text-secondary)">Club Destino:</label>
                <select id="fitTeamSelect" class="pro-select" onchange="onFitTeamChange()"></select>
                <label style="font-size:0.75rem;font-weight:700;color:var(--text-secondary)">Modo:</label>
                <select id="fitSwapSelect" class="pro-select" style="max-width:225px" onchange="onFitSwapChange()" title="Simulá sumar un refuerzo al plantel o reemplazar a un jugador saliente">
                  <option value="">+ Refuerzo adicional</option>
                </select>
                <label style="font-size:0.75rem;display:inline-flex;align-items:center;gap:5px;cursor:pointer">
                  <input type="checkbox" id="fitCrossLeague" checked onchange="onFitCandidateInput(false); renderFitAnalyzer()" /> 4 ligas
                </label>
                <div class="ac-wrap" style="min-width:265px">
                  <input id="fitPlayerInput" class="pro-input" style="width:100%" type="text" placeholder="Buscar candidato (jugador o club)..." autocomplete="off" oninput="onFitCandidateInput(true)" onfocus="onFitCandidateInput(true)" />
                  <div id="fitPlayerSugg" class="ac-list"></div>
                </div>
              </div>
            </div>
          </div>
          <div id="fitAnalyzerOutput"></div>
        </div>

        <!-- SUB-TAB 5: MI SHORTLIST / CARPETA DE SEGUIMIENTO -->
        <div id="playersShortlistWrap" style="display:none">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Carpeta de Seguimiento · Mi Shortlist de Mercado ★</h3>
                <p class="card-desc">Tus jugadores guardados con estrella (sincronizados en la nube entre dispositivos) + notas tácticas propias y exportación a CSV o PDF</p>
              </div>
              <div class="control-group no-print">
                <button class="btn-outline-sm" onclick="exportShortlistCsv()">Exportar CSV / Excel</button>
                <button class="btn-primary" onclick="window.print()">Imprimir / PDF</button>
                <button class="btn-outline-sm" style="border-color:rgba(220,38,38,0.35);color:var(--neg);background:var(--neg-bg)" onclick="clearShortlist()">Vaciar lista</button>
              </div>
            </div>
            <div id="shortlistContainer"></div>
          </div>
        </div>

        <div id="playersPercentilesWrap" style="display:none">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Percentiles de Jugador</h3>
                <p class="card-desc">Ubicación del jugador frente a la muestra seleccionada · Pasá el mouse por cualquier punto para ver quién es, o hacé clic para seleccionarlo</p>
              </div>
              <div class="control-group">
                <select id="playerPctTeamFilter" class="pro-select" onchange="populatePlayerPctSelect(); renderPlayersPercentiles()"></select>
                <select id="playerPctSelect" class="pro-select" onchange="renderPlayersPercentiles()"></select>
                <select id="playerPctScope" class="pro-select" onchange="renderPlayersPercentiles()">
                  <option value="ALL">Contra toda la muestra</option>
                  <option value="POS">Misma Posición</option>
                  <option value="ROLE">Mismo Rol</option>
                </select>
                <select id="playerPctMinMpg" class="pro-select" onchange="renderPlayersPercentiles()">
                  <option value="0">Todos (≥ 0 min)</option>
                  <option value="10" selected>≥ 10 min/PJ · ≥ 5 PJ</option>
                  <option value="18">≥ 18 min/PJ · ≥ 5 PJ</option>
                </select>
                <span id="playerPctSampleTag" class="status-chip"></span>
              </div>
            </div>
            <div id="playersPercentilesContainer"></div>
          </div>
        </div>
      </section>

      <!-- ==================== VIEW 4: COMPARADOR CARA A CARA ==================== -->
      <section id="view-compare" class="view">
        <div class="section-head-row">
          <div>
            <h2 class="section-h2">Comparador Cara a Cara</h2>
            <p class="section-sub">Cruce directo entre dos clubes o entre cualquier par de jugadores de la competencia</p>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Comparador Equipo vs. Equipo</h3>
              <p class="card-desc">Cruce directo de eficiencia, Four Factors, producción oculta, desgaste y dieta de tiros</p>
            </div>
            <div class="control-group">
              <select id="cmpTeamA" class="pro-select" onchange="renderCompareTeams()"></select>
              <button class="icon-swap-btn" onclick="swapCompareTeams()" title="Invertir equipos">⇄</button>
              <select id="cmpTeamB" class="pro-select" onchange="renderCompareTeams()"></select>
            </div>
          </div>
          <div id="cmpTeamsBox"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Comparador Jugador vs. Jugador</h3>
              <p class="card-desc">Escribí para buscar y comparar mano a mano cualquier par de jugadores de la liga con sus mapas de tiro</p>
            </div>
            <div class="control-group">
              <label style="font-size:0.77rem;display:inline-flex;align-items:center;gap:5px;cursor:pointer;color:var(--text-secondary)">
                <input type="checkbox" id="cmpCrossLeague" onchange="onCmpCrossLeagueToggle()" /> Todas las ligas
              </label>
              <div class="ac-wrap">
                <input id="cmpPlayerAInput" class="pro-input" style="width:100%" type="text" placeholder="Jugador A..." autocomplete="off" oninput="onCmpPlayerInput('A')" onfocus="onCmpPlayerInput('A')" />
                <div id="cmpPlayerASugg" class="ac-list"></div>
              </div>
              <span style="color:var(--text-muted);font-weight:700">vs</span>
              <div class="ac-wrap">
                <input id="cmpPlayerBInput" class="pro-input" style="width:100%" type="text" placeholder="Jugador B..." autocomplete="off" oninput="onCmpPlayerInput('B')" onfocus="onCmpPlayerInput('B')" />
                <div id="cmpPlayerBSugg" class="ac-list"></div>
              </div>
            </div>
          </div>
          <div id="cmpPlayersBox"></div>
        </div>
      </section>

      <!-- ==================== VIEW 5: INFORME PRE-PARTIDO ==================== -->
      <section id="view-prematch" class="view">
        <div class="section-head-row no-print">
          <div>
            <h2 class="section-h2">Informe Pre-Partido</h2>
            <p class="section-sub">Dossier ejecutivo listo para cuerpo técnico, con cruces clave, amenazas individuales, mapas de tiro y quintetos</p>
          </div>
        </div>
        <div class="toolbar no-print">
          <div class="control-group">
            <label style="font-size:0.8rem;color:var(--text-secondary);font-weight:600">Equipo Propio:</label>
            <select id="preTeamA" class="pro-select" onchange="renderPrematch()"></select>
            <button class="icon-swap-btn" onclick="swapPrematchTeams()" title="Invertir Equipo Propio y Rival">⇄</button>
            <label style="font-size:0.8rem;color:var(--text-secondary);font-weight:600">Rival:</label>
            <select id="preTeamB" class="pro-select" onchange="renderPrematch()"></select>
            <button id="preNextGameBtn" type="button" class="btn-outline-sm" style="display:none" onclick="loadPrematchNextGame()"></button>
          </div>
          <div class="control-group">
            <button type="button" class="btn-ghost-sm" onclick="copyCurrentShareLink()" title="Copiar enlace directo a este informe pre-partido">Copiar enlace</button>
            <button class="btn-primary" onclick="window.print()">Imprimir / Exportar PDF</button>
          </div>
        </div>
        <div class="card" id="prematchSheet"></div>
      </section>
    </main>

    <footer class="app-footer no-print">
      <span><strong>Talar Analytics</strong> · Club Atlético El Talar</span>
      <span>Atajo rápido: <kbd class="qs-kbd">Ctrl K</kbd> o <kbd class="qs-kbd">/</kbd> para buscar cualquier club o jugador · Clic en cualquier métrica subrayada para ver su fórmula</span>
    </footer>
  </div>

  <!-- GLOBAL QUICK SEARCH COMMAND PALETTE (CTRL+K) -->
  <div id="quickSearchModal" class="qs-backdrop" onclick="if(event.target===this) closeQuickSearch()">
    <div class="qs-dialog" role="dialog" aria-label="Búsqueda rápida global">
      <div class="qs-input-row">
        <svg viewBox="0 0 24 24" class="qs-search-ico"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input id="quickSearchInput" type="text" class="qs-input" placeholder="Buscar equipos o jugadores en LNB, Liga Argentina, LDD y Liga Federal..." autocomplete="off" oninput="renderQuickSearchResults()" onkeydown="onQuickSearchKeydown(event)" />
        <button class="qs-esc-btn" onclick="closeQuickSearch()">ESC</button>
      </div>
      <div id="quickSearchResults" class="qs-results"></div>
      <div class="qs-footer">
        <span><kbd class="qs-kbd">↑</kbd> <kbd class="qs-kbd">↓</kbd> navegar</span>
        <span><kbd class="qs-kbd">Enter</kbd> abrir</span>
        <span><kbd class="qs-kbd">Esc</kbd> cerrar</span>
      </div>
    </div>
  </div>

  <!-- SLIDE-OVER SCOUTING DOSSIER -->
  <div id="playerDrawer" class="drawer-backdrop" onclick="if(event.target===this) closePlayerDrawer()">
    <div class="drawer" id="drawerBody"></div>
  </div>

  <!-- FLOATING UNCLIPPED TOOLTIP -->
  <div id="floatingTip"></div>

  <!-- GAME BOXSCORE MODAL -->
  <div id="gameBoxscoreModal" class="modal-backdrop" onclick="if(event.target===this) closeGameBoxscoreModal()">
    <div class="modal-card modal-card-xl">
      <div class="modal-head">
        <h3 id="gameBoxscoreTitle">Planilla del Partido</h3>
        <button class="close-btn" onclick="closeGameBoxscoreModal()">&times;</button>
      </div>
      <div id="gameBoxscoreBody" style="max-height:76vh;overflow-y:auto"></div>
    </div>
  </div>

  <!-- TOAST NOTICE -->
  <div id="toastNotice" class="toast-notice" role="status" aria-live="polite"></div>

  <!-- FIXTURE COMPLETO MODAL -->
  <div id="fixtureModal" class="modal-backdrop" onclick="if(event.target===this) closeTeamFixtureModal()">
    <div class="modal-card" style="max-width:780px;width:95%">
      <div class="modal-head">
        <h3 id="fixtureModalTitle">Fixture del Equipo</h3>
        <button class="close-btn" onclick="closeTeamFixtureModal()">&times;</button>
      </div>
      <div id="fixtureModalBody" style="max-height:70vh;overflow-y:auto"></div>
    </div>
  </div>

  <!-- COURT ZOOM LIGHTBOX -->
  <div id="courtZoomModal" class="modal-backdrop" onclick="if(event.target===this) closeCourtZoom()">
    <div class="modal-card" style="max-width:1160px;width:95%">
      <div class="modal-head">
        <h3 id="courtZoomTitle">Mapa de Tiros FIBA · Vista Ampliada</h3>
        <button class="close-btn" onclick="closeCourtZoom()">&times;</button>
      </div>
      <div class="zoom-court-grid">
        <div class="svg-container">
          <svg id="zoomCourtSvg" class="fiba-court" style="max-width:520px" viewBox="0 0 500 467"></svg>
        </div>
        <div>
          <div style="font-size:0.78rem;color:var(--text-secondary);margin-bottom:8px">Desglose por zona táctica · Pasá el mouse por una zona o fila para resaltar</div>
          <div class="table-wrap"><table id="zoomZoneTable" class="pro-table"></table></div>
        </div>
      </div>
    </div>
  </div>

  <!-- METRIC GLOSSARY MODAL -->
  <div id="metricModal" class="modal-backdrop" onclick="if(event.target===this) closeMetricModal()">
    <div class="modal-card">
      <div class="modal-head">
        <h3 id="mTitle">Métrica</h3>
        <button class="close-btn" onclick="closeMetricModal()">&times;</button>
      </div>
      <p id="mDesc" style="margin:0;font-size:0.88rem;line-height:1.55;color:var(--text-secondary)"></p>
      <div class="formula-box" id="mFormula"></div>
      <p style="margin:0;font-size:0.88rem;line-height:1.55"><strong>Lectura táctica:</strong> <span id="mRead" style="color:var(--text-secondary)"></span></p>
    </div>
  </div>

  <!-- DATA LOADING OVERLAY -->
  <div id="dataLoadingOverlay" class="data-loading-overlay" aria-live="polite" style="display:none">
    <div class="data-loading-card">
      <div class="data-loading-spinner"></div>
      <div id="dataLoadingMsg" class="data-loading-msg">Cargando datos del torneo…</div>
    </div>
  </div>

  {app_script_tag}
</body>
</html>"""

    out.write_text(html, encoding="utf-8")
    return out


if __name__ == "__main__":
    ui_only = "--ui-only" in sys.argv
    single_file = "--single-file" in sys.argv
    path = build_talar_analytics_html(ui_only=ui_only, single_file=single_file)
    size_mb = path.stat().st_size / (1024 * 1024)
    print(f"Talar Analytics generada en: {path} ({size_mb:.2f} MB)")
