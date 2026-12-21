"""Motor de métricas avanzadas estilo NBA (Four Factors, Lineups, On/Off, Scouting)."""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd


def estimate_possessions(fga: float, fta: float, orb: float, tov: float) -> float:
    """Fórmula estándar de posesiones de Dean Oliver."""
    return max(0.0, float(fga) + 0.44 * float(fta) - float(orb) + float(tov))


def compute_team_advanced_metrics(team: dict[str, Any], opp: dict[str, Any], minutes: float = 40.0) -> dict[str, Any]:
    """Calcula Pace, ORtg, DRtg, Net Rating y Four Factors para un equipo en un partido."""
    fga = team["fg2_att"] + team["fg3_att"]
    fgm = team["fg2_made"] + team["fg3_made"]
    opp_fga = opp["fg2_att"] + opp["fg3_att"]

    poss_team = estimate_possessions(fga, team["ft_att"], team["orb"], team["tov"])
    poss_opp = estimate_possessions(opp_fga, opp["ft_att"], opp["orb"], opp["tov"])
    poss = 0.5 * (poss_team + poss_opp) if (poss_team + poss_opp) > 0 else 0.0

    pace = (poss / minutes) * 40.0 if minutes > 0 else 0.0
    ortg = (team["pts_for"] / poss) * 100.0 if poss > 0 else 0.0
    drtg = (opp["pts_for"] / poss) * 100.0 if poss > 0 else 0.0
    net_rtg = ortg - drtg

    efg_pct = ((fgm + 0.5 * team["fg3_made"]) / fga) * 100.0 if fga > 0 else 0.0
    ts_denom = 2.0 * (fga + 0.44 * team["ft_att"])
    ts_pct = (team["pts_for"] / ts_denom) * 100.0 if ts_denom > 0 else 0.0

    tov_denom = fga + 0.44 * team["ft_att"] + team["tov"]
    tov_pct = (team["tov"] / tov_denom) * 100.0 if tov_denom > 0 else 0.0

    orb_denom = team["orb"] + opp["drb"]
    orb_pct = (team["orb"] / orb_denom) * 100.0 if orb_denom > 0 else 0.0

    drb_denom = team["drb"] + opp["orb"]
    drb_pct = (team["drb"] / drb_denom) * 100.0 if drb_denom > 0 else 0.0

    ftr = team["ft_att"] / fga if fga > 0 else 0.0

    return {
        "possessions": round(poss, 2),
        "pace": round(pace, 2),
        "ortg": round(ortg, 2),
        "drtg": round(drtg, 2),
        "net_rtg": round(net_rtg, 2),
        "efg_pct": round(efg_pct, 2),
        "ts_pct": round(ts_pct, 2),
        "tov_pct": round(tov_pct, 2),
        "orb_pct": round(orb_pct, 2),
        "drb_pct": round(drb_pct, 2),
        "ftr": round(ftr, 3),
    }


def compute_player_advanced_metrics(player: dict[str, Any], team: dict[str, Any], opp: dict[str, Any]) -> dict[str, Any]:
    """Calcula eFG%, TS%, USG%, AST%, TOV%, ORB%, DRB% y Game Score."""
    fga = player["fg2_att"] + player["fg3_att"]
    fgm = player["fg2_made"] + player["fg3_made"]
    team_fga = team["fg2_att"] + team["fg3_att"]
    team_fgm = team["fg2_made"] + team["fg3_made"]

    efg_pct = ((fgm + 0.5 * player["fg3_made"]) / fga) * 100.0 if fga > 0 else 0.0
    ts_denom = 2.0 * (fga + 0.44 * player["ft_att"])
    ts_pct = (player["pts"] / ts_denom) * 100.0 if ts_denom > 0 else 0.0

    tov_denom = fga + 0.44 * player["ft_att"] + player["tov"]
    tov_pct = (player["tov"] / tov_denom) * 100.0 if tov_denom > 0 else 0.0

    sec = max(1, player.get("seconds_played", 0))
    team_sec = max(1, team.get("total_seconds", 12000))  # 5 jugadores * 40 min = 12000s

    # USG% estándar NBA
    usg_num = (fga + 0.44 * player["ft_att"] + player["tov"]) * (team_sec / 5.0)
    usg_den = sec * (team_fga + 0.44 * team["ft_att"] + team["tov"])
    usg_pct = (usg_num / usg_den) * 100.0 if usg_den > 0 else 0.0

    # AST%
    ast_den = ((sec / (team_sec / 5.0)) * team_fgm) - fgm
    ast_pct = (player["ast"] / ast_den) * 100.0 if ast_den > 0 else 0.0

    # Rebotes %
    orb_den = sec * (team["orb"] + opp["drb"])
    orb_pct = ((player["orb"] * (team_sec / 5.0)) / orb_den) * 100.0 if orb_den > 0 else 0.0

    drb_den = sec * (team["drb"] + opp["orb"])
    drb_pct = ((player["drb"] * (team_sec / 5.0)) / drb_den) * 100.0 if drb_den > 0 else 0.0

    # Hollinger Game Score
    game_score = (
        player["pts"]
        + 0.4 * fgm
        - 0.7 * fga
        - 0.4 * (player["ft_att"] - player["ft_made"])
        + 0.7 * player["orb"]
        + 0.3 * player["drb"]
        + player["stl"]
        + 0.7 * player["ast"]
        + 0.7 * player["blk"]
        - 0.4 * player["pf"]
        - player["tov"]
    )

    # Métricas del modelo clásico (Libertad / Atenas)
    ppt2 = (2.0 * player["fg2_made"] / player["fg2_att"]) if player["fg2_att"] > 0 else 0.0
    ppt3 = (3.0 * player["fg3_made"] / player["fg3_att"]) if player["fg3_att"] > 0 else 0.0
    pptc = ((2.0 * player["fg2_made"] + 3.0 * player["fg3_made"]) / fga) if fga > 0 else 0.0

    # % Tiro absorbido (Shot Share ajustado por minutos en cancha)
    min_ratio = sec / (team_sec / 5.0)
    shot_share_2 = (player["fg2_att"] / (team["fg2_att"] * min_ratio) * 100.0) if (team["fg2_att"] * min_ratio) > 0 else 0.0
    shot_share_3 = (player["fg3_att"] / (team["fg3_att"] * min_ratio) * 100.0) if (team["fg3_att"] * min_ratio) > 0 else 0.0
    shot_share_fg = (fga / (team_fga * min_ratio) * 100.0) if (team_fga * min_ratio) > 0 else 0.0

    # Puntos por posesión usada (PPP) y frecuencia de anotación
    poss_used = fga + 0.44 * player["ft_att"] + player["tov"]
    ppp = (player["pts"] / poss_used) if poss_used > 0 else 0.0
    scoring_events = fgm + (0.44 * player["ft_made"])
    scoring_freq = (scoring_events / poss_used * 100.0) if poss_used > 0 else 0.0

    return {
        "efg_pct": round(efg_pct, 2),
        "ts_pct": round(ts_pct, 2),
        "usg_pct": round(min(100.0, max(0.0, usg_pct)), 2),
        "ast_pct": round(min(100.0, max(0.0, ast_pct)), 2),
        "tov_pct": round(min(100.0, max(0.0, tov_pct)), 2),
        "orb_pct": round(min(100.0, max(0.0, orb_pct)), 2),
        "drb_pct": round(min(100.0, max(0.0, drb_pct)), 2),
        "game_score": round(game_score, 2),
        "ppt2": round(ppt2, 2),
        "ppt3": round(ppt3, 2),
        "pptc": round(pptc, 2),
        "shot_share_2": round(min(100.0, shot_share_2), 2),
        "shot_share_3": round(min(100.0, shot_share_3), 2),
        "shot_share_fg": round(min(100.0, shot_share_fg), 2),
        "ppp": round(ppp, 2),
        "scoring_freq": round(scoring_freq, 2),
    }


def classify_role_tier(mpg: float) -> str:
    """Clasifica el rol según minutos por partido (lógica Libertad/Atenas)."""
    if mpg >= 25.0:
        return "Top"
    if mpg >= 20.0:
        return "Importante"
    if mpg >= 12.0:
        return "Normal"
    return "Secundario"


def normalize_position_group(position: str | None) -> str:
    """Agrupa posiciones en Base, Exterior o Interior."""
    if not position:
        return "Exterior"
    p = position.strip().upper()
    if any(k in p for k in ("BASE", "PG", "1")):
        return "Base"
    if any(k in p for k in ("INTERIOR", "PIVOT", "PÍVOT", "ALA-PIVOT", "PF", "C", "4", "5")):
        return "Interior"
    return "Exterior"


def infer_position_group(
    apg: float,
    ast_pct: float,
    reb_per_40: float,
    fg3_share: float,
    ast_per_40: float = 0.0,
) -> str:
    """Infiere Posición táctica (Base / Exterior / Interior) desde el perfil estadístico."""
    is_playmaker = ast_pct >= 15.0 or ast_per_40 >= 3.3 or apg >= 2.3
    if is_playmaker and (reb_per_40 < 7.2 or (reb_per_40 < 8.2 and (ast_pct >= 19.0 or ast_per_40 >= 4.0))):
        return "Base"
    if reb_per_40 >= 7.8 or (fg3_share < 22.0 and reb_per_40 >= 5.5):
        return "Interior"
    return "Exterior"


_POS_MODEL_CACHE: dict[str, Any] | None = None


def predict_position_ml(feat: dict[str, float]) -> str | None:
    """Predice Base / Exterior / Interior usando el ensamble Softmax L2 + Random Forest entrenado en LNB+LA."""
    global _POS_MODEL_CACHE
    if _POS_MODEL_CACHE is None:
        import json
        from src.config import DATA_DIR
        mpath = DATA_DIR / "position_model.json"
        _POS_MODEL_CACHE = json.loads(mpath.read_text(encoding="utf-8")) if mpath.exists() else {}
    m = _POS_MODEL_CACHE
    if not m or "features" not in m:
        return None
    x = np.array([float(feat.get(f, 0.0)) for f in m["features"]], dtype=float)
    mean = np.array(m["mean"], dtype=float)
    std = np.array(m["std"], dtype=float)
    W = np.array(m["weights"], dtype=float)
    b = np.array(m["bias"], dtype=float)
    xz = (x - mean) / std
    logits = xz @ W + b
    logits -= logits.max()
    p_sm = np.exp(logits)
    p_sm /= p_sm.sum()
    trees = m.get("trees") or []
    if trees:
        p_rf = np.zeros(len(m["classes"]), dtype=float)
        for node in trees:
            cur = node
            while not cur["leaf"]:
                cur = cur["l"] if x[cur["f"]] <= cur["thr"] else cur["r"]
            p_rf += np.array(cur["probs"], dtype=float)
        p_rf /= len(trees)
        probs = 0.5 * p_sm + 0.5 * p_rf
    else:
        probs = p_sm
    return str(m["classes"][int(np.argmax(probs))])


def classify_player_archetype(
    position_group: str,
    usg_pct: float,
    ast_pct: float,
    ppt3: float,
    fg3_share: float,
    reb_per_40: float,
    ppg: float,
) -> str:
    """Define el Tipo de Jugador (arquetipo táctico) según posición y estilo estadístico."""
    if position_group == "Base":
        if ast_pct >= 22.0 and usg_pct < 22.0:
            return "Base Organizador"
        if usg_pct >= 22.0 or ppg >= 13.0:
            return "Base Anotador"
        return "Base de Rotación"

    if position_group == "Interior":
        if fg3_share >= 25.0 and ppt3 >= 0.85:
            return "Interior Espaciador"
        if usg_pct >= 21.0 or ppg >= 12.0:
            return "Interior Anotador"
        if reb_per_40 >= 9.0:
            return "Interior Reboteador"
        return "Interior de Rol"

    # Exterior
    if fg3_share >= 45.0 and ppt3 >= 0.90:
        return "Tirador Perimetral"
    if usg_pct >= 22.0 or ppg >= 12.5:
        return "Exterior Anotador"
    if reb_per_40 >= 5.5 or ast_pct >= 13.0:
        return "Exterior Versátil"
    return "Exterior de Rol"


def find_similar_players(
    df_scouting: pd.DataFrame,
    target_player_id: int,
    top_n: int = 5,
    same_role: bool = True,
    same_position: bool = True,
) -> pd.DataFrame:
    """Encuentra jugadores similares por Z-score ponderado en 4 pilares + Similitud Coseno."""
    if df_scouting.empty or target_player_id not in df_scouting["player_id"].values:
        return pd.DataFrame()

    pillars = [
        (0.35, ["avg_usg_pct", "avg_ast_pct", "avg_shot_share_fg", "avg_tov_pct"]),
        (0.25, ["avg_ts_pct", "ftr"]),
        (0.25, ["shot_freq_rim", "shot_freq_paint", "shot_freq_mid", "shot_freq_c3", "shot_freq_perim", "assisted_fg_pct"]),
        (0.15, ["avg_orb_pct", "avg_drb_pct", "stl_40", "blk_40"]),
    ]
    weighted_cols: list[tuple[str, float]] = []
    for p_weight, cols in pillars:
        avail = [c for c in cols if c in df_scouting.columns]
        if avail:
            w = math.sqrt(p_weight / len(avail))
            for c in avail:
                weighted_cols.append((c, w))
    if not weighted_cols:
        return pd.DataFrame()
    feature_cols = [c for c, _ in weighted_cols]
    weights = np.array([w for _, w in weighted_cols], dtype=float)

    target = df_scouting.loc[df_scouting["player_id"] == target_player_id].iloc[0]
    pool = df_scouting.copy()
    if same_role and "role_tier" in pool.columns:
        pool = pool[pool["role_tier"] == target["role_tier"]]
    if same_position and "position_group" in pool.columns and pd.notna(target.get("position_group")):
        pool = pool[pool["position_group"] == target["position_group"]]

    pool = pool[pool["player_id"] != target_player_id].copy()
    if pool.empty:
        return pd.DataFrame()

    # Estandarización Z-score sobre el pool + target, ponderada por pilar
    combined = pd.concat([df_scouting.loc[[target.name], feature_cols], pool[feature_cols]], axis=0).fillna(0.0)
    stds = combined.std(ddof=0).replace(0.0, 1.0)
    z = ((combined - combined.mean()) / stds).to_numpy(dtype=float) * weights

    target_vec = z[0]
    pool_mat = z[1:]

    t_norm = np.linalg.norm(target_vec) or 1.0
    p_norms = np.linalg.norm(pool_mat, axis=1)
    p_norms = np.where(p_norms == 0.0, 1.0, p_norms)
    cos_sim = (pool_mat @ target_vec) / (p_norms * t_norm)

    pool["similarity_pct"] = np.round(((cos_sim + 1.0) / 2.0) * 100.0, 1)
    return pool.sort_values("similarity_pct", ascending=False).head(top_n)


def map_zone_family(zone_code: str | None) -> str:
    """Agrupa las zonas de Gesdeportiva (Z1..Z14, FRANJA) en 9 zonas tácticas FIBA."""
    if not zone_code:
        return "Otra"
    up = zone_code.upper()
    is_left = "-IZ" in up or "SUPERIOR" in up
    if "FRANJA" in up:
        return "3P Esquina Izq" if is_left else "3P Esquina Der"
    base = up.split("-")[0]
    if base == "Z1":
        return "Aro / Restringido"
    if base in ("Z2", "Z4"):
        return "Pintura"
    if base in ("Z3", "Z5", "Z6", "Z7", "Z8", "Z9"):
        return "Media Dist. Izq" if is_left else "Media Dist. Der"
    if base in ("Z10", "Z14"):
        return "3P Esquina Izq" if is_left else "3P Esquina Der"
    if base == "Z12":
        return "3P Eje (Top)"
    if base in ("Z11", "Z13"):
        return "3P 45° Izq" if is_left else "3P 45° Der"
    return "Media Dist. Izq" if is_left else "Media Dist. Der"


def compute_shot_zone_profile(shots: list[dict[str, Any]], team_id: int | None = None) -> pd.DataFrame:
    """Calcula volumen, frecuencia, FG%, eFG% y PPT por zona táctica."""
    if not shots:
        return pd.DataFrame()
    df = pd.DataFrame(shots)
    if team_id is not None:
        df = df[df["team_id"] == team_id]
    if df.empty:
        return pd.DataFrame()

    df["shot_family"] = df["zone_code"].apply(map_zone_family)
    df["pts"] = np.where(df["made"], df["shot_value"], 0)
    total_att = len(df)

    grouped = (
        df.groupby(["shot_family", "zone_code"], dropna=False, as_index=False)
        .agg(
            att=("made", "count"),
            made=("made", "sum"),
            pts=("pts", "sum"),
            shot_value=("shot_value", "mean"),
        )
    )
    grouped["freq_pct"] = np.round((grouped["att"] / total_att) * 100.0, 1)
    grouped["fg_pct"] = np.round((grouped["made"] / grouped["att"]) * 100.0, 1)
    grouped["ppt"] = np.round(grouped["pts"] / grouped["att"], 2)
    return grouped.sort_values(["att", "ppt"], ascending=[False, False])


def _infer_period_starters(period_events: list[dict[str, Any]], team_id: int, fallback: set[int]) -> set[int]:
    """Infiere los 5 jugadores iniciales de un cuarto para un equipo."""
    starters: set[int] = set()
    seen_sub_in: set[int] = set()
    for ev in period_events:
        if ev.get("team_id") != team_id or not ev.get("player_id"):
            continue
        pid = int(ev["player_id"])
        act = ev.get("action_type", "")
        if act == "CAMBIO-JUGADOR-ENTRA":
            seen_sub_in.add(pid)
        elif act == "CAMBIO-JUGADOR-SALE":
            if pid not in seen_sub_in:
                starters.add(pid)
        elif pid not in seen_sub_in:
            starters.add(pid)

    if len(starters) < 5:
        for pid in fallback:
            if pid not in seen_sub_in:
                starters.add(pid)
            if len(starters) == 5:
                break
    return set(list(starters)[:5])


def reconstruct_lineup_stints(
    pbp_events: list[dict[str, Any]],
    game_id: str,
    home_team_id: int,
    away_team_id: int,
    home_starters: list[int] | None = None,
    away_starters: list[int] | None = None,
) -> list[dict[str, Any]]:
    """Reconstruye stints de quintetos (5 jugadores) y métricas por posesión desde el Play-by-Play."""
    if not pbp_events:
        return []

    by_period: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ev in pbp_events:
        by_period[int(ev["period"])].append(ev)

    stints: list[dict[str, Any]] = []
    prev_on: dict[int, set[int]] = {
        home_team_id: set(home_starters or []),
        away_team_id: set(away_starters or []),
    }

    for period in sorted(by_period.keys()):
        events = by_period[period]
        period_len = 600 if period <= 4 else 300

        on_court: dict[int, set[int]] = {
            home_team_id: _infer_period_starters(events, home_team_id, prev_on[home_team_id]),
            away_team_id: _infer_period_starters(events, away_team_id, prev_on[away_team_id]),
        }

        last_clock = period_len
        # Estado acumulado del stint actual para cada equipo
        acc: dict[int, dict[str, int]] = {
            tid: {"pts_for": 0, "pts_against": 0, "fg_made": 0, "fg_att": 0, "fg3_made": 0, "fg3_att": 0, "ft_att": 0, "orb": 0, "tov": 0,
                  "opp_fga": 0, "opp_fta": 0, "opp_orb": 0, "opp_tov": 0}
            for tid in (home_team_id, away_team_id)
        }

        def flush_stint(cur_clock: int, team_id: int) -> None:
            sec = max(0, last_clock - cur_clock)
            lineup = sorted(on_court[team_id])
            d = acc[team_id]
            has_activity = sec > 0 or d["pts_for"] > 0 or d["pts_against"] > 0 or d["fg_att"] > 0 or d["tov"] > 0
            if len(lineup) == 5 and has_activity:
                poss_for = estimate_possessions(d["fg_att"], d["ft_att"], d["orb"], d["tov"])
                poss_ag = estimate_possessions(d["opp_fga"], d["opp_fta"], d["opp_orb"], d["opp_tov"])
                stints.append({
                    "game_id": game_id,
                    "team_id": team_id,
                    "period": period,
                    "lineup_key": "-".join(str(x) for x in lineup),
                    "player_ids": lineup,
                    "seconds_played": sec,
                    "possessions_for": round(poss_for, 2),
                    "possessions_ag": round(poss_ag, 2),
                    "pts_for": d["pts_for"],
                    "pts_against": d["pts_against"],
                    "fg_made": d["fg_made"],
                    "fg_att": d["fg_att"],
                    "fg3_made": d["fg3_made"],
                    "fg3_att": d["fg3_att"],
                    "orb": d["orb"],
                    "tov": d["tov"],
                })
            acc[team_id] = {"pts_for": 0, "pts_against": 0, "fg_made": 0, "fg_att": 0, "fg3_made": 0, "fg3_att": 0, "ft_att": 0, "orb": 0, "tov": 0,
                            "opp_fga": 0, "opp_fta": 0, "opp_orb": 0, "opp_tov": 0}

        for ev in events:
            tid = ev.get("team_id")
            if tid not in (home_team_id, away_team_id):
                continue
            opp_id = away_team_id if tid == home_team_id else home_team_id
            act = ev.get("action_type", "")
            pid = ev.get("player_id")
            cur_clock = int(ev.get("seconds_left", last_clock))

            if act in ("CAMBIO-JUGADOR-ENTRA", "CAMBIO-JUGADOR-SALE") and pid:
                flush_stint(cur_clock, home_team_id)
                flush_stint(cur_clock, away_team_id)
                last_clock = cur_clock
                if act == "CAMBIO-JUGADOR-ENTRA":
                    on_court[tid].add(int(pid))
                else:
                    on_court[tid].discard(int(pid))
                continue

            pts = int(ev.get("pts_scored", 0))
            if pts > 0:
                acc[tid]["pts_for"] += pts
                acc[opp_id]["pts_against"] += pts

            if act in ("CANASTA-2P", "TIRO2-FALLADO"):
                acc[tid]["fg_att"] += 1
                acc[opp_id]["opp_fga"] += 1
                if act == "CANASTA-2P":
                    acc[tid]["fg_made"] += 1
            elif act in ("CANASTA-3P", "TIRO3-FALLADO"):
                acc[tid]["fg_att"] += 1
                acc[tid]["fg3_att"] += 1
                acc[opp_id]["opp_fga"] += 1
                if act == "CANASTA-3P":
                    acc[tid]["fg_made"] += 1
                    acc[tid]["fg3_made"] += 1
            elif act in ("CANASTA-1P", "TIRO1-FALLADO"):
                acc[tid]["ft_att"] += 1
                acc[opp_id]["opp_fta"] += 1
            elif act == "REBOTE-OFENSIVO":
                acc[tid]["orb"] += 1
                acc[opp_id]["opp_orb"] += 1
            elif act == "PERDIDA":
                acc[tid]["tov"] += 1
                acc[opp_id]["opp_tov"] += 1

        flush_stint(0, home_team_id)
        flush_stint(0, away_team_id)
        prev_on = {home_team_id: set(on_court[home_team_id]), away_team_id: set(on_court[away_team_id])}

    return stints


def extract_pbp_deep_metrics(
    pbp_events: list[dict[str, Any]],
    game_id: str,
    home_team_id: int,
    away_team_id: int,
    shots: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Extrae métricas profundas del PBP: Cuartos, Clutch, Pts tras Pérdida, 2da Oportunidad y Red de Asistencias con zona."""
    if not pbp_events:
        return {}

    # Cola de tiros convertidos por (team_id, player_id, period, shot_value) en orden cronológico
    shot_queues: dict[tuple[int, int, int, int], list[str]] = defaultdict(list)
    if shots:
        # `tiros` en Gesdeportiva viene más reciente primero; invertimos para orden cronológico
        for s in reversed(shots):
            if s.get("made") and s.get("team_id") and s.get("player_id"):
                key = (int(s["team_id"]), int(s["player_id"]), int(s["period"]), int(s["shot_value"]))
                shot_queues[key].append(map_zone_family(s.get("zone_code")))

    quarters: dict[int, dict[int, dict[str, int]]] = {
        tid: {q: {"pts_for": 0, "pts_ag": 0, "fga": 0, "fgm": 0, "fg3m": 0, "fta": 0, "orb": 0, "tov": 0} for q in (1, 2, 3, 4)}
        for tid in (home_team_id, away_team_id)
    }
    clutch: dict[int, dict[str, int]] = {
        tid: {"pts_for": 0, "pts_ag": 0, "fga": 0, "fgm": 0, "fg3m": 0, "fta": 0, "tov": 0}
        for tid in (home_team_id, away_team_id)
    }
    secondary: dict[int, dict[str, int]] = {
        tid: {"pts_off_tov": 0, "second_chance_pts": 0, "assisted_fgm": 0, "total_fgm": 0, "max_run": 0}
        for tid in (home_team_id, away_team_id)
    }
    tempo: dict[int, dict[str, float]] = {
        tid: {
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
        for tid in (home_team_id, away_team_id)
    }
    fatigue: dict[int, dict[str, dict[str, int]]] = {
        tid: {
            "fresh": {"pts_for": 0, "pts_ag": 0, "fga": 0, "fta": 0, "orb": 0, "tov": 0},
            "tired": {"pts_for": 0, "pts_ag": 0, "fga": 0, "fta": 0, "orb": 0, "tov": 0},
        }
        for tid in (home_team_id, away_team_id)
    }
    assist_links: list[dict[str, Any]] = []

    score = {home_team_id: 0, away_team_id: 0}
    last_tov_opp: dict[int, tuple[int, int] | None] = {home_team_id: None, away_team_id: None}
    active_orb: dict[int, int | None] = {home_team_id: None, away_team_id: None}
    cur_run = {home_team_id: 0, away_team_id: 0}
    last_scorer_ev: dict[int, dict[str, Any] | None] = {home_team_id: None, away_team_id: None}
    poss_ctx: dict[str, Any] = {"q": 1, "start_sec": 600, "limit": 24, "open_shot_dur": None, "open_shot_tid": None}

    for ev in pbp_events:
        tid = ev.get("team_id")
        if tid not in (home_team_id, away_team_id):
            continue
        opp_id = away_team_id if tid == home_team_id else home_team_id
        q = int(ev.get("period", 1))
        sec = int(ev.get("seconds_left", 0))
        act = ev.get("action_type", "")
        pts = int(ev.get("pts_scored", 0))

        if q != poss_ctx["q"]:
            poss_ctx["q"] = q
            poss_ctx["start_sec"] = 300 if q > 4 else 600
            poss_ctx["limit"] = 24
            poss_ctx["open_shot_dur"] = None
            poss_ctx["open_shot_tid"] = None

        is_clutch = (q >= 4 and sec <= 300 and abs(score[home_team_id] - score[away_team_id]) <= 5)
        q_key = q if q <= 4 else 4
        fat_key = "fresh" if sec > 300 else "tired"

        if pts > 0:
            score[tid] += pts
            quarters[tid][q_key]["pts_for"] += pts
            quarters[opp_id][q_key]["pts_ag"] += pts
            if q <= 4:
                fatigue[tid][fat_key]["pts_for"] += pts
                fatigue[opp_id][fat_key]["pts_ag"] += pts
            if is_clutch:
                clutch[tid]["pts_for"] += pts
                clutch[opp_id]["pts_ag"] += pts

            # Puntos tras pérdida rival (<= 10 seg) y Punish Speed (<= 24 seg en el mismo cuarto)
            tov_ctx = last_tov_opp[tid]
            if tov_ctx and tov_ctx[0] == q:
                p_elapsed = max(0, tov_ctx[1] - sec)
                if p_elapsed <= 24:
                    tempo[tid]["force_punish_sec_sum"] += p_elapsed
                    tempo[tid]["force_punish_cnt"] += 1
                    tempo[opp_id]["punish_sec_sum"] += p_elapsed
                    tempo[opp_id]["punish_cnt"] += 1
                if p_elapsed <= 10:
                    secondary[tid]["pts_off_tov"] += pts
                last_tov_opp[tid] = None

            # Puntos de segunda oportunidad (mismo cuarto tras ORB propio)
            if active_orb[tid] == q:
                secondary[tid]["second_chance_pts"] += pts
                active_orb[tid] = None

            # Rachas
            cur_run[tid] += pts
            cur_run[opp_id] = 0
            if cur_run[tid] > secondary[tid]["max_run"]:
                secondary[tid]["max_run"] = cur_run[tid]

        if act in ("CANASTA-2P", "TIRO2-FALLADO"):
            dur = max(0, min(poss_ctx["limit"], poss_ctx["start_sec"] - sec))
            tempo[tid]["shot_sec_sum"] += dur
            tempo[tid]["shot_cnt"] += 1
            tempo[opp_id]["opp_shot_cnt"] += 1
            if dur <= 7:
                tempo[tid]["early_shots"] += 1
                tempo[opp_id]["opp_early_shots"] += 1
                if act == "CANASTA-2P":
                    tempo[tid]["early_fgm"] += 1
            elif dur <= 15:
                tempo[tid]["mid_shots"] += 1
                if act == "CANASTA-2P":
                    tempo[tid]["mid_fgm"] += 1
            else:
                tempo[tid]["late_shots"] += 1
                tempo[opp_id]["opp_late_shots"] += 1
                if act == "CANASTA-2P":
                    tempo[tid]["late_fgm"] += 1
            quarters[tid][q_key]["fga"] += 1
            if q <= 4:
                fatigue[tid][fat_key]["fga"] += 1
            if is_clutch:
                clutch[tid]["fga"] += 1
            if act == "CANASTA-2P":
                tempo[tid]["score_sec_sum"] += dur
                tempo[tid]["score_cnt"] += 1
                tempo[tid]["poss_sec_sum"] += dur
                tempo[tid]["poss_cnt"] += 1
                tempo[opp_id]["opp_poss_sec_sum"] += dur
                tempo[opp_id]["opp_poss_cnt"] += 1
                poss_ctx["start_sec"] = sec
                poss_ctx["limit"] = 24
                poss_ctx["open_shot_dur"] = None
                quarters[tid][q_key]["fgm"] += 1
                secondary[tid]["total_fgm"] += 1
                if is_clutch:
                    clutch[tid]["fgm"] += 1
                last_scorer_ev[tid] = ev
            else:
                poss_ctx["open_shot_dur"] = dur
                poss_ctx["open_shot_tid"] = tid
        elif act in ("CANASTA-3P", "TIRO3-FALLADO"):
            dur = max(0, min(poss_ctx["limit"], poss_ctx["start_sec"] - sec))
            tempo[tid]["shot_sec_sum"] += dur
            tempo[tid]["shot_cnt"] += 1
            tempo[opp_id]["opp_shot_cnt"] += 1
            if dur <= 7:
                tempo[tid]["early_shots"] += 1
                tempo[opp_id]["opp_early_shots"] += 1
                if act == "CANASTA-3P":
                    tempo[tid]["early_fgm"] += 1
                    tempo[tid]["early_fg3m"] += 1
            elif dur <= 15:
                tempo[tid]["mid_shots"] += 1
                if act == "CANASTA-3P":
                    tempo[tid]["mid_fgm"] += 1
                    tempo[tid]["mid_fg3m"] += 1
            else:
                tempo[tid]["late_shots"] += 1
                tempo[opp_id]["opp_late_shots"] += 1
                if act == "CANASTA-3P":
                    tempo[tid]["late_fgm"] += 1
                    tempo[tid]["late_fg3m"] += 1
            quarters[tid][q_key]["fga"] += 1
            if q <= 4:
                fatigue[tid][fat_key]["fga"] += 1
            if is_clutch:
                clutch[tid]["fga"] += 1
            if act == "CANASTA-3P":
                tempo[tid]["score_sec_sum"] += dur
                tempo[tid]["score_cnt"] += 1
                tempo[tid]["poss_sec_sum"] += dur
                tempo[tid]["poss_cnt"] += 1
                tempo[opp_id]["opp_poss_sec_sum"] += dur
                tempo[opp_id]["opp_poss_cnt"] += 1
                poss_ctx["start_sec"] = sec
                poss_ctx["limit"] = 24
                poss_ctx["open_shot_dur"] = None
                quarters[tid][q_key]["fgm"] += 1
                quarters[tid][q_key]["fg3m"] += 1
                secondary[tid]["total_fgm"] += 1
                if is_clutch:
                    clutch[tid]["fgm"] += 1
                    clutch[tid]["fg3m"] += 1
                last_scorer_ev[tid] = ev
            else:
                poss_ctx["open_shot_dur"] = dur
                poss_ctx["open_shot_tid"] = tid
        elif act in ("CANASTA-1P", "TIRO1-FALLADO"):
            quarters[tid][q_key]["fta"] += 1
            if q <= 4:
                fatigue[tid][fat_key]["fta"] += 1
            if is_clutch:
                clutch[tid]["fta"] += 1
        elif act == "REBOTE-OFENSIVO":
            quarters[tid][q_key]["orb"] += 1
            if q <= 4:
                fatigue[tid][fat_key]["orb"] += 1
            active_orb[tid] = q
            poss_ctx["start_sec"] = sec
            poss_ctx["limit"] = 14
            poss_ctx["open_shot_dur"] = None
        elif act == "REBOTE-DEFENSIVO":
            active_orb[opp_id] = None
            if poss_ctx["open_shot_dur"] is not None and poss_ctx["open_shot_tid"] == opp_id:
                d = poss_ctx["open_shot_dur"]
                tempo[opp_id]["poss_sec_sum"] += d
                tempo[opp_id]["poss_cnt"] += 1
                tempo[tid]["opp_poss_sec_sum"] += d
                tempo[tid]["opp_poss_cnt"] += 1
            poss_ctx["start_sec"] = sec
            poss_ctx["limit"] = 24
            poss_ctx["open_shot_dur"] = None
        elif act == "PERDIDA":
            dur = max(0, min(poss_ctx["limit"], poss_ctx["start_sec"] - sec))
            tempo[tid]["poss_sec_sum"] += dur
            tempo[tid]["poss_cnt"] += 1
            tempo[opp_id]["opp_poss_sec_sum"] += dur
            tempo[opp_id]["opp_poss_cnt"] += 1
            poss_ctx["start_sec"] = sec
            poss_ctx["limit"] = 24
            poss_ctx["open_shot_dur"] = None
            quarters[tid][q_key]["tov"] += 1
            if q <= 4:
                fatigue[tid][fat_key]["tov"] += 1
            if is_clutch:
                clutch[tid]["tov"] += 1
            last_tov_opp[opp_id] = (q, sec)
            active_orb[tid] = None
        elif act == "ASISTENCIA":
            scorer = last_scorer_ev.get(tid)
            if scorer and int(scorer.get("period", 0)) == q and abs(int(scorer.get("seconds_left", 0)) - sec) <= 5:
                secondary[tid]["assisted_fgm"] += 1
                sc_pid = int(scorer["player_id"]) if scorer.get("player_id") else 0
                sc_pts = int(scorer.get("pts_scored", 2))
                q_key_shot = (int(tid), sc_pid, q, sc_pts)
                zone_fam = shot_queues[q_key_shot].pop(0) if shot_queues[q_key_shot] else None
                assist_links.append({
                    "game_id": game_id,
                    "team_id": tid,
                    "assister_id": ev.get("player_id"),
                    "assister_name": ev.get("player_name"),
                    "scorer_id": scorer.get("player_id"),
                    "scorer_name": scorer.get("player_name"),
                    "pts": sc_pts,
                    "zone_family": zone_fam,
                })
                last_scorer_ev[tid] = None

    return {
        "game_id": game_id,
        "quarters": quarters,
        "clutch": clutch,
        "secondary": secondary,
        "tempo": tempo,
        "fatigue": fatigue,
        "assist_links": assist_links,
        "shot_synergy": extract_shot_synergy(pbp_events, home_team_id, away_team_id),
    }


def extract_shot_synergy(
    pbp_events: list[dict[str, Any]],
    home_team_id: int,
    away_team_id: int,
) -> dict[str, Any]:
    """Mide cuántos tiros totales (convertidos + fallados) toma cada jugador con y sin cada compañero."""
    if not pbp_events:
        return {"player_totals": {}, "pairs": []}

    by_period: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for ev in pbp_events:
        by_period[int(ev["period"])].append(ev)

    prev_on: dict[int, set[int]] = {home_team_id: set(), away_team_id: set()}
    p_sec: dict[tuple[int, int], int] = defaultdict(int)
    p_fga: dict[tuple[int, int], int] = defaultdict(int)
    pair_sec: dict[tuple[int, int, int], int] = defaultdict(int)
    pair_fga: dict[tuple[int, int, int], int] = defaultdict(int)
    pair_fgm: dict[tuple[int, int, int], int] = defaultdict(int)
    pair_fg3m: dict[tuple[int, int, int], int] = defaultdict(int)

    for period in sorted(by_period.keys()):
        events = by_period[period]
        period_len = 600 if period <= 4 else 300
        on_court = {
            home_team_id: _infer_period_starters(events, home_team_id, prev_on[home_team_id]),
            away_team_id: _infer_period_starters(events, away_team_id, prev_on[away_team_id]),
        }
        last_clock = period_len

        def flush_time(cur_clock: int) -> None:
            dt = max(0, last_clock - cur_clock)
            if dt <= 0:
                return
            for tid in (home_team_id, away_team_id):
                players = list(on_court[tid])
                for p1 in players:
                    p_sec[(tid, p1)] += dt
                    for p2 in players:
                        if p1 != p2:
                            pair_sec[(tid, p1, p2)] += dt

        for ev in events:
            tid = ev.get("team_id")
            if tid not in (home_team_id, away_team_id):
                continue
            act = ev.get("action_type", "")
            pid = ev.get("player_id")
            cur_clock = int(ev.get("seconds_left", last_clock))

            if act in ("CAMBIO-JUGADOR-ENTRA", "CAMBIO-JUGADOR-SALE") and pid:
                flush_time(cur_clock)
                last_clock = cur_clock
                if act == "CAMBIO-JUGADOR-ENTRA":
                    on_court[tid].add(int(pid))
                else:
                    on_court[tid].discard(int(pid))
                continue

            if pid and act in ("CANASTA-2P", "TIRO2-FALLADO", "CANASTA-3P", "TIRO3-FALLADO"):
                shooter = int(pid)
                p_fga[(tid, shooter)] += 1
                is_made = act in ("CANASTA-2P", "CANASTA-3P")
                is_3 = act == "CANASTA-3P"
                for mate in on_court[tid]:
                    if mate != shooter:
                        pair_fga[(tid, mate, shooter)] += 1
                        if is_made:
                            pair_fgm[(tid, mate, shooter)] += 1
                        if is_3:
                            pair_fg3m[(tid, mate, shooter)] += 1

        flush_time(0)
        prev_on = {home_team_id: set(on_court[home_team_id]), away_team_id: set(on_court[away_team_id])}

    player_totals = {
        f"{tid}:{pid}": {"sec": sec, "fga": p_fga[(tid, pid)]}
        for (tid, pid), sec in p_sec.items()
        if sec > 0
    }
    pairs = [
        {
            "team_id": tid,
            "creator_id": mate,
            "shooter_id": shooter,
            "sec": sec,
            "fga": pair_fga[(tid, mate, shooter)],
            "fgm": pair_fgm[(tid, mate, shooter)],
            "fg3m": pair_fg3m[(tid, mate, shooter)],
        }
        for (tid, mate, shooter), sec in pair_sec.items()
        if pair_fga[(tid, mate, shooter)] > 0
    ]
    return {"player_totals": player_totals, "pairs": pairs}


def compute_on_off_splits(lineup_stints: list[dict[str, Any]], team_id: int) -> pd.DataFrame:
    """Calcula el impacto On-Court vs Off-Court (ORtg, DRtg, NET y Four Factors) solo en partidos jugados."""
    def _empty_bucket() -> dict[str, float]:
        return {
            "sec": 0.0,
            "poss_for": 0.0,
            "poss_ag": 0.0,
            "pts_for": 0.0,
            "pts_ag": 0.0,
            "fg_made": 0.0,
            "fg_att": 0.0,
            "fg3_made": 0.0,
            "tov": 0.0,
            "tov_denom": 0.0,
            "ft_att": 0.0,
        }

    stats: dict[int, dict[str, dict[str, float]]] = defaultdict(
        lambda: {"on": _empty_bucket(), "off": _empty_bucket()}
    )
    team_stints = [s for s in lineup_stints if s["team_id"] == team_id]
    all_players = sorted({pid for s in team_stints for pid in s["player_ids"]})
    player_games: dict[int, set[str]] = defaultdict(set)
    for s in team_stints:
        gid = s.get("game_id", "")
        for pid in s["player_ids"]:
            player_games[pid].add(gid)

    for s in team_stints:
        gid = s.get("game_id", "")
        on_set = set(s["player_ids"])
        sec = float(s.get("seconds_played", 0.0))
        poss_for = float(s.get("possessions_for", 0.0))
        poss_ag = float(s.get("possessions_ag", poss_for))
        pf = float(s.get("pts_for", 0.0))
        pa = float(s.get("pts_against", 0.0))
        fg_m = float(s.get("fg_made", 0.0))
        fg_a = float(s.get("fg_att", 0.0))
        fg3_m = float(s.get("fg3_made", 0.0))
        orb = float(s.get("orb", 0.0))
        tov = float(s.get("tov", 0.0))
        if "ft_att" in s:
            ft_a = float(s.get("ft_att", 0.0))
        else:
            ft_a = max(0.0, (poss_for - fg_a + orb - tov) / 0.44)
        tov_den = fg_a + 0.44 * ft_a + tov

        for pid in all_players:
            if gid not in player_games[pid]:
                continue
            bucket = stats[pid]["on"] if pid in on_set else stats[pid]["off"]
            bucket["sec"] += sec
            bucket["poss_for"] += poss_for
            bucket["poss_ag"] += poss_ag
            bucket["pts_for"] += pf
            bucket["pts_ag"] += pa
            bucket["fg_made"] += fg_m
            bucket["fg_att"] += fg_a
            bucket["fg3_made"] += fg3_m
            bucket["tov"] += tov
            bucket["tov_denom"] += tov_den
            bucket["ft_att"] += ft_a

    def _calc_metrics(b: dict[str, float]) -> dict[str, float | None]:
        ortg = (b["pts_for"] / b["poss_for"]) * 100.0 if b["poss_for"] > 0 else np.nan
        drtg = (b["pts_ag"] / b["poss_ag"]) * 100.0 if b["poss_ag"] > 0 else np.nan
        net = ortg - drtg if not (np.isnan(ortg) or np.isnan(drtg)) else np.nan
        efg = ((b["fg_made"] + 0.5 * b["fg3_made"]) / b["fg_att"]) * 100.0 if b["fg_att"] > 0 else np.nan
        tov_pct = (b["tov"] / b["tov_denom"]) * 100.0 if b["tov_denom"] > 0 else np.nan
        ftr = b["ft_att"] / b["fg_att"] if b["fg_att"] > 0 else np.nan
        return {
            "min": round(b["sec"] / 60.0, 1),
            "ortg": round(ortg, 1) if not np.isnan(ortg) else None,
            "drtg": round(drtg, 1) if not np.isnan(drtg) else None,
            "net": round(net, 1) if not np.isnan(net) else None,
            "efg": round(efg, 1) if not np.isnan(efg) else None,
            "tov": round(tov_pct, 1) if not np.isnan(tov_pct) else None,
            "ftr": round(ftr, 2) if not np.isnan(ftr) else None,
        }

    def _diff(a: float | None, b: float | None, dec: int = 1) -> float | None:
        if a is None or b is None:
            return None
        return round(a - b, dec)

    rows = []
    for pid, split in stats.items():
        on_m = _calc_metrics(split["on"])
        off_m = _calc_metrics(split["off"])
        on_poss = round(split["on"]["poss_for"], 1)
        off_poss = round(split["off"]["poss_for"], 1)
        rows.append({
            "player_id": pid,
            "games_played": len(player_games[pid]),
            "on_poss": on_poss,
            "off_poss": off_poss,
            "low_sample": on_poss < 50.0,
            "on_min": on_m["min"],
            "off_min": off_m["min"],
            "on_ortg": on_m["ortg"],
            "off_ortg": off_m["ortg"],
            "ortg_diff": _diff(on_m["ortg"], off_m["ortg"]),
            "on_drtg": on_m["drtg"],
            "off_drtg": off_m["drtg"],
            "drtg_diff": _diff(on_m["drtg"], off_m["drtg"]),
            "on_net_rtg": on_m["net"],
            "off_net_rtg": off_m["net"],
            "on_off_diff": _diff(on_m["net"], off_m["net"]),
            "on_efg": on_m["efg"],
            "off_efg": off_m["efg"],
            "efg_diff": _diff(on_m["efg"], off_m["efg"]),
            "on_tov": on_m["tov"],
            "off_tov": off_m["tov"],
            "tov_diff": _diff(on_m["tov"], off_m["tov"]),
            "on_ftr": on_m["ftr"],
            "off_ftr": off_m["ftr"],
            "ftr_diff": _diff(on_m["ftr"], off_m["ftr"], 2),
        })
    return pd.DataFrame(rows)


def compute_team_rotations(lineup_stints: list[dict[str, Any]], team_id: int) -> dict[str, Any]:
    """Construye la matriz de rotaciones minuto a minuto (40 min), quinteto más usado y margen promedio."""
    team_stints = [s for s in lineup_stints if s["team_id"] == team_id]
    if not team_stints:
        return {}

    games_map: dict[str, dict[int, list[dict[str, Any]]]] = defaultdict(lambda: defaultdict(list))
    lineup_totals: dict[str, dict[str, float]] = defaultdict(
        lambda: {"sec": 0.0, "pf": 0.0, "pa": 0.0, "poss_for": 0.0, "poss_ag": 0.0}
    )
    player_totals: dict[int, dict[str, Any]] = defaultdict(
        lambda: {
            "q_sec": [0.0, 0.0, 0.0, 0.0],
            "sec": 0.0,
            "pf": 0.0,
            "pa": 0.0,
            "poss_for": 0.0,
            "poss_ag": 0.0,
            "pm": 0.0,
            "games": set(),
            "min_sec": [0.0] * 40,
        }
    )
    team_tot = {"pf": 0.0, "pa": 0.0, "poss_for": 0.0, "poss_ag": 0.0}

    for s in team_stints:
        gid = s.get("game_id", "")
        per = int(s.get("period", 1))
        games_map[gid][per].append(s)

        sec = float(s.get("seconds_played", 0.0))
        pf = float(s.get("pts_for", 0.0))
        pa = float(s.get("pts_against", 0.0))
        poss_f = float(s.get("possessions_for", 0.0))
        poss_a = float(s.get("possessions_ag", poss_f))

        team_tot["pf"] += pf
        team_tot["pa"] += pa
        team_tot["poss_for"] += poss_f
        team_tot["poss_ag"] += poss_a

        lk = s.get("lineup_key", "")
        if lk:
            lineup_totals[lk]["sec"] += sec
            lineup_totals[lk]["pf"] += pf
            lineup_totals[lk]["pa"] += pa
            lineup_totals[lk]["poss_for"] += poss_f
            lineup_totals[lk]["poss_ag"] += poss_a

        for pid in s.get("player_ids", []):
            pt = player_totals[int(pid)]
            pt["sec"] += sec
            pt["pf"] += pf
            pt["pa"] += pa
            pt["poss_for"] += poss_f
            pt["poss_ag"] += poss_a
            pt["pm"] += (pf - pa)
            pt["games"].add(gid)
            if 1 <= per <= 4:
                pt["q_sec"][per - 1] += sec

    num_games = len(games_map)
    if num_games == 0:
        return {}

    margin_sum = [0.0] * 40
    margin_cnt = [0] * 40
    lineup_min_sec: list[dict[str, float]] = [defaultdict(float) for _ in range(40)]

    for gid, per_dict in games_map.items():
        cum_margin = 0.0
        for per in (1, 2, 3, 4):
            stints_p = per_dict.get(per, [])
            if not stints_p:
                continue
            t_cur = 0.0
            stint_spans: list[tuple[float, float, dict[str, Any], float, float]] = []
            for s in stints_p:
                dur = float(s.get("seconds_played", 0.0))
                t_start = t_cur
                t_end = min(600.0, t_start + dur)
                m_start = cum_margin
                cum_margin += float(s.get("pts_for", 0.0)) - float(s.get("pts_against", 0.0))
                stint_spans.append((t_start, t_end, s, m_start, cum_margin))
                t_cur = t_end

            for qm in range(10):
                g_min = (per - 1) * 10 + qm
                m_lo = qm * 60.0
                m_hi = (qm + 1) * 60.0
                margin_at_hi = cum_margin
                for t_start, t_end, s, m_start, m_end in stint_spans:
                    ov = min(t_end, m_hi) - max(t_start, m_lo)
                    if ov > 0:
                        lk = s.get("lineup_key", "")
                        if lk:
                            lineup_min_sec[g_min][lk] += ov
                        for pid in s.get("player_ids", []):
                            player_totals[int(pid)]["min_sec"][g_min] += ov
                    if t_start <= m_hi <= t_end and t_end > t_start:
                        frac = (m_hi - t_start) / (t_end - t_start)
                        margin_at_hi = m_start + frac * (m_end - m_start)
                margin_sum[g_min] += margin_at_hi
                margin_cnt[g_min] += 1

    margin_by_min = [
        round(margin_sum[m] / margin_cnt[m], 1) if margin_cnt[m] > 0 else 0.0
        for m in range(40)
    ]

    top_lineup_by_min = []
    for m in range(40):
        if not lineup_min_sec[m]:
            top_lineup_by_min.append({"pids": [], "pct": 0.0, "min": 0.0, "pm": 0})
            continue
        best_lk, best_sec = max(
            lineup_min_sec[m].items(),
            key=lambda kv: (kv[1], lineup_totals[kv[0]]["sec"]),
        )
        lt = lineup_totals[best_lk]
        top_lineup_by_min.append({
            "pids": [int(x) for x in best_lk.split("-") if x.isdigit()],
            "pct": round((best_sec / (num_games * 60.0)) * 100.0, 1),
            "min": round(lt["sec"] / 60.0, 1),
            "pf": int(lt["pf"]),
            "pa": int(lt["pa"]),
            "pm": int(lt["pf"] - lt["pa"]),
        })

    players_list = []
    for pid, pt in player_totals.items():
        if pt["sec"] < 60:
            continue
        ortg = (pt["pf"] / pt["poss_for"]) * 100.0 if pt["poss_for"] > 0 else 0.0
        drtg = (pt["pa"] / pt["poss_ag"]) * 100.0 if pt["poss_ag"] > 0 else 0.0
        players_list.append({
            "player_id": pid,
            "q_mpg": [round((qs / 60.0) / num_games, 1) for qs in pt["q_sec"]],
            "mpg": round((pt["sec"] / 60.0) / num_games, 1),
            "net": round(ortg - drtg, 1),
            "ortg": round(ortg, 1),
            "drtg": round(drtg, 1),
            "pm": int(round(pt["pm"])),
            "mins_by_min": [round((ms / (num_games * 60.0)) * 100.0, 1) for ms in pt["min_sec"]],
        })
    players_list.sort(key=lambda x: x["mpg"], reverse=True)

    t_ortg = (team_tot["pf"] / team_tot["poss_for"]) * 100.0 if team_tot["poss_for"] > 0 else 0.0
    t_drtg = (team_tot["pa"] / team_tot["poss_ag"]) * 100.0 if team_tot["poss_ag"] > 0 else 0.0

    return {
        "games_count": num_games,
        "team_net": round(t_ortg - t_drtg, 1),
        "margin_by_min": margin_by_min,
        "top_lineup_by_min": top_lineup_by_min,
        "players": players_list[:14],
    }


def build_prematch_report(
    client_summary: dict[str, Any],
    opp_summary: dict[str, Any],
    opp_top_players: list[dict[str, Any]],
    opp_best_lineup: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    """Genera el Informe Pre-Partido Sintético para el entrenador."""
    md_lines = [
        f"# Scouting Pre-Partido: {client_summary['team_name']} vs {opp_summary['team_name']}",
        "",
        "## 1. Comparativa Four Factors & Ritmo",
        "| Métrica | El Talar | Rival | Ventaja |",
        "| --- | ---: | ---: | --- |",
        f"| Pace (posesiones/40m) | {client_summary.get('pace', '-')} | {opp_summary.get('pace', '-')} | {'Ritmo alto rival' if opp_summary.get('pace', 0) > client_summary.get('pace', 0) else 'Control El Talar'} |",
        f"| ORtg | {client_summary.get('ortg', '-')} | {opp_summary.get('ortg', '-')} | - |",
        f"| DRtg | {client_summary.get('drtg', '-')} | {opp_summary.get('drtg', '-')} | - |",
        f"| eFG% | {client_summary.get('efg_pct', '-')}% | {opp_summary.get('efg_pct', '-')}% | - |",
        f"| TOV% | {client_summary.get('tov_pct', '-')}% | {opp_summary.get('tov_pct', '-')}% | - |",
        f"| ORB% | {client_summary.get('orb_pct', '-')}% | {opp_summary.get('orb_pct', '-')}% | - |",
        f"| FTr | {client_summary.get('ftr', '-')} | {opp_summary.get('ftr', '-')} | - |",
        "",
        "## 2. Focos Individuales del Rival (Top USG% / TS%)",
    ]

    for p in opp_top_players[:5]:
        md_lines.append(
            f"- **{p['full_name']}**: {p.get('ppg', 0)} pts | TS% {p.get('avg_ts_pct', 0)}% | USG% {p.get('avg_usg_pct', 0)}% | AST {p.get('apg', 0)}"
        )

    if opp_best_lineup:
        md_lines.extend([
            "",
            "## 3. Quinteto Más Peligroso del Rival",
            f"- **Lineup:** {opp_best_lineup.get('lineup_key')} | **Min:** {opp_best_lineup.get('minutes_played')} | **Net Rating:** {opp_best_lineup.get('net_rtg')}",
        ])

    payload = {
        "client": client_summary,
        "opponent": opp_summary,
        "top_players": opp_top_players[:5],
        "best_lineup": opp_best_lineup,
    }
    return "\n".join(md_lines), payload
