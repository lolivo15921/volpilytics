"""Punto de entrada para la ingesta de Liga de Desarrollo / Liga Próximo (delegado al motor unificado AdC)."""

from __future__ import annotations

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from src.ingest_adc import run_adc_ingest  # noqa: E402


def run_ldd_ingest() -> None:
    run_adc_ingest("desarrollo")


if __name__ == "__main__":
    run_ldd_ingest()
