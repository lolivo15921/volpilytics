"""Capa de persistencia en Supabase con respaldo local en JSON."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from src.config import DATA_DIR, SUPABASE_SERVICE_KEY, SUPABASE_URL


class StorageClient:
    """Abstrae la escritura hacia Supabase o almacenamiento local si aún no hay .env."""

    def __init__(self) -> None:
        self.enabled = bool(SUPABASE_URL and SUPABASE_SERVICE_KEY)
        self._client = None
        if self.enabled:
            from supabase import create_client
            self._client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
        DATA_DIR.mkdir(parents=True, exist_ok=True)

    def upsert(self, table: str, rows: list[dict[str, Any]], on_conflict: str | None = None) -> None:
        if not rows:
            return
        if self._client is not None:
            query = self._client.table(table).upsert(rows, on_conflict=on_conflict) if on_conflict else self._client.table(table).upsert(rows)
            query.execute()
            return

        # Modo local de desarrollo: guarda snapshot JSON en data/
        out_path: Path = DATA_DIR / f"{table}.json"
        out_path.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")

    def get_ingested_game_ids(self) -> set[str]:
        if self._client is not None:
            res = self._client.table("games").select("id").eq("is_ingested", True).execute()
            return {row["id"] for row in (res.data or [])}
        cache_path = DATA_DIR / "ingested_games.json"
        if cache_path.exists():
            return set(json.loads(cache_path.read_text(encoding="utf-8")))
        return set()
