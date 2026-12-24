"""Extractor de datos oficiales desde argentina.basketball/liga-federal."""

from __future__ import annotations

import hashlib
import json
import re
import time
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup

from src.config import BASE_URL, DEFAULT_HEADERS, FIXTURE_URL, LEAGUE_SEASON_CONFIG, TEAM_STATS_URL, TRACKED_TEAM_NAMES


@dataclass
class FixtureMatch:
    """Representa un partido del fixture oficial."""
    game_id: str
    home_team_id: int
    home_team_name: str
    away_team_id: int
    away_team_name: str
    home_score: int | None
    away_score: int | None
    game_date: str
    venue: str
    status: str
    match_url: str


def _extract_id_from_team_url(url: str) -> int | None:
    match = re.search(r"/liga-federal/equipo/(?:\d+/)?(\d+)/", url)
    return int(match.group(1)) if match else None


def _extract_game_id(url: str) -> str:
    match = re.search(r"/liga-federal/partido/([^/]+)/", url)
    return match.group(1) if match else url


def _parse_int(value: str | None, default: int = 0) -> int:
    if not value:
        return default
    cleaned = re.sub(r"[^\d-]", "", value.strip())
    return int(cleaned) if cleaned and cleaned not in ("-", "") else default


def _parse_made_att(value: str) -> tuple[int, int]:
    """Extrae (aciertos, intentos) de cadenas como '45 5/11' o '5/11'."""
    match = re.search(r"(\d+)\s*/\s*(\d+)", value)
    if not match:
        return 0, 0
    return int(match.group(1)), int(match.group(2))


def _parse_minutes_to_seconds(min_str: str) -> int:
    parts = [int(p) for p in re.findall(r"\d+", min_str)]
    if len(parts) >= 2:
        return parts[0] * 60 + parts[1]
    if len(parts) == 1:
        return parts[0] * 60
    return 0


def _parse_clock_seconds(clock_str: str) -> int:
    parts = [int(p) for p in re.findall(r"\d+", clock_str)]
    if len(parts) == 3:
        return parts[0] * 3600 + parts[1] * 60 + parts[2]
    if len(parts) == 2:
        return parts[0] * 60 + parts[1]
    return 0


class LigaFederalScraper:
    """Cliente HTTP con reintentos para extraer fixture y fichas de partidos."""

    def __init__(self, timeout: float = 25.0, delay_seconds: float = 0.5) -> None:
        self.client = httpx.Client(headers=DEFAULT_HEADERS, timeout=timeout, follow_redirects=True)
        self.delay_seconds = delay_seconds

    def close(self) -> None:
        self.client.close()

    def _get_soup(self, url: str, params: dict[str, Any] | None = None) -> BeautifulSoup:
        last_err: Exception | None = None
        for attempt in range(3):
            try:
                resp = self.client.get(url, params=params)
                resp.raise_for_status()
                time.sleep(self.delay_seconds)
                return BeautifulSoup(resp.text, "lxml")
            except Exception as exc:
                last_err = exc
                time.sleep(1.5 * (attempt + 1))
        raise RuntimeError(f"Error al descargar {url}: {last_err}")

    def fetch_fixture(
        self,
        fecha_ini: str | None = None,
        fecha_fin: str | None = None,
        comp_cat_id: int | None = None,
        only_tracked: bool = True,
    ) -> list[FixtureMatch]:
        """Extrae el fixture oficial vía endpoint CargarFixture respetando el rango de temporada configurado."""
        fed_cfg = LEAGUE_SEASON_CONFIG["federal"]
        fecha_ini = fecha_ini or str(fed_cfg["season_start"])
        fecha_fin = fecha_fin or str(fed_cfg["season_end"])
        comp_cat_id = int(comp_cat_id if comp_cat_id is not None else fed_cfg["comp_cat_id"])
        soup = self._get_soup(
            FIXTURE_URL,
            params={
                "handler": "CargarFixture",
                "compCatId": comp_cat_id,
                "fechaIni": fecha_ini,
                "fechaFin": fecha_fin,
            },
        )
        matches: list[FixtureMatch] = []

        for row in soup.select("tbody tr"):
            team_links = row.select("a[href*='/liga-federal/equipo/']")
            match_link = row.select_one("a[href*='/liga-federal/partido/']")
            if len(team_links) < 2 or not match_link:
                continue

            unique_teams: list[tuple[int, str]] = []
            seen_ids: set[int] = set()
            for a in team_links:
                tid = _extract_id_from_team_url(a.get("href", ""))
                tname = a.get_text(strip=True).upper()
                if tid and tname and tid not in seen_ids:
                    seen_ids.add(tid)
                    unique_teams.append((tid, tname))

            if len(unique_teams) < 2:
                continue

            home_id, home_name = unique_teams[0]
            away_id, away_name = unique_teams[1]

            if only_tracked and (home_name not in TRACKED_TEAM_NAMES and away_name not in TRACKED_TEAM_NAMES):
                continue

            cells = [c.get_text(" ", strip=True) for c in row.select("td")]
            scores = [_parse_int(c, -1) for c in cells if re.fullmatch(r"\d{1,3}", c.strip())]
            home_score = scores[0] if len(scores) >= 2 else None
            away_score = scores[1] if len(scores) >= 2 else None
            status = "finished" if (home_score is not None and away_score is not None) else "scheduled"

            date_cell = next((c for c in cells if re.search(r"\d{2}/\d{2}/\d{4}", c)), "")
            dt_match = re.search(r"(\d{2}/\d{2}/\d{4}\s+\d{2}:\d{2})", date_cell)
            game_date_iso = datetime.now().isoformat()
            if dt_match:
                game_date_iso = datetime.strptime(dt_match.group(1), "%d/%m/%Y %H:%M").isoformat()
            venue = date_cell.replace(dt_match.group(1), "").strip(" -") if dt_match else ""

            full_url = urljoin(BASE_URL, match_link["href"])
            matches.append(
                FixtureMatch(
                    game_id=_extract_game_id(full_url),
                    home_team_id=home_id,
                    home_team_name=home_name,
                    away_team_id=away_id,
                    away_team_name=away_name,
                    home_score=home_score,
                    away_score=away_score,
                    game_date=game_date_iso,
                    venue=venue,
                    status=status,
                    match_url=full_url,
                )
            )
        return matches

    def fetch_team_conferences(self, fase_id: int | None = None) -> dict[int, dict[str, str]]:
        """Extrae el mapa oficial team_id -> conferencia/zona desde tabla-posiciones."""
        if fase_id is None:
            fase_id = int(LEAGUE_SEASON_CONFIG["federal"]["fase_id"])
        resp = self.client.get(f"{BASE_URL}/api/clasificacion/{fase_id}/grupos")
        resp.raise_for_status()
        grupos = resp.json()
        team_map: dict[int, dict[str, str]] = {}

        for g in grupos:
            gid = g["idGrupo"]
            gname = str(g["nombre"]).strip()
            macro = gname.split()[0] if gname else "GENERAL"
            soup = self._get_soup(
                f"{BASE_URL}/liga-federal/tabla-posiciones",
                params={"handler": "CargarClasificacion", "faseId": fase_id, "grupoId": gid},
            )
            for link in soup.select("a[href*='/liga-federal/equipo/']"):
                tid = _extract_id_from_team_url(link.get("href", ""))
                tname = link.get_text(" ", strip=True).upper()
                if tid and tname:
                    team_map[tid] = {
                        "name": tname,
                        "conference": gname.title(),
                        "macro_conference": macro.title(),
                    }
        return team_map

    def fetch_team_comparativa(self) -> list[dict[str, Any]]:
        """Extrae la tabla global de comparativa de equipos para validación rápida."""
        soup = self._get_soup(TEAM_STATS_URL)
        teams: list[dict[str, Any]] = []
        for row in soup.select("table tbody tr"):
            link = row.select_one("a[href*='/liga-federal/equipo/']")
            if not link:
                continue
            tid = _extract_id_from_team_url(link.get("href", ""))
            name = link.get_text(" ", strip=True).upper()
            if not tid or name not in TRACKED_TEAM_NAMES:
                continue
            cells = [c.get_text(strip=True) for c in row.select("td")]
            teams.append({"team_id": tid, "name": name, "raw_cells": cells})
        return teams

    def fetch_team_logos(self) -> dict[int, str]:
        """Extrae las URLs oficiales de escudos (/escudos/<club>/<team_id>) desde comparativa-equipos."""
        soup = self._get_soup(TEAM_STATS_URL)
        logos: dict[int, str] = {}
        for img in soup.select("img"):
            src = img.get("src") or img.get("data-src") or ""
            m = re.search(r"/escudos/\d+/(\d+)", src)
            if m:
                tid = int(m.group(1))
                logos[tid] = urljoin(BASE_URL, src)
        return logos

    def fetch_match_details(self, match: FixtureMatch) -> dict[str, Any]:
        """Extrae Box Score completo, Play-by-Play y Mapa de Tiros de una ficha."""
        resp = self.client.get(match.match_url)
        resp.raise_for_status()
        time.sleep(self.delay_seconds)
        raw_html = resp.text
        soup = BeautifulSoup(raw_html, "lxml")

        box_scores = self._parse_full_box_scores(soup, match)
        play_by_play = self._parse_play_by_play(soup, match)
        shots = self._parse_shots(raw_html, match)
        return {
            "game_id": match.game_id,
            "box_scores": box_scores,
            "play_by_play": play_by_play,
            "shots": shots,
        }

    def _parse_shots(self, raw_html: str, match: FixtureMatch) -> list[dict[str, Any]]:
        """Extrae el array JS `tiros = [...]` con coordenadas exactas y zona."""
        m = re.search(r"tiros\s*=\s*(\[.*?\]);", raw_html, re.S)
        if not m:
            return []
        try:
            raw_shots = json.loads(m.group(1))
        except json.JSONDecodeError:
            return []

        shots: list[dict[str, Any]] = []
        for s in raw_shots:
            accion = str(s.get("accion_tipo", "")).upper()
            shot_value = 3 if "3" in accion else 2
            made = bool(s.get("metido", 0) == 1 or "CANASTA" in accion)

            raw_x = float(str(s.get("posicion_x", "0")).replace("%", "") or 0)
            raw_y = float(str(s.get("posicion_y", "0")).replace("%", "") or 0)

            # Normalización a media cancha (ataque hacia el aro izquierdo X≈5.6%, Y=50%)
            if raw_x > 50.0:
                hc_x: float | None = round(100.0 - raw_x, 3)
                hc_y: float | None = round(100.0 - raw_y, 3)
            else:
                hc_x = round(raw_x, 3)
                hc_y = round(raw_y, 3)

            # Descartar coordenadas corruptas fuera de cancha (se conserva zone_code para el conteo por zona)
            if not (0.0 <= hc_x <= 50.0 and 0.0 <= hc_y <= 100.0):
                hc_x, hc_y = None, None

            comp_id = s.get("componente_id")
            player_id = int(comp_id) if comp_id and str(comp_id).isdigit() else None

            shots.append({
                "game_id": match.game_id,
                "team_id": int(s["equipo_id"]) if s.get("equipo_id") else None,
                "player_id": player_id,
                "period": int(s.get("numero_periodo", 1)),
                "shot_value": shot_value,
                "made": made,
                "coord_x": hc_x,
                "coord_y": hc_y,
                "zone_code": str(s.get("zona", "")).strip() or None,
                "is_clutch": False,
            })
        return shots

    def _parse_full_box_scores(self, soup: BeautifulSoup, match: FixtureMatch) -> list[dict[str, Any]]:
        """Parsea las tablas completas de estadísticas individuales (T2 local, T3 visitante)."""
        records: list[dict[str, Any]] = []
        full_tables = [
            t for t in soup.select("table")
            if any("TIROS 2P" in th.get_text(" ", strip=True).upper() for th in t.select("thead th"))
        ]
        team_order = [match.home_team_id, match.away_team_id]

        for idx, table in enumerate(full_tables[:2]):
            team_id = team_order[idx]
            for row in table.select("tbody tr"):
                cells = [td.get_text(" ", strip=True) for td in row.select("td")]
                if len(cells) < 23:
                    continue
                full_name = cells[2].strip()
                if not full_name or full_name.upper() in ("TOTAL", "EQUIPO"):
                    continue

                player_link = row.select_one("a[href*='/jugador/']")
                pid_match = re.search(r"/jugador/(?:\d+/)?(?:\d+/)?(\d+)/", player_link.get("href", "")) if player_link else None
                if pid_match:
                    player_id = int(pid_match.group(1))
                else:
                    digest = hashlib.blake2b(f"{team_id}:{full_name.upper()}".encode("utf-8"), digest_size=6).hexdigest()
                    player_id = int(digest, 16)

                fg2_made, fg2_att = _parse_made_att(cells[5])
                fg3_made, fg3_att = _parse_made_att(cells[7])
                ft_made, ft_att = _parse_made_att(cells[9])

                records.append({
                    "game_id": match.game_id,
                    "player_id": player_id,
                    "team_id": team_id,
                    "full_name": full_name,
                    "jersey_number": _parse_int(cells[1]),
                    "starter": "*" in cells[1],
                    "seconds_played": _parse_minutes_to_seconds(cells[3]),
                    "pts": _parse_int(cells[4]),
                    "fg2_made": fg2_made,
                    "fg2_att": fg2_att,
                    "fg3_made": fg3_made,
                    "fg3_att": fg3_att,
                    "ft_made": ft_made,
                    "ft_att": ft_att,
                    "drb": _parse_int(cells[11]),
                    "orb": _parse_int(cells[12]),
                    "trb": _parse_int(cells[13]),
                    "ast": _parse_int(cells[14]),
                    "stl": _parse_int(cells[15]),
                    "tov": _parse_int(cells[16]),
                    "blk": _parse_int(cells[17]),
                    "blk_against": _parse_int(cells[18]),
                    "pf": _parse_int(cells[19]),
                    "pfd": _parse_int(cells[20]),
                    "val": _parse_int(cells[21]),
                    "plus_minus": _parse_int(cells[22]),
                })
        return records

    def _parse_play_by_play(self, soup: BeautifulSoup, match: FixtureMatch) -> list[dict[str, Any]]:
        """Parsea eventos cronológicos del Play-by-Play desde <li class='accion ...'>."""
        raw_events: list[dict[str, Any]] = []
        for li in soup.select("li.accion"):
            classes = li.get("class") or []
            if "local" in classes:
                team_id = match.home_team_id
            elif "visitante" in classes:
                team_id = match.away_team_id
            else:
                team_id = None

            title_el = li.select_one("strong.titulo")
            if not title_el:
                continue
            dorsal_el = title_el.select_one("span")
            dorsal = dorsal_el.get_text(strip=True) if dorsal_el else ""
            action_type = title_el.get_text(" ", strip=True).replace(dorsal, "").strip().upper()

            info_spans = [sp.get_text(" ", strip=True) for sp in li.select("span.informacion")]
            player_name = info_spans[0] if len(info_spans) >= 1 else ""
            clock_text = next((sp for sp in info_spans if re.search(r"Cuarto\s+\d+", sp, re.I)), "")
            q_match = re.search(r"Cuarto\s+(\d+)\s*-\s*(\d{2}:\d{2}(?::\d{2})?)", clock_text, re.I)
            if not q_match:
                continue

            period = int(q_match.group(1))
            clock_str = q_match.group(2)

            img_el = li.select_one("img.imgJugador")
            pid_match = re.search(r"/fotos/(\d+)", img_el.get("src", "")) if img_el else None
            player_id = int(pid_match.group(1)) if pid_match else None

            acc_num_match = next((re.search(r"accion-(\d+)", c) for c in classes if c.startswith("accion-")), None)
            acc_num = int(acc_num_match.group(1)) if acc_num_match else 0

            pts_scored = 0
            if action_type == "CANASTA-3P":
                pts_scored = 3
            elif action_type == "CANASTA-2P":
                pts_scored = 2
            elif action_type == "CANASTA-1P":
                pts_scored = 1

            raw_events.append({
                "game_id": match.game_id,
                "acc_num": acc_num,
                "period": period,
                "clock_str": clock_str,
                "seconds_left": _parse_clock_seconds(clock_str),
                "team_id": team_id,
                "player_id": player_id,
                "player_name": player_name,
                "jersey_number": _parse_int(dorsal, -1),
                "action_type": action_type,
                "raw_action": f"{action_type} | {player_name} | {clock_text}",
                "pts_scored": pts_scored,
            })

        # Orden cronológico: menor a mayor período, mayor a menor tiempo restante, y acc_num ascendente
        raw_events.sort(key=lambda e: (e["period"], -e["seconds_left"], e["acc_num"]))
        for idx, ev in enumerate(raw_events, start=1):
            ev["event_order"] = idx
            ev.pop("acc_num", None)
        return raw_events
