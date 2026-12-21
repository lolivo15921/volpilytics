# Liga Federal Analytics Backend (20 Equipos)

Infraestructura backend para recolectar, procesar y servir estadísticas avanzadas estilo NBA de **El Talar** y 19 equipos de **La Liga Federal**.

## Estructura
- `sql/001_schema.sql`: Esquema completo en Postgres/Supabase (tablas, índices, RLS y vistas analíticas para Four Factors, Scouting y Quintetos).
- `src/config.py`: Lista de los 20 equipos monitoreados y configuración general.
- `src/scraper.py`: Extractor oficial sobre `argentina.basketball/liga-federal` (Fixture, Box Score y Play-by-Play).
- `src/analytics.py`: Motor NBA (`Possessions`, `Pace`, `ORtg`, `DRtg`, `Net Rating`, `eFG%`, `TS%`, `USG%`, `AST%`, `TOV%`, `ORB%`, `DRB%`, `Game Score`, `On/Off` e Informes Pre-Partido).
- `src/db.py`: Cliente de Supabase con respaldo automático en `data/` si aún no configuraste `.env`.
- `src/sync_daily.py`: Pipeline diario (ingesta incremental + disparador de informe pre-partido 48h antes).
- `.github/workflows/daily_sync.yml`: Cron automático diario en GitHub Actions.

## Puesta en marcha rápida
```powershell
cd liga_federal
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
python -m src.sync_daily
```
