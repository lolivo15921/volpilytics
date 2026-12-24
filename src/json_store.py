"""Utilidades compartidas para persistencia y merge incremental en JSON."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Callable


def load_json(path: Path, default: Any) -> Any:
    """Carga un archivo JSON si existe; si no, devuelve `default`."""
    if not path.exists():
        return default
    text = path.read_text(encoding="utf-8").strip()
    if not text:
        return default
    return json.loads(text)


def save_json(path: Path, data: Any, compact: bool = True) -> None:
    """Escribe un archivo JSON (compacto por defecto para reducir ~37% el tamaño en disco y Git)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if compact:
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    else:
        payload = json.dumps(data, ensure_ascii=False, indent=2)
    path.write_text(payload, encoding="utf-8")


def merge_rows(
    existing: list[dict[str, Any]],
    new_rows: list[dict[str, Any]],
    key_fn: Callable[[dict[str, Any]], Any],
) -> list[dict[str, Any]]:
    """Combina `new_rows` sobre `existing` preservando filas históricas por clave."""
    if not new_rows:
        return list(existing)
    merged: dict[Any, dict[str, Any]] = {}
    for row in existing:
        merged[key_fn(row)] = row
    for row in new_rows:
        merged[key_fn(row)] = row
    return list(merged.values())


def merge_by_game_id(
    existing: list[dict[str, Any]],
    new_rows: list[dict[str, Any]],
    replaced_game_ids: set[str],
) -> list[dict[str, Any]]:
    """Reemplaza solo los registros de `replaced_game_ids` y conserva el resto."""
    if not replaced_game_ids and not new_rows:
        return list(existing)
    kept = [r for r in existing if str(r.get("game_id", "")) not in replaced_game_ids]
    kept.extend(new_rows)
    return kept


def next_prefixed_id(existing_ids: list[str], prefix: str) -> Callable[[], str]:
    """Devuelve un generador de IDs `<prefix>_0001` que continúa desde el máximo actual."""
    max_num = 0
    pattern = re.compile(rf"^{re.escape(prefix)}_(\d+)$")
    for gid in existing_ids:
        m = pattern.match(str(gid))
        if m:
            max_num = max(max_num, int(m.group(1)))
    counter = max_num

    def _next() -> str:
        nonlocal counter
        counter += 1
        return f"{prefix}_{counter:04d}"

    return _next
