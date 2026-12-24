"""Fuente única de verdad para features de posición, matching con Latinbasket e inferencia en cascada (Base / Exterior / Interior)."""

from __future__ import annotations

from collections import defaultdict
import json
import math
from pathlib import Path
import re
import unicodedata
from typing import Any

import numpy as np

from src.config import DATA_DIR

CLASSES = ["Base", "Exterior", "Interior"]
CLASS_IDX = {c: i for i, c in enumerate(CLASSES)}

# Conjunto curado de features de básquet (usado idénticamente en entrenamiento e inferencia)
STATS_FEATURES = [
    # Creación y manejo de balón
    "ast_pct",
    "ast_40_s",
    "tov_40_s",
    "tov_pct",
    "usg_pct",
    "ast_tov_ratio",
    # Rebote, defensa y juego interior
    "reb_40_s",
    "orb_40_s",
    "drb_40_s",
    "orb_pct",
    "drb_pct",
    "orb_share",
    "blk_40_s",
    "stl_40_s",
    "pf_40_s",
    "pfd_40_s",
    # Ratios clave (escala logarítmica)
    "log_ast_to_reb",
    "log_blk_to_stl",
    # Perfil de tiro y creación vs recepción
    "fg2_40_s",
    "fg3_40_s",
    "fg3_rate_s",
    "fg2_pct_s",
    "ftr_s",
    "ast2_pct",
    "ast3_pct",
    "ast_given_3_share",
    # Geometría de tiro calibrada FIBA
    "shot_freq_rim",
    "shot_freq_paint",
    "shot_freq_mid",
    "shot_freq_c3",
    "shot_freq_perim",
    "c3_of_3",
    "rim_paint_share",
    "mean_shot_dist",
    # Contexto relativo al propio equipo
    "trel_ast_pct",
    "trel_ast_40_s",
    "trel_reb_40_s",
    "trel_orb_40_s",
    "trel_blk_40_s",
    "trel_fg3_rate_s",
    "trel_rim_paint_share",
    # Contexto real de quinteto en cancha (ranking y diferencia entre los 5 en pista)
    "oc_rk_ast_pct",
    "oc_rk_ast_40_s",
    "oc_rk_reb_40_s",
    "oc_rk_orb_40_s",
    "oc_rk_blk_40_s",
    "oc_rk_fg3_rate_s",
    "oc_rk_rim_paint_share",
    "oc_rk_pf_40_s",
    "oc_diff_ast_pct",
    "oc_diff_reb_40_s",
    "oc_diff_blk_40_s",
    "oc_diff_fg3_rate_s",
]

# Conjunto compacto y ortogonal (sin colinealidad redundante) para máxima generalización en stats_head y height_head
STATS_CORE_FEATURES = [
    "ast_pct",
    "ast_40_s",
    "tov_pct",
    "usg_pct",
    "ast_tov_ratio",
    "reb_40_s",
    "orb_40_s",
    "drb_pct",
    "orb_share",
    "blk_40_s",
    "stl_40_s",
    "pf_40_s",
    "log_ast_to_reb",
    "log_blk_to_stl",
    "fg3_rate_s",
    "fg2_pct_s",
    "ftr_s",
    "ast2_pct",
    "ast3_pct",
    "shot_freq_paint",
    "shot_freq_c3",
    "c3_of_3",
    "rim_paint_share",
    "mean_shot_dist",
    "trel_ast_40_s",
    "trel_reb_40_s",
    "oc_rk_ast_pct",
    "oc_rk_reb_40_s",
    "oc_rk_blk_40_s",
    "oc_diff_ast_pct",
    "oc_diff_fg3_rate_s",
]

HEIGHT_FEATURES = STATS_CORE_FEATURES + ["height_cm"]


def norm_name(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zA-Z0-9\s]", " ", s).lower()
    return " ".join(s.split())


def map_zone_family_fallback(zone_code: str | None) -> str:
    if not zone_code:
        return "Pintura"
    up = zone_code.upper().strip()
    if "FRANJA" in up:
        return "3P Eje (Top)"
    base = up.split("-")[0]
    if base == "Z1":
        return "Aro / Restringido"
    if base in ("Z2", "Z4"):
        return "Pintura"
    if base in ("Z3", "Z5", "Z6", "Z7", "Z8", "Z9"):
        return "Media Dist. Izq" if "-IZ" in up else "Media Dist. Der"
    if base in ("Z10", "Z14"):
        return "3P Esquina Izq" if ("-IZ" in up or base == "Z10") else "3P Esquina Der"
    if base == "Z12":
        return "3P Eje (Top)"
    if base in ("Z11", "Z13"):
        return "3P 45° Izq" if ("-IZ" in up or base == "Z11") else "3P 45° Der"
    return "Pintura"


def map_shot_zone_geo(
    zone_code: str | None,
    coord_x: float | None = None,
    coord_y: float | None = None,
    shot_value: int | None = None,
) -> str:
    """Clasifica cada tiro en las 9 zonas FIBA según la geometría exacta calibrada del mapa."""
    has_coords = (
        coord_x is not None
        and coord_y is not None
        and 1.0 <= float(coord_x) <= 50.0
        and 1.0 <= float(coord_y) <= 99.0
    )
    if has_coords:
        cx = max(4.0, min(496.0, ((float(coord_y) - 6.5) / 87.0) * 500.0))
        cy = max(4.0, min(463.0, ((float(coord_x) - 6.5) / 43.5) * 467.0))
        is_three = shot_value == 3
        if shot_value is None and zone_code:
            base_z = zone_code.upper().strip().split("-")[0]
            is_three = base_z in ("Z10", "Z11", "Z12", "Z13", "Z14") or "FRANJA" in zone_code.upper()
        if is_three:
            if cy <= 105.0 and cx <= 35.0:
                return "3P Esquina Izq"
            if cy <= 105.0 and cx >= 465.0:
                return "3P Esquina Der"
            if cx < 165.0:
                return "3P 45° Izq"
            if cx > 335.0:
                return "3P 45° Der"
            return "3P Eje (Top)"
        if math.hypot(cx - 250.0, cy - 52.5) <= 52.0:
            return "Aro / Restringido"
        if 168.3 <= cx <= 331.7 and 0.0 <= cy <= 194.3:
            return "Pintura"
        return "Media Dist. Izq" if cx < 250.0 else "Media Dist. Der"
    y = float(coord_y) if coord_y is not None else 50.0
    if not zone_code:
        return "Pintura"
    up = zone_code.upper().strip()
    is_left_hint = ("-IZ" in up or "SUPERIOR" in up) if ("-IZ" in up or "-DE" in up or "SUPERIOR" in up or "INFERIOR" in up) else (y < 50.0)
    if "FRANJA" in up:
        return "3P Esquina Izq" if is_left_hint else "3P Esquina Der"
    base = up.split("-")[0]
    if base == "Z1":
        return "Aro / Restringido"
    if base in ("Z2", "Z3", "Z4"):
        return "Pintura"
    if base in ("Z5", "Z6"):
        return "Media Dist. Der"
    if base in ("Z8", "Z9"):
        return "Media Dist. Izq"
    if base == "Z7":
        return "Media Dist. Izq" if is_left_hint else "Media Dist. Der"
    if base == "Z10":
        return "3P Esquina Der"
    if base == "Z14":
        return "3P Esquina Izq"
    if base == "Z11":
        return "3P 45° Der"
    if base == "Z13":
        return "3P 45° Izq"
    if base == "Z12":
        return "3P Eje (Top)"
    return "Media Dist. Izq" if y < 50.0 else "Media Dist. Der"


def _shot_rim_dist_m(coord_x: float | None, coord_y: float | None) -> float | None:
    """Distancia aproximada al aro en metros (escala FIBA half-court: 15m ancho x 14m largo)."""
    if coord_x is None or coord_y is None:
        return None
    fx, fy = float(coord_x), float(coord_y)
    if not (1.0 <= fx <= 50.0 and 1.0 <= fy <= 99.0):
        return None
    cx = max(4.0, min(496.0, ((fy - 6.5) / 87.0) * 500.0))
    cy = max(4.0, min(463.0, ((fx - 6.5) / 43.5) * 467.0))
    # 500 px = 15m -> 33.33 px/m; 467 px = 14m -> 33.36 px/m
    return math.hypot(cx - 250.0, cy - 52.5) / 33.35


def build_player_position_features(
    player_stats: list[dict[str, Any]],
    shots: list[dict[str, Any]] | None = None,
    stints: list[dict[str, Any]] | None = None,
    deep_metrics: list[dict[str, Any]] | None = None,
    assist_links: list[dict[str, Any]] | None = None,
    min_seconds: float = 0.0,
) -> dict[int, dict[str, float]]:
    """Construye el vector completo de features de posición para cada jugador activo (paridad exacta train=serving)."""
    grouped: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in player_stats:
        if r.get("seconds_played", 0) > 0:
            grouped[int(r["player_id"])].append(r)

    # Links de asistencia (soporta tanto deep_metrics crudo como assist_links ya agregados)
    ast_got_2: dict[int, int] = defaultdict(int)
    ast_got_3: dict[int, int] = defaultdict(int)
    ast_given_2: dict[int, int] = defaultdict(int)
    ast_given_3: dict[int, int] = defaultdict(int)
    if assist_links is not None:
        links_iter = assist_links
    else:
        links_iter = []
        for g in (deep_metrics or []):
            for lk in (g.get("assist_links") or []):
                links_iter.append(lk)
    for lk in links_iter:
        sid = lk.get("scorer_id")
        aid = lk.get("assister_id")
        a2 = int(lk.get("ast_2", 0))
        a3 = int(lk.get("ast_3", 0))
        if sid is not None:
            ast_got_2[int(sid)] += a2
            ast_got_3[int(sid)] += a3
        if aid is not None:
            ast_given_2[int(aid)] += a2
            ast_given_3[int(aid)] += a3

    # Zonas calibradas FIBA y distancias reales al aro
    zc_map: dict[int, dict[str, Any]] = defaultdict(
        lambda: {"rim": 0, "paint": 0, "mid": 0, "c3": 0, "perim": 0, "tot": 0, "dist_sum": 0.0, "dist_n": 0}
    )
    for s in (shots or []):
        pid = s.get("player_id")
        if pid is None:
            continue
        zc = zc_map[int(pid)]
        zc["tot"] += 1
        fam = s.get("shot_family") or map_shot_zone_geo(
            s.get("zone_code"), s.get("coord_x"), s.get("coord_y"), s.get("shot_value")
        )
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
        dm = _shot_rim_dist_m(s.get("coord_x"), s.get("coord_y"))
        if dm is not None:
            zc["dist_sum"] += dm
            zc["dist_n"] += 1

    # Primera pasada: estadísticas individuales con suavizado Empirical Bayes (s_min=24 min)
    s_min = 24.0
    raw: dict[int, dict[str, float]] = {}
    team_players: dict[int, list[dict[str, float]]] = defaultdict(list)

    for pid, rows in grouped.items():
        tot_sec = float(sum(r.get("seconds_played", 0) for r in rows))
        if tot_sec <= 0:
            continue
        mins = tot_sec / 60.0

        def w_avg(k: str, cap: float = 100.0, prior: float = 0.0) -> float:
            raw_v = sum(min(cap, max(0.0, float(r.get(k, 0) or 0))) * float(r["seconds_played"]) for r in rows) / tot_sec
            return (mins * raw_v + s_min * prior) / (mins + s_min)

        fg2_m = sum(int(r.get("fg2_made", 0)) for r in rows)
        fg2_a = sum(int(r.get("fg2_att", 0)) for r in rows)
        fg3_m = sum(int(r.get("fg3_made", 0)) for r in rows)
        fg3_a = sum(int(r.get("fg3_att", 0)) for r in rows)
        fga = fg2_a + fg3_a
        fta = sum(int(r.get("ft_att", 0)) for r in rows)
        tot_ast = sum(int(r.get("ast", 0)) for r in rows)
        tot_trb = sum(int(r.get("trb", 0)) for r in rows)
        tot_orb = sum(int(r.get("orb", 0)) for r in rows)
        tot_drb = sum(int(r.get("drb", r.get("trb", 0) - r.get("orb", 0))) for r in rows)
        tot_blk = sum(int(r.get("blk", 0)) for r in rows)
        tot_stl = sum(int(r.get("stl", 0)) for r in rows)
        tot_tov = sum(int(r.get("tov", 0)) for r in rows)
        tot_pf = sum(int(r.get("pf", 0)) for r in rows)
        tot_pfd = sum(int(r.get("pfd", 0)) for r in rows)

        eff_40 = lambda val, prior40: ((val + prior40 * (s_min / 40.0)) / (mins + s_min)) * 40.0
        ast_40_s = eff_40(tot_ast, 2.4)
        reb_40_s = eff_40(tot_trb, 5.8)
        orb_40_s = eff_40(tot_orb, 1.5)
        drb_40_s = eff_40(tot_drb, 4.3)
        blk_40_s = eff_40(tot_blk, 0.35)
        stl_40_s = eff_40(tot_stl, 1.2)
        tov_40_s = eff_40(tot_tov, 2.0)
        pf_40_s = eff_40(tot_pf, 3.3)
        pfd_40_s = eff_40(tot_pfd, 3.0)
        fg2_40_s = eff_40(fg2_a, 6.0)
        fg3_40_s = eff_40(fg3_a, 4.0)

        fg3_rate_s = ((fg3_a + 3.8) / (fga + 10.0)) * 100.0
        ftr_s = ((fta + 2.8) / (fga + 10.0)) * 100.0
        fg2_pct_s = ((fg2_m + 5.0) / (fg2_a + 10.0)) * 100.0
        orb_share = ((tot_orb + 1.5) / (tot_trb + 6.0)) * 100.0
        ast_tov_ratio = (tot_ast + 1.5) / (tot_tov + 1.5)
        log_ast_to_reb = math.log(max(0.05, (tot_ast + 1.0) / (tot_trb + 2.0)))
        log_blk_to_stl = math.log(max(0.05, (tot_blk + 0.3) / (tot_stl + 0.8)))

        ast2_pct = ((min(fg2_m, ast_got_2[pid]) + 3.0) / (fg2_m + 6.0)) * 100.0
        ast3_pct = ((min(fg3_m, ast_got_3[pid]) + 3.5) / (fg3_m + 5.0)) * 100.0
        tot_ag = ast_given_2[pid] + ast_given_3[pid]
        ast_given_3_share = ((ast_given_3[pid] + 2.0) / (tot_ag + 5.0)) * 100.0

        zc = zc_map[pid]
        ztot = int(zc["tot"])
        k_z = 10.0
        shot_freq_rim = ((zc["rim"] + 2.2) / (ztot + k_z)) * 100.0
        shot_freq_paint = ((zc["paint"] + 2.0) / (ztot + k_z)) * 100.0
        shot_freq_mid = ((zc["mid"] + 1.2) / (ztot + k_z)) * 100.0
        shot_freq_c3 = ((zc["c3"] + 1.0) / (ztot + k_z)) * 100.0
        shot_freq_perim = ((zc["perim"] + 3.6) / (ztot + k_z)) * 100.0
        c3_of_3 = ((zc["c3"] + 1.2) / (zc["c3"] + zc["perim"] + 6.0)) * 100.0
        rim_paint_share = ((zc["rim"] + zc["paint"] + 4.0) / (ztot + 8.0)) * 100.0
        # Prior de distancia media ~ 4.4 m (peso 6 tiros)
        mean_shot_dist = (zc["dist_sum"] + 6.0 * 4.4) / (zc["dist_n"] + 6.0)

        # Usar el equipo donde más minutos jugó (por si cambió de equipo)
        sec_by_team: dict[int, float] = defaultdict(float)
        for r in rows:
            sec_by_team[int(r["team_id"])] += float(r.get("seconds_played", 0))
        main_tid = max(sec_by_team.items(), key=lambda kv: kv[1])[0]

        rec: dict[str, float] = {
            "_minutes": mins,
            "_team_id": float(main_tid),
            "ast_pct": w_avg("ast_pct", 100.0, prior=11.0),
            "ast_40_s": ast_40_s,
            "tov_40_s": tov_40_s,
            "tov_pct": w_avg("tov_pct", 100.0, prior=14.0),
            "usg_pct": w_avg("usg_pct", 100.0, prior=18.5),
            "ast_tov_ratio": ast_tov_ratio,
            "reb_40_s": reb_40_s,
            "orb_40_s": orb_40_s,
            "drb_40_s": drb_40_s,
            "orb_pct": w_avg("orb_pct", 100.0, prior=5.0),
            "drb_pct": w_avg("drb_pct", 100.0, prior=14.0),
            "orb_share": orb_share,
            "blk_40_s": blk_40_s,
            "stl_40_s": stl_40_s,
            "pf_40_s": pf_40_s,
            "pfd_40_s": pfd_40_s,
            "log_ast_to_reb": log_ast_to_reb,
            "log_blk_to_stl": log_blk_to_stl,
            "fg2_40_s": fg2_40_s,
            "fg3_40_s": fg3_40_s,
            "fg3_rate_s": fg3_rate_s,
            "fg2_pct_s": fg2_pct_s,
            "ftr_s": ftr_s,
            "ast2_pct": ast2_pct,
            "ast3_pct": ast3_pct,
            "ast_given_3_share": ast_given_3_share,
            "shot_freq_rim": shot_freq_rim,
            "shot_freq_paint": shot_freq_paint,
            "shot_freq_mid": shot_freq_mid,
            "shot_freq_c3": shot_freq_c3,
            "shot_freq_perim": shot_freq_perim,
            "c3_of_3": c3_of_3,
            "rim_paint_share": rim_paint_share,
            "mean_shot_dist": mean_shot_dist,
        }
        raw[pid] = rec
        team_players[main_tid].append(rec)

    # Segunda pasada: features relativas al propio equipo (ponderadas por minutos)
    trel_keys = ("ast_pct", "ast_40_s", "reb_40_s", "orb_40_s", "blk_40_s", "fg3_rate_s", "rim_paint_share")
    for tid, plist in team_players.items():
        wsum = sum(p["_minutes"] for p in plist)
        if wsum <= 0:
            continue
        for k in trel_keys:
            tavg = sum(p[k] * p["_minutes"] for p in plist) / wsum
            for p in plist:
                p[f"trel_{k}"] = p[k] - tavg

    # Tercera pasada: ranking y diferencia real entre los 5 jugadores del quinteto en cancha
    oc_keys = ("ast_pct", "ast_40_s", "reb_40_s", "orb_40_s", "blk_40_s", "fg3_rate_s", "rim_paint_share", "pf_40_s")
    oc_diff_keys = ("ast_pct", "reb_40_s", "blk_40_s", "fg3_rate_s")
    oc_sec: dict[int, float] = defaultdict(float)
    oc_sums: dict[int, dict[str, float]] = defaultdict(lambda: defaultdict(float))

    for st in (stints or []):
        sec = float(st.get("seconds_played", 0))
        if sec <= 0:
            continue
        pids = [int(x) for x in (st.get("player_ids") or []) if int(x) in raw]
        if len(pids) < 4:
            continue
        n_p = len(pids)
        denom = float(max(1, n_p - 1))
        for k in oc_keys:
            vals = [raw[p][k] for p in pids]
            mean_v = sum(vals) / n_p
            need_diff = k in oc_diff_keys
            for idx, p in enumerate(pids):
                v = vals[idx]
                less = 0
                eq = 0
                for u in vals:
                    if u < v:
                        less += 1
                    elif u == v:
                        eq += 1
                rk = (less + 0.5 * (eq - 1)) / denom
                oc_sums[p][f"oc_rk_{k}"] += rk * sec
                if need_diff:
                    oc_sums[p][f"oc_diff_{k}"] += (v - mean_v) * sec
        for p in pids:
            oc_sec[p] += sec

    # Suavizado ligero del ranking en cancha hacia 0.5 / 0.0 si jugó pocos minutos de stint
    s_oc = 600.0  # 10 min de stints
    for pid, rec in raw.items():
        s = oc_sec[pid]
        for k in oc_keys:
            rec[f"oc_rk_{k}"] = (oc_sums[pid][f"oc_rk_{k}"] + 0.5 * s_oc) / (s + s_oc)
        for k in oc_diff_keys:
            rec[f"oc_diff_{k}"] = oc_sums[pid][f"oc_diff_{k}"] / (s + s_oc)

    if min_seconds > 0:
        min_m = min_seconds / 60.0
        return {pid: rec for pid, rec in raw.items() if rec["_minutes"] >= min_m}
    return raw


# ========== MATCHING INTELIGENTE CON LATINBASKET (EQUIPO + APODOS + APELLIDOS COMPUESTOS + PLAYER_ID) ==========

_STOP_TEAM = {"club", "atletico", "de", "la", "el", "los", "las", "del", "basquet", "basket", "baloncesto", "u22", "team", "asociacion", "deportivo", "sportivo", "c", "a"}


def _team_tokens(name: str) -> set[str]:
    toks = [t for t in norm_name(name).split() if len(t) >= 3 and t not in _STOP_TEAM]
    return set(toks)


def _team_sim(team_name: str, team_slug: str) -> float:
    a = _team_tokens(team_name)
    b = _team_tokens(team_slug.replace("-", " "))
    if not a or not b:
        return 0.0
    inter = len(a & b)
    if inter == 0:
        # Prefijo parcial (ej. "comunicaciones" vs "comu", "ferro" vs "ferrocarril")
        for x in a:
            for y in b:
                if len(x) >= 4 and len(y) >= 4 and (x.startswith(y[:4]) or y.startswith(x[:4])):
                    inter += 1
                    break
    return inter / max(1, min(len(a), len(b)))


def _first_name_match(ft: str, rf0: str) -> int:
    """Devuelve score de coincidencia de nombre sin falsos positivos (evita Marcos/Martin, Mateo/Matias, Lucas/Luciano).
    3 = exacto, 2 = uno es prefijo completo del otro (len>=3, ej. Obi/Obiajulum, Ben/Benjamin, Nico/Nicolas),
    1 = apodo corto (len==2, ej. Ty/Tyrese) o inicial (len==1, ej. F/Franco) — requiere aval de equipo o doble apellido.
    """
    if not ft or not rf0:
        return 0
    if ft == rf0:
        return 3
    short, long_ = (ft, rf0) if len(ft) <= len(rf0) else (rf0, ft)
    if long_.startswith(short):
        if len(short) >= 3:
            return 2
        return 1
    return 0


def _precision_rank(row: dict[str, Any]) -> int:
    p = row.get("pos_precision")
    if p == "exact":
        return 3
    if p == "partial":
        return 2
    return 1


def build_lb_index(lb_rows: list[dict[str, Any]]) -> tuple[dict[str, list[dict[str, Any]]], dict[str, list[dict[str, Any]]]]:
    """Construye índices rápidos por nombre normalizado y por token de apellido."""
    lb_by_norm: dict[str, list[dict[str, Any]]] = defaultdict(list)
    lb_by_last: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in lb_rows:
        nk = row.get("norm_name") or norm_name(row.get("name", ""))
        if not nk:
            continue
        lb_by_norm[nk].append(row)
        rtoks = nk.split()
        for tok in set(rtoks[1:]):
            if len(tok) >= 2:
                lb_by_last[tok].append(row)
    return lb_by_norm, lb_by_last


def match_player_to_latinbasket(
    full_name: str,
    team_name: str,
    league: str,
    jersey: str,
    lb_rows: list[dict[str, Any]],
    lb_by_norm: dict[str, list[dict[str, Any]]],
    lb_by_last: dict[str, list[dict[str, Any]]] | None = None,
) -> dict[str, Any] | None:
    """Empareja un jugador oficial contra Latinbasket usando nombre, equipo, liga y camiseta."""
    if "," in (full_name or ""):
        last_part, first_part = full_name.split(",", 1)
        last_toks = norm_name(last_part).split()
        first_toks = norm_name(first_part).split()
    else:
        toks = norm_name(full_name).split()
        if len(toks) < 2:
            return None
        first_toks = [toks[0]]
        last_toks = toks[1:]

    if not last_toks or not first_toks:
        return None

    def _pick_best(cands: list[tuple[float, dict[str, Any]]]) -> dict[str, Any] | None:
        if not cands:
            return None
        # Agrupar por norm_name para no descartar si el mismo jugador aparece en 2 ligas (ej. LNB y LDD)
        by_nm: dict[str, tuple[float, dict[str, Any]]] = {}
        for sc, row in cands:
            nk = row["norm_name"]
            # Bonus por equipo coincidente, misma liga, misma camiseta y mayor precisión de etiqueta
            tsim = _team_sim(team_name, row.get("team_slug", ""))
            lg_bonus = 1.2 if row.get("league") == league else 0.0
            j_bonus = 0.8 if (jersey and row.get("jersey") and str(jersey) == str(row.get("jersey"))) else 0.0
            prec_bonus = 0.25 * _precision_rank(row) + (0.15 if row.get("height_cm") else 0.0)
            tot_sc = sc + 3.0 * tsim + lg_bonus + j_bonus + prec_bonus
            if nk not in by_nm or tot_sc > by_nm[nk][0]:
                by_nm[nk] = (tot_sc, row)

        ranked = sorted(by_nm.values(), key=lambda x: x[0], reverse=True)
        if len(ranked) == 1:
            return ranked[0][1]
        # Si hay varios nombres distintos, aceptar solo si el 1° le saca clara ventaja al 2° (ej. mismo equipo o match exacto)
        if ranked[0][0] - ranked[1][0] >= 1.8:
            return ranked[0][1]
        return None

    # 1) Búsqueda rápida por claves exactas ("first last", "first0 last0")
    exact_keys = [" ".join(first_toks + last_toks), f"{first_toks[0]} {last_toks[0]}"]
    exact_cands: list[tuple[float, dict[str, Any]]] = []
    for ek in exact_keys:
        for row in lb_by_norm.get(ek, []):
            exact_cands.append((6.0, row))
    # Segundo apellido exacto solo si coincide el equipo (evita Godoy Vega -> Vega en otro club)
    if len(last_toks) > 1:
        for row in lb_by_norm.get(f"{first_toks[0]} {last_toks[-1]}", []):
            if _team_sim(team_name, row.get("team_slug", "")) >= 0.3:
                exact_cands.append((5.5, row))
    best = _pick_best(exact_cands)
    if best is not None:
        return best

    # 2) Búsqueda flexible por tokens (apellido exacto + nombre exacto/prefijo verdadero/inicial)
    tok_cands: list[tuple[float, dict[str, Any]]] = []
    last_set = {lt for lt in last_toks if len(lt) >= 2}
    if lb_by_last is not None:
        pool_rows: list[dict[str, Any]] = []
        seen_ids: set[int] = set()
        for lt in last_set:
            for row in lb_by_last.get(lt, []):
                rid = id(row)
                if rid not in seen_ids:
                    seen_ids.add(rid)
                    pool_rows.append(row)
    else:
        pool_rows = lb_rows

    for row in pool_rows:
        rtoks = row["norm_name"].split()
        if len(rtoks) < 2:
            continue
        r_last_pool = set(rtoks[1:])
        last_hits = len(last_set & r_last_pool)
        if last_hits == 0:
            continue
        tsim = _team_sim(team_name, row.get("team_slug", ""))
        # Si no coincide el apellido principal (last_toks[0]), exigir coincidencia de equipo
        if last_toks[0] not in r_last_pool and tsim < 0.3:
            continue
        rf0 = rtoks[0]
        f0_score = _first_name_match(first_toks[0], rf0)
        f_mid_score = max((_first_name_match(ft, rf0) for ft in first_toks[1:]), default=0)
        # Usar segundo nombre (ej. "Al Thornton", "Lucas Aragon") solo si coincide el equipo
        if f0_score > 0:
            f_score = f0_score
        elif f_mid_score >= 2 and tsim >= 0.3:
            f_score = f_mid_score
        else:
            continue
        # Si es inicial o apodo corto (len<=2, f_score==1), exigir coincidencia de equipo o doble apellido
        if f_score == 1 and tsim < 0.3 and last_hits < 2:
            continue
        # Si es prefijo de 3+ chars (f_score==2) pero no exacto, exigir equipo o doble apellido o apellido no común
        if f_score == 2 and tsim < 0.3 and last_hits < 2 and len(lb_by_last.get(next(iter(last_set & r_last_pool)), []) if lb_by_last else []) > 2:
            continue
        sc = 2.0 + f_score * 0.9 + (last_hits - 1) * 1.2
        tok_cands.append((sc, row))
    return _pick_best(tok_cands)


# ========== INFERENCIA PURA NUMPY (SOFTMAX L2 + MLP BAGGING + GBDT + CASCADA) ==========

_POS_MODEL_CACHE: dict[str, Any] | None = None


def load_position_model(force_reload: bool = False) -> dict[str, Any]:
    global _POS_MODEL_CACHE
    if _POS_MODEL_CACHE is None or force_reload:
        mpath = DATA_DIR / "position_model.json"
        _POS_MODEL_CACHE = json.loads(mpath.read_text(encoding="utf-8")) if mpath.exists() else {}
    return _POS_MODEL_CACHE


def _softmax_vec(logits: np.ndarray) -> np.ndarray:
    z = logits - np.max(logits)
    e = np.exp(z)
    return e / np.maximum(1e-12, e.sum())


def _eval_tree(node: dict[str, Any], x: np.ndarray) -> float:
    cur = node
    while not cur.get("leaf", False):
        cur = cur["l"] if x[cur["f"]] <= cur["thr"] else cur["r"]
    return float(cur["val"])


def _predict_head_probs(head: dict[str, Any], feat: dict[str, float]) -> np.ndarray:
    feats = head["features"]
    x = np.array([float(feat.get(f, 0.0)) for f in feats], dtype=float)
    mean = np.array(head["mean"], dtype=float)
    std = np.array(head["std"], dtype=float)
    xz = np.clip((x - mean) / std, -6.0, 6.0)

    probs_parts: list[tuple[float, np.ndarray]] = []
    blend = head.get("blend", {"softmax": 1.0})

    # 1) Softmax L2
    w_sm = float(blend.get("softmax", 0.0))
    if w_sm > 0 and "softmax" in head:
        sm = head["softmax"]
        W = np.array(sm["weights"], dtype=float)
        b = np.array(sm["bias"], dtype=float)
        temp = float(sm.get("temp", 1.0))
        probs_parts.append((w_sm, _softmax_vec((xz @ W + b) / max(0.1, temp))))

    # 2) Bagged Regularized MLP (1 hidden layer tanh)
    w_mlp = float(blend.get("mlp", 0.0))
    if w_mlp > 0 and "mlp" in head:
        mlp = head["mlp"]
        models = mlp.get("models", [])
        if models:
            acc = np.zeros(len(CLASSES), dtype=float)
            temp = float(mlp.get("temp", 1.0))
            for m in models:
                W1 = np.array(m["W1"], dtype=float)
                b1 = np.array(m["b1"], dtype=float)
                W2 = np.array(m["W2"], dtype=float)
                b2 = np.array(m["b2"], dtype=float)
                h = np.tanh(xz @ W1 + b1)
                acc += _softmax_vec((h @ W2 + b2) / max(0.1, temp))
            probs_parts.append((w_mlp, acc / len(models)))

    # 3) Multiclass GBDT (regression trees por clase)
    w_gbdt = float(blend.get("gbdt", 0.0))
    if w_gbdt > 0 and "gbdt" in head:
        gb = head["gbdt"]
        init_logits = np.array(gb["init_logits"], dtype=float)
        lr = float(gb["lr"])
        temp = float(gb.get("temp", 1.0))
        logits = init_logits.copy()
        for stage in gb.get("stages", []):
            for ci, tree in enumerate(stage):
                logits[ci] += lr * _eval_tree(tree, x)
        probs_parts.append((w_gbdt, _softmax_vec(logits / max(0.1, temp))))

    if not probs_parts:
        return np.array([1.0 / 3.0, 1.0 / 3.0, 1.0 / 3.0], dtype=float)

    tot_w = sum(w for w, _ in probs_parts)
    probs = sum((w / tot_w) * p for w, p in probs_parts)
    return probs / np.maximum(1e-12, probs.sum())


def predict_position_cascade(
    feat: dict[str, float],
    matched_info: dict[str, Any] | None = None,
    model: dict[str, Any] | None = None,
) -> tuple[str | None, float, str]:
    """Asigna posición usando cascada de 3 niveles: Exacta -> Parcial/Altura -> ML Estadístico Puro.

    Devuelve (position_group, confidence_0_1, source_tag).
    """
    m = model if model is not None else load_position_model()
    info = matched_info or {}
    pos_prec = info.get("pos_precision")
    exact_pos = info.get("position_group")
    allowed = info.get("allowed_groups")
    ht = info.get("height_cm")

    # Compatibilidad con formato legacy si aún no existe v2
    if not m or ("stats_head" not in m and "features" not in m):
        if pos_prec == "exact" and exact_pos in CLASSES:
            return exact_pos, 1.0, "exact"
        return None, 0.0, "none"

    if "stats_head" not in m:
        # Fallback formato v1
        if exact_pos in CLASSES:
            return exact_pos, 1.0, "exact"
        return None, 0.0, "legacy"

    p_stats = _predict_head_probs(m["stats_head"], feat)

    # Nivel 1: Posición exacta declarada en /Roster
    if pos_prec == "exact" and exact_pos in CLASSES:
        # Guardia anti-errores groseros de base externa (ej. interno con REB/40=12 etiquetado PG en Latinbasket)
        mins = float(feat.get("_minutes", 0.0))
        real_idx = CLASS_IDX[exact_pos]
        best_idx = int(np.argmax(p_stats))
        if mins >= 100.0 and p_stats[real_idx] < 0.025 and p_stats[best_idx] >= 0.92:
            return CLASSES[best_idx], round(float(p_stats[best_idx]), 3), "outlier_override"
        return exact_pos, 1.0, "exact"

    # Nivel 2: Tiene altura conocida y/o restricción parcial ('G' o 'F')
    use_ht = ht is not None and "height_head" in m and 155 <= int(ht) <= 235
    if use_ht:
        f_ht = dict(feat)
        f_ht["height_cm"] = float(ht)
        probs = _predict_head_probs(m["height_head"], f_ht)
        src = "ml_height"
    else:
        probs = p_stats.copy()
        src = "ml_stats"

    if pos_prec == "partial" and allowed:
        mask = np.array([1.0 if c in allowed else 0.0 for c in CLASSES], dtype=float)
        if mask.sum() > 0:
            masked = probs * mask
            if masked.sum() > 1e-12:
                probs = masked / masked.sum()
            src = "partial_height" if use_ht else "partial_stats"

    best_i = int(np.argmax(probs))
    return CLASSES[best_i], round(float(probs[best_i]), 3), src
