"""Configuración centralizada para el pipeline de Liga Federal (20 equipos)."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
REPORTS_DIR = BASE_DIR / "reports"

load_dotenv(BASE_DIR / ".env")

BASE_URL = "https://argentina.basketball"
FIXTURE_URL = f"{BASE_URL}/liga-federal/fixture"
TEAM_STATS_URL = f"{BASE_URL}/liga-federal/comparativa-equipos"
PLAYER_STATS_URL = f"{BASE_URL}/liga-federal/comparativa-jugadores"

DEFAULT_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
}


@dataclass(frozen=True)
class TrackedTeam:
    """Representa un equipo monitoreado (El Talar + 19 rivales)."""
    name: str
    team_id: int | None = None
    is_client: bool = False


# Lista editable de los 20 equipos a monitorear (ej. Conferencia Metropolitana + rivales clave).
# Cuando arranque la temporada 2027, solo ajustás los nombres/IDs de los 19 rivales de tu zona.
TRACKED_TEAMS: list[TrackedTeam] = [
    TrackedTeam(name="EL TALAR", is_client=True),
    TrackedTeam(name="RIVER", team_id=94687),
    TrackedTeam(name="CAZA Y PESCA", team_id=94568),
    TrackedTeam(name="PTE. DERQUI", team_id=94542),
    TrackedTeam(name="SP. PILAR", team_id=94641),
    TrackedTeam(name="PINOCHO", team_id=94659),
    TrackedTeam(name="SP. ESCOBAR", team_id=94536),
    TrackedTeam(name="TRES DE FEBRERO", team_id=94689),
    TrackedTeam(name="ESTUDIANTIL PORTEÑO", team_id=94377),
    TrackedTeam(name="GEVP", team_id=94881),
    TrackedTeam(name="GIMNASIA (ITUZAINGO)", team_id=94876),
    TrackedTeam(name="INDEPENDIENTE (AVELLANEDA)", team_id=94593),
    TrackedTeam(name="CASA (PADUA)", team_id=95499),
    TrackedTeam(name="LOS INDIOS (MORENO)", team_id=94514),
    TrackedTeam(name="NAUTICO HACOAJ", team_id=95033),
    TrackedTeam(name="ATENAS (LA PLATA)", team_id=95300),
    TrackedTeam(name="ESTUDIANTES (LA PLATA)", team_id=95252),
    TrackedTeam(name="SAN FERNANDO", team_id=96206),
    TrackedTeam(name="SAN ANDRES", team_id=95598),
    TrackedTeam(name="MIDLAND", team_id=95073),
]

TRACKED_TEAM_NAMES: set[str] = {t.name.upper() for t in TRACKED_TEAMS}

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_SERVICE_KEY = os.getenv("SUPABASE_SERVICE_KEY", "")
SEASON_NAME = os.getenv("SEASON_NAME", "Liga Federal 2026")
PREMATCH_HOURS_AHEAD = int(os.getenv("PREMATCH_HOURS_AHEAD", "48"))

# Configuración centralizada por torneo: evita mezclar temporadas y elimina fechas hardcodeadas.
# Al abrir una nueva campaña, solo se actualiza este bloque (o las variables de entorno).
LEAGUE_SEASON_CONFIG: dict[str, dict[str, Any]] = {
    "lnb": {
        "season_start": os.getenv("LNB_SEASON_START", "2026-09-01"),
        "season_end": os.getenv("LNB_SEASON_END", "2027-07-31"),
        "playoff_start": os.getenv("LNB_PLAYOFF_START", "2027-05-01"),
        "season_label": os.getenv("LNB_SEASON_LABEL", "Temporada 2026/27"),
    },
    "argentina": {
        "season_start": os.getenv("LA_SEASON_START", "2026-09-01"),
        "season_end": os.getenv("LA_SEASON_END", "2027-07-31"),
        "playoff_start": os.getenv("LA_PLAYOFF_START", "2027-05-01"),
        "season_label": os.getenv("LA_SEASON_LABEL", "Temporada 2026/27"),
    },
    "desarrollo": {
        "season_start": os.getenv("LDD_SEASON_START", "2026-09-01"),
        "season_end": os.getenv("LDD_SEASON_END", "2027-07-31"),
        "playoff_start": os.getenv("LDD_PLAYOFF_START", "2027-05-01"),
        "season_label": os.getenv("LDD_SEASON_LABEL", "Temporada 2026/27"),
    },
    "federal": {
        "season_start": os.getenv("FEDERAL_SEASON_START", "2026-01-15"),
        "season_end": os.getenv("FEDERAL_SEASON_END", "2026-12-31"),
        "playoff_start": os.getenv("FEDERAL_PLAYOFF_START", "2026-06-01"),
        "season_label": os.getenv("FEDERAL_SEASON_LABEL", "Temporada 2026"),
        "comp_cat_id": int(os.getenv("FEDERAL_COMP_CAT_ID", "5117")),
        "fase_id": int(os.getenv("FEDERAL_FASE_ID", "18129")),
    },
}
