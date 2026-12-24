"""Entrena, valida (5x5 Stratified CV + Leave-One-League-Out transfer) y exporta el clasificador v2 de posiciones.

Incluye:
- Matching limpio con /Roster de Latinbasket en las 4 ligas (LNB, LA, LDD, Federal) + alturas + propagación por player_id.
- Dos cabezas en data/position_model.json (100% puro NumPy):
    1) stats_head: Softmax L2 + Bagged Regularized MLP + Multiclass GBDT (solo estadísticas + contexto de quintetos).
    2) height_head: mismo ensamble sumando height_cm para Nivel 2 (etiquetas parciales G/F o jugadores con altura).
"""

from __future__ import annotations

from collections import Counter, defaultdict
import json
import math
import os
from pathlib import Path
from typing import Any

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import numpy as np

from src.config import BASE_DIR
from src.position_features import (
    CLASSES,
    CLASS_IDX,
    HEIGHT_FEATURES,
    STATS_CORE_FEATURES,
    STATS_FEATURES,
    build_lb_index,
    build_player_position_features,
    match_player_to_latinbasket,
)

LEAGUE_DIRS: list[tuple[str, str, str]] = [
    ("data_lnb", "lnb", "team_deep_metrics.json"),
    ("data_la", "la", "team_deep_metrics.json"),
    ("data_ldd", "ldd", "team_deep_metrics.json"),
    ("data", "fed", "pbp_deep_metrics.json"),
]

# Features originales (aproximadas) para medir ganancia real apples-to-apples sobre las mismas etiquetas limpias
LEGACY_16_PROXY = [
    "ast_pct", "ast_40_s", "reb_40_s", "orb_pct", "drb_pct", "blk_40_s", "stl_40_s",
    "tov_pct", "usg_pct", "fg3_rate_s", "ftr_s",
    "shot_freq_rim", "shot_freq_paint", "shot_freq_mid", "shot_freq_c3", "shot_freq_perim",
]


def _softmax_mat(logits: np.ndarray) -> np.ndarray:
    z = logits - logits.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / np.maximum(1e-12, e.sum(axis=1, keepdims=True))


def _log_loss(y: np.ndarray, probs: np.ndarray) -> float:
    p = np.clip(probs[np.arange(len(y)), y], 1e-9, 1.0)
    return float(-np.mean(np.log(p)))


def _macro_f1(y: np.ndarray, pred: np.ndarray) -> float:
    f1s = []
    for c in range(len(CLASSES)):
        tp = int(((y == c) & (pred == c)).sum())
        fp = int(((y != c) & (pred == c)).sum())
        fn = int(((y == c) & (pred != c)).sum())
        f1s.append(2.0 * tp / max(1, 2 * tp + fp + fn))
    return sum(f1s) / len(CLASSES)


def _calibrate_temp(y: np.ndarray, probs: np.ndarray) -> float:
    """Ajusta temperatura T sobre log-probabilidades OOF para minimizar Log-Loss."""
    log_p = np.log(np.clip(probs, 1e-9, 1.0))
    best_t, best_ll = 1.0, 1e9
    for t in np.linspace(0.5, 2.2, 35):
        pr = _softmax_mat(log_p / t)
        ll = _log_loss(y, pr)
        if ll < best_ll:
            best_ll = ll
            best_t = float(t)
    return round(best_t, 3)


# ---------- 1) SOFTMAX L2 ----------

def fit_softmax(
    Xz: np.ndarray,
    y: np.ndarray,
    reg: float = 0.25,
    sw: np.ndarray | None = None,
    steps: int = 350,
    lr: float = 0.45,
) -> tuple[np.ndarray, np.ndarray]:
    n, d = Xz.shape
    k = len(CLASSES)
    W = np.zeros((d, k), dtype=float)
    b = np.zeros(k, dtype=float)
    vW = np.zeros_like(W)
    vb = np.zeros_like(b)
    Y = np.eye(k)[y]
    w_col = np.ones((n, 1), dtype=float) if sw is None else (sw / np.maximum(1e-9, sw.mean()))[:, None]
    for _ in range(steps):
        pr = _softmax_mat(Xz @ W + b)
        diff = ((pr - Y) * w_col) / n
        gW = Xz.T @ diff + reg * W
        gb = diff.sum(axis=0)
        vW = 0.85 * vW - lr * gW
        vb = 0.85 * vb - lr * gb
        W += vW
        b += vb
    return W, b


def predict_softmax_probs(Xz: np.ndarray, W: np.ndarray, b: np.ndarray, temp: float = 1.0) -> np.ndarray:
    return _softmax_mat((Xz @ W + b) / max(0.1, temp))


# ---------- 2) BAGGED REGULARIZED MLP (1 HIDDEN LAYER TANH, PURO NUMPY) ----------

def _fit_single_mlp(
    Xz: np.ndarray,
    y: np.ndarray,
    sw: np.ndarray,
    hidden: int = 12,
    reg: float = 0.08,
    steps: int = 200,
    lr: float = 0.14,
    seed: int = 42,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    n, d = Xz.shape
    k = len(CLASSES)
    # Bootstrap estratificado + pequeño jitter estático inicial para regularización rápida
    boot_idx = []
    for c in range(k):
        ci = np.where(y == c)[0]
        if len(ci):
            boot_idx.extend(rng.choice(ci, size=len(ci), replace=True).tolist())
    bi = np.array(boot_idx, dtype=int)
    Xb = Xz[bi] + rng.normal(0.0, 0.05, size=(len(bi), d))
    yb = y[bi]
    wb = (sw[bi] / np.maximum(1e-9, sw[bi].mean()))[:, None]
    Yb = np.eye(k)[yb]
    nb = len(yb)

    W1 = rng.normal(0.0, math.sqrt(1.0 / d), size=(d, hidden))
    b1 = np.zeros(hidden, dtype=float)
    W2 = rng.normal(0.0, math.sqrt(1.0 / hidden), size=(hidden, k))
    b2 = np.zeros(k, dtype=float)

    # Adam ligero
    mW1 = np.zeros_like(W1); vW1 = np.zeros_like(W1)
    mb1 = np.zeros_like(b1); vb1 = np.zeros_like(b1)
    mW2 = np.zeros_like(W2); vW2 = np.zeros_like(W2)
    mb2 = np.zeros_like(b2); vb2 = np.zeros_like(b2)
    beta1, beta2, eps = 0.9, 0.999, 1e-8

    for t in range(1, steps + 1):
        H = np.tanh(Xb @ W1 + b1)
        pr = _softmax_mat(H @ W2 + b2)
        d_out = ((pr - Yb) * wb) / nb

        gW2 = H.T @ d_out + reg * W2
        gb2 = d_out.sum(axis=0)
        dH = (d_out @ W2.T) * (1.0 - H * H)
        gW1 = Xb.T @ dH + reg * W1
        gb1 = dH.sum(axis=0)

        lr_t = lr * (0.5 * (1.0 + math.cos(math.pi * t / steps)))
        b1c = 1.0 - beta1 ** t
        b2c = 1.0 - beta2 ** t

        for P, g, m, v in ((W1, gW1, mW1, vW1), (b1, gb1, mb1, vb1), (W2, gW2, mW2, vW2), (b2, gb2, mb2, vb2)):
            m *= beta1; m += (1.0 - beta1) * g
            v *= beta2; v += (1.0 - beta2) * (g * g)
            P -= lr_t * (m / b1c) / (np.sqrt(v / b2c) + eps)

    return {
        "W1": np.round(W1, 5).tolist(),
        "b1": np.round(b1, 5).tolist(),
        "W2": np.round(W2, 5).tolist(),
        "b2": np.round(b2, 5).tolist(),
    }


def fit_bagged_mlp(
    Xz: np.ndarray,
    y: np.ndarray,
    sw: np.ndarray,
    n_models: int = 8,
    hidden: int = 12,
    reg: float = 0.06,
    seed: int = 42,
) -> list[dict[str, Any]]:
    return [
        _fit_single_mlp(Xz, y, sw, hidden=hidden, reg=reg, seed=seed + i * 17)
        for i in range(n_models)
    ]


def predict_bagged_mlp_probs(Xz: np.ndarray, models: list[dict[str, Any]], temp: float = 1.0) -> np.ndarray:
    acc = np.zeros((len(Xz), len(CLASSES)), dtype=float)
    for m in models:
        W1 = np.array(m["W1"], dtype=float)
        b1 = np.array(m["b1"], dtype=float)
        W2 = np.array(m["W2"], dtype=float)
        b2 = np.array(m["b2"], dtype=float)
        H = np.tanh(Xz @ W1 + b1)
        acc += _softmax_mat((H @ W2 + b2) / max(0.1, temp))
    return acc / max(1, len(models))


# ---------- 3) MULTICLASS GBDT (REGRESSION TREES CON NEWTON LEAF + L2, PURO NUMPY) ----------

def _build_reg_tree(
    X: np.ndarray,
    g: np.ndarray,
    h: np.ndarray,
    depth: int,
    max_depth: int,
    min_leaf: int,
    l2_leaf: float,
    feat_idxs: np.ndarray,
    feat_thrs: list[np.ndarray],
) -> dict[str, Any]:
    sum_g = float(g.sum())
    sum_h = float(h.sum())
    leaf_val = -sum_g / (sum_h + l2_leaf)
    n_node = len(g)
    if depth >= max_depth or n_node < 2 * min_leaf:
        return {"leaf": True, "val": round(leaf_val, 5)}

    parent_score = (sum_g * sum_g) / (sum_h + l2_leaf)
    best_gain = 1e-5
    best_split = None

    for fi in feat_idxs:
        thrs = feat_thrs[int(fi)]
        if len(thrs) == 0:
            continue
        vals = X[:, fi]
        masks = vals[:, None] <= thrs[None, :]
        nl = masks.sum(axis=0)
        valid = (nl >= min_leaf) & ((n_node - nl) >= min_leaf)
        if not valid.any():
            continue
        m_v = masks[:, valid]
        gl = g @ m_v
        hl = h @ m_v
        gr = sum_g - gl
        hr = sum_h - hl
        gains = (gl * gl) / (hl + l2_leaf) + (gr * gr) / (hr + l2_leaf) - parent_score
        bi = int(np.argmax(gains))
        if gains[bi] > best_gain:
            best_gain = float(gains[bi])
            best_split = (int(fi), float(thrs[valid][bi]), m_v[:, bi])

    if best_split is None:
        return {"leaf": True, "val": round(leaf_val, 5)}
    fi, thr, left = best_split
    right = ~left
    return {
        "leaf": False,
        "f": fi,
        "thr": round(thr, 5),
        "l": _build_reg_tree(X[left], g[left], h[left], depth + 1, max_depth, min_leaf, l2_leaf, feat_idxs, feat_thrs),
        "r": _build_reg_tree(X[right], g[right], h[right], depth + 1, max_depth, min_leaf, l2_leaf, feat_idxs, feat_thrs),
    }


def _eval_reg_tree_batch(node: dict[str, Any], X: np.ndarray) -> np.ndarray:
    if node["leaf"]:
        return np.full(len(X), float(node["val"]), dtype=float)
    out = np.empty(len(X), dtype=float)
    mask = X[:, node["f"]] <= node["thr"]
    if mask.any():
        out[mask] = _eval_reg_tree_batch(node["l"], X[mask])
    if (~mask).any():
        out[~mask] = _eval_reg_tree_batch(node["r"], X[~mask])
    return out


def fit_gbdt(
    X: np.ndarray,
    y: np.ndarray,
    sw: np.ndarray,
    n_stages: int = 45,
    lr: float = 0.08,
    max_depth: int = 2,
    min_leaf: int = 8,
    l2_leaf: float = 4.0,
    subsample: float = 0.78,
    colsample: float = 0.65,
    seed: int = 42,
) -> dict[str, Any]:
    rng = np.random.default_rng(seed)
    n, d = X.shape
    k = len(CLASSES)
    w = sw / np.maximum(1e-9, sw.mean())
    Y = np.eye(k)[y]

    # Log-priors iniciales ponderados
    priors = np.array([max(1e-4, float(w[y == c].sum())) for c in range(k)], dtype=float)
    priors /= priors.sum()
    init_logits = np.log(priors)
    init_logits -= init_logits.mean()

    F = np.tile(init_logits, (n, 1))
    stages = []
    n_sub = max(20, int(round(n * subsample)))
    n_col = max(5, int(round(d * colsample)))
    feat_thrs = [np.unique(np.quantile(X[:, fi], np.linspace(0.1, 0.9, 11))) for fi in range(d)]

    for _ in range(n_stages):
        pr = _softmax_mat(F)
        sub_idx = rng.choice(n, size=n_sub, replace=False)
        Xs = X[sub_idx]
        ws = w[sub_idx]
        stage_trees = []
        for c in range(k):
            g = (pr[sub_idx, c] - Y[sub_idx, c]) * ws
            h = np.maximum(1e-4, pr[sub_idx, c] * (1.0 - pr[sub_idx, c])) * ws
            feat_idxs = rng.choice(d, size=n_col, replace=False)
            tree = _build_reg_tree(Xs, g, h, 0, max_depth, min_leaf, l2_leaf, feat_idxs, feat_thrs)
            stage_trees.append(tree)
            F[:, c] += lr * _eval_reg_tree_batch(tree, X)
        stages.append(stage_trees)

    return {
        "init_logits": np.round(init_logits, 5).tolist(),
        "lr": lr,
        "stages": stages,
    }


def predict_gbdt_probs(X: np.ndarray, gb: dict[str, Any], temp: float = 1.0) -> np.ndarray:
    logits = np.tile(np.array(gb["init_logits"], dtype=float), (len(X), 1))
    lr = float(gb["lr"])
    for stage in gb["stages"]:
        for c, tree in enumerate(stage):
            logits[:, c] += lr * _eval_reg_tree_batch(tree, X)
    return _softmax_mat(logits / max(0.1, temp))


# ---------- EVALUACIÓN Y REPORTES ----------

def _print_cm(y_true: np.ndarray, y_pred: np.ndarray, title: str) -> tuple[float, float]:
    acc = float((y_true == y_pred).mean()) * 100.0
    mf1 = _macro_f1(y_true, y_pred) * 100.0
    print(f"\n=== {title} | Acc: {acc:.2f}% ({int((y_true == y_pred).sum())}/{len(y_true)}) | Macro-F1: {mf1:.2f}% ===", flush=True)
    cm = np.zeros((3, 3), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    print(f"{'':10s} {'Base':>8s} {'Exterior':>10s} {'Interior':>10s}")
    for i, c in enumerate(CLASSES):
        tp = cm[i, i]
        prec = tp / max(1, cm[:, i].sum()) * 100.0
        rec = tp / max(1, cm[i, :].sum()) * 100.0
        f1 = 2 * prec * rec / max(1e-9, prec + rec)
        print(f"{c:10s} {cm[i,0]:8d} {cm[i,1]:10d} {cm[i,2]:10d}  | Prec {prec:5.1f}%  Rec {rec:5.1f}%  F1 {f1:5.1f}%")
    return acc, mf1


def _make_stratified_folds(y: np.ndarray, n_splits: int = 5, seed: int = 42) -> list[np.ndarray]:
    rng = np.random.default_rng(seed)
    folds: list[list[int]] = [[] for _ in range(n_splits)]
    for c in range(len(CLASSES)):
        idxs = np.where(y == c)[0]
        rng.shuffle(idxs)
        for ii, ix in enumerate(idxs):
            folds[ii % n_splits].append(int(ix))
    return [np.array(f, dtype=int) for f in folds]


def _run_cv_suite(
    X: np.ndarray,
    y: np.ndarray,
    sw: np.ndarray,
    label: str,
    n_repeats: int = 3,
    n_splits: int = 5,
    pseudo_ctx: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Corre CV estratificada repetida para Softmax L2, Bagged MLP, GBDT y encuentra mejor ensamble calibrado.

    Si se pasa `pseudo_ctx`, en cada fold entrena un Height-Teacher SOLO con el split de train del fold (cero leakage)
    y suma jugadores parciales ('G'/'F' con altura) de alta confianza (>=thr) para enriquecer el entrenamiento puro-stats.
    """
    # Precomputar pseudo-labels leak-free por (rep, fold) si corresponde
    fold_pseudo: dict[tuple[int, int], tuple[np.ndarray, np.ndarray, np.ndarray]] = {}
    if pseudo_ctx is not None:
        X_ht_all = pseudo_ctx["X_ht_all"]
        has_ht = pseudo_ctx["has_ht"]
        X_part = pseudo_ctx["X_part"]
        X_ht_part = pseudo_ctx["X_ht_part"]
        sw_part = pseudo_ctx["sw_part"]
        allowed_part = pseudo_ctx["allowed_part"]
        thr = float(pseudo_ctx.get("thr", 0.80))
        pw_scale = float(pseudo_ctx.get("pw_scale", 0.75))
        n_ps_list = []
        for rep in range(n_repeats):
            folds = _make_stratified_folds(y, n_splits=n_splits, seed=100 + rep)
            for fi in range(n_splits):
                tr = np.concatenate([folds[j] for j in range(n_splits) if j != fi])
                tr_ht = tr[has_ht[tr]]
                gb_t = fit_gbdt(X_ht_all[tr_ht], y[tr_ht], sw[tr_ht], n_stages=40, lr=0.08, max_depth=2, min_leaf=8, l2_leaf=4.0, seed=42 + rep * 17 + fi)
                p_raw = predict_gbdt_probs(X_ht_part, gb_t)
                px, py, pw = [], [], []
                for pi, al in enumerate(allowed_part):
                    mask = np.array([1.0 if c in al else 0.0 for c in CLASSES], dtype=float)
                    pm = p_raw[pi] * mask
                    if pm.sum() <= 1e-12:
                        continue
                    pm /= pm.sum()
                    bi = int(np.argmax(pm))
                    if pm[bi] >= thr:
                        px.append(X_part[pi])
                        py.append(bi)
                        pw.append(float(sw_part[pi]) * pw_scale * float(pm[bi]))
                n_ps_list.append(len(px))
                if px:
                    fold_pseudo[(rep, fi)] = (np.array(px, dtype=float), np.array(py, dtype=int), np.array(pw, dtype=float))
        print(f"  [Distillation] Height-Teacher agregó ~{np.mean(n_ps_list):.0f} pseudo-etiquetas G/F limpias por fold (thr={thr})", flush=True)

    # 1) Tuning rápido de reg para Softmax en rep=0
    f0 = _make_stratified_folds(y, n_splits=n_splits, seed=100)
    best_reg, best_ll_sm = 0.25, 1e9
    for reg in (0.08, 0.15, 0.25, 0.4, 0.7):
        oof = np.zeros((len(y), len(CLASSES)), dtype=float)
        for fi in range(n_splits):
            va = f0[fi]
            tr = np.concatenate([f0[j] for j in range(n_splits) if j != fi])
            Xtr, ytr, swtr = X[tr], y[tr], sw[tr]
            if (0, fi) in fold_pseudo:
                px, py, pw = fold_pseudo[(0, fi)]
                Xtr = np.vstack([Xtr, px]); ytr = np.concatenate([ytr, py]); swtr = np.concatenate([swtr, pw])
            m = Xtr.mean(axis=0); s = Xtr.std(axis=0); s[s == 0] = 1.0
            Xtr_z = np.clip((Xtr - m) / s, -6.0, 6.0)
            Xva_z = np.clip((X[va] - m) / s, -6.0, 6.0)
            W, b = fit_softmax(Xtr_z, ytr, reg=reg, sw=swtr)
            oof[va] = predict_softmax_probs(Xva_z, W, b)
        ll = _log_loss(y, oof)
        if ll < best_ll_sm:
            best_ll_sm = ll
            best_reg = reg

    # 2) Repeated Stratified CV para los 3 modelos
    oof_sm_all, oof_mlp_all, oof_gb_all = [], [], []
    for rep in range(n_repeats):
        folds = _make_stratified_folds(y, n_splits=n_splits, seed=100 + rep)
        oof_sm = np.zeros((len(y), len(CLASSES)), dtype=float)
        oof_mlp = np.zeros((len(y), len(CLASSES)), dtype=float)
        oof_gb = np.zeros((len(y), len(CLASSES)), dtype=float)
        for fi in range(n_splits):
            va = folds[fi]
            tr = np.concatenate([folds[j] for j in range(n_splits) if j != fi])
            Xtr, ytr, swtr = X[tr], y[tr], sw[tr]
            if (rep, fi) in fold_pseudo:
                px, py, pw = fold_pseudo[(rep, fi)]
                Xtr = np.vstack([Xtr, px]); ytr = np.concatenate([ytr, py]); swtr = np.concatenate([swtr, pw])
            m = Xtr.mean(axis=0); s = Xtr.std(axis=0); s[s == 0] = 1.0
            Xtr_z = np.clip((Xtr - m) / s, -6.0, 6.0)
            Xva_z = np.clip((X[va] - m) / s, -6.0, 6.0)

            W, b = fit_softmax(Xtr_z, ytr, reg=best_reg, sw=swtr)
            oof_sm[va] = predict_softmax_probs(Xva_z, W, b)

            mlps = fit_bagged_mlp(Xtr_z, ytr, swtr, n_models=5, hidden=12, reg=0.08, seed=42 + rep * 31 + fi)
            oof_mlp[va] = predict_bagged_mlp_probs(Xva_z, mlps)

            gb = fit_gbdt(Xtr, ytr, swtr, n_stages=42, lr=0.08, max_depth=2, min_leaf=8, l2_leaf=4.0, seed=42 + rep * 31 + fi)
            oof_gb[va] = predict_gbdt_probs(X[va], gb)

        oof_sm_all.append(oof_sm)
        oof_mlp_all.append(oof_mlp)
        oof_gb_all.append(oof_gb)

    y_rep = np.concatenate([y] * n_repeats)
    p_sm = np.vstack(oof_sm_all)
    p_mlp = np.vstack(oof_mlp_all)
    p_gb = np.vstack(oof_gb_all)

    # Calibración de temperatura por componente
    t_sm = _calibrate_temp(y_rep, p_sm)
    t_mlp = _calibrate_temp(y_rep, p_mlp)
    t_gb = _calibrate_temp(y_rep, p_gb)
    p_sm_c = _softmax_mat(np.log(np.clip(p_sm, 1e-9, 1.0)) / t_sm)
    p_mlp_c = _softmax_mat(np.log(np.clip(p_mlp, 1e-9, 1.0)) / t_mlp)
    p_gb_c = _softmax_mat(np.log(np.clip(p_gb, 1e-9, 1.0)) / t_gb)

    # Buscar mejores pesos de ensamble optimizando 0.5*Acc + 0.5*MacroF1 - 0.08*LogLoss
    best_blend = (0.34, 0.33, 0.33)
    best_obj = -1e9
    for w1 in np.linspace(0.0, 1.0, 11):
        for w2 in np.linspace(0.0, 1.0 - w1, int(round((1.0 - w1) * 10)) + 1):
            w3 = max(0.0, round(1.0 - w1 - w2, 2))
            if abs(w1 + w2 + w3 - 1.0) > 1e-6:
                continue
            pb = w1 * p_sm_c + w2 * p_mlp_c + w3 * p_gb_c
            pr = np.argmax(pb, axis=1)
            acc = float((pr == y_rep).mean())
            mf1 = _macro_f1(y_rep, pr)
            ll = _log_loss(y_rep, pb)
            obj = 0.5 * acc + 0.5 * mf1 - 0.08 * ll
            if obj > best_obj:
                best_obj = obj
                best_blend = (round(float(w1), 2), round(float(w2), 2), round(float(w3), 2))

    p_ens = best_blend[0] * p_sm_c + best_blend[1] * p_mlp_c + best_blend[2] * p_gb_c
    print(f"\n--- {label} ({n_repeats}x{n_splits} Repeated Stratified CV, n={len(y)}) ---", flush=True)
    for name, probs in (("Softmax L2", p_sm_c), ("Bagged MLP", p_mlp_c), ("Multiclass GBDT", p_gb_c), (f"ENSEMBLE {best_blend}", p_ens)):
        pr = np.argmax(probs, axis=1)
        print(
            f"  {name:28s} | Acc={float((pr==y_rep).mean())*100:5.2f}% | "
            f"MacroF1={_macro_f1(y_rep, pr)*100:5.2f}% | LogLoss={_log_loss(y_rep, probs):.4f}",
            flush=True,
        )

    # Reporte de matriz de confusión sobre rep=0
    p_ens_r0 = best_blend[0] * _softmax_mat(np.log(np.clip(oof_sm_all[0], 1e-9, 1.0)) / t_sm) \
        + best_blend[1] * _softmax_mat(np.log(np.clip(oof_mlp_all[0], 1e-9, 1.0)) / t_mlp) \
        + best_blend[2] * _softmax_mat(np.log(np.clip(oof_gb_all[0], 1e-9, 1.0)) / t_gb)
    _print_cm(y, np.argmax(p_ens_r0, axis=1), f"{label} · OOF Rep 0")

    return {
        "reg": best_reg,
        "temps": {"softmax": t_sm, "mlp": t_mlp, "gbdt": t_gb},
        "blend": {"softmax": best_blend[0], "mlp": best_blend[1], "gbdt": best_blend[2]},
        "oof_probs_r0": p_ens_r0,
        "cv_acc_pct": round(float((np.argmax(p_ens, axis=1) == y_rep).mean()) * 100.0, 2),
        "cv_macro_f1_pct": round(_macro_f1(y_rep, np.argmax(p_ens, axis=1)) * 100.0, 2),
        "cv_logloss": round(_log_loss(y_rep, p_ens), 4),
    }


def _train_final_head(X: np.ndarray, y: np.ndarray, sw: np.ndarray, feat_names: list[str], cv_cfg: dict[str, Any]) -> dict[str, Any]:
    mean = X.mean(axis=0)
    std = X.std(axis=0)
    std[std == 0] = 1.0
    Xz = np.clip((X - mean) / std, -6.0, 6.0)

    W, b = fit_softmax(Xz, y, reg=cv_cfg["reg"], sw=sw)
    mlps = fit_bagged_mlp(Xz, y, sw, n_models=10, hidden=12, reg=0.07, seed=42)
    gb = fit_gbdt(X, y, sw, n_stages=52, lr=0.08, max_depth=2, min_leaf=8, l2_leaf=4.0, seed=42)

    return {
        "features": list(feat_names),
        "mean": [round(float(v), 6) for v in mean],
        "std": [round(float(v), 6) for v in std],
        "blend": cv_cfg["blend"],
        "cv_acc_pct": cv_cfg["cv_acc_pct"],
        "cv_macro_f1_pct": cv_cfg["cv_macro_f1_pct"],
        "cv_logloss": cv_cfg["cv_logloss"],
        "n_train": int(len(y)),
        "softmax": {
            "reg": cv_cfg["reg"],
            "temp": cv_cfg["temps"]["softmax"],
            "weights": [[round(float(x), 6) for x in row] for row in W],
            "bias": [round(float(x), 6) for x in b],
        },
        "mlp": {
            "temp": cv_cfg["temps"]["mlp"],
            "models": mlps,
        },
        "gbdt": {
            "temp": cv_cfg["temps"]["gbdt"],
            **gb,
        },
    }


def main() -> None:
    # 1. Cargar pool completo de Latinbasket /Roster de las 4 ligas
    lb_all: list[dict[str, Any]] = []
    for dname, _, _ in LEAGUE_DIRS:
        p = BASE_DIR / dname / "latinbasket_positions.json"
        if p.exists():
            lb_all.extend(json.loads(p.read_text(encoding="utf-8")))
    lb_by_norm, lb_by_last = build_lb_index(lb_all)
    print(f"Pool Latinbasket /Roster: {len(lb_all)} registros ({len(lb_by_norm)} nombres únicos)", flush=True)

    # 2. Match inteligente en las 4 ligas + propagación global por player_id
    per_league_data: dict[str, tuple[Path, list[dict[str, Any]], dict[int, dict[str, Any]], dict[int, dict[str, float]]]] = {}
    global_pid_match: dict[int, dict[str, Any]] = {}
    prec_rank = {"exact": 3, "partial": 2, "none": 1}

    for dname, lg, deep_fn in LEAGUE_DIRS:
        ddir = BASE_DIR / dname
        players = json.loads((ddir / "players.json").read_text(encoding="utf-8"))
        teams = {int(t["id"]): t.get("name", "") for t in json.loads((ddir / "teams.json").read_text(encoding="utf-8"))}
        pgs = json.loads((ddir / "player_game_stats.json").read_text(encoding="utf-8"))
        shots = json.loads((ddir / "shots.json").read_text(encoding="utf-8"))
        stints = json.loads((ddir / "lineup_stints.json").read_text(encoding="utf-8"))
        deep = json.loads((ddir / deep_fn).read_text(encoding="utf-8")) if (ddir / deep_fn).exists() else []

        feats = build_player_position_features(pgs, shots=shots, stints=stints, deep_metrics=deep, min_seconds=0.0)
        matched_map: dict[int, dict[str, Any]] = {}
        for p in players:
            pid = int(p["id"])
            tname = teams.get(int(p.get("team_id") or 0), "")
            m = match_player_to_latinbasket(
                p.get("full_name", ""),
                tname,
                lg,
                str(p.get("jersey_number") or ""),
                lb_all,
                lb_by_norm,
                lb_by_last,
            )
            if m:
                entry = {
                    "position_group": m.get("position_group"),
                    "allowed_groups": m.get("allowed_groups"),
                    "pos_precision": m.get("pos_precision", "none"),
                    "pos_raw": m.get("pos_raw", ""),
                    "height_cm": m.get("height_cm"),
                    "age": m.get("age"),
                    "norm_name": m.get("norm_name", ""),
                    "lb_name": m.get("name", ""),
                }
                matched_map[pid] = entry
                prev = global_pid_match.get(pid)
                if prev is None or (
                    prec_rank.get(entry["pos_precision"], 0),
                    1 if entry["height_cm"] else 0,
                ) > (
                    prec_rank.get(prev["pos_precision"], 0),
                    1 if prev["height_cm"] else 0,
                ):
                    global_pid_match[pid] = entry
        per_league_data[lg] = (ddir, players, matched_map, feats)

    # Propagar por player_id idéntico entre ligas y guardar positions_matched.json enriquecido
    raw_exact_rows: list[dict[str, Any]] = []
    raw_partial_rows: list[dict[str, Any]] = []
    for dname, lg, _ in LEAGUE_DIRS:
        ddir, players, matched_map, feats = per_league_data[lg]
        prop = 0
        for p in players:
            pid = int(p["id"])
            if pid not in matched_map and pid in global_pid_match:
                matched_map[pid] = dict(global_pid_match[pid])
                prop += 1

        out_json = {str(pid): info for pid, info in sorted(matched_map.items())}
        (ddir / "positions_matched.json").write_text(
            json.dumps(out_json, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        act_pids = set(feats.keys())
        m_act = {pid: matched_map[pid] for pid in act_pids if pid in matched_map}
        c_prec = Counter(v["pos_precision"] for v in m_act.values())
        n_ht = sum(1 for v in m_act.values() if v.get("height_cm"))
        print(
            f"[{lg.upper():3s}] activos={len(act_pids):4d} | match={len(m_act):3d} ({len(m_act)/max(1,len(act_pids))*100:5.1f}%) "
            f"[exact={c_prec['exact']}, partial_GF={c_prec['partial']}, ht_only={c_prec['none']}, altura={n_ht}] (prop_id=+{prop})",
            flush=True,
        )

        p_names = {int(p["id"]): p.get("full_name", "") for p in players}
        for pid, info in matched_map.items():
            if pid not in feats or feats[pid]["_minutes"] < 30.0:
                continue
            row = dict(feats[pid])
            row["pos_raw"] = info.get("pos_raw", "")
            row["height_cm"] = info.get("height_cm")
            row["allowed_groups"] = info.get("allowed_groups")
            row["league"] = lg
            row["norm_key"] = info.get("norm_name") or f"pid_{pid}"
            row["full_name"] = p_names.get(pid, f"#{pid}")
            if info.get("pos_precision") == "exact" and info.get("position_group") in CLASSES:
                row["y_true"] = info["position_group"]
                raw_exact_rows.append(row)
            elif info.get("pos_precision") == "partial" and info.get("height_cm") and info.get("allowed_groups"):
                raw_partial_rows.append(row)

    # 3. Deduplicar por norm_key (conservando la liga con más minutos por jugador para evitar leakage)
    by_key: dict[str, dict[str, Any]] = {}
    for r in raw_exact_rows:
        k = r["norm_key"]
        if k not in by_key or r["_minutes"] > by_key[k]["_minutes"]:
            by_key[k] = r
    clean_rows = list(by_key.values())

    part_by_key: dict[str, dict[str, Any]] = {}
    for r in raw_partial_rows:
        k = r["norm_key"]
        if k in by_key:
            continue
        if k not in part_by_key or r["_minutes"] > part_by_key[k]["_minutes"]:
            part_by_key[k] = r
    partial_rows = list(part_by_key.values())

    print(
        f"\nDataset LIMPIO (solo etiquetas exactas >=30m, deduplicado): {len(clean_rows)} jugadores únicos "
        f"(+ {len(partial_rows)} parciales G/F con altura para destilación) | "
        f"Ligas: {dict(Counter(r['league'] for r in clean_rows))} | "
        f"Clases: {dict(Counter(r['y_true'] for r in clean_rows))}",
        flush=True,
    )

    X_stats = np.array([[r[f] for f in STATS_CORE_FEATURES] for r in clean_rows], dtype=float)
    y_all = np.array([CLASS_IDX[r["y_true"]] for r in clean_rows], dtype=int)
    sw_all = np.sqrt(np.clip(np.array([r["_minutes"] for r in clean_rows], dtype=float), 30.0, 500.0))

    has_ht_all = np.array([r.get("height_cm") is not None and 155 <= int(r["height_cm"]) <= 235 for r in clean_rows], dtype=bool)
    X_ht_full = np.array([[r[f] if f != "height_cm" else float(r.get("height_cm") or 194.0) for f in HEIGHT_FEATURES] for r in clean_rows], dtype=float)
    X_part_stats = np.array([[r[f] for f in STATS_CORE_FEATURES] for r in partial_rows], dtype=float)
    X_part_ht = np.array([[r[f] if f != "height_cm" else float(r["height_cm"]) for f in HEIGHT_FEATURES] for r in partial_rows], dtype=float)
    sw_part = np.sqrt(np.clip(np.array([r["_minutes"] for r in partial_rows], dtype=float), 30.0, 500.0))
    pseudo_ctx = {
        "X_ht_all": X_ht_full,
        "has_ht": has_ht_all,
        "X_part": X_part_stats,
        "X_ht_part": X_part_ht,
        "sw_part": sw_part,
        "allowed_part": [r["allowed_groups"] for r in partial_rows],
        "thr": 0.80,
        "pw_scale": 0.75,
    }

    # 4. Comparación apples-to-apples contra 16 features viejas
    X_leg = np.array([[r[f] for f in LEGACY_16_PROXY] for r in clean_rows], dtype=float)
    folds_cmp = _make_stratified_folds(y_all, n_splits=5, seed=100)
    oof_leg = np.zeros((len(y_all), len(CLASSES)), dtype=float)
    for fi in range(5):
        va = folds_cmp[fi]
        tr = np.concatenate([folds_cmp[j] for j in range(5) if j != fi])
        m = X_leg[tr].mean(axis=0); s = X_leg[tr].std(axis=0); s[s == 0] = 1.0
        W, b = fit_softmax((X_leg[tr] - m) / s, y_all[tr], reg=0.25, sw=sw_all[tr])
        oof_leg[va] = predict_softmax_probs((X_leg[va] - m) / s, W, b)
    _print_cm(y_all, np.argmax(oof_leg, axis=1), "REFERENCIA: 16 features viejas (Softmax) sobre etiquetas limpias")

    # 5. CV completo del modelo STATS_HEAD (31 features ortogonales + Height-Teacher Distillation)
    cv_stats = _run_cv_suite(
        X_stats, y_all, sw_all,
        f"STATS_HEAD (Ortogonal {len(STATS_CORE_FEATURES)} feat + Height-Teacher Distillation)",
        pseudo_ctx=pseudo_ctx,
    )

    # Auditar outliers groseros de etiquetas externas
    oof_r0 = cv_stats["oof_probs_r0"]
    outliers = []
    for i, r in enumerate(clean_rows):
        real_i = y_all[i]
        pred_i = int(np.argmax(oof_r0[i]))
        if r["_minutes"] >= 100.0 and oof_r0[i, real_i] < 0.025 and oof_r0[i, pred_i] >= 0.92:
            outliers.append((i, r, CLASSES[real_i], CLASSES[pred_i], float(oof_r0[i, pred_i])))
    print(f"\nOutliers extremos detectados en etiquetas Latinbasket (n={len(outliers)}):")
    for _, r, rc, pc, conf in outliers:
        print(
            f"  [OUTLIER] {r['full_name']:28s} ({r['league'].upper()}, {r['pos_raw']}, {r['height_cm']}cm, {r['_minutes']:.0f}m) | "
            f"LB={rc} vs ML={pc} ({conf*100:.1f}%) | AST%={r['ast_pct']:.1f} REB40={r['reb_40_s']:.1f} 3PR={r['fg3_rate_s']:.1f}"
        )

    outlier_idxs = {i for i, *_ in outliers}
    keep_mask = np.array([i not in outlier_idxs for i in range(len(clean_rows))], dtype=bool)
    clean_rows_f = [r for i, r in enumerate(clean_rows) if keep_mask[i]]
    X_stats_f = X_stats[keep_mask]
    y_f = y_all[keep_mask]
    sw_f = sw_all[keep_mask]
    X_ht_full_f = X_ht_full[keep_mask]
    has_ht_f = has_ht_all[keep_mask]

    # 6. Leave-One-League-Out (Transferencia real a Federal y LDD nunca vistos, usando también Distillation leak-free!)
    print("\n=== Transferencia Leave-One-League-Out (Entrena en 3 ligas -> Evalúa en la 4ta nunca vista) ===", flush=True)
    for target_lg in ("fed", "ldd", "la", "lnb"):
        tr_m = np.array([r["league"] != target_lg for r in clean_rows_f], dtype=bool)
        te_m = ~tr_m
        if te_m.sum() < 10:
            continue
        # Teacher entrenado SOLO en las otras 3 ligas -> pseudo-etiqueta parciales G/F de esas otras 3 ligas
        tr_ht_m = tr_m & has_ht_f
        gb_t = fit_gbdt(X_ht_full_f[tr_ht_m], y_f[tr_ht_m], sw_f[tr_ht_m], n_stages=40, lr=0.08, max_depth=2, min_leaf=8, l2_leaf=4.0, seed=42)
        part_ok_idx = [pi for pi, pr_row in enumerate(partial_rows) if pr_row["league"] != target_lg]
        Xtr_u, ytr_u, swtr_u = X_stats_f[tr_m], y_f[tr_m], sw_f[tr_m]
        if part_ok_idx:
            p_raw = predict_gbdt_probs(X_part_ht[part_ok_idx], gb_t)
            px, py, pw = [], [], []
            for local_i, pi in enumerate(part_ok_idx):
                mask = np.array([1.0 if c in partial_rows[pi]["allowed_groups"] else 0.0 for c in CLASSES])
                pm = p_raw[local_i] * mask
                if pm.sum() <= 1e-12:
                    continue
                pm /= pm.sum()
                bi = int(np.argmax(pm))
                if pm[bi] >= 0.80:
                    px.append(X_part_stats[pi]); py.append(bi); pw.append(float(sw_part[pi]) * 0.75 * float(pm[bi]))
            if px:
                Xtr_u = np.vstack([Xtr_u, np.array(px)])
                ytr_u = np.concatenate([ytr_u, np.array(py, dtype=int)])
                swtr_u = np.concatenate([swtr_u, np.array(pw, dtype=float)])

        m = Xtr_u.mean(axis=0); s = Xtr_u.std(axis=0); s[s == 0] = 1.0
        Xtr_z = np.clip((Xtr_u - m) / s, -6.0, 6.0)
        Xte_z = np.clip((X_stats_f[te_m] - m) / s, -6.0, 6.0)
        W, b = fit_softmax(Xtr_z, ytr_u, reg=cv_stats["reg"], sw=swtr_u)
        mlps = fit_bagged_mlp(Xtr_z, ytr_u, swtr_u, n_models=6, hidden=12, reg=0.08, seed=42)
        gb = fit_gbdt(Xtr_u, ytr_u, swtr_u, n_stages=42, lr=0.08, max_depth=2, min_leaf=8, l2_leaf=4.0, seed=42)
        bl = cv_stats["blend"]
        ts = cv_stats["temps"]
        p_te = (
            bl["softmax"] * predict_softmax_probs(Xte_z, W, b, ts["softmax"])
            + bl["mlp"] * predict_bagged_mlp_probs(Xte_z, mlps, ts["mlp"])
            + bl["gbdt"] * predict_gbdt_probs(X_stats_f[te_m], gb, ts["gbdt"])
        )
        pr_te = np.argmax(p_te, axis=1)
        acc = float((pr_te == y_f[te_m]).mean()) * 100.0
        mf1 = _macro_f1(y_f[te_m], pr_te) * 100.0
        print(f"  Transfer -> {target_lg.upper():3s} (n={int(te_m.sum()):3d}): Acc={acc:5.2f}% | MacroF1={mf1:5.2f}%", flush=True)

    # 7. Entrenar y validar HEIGHT_HEAD (Nivel 2: 31 feat + height_cm)
    ht_rows = [r for r in clean_rows_f if r.get("height_cm") is not None and 155 <= int(r["height_cm"]) <= 235]
    X_ht = np.array([[r[f] for f in HEIGHT_FEATURES] for r in ht_rows], dtype=float)
    y_ht = np.array([CLASS_IDX[r["y_true"]] for r in ht_rows], dtype=int)
    sw_ht = np.sqrt(np.clip(np.array([r["_minutes"] for r in ht_rows], dtype=float), 30.0, 500.0))
    cv_ht = _run_cv_suite(X_ht, y_ht, sw_ht, f"HEIGHT_HEAD ({len(HEIGHT_FEATURES)} feat con Altura)")

    oof_ht_r0 = cv_ht["oof_probs_r0"]
    g_ok = g_tot = f_ok = f_tot = 0
    for i, r in enumerate(ht_rows):
        yi = y_ht[i]
        if yi in (0, 1):
            g_tot += 1
            if (0 if oof_ht_r0[i, 0] >= oof_ht_r0[i, 1] else 1) == yi:
                g_ok += 1
        if yi in (1, 2):
            f_tot += 1
            if (1 if oof_ht_r0[i, 1] >= oof_ht_r0[i, 2] else 2) == yi:
                f_ok += 1
    print(
        f"\nSimulación Nivel 2 con restricción parcial + altura:"
        f"\n  Guard 'G' (Base vs Exterior):       {g_ok}/{g_tot} ({g_ok/max(1,g_tot)*100:.1f}%)"
        f"\n  Forward 'F' (Exterior vs Interior): {f_ok}/{f_tot} ({f_ok/max(1,f_tot)*100:.1f}%)",
        flush=True,
    )

    # 8. Entrenar cabezas finales: primero height_head (sobre 100% exact con altura),
    # luego usar height_head para destilar los parciales G/F de alta confianza hacia stats_head final!
    height_head = _train_final_head(X_ht, y_ht, sw_ht, HEIGHT_FEATURES, cv_ht)

    X_st_final, y_st_final, sw_st_final = X_stats_f, y_f, sw_f
    n_distilled = 0
    if partial_rows:
        # Predecir probabilidades de los parciales con height_head final
        m_h = np.array(height_head["mean"], dtype=float)
        s_h = np.array(height_head["std"], dtype=float)
        Xph_z = np.clip((X_part_ht - m_h) / s_h, -6.0, 6.0)
        bl_h = height_head["blend"]
        p_ph = (
            bl_h["softmax"] * predict_softmax_probs(Xph_z, np.array(height_head["softmax"]["weights"]), np.array(height_head["softmax"]["bias"]), height_head["softmax"]["temp"])
            + bl_h["mlp"] * predict_bagged_mlp_probs(Xph_z, height_head["mlp"]["models"], height_head["mlp"]["temp"])
            + bl_h["gbdt"] * predict_gbdt_probs(X_part_ht, height_head["gbdt"], height_head["gbdt"]["temp"])
        )
        px, py, pw = [], [], []
        for pi, pr_row in enumerate(partial_rows):
            mask = np.array([1.0 if c in pr_row["allowed_groups"] else 0.0 for c in CLASSES])
            pm = p_ph[pi] * mask
            if pm.sum() <= 1e-12:
                continue
            pm /= pm.sum()
            bi = int(np.argmax(pm))
            if pm[bi] >= 0.80:
                px.append(X_part_stats[pi]); py.append(bi); pw.append(float(sw_part[pi]) * 0.75 * float(pm[bi]))
        if px:
            n_distilled = len(px)
            X_st_final = np.vstack([X_st_final, np.array(px)])
            y_st_final = np.concatenate([y_st_final, np.array(py, dtype=int)])
            sw_st_final = np.concatenate([sw_st_final, np.array(pw, dtype=float)])

    stats_head = _train_final_head(X_st_final, y_st_final, sw_st_final, STATS_CORE_FEATURES, cv_stats)
    stats_head["n_exact"] = int(len(y_f))
    stats_head["n_distilled_gf"] = int(n_distilled)

    payload = {
        "version": 2,
        "classes": CLASSES,
        "stats_head": stats_head,
        "height_head": height_head,
    }
    out_path = BASE_DIR / "data" / "position_model.json"
    out_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(
        f"\nModelo v2 exportado en {out_path} ({out_path.stat().st_size / 1024:.1f} KB) | "
        f"stats_head n={len(y_st_final)} ({len(y_f)} exact + {n_distilled} distilled) CV={cv_stats['cv_acc_pct']}% (F1 {cv_stats['cv_macro_f1_pct']}%) | "
        f"height_head n={len(y_ht)} CV={cv_ht['cv_acc_pct']}% (F1 {cv_ht['cv_macro_f1_pct']}%)",
        flush=True,
    )


if __name__ == "__main__":
    main()
