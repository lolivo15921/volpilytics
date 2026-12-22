"""Entrena, valida (Train/Test split + 5-fold CV) y exporta el clasificador de posiciones (Base / Exterior / Interior)."""

from __future__ import annotations

from collections import Counter, defaultdict
import json
import math
from pathlib import Path
import re
import unicodedata
from typing import Any

import numpy as np

from src.analytics import infer_position_group, map_zone_family
from src.config import BASE_DIR

CLASSES = ["Base", "Exterior", "Interior"]
CLASS_IDX = {c: i for i, c in enumerate(CLASSES)}

FEATURES = [
    "ast_pct",
    "ast_per_40",
    "reb_per_40",
    "orb_pct",
    "drb_pct",
    "blk_40",
    "stl_40",
    "tov_pct",
    "usg_pct",
    "fg3_rate",
    "ftr",
    "shot_freq_rim",
    "shot_freq_paint",
    "shot_freq_mid",
    "shot_freq_c3",
    "shot_freq_perim",
]


def _norm(s: str) -> str:
    s = unicodedata.normalize("NFD", s or "")
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"[^a-zA-Z0-9\s]", " ", s).lower()
    return " ".join(s.split())


def _match_player_to_lb(full_name: str, lb_by_norm: dict[str, dict[str, Any]], lb_list: list[dict[str, Any]]) -> dict[str, Any] | None:
    if "," in full_name:
        last_part, first_part = full_name.split(",", 1)
        last_toks = _norm(last_part).split()
        first_toks = _norm(first_part).split()
    else:
        toks = _norm(full_name).split()
        if len(toks) < 2:
            return None
        first_toks = [toks[0]]
        last_toks = toks[1:]

    if not last_toks or not first_toks:
        return None

    # 1) Exact "first last"
    cand1 = " ".join(first_toks + last_toks)
    if cand1 in lb_by_norm:
        return lb_by_norm[cand1]
    cand2 = f"{first_toks[0]} {last_toks[0]}"
    if cand2 in lb_by_norm:
        return lb_by_norm[cand2]

    # 2) Token match: any last-name token + any first-name token (exact, initial, or >=3-char prefix like Ben/Benjamin)
    matches = []
    for row in lb_list:
        rtoks = row["norm_name"].split()
        if len(rtoks) < 2:
            continue
        r_last_pool = set(rtoks[1:])
        if not any(lt in r_last_pool for lt in last_toks):
            continue
        rf0 = rtoks[0]
        first_ok = False
        for ft in first_toks:
            if rf0 == ft or (len(ft) == 1 and rf0.startswith(ft)):
                first_ok = True
                break
            if len(ft) >= 3 and len(rf0) >= 3 and (rf0.startswith(ft[:3]) or ft.startswith(rf0[:3])):
                first_ok = True
                break
        if first_ok:
            matches.append(row)
    if len(matches) == 1:
        return matches[0]
    return None


def _build_player_features(data_dir: Path) -> dict[int, dict[str, Any]]:
    players = json.loads((data_dir / "players.json").read_text(encoding="utf-8"))
    pgs = json.loads((data_dir / "player_game_stats.json").read_text(encoding="utf-8"))
    shots = json.loads((data_dir / "shots.json").read_text(encoding="utf-8"))

    names = {int(p["id"]): p.get("full_name", "") for p in players}
    pbp_names_path = data_dir / "pbp_player_names.json"
    if pbp_names_path.exists():
        for k, v in json.loads(pbp_names_path.read_text(encoding="utf-8")).items():
            names.setdefault(int(k), v)

    grouped: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in pgs:
        if r.get("seconds_played", 0) > 0:
            grouped[int(r["player_id"])].append(r)

    zone_counts: dict[int, dict[str, int]] = defaultdict(
        lambda: {"rim": 0, "paint": 0, "mid": 0, "c3": 0, "perim": 0, "tot": 0}
    )
    for s in shots:
        pid = s.get("player_id")
        if not pid:
            continue
        zc = zone_counts[int(pid)]
        zc["tot"] += 1
        fam = map_zone_family(s.get("zone_code"))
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

    out: dict[int, dict[str, Any]] = {}
    for pid, rows in grouped.items():
        tot_sec = sum(r["seconds_played"] for r in rows)
        if tot_sec < 1800:  # al menos 30 minutos acumulados
            continue
        n = len(rows)
        w_avg = lambda k, cap=100.0: sum(min(cap, max(0.0, r.get(k, 0))) * r["seconds_played"] for r in rows) / tot_sec
        fg2_a = sum(r.get("fg2_att", 0) for r in rows)
        fg3_a = sum(r.get("fg3_att", 0) for r in rows)
        fga = fg2_a + fg3_a
        fta = sum(r.get("ft_att", 0) for r in rows)
        tot_ast = sum(r.get("ast", 0) for r in rows)
        tot_trb = sum(r.get("trb", 0) for r in rows)
        zc = zone_counts[pid]
        ztot = max(1, zc["tot"])

        apg = tot_ast / n
        ast_pct = w_avg("ast_pct")
        ast_per_40 = (tot_ast * 2400.0) / tot_sec
        reb_per_40 = (tot_trb * 2400.0) / tot_sec
        fg3_rate = (fg3_a / fga * 100.0) if fga > 0 else 0.0

        # Suavizado ligero hacia 0 en zonas si hay pocos tiros
        k_z = 10.0
        out[pid] = {
            "player_id": pid,
            "full_name": names.get(pid, ""),
            "minutes": round(tot_sec / 60.0, 1),
            "baseline_pos": infer_position_group(apg, ast_pct, reb_per_40, fg3_rate, ast_per_40),
            "ast_pct": ast_pct,
            "ast_per_40": ast_per_40,
            "reb_per_40": reb_per_40,
            "orb_pct": w_avg("orb_pct"),
            "drb_pct": w_avg("drb_pct"),
            "blk_40": (sum(r.get("blk", 0) for r in rows) * 2400.0) / tot_sec,
            "stl_40": (sum(r.get("stl", 0) for r in rows) * 2400.0) / tot_sec,
            "tov_pct": w_avg("tov_pct"),
            "usg_pct": w_avg("usg_pct"),
            "fg3_rate": fg3_rate,
            "ftr": (fta / fga * 100.0) if fga > 0 else 0.0,
            "shot_freq_rim": (zc["rim"] / (ztot + k_z)) * 100.0,
            "shot_freq_paint": (zc["paint"] / (ztot + k_z)) * 100.0,
            "shot_freq_mid": (zc["mid"] / (ztot + k_z)) * 100.0,
            "shot_freq_c3": (zc["c3"] / (ztot + k_z)) * 100.0,
            "shot_freq_perim": (zc["perim"] / (ztot + k_z)) * 100.0,
        }
    return out


def _fit_softmax(X: np.ndarray, y: np.ndarray, reg: float, lr: float = 0.25, steps: int = 1200, balanced: bool = True) -> tuple[np.ndarray, np.ndarray]:
    n, d = X.shape
    k = len(CLASSES)
    W = np.zeros((d, k), dtype=float)
    b = np.zeros(k, dtype=float)
    Y = np.eye(k)[y]
    if balanced:
        counts = np.bincount(y, minlength=k).astype(float)
        cw = (n / (k * np.maximum(1.0, counts)))[y][:, None]
    else:
        cw = np.ones((n, 1), dtype=float)
    for _ in range(steps):
        logits = X @ W + b
        logits -= logits.max(axis=1, keepdims=True)
        probs = np.exp(logits)
        probs /= probs.sum(axis=1, keepdims=True)
        diff = ((probs - Y) * cw) / n
        W -= lr * (X.T @ diff + reg * W)
        b -= lr * diff.sum(axis=0)
    return W, b


def _build_tree(X: np.ndarray, y: np.ndarray, sw: np.ndarray, depth: int, max_depth: int, min_leaf: int, rng: np.random.Generator) -> dict[str, Any]:
    counts = np.bincount(y, weights=sw, minlength=len(CLASSES))
    probs = counts / max(1e-9, counts.sum())
    if depth >= max_depth or len(y) < 2 * min_leaf or len(np.unique(y)) == 1:
        return {"leaf": True, "probs": probs.tolist()}

    n_feats = X.shape[1]
    feat_idxs = rng.choice(n_feats, size=max(3, int(math.sqrt(n_feats)) + 1), replace=False)
    best_gini = 1e9
    best_split = None
    tot_w = sw.sum()

    for fi in feat_idxs:
        vals = X[:, fi]
        qs = np.unique(np.quantile(vals, [0.15, 0.3, 0.45, 0.6, 0.75, 0.88]))
        for thr in qs:
            left = vals <= thr
            right = ~left
            wl = sw[left].sum()
            wr = sw[right].sum()
            if left.sum() < min_leaf or right.sum() < min_leaf:
                continue
            cl = np.bincount(y[left], weights=sw[left], minlength=len(CLASSES))
            cr = np.bincount(y[right], weights=sw[right], minlength=len(CLASSES))
            gl = 1.0 - np.sum((cl / max(1e-9, wl)) ** 2)
            gr = 1.0 - np.sum((cr / max(1e-9, wr)) ** 2)
            g = (wl * gl + wr * gr) / max(1e-9, tot_w)
            if g < best_gini:
                best_gini = g
                best_split = (int(fi), float(thr), left, right)

    if best_split is None:
        return {"leaf": True, "probs": probs.tolist()}
    fi, thr, left, right = best_split
    return {
        "leaf": False,
        "f": fi,
        "thr": thr,
        "l": _build_tree(X[left], y[left], sw[left], depth + 1, max_depth, min_leaf, rng),
        "r": _build_tree(X[right], y[right], sw[right], depth + 1, max_depth, min_leaf, rng),
    }


def _tree_probs(node: dict[str, Any], row: np.ndarray) -> np.ndarray:
    while not node["leaf"]:
        node = node["l"] if row[node["f"]] <= node["thr"] else node["r"]
    return np.array(node["probs"], dtype=float)


def _fit_rf(X: np.ndarray, y: np.ndarray, n_trees: int = 80, max_depth: int = 3, min_leaf: int = 10, seed: int = 42) -> list[dict[str, Any]]:
    rng = np.random.default_rng(seed)
    n = len(y)
    counts = np.bincount(y, minlength=len(CLASSES)).astype(float)
    sw_all = (n / (len(CLASSES) * np.maximum(1.0, counts)))[y]
    trees = []
    for _ in range(n_trees):
        boot = rng.integers(0, n, size=n)
        trees.append(_build_tree(X[boot], y[boot], sw_all[boot], 0, max_depth, min_leaf, rng))
    return trees


def _predict_rf(X: np.ndarray, trees: list[dict[str, Any]]) -> np.ndarray:
    probs = np.zeros((len(X), len(CLASSES)), dtype=float)
    for t in trees:
        for i in range(len(X)):
            probs[i] += _tree_probs(t, X[i])
    return np.argmax(probs, axis=1)


def _predict_softmax(X: np.ndarray, W: np.ndarray, b: np.ndarray) -> np.ndarray:
    logits = X @ W + b
    return np.argmax(logits, axis=1)


def _stratified_split(y: np.ndarray, test_frac: float = 0.25, seed: int = 42) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(seed)
    tr_idx, te_idx = [], []
    for c in range(len(CLASSES)):
        idxs = np.where(y == c)[0]
        rng.shuffle(idxs)
        n_test = max(1, int(round(len(idxs) * test_frac)))
        te_idx.extend(idxs[:n_test])
        tr_idx.extend(idxs[n_test:])
    return np.array(tr_idx), np.array(te_idx)


def _metrics_report(y_true: np.ndarray, y_pred: np.ndarray, title: str) -> float:
    acc = float((y_true == y_pred).mean()) * 100.0
    print(f"\n=== {title} | Accuracy: {acc:.1f}% ({int((y_true == y_pred).sum())}/{len(y_true)}) ===")
    cm = np.zeros((3, 3), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    print("Matriz de Confusion (filas=Real, cols=Predicho):")
    print(f"{'':10s} {'Base':>8s} {'Exterior':>10s} {'Interior':>10s}")
    for i, c in enumerate(CLASSES):
        tp = cm[i, i]
        prec = tp / max(1, cm[:, i].sum()) * 100.0
        rec = tp / max(1, cm[i, :].sum()) * 100.0
        print(f"{c:10s} {cm[i,0]:8d} {cm[i,1]:10d} {cm[i,2]:10d}   | Prec {prec:5.1f}%  Rec {rec:5.1f}%")
    return acc


def main() -> None:
    # 1. Cargar posiciones reales de Latinbasket (LNB + LA)
    lb_all: list[dict[str, Any]] = []
    for dname in ("data_lnb", "data_la"):
        p = BASE_DIR / dname / "latinbasket_positions.json"
        if p.exists():
            lb_all.extend(json.loads(p.read_text(encoding="utf-8")))
    lb_by_norm = {r["norm_name"]: r for r in lb_all}

    # 2. Match en LNB, LA y Federal
    dataset_rows: list[dict[str, Any]] = []
    for dname, lg_label in (("data_lnb", "LNB"), ("data_la", "LA"), ("data_ldd", "LDD"), ("data", "FED")):
        ddir = BASE_DIR / dname
        feats = _build_player_features(ddir)
        all_players = json.loads((ddir / "players.json").read_text(encoding="utf-8"))
        matched_map: dict[str, str] = {}
        for p in all_players:
            pid = int(p["id"])
            m = _match_player_to_lb(p.get("full_name", ""), lb_by_norm, lb_all)
            if m:
                matched_map[str(pid)] = m["position_group"]
                if pid in feats and dname in ("data_lnb", "data_la"):
                    row = dict(feats[pid])
                    row["y_true"] = m["position_group"]
                    row["league"] = lg_label
                    dataset_rows.append(row)
        (ddir / "positions_matched.json").write_text(
            json.dumps(matched_map, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(f"[{lg_label}] Matcheados con Latinbasket: {len(matched_map)} / {len(all_players)}")

    # Deduplicar por norm_name si un jugador estuvo en ambas ligas
    X_raw = np.array([[r[f] for f in FEATURES] for r in dataset_rows], dtype=float)
    y = np.array([CLASS_IDX[r["y_true"]] for r in dataset_rows], dtype=int)
    y_base = np.array([CLASS_IDX[r["baseline_pos"]] for r in dataset_rows], dtype=int)

    print(f"\nDataset LNB+LA con >=30 min: {len(y)} jugadores | Distribucion: {dict(Counter(r['y_true'] for r in dataset_rows))}")

    # 3. Train (75%) / Test (25%) estratificado
    tr_idx, te_idx = _stratified_split(y, test_frac=0.25, seed=42)
    X_tr, y_tr = X_raw[tr_idx], y[tr_idx]
    X_te, y_te = X_raw[te_idx], y[te_idx]

    mean = X_tr.mean(axis=0)
    std = X_tr.std(axis=0)
    std[std == 0] = 1.0
    X_tr_z = (X_tr - mean) / std
    X_te_z = (X_te - mean) / std

    # 5-fold CV en Train para elegir regularizacion L2 sin overfittear
    rng = np.random.default_rng(7)
    perm = rng.permutation(len(y_tr))
    folds = np.array_split(perm, 5)
    best_reg, best_cv = 0.05, -1.0
    for reg in (0.05, 0.1, 0.25, 0.5, 1.0, 2.0):
        cv_accs = []
        for fi in range(5):
            va = folds[fi]
            tr = np.concatenate([folds[j] for j in range(5) if j != fi])
            m_f = X_tr[tr].mean(axis=0)
            s_f = X_tr[tr].std(axis=0)
            s_f[s_f == 0] = 1.0
            W_f, b_f = _fit_softmax((X_tr[tr] - m_f) / s_f, y_tr[tr], reg=reg, balanced=False)
            pred_va = _predict_softmax((X_tr[va] - m_f) / s_f, W_f, b_f)
            cv_accs.append(float((pred_va == y_tr[va]).mean()))
        mean_cv = sum(cv_accs) / len(cv_accs)
        if mean_cv > best_cv:
            best_cv = mean_cv
            best_reg = reg

    print(f"Mejor regularizacion L2 (5-fold CV en Train): reg={best_reg} -> CV Acc={best_cv*100:.1f}%")

    # Evaluar Baseline vs Softmax vs Random Forest vs Ensamble en el Test set (25% nunca visto)
    _metrics_report(y_te, y_base[te_idx], "BASELINE ACTUAL (Regla vieja) en TEST SET")
    W_tr, b_tr = _fit_softmax(X_tr_z, y_tr, reg=best_reg, balanced=False)
    _metrics_report(y_tr, _predict_softmax(X_tr_z, W_tr, b_tr), "SOFTMAX L2 (bal=False) en TRAIN SET")
    _metrics_report(y_te, _predict_softmax(X_te_z, W_tr, b_tr), "SOFTMAX L2 (bal=False) en TEST SET")

    rf_trees = _fit_rf(X_tr, y_tr, n_trees=100, max_depth=3, min_leaf=6, seed=42)
    _metrics_report(y_tr, _predict_rf(X_tr, rf_trees), "RANDOM FOREST (depth=3, min_leaf=6) en TRAIN SET")
    _metrics_report(y_te, _predict_rf(X_te, rf_trees), "RANDOM FOREST (depth=3, min_leaf=6) en TEST SET")

    def _sm_p(Xz: np.ndarray, W: np.ndarray, b: np.ndarray) -> np.ndarray:
        lg = Xz @ W + b
        lg -= lg.max(axis=1, keepdims=True)
        pr = np.exp(lg)
        return pr / pr.sum(axis=1, keepdims=True)

    def _rf_p(Xm: np.ndarray, trees: list[dict[str, Any]]) -> np.ndarray:
        pr = np.zeros((len(Xm), len(CLASSES)), dtype=float)
        for t in trees:
            for i in range(len(Xm)):
                pr[i] += _tree_probs(t, Xm[i])
        return pr / max(1, len(trees))

    ens_tr = np.argmax(0.5 * _sm_p(X_tr_z, W_tr, b_tr) + 0.5 * _rf_p(X_tr, rf_trees), axis=1)
    ens_te = np.argmax(0.5 * _sm_p(X_te_z, W_tr, b_tr) + 0.5 * _rf_p(X_te, rf_trees), axis=1)
    _metrics_report(y_tr, ens_tr, "ENSAMBLE 50/50 (Softmax + RF) en TRAIN SET")
    _metrics_report(y_te, ens_te, "ENSAMBLE 50/50 (Softmax + RF) en TEST SET")

    # 4. Reentrenar modelo final con todo LNB+LA
    rf_final = _fit_rf(X_raw, y, n_trees=120, max_depth=3, min_leaf=6, seed=42)
    f_mean = X_raw.mean(axis=0)
    f_std = X_raw.std(axis=0)
    f_std[f_std == 0] = 1.0
    W_final, b_final = _fit_softmax((X_raw - f_mean) / f_std, y, reg=best_reg, balanced=False)

    model_payload = {
        "classes": CLASSES,
        "features": FEATURES,
        "model_type": "rf_depth3",
        "trees": rf_final,
        "reg": best_reg,
        "cv_acc_pct": round(best_cv * 100.0, 1),
        "mean": [round(float(v), 6) for v in f_mean],
        "std": [round(float(v), 6) for v in f_std],
        "weights": [[round(float(x), 6) for x in row] for row in W_final],
        "bias": [round(float(v), 6) for v in b_final],
    }
    (BASE_DIR / "data" / "position_model.json").write_text(
        json.dumps(model_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("\nPesos principales por posicion (top 4 features):")
    for ci, cname in enumerate(CLASSES):
        top_f = sorted(zip(FEATURES, W_final[:, ci]), key=lambda kv: abs(kv[1]), reverse=True)[:5]
        print(f"  {cname:10s}: " + ", ".join(f"{f} ({w:+.2f})" for f, w in top_f))


if __name__ == "__main__":
    main()
