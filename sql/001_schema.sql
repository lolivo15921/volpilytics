-- ============================================================================
-- Liga Federal Analytics (El Talar + 19 equipos) - Esquema Supabase / Postgres
-- Diseñado siguiendo buenas prácticas de Postgres (tipos, índices, RLS, vistas)
-- ============================================================================

-- 1. TEMPORADAS / COMPETICIONES
CREATE TABLE IF NOT EXISTS public.seasons (
    id              bigserial PRIMARY KEY,
    name            text NOT NULL UNIQUE,          -- ej. 'Liga Federal 2027'
    league_slug     text NOT NULL DEFAULT 'liga-federal',
    start_date      date,
    end_date        date,
    is_active       boolean NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now()
);

-- 2. EQUIPOS (20 equipos monitoreados + resto de la liga si se desea)
CREATE TABLE IF NOT EXISTS public.teams (
    id              bigint PRIMARY KEY,            -- ID oficial en argentina.basketball (ej. 94687)
    club_code       bigint,                        -- Código de club en escudo/url (ej. 85)
    name            text NOT NULL,
    short_name      text,
    slug            text NOT NULL,
    conference      text,                          -- ej. 'Metropolitana', 'Sudeste', etc.
    is_client       boolean NOT NULL DEFAULT false,-- true para EL TALAR
    is_tracked      boolean NOT NULL DEFAULT true, -- true para los 20 equipos monitoreados
    logo_url        text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_teams_tracked ON public.teams (is_tracked) WHERE is_tracked = true;

-- 3. JUGADORES
CREATE TABLE IF NOT EXISTS public.players (
    id              bigint PRIMARY KEY,            -- ID oficial en argentina.basketball
    team_id         bigint REFERENCES public.teams(id) ON DELETE SET NULL,
    full_name       text NOT NULL,
    jersey_number   smallint,
    position        text,                          -- Base, Escolta, Alero, Ala-Pívot, Pívot
    position_group  text CHECK (position_group IN ('Base', 'Exterior', 'Interior')),
    role_tier       text CHECK (role_tier IN ('Top', 'Importante', 'Normal', 'Secundario')),
    height_cm       smallint,
    birth_year      smallint,
    photo_url       text,
    profile_url     text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_players_team_id ON public.players (team_id);

-- 4. PARTIDOS / FIXTURE
CREATE TABLE IF NOT EXISTS public.games (
    id              text PRIMARY KEY,              -- Token/ID único del partido en URL
    season_id       bigint NOT NULL REFERENCES public.seasons(id) ON DELETE CASCADE,
    game_date       timestamptz NOT NULL,
    venue           text,
    phase           text,                          -- Fase Regular, Playoffs, etc.
    home_team_id    bigint NOT NULL REFERENCES public.teams(id),
    away_team_id    bigint NOT NULL REFERENCES public.teams(id),
    home_score      smallint,
    away_score      smallint,
    status          text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'finished', 'postponed')),
    match_url       text NOT NULL,
    is_ingested     boolean NOT NULL DEFAULT false,
    ingested_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_games_season_date ON public.games (season_id, game_date DESC);
CREATE INDEX IF NOT EXISTS idx_games_home_team ON public.games (home_team_id);
CREATE INDEX IF NOT EXISTS idx_games_away_team ON public.games (away_team_id);
CREATE INDEX IF NOT EXISTS idx_games_pending_ingest ON public.games (status, is_ingested)
    WHERE status = 'finished' AND is_ingested = false;

-- 5. BOX SCORE POR EQUIPO EN CADA PARTIDO (incluye métricas NBA calculadas)
CREATE TABLE IF NOT EXISTS public.team_game_stats (
    game_id         text NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    team_id         bigint NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    opponent_id     bigint NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    is_home         boolean NOT NULL,
    won             boolean NOT NULL,
    pts_for         smallint NOT NULL,
    pts_against     smallint NOT NULL,
    -- Tiros
    fg2_made        smallint NOT NULL DEFAULT 0,
    fg2_att         smallint NOT NULL DEFAULT 0,
    fg3_made        smallint NOT NULL DEFAULT 0,
    fg3_att         smallint NOT NULL DEFAULT 0,
    ft_made         smallint NOT NULL DEFAULT 0,
    ft_att          smallint NOT NULL DEFAULT 0,
    -- Rebotes y resto
    orb             smallint NOT NULL DEFAULT 0,
    drb             smallint NOT NULL DEFAULT 0,
    trb             smallint NOT NULL DEFAULT 0,
    ast             smallint NOT NULL DEFAULT 0,
    stl             smallint NOT NULL DEFAULT 0,
    blk             smallint NOT NULL DEFAULT 0,
    tov             smallint NOT NULL DEFAULT 0,
    pf              smallint NOT NULL DEFAULT 0,
    pfd             smallint NOT NULL DEFAULT 0,   -- Faltas recibidas
    val             smallint NOT NULL DEFAULT 0,
    -- Métricas avanzadas NBA (calculadas en backend)
    possessions     numeric(6,2),
    pace            numeric(6,2),
    ortg            numeric(6,2),
    drtg            numeric(6,2),
    net_rtg         numeric(6,2),
    efg_pct         numeric(5,2),
    ts_pct          numeric(5,2),
    tov_pct         numeric(5,2),
    orb_pct         numeric(5,2),
    drb_pct         numeric(5,2),
    ftr             numeric(5,3),
    PRIMARY KEY (game_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_tgs_team ON public.team_game_stats (team_id);

-- 6. BOX SCORE POR JUGADOR EN CADA PARTIDO
CREATE TABLE IF NOT EXISTS public.player_game_stats (
    game_id         text NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    player_id       bigint NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
    team_id         bigint NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
    starter         boolean NOT NULL DEFAULT false,
    seconds_played  integer NOT NULL DEFAULT 0,
    pts             smallint NOT NULL DEFAULT 0,
    fg2_made        smallint NOT NULL DEFAULT 0,
    fg2_att         smallint NOT NULL DEFAULT 0,
    fg3_made        smallint NOT NULL DEFAULT 0,
    fg3_att         smallint NOT NULL DEFAULT 0,
    ft_made         smallint NOT NULL DEFAULT 0,
    ft_att          smallint NOT NULL DEFAULT 0,
    orb             smallint NOT NULL DEFAULT 0,
    drb             smallint NOT NULL DEFAULT 0,
    trb             smallint NOT NULL DEFAULT 0,
    ast             smallint NOT NULL DEFAULT 0,
    stl             smallint NOT NULL DEFAULT 0,
    blk             smallint NOT NULL DEFAULT 0,
    tov             smallint NOT NULL DEFAULT 0,
    pf              smallint NOT NULL DEFAULT 0,
    pfd             smallint NOT NULL DEFAULT 0,
    plus_minus      smallint,
    val             smallint NOT NULL DEFAULT 0,
    -- Métricas avanzadas individuales
    efg_pct         numeric(5,2),
    ts_pct          numeric(5,2),
    usg_pct         numeric(5,2),
    ast_pct         numeric(5,2),
    tov_pct         numeric(5,2),
    orb_pct         numeric(5,2),
    drb_pct         numeric(5,2),
    game_score      numeric(6,2),
    -- Métricas del modelo clásico (Libertad/Atenas)
    ppt2            numeric(5,2),                  -- Puntos por tiro de 2
    ppt3            numeric(5,2),                  -- Puntos por tiro de 3
    pptc            numeric(5,2),                  -- Puntos por tiro de campo
    shot_share_2    numeric(5,2),                  -- % Tiro absorbido 2
    shot_share_3    numeric(5,2),                  -- % Tiro absorbido 3
    shot_share_fg   numeric(5,2),                  -- % Tiro absorbido campo
    ppp             numeric(5,2),                  -- Puntos por posesión usada
    scoring_freq    numeric(5,2),                  -- Frecuencia de anotación
    PRIMARY KEY (game_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_pgs_player ON public.player_game_stats (player_id);
CREATE INDEX IF NOT EXISTS idx_pgs_team ON public.player_game_stats (team_id);

-- 7. PLAY-BY-PLAY CRONOLÓGICO
CREATE TABLE IF NOT EXISTS public.play_by_play (
    id              bigserial PRIMARY KEY,
    game_id         text NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    event_order     integer NOT NULL,
    period          smallint NOT NULL,             -- 1..4, 5+ OT
    clock_str       text NOT NULL,                 -- '00:08:45' o '08:45'
    seconds_left    integer NOT NULL,              -- Segundos restantes del cuarto
    team_id         bigint REFERENCES public.teams(id),
    player_id       bigint REFERENCES public.players(id),
    action_type     text NOT NULL,                 -- '2PT_MADE', '3PT_MISS', 'FT_MADE', 'SUB_IN', 'SUB_OUT', 'TOV', etc.
    raw_action      text NOT NULL,
    pts_scored      smallint NOT NULL DEFAULT 0,
    home_score      smallint,
    away_score      smallint,
    is_clutch       boolean NOT NULL DEFAULT false,-- Últimos 5 min Q4/OT con diferencia <= 5
    UNIQUE (game_id, event_order)
);

CREATE INDEX IF NOT EXISTS idx_pbp_game_period ON public.play_by_play (game_id, period, event_order);
CREATE INDEX IF NOT EXISTS idx_pbp_player ON public.play_by_play (player_id) WHERE player_id IS NOT NULL;

-- 8. MAPA DE TIROS (Coordenadas y Zonas)
CREATE TABLE IF NOT EXISTS public.shots (
    id              bigserial PRIMARY KEY,
    game_id         text NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    team_id         bigint NOT NULL REFERENCES public.teams(id),
    player_id       bigint REFERENCES public.players(id),
    period          smallint NOT NULL,
    seconds_left    integer,
    shot_value      smallint NOT NULL CHECK (shot_value IN (2, 3)),
    made            boolean NOT NULL,
    coord_x         numeric(7,3),                  -- Coordenada X normalizada (0-100 o metros)
    coord_y         numeric(7,3),                  -- Coordenada Y normalizada
    zone_code       text,                          -- 'RIM', 'PAINT', 'MID_L', 'MID_R', 'CORNER3_L', 'CORNER3_R', 'ATB3'
    is_clutch       boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_shots_game_team ON public.shots (game_id, team_id);
CREATE INDEX IF NOT EXISTS idx_shots_player ON public.shots (player_id);

-- 9. STINTS DE QUINTETOS (Para On/Off y Net Rating de Lineups)
CREATE TABLE IF NOT EXISTS public.lineup_stints (
    id              bigserial PRIMARY KEY,
    game_id         text NOT NULL REFERENCES public.games(id) ON DELETE CASCADE,
    team_id         bigint NOT NULL REFERENCES public.teams(id),
    period          smallint NOT NULL,
    lineup_key      text NOT NULL,                 -- IDs ordenados: '101-204-305-412-509'
    player_ids      bigint[] NOT NULL,
    seconds_played  integer NOT NULL DEFAULT 0,
    possessions_for numeric(6,2) NOT NULL DEFAULT 0,
    possessions_ag  numeric(6,2) NOT NULL DEFAULT 0,
    pts_for         smallint NOT NULL DEFAULT 0,
    pts_against     smallint NOT NULL DEFAULT 0,
    fg_made         smallint NOT NULL DEFAULT 0,
    fg_att          smallint NOT NULL DEFAULT 0,
    fg3_made        smallint NOT NULL DEFAULT 0,
    fg3_att         smallint NOT NULL DEFAULT 0,
    orb             smallint NOT NULL DEFAULT 0,
    tov             smallint NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_lineup_team_key ON public.lineup_stints (team_id, lineup_key);
CREATE INDEX IF NOT EXISTS idx_lineup_players_gin ON public.lineup_stints USING gin (player_ids);

-- 10. INFORMES PRE-PARTIDO AUTOMÁTICOS
CREATE TABLE IF NOT EXISTS public.prematch_reports (
    id              bigserial PRIMARY KEY,
    game_id         text NOT NULL UNIQUE REFERENCES public.games(id) ON DELETE CASCADE,
    opponent_id     bigint NOT NULL REFERENCES public.teams(id),
    report_markdown text NOT NULL,
    report_json     jsonb NOT NULL DEFAULT '{}'::jsonb,
    sent_to_coach   boolean NOT NULL DEFAULT false,
    generated_at    timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- VISTAS ANALÍTICAS PARA EL TABLERO Y SCOUTING
-- ============================================================================

-- A) Ranking de Equipos (Four Factors + Ratings acumulados)
CREATE OR REPLACE VIEW public.v_team_advanced_standings AS
SELECT
    t.id AS team_id,
    t.name AS team_name,
    t.is_client,
    COUNT(tgs.game_id) AS gp,
    SUM(CASE WHEN tgs.won THEN 1 ELSE 0 END) AS wins,
    SUM(CASE WHEN NOT tgs.won THEN 1 ELSE 0 END) AS losses,
    ROUND(AVG(tgs.pts_for), 1) AS ppg,
    ROUND(AVG(tgs.pts_against), 1) AS oppg,
    ROUND(AVG(tgs.pace), 1) AS pace,
    ROUND(AVG(tgs.ortg), 1) AS ortg,
    ROUND(AVG(tgs.drtg), 1) AS drtg,
    ROUND(AVG(tgs.net_rtg), 1) AS net_rtg,
    ROUND(AVG(tgs.efg_pct), 1) AS efg_pct,
    ROUND(AVG(tgs.ts_pct), 1) AS ts_pct,
    ROUND(AVG(tgs.tov_pct), 1) AS tov_pct,
    ROUND(AVG(tgs.orb_pct), 1) AS orb_pct,
    ROUND(AVG(tgs.ftr), 3) AS ftr
FROM public.teams t
JOIN public.team_game_stats tgs ON tgs.team_id = t.id
WHERE t.is_tracked = true
GROUP BY t.id, t.name, t.is_client;

-- B) Scouting de Jugadores (Para incorporaciones y análisis de rivales)
CREATE OR REPLACE VIEW public.v_player_scouting AS
SELECT
    p.id AS player_id,
    p.full_name,
    t.id AS team_id,
    t.name AS team_name,
    p.position,
    p.position_group,
    CASE
        WHEN AVG(pgs.seconds_played) / 60.0 >= 25 THEN 'Top'
        WHEN AVG(pgs.seconds_played) / 60.0 >= 20 THEN 'Importante'
        WHEN AVG(pgs.seconds_played) / 60.0 >= 12 THEN 'Normal'
        ELSE 'Secundario'
    END AS role_tier,
    COUNT(pgs.game_id) AS gp,
    ROUND(AVG(pgs.seconds_played) / 60.0, 1) AS mpg,
    ROUND(AVG(pgs.pts), 1) AS ppg,
    ROUND(AVG(pgs.trb), 1) AS rpg,
    ROUND(AVG(pgs.ast), 1) AS apg,
    ROUND(AVG(pgs.stl), 1) AS spg,
    ROUND(AVG(pgs.tov), 1) AS topg,
    ROUND(AVG(pgs.efg_pct), 1) AS avg_efg_pct,
    ROUND(AVG(pgs.ts_pct), 1) AS avg_ts_pct,
    ROUND(AVG(pgs.usg_pct), 1) AS avg_usg_pct,
    ROUND(AVG(pgs.ast_pct), 1) AS avg_ast_pct,
    ROUND(AVG(pgs.ppt2), 2) AS avg_ppt2,
    ROUND(AVG(pgs.ppt3), 2) AS avg_ppt3,
    ROUND(AVG(pgs.pptc), 2) AS avg_pptc,
    ROUND(AVG(pgs.shot_share_fg), 1) AS avg_shot_share_fg,
    ROUND(AVG(pgs.ppp), 2) AS avg_ppp,
    ROUND(AVG(pgs.game_score), 1) AS avg_game_score,
    -- Proyección cada 40 minutos
    CASE WHEN SUM(pgs.seconds_played) > 0
         THEN ROUND((SUM(pgs.pts) * 2400.0) / SUM(pgs.seconds_played), 1)
         ELSE 0 END AS pts_per_40,
    CASE WHEN SUM(pgs.seconds_played) > 0
         THEN ROUND((SUM(pgs.trb) * 2400.0) / SUM(pgs.seconds_played), 1)
         ELSE 0 END AS reb_per_40,
    CASE WHEN SUM(pgs.seconds_played) > 0
         THEN ROUND((SUM(pgs.ast) * 2400.0) / SUM(pgs.seconds_played), 1)
         ELSE 0 END AS ast_per_40
FROM public.players p
JOIN public.player_game_stats pgs ON pgs.player_id = p.id
JOIN public.teams t ON t.id = pgs.team_id
WHERE t.is_tracked = true
GROUP BY p.id, p.full_name, t.id, t.name, p.position, p.position_group;

-- C) Rendimiento de Quintetos (Lineups)
CREATE OR REPLACE VIEW public.v_lineup_ratings AS
SELECT
    ls.team_id,
    t.name AS team_name,
    ls.lineup_key,
    ls.player_ids,
    ROUND(SUM(ls.seconds_played) / 60.0, 1) AS minutes_played,
    ROUND(SUM(ls.possessions_for), 1) AS poss_for,
    SUM(ls.pts_for) AS pts_for,
    SUM(ls.pts_against) AS pts_against,
    CASE WHEN SUM(ls.possessions_for) > 0
         THEN ROUND((SUM(ls.pts_for) * 100.0) / SUM(ls.possessions_for), 1)
         ELSE NULL END AS ortg,
    CASE WHEN SUM(ls.possessions_ag) > 0
         THEN ROUND((SUM(ls.pts_against) * 100.0) / SUM(ls.possessions_ag), 1)
         ELSE NULL END AS drtg,
    CASE WHEN SUM(ls.possessions_for) > 0 AND SUM(ls.possessions_ag) > 0
         THEN ROUND(((SUM(ls.pts_for) * 100.0) / SUM(ls.possessions_for)) - ((SUM(ls.pts_against) * 100.0) / SUM(ls.possessions_ag)), 1)
         ELSE NULL END AS net_rtg
FROM public.lineup_stints ls
JOIN public.teams t ON t.id = ls.team_id
GROUP BY ls.team_id, t.name, ls.lineup_key, ls.player_ids;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- Lectura pública/autenticada para el tablero; escritura solo vía service_role
-- ============================================================================
ALTER TABLE public.seasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_game_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_game_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.play_by_play ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lineup_stints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prematch_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated read seasons" ON public.seasons FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read teams" ON public.teams FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read players" ON public.players FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read games" ON public.games FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read tgs" ON public.team_game_stats FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read pgs" ON public.player_game_stats FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read pbp" ON public.play_by_play FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read shots" ON public.shots FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read lineups" ON public.lineup_stints FOR SELECT TO authenticated USING (true);
CREATE POLICY "Allow authenticated read reports" ON public.prematch_reports FOR SELECT TO authenticated USING (true);
