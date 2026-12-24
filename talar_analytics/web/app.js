/* Talar Analytics · Plataforma de Inteligencia en Básquet (Enfoque por Equipos · Ancho Completo) */

const METRICS = {
  Pace: {
    title: "Ritmo de Juego (Pace)",
    tip: "Posesiones estimadas por cada 40 minutos de juego.",
    desc: "Mide la velocidad estructural a la que juega un equipo, expresada en cuántas posesiones ofensivas (y defensivas) acumula en un partido estándar de 40 minutos. Permite separar si un equipo anota muchos puntos porque juega muy rápido o porque ataca con mucha eficiencia.",
    formula: "Pace = (Posesiones / Minutos) × 40  |  Pos ≈ FGA + 0.44·FTA − ORB + TOV",
    read: "Valores >76 reflejan equipos de transición rápida, presión temprana y posesiones cortas; valores <68 marcan ataque estacionado, control de reloj y posesiones largas."
  },
  ORtg: {
    title: "Eficiencia Ofensiva (ORtg)",
    tip: "Puntos anotados por cada 100 posesiones ofensivas.",
    desc: "Estándar para medir la calidad real de un ataque. Al normalizar por cada 100 posesiones, elimina el sesgo del ritmo (Pace) y muestra cuántos puntos produce el equipo por cada oportunidad con la pelota.",
    formula: "ORtg = (Puntos a Favor / Posesiones Ofensivas) × 100",
    read: "Superar 105 indica un ataque de primer nivel; estar debajo de 95 suele señalar problemas de espaciado, pérdidas o baja efectividad."
  },
  DRtg: {
    title: "Eficiencia Defensiva (DRtg)",
    tip: "Puntos concedidos por cada 100 posesiones defensivas (menor es mejor).",
    desc: "Evalúa la solidez defensiva real normalizada por posesión. No castiga a equipos que juegan a ritmo alto ni premia artificialmente a equipos lentos.",
    formula: "DRtg = (Puntos en Contra / Posesiones Defensivas) × 100",
    read: "Cuanto más bajo, mejor. Debajo de 95 denota una defensa élite; por encima de 105 marca vulnerabilidad."
  },
  Net: {
    title: "Net Rating (Diferencial Neto)",
    tip: "Diferencia neta de puntos cada 100 posesiones (ORtg − DRtg).",
    desc: "Resume en un solo número la superioridad colectiva por posesión, integrando ataque y defensa. Es mucho más estable y predictivo que el diferencial bruto de puntos.",
    formula: "Net Rating = ORtg − DRtg",
    read: "Valores > +8 marcan equipos candidatos; entre −3 y +3 reflejan paridad competitiva."
  },
  eFG: {
    title: "Porcentaje Efectivo de Tiro (eFG%)",
    tip: "Efectividad de campo ajustando el triple por su valor de 1.5×.",
    desc: "Primer Factor de Dean Oliver: corrige el porcentaje de campo tradicional (FG%) reconociendo que un triple convertido vale 50% más que un doble.",
    formula: "eFG% = ((FGM + 0.5 × 3PM) / FGA) × 100",
    read: "A partir de 52% refleja una selección y ejecución sobresaliente; debajo de 46% obliga a revisar calidad de lanzamientos."
  },
  TS: {
    title: "True Shooting (TS%)",
    tip: "Eficiencia global de anotación considerando dobles, triples y tiros libres.",
    desc: "Mide cuántos puntos produce un jugador o equipo por cada oportunidad real de tiro utilizada (incluyendo viajes a la línea de libres mediante el factor 0.44).",
    formula: "TS% = (PTS / (2 × (FGA + 0.44 × FTA))) × 100",
    read: "Perimetrales >56% e internos >60% están en rango élite. Debe leerse siempre junto al USG%."
  },
  TOV: {
    title: "Tasa de Pérdidas (TOV%)",
    tip: "Porcentaje de posesiones que terminan en pérdida de balón (menor es mejor).",
    desc: "Segundo Factor de Dean Oliver: estima cuántas posesiones de cada 100 se desperdician sin conseguir tiro al aro ni tiros libres.",
    formula: "TOV% = (TOV / (FGA + 0.44 × FTA + TOV)) × 100",
    read: "Cuanto más bajo, mejor. Debajo de 14% indica excelente cuidado del balón; encima de 18% marca fragilidad ante presión."
  },
  ORB: {
    title: "Rebote Ofensivo (ORB%)",
    tip: "Porcentaje de rebotes ofensivos capturados sobre los disponibles.",
    desc: "Tercer Factor de Dean Oliver: mide qué proporción de los tiros fallados propios logra recuperar el equipo en ataque frente a los rebotes defensivos disponibles del rival.",
    formula: "ORB% = (ORB / (ORB + DRB_rival)) × 100",
    read: "Por encima de 28% genera ventaja decisiva en segundas oportunidades; debajo de 20% suele indicar prioridad al balance defensivo."
  },
  DRB: {
    title: "Rebote Defensivo (DRB%)",
    tip: "Porcentaje de rebotes defensivos capturados sobre los disponibles.",
    desc: "Mide la capacidad real del equipo para cerrar su propio tablero y evitar segundas oportunidades del rival tras tiros fallados.",
    formula: "DRB% = (DRB / (DRB + ORB_rival)) × 100",
    read: "Superar 74% indica control sólido del rebote defensivo; debajo de 68% expone vulnerabilidad en el box-out."
  },
  FTr: {
    title: "Tasa de Tiros Libres (FTr)",
    tip: "Tiros libres intentados por cada tiro de campo.",
    desc: "Cuarto Factor de Dean Oliver: cuantifica la agresividad para atacar el aro, generar contacto y cargar de faltas personales al rival.",
    formula: "FTr = FTA / FGA",
    read: "Valores >0.35 indican un equipo o jugador muy físico que llega con frecuencia a la línea; <0.20 suele reflejar ataques muy perimetrales."
  },
  PtsTov: {
    title: "Puntos tras Pérdida",
    tip: "Puntos anotados dentro de los 10s posteriores a una pérdida rival.",
    desc: "Mide desde el Play-by-Play cuánto daño real genera la defensa en cancha abierta inmediatamente después de forzar una pérdida del adversario.",
    formula: "Σ Puntos convertidos ≤10 seg después de TOV rival",
    read: "Permite distinguir entre presionar para incomodar y presionar para convertir canastas fáciles."
  },
  SecCh: {
    title: "Puntos de Segunda Oportunidad",
    tip: "Puntos convertidos tras capturar un rebote ofensivo.",
    desc: "Cuantifica la conversión efectiva en puntos que se produce dentro de la misma posesión luego de ganar un rebote ofensivo.",
    formula: "Σ Puntos en posesiones con rebote ofensivo previo",
    read: "Valida si el dominio en el cristal ofensivo se traduce realmente en puntos en el marcador."
  },
  AstFg: {
    title: "Canastas Asistidas (%)",
    tip: "Porcentaje de conversiones de campo originadas por una asistencia.",
    desc: "Describe el estilo de generación ofensiva del equipo, diferenciando ataques corales frente a sistemas dependientes de aclarados 1 vs 1.",
    formula: "% Asist. = (Canastas Asistidas / FGM totales) × 100",
    read: ">60% señala juego colectivo y alta circulación; <45% revela fuerte peso de creación individual."
  },
  Clutch: {
    title: "Diferencial en Clutch",
    tip: "Saldo de puntos en últimos 5 min de Q4/OT con margen ≤5 puntos.",
    desc: "Aísla el rendimiento colectivo en cierres apretados (últimos 5 min de Q4/OT con diferencia ≤5 pts).",
    formula: "Puntos a Favor − Puntos en Contra (tramos Clutch)",
    read: "Identifica equipos con mejor ejecución bajo presión y control de pérdidas en finales cerrados."
  },
  USG: {
    title: "Uso Ofensivo (USG%)",
    tip: "Porcentaje de posesiones del equipo finalizadas por el jugador en cancha.",
    desc: "Estima qué proporción de las jugadas ofensivas (tiros de campo, libres y pérdidas) termina en manos del jugador mientras está en pista.",
    formula: "((FGA + 0.44·FTA + TOV) × (MinEq / 5)) / (Min × (FGA_Eq + 0.44·FTA_Eq + TOV_Eq))",
    read: ">24% primera opción ofensiva; 18–23% foco secundario; <15% especialista sin balón."
  },
  ASTPct: {
    title: "Porcentaje de Asistencias (AST%)",
    tip: "Proporción de canastas de compañeros asistidas mientras está en cancha.",
    desc: "Mide el peso real de un jugador en la creación de juego para sus compañeros, ajustado por minutos.",
    formula: "AST / (((Min / (MinEq / 5)) × FGM_Eq) − FGM)",
    read: ">25% generador primario de ventajas; 15–24% conector secundario sólido."
  },
  AstTov: {
    title: "Relación Asistencias / Pérdidas",
    tip: "Cantidad de asistencias entregadas por cada balón perdido.",
    desc: "Evalúa el criterio, la toma de decisiones y la seguridad con la pelota de un manejador.",
    formula: "AST / TOV",
    read: ">2.0 es un estándar muy sólido para conductores; <1.0 alerta sobre exceso de riesgo."
  },
  PPT2: {
    title: "Puntos por Tiro de 2 (PPT 2)",
    tip: "Valor esperado en puntos por cada intento de 2 puntos.",
    desc: "Convierte el porcentaje de dobles a puntos esperados por lanzamiento.",
    formula: "PPT 2 = (2PM × 2) / 2PA",
    read: "1.00 equivale al 50% en dobles. Superar 1.05 indica gran eficacia cerca del aro."
  },
  PPT3: {
    title: "Puntos por Tiro de 3 (PPT 3)",
    tip: "Valor esperado en puntos por cada intento de 3 puntos.",
    desc: "Mide la rentabilidad directa del lanzamiento exterior de 3 puntos integrando su premio extra.",
    formula: "PPT 3 = (3PM × 3) / 3PA",
    read: "1.05 (35% en 3P) ya iguala o supera un doble promedio; >1.14 (38%) es arma prioritaria."
  },
  PPTC: {
    title: "Puntos por Tiro de Campo (PPT Campo)",
    tip: "Puntos promedio generados por cada tiro de campo intentado (2P + 3P).",
    desc: "Integra volumen y acierto en 2P y 3P en una métrica intuitiva de puntos esperados por tiro (equivale a 2 × eFG%).",
    formula: "PPT Campo = (2×2PM + 3×3PM) / FGA",
    read: "Superar 1.05 indica alta eficiencia terminal en campo."
  },
  ShotShare: {
    title: "Absorción de Tiros (%)",
    tip: "Porcentaje de tiros del equipo tomados por el jugador ajustado por minutos.",
    desc: "Mide qué porción del volumen total de tiros de campo del equipo absorbe el jugador durante sus minutos en pista.",
    formula: "(FGA_jug / (FGA_Eq × (Min_jug / (Min_Eq / 5)))) × 100",
    read: "Detecta quién concentra los tiros en cada quinteto."
  },
  GmSc: {
    title: "Game Score (Hollinger)",
    tip: "Índice compuesto de rendimiento individual por partido.",
    desc: "Pondera puntos, aciertos/fallos de campo y libres, rebotes, asistencias, robos, tapones, faltas y pérdidas.",
    formula: "PTS + 0.4·FGM − 0.7·FGA − 0.4·(FTA−FTM) + 0.7·ORB + 0.3·DRB + STL + 0.7·AST + 0.7·BLK − 0.4·PF − TOV",
    read: "~10 es sólido; 15–18 destacado; >20 dominante."
  },
  Std: {
    title: "Estabilidad (σ Game Score)",
    tip: "Desvío estándar del rendimiento partido a partido.",
    desc: "Mide cuánto oscila el Game Score de un jugador entre sus mejores y peores noches.",
    formula: "σ = Desvío Estándar Muestral (Game Score por partido)",
    read: "Valor bajo = regularidad; valor alto = perfil explosivo o de rachas."
  },
  OnOff: {
    title: "Impacto On / Off (NET)",
    tip: "Diferencia en el Net Rating del equipo con el jugador en cancha vs. en el banco.",
    desc: "Compara el rendimiento colectivo cada 100 posesiones cuando el jugador está en pista (ON) frente a cuando descansa (OFF).",
    formula: "Δ NET = Net Rating (ON) − Net Rating (OFF)",
    read: "Valores positivos altos confirman impacto real más allá de la planilla individual."
  },
  Freq: {
    title: "Frecuencia de Zona (%)",
    tip: "Proporción de tiros totales ejecutados desde esta zona.",
    desc: "Muestra el peso relativo que tiene cada sector de la cancha dentro de la dieta total de lanzamientos.",
    formula: "Freq% = (Intentos Zona / Intentos Totales) × 100",
    read: "Detecta patrones ofensivos repetibles antes del partido."
  },
  VsLiga: {
    title: "Diferencial vs. Liga",
    tip: "Puntos porcentuales por encima o debajo del promedio de la liga en la zona.",
    desc: "Contextualiza el acierto en un sector específico comparándolo contra la media de toda la competición.",
    formula: "Δ FG% = FG% Seleccionado − FG% Promedio Liga",
    read: "Positivo = zona caliente a negar; negativo = zona fría para flotar o conceder."
  },
  PPTZona: {
    title: "Puntos por Tiro de Zona",
    tip: "Valor esperado en puntos por cada lanzamiento desde esta zona.",
    desc: "Combina acierto y valor del tiro (2 o 3 pts) para medir la rentabilidad real de tirar desde ese sector.",
    formula: "PPT Zona = Puntos Anotados en Zona / Intentos en Zona",
    read: ">1.05 tiros muy rentables para buscar; <0.90 tiros que conviene conceder."
  },
  GP: {
    title: "Partidos Jugados (PJ)",
    tip: "Cantidad de encuentros con participación registrada.",
    desc: "Indica el tamaño de muestra en partidos disputados.",
    formula: "PJ = Conteo de partidos con minutos > 0",
    read: "Muestras menores a 4–5 partidos deben interpretarse con cautela."
  },
  Min: {
    title: "Minutos (Min / MPG)",
    tip: "Minutos totales o promedio por partido en cancha.",
    desc: "Refleja el peso real del jugador dentro de la rotación o el volumen compartido de un quinteto.",
    formula: "MPG = Minutos Totales / PJ",
    read: ">25 min pilares/titulares; 12–24 min rotación; <10 min minutos residuales."
  },
  Poss: {
    title: "Posesiones",
    tip: "Cantidad estimada de posesiones jugadas en el tramo o quinteto.",
    desc: "Estima cuántas veces tuvo la pelota el equipo mientras esa combinación estuvo en cancha.",
    formula: "Posesiones ≈ FGA + 0.44·FTA − ORB + TOV",
    read: "Debajo de 50 posesiones los ratings pueden tener ruido elevado."
  },
  PPG: {
    title: "Puntos por Partido (Pts)",
    tip: "Promedio de puntos anotados por encuentro.",
    desc: "Mide el volumen bruto de anotación por partido. Conviene leerlo junto a TS% y Minutos.",
    formula: "PPG = Puntos Totales / PJ",
    read: "Útil para dimensionar el rol anotador principal."
  },
  OPPG: {
    title: "Puntos Recibidos por Partido",
    tip: "Promedio de puntos concedidos por encuentro (menor es mejor).",
    desc: "Mide el volumen bruto de puntos recibidos por partido. Complementar con DRtg para ajustar por ritmo.",
    formula: "OPPG = Puntos en Contra Totales / PJ",
    read: "Cuanto más bajo, mayor solidez defensiva bruta."
  },
  RPG: {
    title: "Rebotes por Partido (Reb)",
    tip: "Promedio de rebotes totales por encuentro.",
    desc: "Cuantifica la presencia en ambos cristales por partido.",
    formula: "RPG = (ORB + DRB) / PJ",
    read: "Complementar con Reb/40 para comparar jugadores con distintos minutos."
  },
  APG: {
    title: "Asistencias por Partido (Ast)",
    tip: "Promedio de pases de gol por encuentro.",
    desc: "Refleja el volumen directo de habilitaciones que terminan en canasta.",
    formula: "APG = Asistencias Totales / PJ",
    read: "Cruzarlo con AST% y AST/Pér para evaluar creación y seguridad."
  },
  Reb40: {
    title: "Rebotes cada 40 Minutos",
    tip: "Tasa de rebotes normalizada a un partido completo de 40 minutos.",
    desc: "Elimina la diferencia de minutos entre titulares y suplentes.",
    formula: "Reb/40 = (Rebotes Totales / Minutos Totales) × 40",
    read: "Ideal para descubrir internos suplentes muy productivos en el cristal."
  },
  FG: {
    title: "Porcentaje de Campo (FG%)",
    tip: "Porcentaje de acierto bruto en tiros de campo (2P + 3P).",
    desc: "Mide la proporción de lanzamientos convertidos sobre los intentados.",
    formula: "FG% = (FGM / FGA) × 100",
    read: "Para evaluar eficiencia global de exteriores es preferible usar eFG% o TS%."
  },
  DeltaVol: {
    title: "Diferencial de Volumen vs. Liga",
    tip: "Diferencia en puntos porcentuales de frecuencia de tiro frente a la liga.",
    desc: "Compara qué tan seguido tira el equipo o jugador desde esta zona respecto del promedio general.",
    formula: "Δ Vol = Freq% Seleccionada − Freq% Promedio Liga",
    read: "Valores positivos altos muestran una tendencia marcada del plan ofensivo hacia ese sector."
  },
  AssistVol: {
    title: "Volumen de Asistencias (Conexión)",
    tip: "Cantidad de asistencias registradas de un pasador hacia un anotador específico.",
    desc: "Cuantifica cuántas veces se repitió una sociedad Asistente → Anotador en el Play-by-Play.",
    formula: "Σ Canastas de B asistidas por A",
    read: "Sirve para detectar sociedades tácticas recurrentes y preparar ayudas defensivas."
  },
  PtsGen: {
    title: "Puntos Generados por Conexión",
    tip: "Total de puntos anotados a partir de una conexión Asistente → Anotador.",
    desc: "Suma el valor real (2 o 3 pts) de las canastas convertidas tras asistencia de ese compañero.",
    formula: "Σ (2×2PM + 3×3PM) en la conexión A → B",
    read: "Pondera mejor las conexiones que terminan en triples."
  },
  SynFgaWith: {
    title: "Tiros cada 40 min CON el compañero",
    tip: "Volumen de lanzamientos del tirador por 40 min cuando comparte cancha.",
    desc: "Mide cuántos tiros de campo toma el tirador proyectados a 40 minutos junto al creador.",
    formula: "FGA/40m (Con) = (FGA juntos / Minutos juntos) × 40",
    read: "Cuantifica si la presencia de un generador abre más oportunidades de tiro."
  },
  SynFgaWithout: {
    title: "Tiros cada 40 min SIN el compañero",
    tip: "Volumen de lanzamientos del tirador por 40 min sin ese compañero.",
    desc: "Línea base del volumen de tiro del tirador cuando el creador está en el banco.",
    formula: "FGA/40m (Sin) = (FGA separados / Minutos separados) × 40",
    read: "Punto de comparación para aislar la creación oculta."
  },
  SynDelta: {
    title: "Cambio de Volumen de Tiro (Δ / 40m)",
    tip: "Diferencia en tiros de campo cada 40 min al jugar con vs. sin el compañero.",
    desc: "Cuantifica la gravedad o creación oculta que genera compartir pista con un compañero.",
    formula: "Δ = FGA/40m (Con) − FGA/40m (Sin)",
    read: "Valores positivos grandes (+4 o más) revelan creadores que generan ventajas constantes."
  },
  PlusMinus: {
    title: "Más / Menos (+/-)",
    tip: "Diferencia promedio de puntos del equipo con el jugador en cancha.",
    desc: "Diferencia de puntos a favor menos puntos en contra mientras el jugador está en pista.",
    formula: "+/- = (Puntos a Favor − Puntos en Contra) / PJ",
    read: "Complementar con NET cada 100 posesiones."
  },
  STOCKS: {
    title: "STOCKS (Robos + Tapones)",
    tip: "Suma promedio de robos y tapones por partido.",
    desc: "Indicador sintético de actividad y disrupción defensiva individual.",
    formula: "STOCKS = (Robos + Tapones) / PJ",
    read: ">2.0 por partido señala un defensor muy activo."
  },
  PPP: {
    title: "Puntos por Posesión (PPP)",
    tip: "Puntos anotados por cada posesión ofensiva finalizada por el jugador.",
    desc: "Eficiencia terminal individual considerando tiros de campo, libres y pérdidas.",
    formula: "PPP = PTS / (FGA + 0.44·FTA + TOV)",
    read: ">1.05 alta rentabilidad ofensiva; <0.85 baja eficiencia."
  },
  PACE40: {
    title: "Ritmo en Cancha (Pace 40)",
    tip: "Posesiones cada 40 minutos cuando el jugador está en pista.",
    desc: "Mide a qué velocidad juega el partido durante los minutos de este jugador.",
    formula: "Pace 40 = (Posesiones en cancha / Minutos) × 40",
    read: "Detecta qué jugadores aceleran hacia transición (>76) o pausan el juego (<70)."
  },
  Rank99: {
    title: "Ranking Compuesto (0–99)",
    tip: "Percentil global que combina producción, eficiencia e impacto en cancha.",
    desc: "Índice comparativo de 1 a 99 que pondera Game Score (50%), TS% (30%) y NET en cancha (20%).",
    formula: "Percentil(0.50·GmSc + 0.30·TS% + 0.20·NET en cancha)",
    read: "≥90 figuras más completas; 70–89 pilares de alto impacto."
  },
  SecPossOff: {
    title: "Duración Posesión Ofensiva (s/Pos Of)",
    tip: "Segundos promedio que dura cada posesión ofensiva.",
    desc: "Mide cuántos segundos tarda el equipo en finalizar cada posesión ofensiva.",
    formula: "s/Pos Of = Σ Duración Posesiones Of. / Total Posesiones",
    read: "<13.5s muy vertical; >16.5s ataque estacionado largo."
  },
  SecPossDef: {
    title: "Duración Posesión Defensiva (s/Pos Def)",
    tip: "Segundos promedio que tarda el rival en finalizar su posesión.",
    desc: "Mide cuánto logra consumir o incomodar la defensa al ataque adversario.",
    formula: "s/Pos Def = Σ Duración Posesiones Rivales / Total",
    read: ">16.5s indica defensas disciplinadas que llevan al límite del reloj."
  },
  EarlyEfg: {
    title: "Efectividad en Transición (eFG% 0–7s)",
    tip: "eFG% en lanzamientos tomados dentro de los primeros 7 segundos.",
    desc: "Mide qué tan letal es el equipo cuando corre la cancha y finaliza temprano.",
    formula: "eFG% (0–7s) = ((FGM + 0.5·3PM) / FGA) × 100 en ≤7s",
    read: ">56% indica un ataque de transición muy peligroso."
  },
  MidEfg: {
    title: "Efectividad en Ataque Primario (eFG% 8–15s)",
    tip: "eFG% en el tramo medio del reloj de posesión (8–15s).",
    desc: "Evalúa la ejecución de sistemas iniciales y primeras lecturas en 5 vs 5.",
    formula: "eFG% (8–15s) = ((FGM + 0.5·3PM) / FGA) × 100 entre 8–15s",
    read: "Refleja la calidad de la ofensiva organizada."
  },
  LateEfg: {
    title: "Efectividad al Límite (eFG% 16–24s)",
    tip: "eFG% en el último tercio del reloj (16–24s).",
    desc: "Mide cuánto sostiene su precisión el equipo al resolver sobre el cierre de 24s.",
    formula: "eFG% (16–24s) = ((FGM + 0.5·3PM) / FGA) × 100 en ≥16s",
    read: "<44% sugiere presionar y cambiar para llevar al rival al límite del reloj."
  },
  OppEarly: {
    title: "Defensa: Tiros Rivales en Transición (% 0–7s)",
    tip: "Porcentaje de tiros que el rival logra tomar en los primeros 7 segundos.",
    desc: "Mide cuánto concede la defensa en contraataque antes de replegarse.",
    formula: "Def % 0–7s = (FGA rivales ≤7s / Total FGA rivales) × 100",
    read: "<18% buen balance defensivo; >25% vulnerabilidad al contraataque."
  },
  OppLate: {
    title: "Defensa: Tiros Rivales al Límite (% 16–24s)",
    tip: "Porcentaje de tiros que el rival toma entre los 16 y 24 segundos.",
    desc: "Mide la capacidad de la defensa para frenar primeras opciones y obligar a tirar forzado.",
    formula: "Def % 16–24s = (FGA rivales ≥16s / Total FGA rivales) × 100",
    read: "Cuanto más alto, mejor control defensivo del reloj."
  },
  PunishDef: {
    title: "Punish Speed Defensivo (s Castigo Recibido)",
    tip: "Segundos promedio que tarda el rival en anotar tras una pérdida propia.",
    desc: "Expone fallas en el balance defensivo inmediato tras perder la pelota.",
    formula: "s Castigo = Σ Segundos hasta canasta rival post-TOV / Canastas",
    read: "<6.5s alerta sobre pérdidas que terminan en canasta fácil."
  },
  PunishOff: {
    title: "Punish Speed Ofensivo (s Castigo Propio)",
    tip: "Segundos promedio que tarda el equipo en anotar tras recuperar balón.",
    desc: "Cuantifica la velocidad para convertir en contraataque tras robar o forzar pérdida.",
    formula: "s Castigo Of = Σ Segundos hasta canasta propia post-TOV rival / Canastas",
    read: "<7.0s refleja equipos muy rápidos para castigar errores rivales."
  },
  NetFresh: {
    title: "Net Rating Min 1–5 (Cuarto Fresco)",
    tip: "Diferencial neto cada 100 posesiones en los primeros 5 min de cada cuarto.",
    desc: "Evalúa el rendimiento colectivo en la primera mitad de cada período.",
    formula: "Net (Min 1–5) = ORtg − DRtg en primeros 5 min de Q1–Q4",
    read: "Línea base para comparar con el cierre del cuarto."
  },
  NetTired: {
    title: "Net Rating Min 6–10 (Cierre / Desgaste)",
    tip: "Diferencial neto cada 100 posesiones en los últimos 5 min de cada cuarto.",
    desc: "Mide el rendimiento cuando pesan la fatiga y las rotaciones de banco.",
    formula: "Net (Min 6–10) = ORtg − DRtg en últimos 5 min de Q1–Q4",
    read: "Equipos con banca larga suelen sostener o mejorar este tramo."
  },
  FatigueDelta: {
    title: "Curva de Desgaste (Δ Net Min 6–10 vs 1–5)",
    tip: "Diferencia de Net Rating entre los últimos 5 min y los primeros 5 min del cuarto.",
    desc: "Aísla la caída o mejora colectiva a medida que avanza cada cuarto.",
    formula: "Δ Desgaste = Net (Min 6–10) − Net (Min 1–5)",
    read: "<-6.0 indica equipos que se caen en cierres de cuarto; positivo indica gran banca."
  },
  TovFresh: {
    title: "Tasa de Pérdidas Min 1–5 (TOV% 1–5m)",
    tip: "Porcentaje de pérdidas en los primeros 5 min de cada cuarto.",
    desc: "Evalúa el cuidado del balón con los jugadores frescos.",
    formula: "TOV% (1–5m) = (TOV / (FGA + 0.44·FTA + TOV)) × 100",
    read: "Línea base para contrastar con el cierre del cuarto."
  },
  TovTired: {
    title: "Tasa de Pérdidas Min 6–10 (TOV% 6–10m)",
    tip: "Porcentaje de pérdidas en los últimos 5 min de cada cuarto.",
    desc: "Mide el cuidado del balón cuando llegan la fatiga y la rotación.",
    formula: "TOV% (6–10m) = (TOV / (FGA + 0.44·FTA + TOV)) × 100",
    read: "Un salto fuerte respecto de Min 1–5 alerta sobre desgaste o fragilidad del banco."
  },
  PtsPerOrb: {
    title: "Eficiencia por Rebote Ofensivo (Pts/ORB)",
    tip: "Puntos de segunda oportunidad por cada rebote ofensivo capturado.",
    desc: "Mide si los rebotes ofensivos se transforman en canastas inmediatas.",
    formula: "Pts/ORB = Puntos de 2da Oportunidad / Total ORB",
    read: ">1.10 refleja enorme eficacia tras rebote ofensivo."
  },
  OppTovPct: {
    title: "Pérdidas Forzadas al Rival (Opp TOV%)",
    tip: "Porcentaje de posesiones rivales que terminan en pérdida.",
    desc: "Evalúa la presión defensiva colectiva y la disrupción sobre el ataque rival.",
    formula: "Opp TOV% = TOV_rival / (FGA_rival + 0.44·FTA_rival + TOV_rival)",
    read: ">17% identifica defensas muy agresivas sobre el balón."
  },
  LiveTovPct: {
    title: "% Pérdidas Vivas (Robos / Pérdidas Forzadas)",
    tip: "Proporción de pérdidas rivales provenientes de robos directos.",
    desc: "Distingue robos en vivo (transición inmediata) de pérdidas de balón muerto.",
    formula: "% Pérd. Vivas = (Robos propios / Pérdidas forzadas) × 100",
    read: ">55% indica alta agresividad en líneas de pase."
  },
  OppRimFreq: {
    title: "Disuasión: Frecuencia Rival en Aro (Def Aro%)",
    tip: "Porcentaje de tiros rivales permitidos cerca del aro (menor es mejor).",
    desc: "Mide cuánto logra proteger la pintura la defensa para impedir llegadas al aro.",
    formula: "Def Aro% = (FGA rivales en Aro / Total FGA rivales) × 100",
    read: "<28% refleja excelente disuasión interior."
  },
  OppRimFg: {
    title: "Protección de Aro: Acierto Rival (Def Aro FG%)",
    tip: "Porcentaje de acierto concedido al rival en la zona restringida (menor es mejor).",
    desc: "Evalúa la verticalidad e intimidación defensiva cerca del cesto.",
    formula: "Def Aro FG% = (FGM rivales en Aro / FGA rivales en Aro) × 100",
    read: "<56% denota fuerte protección del aro."
  },
  PfdPg: {
    title: "Faltas Provocadas (PFD / PJ)",
    tip: "Promedio de faltas recibidas por partido.",
    desc: "Cuantifica la agresividad para generar contacto y poner al rival en penalización.",
    formula: "PFD/PJ = Total Faltas Recibidas / PJ",
    read: ">20 por partido suele condicionar la rotación rival."
  },
  PfPg: {
    title: "Faltas Cometidas (PF / PJ)",
    tip: "Promedio de faltas personales cometidas por partido (menor es mejor).",
    desc: "Mide la disciplina defensiva del equipo o jugador.",
    formula: "PF/PJ = Total Faltas Cometidas / PJ",
    read: ">21 aumenta el riesgo de entregar bonus temprano."
  },
  FoulDiff: {
    title: "Balance de Faltas (PFD − PF)",
    tip: "Diferencia neta entre faltas provocadas y faltas cometidas por partido.",
    desc: "Resume si el equipo gana o pierde la batalla física del contacto arbitral.",
    formula: "Balance = PFD/PJ − PF/PJ",
    read: "Positivo = genera más faltas de las que comete."
  },
  FoulDiff40: {
    title: "Balance de Faltas cada 40m (PFD−PF/40)",
    tip: "Diferencia entre faltas provocadas y cometidas proyectada a 40 min.",
    desc: "Mide el saldo de disciplina y generación de contacto normalizado por tiempo.",
    formula: "((PFD − PF) / Minutos) × 40",
    read: "+3.0 o más identifica jugadores que cargan de faltas al rival."
  },
  FoulTrouble: {
    title: "Riesgo de Foul Trouble (% ≥4 Faltas)",
    tip: "Porcentaje de partidos en los que el jugador cometió 4 o más faltas.",
    desc: "Alerta de scouting para detectar jugadores clave que suelen condicionarse por faltas.",
    formula: "% ≥4F = (Partidos con PF ≥ 4 / PJ) × 100",
    read: ">35% en un titular rival sugiere atacarlo en el Q1."
  },
  ShotQuality: {
    title: "eFG% Esperado por Zonas (x-eFG%)",
    tip: "eFG% que tendría un equipo promedio tirando desde las mismas zonas.",
    desc: "Mide la calidad pura de la selección espacial de tiros ponderando por el eFG% promedio de la liga en cada zona.",
    formula: "x-eFG% = Σ (Tiros Zona / Total Tiros) × eFG%_Liga_Zona",
    read: ">51% indica muy buena dieta de tiros (aro y triples)."
  },
  ShotMaking: {
    title: "Shot Making (eFG% Real − x-eFG%)",
    tip: "Diferencia entre el eFG% real y el esperado según ubicación de tiro.",
    desc: "Aísla la ejecución y talento tirador por encima o debajo de la dificultad espacial.",
    formula: "Shot Making = eFG% Real − x-eFG%",
    read: "Positivo (+2 pp) indica gran ejecución; en defensa, negativo significa excelente contestación."
  },
  MaxRun: {
    title: "Máximo Parcial a Favor",
    tip: "Mayor racha consecutiva de puntos sin respuesta rival en la temporada.",
    desc: "Mide la capacidad explosiva del equipo para quebrar partidos en pocos minutos.",
    formula: "Máx. racha ininterrumpida de puntos a favor (PBP)",
    read: "Valores altos (>14) muestran poder de fuego para abrir brechas rápidas."
  },
  OppEfg: {
    title: "eFG% Permitido al Rival (Opp eFG%)",
    tip: "Efectividad de campo concedida a los rivales ajustando triples por 1.5× (menor es mejor).",
    desc: "Primer Factor Defensivo: mide cuánto aciertan los rivales contra esta defensa ponderando el valor extra del triple.",
    formula: "Opp eFG% = ((FGM_rival + 0.5 × 3PM_rival) / FGA_rival) × 100",
    read: "Debajo de 47% marca una defensa élite cerrando tiros; encima de 52% expone concesiones de tiro cómodas."
  },
  OppFg3: {
    title: "3P% Permitido al Rival (Opp 3P%)",
    tip: "Porcentaje de acierto en triples concedido a los rivales (menor es mejor).",
    desc: "Mide la eficacia rival desde la línea de 3 puntos frente a la defensa del equipo.",
    formula: "Opp 3P% = (3PM_rival / 3PA_rival) × 100",
    read: "Cruzar siempre con Opp 3PAr: un rival puede tener 3P% bajo por azar, pero permitir alto volumen es riesgo real."
  },
  OppFg3Rate: {
    title: "Frecuencia 3P Permitida (Opp 3PAr)",
    tip: "Porcentaje de tiros de campo rivales que fueron triples.",
    desc: "Mide cuánto volumen exterior concede o induce el esquema defensivo (drop, zonas, ayudas cerradas).",
    formula: "Opp 3PAr = (3PA_rival / FGA_rival) × 100",
    read: "Valores >42% señalan defensas que cierran pintura pero conceden mucho perímetro."
  },
  OppFtr: {
    title: "Tasa de Libres Concedida (Opp FTr)",
    tip: "Tiros libres rivales por cada tiro de campo rival (menor es mejor).",
    desc: "Cuarto Factor Defensivo: cuantifica cuánto regala la defensa desde la línea de tiros libres.",
    formula: "Opp FTr = FTA_rival / FGA_rival",
    read: "Debajo de 0.24 refleja excelente defensa sin hacer falta; encima de 0.34 regala puntos fáciles."
  },
  SOS: {
    title: "Fuerza de Calendario (SOS)",
    tip: "Nivel promedio (en Net Rating ajustado) de los rivales enfrentados.",
    desc: "Calculado con un sistema SRS iterativo sobre la red real de partidos disputados. Especialmente clave en torneos con zonas desparejas como Liga Federal.",
    formula: "SOS = Promedio(Adj. Net Rating de los rivales enfrentados)",
    read: "Positivo = calendario/zona más exigente que la media del torneo; negativo = rivales más accesibles."
  },
  AdjNet: {
    title: "Net Rating Ajustado (SRS)",
    tip: "Net Rating corregido por la fuerza de los rivales enfrentados (Net + SOS).",
    desc: "Ajusta el diferencial neto cada 100 posesiones por la dificultad real del calendario/zona para comparar clubes en igualdad de condiciones.",
    formula: "Adj. Net = Net Rating + SOS",
    read: "Mejor predictor de jerarquía real entre equipos de distintas zonas que el récord bruto."
  },
  CloseRecord: {
    title: "Partidos Cerrados (Margen ≤ 5 pts)",
    tip: "Récord de victorias y derrotas en partidos definidos por 5 puntos o menos.",
    desc: "Evalúa la ejecución real en finales cerrados más allá del promedio global de puntos.",
    formula: "G-P en partidos con |Pts Favor − Pts Contra| ≤ 5",
    read: "Distingue equipos que saben cerrar partidos apretados de equipos que ganan holgado pero sufren en el cierre."
  },
  Ast2Pct: {
    title: "% Dobles Asistidos",
    tip: "Porcentaje de conversiones de 2 puntos recibidas tras asistencia.",
    desc: "Separa la finalización creada por compañeros (cortes, pick & roll, descargas) de la creación propia tras drible.",
    formula: "(2PM asistidos / 2PM totales) × 100",
    read: ">60% perfil finalizador/cortador; <35% creador desde el bote."
  },
  Ast3Pct: {
    title: "% Triples Asistidos (Catch & Shoot)",
    tip: "Porcentaje de triples convertidos tras pase de un compañero.",
    desc: "Permite distinguir tiradores Catch & Shoot puros de generadores que lanzan triples tras drible (Pull-up).",
    formula: "(3PM asistidos / 3PM totales) × 100",
    read: ">75% tirador de recepción (negar pase y cerrar línea); <55% amenaza tras drible (pasar cortinas por arriba)."
  }
};

/* ========== DECODIFICACIÓN COMPACTA DE TIROS Y PROMEDIOS DE LIGA ========== */
let leagueZoneAvg = {};

function ensureShotsDecoded(ds) {
  if (!ds || ds.shots) return;
  const lk = ds.shots_lookups || {};
  const fams = lk.families || [];
  const teams = lk.teams || {};
  const confs = lk.team_confs || {};
  const players = lk.players || {};
  const sides = ['', '-IZ', '-DE'];
  const phases = ['REGULAR', 'PLAYOFF'];
  ds.shots = (ds.shots_compact || []).map(r => ({
    team_id: r[0],
    team_name: teams[String(r[0])] || `Equipo ${r[0]}`,
    conference: confs[String(r[0])] || 'Sin Zona',
    defending_team_id: r[1] || null,
    defending_team_name: r[1] ? (teams[String(r[1])] || `Equipo ${r[1]}`) : null,
    defending_conference: r[1] ? (confs[String(r[1])] || 'Sin Zona') : 'Sin Zona',
    player_id: r[2] || null,
    player_name: r[2] ? (players[String(r[2])] || `#${r[2]}`) : 'Sin registro',
    period: r[3],
    shot_value: r[4],
    made: r[5] === 1,
    coord_x: r[6],
    coord_y: r[7],
    shot_family: fams[r[8]] || 'Pintura',
    phase: phases[r[9]] || 'REGULAR',
    zone_code: sides[r[10]] || '',
    game_id: r[11]
  }));
}

function recomputeLeagueZoneAvg() {
  leagueZoneAvg = {};
  const shots = DATA.shots || [];
  const total = Math.max(1, shots.length);
  shots.forEach(s => {
    const k = s.shot_family;
    if (!leagueZoneAvg[k]) leagueZoneAvg[k] = { att: 0, made: 0, pts: 0 };
    leagueZoneAvg[k].att++;
    if (s.made) {
      leagueZoneAvg[k].made++;
      leagueZoneAvg[k].pts += (s.shot_value || 2);
    }
  });
  Object.values(leagueZoneAvg).forEach(z => {
    z.freq = (z.att / total) * 100;
    z.fg = z.att ? (z.made / z.att) * 100 : 0;
    z.efg = z.att ? ((z.pts / 2) / z.att) * 100 : 0;
  });
}

/* ========== ESTADO GLOBAL ========== */
const state = {
  leagueKey: null,
  mainView: 'teams-hub',
  zone: 'ALL',
  dirZone: 'ALL',
  dirSort: 'RANK',
  activeTeam: null,
  profileSubTab: 'resumen',
  profilePhase: 'ALL',
  rankScope: 'TORNEO',
  gamesCardTab: 'RECENT',
  rosterPosFilter: 'ALL',
  rosterSort: { col: 'game_score', dir: 'desc' },
  standingsView: 'ZONES',
  spotlightPid: null,
  spotlightShotMode: 'BOTH',
  sectionPhase: { overview: 'ALL', players: 'ALL' },
  teamSort: { col: 'net_rtg', dir: 'desc' },
  teamTablePreset: 'CORE',
  playerSort: { col: 'game_score', dir: 'desc' },
  rosterPreset: 'CORE',
  playersPreset: 'CORE',
  playerStatScale: 'PER_GAME',
  playersPage: 1,
  playersPageSize: 60,
  drawerTab: 'profile',
  drawerPid: null,
  cmpCrossLeague: false,
  posFilter: 'ALL',
  roleFilter: 'ALL',
  pctSameRole: true,
  pctSamePos: true,
  simTargetPid: null,
  simTargetLeagues: null,
  simWeights: { creation: 30, efficiency: 20, shooting: 25, defense: 15, physical: 10 },
  simTraits: { ppg: 0, apg: 0, avg_ts_pct: 0, fg3_rate: 0, assisted_fg3_pct: 0, reb_per_40: 0, stocks: 0, avg_tov_pct: 0, height_cm: 0 },
  fitCandidatePid: null,
  fitCandidateLeague: null,
  fitSwapPid: null,
  fitRecPos: 'ALL',
  fitRecLeague: 'ALL',
  fitRecRole: 'ALL',
  cmpPlayerAPid: null,
  cmpPlayerBPid: null,
  shotMode: 'ZONES',
  shotScale: 'PER_GAME',
  shotSide: 'OFF',
  prematchCourtSide: 'OFF',
  minLineupMin: 0,
  showAllLineups: false,
  lineupSort: { col: 'minutes', dir: 'desc' },
  onOffSort: { col: 'on_min', dir: 'desc' },
  assistSort: { col: 'ast', dir: 'desc' },
  synSort: { col: 'delta_fga_40', dir: 'desc' },
  rotMinute: 24
};

/* ========== TOOLTIPS, GLOSARIO Y MODALES ========== */
const tipEl = document.getElementById('floatingTip');

function bindTooltips(root = document) {
  root.querySelectorAll('.metric-help').forEach(el => {
    if (el.dataset.bound) return;
    el.dataset.bound = '1';
    el.addEventListener('mouseenter', () => {
      const m = METRICS[el.dataset.metric];
      if (!m) return;
      tipEl.innerHTML = `<strong style="color:#fbbf24">${m.title}</strong><br>${m.tip}<div style="margin-top:4px;font-size:0.64rem;color:#94a3b8">Clic para ver fórmula y lectura táctica</div>`;
      tipEl.style.display = 'block';
      positionTip(el);
    });
    el.addEventListener('mouseleave', () => { tipEl.style.display = 'none'; });
    el.addEventListener('click', ev => {
      ev.stopPropagation();
      tipEl.style.display = 'none';
      openMetricModal(el.dataset.metric);
    });
  });
}

function positionTip(el) {
  const r = el.getBoundingClientRect();
  const tw = tipEl.offsetWidth || 215;
  const th = tipEl.offsetHeight || 64;
  let left = r.left + r.width / 2 - tw / 2;
  left = Math.max(10, Math.min(window.innerWidth - tw - 10, left));
  let top = r.top - th - 10;
  if (top < 10) top = r.bottom + 10;
  tipEl.style.left = `${left}px`;
  tipEl.style.top = `${top}px`;
}

function openMetricModal(key) {
  const m = METRICS[key];
  if (!m) return;
  document.getElementById('mTitle').textContent = m.title;
  document.getElementById('mDesc').textContent = m.desc;
  document.getElementById('mFormula').textContent = m.formula;
  document.getElementById('mRead').textContent = m.read;
  document.getElementById('metricModal').classList.add('open');
}
function closeMetricModal() { document.getElementById('metricModal').classList.remove('open'); }

function openCourtZoom(sourceSvgId) {
  const src = document.getElementById(sourceSvgId);
  const dst = document.getElementById('zoomCourtSvg');
  if (!src || !dst) return;
  dst.innerHTML = src.innerHTML;
  const zTbl = document.getElementById('zoomZoneTable');
  const titleEl = document.getElementById('courtZoomTitle');
  if (sourceSvgId === 'fibaCourtSvg') {
    const pSel = document.getElementById('shotPlayerSelect');
    const pTxt = pSel && pSel.value !== 'ALL' ? ` · ${pSel.options[pSel.selectedIndex].text}` : '';
    titleEl.textContent = `Mapa de Tiros FIBA · ${state.activeTeam || ''}${pTxt}`;
    zTbl.innerHTML = document.getElementById('zoneTable').innerHTML;
  } else if (sourceSvgId === 'spotlightCourtSvg') {
    titleEl.textContent = `Mapa de Tiros FIBA · ${window._spotlightPlayerName || 'Jugador'}`;
    zTbl.innerHTML = window._spotlightZoneTableHtml || '';
  } else {
    titleEl.textContent = `Mapa de Tiros FIBA · ${window._drawerPlayerName || 'Jugador'}`;
    zTbl.innerHTML = window._drawerZoneTableHtml || '';
  }
  bindTooltips(zTbl);
  dst.querySelectorAll('.court-zone, .court-pill').forEach(el => {
    el.addEventListener('mouseenter', () => highlightCourtZone(el.dataset.zone));
    el.addEventListener('mouseleave', () => clearCourtZoneHighlight());
  });
  document.getElementById('courtZoomModal').classList.add('open');
}
function closeCourtZoom() { document.getElementById('courtZoomModal').classList.remove('open'); }

function openTeamFixtureModal() {
  if (!state.activeTeam) return;
  const t = findActiveTeamObj();
  const games = (DATA.team_games && DATA.team_games[state.activeTeam]) || [];
  document.getElementById('fixtureModalTitle').innerHTML = `<span class="team-inline">${teamLogoHtml(t || state.activeTeam, 26)} Fixture Completo · ${state.activeTeam} (${games.length} PJ)</span>`;
  document.getElementById('fixtureModalBody').innerHTML = games.length
    ? games.map(g => renderGameRowHtml(g)).join('')
    : '<div class="upcoming-empty">Sin partidos registrados para este equipo.</div>';
  document.getElementById('fixtureModal').classList.add('open');
}
function closeTeamFixtureModal() { document.getElementById('fixtureModal').classList.remove('open'); }

function closeGameBoxscoreModal() { document.getElementById('gameBoxscoreModal')?.classList.remove('open'); }

let _toastTimer = null;
function showToast(msg, durationMs = 2400) {
  const el = document.getElementById('toastNotice');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove('show'), durationMs);
}

let _suppressHashSync = false;
function syncUrlHash() {
  if (_suppressHashSync || !state.leagueKey) return;
  const params = new URLSearchParams();
  params.set('league', state.leagueKey);
  if (state.mainView) params.set('view', state.mainView);
  if (state.mainView === 'teams-hub' && state.activeTeam) {
    params.set('team', state.activeTeam);
    if (state.profileSubTab && state.profileSubTab !== 'resumen') params.set('sub', state.profileSubTab);
  } else if (state.mainView === 'prematch') {
    const a = document.getElementById('preTeamA')?.value;
    const b = document.getElementById('preTeamB')?.value;
    if (a) params.set('a', a);
    if (b) params.set('b', b);
  } else if (state.mainView === 'compare') {
    const a = document.getElementById('cmpTeamA')?.value;
    const b = document.getElementById('cmpTeamB')?.value;
    if (a) params.set('a', a);
    if (b) params.set('b', b);
  }
  if (state.drawerPid && document.getElementById('playerDrawer')?.classList.contains('open')) {
    params.set('player', String(state.drawerPid));
  }
  const nextHash = '#' + params.toString();
  if (window.location.hash !== nextHash) {
    try { history.replaceState(null, '', nextHash); } catch (_) { window.location.hash = nextHash; }
  }
}

async function restoreFromUrlHash() {
  const raw = (window.location.hash || '').replace(/^#/, '');
  if (!raw) return false;
  const params = new URLSearchParams(raw);
  const lk = params.get('league');
  if (!lk || !getManifestKeys().includes(lk)) return false;
  _suppressHashSync = true;
  try {
    await enterLeague(lk);
    const view = params.get('view') || 'teams-hub';
    const team = params.get('team');
    const sub = params.get('sub');
    if (view === 'teams-hub' && team) {
      if (sub) state.profileSubTab = sub;
      openTeamProfile(team);
    } else if (['overview', 'scouting', 'compare', 'prematch'].includes(view)) {
      if (view === 'prematch') {
        const a = params.get('a'), b = params.get('b');
        if (a && document.getElementById('preTeamA')) document.getElementById('preTeamA').value = a;
        if (b && document.getElementById('preTeamB')) document.getElementById('preTeamB').value = b;
      } else if (view === 'compare') {
        const a = params.get('a'), b = params.get('b');
        if (a && document.getElementById('cmpTeamA')) document.getElementById('cmpTeamA').value = a;
        if (b && document.getElementById('cmpTeamB')) document.getElementById('cmpTeamB').value = b;
      }
      switchMainView(view);
    }
    const pid = params.get('player');
    if (pid) openPlayerDrawer(Number(pid));
  } finally {
    _suppressHashSync = false;
  }
  return true;
}

function copyCurrentShareLink() {
  syncUrlHash();
  const url = window.location.href;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => showToast('Enlace directo copiado al portapapeles')).catch(() => showToast('Copiá la URL desde la barra del navegador'));
  } else {
    showToast('Copiá la URL desde la barra del navegador');
  }
}

function syncPlayoffPhaseButtons() {
  const hasPo = (DATA?.meta?.playoff_games_count || 0) > 0;
  ['profilePhaseSeg', 'overviewPhaseSeg', 'playersPhaseSeg'].forEach(id => {
    const seg = document.getElementById(id);
    if (!seg) return;
    const poBtn = seg.querySelector('[data-phase="PLAYOFF"]');
    if (!poBtn) return;
    poBtn.disabled = !hasPo;
    poBtn.title = hasPo ? `Playoffs (${DATA.meta.playoff_games_count} PJ)` : 'Sin partidos de Playoffs registrados en esta temporada';
    if (!hasPo && poBtn.classList.contains('active')) {
      poBtn.classList.remove('active');
      seg.querySelector('[data-phase="ALL"]')?.classList.add('active');
    }
  });
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeMetricModal();
    closeCourtZoom();
    closeTeamFixtureModal();
    closeGameBoxscoreModal();
    closePlayerDrawer();
  }
});

/* ========== HELPERS VISUALES Y RANKINGS ========== */
function mLabel(text, key) {
  return `<span class="metric-help" data-metric="${key}">${text}</span>`;
}

function normText(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function f1(v, fallback = '—') {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return fallback;
  return Number(v).toFixed(1);
}
function f2(v, fallback = '—') {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return fallback;
  return Number(v).toFixed(2);
}
function fp1(v, fallback = '—') {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return fallback;
  return `${Number(v).toFixed(1)}%`;
}
function fs1(v, fallback = '—') {
  if (v === null || v === undefined || Number.isNaN(Number(v))) return fallback;
  const n = Number(v);
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}`;
}
function fmtHeight(cm) {
  const n = Number(cm);
  if (!n || Number.isNaN(n) || n < 140 || n > 245) return '';
  return `${(n / 100).toFixed(2).replace('.', ',')} m`;
}

function pctPill(val, pct) {
  const p = pct ?? 50;
  const tier = p >= 80 ? 'pct-5' : p >= 60 ? 'pct-4' : p >= 40 ? 'pct-3' : p >= 20 ? 'pct-2' : 'pct-1';
  return `<span class="pct ${tier}" title="Percentil ${p}">${val}</span>`;
}

function pctColorHex(pct) {
  if (pct >= 80) return '#047857';
  if (pct >= 60) return '#1d4ed8';
  if (pct >= 40) return '#78716c';
  if (pct >= 20) return '#b45309';
  return '#be123c';
}

function pctColorTier(pct) {
  if (pct >= 80) return '#047857';
  if (pct >= 60) return '#0f766e';
  if (pct >= 40) return '#78716c';
  if (pct >= 20) return '#d97706';
  return '#be123c';
}

function divBarHtml(val, maxAbs = 25, suffix = '') {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '<span style="color:var(--text-muted)">—</span>';
  const n = Number(val);
  const pct = Math.min(50, (Math.abs(n) / maxAbs) * 50);
  const pos = n >= 0;
  const sign = n > 0 ? '+' : '';
  return `<div class="div-bar-cell">
    <span class="${pos ? 'pos-txt' : 'neg-txt'}">${sign}${n.toFixed(1)}${suffix}</span>
    <div class="div-track">
      <div class="div-center"></div>
      <div class="${pos ? 'div-fill-pos' : 'div-fill-neg'}" style="width:${pct.toFixed(1)}%"></div>
    </div>
  </div>`;
}

function lookupTeamObj(teamOrName) {
  if (teamOrName && typeof teamOrName === 'object') return teamOrName;
  const name = String(teamOrName || '');
  let t = (DATA.teams_summary || []).find(x => x.team_name === name);
  if (!t && typeof DATASETS !== 'undefined') {
    for (const ds of Object.values(DATASETS)) {
      t = (ds.teams_summary || []).find(x => x.team_name === name);
      if (t) break;
    }
  }
  return t || null;
}

function teamLogoHtml(teamOrName, size = 24, explicitUrl = '') {
  const t = lookupTeamObj(teamOrName);
  const name = (t && t.team_name) || (typeof teamOrName === 'string' ? teamOrName : '');
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
  const url = explicitUrl || (t && t.logo_url) || '';
  if (!url) {
    return `<span class="team-logo-fallback" style="width:${size}px;height:${size}px;font-size:${Math.max(9, Math.round(size * 0.34))}px">${initials}</span>`;
  }
  return `<img class="team-logo" src="${url}" alt="${name}" loading="lazy" style="width:${size}px;height:${size}px" onerror="this.outerHTML='<span class=\\'team-logo-fallback\\' style=\\'width:${size}px;height:${size}px\\'>${initials}</span>'">`;
}

function playerPhotoHtml(p, size = 28, alwaysShow = false) {
  const url = p && p.photo_url ? p.photo_url : '';
  if (!url && !alwaysShow) return '';
  const name = (p && p.full_name) || '';
  const initials = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';
  if (!url) {
    return `<span class="player-avatar-fallback" style="width:${size}px;height:${size}px">${initials}</span>`;
  }
  return `<img class="player-avatar" src="${url}" alt="${name}" loading="lazy" style="width:${size}px;height:${size}px" onerror="this.outerHTML='<span class=\\'player-avatar-fallback\\' style=\\'width:${size}px;height:${size}px\\'>${initials}</span>'">`;
}

function inZone(item) {
  return state.zone === 'ALL' || item.conference === state.zone;
}

function getProfileBundle() {
  const ph = state.profilePhase || 'ALL';
  if (ph === 'ALL') return DATA;
  return (DATA.phases && DATA.phases[ph]) || DATA;
}

function getPhaseData(sec) {
  const ph = (state.sectionPhase && state.sectionPhase[sec]) || 'ALL';
  if (ph === 'ALL') return DATA;
  return (DATA.phases && DATA.phases[ph]) || DATA;
}

function findActiveTeamObj() {
  const src = getProfileBundle();
  return (src.teams_summary || []).find(t => t.team_name === state.activeTeam)
    || (DATA.teams_summary || []).find(t => t.team_name === state.activeTeam)
    || null;
}

function computeRankInfo(pool, teamObj, field, higherIsBetter = true) {
  const valid = pool.filter(x => x[field] !== null && x[field] !== undefined && !Number.isNaN(Number(x[field])));
  const val = teamObj ? teamObj[field] : null;
  if (!valid.length || val === null || val === undefined) {
    return { rank: null, total: valid.length, pct: 50, avg: null, tier: 3 };
  }
  const sorted = [...valid].sort((a, b) => higherIsBetter ? (Number(b[field]) - Number(a[field])) : (Number(a[field]) - Number(b[field])));
  let rank = sorted.findIndex(x => x.team_name === teamObj.team_name) + 1;
  if (rank <= 0) rank = Math.ceil(valid.length / 2);
  const pct = valid.length <= 1 ? 50 : Math.max(1, Math.min(99, Math.round(((valid.length - rank) / (valid.length - 1)) * 98 + 1)));
  const avg = valid.reduce((a, x) => a + Number(x[field]), 0) / valid.length;
  const tier = pct >= 80 ? 5 : pct >= 60 ? 4 : pct >= 40 ? 3 : pct >= 20 ? 2 : 1;
  return { rank, total: valid.length, pct, avg, tier };
}

/* ========== CARGA BAJO DEMANDA DE LIGAS Y FASES (MOBILE + DESKTOP) ========== */
const _leagueFetchMap = {};
const _phaseFetchMap = {};
let _searchIndexCache = null;
let _searchIndexPromise = null;
let _loadingCounter = 0;

function showDataLoading(msg = 'Cargando datos del torneo…') {
  _loadingCounter++;
  const ov = document.getElementById('dataLoadingOverlay');
  const txt = document.getElementById('dataLoadingMsg');
  if (txt) txt.textContent = msg;
  if (ov) ov.style.display = 'flex';
}

function hideDataLoading() {
  _loadingCounter = Math.max(0, _loadingCounter - 1);
  if (_loadingCounter === 0) {
    const ov = document.getElementById('dataLoadingOverlay');
    if (ov) ov.style.display = 'none';
  }
}

function getManifestKeys() {
  const m = typeof LEAGUE_MANIFEST !== 'undefined' ? LEAGUE_MANIFEST : {};
  const keys = Object.keys(m);
  if (keys.length) return ['lnb', 'argentina', 'desarrollo', 'federal'].filter(k => m[k]);
  return ['lnb', 'argentina', 'desarrollo', 'federal'].filter(k => typeof DATASETS !== 'undefined' && DATASETS[k]);
}

function getMissingLeagueKeys() {
  return getManifestKeys().filter(k => !DATASETS[k]);
}

async function ensureLeagueLoaded(key, showUi = true) {
  if (!key) return null;
  if (DATASETS[key]) return DATASETS[key];
  const info = typeof LEAGUE_MANIFEST !== 'undefined' ? LEAGUE_MANIFEST[key] : null;
  if (!info || !info.dataUrl) return null;
  if (_leagueFetchMap[key]) return _leagueFetchMap[key];

  const label = (info.meta && info.meta.league_name) || key;
  if (showUi) showDataLoading(`Cargando ${label}…`);

  _leagueFetchMap[key] = fetch(info.dataUrl)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${info.dataUrl}`);
      return res.json();
    })
    .then(ds => {
      if (!ds.phases) ds.phases = {};
      DATASETS[key] = ds;
      return ds;
    })
    .catch(err => {
      console.error('Error cargando liga:', key, err);
      if (showUi) {
        if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
          showToast('No se pueden cargar los datos abriendo el HTML como archivo local (file://). Abrilo desde el servidor local (http://localhost:8765/talar_analytics.html) o desde la web.', 7000);
        } else {
          showToast(`No se pudieron cargar los datos de ${label}. Revisá tu conexión e intentá de nuevo.`, 4500);
        }
      }
      return null;
    })
    .finally(() => {
      delete _leagueFetchMap[key];
      if (showUi) hideDataLoading();
    });

  return _leagueFetchMap[key];
}

async function ensurePhaseLoaded(leagueKey, phase, showUi = true) {
  if (!leagueKey || !phase || phase === 'ALL') return DATASETS[leagueKey] || null;
  const base = await ensureLeagueLoaded(leagueKey, showUi);
  if (!base) return null;
  if (!base.phases) base.phases = {};
  if (base.phases[phase]) {
    ensureShotsDecoded(base.phases[phase]);
    return base.phases[phase];
  }
  const info = typeof LEAGUE_MANIFEST !== 'undefined' ? LEAGUE_MANIFEST[leagueKey] : null;
  const url = info && info.phaseUrls && info.phaseUrls[phase];
  if (!url) return base;

  const cacheKey = `${leagueKey}:${phase}`;
  if (_phaseFetchMap[cacheKey]) return _phaseFetchMap[cacheKey];

  const phaseNames = { REGULAR: 'Fase Regular', PLAYOFF: 'Playoffs', TOP25: 'Rivales Top 25%' };
  if (showUi) showDataLoading(`Cargando ${phaseNames[phase] || phase}…`);

  _phaseFetchMap[cacheKey] = fetch(url)
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
      return res.json();
    })
    .then(phData => {
      base.phases[phase] = phData;
      ensureShotsDecoded(phData);
      return phData;
    })
    .catch(err => {
      console.error('Error cargando fase:', cacheKey, err);
      return base;
    })
    .finally(() => {
      delete _phaseFetchMap[cacheKey];
      if (showUi) hideDataLoading();
    });

  return _phaseFetchMap[cacheKey];
}

async function ensureAllLeaguesLoaded(reasonMsg = 'Cargando las 4 ligas…') {
  const missing = getMissingLeagueKeys();
  if (!missing.length) return true;
  showDataLoading(reasonMsg);
  try {
    await Promise.all(missing.map(k => ensureLeagueLoaded(k, false)));
    return true;
  } finally {
    hideDataLoading();
  }
}

async function ensureSearchIndexLoaded() {
  if (_searchIndexCache) return _searchIndexCache;
  if (!getMissingLeagueKeys().length) return null;
  if (_searchIndexPromise) return _searchIndexPromise;
  _searchIndexPromise = fetch('data/search_index.json')
    .then(r => (r.ok ? r.json() : null))
    .then(idx => {
      _searchIndexCache = idx;
      return idx;
    })
    .catch(() => null)
    .finally(() => { _searchIndexPromise = null; });
  return _searchIndexPromise;
}

/* ========== PANTALLA 0: LANDING EDITORIAL ========== */
function renderLanding() {
  const box = document.getElementById('landingLeagueCards');
  if (!box) return;
  const order = getManifestKeys();
  const tierMeta = {
    lnb: { tag: '1ª División · AdC', scope: 'Nacional' },
    argentina: { tag: '2ª División · AdC', scope: 'Nacional' },
    desarrollo: { tag: 'Formativa U21 · AdC', scope: 'Nacional' },
    federal: { tag: '3ª División · CAB', scope: null }
  };
  box.innerHTML = order.map(key => {
    const info = (typeof LEAGUE_MANIFEST !== 'undefined' && LEAGUE_MANIFEST[key]) || DATASETS[key] || {};
    const ds = DATASETS[key] || info;
    const m = ds.meta || {};
    const tm = tierMeta[key] || { tag: 'Torneo Oficial', scope: 'Nacional' };
    const playersCnt = info.players_count !== undefined ? info.players_count : (ds.players_summary || []).length;
    const thirdVal = m.has_zones ? m.zones_count : playersCnt;
    const thirdLbl = m.has_zones ? 'Zonas' : 'Jugadores';
    const freshLbl = m.last_game_date ? `Últ. fecha ${m.last_game_date}` : '2026';
    return `
      <div class="league-card" data-league="${key}" onclick="enterLeague('${key}')" onkeydown="if(event.key==='Enter'||event.key===' ') enterLeague('${key}')" role="button" tabindex="0">
        <div class="league-card-top">
          <span class="league-tier-tag">${tm.tag}</span>
          <span style="font-size:0.68rem;font-weight:600;color:var(--text-muted)">${freshLbl}</span>
        </div>
        <div class="league-card-logo-wrap">
          <img class="league-card-logo" src="${m.logo_uri || ''}" alt="${m.league_name}" />
        </div>
        <div class="league-card-body">
          <h2 class="league-card-title">${m.league_name}</h2>
          <p class="league-card-sub">${m.subtitle || ''}</p>
        </div>
        <div class="league-card-stats">
          <div class="league-stat-cell"><span class="league-stat-num">${m.teams_count}</span><span class="league-stat-lbl">Equipos</span></div>
          <div class="league-stat-cell"><span class="league-stat-num">${m.games_count}</span><span class="league-stat-lbl">Partidos</span></div>
          <div class="league-stat-cell"><span class="league-stat-num">${thirdVal}</span><span class="league-stat-lbl">${thirdLbl}</span></div>
        </div>
        <div class="league-card-cta">
          <span>Explorar torneo</span>
          <span class="cta-arrow">→</span>
        </div>
      </div>
    `;
  }).join('');
}

function goToLanding() {
  document.getElementById('appWorkspace').style.display = 'none';
  document.getElementById('landingScreen').style.display = 'flex';
  try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function enterLeague(key) {
  const ds = await ensureLeagueLoaded(key, true);
  if (!ds) return;
  state.leagueKey = key;
  DATA = ds;
  ensureShotsDecoded(DATA);
  recomputeLeagueZoneAvg();

  state.zone = 'ALL';
  state.dirZone = 'ALL';
  state.activeTeam = null;
  state.profilePhase = 'ALL';
  state.rankScope = 'TORNEO';
  state.spotlightPid = null;
  state.simTargetPid = null;
  state.simTargetLeagues = [key];
  state.fitSwapPid = null;
  state.fitRecPos = 'ALL';
  state.fitRecLeague = 'ALL';
  state.fitRecRole = 'ALL';
  state.cmpPlayerAPid = null;
  state.cmpPlayerBPid = null;

  const sel = document.getElementById('globalLeagueSelect');
  if (sel) sel.value = key;
  const navLogo = document.getElementById('navLeagueLogo');
  if (navLogo) navLogo.src = DATA.meta.logo_uri || '';
  const navSub = document.getElementById('navLeagueSub');
  if (navSub) navSub.textContent = DATA.meta.league_name || '';

  const searchInp = document.getElementById('teamDirSearch');
  if (searchInp) searchInp.value = '';

  initLeagueContext();
  syncPlayoffPhaseButtons();

  document.getElementById('landingScreen').style.display = 'none';
  document.getElementById('appWorkspace').style.display = 'flex';
  switchMainView('teams-hub');
  closeTeamProfile();
  syncUrlHash();
  window.scrollTo({ top: 0 });
}

function onGlobalLeagueChange() {
  const key = document.getElementById('globalLeagueSelect')?.value;
  if (key && getManifestKeys().includes(key)) enterLeague(key);
}

function switchMainView(viewId) {
  state.mainView = viewId;
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const target = document.getElementById(`view-${viewId}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.top-tab').forEach(b => {
    b.classList.toggle('active', b.dataset.view === viewId);
  });

  // Mostrar selector global de zona solo en vistas globales cuando la liga tiene zonas
  const zSel = document.getElementById('globalZoneSelect');
  if (zSel) {
    const showZone = DATA.meta.has_zones && (viewId === 'overview' || viewId === 'scouting');
    zSel.style.display = showZone ? 'inline-block' : 'none';
  }

  if (viewId === 'teams-hub') {
    if (state.activeTeam) renderActiveTeamProfile();
    else renderTeamDirectory();
  } else if (viewId === 'overview') {
    renderOverview();
  } else if (viewId === 'scouting') {
    renderPlayers();
    renderSimExplorer();
    renderPlayersPercentiles();
  } else if (viewId === 'compare') {
    renderCompareTeams();
    renderComparePlayers();
  } else if (viewId === 'prematch') {
    renderPrematch();
  }
  syncUrlHash();
  window.scrollTo({ top: 0 });
}

function onGlobalZoneChange() {
  state.zone = document.getElementById('globalZoneSelect').value;
  populateGlobalDropdowns();
  if (state.mainView === 'overview') renderOverview();
  if (state.mainView === 'scouting') {
    renderPlayers();
    populatePlayerPctSelect();
    renderPlayersPercentiles();
    renderSimExplorer();
  }
}

/* ========== DIRECTORIO DE EQUIPOS CON LOGOS, ZONAS Y BUSCADOR ========== */
function setTeamDirSort(mode, btn) {
  state.dirSort = mode;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderTeamDirectory();
}

function selectDirZone(z) {
  state.dirZone = z;
  renderTeamDirectory();
}

function clearTeamDirSearch() {
  const inp = document.getElementById('teamDirSearch');
  if (inp) { inp.value = ''; inp.focus(); }
  renderTeamDirectory();
}

function renderTeamDirectory() {
  const meta = DATA.meta || {};
  const logoEl = document.getElementById('dirLeagueLogo');
  if (logoEl) logoEl.src = meta.logo_uri || '';
  document.getElementById('dirLeagueTitle').textContent = `${meta.league_name} · Selección de Equipo`;
  document.getElementById('dirLeagueMeta').textContent = `${meta.teams_count} equipos${meta.has_zones ? ` organizados en ${meta.zones_count} zonas` : ''} · Hacé clic en un club para abrir su perfil completo`;

  const searchVal = (document.getElementById('teamDirSearch')?.value || '').trim();
  const clearBtn = document.getElementById('teamDirClear');
  if (clearBtn) clearBtn.style.display = searchVal ? 'flex' : 'none';
  const q = normText(searchVal);

  const allTeams = DATA.teams_summary || [];
  const zones = [...new Set(allTeams.map(t => t.conference).filter(Boolean))].sort();
  const hasZones = zones.length > 1;

  // Pills de zonas para Liga Federal
  const pillsBar = document.getElementById('dirZonePills');
  if (pillsBar) {
    if (hasZones) {
      pillsBar.style.display = 'flex';
      pillsBar.innerHTML = [
        `<button class="zone-pill ${state.dirZone === 'ALL' ? 'active' : ''}" onclick="selectDirZone('ALL')">Todas las Zonas (${allTeams.length})</button>`,
        ...zones.map(z => {
          const cnt = allTeams.filter(t => t.conference === z).length;
          return `<button class="zone-pill ${state.dirZone === z ? 'active' : ''}" onclick="selectDirZone('${z.replace(/'/g, "\\'")}')">${z} (${cnt})</button>`;
        })
      ].join('');
    } else {
      pillsBar.style.display = 'none';
    }
  }

  // Posición real en tabla (por % victorias y Net Rating) para que el badge coincida con el orden de rendimiento
  const standingsSort = (a, b) => (b.wins / Math.max(1, b.gp)) - (a.wins / Math.max(1, a.gp)) || (b.net_rtg - a.net_rtg);
  const globalRankMap = {};
  [...allTeams].sort(standingsSort).forEach((t, i) => { globalRankMap[t.team_name] = i + 1; });

  const filtered = allTeams.filter(t => {
    if (hasZones && state.dirZone !== 'ALL' && t.conference !== state.dirZone) return false;
    if (q && !normText(t.team_name).includes(q) && !normText(t.conference).includes(q)) return false;
    return true;
  });

  const sortFn = (a, b) => state.dirSort === 'ALPHA'
    ? a.team_name.localeCompare(b.team_name, 'es')
    : standingsSort(a, b);

  const container = document.getElementById('teamDirGridContainer');
  if (!filtered.length) {
    container.innerHTML = `<div class="card" style="text-align:center;padding:36px;color:var(--text-muted)">No se encontraron equipos para "<strong>${searchVal}</strong>".</div>`;
    return;
  }

  const renderCard = (t, rankInGroup) => {
    const netCls = t.net_rtg >= 0 ? 'pos' : 'neg';
    const posNum = hasZones ? rankInGroup : globalRankMap[t.team_name];
    const rankLbl = hasZones ? `${posNum}° Zona` : `${posNum}°`;
    const topCls = posNum <= 4 ? 'top-tier' : '';
    const safeName = t.team_name.replace(/'/g, "\\'");
    return `
      <div class="team-logo-card" onclick="openTeamProfile('${safeName}')" onkeydown="if(event.key==='Enter'||event.key===' ') openTeamProfile('${safeName}')" role="button" tabindex="0">
        <span class="team-card-rank ${topCls}">${rankLbl}</span>
        <div class="team-logo-stage">${teamLogoHtml(t, 52)}</div>
        <div class="team-card-name">${t.team_name}</div>
        <div class="team-card-meta">
          <span><strong>${t.wins}-${t.losses}</strong> (${t.gp} PJ)</span>
          <span class="net-mini ${netCls}">${fs1(t.net_rtg)}</span>
        </div>
      </div>
    `;
  };

  if (hasZones) {
    const activeZones = zones.filter(z => filtered.some(t => t.conference === z));
    container.innerHTML = activeZones.map(z => {
      const zAll = allTeams.filter(t => t.conference === z).sort((a, b) => (b.wins / Math.max(1, b.gp)) - (a.wins / Math.max(1, a.gp)) || b.net_rtg - a.net_rtg);
      const zRankMap = {};
      zAll.forEach((t, i) => { zRankMap[t.team_name] = i + 1; });
      const zItems = filtered.filter(t => t.conference === z).sort(sortFn);
      return `
        <div class="zone-section">
          <div class="zone-section-head">
            <h3 class="zone-section-title"><span class="zone-badge-dot"></span>Zona ${z}</h3>
            <span class="zone-count-tag">${zItems.length} ${zItems.length === 1 ? 'equipo' : 'equipos'}</span>
          </div>
          <div class="team-logo-grid">
            ${zItems.map(t => renderCard(t, zRankMap[t.team_name])).join('')}
          </div>
        </div>
      `;
    }).join('');
  } else {
    const items = [...filtered].sort(sortFn);
    container.innerHTML = `<div class="team-logo-grid">${items.map((t, i) => renderCard(t, i + 1)).join('')}</div>`;
  }
}

/* ========== PERFIL COMPLETO DE EQUIPO ========== */
function openTeamProfile(teamName) {
  if (!teamName) return;
  const exists = (DATA.teams_summary || []).some(t => t.team_name === teamName);
  if (!exists) return;
  state.activeTeam = teamName;
  state.spotlightPid = null;
  state.showAllLineups = false;

  // Asegurar que estamos en la vista teams-hub
  if (state.mainView !== 'teams-hub') {
    state.mainView = 'teams-hub';
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-teams-hub').classList.add('active');
    document.querySelectorAll('.top-tab').forEach(b => b.classList.toggle('active', b.dataset.view === 'teams-hub'));
    const zSel = document.getElementById('globalZoneSelect');
    if (zSel) zSel.style.display = 'none';
  }

  document.getElementById('teamDirectoryPane').style.display = 'none';
  document.getElementById('teamProfilePane').style.display = 'block';

  const jumpSel = document.getElementById('profileTeamJump');
  if (jumpSel) jumpSel.value = teamName;

  populateResumenRadarSelect();
  populateTeamShotPlayers();
  renderActiveTeamProfile();
  syncUrlHash();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closeTeamProfile() {
  state.activeTeam = null;
  document.getElementById('teamProfilePane').style.display = 'none';
  document.getElementById('teamDirectoryPane').style.display = 'block';
  renderTeamDirectory();
  syncUrlHash();
}

async function setProfilePhase(phase, btn) {
  state.profilePhase = phase;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  await ensurePhaseLoaded(state.leagueKey, phase, true);
  if (state.profilePhase !== phase) return;
  populateTeamShotPlayers();
  renderActiveTeamProfile();
}

function setRankScope(scope) {
  state.rankScope = scope;
  renderTeamHeroHeader();
  if (state.profileSubTab === 'estadisticas') renderTeamThematicStats();
}

function switchProfileSubTab(sub) {
  state.profileSubTab = sub;
  document.querySelectorAll('#profileSubtabs .profile-subtab').forEach(b => {
    b.classList.toggle('active', b.dataset.sub === sub);
  });
  document.querySelectorAll('.ptab-pane').forEach(p => p.classList.remove('active'));
  const pane = document.getElementById(`ptab-${sub}`);
  if (pane) pane.classList.add('active');

  if (sub === 'resumen') renderTeamResumen();
  else if (sub === 'estadisticas') renderTeamThematicStats();
  else if (sub === 'tiros') renderTeamShots();
  else if (sub === 'plantel') renderTeamRoster();
  else if (sub === 'quintetos') renderTeamLineupsAll();
  syncUrlHash();
}

function renderActiveTeamProfile() {
  renderTeamHeroHeader();
  switchProfileSubTab(state.profileSubTab || 'resumen');
}

function renderTeamHeroHeader() {
  const box = document.getElementById('teamHeroHeader');
  if (!box) return;
  const src = getProfileBundle();
  const allPool = src.teams_summary || [];
  const t = allPool.find(x => x.team_name === state.activeTeam);
  if (!t) {
    box.innerHTML = `<div style="padding:20px;color:var(--text-muted)">El club <strong>${state.activeTeam}</strong> no registra partidos en esta fase (${state.profilePhase}). Probá seleccionando "Todos".</div>`;
    return;
  }

  const hasZones = DATA.meta.has_zones;
  const zonePool = allPool.filter(x => x.conference === t.conference);
  const activePool = (hasZones && state.rankScope === 'ZONA') ? zonePool : allPool;

  // Posición general y de zona (por % de victorias y Net Rating)
  const sortStandings = arr => [...arr].sort((a, b) => (b.wins / Math.max(1, b.gp)) - (a.wins / Math.max(1, a.gp)) || b.net_rtg - a.net_rtg);
  const posTorneo = sortStandings(allPool).findIndex(x => x.team_name === t.team_name) + 1;
  const posZona = sortStandings(zonePool).findIndex(x => x.team_name === t.team_name) + 1;

  const kpiSpecs = [
    { lbl: 'PACE', key: 'Pace', field: 'pace', fmt: v => v.toFixed(1), high: true },
    { lbl: 'ORtg', key: 'ORtg', field: 'ortg', fmt: v => v.toFixed(1), high: true },
    { lbl: 'DRtg', key: 'DRtg', field: 'drtg', fmt: v => v.toFixed(1), high: false },
    { lbl: 'NET', key: 'Net', field: 'net_rtg', fmt: v => `${v > 0 ? '+' : ''}${v.toFixed(1)}`, high: true },
    { lbl: 'eFG%', key: 'eFG', field: 'efg_pct', fmt: v => `${v.toFixed(1)}%`, high: true },
    { lbl: 'TOV%', key: 'TOV', field: 'tov_pct', fmt: v => `${v.toFixed(1)}%`, high: false },
    { lbl: 'ORB%', key: 'ORB', field: 'orb_pct', fmt: v => `${v.toFixed(1)}%`, high: true },
    { lbl: 'FTr', key: 'FTr', field: 'ftr', fmt: v => v.toFixed(2), high: true }
  ];

  const kpiCellsHtml = kpiSpecs.map(sp => {
    const rk = computeRankInfo(activePool, t, sp.field, sp.high);
    const valStr = t[sp.field] !== null && t[sp.field] !== undefined ? sp.fmt(Number(t[sp.field])) : '—';
    return `
      <div class="hero-kpi-cell tier-${rk.tier}">
        <div class="hk-lbl">${mLabel(sp.lbl, sp.key)}</div>
        <div class="hk-val">${valStr}</div>
        <div class="hk-rank">${rk.rank ? `${rk.rank}°` : '—'} <span style="font-weight:500;color:var(--text-muted)">/ ${rk.total}</span></div>
      </div>
    `;
  }).join('');

  const subLine = hasZones
    ? `<strong>${t.wins}-${t.losses}</strong> (${t.gp} PJ) · ${posZona}° en ${t.conference} · ${posTorneo}° en el torneo`
    : `<strong>${t.wins}-${t.losses}</strong> (${t.gp} PJ) · ${posTorneo}° de ${allPool.length} en el torneo`;

  const safeTeam = t.team_name.replace(/'/g, "\\'");
  box.innerHTML = `
    <div class="team-hero-identity">
      <div class="team-hero-crest-wrap">${teamLogoHtml(t, 60)}</div>
      <div style="min-width:0">
        <h2 class="team-hero-name">${t.team_name}</h2>
        <div class="team-hero-record">${subLine}</div>
        <div class="team-hero-actions no-print">
          <div class="rank-scope-toggle">
            <button class="rank-scope-btn ${state.rankScope === 'TORNEO' ? 'active' : ''}" onclick="setRankScope('TORNEO')">Torneo</button>
            ${hasZones ? `<button class="rank-scope-btn ${state.rankScope === 'ZONA' ? 'active' : ''}" onclick="setRankScope('ZONA')">Zona</button>` : ''}
          </div>
          <button class="hero-action-btn" onclick="jumpCompareFromTeam('${safeTeam}')" title="Comparar ${t.team_name} cara a cara con otro club">⇄ Comparar</button>
          <button class="hero-action-btn" onclick="jumpPrematchFromTeam('${safeTeam}')" title="Generar informe pre-partido de ${t.team_name}">Pre-Partido →</button>
        </div>
      </div>
    </div>
    <div class="team-hero-kpis">${kpiCellsHtml}</div>
  `;
  bindTooltips(box);
}

function jumpCompareFromTeam(teamName) {
  const selA = document.getElementById('cmpTeamA');
  const selB = document.getElementById('cmpTeamB');
  if (selA) {
    selA.value = teamName;
    if (selB && selB.value === teamName) {
      const other = [...selB.options].find(o => o.value !== teamName);
      if (other) selB.value = other.value;
    }
  }
  switchMainView('compare');
}

function jumpPrematchFromTeam(teamName) {
  const selA = document.getElementById('preTeamA');
  const selB = document.getElementById('preTeamB');
  if (selA) {
    selA.value = teamName;
    if (selB && selB.value === teamName) {
      const other = [...selB.options].find(o => o.value !== teamName);
      if (other) selB.value = other.value;
    }
  }
  switchMainView('prematch');
}

function swapCompareTeams() {
  const selA = document.getElementById('cmpTeamA');
  const selB = document.getElementById('cmpTeamB');
  if (!selA || !selB) return;
  const tmp = selA.value;
  selA.value = selB.value;
  selB.value = tmp;
  renderCompareTeams();
}

function swapPrematchTeams() {
  const selA = document.getElementById('preTeamA');
  const selB = document.getElementById('preTeamB');
  if (!selA || !selB) return;
  const tmp = selA.value;
  selA.value = selB.value;
  selB.value = tmp;
  renderPrematch();
}

/* ========== SUB-TAB 1: RESUMEN (ESTILO IMAGEN 1) ========== */
function populateResumenRadarSelect() {
  const sel = document.getElementById('resumenRadarVs');
  if (!sel) return;
  const t = findActiveTeamObj();
  const others = (DATA.teams_summary || []).filter(x => x.team_name !== state.activeTeam).sort((a, b) => a.team_name.localeCompare(b.team_name, 'es'));
  const opts = [
    `<option value="__LEAGUE__">Promedio del Torneo</option>`,
    ...(DATA.meta.has_zones && t ? [`<option value="__ZONE__">Promedio Zona ${t.conference}</option>`] : []),
    ...others.map(x => `<option value="${x.team_name}">${x.team_name}</option>`)
  ];
  sel.innerHTML = opts.join('');
}

function renderResumenSplits(t) {
  const box = document.getElementById('resumenSplitsBar');
  if (!box) return;
  const h = t.home_split || {};
  const a = t.away_split || {};
  const l5 = t.last5_split || {};
  const tr = t.trend_net;
  const trCls = (tr ?? 0) >= 0 ? 'pos-txt' : 'neg-txt';
  const adjCls = (t.adj_net_rtg ?? 0) >= 0 ? 'pos-txt' : 'neg-txt';
  const closeTot = (t.close_w || 0) + (t.close_l || 0);
  const clCls = (t.clutch_diff ?? 0) >= 0 ? 'pos-txt' : 'neg-txt';
  box.innerHTML = `
    <div class="split-card">
      <div class="split-card-head"><span>Local vs. Visitante</span><span>${h.gp || 0}L · ${a.gp || 0}V</span></div>
      <div class="split-card-main">
        <span>${h.wins ?? 0}-${h.losses ?? 0}</span>
        <span style="font-size:0.86rem;color:var(--text-muted);font-family:var(--font-sans);font-weight:600">L</span>
        <span style="color:var(--border-strong)">/</span>
        <span>${a.wins ?? 0}-${a.losses ?? 0}</span>
        <span style="font-size:0.86rem;color:var(--text-muted);font-family:var(--font-sans);font-weight:600">V</span>
      </div>
      <div class="split-card-sub">NET: <strong>${fs1(h.net_rtg)}</strong> Local · <strong>${fs1(a.net_rtg)}</strong> Visit. · 3P: ${fp1(h.fg3_pct)} vs ${fp1(a.fg3_pct)}</div>
    </div>
    <div class="split-card">
      <div class="split-card-head"><span>Tendencia Últimos 5 PJ</span><span class="${trCls}">${tr !== null && tr !== undefined ? `${tr > 0 ? '+' : ''}${tr} vs temp.` : '—'}</span></div>
      <div class="split-card-main">
        <span>${l5.wins ?? 0}-${l5.losses ?? 0}</span>
        <span class="${(l5.net_rtg ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}" style="font-size:1.05rem">${fs1(l5.net_rtg)} NET</span>
      </div>
      <div class="split-card-sub">ORtg ${f1(l5.ortg)} · DRtg ${f1(l5.drtg)} · eFG% ${fp1(l5.efg_pct)}</div>
    </div>
    <div class="split-card">
      <div class="split-card-head"><span>${mLabel('Net Ajustado (SRS)', 'AdjNet')}</span><span>${mLabel('SOS', 'SOS')}: ${fs1(t.sos)}</span></div>
      <div class="split-card-main">
        <span class="${adjCls}">${fs1(t.adj_net_rtg)}</span>
        <span style="font-size:0.75rem;font-family:var(--font-mono);color:var(--text-muted)">P${t.adj_net_rtg_pct ?? '—'}</span>
      </div>
      <div class="split-card-sub">Net bruto ${fs1(t.net_rtg)} · Opp eFG% ${fp1(t.opp_efg_pct)} · Opp FTr ${f2(t.opp_ftr)}</div>
    </div>
    <div class="split-card">
      <div class="split-card-head"><span>${mLabel('Partidos Cerrados (≤5)', 'CloseRecord')}</span><span>${closeTot} PJ</span></div>
      <div class="split-card-main">
        <span>${t.close_w ?? 0}-${t.close_l ?? 0}</span>
        <span class="${clCls}" style="font-size:1rem">${mLabel('Clutch', 'Clutch')} ${(t.clutch_diff ?? 0) > 0 ? '+' : ''}${t.clutch_diff ?? 0}</span>
      </div>
      <div class="split-card-sub">Ejecución en finales apretados (≤5 pts en últimos 5 min)</div>
    </div>
  `;
  bindTooltips(box);
}

function renderTeamResumen() {
  const t = findActiveTeamObj();
  if (!t) return;
  renderResumenSplits(t);
  renderResumenPlayDonut(t);
  renderResumenRadar();
  renderResumenShootingRings(t);
  renderResumenGamesCard(t);
  renderResumenTopLineups(t);
}

function renderResumenPlayDonut(t) {
  const box = document.getElementById('resumenPlayDistBox');
  if (!box) return;
  const pd = t.play_dist || { fg2: 45, fg3: 30, ft: 12, tov: 13 };
  const gp = Math.max(1, t.gp || 1);
  const slices = [
    { id: 'fg2', label: 'Tiros de 2', pct: pd.fg2, color: '#1c1917', total: t.fg2_a ?? 0, sub: `${((t.fg2_a ?? 0) / gp).toFixed(1)} intentos / PJ · ${fp1(t.fg2_pct, '0.0%')} acierto` },
    { id: 'fg3', label: 'Tiros de 3', pct: pd.fg3, color: '#d97706', total: t.fg3_a ?? 0, sub: `${((t.fg3_a ?? 0) / gp).toFixed(1)} intentos / PJ · ${fp1(t.fg3_pct, '0.0%')} acierto` },
    { id: 'ft', label: 'Tiros Libres', pct: pd.ft, color: '#1d4ed8', total: t.ft_a ?? 0, sub: `${((t.ft_a ?? 0) / gp).toFixed(1)} libres / PJ · ${fp1(t.ft_pct, '0.0%')} acierto` },
    { id: 'tov', label: 'Pérdidas', pct: pd.tov, color: '#c2410c', total: t.tov_total ?? 0, sub: `${((t.tov_total ?? 0) / gp).toFixed(1)} pérdidas / PJ · TOV% ${fp1(t.tov_pct, '0.0%')}` }
  ];
  const r = 74, cx = 120, cy = 120, C = 2 * Math.PI * r;
  let offset = 0;
  const arcs = slices.map((s, idx) => {
    const len = (s.pct / 100) * C;
    const midAngle = ((offset + len / 2) / C) * 2 * Math.PI - Math.PI / 2;
    const lx = cx + Math.cos(midAngle) * (r + 33);
    const ly = cy + Math.sin(midAngle) * (r + 27);
    const dash = `${Math.max(0, len - 2).toFixed(2)} ${(C - len + 2).toFixed(2)}`;
    const seg = `<circle class="donut-slice" data-idx="${idx}" cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${s.color}" stroke-width="28" stroke-dasharray="${dash}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
    const lbl = s.pct >= 6 ? `<text class="donut-pct-lbl" data-idx="${idx}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" fill="#334155" font-size="9.5" font-weight="700">${s.pct}%</text>` : '';
    offset += len;
    return seg + lbl;
  }).join('');

  box.innerHTML = `
    <div class="donut-wrap">
      <div class="donut-svg-stage">
        <svg viewBox="0 0 240 240" width="240" height="240" style="overflow:visible">${arcs}</svg>
        <div class="donut-center-logo">${teamLogoHtml(t, 48)}</div>
      </div>
      <div class="donut-legend">
        ${slices.map((s, idx) => `<span class="donut-leg-item" data-idx="${idx}"><i class="legend-dot" style="background:${s.color}"></i><strong>${s.label}</strong> ${s.pct}%</span>`).join('')}
      </div>
    </div>
  `;

  const setActiveSlice = (activeIdx, anchorEl) => {
    box.querySelectorAll('.donut-slice, .donut-pct-lbl, .donut-leg-item').forEach(el => {
      const i = Number(el.dataset.idx);
      el.classList.toggle('is-active', activeIdx !== null && i === activeIdx);
      el.classList.toggle('is-dim', activeIdx !== null && i !== activeIdx);
    });
    if (activeIdx !== null && anchorEl) {
      const s = slices[activeIdx];
      tipEl.innerHTML = `<strong style="color:${s.color}">${s.label} · ${s.pct}%</strong><br>${s.total} totales (${s.sub})`;
      tipEl.style.display = 'block';
      positionTip(anchorEl);
    } else {
      tipEl.style.display = 'none';
    }
  };

  box.querySelectorAll('.donut-slice, .donut-leg-item').forEach(el => {
    const idx = Number(el.dataset.idx);
    el.addEventListener('mouseenter', () => setActiveSlice(idx, el));
    el.addEventListener('mouseleave', () => setActiveSlice(null, null));
  });
}

function renderResumenRadar() {
  const box = document.getElementById('resumenRadarBox');
  if (!box) return;
  const src = getProfileBundle();
  const pool = src.teams_summary || [];
  const t = pool.find(x => x.team_name === state.activeTeam);
  if (!t || !pool.length) { box.innerHTML = ''; return; }

  const vsVal = document.getElementById('resumenRadarVs')?.value || '__LEAGUE__';
  const axes = [
    { lbl: 'PACE', key: 'Pace', field: 'pace', high: true, dec: 1 },
    { lbl: 'ORtg', key: 'ORtg', field: 'ortg', high: true, dec: 1 },
    { lbl: 'DRtg (inv.)', key: 'DRtg', field: 'drtg', high: false, dec: 1 },
    { lbl: 'eFG%', key: 'eFG', field: 'efg_pct', high: true, dec: 1 },
    { lbl: 'ORB%', key: 'ORB', field: 'orb_pct', high: true, dec: 1 },
    { lbl: 'TOV% (inv.)', key: 'TOV', field: 'tov_pct', high: false, dec: 1 }
  ];

  let refObj = null;
  let refLabel = 'Promedio Torneo';
  if (vsVal === '__LEAGUE__' || vsVal === '__ZONE__') {
    const subPool = vsVal === '__ZONE__' ? pool.filter(x => x.conference === t.conference) : pool;
    refLabel = vsVal === '__ZONE__' ? `Prom. ${t.conference}` : 'Promedio Torneo';
    refObj = {};
    axes.forEach(a => {
      refObj[a.field] = subPool.reduce((acc, x) => acc + Number(x[a.field] || 0), 0) / Math.max(1, subPool.length);
    });
  } else {
    refObj = pool.find(x => x.team_name === vsVal);
    refLabel = refObj ? refObj.team_name : 'Promedio Torneo';
    if (!refObj) {
      refObj = {};
      axes.forEach(a => {
        refObj[a.field] = pool.reduce((acc, x) => acc + Number(x[a.field] || 0), 0) / Math.max(1, pool.length);
      });
    }
  }

  // Normalización por Percentil real (0–100) para evitar compresión por outliers
  const norm = (val, field, high) => {
    const vals = pool.map(x => Number(x[field] || 0));
    const n = Math.max(1, vals.length);
    const v = Number(val || 0);
    const below = vals.filter(x => x < v).length;
    const eq = vals.filter(x => x === v).length;
    let p = (below + 0.5 * eq) / n;
    if (!high) p = 1 - p;
    return 0.16 + Math.max(0, Math.min(1, p)) * 0.80;
  };

  const cx = 180, cy = 128, R = 86;
  const ptAt = (i, frac) => {
    const ang = (i * 2 * Math.PI) / axes.length - Math.PI / 2;
    return [cx + Math.cos(ang) * R * frac, cy + Math.sin(ang) * R * frac];
  };

  const rings = [0.25, 0.5, 0.75, 1.0].map(f => {
    const pts = axes.map((_, i) => ptAt(i, f).map(n => n.toFixed(1)).join(',')).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="#e6e3db" stroke-width="1"/>`;
  }).join('');

  const spokes = axes.map((_, i) => {
    const [x, y] = ptAt(i, 1);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#e6e3db" stroke-width="1"/>`;
  }).join('');

  const tCoords = axes.map((a, i) => ptAt(i, norm(t[a.field], a.field, a.high)));
  const rCoords = axes.map((a, i) => ptAt(i, norm(refObj[a.field], a.field, a.high)));
  const polyT = tCoords.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
  const polyR = rCoords.map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');

  const vertexDots = axes.map((a, i) => {
    const [vx, vy] = tCoords[i];
    const tv = Number(t[a.field] || 0).toFixed(a.dec);
    const rv = Number(refObj[a.field] || 0).toFixed(a.dec);
    return `<circle class="radar-vertex-dot" cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="4.2" fill="#b45309" stroke="#ffffff" stroke-width="1.6" data-metric="${a.key}" data-tv="${tv}" data-rv="${rv}" data-lbl="${a.lbl}"/>`;
  }).join('');

  const labels = axes.map((a, i) => {
    const [lx, ly] = ptAt(i, 1.24);
    const tv = Number(t[a.field] || 0).toFixed(a.dec);
    const rv = Number(refObj[a.field] || 0).toFixed(a.dec);
    const anchor = Math.abs(lx - cx) < 12 ? 'middle' : (lx > cx ? 'start' : 'end');
    return `
      <g class="metric-help" data-metric="${a.key}" style="cursor:pointer">
        <text class="radar-axis-lbl" x="${lx.toFixed(1)}" y="${(ly - 2).toFixed(1)}" text-anchor="${anchor}" fill="#0f172a" font-size="9.8" font-weight="700">${a.lbl} ⓘ</text>
        <text x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="${anchor}" fill="#64748b" font-size="8.5" font-weight="600">${tv} / ${rv}</text>
      </g>
    `;
  }).join('');

  box.innerHTML = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px">
      <svg viewBox="0 0 360 256" style="width:100%;max-width:390px;height:auto;overflow:visible">
        ${rings}${spokes}
        <polygon points="${polyR}" fill="rgba(2,132,199,0.16)" stroke="#0284c7" stroke-width="2" stroke-dasharray="4 3"/>
        <polygon points="${polyT}" fill="rgba(217,119,6,0.28)" stroke="#b45309" stroke-width="2.4"/>
        ${vertexDots}
        ${labels}
      </svg>
      <div class="donut-legend">
        <span><i class="legend-dot" style="background:#b45309"></i><strong>${t.team_name}</strong></span>
        <span><i class="legend-dot" style="background:#0284c7"></i>${refLabel}</span>
      </div>
    </div>
  `;

  bindTooltips(box);
  box.querySelectorAll('.radar-vertex-dot').forEach(dot => {
    dot.addEventListener('mouseenter', () => {
      const m = METRICS[dot.dataset.metric];
      tipEl.innerHTML = `<strong style="color:#fbbf24">${m ? m.title : dot.dataset.lbl}</strong><br>${t.team_name}: <strong>${dot.dataset.tv}</strong> · ${refLabel}: <strong>${dot.dataset.rv}</strong>${m ? `<div style="margin-top:4px;font-size:0.65rem;color:#cbd5e1">${m.tip}</div>` : ''}`;
      tipEl.style.display = 'block';
      positionTip(dot);
    });
    dot.addEventListener('mouseleave', () => { tipEl.style.display = 'none'; });
    dot.addEventListener('click', () => openMetricModal(dot.dataset.metric));
  });
}

function renderResumenShootingRings(t) {
  const box = document.getElementById('resumenShootingRings');
  if (!box) return;
  const pool = getProfileBundle().teams_summary || [];
  const avgOf = f => pool.length ? (pool.reduce((a, x) => a + Number(x[f] || 0), 0) / pool.length) : 0;

  const specs = [
    { lbl: 'TC', pct: t.fg_pct ?? 0, m: t.fgm ?? 0, a: t.fga ?? 0, lg: avgOf('fg_pct') },
    { lbl: '2P', pct: t.fg2_pct ?? 0, m: t.fg2_m ?? 0, a: t.fg2_a ?? 0, lg: avgOf('fg2_pct') },
    { lbl: '3P', pct: t.fg3_pct ?? 0, m: t.fg3_m ?? 0, a: t.fg3_a ?? 0, lg: avgOf('fg3_pct') },
    { lbl: 'TL', pct: t.ft_pct ?? 0, m: t.ft_m ?? 0, a: t.ft_a ?? 0, lg: avgOf('ft_pct') }
  ];

  const r = 34, C = 2 * Math.PI * r;
  box.innerHTML = `<div class="shoot-rings-grid">${specs.map(s => {
    const dash = `${((Math.min(100, s.pct) / 100) * C).toFixed(1)} ${C.toFixed(1)}`;
    const diff = s.pct - s.lg;
    const dCls = diff >= 1 ? 'pos-txt' : diff <= -1 ? 'neg-txt' : '';
    const dSign = diff > 0 ? '+' : '';
    return `
      <div class="shoot-ring-item">
        <svg viewBox="0 0 88 88" width="88" height="88">
          <circle cx="44" cy="44" r="${r}" fill="none" stroke="#ece8e0" stroke-width="7"/>
          <circle cx="44" cy="44" r="${r}" fill="none" stroke="#b45309" stroke-width="7" stroke-linecap="round"
            stroke-dasharray="${dash}" transform="rotate(-90 44 44)"/>
          <text x="44" y="49" text-anchor="middle" fill="#141413" font-family="Barlow Condensed, sans-serif" font-size="16" font-weight="700">${s.pct.toFixed(1)}%</text>
        </svg>
        <div class="shoot-ring-label">${s.lbl}</div>
        <div class="shoot-ring-frac">${s.m}/${s.a}</div>
        <div class="shoot-ring-lg ${dCls}">${dSign}${diff.toFixed(1)}% vs liga</div>
      </div>
    `;
  }).join('')}</div>`;
}

function switchGamesCardTab(tab) {
  state.gamesCardTab = tab;
  document.getElementById('gamesTabRecent')?.classList.toggle('active', tab === 'RECENT');
  document.getElementById('gamesTabUpcoming')?.classList.toggle('active', tab === 'UPCOMING');
  const t = findActiveTeamObj();
  if (t) renderResumenGamesCard(t);
}

function renderGameRowHtml(g, upcoming = false) {
  const safeOpp = (g.opp_name || '').replace(/'/g, "\\'");
  const loc = g.is_home ? 'Local' : 'Visitante';
  if (upcoming) {
    return `
      <div class="game-row">
        <div class="game-row-left">
          <span class="wl-badge next">P</span>
          ${teamLogoHtml(g.opp_name, 26, g.opp_logo)}
          <div style="min-width:0">
            <div class="entity-name" style="cursor:pointer" onclick="openTeamProfile('${safeOpp}')">${g.opp_name}</div>
            <span class="entity-sub">${loc} · ${g.date_fmt}${g.time_fmt ? ' · ' + g.time_fmt + ' hs' : ''}</span>
          </div>
        </div>
        <span class="score-pill">Próximo</span>
      </div>
    `;
  }
  const cls = g.won ? 'win' : 'loss';
  const badge = g.won ? 'G' : 'P';
  const poTag = g.phase === 'PLAYOFF' ? '<span class="po-badge">PO</span>' : '';
  const hasBx = Boolean(g.game_id && DATA.game_boxscores && DATA.game_boxscores[String(g.game_id)]);
  const safeGid = String(g.game_id || '').replace(/'/g, "\\'");
  return `
    <div class="game-row ${hasBx ? 'clickable-game' : ''}" ${hasBx ? `onclick="openGameBoxscore('${safeGid}')" title="Clic para abrir la planilla completa del partido"` : ''}>
      <div class="game-row-left">
        <span class="wl-badge ${cls}">${badge}</span>
        ${teamLogoHtml(g.opp_name, 26, g.opp_logo)}
        <div style="min-width:0">
          <div class="entity-name" style="cursor:pointer" onclick="event.stopPropagation(); openTeamProfile('${safeOpp}')" title="Ver perfil de ${g.opp_name}">${g.opp_name}${poTag}</div>
          <span class="entity-sub">${loc} · ${g.date_fmt}${hasBx ? '<span class="game-bx-hint">· Boxscore →</span>' : ''}</span>
        </div>
      </div>
      <span class="score-pill ${cls}">${g.pts_for} - ${g.pts_against}</span>
    </div>
  `;
}

function renderResumenGamesCard(t) {
  const box = document.getElementById('resumenGamesList');
  if (!box) return;
  const fixBtn = document.getElementById('viewAllFixtureBtn');
  if (fixBtn) fixBtn.textContent = `Ver fixture (${t.wins}-${t.losses})`;

  if (state.gamesCardTab === 'UPCOMING') {
    const up = ((DATA.upcoming_games && DATA.upcoming_games[t.team_name]) || []).slice(0, 5);
    if (up.length) {
      box.innerHTML = up.map(g => renderGameRowHtml(g, true)).join('');
    } else {
      box.innerHTML = `
        <div class="upcoming-empty">
          <div style="font-weight:700;color:var(--text);margin-bottom:5px">Próximos 5 partidos</div>
          <div style="font-size:0.79rem;line-height:1.5">Todavía no hay fixture futuro cargado en el backend para <strong>${t.team_name}</strong>.<br>Cuando se agregue <code>upcoming_games.json</code> (o partidos sin resultado en <code>games_meta.json</code>), aparecerán aquí automáticamente.</div>
        </div>
      `;
    }
    return;
  }

  let games = (DATA.team_games && DATA.team_games[t.team_name]) || [];
  if (state.profilePhase !== 'ALL') {
    games = games.filter(g => g.phase === state.profilePhase);
  }
  const last5 = games.slice(0, 5);
  box.innerHTML = last5.length
    ? last5.map(g => renderGameRowHtml(g, false)).join('')
    : '<div class="upcoming-empty">Sin partidos registrados en esta fase.</div>';
}

function renderResumenTopLineups(t) {
  const tbl = document.getElementById('resumenTopLineupsTable');
  if (!tbl) return;
  const src = getProfileBundle();
  const top5 = (src.lineups_summary || []).filter(l => l.team_name === t.team_name).slice(0, 5);
  const rows = top5.map(l => `
    <tr>
      <td class="left"><div class="lineup-chips">${(l.lineup_players || []).map(p => `<span class="p-chip" style="cursor:pointer" onclick="openPlayerDrawer(${p.id})">${p.name}</span>`).join('')}</div></td>
      <td><strong>${f1(l.minutes)}</strong></td>
      <td>${f1(l.pace)}</td>
      <td>${f1(l.ortg)}</td>
      <td>${f1(l.drtg)}</td>
      <td>${divBarHtml(l.net_rtg, 35)}</td>
      <td>${fp1(l.efg_pct)}</td>
      <td>${fp1(l.tov_pct)}</td>
      <td>${l.orb ?? '—'}</td>
      <td>${f1(l.poss)}</td>
      <td>${f1(l.poss_def)}</td>
    </tr>
  `).join('');

  tbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Jugadores</th>
      <th>${mLabel('MIN', 'Min')}</th>
      <th>${mLabel('PACE', 'Pace')}</th>
      <th>${mLabel('ORtg', 'ORtg')}</th>
      <th>${mLabel('DRtg', 'DRtg')}</th>
      <th>${mLabel('NET', 'Net')}</th>
      <th>${mLabel('eFG%', 'eFG')}</th>
      <th>${mLabel('TOV%', 'TOV')}</th>
      <th>${mLabel('ORB', 'ORB')}</th>
      <th>${mLabel('POSS OFF', 'Poss')}</th>
      <th>${mLabel('POSS DEF', 'Poss')}</th>
    </tr></thead>
    <tbody>${rows || '<tr><td colspan="11" class="left" style="color:var(--text-muted)">Sin quintetos registrados para esta selección.</td></tr>'}</tbody>
  `;
  bindTooltips(tbl);
}

/* ========== SUB-TAB 2: ESTADÍSTICAS AGRUPADAS POR TEMÁTICAS ========== */
function renderTeamThematicStats() {
  const container = document.getElementById('teamThematicStatsContainer');
  if (!container) return;
  const src = getProfileBundle();
  const allPool = src.teams_summary || [];
  const t = allPool.find(x => x.team_name === state.activeTeam);
  if (!t) { container.innerHTML = ''; return; }

  const hasZones = DATA.meta.has_zones;
  const activePool = (hasZones && state.rankScope === 'ZONA') ? allPool.filter(x => x.conference === t.conference) : allPool;
  const scopeLbl = (hasZones && state.rankScope === 'ZONA') ? `Zona ${t.conference}` : 'Torneo';

  const groups = [
    {
      title: 'Eficiencia Global, Calendario y Four Factors Ofensivos',
      desc: `Rendimiento ponderado por posesiones, fuerza de calendario y los cuatro factores ofensivos frente a ${scopeLbl}`,
      metrics: [
        { lbl: 'Puntos / PJ', key: 'PPG', field: 'ppg', high: true, dec: 1 },
        { lbl: 'Puntos Recibidos / PJ', key: 'OPPG', field: 'oppg', high: false, dec: 1 },
        { lbl: 'Eficiencia Ofensiva (ORtg)', key: 'ORtg', field: 'ortg', high: true, dec: 1 },
        { lbl: 'Eficiencia Defensiva (DRtg)', key: 'DRtg', field: 'drtg', high: false, dec: 1 },
        { lbl: 'Net Rating', key: 'Net', field: 'net_rtg', high: true, dec: 1, signed: true },
        { lbl: 'Net Ajustado (SRS)', key: 'AdjNet', field: 'adj_net_rtg', high: true, dec: 1, signed: true },
        { lbl: 'Fuerza Calendario (SOS)', key: 'SOS', field: 'sos', high: true, dec: 1, signed: true },
        { lbl: 'Ritmo (Pace)', key: 'Pace', field: 'pace', high: true, dec: 1 },
        { lbl: 'eFG%', key: 'eFG', field: 'efg_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'True Shooting (TS%)', key: 'TS', field: 'ts_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Tasa de Pérdidas (TOV%)', key: 'TOV', field: 'tov_pct', high: false, dec: 1, suf: '%' },
        { lbl: 'Rebote Ofensivo (ORB%)', key: 'ORB', field: 'orb_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Rebote Defensivo (DRB%)', key: 'DRB', field: 'drb_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Tasa Tiros Libres (FTr)', key: 'FTr', field: 'ftr', high: true, dec: 2 }
      ]
    },
    {
      title: 'Producción Oculta (Play-by-Play) y Dieta de Tiros',
      desc: 'Generación en transición, segundas oportunidades, estilo colectivo y cierres apretados',
      includeDiet: true,
      metrics: [
        { lbl: 'Pts tras Pérdida / PJ', key: 'PtsTov', field: 'pts_off_tov', high: true, dec: 1 },
        { lbl: 'Pts 2da Oportunidad / PJ', key: 'SecCh', field: 'second_chance', high: true, dec: 1 },
        { lbl: 'Pts por Reb. Ofensivo', key: 'PtsPerOrb', field: 'pts_per_orb', high: true, dec: 2 },
        { lbl: '% Canastas Asistidas', key: 'AstFg', field: 'ast_fg_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Máximo Parcial a Favor', key: 'MaxRun', field: 'max_run', high: true, dec: 0 },
        { lbl: 'Diferencial Clutch', key: 'Clutch', field: 'clutch_diff', high: true, dec: 0, signed: true }
      ]
    },
    {
      title: 'Ritmo, Consumo de Reloj (24s) y Curva de Desgaste',
      desc: 'Eficiencia por tramo del reloj de posesión, velocidad de castigo post-pérdida y rendimiento Min 1–5 vs Min 6–10',
      metrics: [
        { lbl: 'Seg / Posesión Ofensiva', key: 'SecPossOff', field: 'sec_poss_off', high: false, dec: 1, suf: 's' },
        { lbl: 'Seg / Posesión Defensiva', key: 'SecPossDef', field: 'sec_poss_def', high: true, dec: 1, suf: 's' },
        { lbl: 'eFG% Transición (0–7s)', key: 'EarlyEfg', field: 'early_efg', high: true, dec: 1, suf: '%' },
        { lbl: 'eFG% Ataque Prim. (8–15s)', key: 'MidEfg', field: 'mid_efg', high: true, dec: 1, suf: '%' },
        { lbl: 'eFG% Cierre Reloj (16–24s)', key: 'LateEfg', field: 'late_efg', high: true, dec: 1, suf: '%' },
        { lbl: 'Def % Rivales en 0–7s', key: 'OppEarly', field: 'opp_early_pct', high: false, dec: 1, suf: '%' },
        { lbl: 'Def % Rivales en 16–24s', key: 'OppLate', field: 'opp_late_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Castigo Recibido (s)', key: 'PunishDef', field: 'punish_def', high: true, dec: 1, suf: 's' },
        { lbl: 'Castigo Propio (s)', key: 'PunishOff', field: 'punish_off', high: false, dec: 1, suf: 's' },
        { lbl: 'Net Rating Min 1–5', key: 'NetFresh', field: 'net_fresh', high: true, dec: 1, signed: true },
        { lbl: 'Net Rating Min 6–10', key: 'NetTired', field: 'net_tired', high: true, dec: 1, signed: true },
        { lbl: 'Δ Desgaste (6–10 vs 1–5)', key: 'FatigueDelta', field: 'fatigue_delta', high: true, dec: 1, signed: true },
        { lbl: 'TOV% Min 1–5', key: 'TovFresh', field: 'tov_fresh', high: false, dec: 1, suf: '%' },
        { lbl: 'TOV% Min 6–10', key: 'TovTired', field: 'tov_tired', high: false, dec: 1, suf: '%' }
      ]
    },
    {
      title: 'Four Factors Defensivos, Protección de Aro y Disciplina de Faltas',
      desc: 'Tiro concedido al rival, presión sobre el balón, disuasión en pintura y balance físico de faltas',
      metrics: [
        { lbl: 'eFG% Permitido (Opp eFG%)', key: 'OppEfg', field: 'opp_efg_pct', high: false, dec: 1, suf: '%' },
        { lbl: '3P% Permitido (Opp 3P%)', key: 'OppFg3', field: 'opp_fg3_pct', high: false, dec: 1, suf: '%' },
        { lbl: 'Freq. 3P Rival (Opp 3PAr)', key: 'OppFg3Rate', field: 'opp_fg3_rate', high: false, dec: 1, suf: '%' },
        { lbl: 'Libres Cedidos (Opp FTr)', key: 'OppFtr', field: 'opp_ftr', high: false, dec: 2 },
        { lbl: 'Pérdidas Forzadas (Opp TOV%)', key: 'OppTovPct', field: 'opp_tov_pct', high: true, dec: 1, suf: '%' },
        { lbl: '% Pérdidas Vivas (Robos)', key: 'LiveTovPct', field: 'live_tov_pct', high: true, dec: 1, suf: '%' },
        { lbl: 'Freq. Rival en Aro', key: 'OppRimFreq', field: 'opp_rim_freq', high: false, dec: 1, suf: '%' },
        { lbl: 'Acierto Rival en Aro', key: 'OppRimFg', field: 'opp_rim_fg', high: false, dec: 1, suf: '%' },
        { lbl: 'Faltas Provocadas / PJ', key: 'PfdPg', field: 'pfd_pg', high: true, dec: 1 },
        { lbl: 'Faltas Cometidas / PJ', key: 'PfPg', field: 'pf_pg', high: false, dec: 1 },
        { lbl: 'Balance de Faltas', key: 'FoulDiff', field: 'foul_diff', high: true, dec: 1, signed: true }
      ]
    }
  ];

  container.innerHTML = groups.map(grp => {
    const tiles = grp.metrics.map(m => {
      const raw = t[m.field];
      const hasVal = raw !== null && raw !== undefined && !Number.isNaN(Number(raw));
      const rk = computeRankInfo(activePool, t, m.field, m.high);
      const valNum = hasVal ? Number(raw) : null;
      const valFmt = hasVal ? `${m.signed && valNum > 0 ? '+' : ''}${valNum.toFixed(m.dec)}${m.suf || ''}` : '—';
      const avgFmt = rk.avg !== null ? `${m.signed && rk.avg > 0 ? '+' : ''}${rk.avg.toFixed(m.dec)}${m.suf || ''}` : '—';
      const barClr = pctColorTier(rk.pct);
      const tierCls = `pct-${rk.tier}`;
      return `
        <div class="stat-tile">
          <div class="stat-tile-top">
            <span>${mLabel(m.lbl, m.key)}</span>
            ${rk.rank ? `<span class="stat-tile-rank ${tierCls}">${rk.rank}° / ${rk.total}</span>` : ''}
          </div>
          <div class="stat-tile-val">${valFmt}</div>
          <div class="stat-tile-bar"><div class="stat-tile-fill" style="width:${hasVal ? rk.pct : 0}%;background:${barClr}"></div></div>
          <div class="stat-tile-ref">
            <span>Prom. ${scopeLbl}: <strong>${avgFmt}</strong></span>
            <span>P${hasVal ? rk.pct : '—'}</span>
          </div>
        </div>
      `;
    }).join('');

    const dietHtml = grp.includeDiet && t.diet ? `
      <div style="margin-top:14px;padding:12px 14px;background:var(--surface-elevated);border:1px solid var(--border);border-radius:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
          <strong style="font-size:0.8rem">Dieta Espacial de Lanzamientos (% del total de tiros)</strong>
          <div class="legend-row">
            <span><i class="legend-dot d-rim"></i>Aro: <strong>${t.diet.rim}%</strong></span>
            <span><i class="legend-dot d-mid"></i>Pintura / Media: <strong>${t.diet.mid}%</strong></span>
            <span><i class="legend-dot d-c3"></i>3P Esquina: <strong>${t.diet.c3}%</strong></span>
            <span><i class="legend-dot d-atb3"></i>3P 45° / Eje: <strong>${t.diet.atb3}%</strong></span>
          </div>
        </div>
        <div class="diet-bar" style="height:12px">
          <div class="d-rim" style="width:${t.diet.rim}%"></div>
          <div class="d-mid" style="width:${t.diet.mid}%"></div>
          <div class="d-c3" style="width:${t.diet.c3}%"></div>
          <div class="d-atb3" style="width:${t.diet.atb3}%"></div>
        </div>
      </div>
    ` : '';

    return `
      <div class="thematic-card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${grp.title}</h3>
            <p class="card-desc">${grp.desc}</p>
          </div>
          <span class="status-chip">Referencia: ${scopeLbl} (${activePool.length} eq.)</span>
        </div>
        <div class="thematic-grid">${tiles}</div>
        ${dietHtml}
      </div>
    `;
  }).join('');
  bindTooltips(container);

  // Rendimiento por Cuarto (promedio por partido + acumulado)
  const qs = (src.quarters_by_team && src.quarters_by_team[t.team_name]) || [];
  const gpDiv = Math.max(1, t.gp || 1);
  document.getElementById('profileQuartersGrid').innerHTML = qs.map(q => {
    const diffPg = q.diff / gpDiv;
    const pfPg = (q.pts_for / gpDiv).toFixed(1);
    const paPg = (q.pts_ag / gpDiv).toFixed(1);
    return `
      <div class="q-card">
        <div style="font-size:0.76rem;color:var(--text-muted);font-weight:700;letter-spacing:0.05em">${q.q}</div>
        <div style="font-family:var(--font-display);font-size:1.7rem;font-weight:700;margin:4px 0" class="${diffPg >= 0 ? 'pos-txt' : 'neg-txt'}">${diffPg > 0 ? '+' : ''}${diffPg.toFixed(1)} <span style="font-size:0.72rem;font-family:var(--font-sans);font-weight:600;color:var(--text-muted)">/ PJ</span></div>
        <div style="font-size:0.76rem;color:var(--text-secondary)"><strong>${pfPg}</strong> – <strong>${paPg}</strong> pp <span style="color:var(--text-muted)">(acum. ${q.diff > 0 ? '+' : ''}${q.diff})</span></div>
        <div style="font-size:0.76rem;color:var(--accent);font-weight:700;margin-top:4px">${q.efg}% eFG</div>
      </div>
    `;
  }).join('') || '<p class="card-desc">Sin desglose por cuarto registrado.</p>';

  // Percentiles del Equipo
  const tag = document.getElementById('profilePctSampleTag');
  if (tag) tag.textContent = `${activePool.length} equipos (${scopeLbl})`;
  renderProfileTeamPercentiles(activePool, t.team_name);
}

function renderProfileTeamPercentiles(pool, teamName) {
  const groups = [
    {
      title: 'Ofensivas',
      metrics: [
        { label: 'Puntos / partido', field: 'ppg', higher: true, dec: 1, tipKey: 'PPG' },
        { label: 'Eficiencia Ofensiva (ORtg)', field: 'ortg', higher: true, dec: 1, tipKey: 'ORtg' },
        { label: 'Net Ajustado (SRS)', field: 'adj_net_rtg', higher: true, dec: 1, tipKey: 'AdjNet' },
        { label: 'eFG%', field: 'efg_pct', higher: true, suf: '%', dec: 1, tipKey: 'eFG' },
        { label: 'True Shooting %', field: 'ts_pct', higher: true, suf: '%', dec: 1, tipKey: 'TS' },
        { label: '% Rebote Ofensivo', field: 'orb_pct', higher: true, suf: '%', dec: 1, tipKey: 'ORB' },
        { label: '% Pérdidas (TOV%)', field: 'tov_pct', higher: false, suf: '%', dec: 1, tipKey: 'TOV' },
        { label: '% Canastas Asistidas', field: 'ast_fg_pct', higher: true, suf: '%', dec: 1, tipKey: 'AstFg' },
        { label: 'Tasa Tiros Libres (FTr)', field: 'ftr', higher: true, dec: 2, tipKey: 'FTr' }
      ]
    },
    {
      title: 'Defensivas y Rebote',
      metrics: [
        { label: 'Eficiencia Defensiva (DRtg)', field: 'drtg', higher: false, dec: 1, tipKey: 'DRtg' },
        { label: 'eFG% Permitido (Opp eFG%)', field: 'opp_efg_pct', higher: false, suf: '%', dec: 1, tipKey: 'OppEfg' },
        { label: '3P% Permitido (Opp 3P%)', field: 'opp_fg3_pct', higher: false, suf: '%', dec: 1, tipKey: 'OppFg3' },
        { label: 'Libres Cedidos (Opp FTr)', field: 'opp_ftr', higher: false, dec: 2, tipKey: 'OppFtr' },
        { label: 'Puntos Recibidos / PJ', field: 'oppg', higher: false, dec: 1, tipKey: 'OPPG' },
        { label: 'Opp TOV% (Forzadas)', field: 'opp_tov_pct', higher: true, suf: '%', dec: 1, tipKey: 'OppTovPct' },
        { label: '% Pérdidas Vivas', field: 'live_tov_pct', higher: true, suf: '%', dec: 1, tipKey: 'LiveTovPct' },
        { label: '% Rebote Defensivo', field: 'drb_pct', higher: true, suf: '%', dec: 1, tipKey: 'DRB' },
        { label: 'Disuasión Aro (Def Aro%)', field: 'opp_rim_freq', higher: false, suf: '%', dec: 1, tipKey: 'OppRimFreq' },
        { label: 'Acierto Rival en Aro', field: 'opp_rim_fg', higher: false, suf: '%', dec: 1, tipKey: 'OppRimFg' }
      ]
    },
    {
      title: 'Ritmo, Reloj 24s y Desgaste',
      metrics: [
        { label: 'Ritmo (Pace)', field: 'pace', higher: true, dec: 1, tipKey: 'Pace' },
        { label: 'Seg / Posesión Ofensiva', field: 'sec_poss_off', higher: false, suf: 's', dec: 1, tipKey: 'SecPossOff' },
        { label: 'Seg / Posesión Defensiva', field: 'sec_poss_def', higher: true, suf: 's', dec: 1, tipKey: 'SecPossDef' },
        { label: 'eFG% Transición (0–7s)', field: 'early_efg', higher: true, suf: '%', dec: 1, tipKey: 'EarlyEfg' },
        { label: 'eFG% Cierre (16–24s)', field: 'late_efg', higher: true, suf: '%', dec: 1, tipKey: 'LateEfg' },
        { label: 'Castigo Recibido (s)', field: 'punish_def', higher: true, suf: 's', dec: 1, tipKey: 'PunishDef' },
        { label: 'Curva Desgaste (Δ Net)', field: 'fatigue_delta', higher: true, dec: 1, tipKey: 'FatigueDelta' }
      ]
    },
    {
      title: 'Producción PBP y Faltas',
      metrics: [
        { label: 'Pts tras Pérdida', field: 'pts_off_tov', higher: true, dec: 1, tipKey: 'PtsTov' },
        { label: 'Pts 2da Oportunidad', field: 'second_chance', higher: true, dec: 1, tipKey: 'SecCh' },
        { label: 'Pts por Reb. Ofensivo', field: 'pts_per_orb', higher: true, dec: 2, tipKey: 'PtsPerOrb' },
        { label: 'Diferencial Clutch', field: 'clutch_diff', higher: true, dec: 0, tipKey: 'Clutch' },
        { label: 'Faltas Provocadas / PJ', field: 'pfd_pg', higher: true, dec: 1, tipKey: 'PfdPg' },
        { label: 'Faltas Cometidas / PJ', field: 'pf_pg', higher: false, dec: 1, tipKey: 'PfPg' },
        { label: 'Balance Faltas (PFD−PF)', field: 'foul_diff', higher: true, dec: 1, tipKey: 'FoulDiff' }
      ]
    }
  ];
  renderPercentileStripSection('profileTeamPercentiles', pool, teamName, 'team_name', 'team_name', groups, 'openTeamProfile');
}

/* ========== SUB-TAB 3: MAPA DE TIROS DEL EQUIPO (FIBA HALF-COURT EDITORIAL) ========== */
function zoneFillColor(diff, att) {
  if (att < 3) return 'rgba(120, 113, 108, 0.06)';
  const lowSample = att < 8;
  const baseAlpha = lowSample ? 0.14 : Math.min(0.42, Math.max(0.18, att / 48));
  if (diff >= 3) return `rgba(190, 18, 60, ${baseAlpha})`;
  if (diff <= -3) return `rgba(29, 78, 216, ${baseAlpha})`;
  return 'rgba(120, 113, 108, 0.11)';
}

function renderFibaCourt(svgEl, shotsList, mode = 'ZONES', compact = false, gamesDivisor = 1, scale = 'TOTAL', volumeOnly = false, zoneCountsOverride = null) {
  if (!svgEl) return;
  const byZone = {};
  let tot = 0;
  if (zoneCountsOverride && Object.keys(zoneCountsOverride).length) {
    Object.entries(zoneCountsOverride).forEach(([k, v]) => {
      byZone[k] = { att: v.att || 0, made: v.made || 0, pts: v.pts || 0 };
      tot += (v.att || 0);
    });
  } else {
    shotsList.forEach(s => {
      const k = s.shot_family;
      if (!byZone[k]) byZone[k] = { att: 0, made: 0, pts: 0 };
      byZone[k].att++;
      if (s.made) { byZone[k].made++; byZone[k].pts += s.shot_value; }
    });
    tot = shotsList.length;
  }
  tot = Math.max(1, tot);
  const infoOf = fam => {
    const z = byZone[fam] || { att: 0, made: 0, pts: 0 };
    const fg = z.att ? (z.made / z.att) * 100 : 0;
    const freq = (z.att / tot) * 100;
    const lg = leagueZoneAvg[fam] || { fg, freq };
    return { ...z, fg, freq, diff: fg - lg.fg, freqDiff: freq - lg.freq };
  };

  const rim = infoOf('Aro / Restringido');
  const paint = infoOf('Pintura');
  const midL = infoOf('Media Dist. Izq');
  const midR = infoOf('Media Dist. Der');
  const cL = infoOf('3P Esquina Izq');
  const cR = infoOf('3P Esquina Der');
  const wL = infoOf('3P 45° Izq');
  const top3 = infoOf('3P Eje (Top)');
  const wR = infoOf('3P 45° Der');

  const courtBg = '#f6f1e6';
  const zFill = z => {
    if (!volumeOnly) return zoneFillColor(z.diff, z.att);
    if (!z.att) return courtBg;
    const alpha = (0.08 + Math.min(0.28, (z.freq / 100) * 0.65)).toFixed(2);
    return `rgba(180, 83, 9, ${alpha})`;
  };

  let html = `
    <defs>
      <pattern id="parquetPat" width="24" height="12" patternUnits="userSpaceOnUse">
        <rect width="24" height="12" fill="${courtBg}"/>
        <line x1="0" y1="6" x2="24" y2="6" stroke="rgba(143,132,116,0.09)" stroke-width="0.6"/>
        <line x1="12" y1="0" x2="12" y2="6" stroke="rgba(143,132,116,0.08)" stroke-width="0.6"/>
        <line x1="24" y1="6" x2="24" y2="12" stroke="rgba(143,132,116,0.08)" stroke-width="0.6"/>
      </pattern>
    </defs>
    <rect x="0" y="0" width="500" height="467" fill="url(#parquetPat)"/>
  `;
  if (mode === 'ZONES' || mode === 'BOTH') {
    html += `
      <rect class="court-zone" data-zone="3P 45° Izq" x="0" y="0" width="165" height="467" fill="${zFill(wL)}"/>
      <rect class="court-zone" data-zone="3P Eje (Top)" x="165" y="0" width="170" height="467" fill="${zFill(top3)}"/>
      <rect class="court-zone" data-zone="3P 45° Der" x="335" y="0" width="165" height="467" fill="${zFill(wR)}"/>
      <path d="M 30 0 L 30 100 A 225 225 0 0 0 250 277.5 L 250 0 Z" fill="${courtBg}"/>
      <path class="court-zone" data-zone="Media Dist. Izq" d="M 30 0 L 30 100 A 225 225 0 0 0 250 277.5 L 250 0 Z" fill="${zFill(midL)}"/>
      <path d="M 250 0 L 250 277.5 A 225 225 0 0 0 470 100 L 470 0 Z" fill="${courtBg}"/>
      <path class="court-zone" data-zone="Media Dist. Der" d="M 250 0 L 250 277.5 A 225 225 0 0 0 470 100 L 470 0 Z" fill="${zFill(midR)}"/>
      <rect x="168.3" y="0" width="163.4" height="194.3" fill="${courtBg}"/>
      <rect class="court-zone" data-zone="Pintura" x="168.3" y="0" width="163.4" height="194.3" fill="${zFill(paint)}"/>
      <rect x="0" y="0" width="30" height="105" fill="${courtBg}"/>
      <rect class="court-zone" data-zone="3P Esquina Izq" x="0" y="0" width="30" height="105" fill="${zFill(cL)}"/>
      <rect x="470" y="0" width="30" height="105" fill="${courtBg}"/>
      <rect class="court-zone" data-zone="3P Esquina Der" x="470" y="0" width="30" height="105" fill="${zFill(cR)}"/>
      <circle cx="250" cy="52.5" r="52" fill="${courtBg}"/>
      <circle class="court-zone" data-zone="Aro / Restringido" cx="250" cy="52.5" r="52" fill="${zFill(rim)}"/>
      <line x1="165" y1="260" x2="165" y2="467" stroke="#c8bfb0" stroke-dasharray="4 4"/>
      <line x1="335" y1="260" x2="335" y2="467" stroke="#c8bfb0" stroke-dasharray="4 4"/>
    `;
  }

  html += `
    <rect x="1" y="1" width="498" height="465" fill="none" stroke="#8f8474" stroke-width="2"/>
    <rect x="168.3" y="1" width="163.4" height="193.3" fill="none" stroke="#78716c" stroke-width="1.6"/>
    <circle cx="250" cy="194.3" r="60" fill="none" stroke="#a89f91" stroke-width="1.4"/>
    <path d="M 208.3 52.5 A 41.7 41.7 0 0 0 291.7 52.5" fill="none" stroke="#78716c" stroke-width="1.5"/>
    <path d="M 30 1 L 30 100 A 225 225 0 0 0 470 100 L 470 1" fill="none" stroke="#44403c" stroke-width="2"/>
    <line x1="220" y1="40" x2="280" y2="40" stroke="#1c1917" stroke-width="3"/>
    <circle cx="250" cy="52.5" r="8" fill="none" stroke="#b45309" stroke-width="2.5"/>
    <path d="M 190 466 A 60 60 0 0 1 310 466" fill="none" stroke="#b8afa0" stroke-width="1.4"/>
  `;

  if (mode === 'DOTS' || mode === 'BOTH') {
    const validDots = shotsList.filter(s => s.coord_x >= 1 && s.coord_x <= 50 && s.coord_y >= 1 && s.coord_y <= 99);
    validDots.forEach(s => {
      const cx = Math.max(4, Math.min(496, ((s.coord_y - 6.5) / 87.0) * 500));
      const cy = Math.max(4, Math.min(463, ((s.coord_x - 6.5) / 43.5) * 467));
      if (s.made) {
        html += `<circle class="court-dot" data-zone="${s.shot_family}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${compact ? 4.2 : 3.5}" fill="#047857" fill-opacity="0.82" stroke="#ffffff" stroke-width="0.8"><title>${s.player_name} (${s.team_name}) · ${s.shot_family}${s.period ? ' · Q' + s.period : ''} · Convertido</title></circle>`;
      } else {
        html += `<circle class="court-dot" data-zone="${s.shot_family}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${compact ? 3.2 : 2.7}" fill="none" stroke="#be123c" stroke-width="1.3" stroke-opacity="0.62"><title>${s.player_name} (${s.team_name}) · ${s.shot_family}${s.period ? ' · Q' + s.period : ''} · Fallado</title></circle>`;
      }
    });
  }

  if (mode === 'ZONES' || mode === 'BOTH') {
    const div = Math.max(1, gamesDivisor);
    const pill = (x, y, lbl, fam, z, w = 92) => {
      const hasData = z.att > 0;
      if (volumeOnly && !hasData) return '';
      const lowSample = !volumeOnly && hasData && z.att < 8;
      const dEffStr = hasData ? `${z.diff >= 0 ? '+' : ''}${z.diff.toFixed(1)}%` : '';
      const dVolStr = hasData ? `${z.freqDiff >= 0 ? '+' : ''}${z.freqDiff.toFixed(1)}%` : '';
      const dCol = z.att < 5 ? '#78716c' : (z.diff >= 2.5 ? '#047857' : z.diff <= -2.5 ? '#be123c' : '#57534e');
      const vCol = z.att < 5 ? '#78716c' : (z.freqDiff >= 2.5 ? '#b45309' : '#57534e');
      const hotspot = z.att >= 8 && z.freqDiff >= 2.5;
      const aiText = scale === 'PER_GAME'
        ? `${(z.made / div).toFixed(1)}/${(z.att / div).toFixed(1)}`
        : `${z.made}/${z.att}`;
      const mainVal = volumeOnly
        ? `${z.freq.toFixed(0)}% vol`
        : (hasData ? `${z.fg.toFixed(1)}% <tspan fill="${dCol}" font-size="7.1">(${dEffStr})</tspan>` : '—');
      const subVal = volumeOnly
        ? `${z.made} ${zoneCountsOverride ? 'asist.' : (z.made === 1 ? 'tiro' : 'tiros')}`
        : (hasData ? `${z.freq.toFixed(0)}% vol <tspan fill="${vCol}">(${dVolStr})</tspan>${lowSample ? ' · n&lt;8' : ''}` : '0/0');
      return `
        <g class="court-pill" data-zone="${fam}" transform="translate(${x}, ${y})" style="${lowSample ? 'opacity:0.86' : ''}">
          <title>${fam}: ${hasData ? `${aiText} (${z.fg.toFixed(1)}% · ${dEffStr} vs liga) · Vol ${z.freq.toFixed(1)}% (${dVolStr} vs liga)${lowSample ? ' · Muestra reducida (' + z.att + ' tiros)' : ''}` : 'Sin intentos'}</title>
          <rect x="${-w / 2}" y="-22" width="${w}" height="44" rx="5" fill="rgba(255,254,251,0.95)" stroke="${hotspot ? '#b45309' : '#d4d0c5'}" stroke-width="${hotspot ? '1.6' : '1'}" stroke-dasharray="${lowSample ? '3 2' : 'none'}"/>
          <text x="0" y="-9.5" text-anchor="middle" fill="#78716c" font-size="6.9" font-weight="700" letter-spacing="0.03em">${lbl}</text>
          <text x="0" y="3.5" text-anchor="middle" fill="#141413" font-size="8.9" font-weight="700">${mainVal}</text>
          <text x="0" y="15.5" text-anchor="middle" fill="#57534e" font-size="6.9" font-weight="600">${subVal}</text>
        </g>
      `;
    };
    html += pill(250, 84, 'ARO', 'Aro / Restringido', rim, 86);
    html += pill(250, 148, 'PINTURA', 'Pintura', paint, 90);
    html += pill(108, 174, 'MEDIA IZQ', 'Media Dist. Izq', midL, 88);
    html += pill(392, 174, 'MEDIA DER', 'Media Dist. Der', midR, 88);
    html += pill(45, 42, 'ESQ IZQ', '3P Esquina Izq', cL, 82);
    html += pill(455, 42, 'ESQ DER', '3P Esquina Der', cR, 82);
    html += pill(82, 336, '3P 45° IZQ', '3P 45° Izq', wL, 94);
    html += pill(250, 336, '3P EJE (TOP)', '3P Eje (Top)', top3, 96);
    html += pill(418, 336, '3P 45° DER', '3P 45° Der', wR, 94);
  }
  svgEl.innerHTML = html;
}

function buildZoneTableHtml(shotsList, gamesDiv = 1, isPG = false, isDef = false) {
  const byZone = {};
  shotsList.forEach(s => {
    const k = s.shot_family;
    if (!byZone[k]) byZone[k] = { att: 0, made: 0, pts: 0 };
    byZone[k].att++;
    if (s.made) { byZone[k].made++; byZone[k].pts += s.shot_value; }
  });
  const totAtt = Math.max(1, shotsList.length);
  const rows = Object.entries(byZone).sort((a, b) => b[1].att - a[1].att).map(([fam, z]) => {
    const fg = (z.made / z.att) * 100;
    const freq = (z.att / totAtt) * 100;
    const lg = leagueZoneAvg[fam] || { fg, freq };
    const diff = fg - lg.fg;
    const freqDiff = freq - lg.freq;
    let tag = '';
    if (isDef) {
      if (freqDiff >= 2.5 && diff >= 2.5) tag = '<span class="role-pill" style="background:var(--neg-bg);color:var(--neg)">Zona Vulnerable</span>';
      else if (freqDiff >= 2.5) tag = '<span class="role-pill" style="background:var(--accent-soft);color:var(--accent)">Muy Buscada</span>';
      else if (diff <= -3 && z.att >= 3) tag = '<span class="role-pill" style="background:var(--info-bg);color:var(--info)">Bien Defendida</span>';
    } else {
      if (freqDiff >= 2.5 && diff >= 2.5) tag = '<span class="role-pill" style="background:var(--neg-bg);color:var(--neg)">Punto Álgido</span>';
      else if (freqDiff >= 2.5) tag = '<span class="role-pill" style="background:var(--accent-soft);color:var(--accent)">Alto Vol.</span>';
      else if (diff >= 3 && z.att >= 3) tag = '<span class="role-pill" style="background:var(--pos-bg);color:var(--pos)">Alta Efic.</span>';
    }
    const aiCell = isPG
      ? `<span title="${z.made}/${z.att} totales">${(z.made / gamesDiv).toFixed(1)}/${(z.att / gamesDiv).toFixed(1)}</span>`
      : `${z.made}/${z.att}`;
    return `<tr data-zone="${fam}" onmouseenter="highlightCourtZone('${fam}')" onmouseleave="clearCourtZoneHighlight()">
      <td class="left"><span class="entity-name">${fam}</span> ${tag}</td>
      <td>${aiCell}</td>
      <td><strong>${freq.toFixed(1)}%</strong></td>
      <td class="${freqDiff >= 0 ? 'pos-txt' : 'neg-txt'}">${freqDiff > 0 ? '+' : ''}${freqDiff.toFixed(1)}%</td>
      <td>${fg.toFixed(1)}%</td>
      <td class="${diff >= 0 ? 'pos-txt' : 'neg-txt'}">${diff > 0 ? '+' : ''}${diff.toFixed(1)}%</td>
      <td><strong>${(z.pts / z.att).toFixed(2)}</strong></td>
    </tr>`;
  }).join('');
  return `
    <thead><tr class="col-head">
      <th class="left">Zona Táctica</th><th>${isPG ? 'A/I pp' : 'A/I'}</th>
      <th>${mLabel('Freq%', 'Freq')}</th><th>${mLabel('Δ Vol vs Liga', 'DeltaVol')}</th><th>${mLabel('FG%', 'FG')}</th>
      <th>${mLabel('Δ FG vs Liga', 'VsLiga')}</th><th>${mLabel('PPT', 'PPTZona')}</th>
    </tr></thead>
    <tbody>${rows || '<tr><td colspan="7" class="left" style="color:var(--text-muted)">Sin tiros registrados.</td></tr>'}</tbody>
  `;
}

function highlightCourtZone(fam) {
  ['fibaCourtSvg', 'zoomCourtSvg', 'drawerCourtSvg', 'spotlightCourtSvg'].forEach(svgId => {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    svg.querySelectorAll('.court-zone').forEach(el => {
      el.classList.toggle('court-active', el.dataset.zone === fam);
      el.classList.toggle('court-dimmed', el.dataset.zone !== fam);
    });
    svg.querySelectorAll('.court-pill').forEach(el => {
      el.classList.toggle('court-pill-active', el.dataset.zone === fam);
      el.classList.toggle('court-dimmed', el.dataset.zone !== fam);
    });
    svg.querySelectorAll('.court-dot').forEach(el => {
      el.classList.toggle('court-dimmed', el.dataset.zone !== fam);
    });
  });
  ['zoneTable', 'zoomZoneTable', 'spotlightZoneTable'].forEach(tblId => {
    const tbl = document.getElementById(tblId);
    if (!tbl) return;
    tbl.querySelectorAll('tbody tr').forEach(tr => {
      tr.classList.toggle('zone-row-active', tr.dataset.zone === fam);
      tr.classList.toggle('zone-row-dim', tr.dataset.zone !== fam);
    });
  });
}

function clearCourtZoneHighlight() {
  ['fibaCourtSvg', 'zoomCourtSvg', 'drawerCourtSvg', 'spotlightCourtSvg'].forEach(svgId => {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    svg.querySelectorAll('.court-active, .court-dimmed, .court-pill-active').forEach(el => {
      el.classList.remove('court-active', 'court-dimmed', 'court-pill-active');
    });
  });
  ['zoneTable', 'zoomZoneTable', 'spotlightZoneTable'].forEach(tblId => {
    const tbl = document.getElementById(tblId);
    if (!tbl) return;
    tbl.querySelectorAll('.zone-row-active, .zone-row-dim').forEach(tr => tr.classList.remove('zone-row-active', 'zone-row-dim'));
  });
}

function setShotMode(mode, btn) {
  state.shotMode = mode;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTeamShots();
}
function setShotScale(scale, btn) {
  state.shotScale = scale;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTeamShots();
}
function setShotSide(side, btn) {
  state.shotSide = side;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const pSel = document.getElementById('shotPlayerSelect');
  if (pSel) {
    if (side === 'DEF') pSel.value = 'ALL';
    pSel.disabled = (side === 'DEF');
  }
  renderTeamShots();
}

function populateTeamShotPlayers() {
  const sel = document.getElementById('shotPlayerSelect');
  if (!sel || !state.activeTeam) return;
  const ph = state.profilePhase || 'ALL';
  const pool = (DATA.shots || []).filter(s => (ph === 'ALL' || s.phase === ph) && s.team_name === state.activeTeam);
  const map = new Map();
  pool.forEach(s => { if (s.player_id) map.set(String(s.player_id), s.player_name); });
  const entries = [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'));
  sel.innerHTML = `<option value="ALL">Todo el plantel (${state.activeTeam})</option>` +
    entries.map(([pid, pname]) => `<option value="${pid}">${pname}</option>`).join('');
}

function openSelectedShotPlayer() {
  const pid = document.getElementById('shotPlayerSelect')?.value;
  if (pid && pid !== 'ALL') openPlayerDrawer(Number(pid));
}

function renderTeamShots() {
  if (!state.activeTeam) return;
  const team = state.activeTeam;
  const ph = state.profilePhase || 'ALL';
  const isDef = state.shotSide === 'DEF';
  const pid = isDef ? 'ALL' : (document.getElementById('shotPlayerSelect')?.value || 'ALL');
  const pBtn = document.getElementById('shotPlayerCardBtn');
  if (pBtn) pBtn.style.display = (!isDef && pid !== 'ALL') ? 'inline-flex' : 'none';
  const period = document.getElementById('shotPeriodSelect')?.value || 'ALL';

  const filtered = (DATA.shots || []).filter(s =>
    (ph === 'ALL' || s.phase === ph) &&
    (isDef ? s.defending_team_name === team : s.team_name === team) &&
    (pid === 'ALL' || String(s.player_id) === pid) &&
    (period === 'ALL' || String(s.period) === period)
  );

  const made = filtered.filter(s => s.made).length;
  const fg2 = filtered.filter(s => s.shot_value === 2);
  const fg2m = fg2.filter(s => s.made).length;
  const fg3 = filtered.filter(s => s.shot_value === 3);
  const fg3m = fg3.filter(s => s.made).length;
  const fg2Pct = fg2.length ? ((fg2m / fg2.length) * 100).toFixed(1) : '0.0';
  const fg3Pct = fg3.length ? ((fg3m / fg3.length) * 100).toFixed(1) : '0.0';
  const pts = filtered.reduce((acc, s) => acc + (s.made ? s.shot_value : 0), 0);
  const efg = filtered.length ? (((made + 0.5 * fg3m) / filtered.length) * 100).toFixed(1) : '0.0';
  const ppt = filtered.length ? (pts / filtered.length).toFixed(2) : '0.00';
  const xEfgNum = filtered.reduce((acc, s) => acc + ((leagueZoneAvg[s.shot_family]?.efg !== undefined) ? leagueZoneAvg[s.shot_family].efg : Number(efg)), 0);
  const xEfg = filtered.length ? (xEfgNum / filtered.length).toFixed(1) : '0.0';
  const shotMaking = (Number(efg) - Number(xEfg)).toFixed(1);
  const smSign = Number(shotMaking) > 0 ? '+' : '';
  const smClr = isDef ? (Number(shotMaking) <= 0 ? '#059669' : '#dc2626') : (Number(shotMaking) >= 0 ? '#059669' : '#dc2626');

  let gamesDiv = 1;
  if (pid !== 'ALL') {
    const pObj = (getProfileBundle().players_summary || []).find(x => String(x.player_id) === pid);
    const shotGames = new Set(filtered.map(s => s.game_id)).size;
    gamesDiv = Math.max(1, pObj ? Math.max(pObj.gp, shotGames) : shotGames);
  } else {
    gamesDiv = Math.max(1, new Set(filtered.map(s => s.game_id)).size);
  }

  const isPG = state.shotScale === 'PER_GAME';
  const volMain = isPG ? `${(filtered.length / gamesDiv).toFixed(1)} <span style="font-size:0.8rem;color:var(--text-muted);font-weight:500">/ PJ</span>` : `${filtered.length}`;
  const convMain = isPG ? `${(made / gamesDiv).toFixed(1)} <span style="font-size:0.8rem;color:var(--text-muted);font-weight:500">/ PJ</span>` : `${made}`;
  const fg3Text = isPG
    ? `${(fg3m / gamesDiv).toFixed(1)}/${(fg3.length / gamesDiv).toFixed(1)} pp (${fg3.length ? ((fg3m / fg3.length) * 100).toFixed(1) : 0}%)`
    : `${fg3m}/${fg3.length} (${fg3.length ? ((fg3m / fg3.length) * 100).toFixed(1) : 0}%)`;

  const shotKpisEl = document.getElementById('shotKpis');
  shotKpisEl.innerHTML = `
    <div class="kpi-card"><div class="kpi-label">${isDef ? (isPG ? 'Concedidos / PJ' : 'Concedidos') : (isPG ? 'Tiros / PJ' : 'Volumen Total')}</div><div class="kpi-value">${volMain}</div><div class="kpi-sub">${filtered.length} en ${gamesDiv} PJ</div></div>
    <div class="kpi-card"><div class="kpi-label">${isDef ? 'Conv. Cedidos' : 'Convertidos'}</div><div class="kpi-value">${convMain}</div><div class="kpi-sub">${made} (${filtered.length ? ((made / filtered.length) * 100).toFixed(1) : 0}% FG)</div></div>
    <div class="kpi-card"><div class="kpi-label">${mLabel(isDef ? 'eFG% Cedido' : 'eFG%', 'eFG')}</div><div class="kpi-value" style="color:var(--accent)">${efg}%</div><div class="kpi-sub">${isDef ? 'Efectividad rival' : 'Efectividad campo'}</div></div>
    <div class="kpi-card"><div class="kpi-label">${mLabel('PPT · 3P', 'PPTC')}</div><div class="kpi-value">${ppt}</div><div class="kpi-sub">3P: ${fg3Text}</div></div>
    <div class="kpi-card"><div class="kpi-label">${mLabel('x-eFG% Zonas', 'ShotQuality')}</div><div class="kpi-value">${xEfg}%</div><div class="kpi-sub">Calidad espacial</div></div>
    <div class="kpi-card"><div class="kpi-label">${mLabel('Shot Making', 'ShotMaking')}</div><div class="kpi-value" style="color:${smClr}">${smSign}${shotMaking} pp</div><div class="kpi-sub">Real − Esperado</div></div>
  `;
  bindTooltips(shotKpisEl);

  const shotSplitEl = document.getElementById('shotSplitCards');
  if (shotSplitEl) {
    const fg2Val = isPG ? `${(fg2m / gamesDiv).toFixed(1)} / ${(fg2.length / gamesDiv).toFixed(1)}` : `${fg2m} / ${fg2.length}`;
    const fg3Val = isPG ? `${(fg3m / gamesDiv).toFixed(1)} / ${(fg3.length / gamesDiv).toFixed(1)}` : `${fg3m} / ${fg3.length}`;
    const fg2Sub = isPG ? `${fg2m}/${fg2.length} totales · ${fg2Pct}% acierto (${gamesDiv} PJ)` : `${(fg2m / gamesDiv).toFixed(1)}/${(fg2.length / gamesDiv).toFixed(1)} por partido · ${fg2Pct}%`;
    const fg3Sub = isPG ? `${fg3m}/${fg3.length} totales · ${fg3Pct}% acierto (${gamesDiv} PJ)` : `${(fg3m / gamesDiv).toFixed(1)}/${(fg3.length / gamesDiv).toFixed(1)} por partido · ${fg3Pct}%`;
    shotSplitEl.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">${isDef ? 'Tiros de 2P Concedidos (C / I)' : 'Tiros de 2P (Convertidos / Intentados)'}</div>
        <div class="kpi-value" style="display:flex;align-items:baseline;gap:8px">${fg2Val} <span style="font-size:0.85rem;color:var(--accent);font-weight:700">${fg2Pct}%</span></div>
        <div class="kpi-sub">${fg2Sub}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${isDef ? 'Tiros de 3P Concedidos (C / I)' : 'Tiros de 3P (Convertidos / Intentados)'}</div>
        <div class="kpi-value" style="display:flex;align-items:baseline;gap:8px">${fg3Val} <span style="font-size:0.85rem;color:var(--info);font-weight:700">${fg3Pct}%</span></div>
        <div class="kpi-sub">${fg3Sub}</div>
      </div>
    `;
  }

  const mainCourt = document.getElementById('fibaCourtSvg');
  renderFibaCourt(mainCourt, filtered, state.shotMode, false, gamesDiv, state.shotScale);
  mainCourt.querySelectorAll('.court-zone, .court-pill').forEach(el => {
    el.addEventListener('mouseenter', () => highlightCourtZone(el.dataset.zone));
    el.addEventListener('mouseleave', () => clearCourtZoneHighlight());
  });

  const zTbl = document.getElementById('zoneTable');
  zTbl.innerHTML = buildZoneTableHtml(filtered, gamesDiv, isPG, isDef);
  bindTooltips(zTbl);

  let izA = 0, izM = 0, deA = 0, deM = 0;
  filtered.forEach(s => {
    if ((s.zone_code || '').includes('-IZ')) { izA++; if (s.made) izM++; }
    if ((s.zone_code || '').includes('-DE')) { deA++; if (s.made) deM++; }
  });
  const izPct = izA ? (izM / izA) * 100 : 0;
  const dePct = deA ? (deM / deA) * 100 : 0;
  const totSide = Math.max(1, izA + deA);
  const izVol = ((izA / totSide) * 100).toFixed(0);
  const deVol = 100 - Number(izVol);
  const bias = Math.abs(izPct - dePct) >= 5
    ? (izPct > dePct ? `Ventaja marcada en el perfil izquierdo (+${(izPct - dePct).toFixed(1)}% FG).` : `Ventaja marcada en el perfil derecho (+${(dePct - izPct).toFixed(1)}% FG).`)
    : 'Eficiencia equilibrada entre ambos lados de la cancha.';

  document.getElementById('asymmetryCard').innerHTML = `
    <div style="display:flex;justify-content:space-between;font-size:0.82rem">
      <span>Perfil Izquierdo: <strong>${izM}/${izA} (${izPct.toFixed(1)}%)</strong></span>
      <span>Perfil Derecho: <strong>${deM}/${deA} (${dePct.toFixed(1)}%)</strong></span>
    </div>
    <div class="asymmetry-bar">
      <div style="width:${izVol}%;background:var(--info)" title="Volumen izquierdo ${izVol}%"></div>
      <div style="width:${deVol}%;background:var(--accent)" title="Volumen derecho ${deVol}%"></div>
    </div>
    <div style="font-size:0.77rem;color:var(--text-secondary)">${bias}</div>
  `;
}

/* ========== SUB-TAB 4: PLANTEL DEL EQUIPO + DETALLE Y MAPA DE TIRO INTEGRADO ========== */
function setRosterPosFilter(pos, btn) {
  state.rosterPosFilter = pos;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderTeamRoster();
}

function sortRosterBy(col) {
  if (state.rosterSort.col === col) state.rosterSort.dir = state.rosterSort.dir === 'desc' ? 'asc' : 'desc';
  else state.rosterSort = { col, dir: (col === 'on_drtg' || col === 'avg_tov_pct' || col === 'gmsc_std') ? 'asc' : 'desc' };
  renderTeamRoster();
}

function selectRosterPlayer(pid, scrollToBox = true) {
  state.spotlightPid = pid;
  renderTeamRoster();
  if (scrollToBox) {
    const el = document.getElementById('rosterPlayerSpotlight');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function setSpotlightShotMode(mode) {
  state.spotlightShotMode = mode;
  renderRosterPlayerSpotlight();
}

function setRosterPreset(preset, btn) {
  state.rosterPreset = preset;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderTeamRoster();
}

function setPlayersPreset(preset, btn) {
  state.playersPreset = preset;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderPlayers();
}

function setPlayerStatScale(scale) {
  state.playerStatScale = scale;
  ['rosterScaleSeg', 'playersScaleSeg'].forEach(id => {
    const seg = document.getElementById(id);
    if (!seg) return;
    seg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.scale === scale));
  });
  if (state.mainView === 'teams-hub' && state.profileSubTab === 'plantel') renderTeamRoster();
  if (state.mainView === 'scouting') renderPlayers();
}

function _pScaleVal(p, field) {
  const sc = state.playerStatScale || 'PER_GAME';
  const gp = Math.max(1, p.gp || 1);
  const totMin = p.tot_min || (p.mpg * gp) || 1;
  const mul40 = 40.0 / Math.max(0.5, totMin);
  if (sc === 'TOTAL') {
    const mapT = {
      mpg: p.tot_min ?? +(p.mpg * gp).toFixed(1),
      ppg: p.tot_pts ?? Math.round(p.ppg * gp),
      rpg: p.tot_trb ?? Math.round(p.rpg * gp),
      apg: p.tot_ast ?? Math.round(p.apg * gp),
      stl_pg: p.tot_stl ?? Math.round((p.stl_pg || 0) * gp),
      blk_pg: p.tot_blk ?? Math.round((p.blk_pg || 0) * gp),
      tov_pg: p.tot_tov ?? Math.round((p.tov_pg || 0) * gp),
      fg2_m: p.fg2_m ?? 0, fg2_a: p.fg2_a ?? 0,
      fg3_m: p.fg3_m ?? 0, fg3_a: p.fg3_a ?? 0
    };
    return mapT[field] ?? p[field] ?? 0;
  }
  if (sc === 'PER_40') {
    const map40 = {
      mpg: p.mpg,
      ppg: p.pts_40 ?? +((p.tot_pts ?? p.ppg * gp) * mul40).toFixed(1),
      rpg: p.reb_per_40 ?? +((p.tot_trb ?? p.rpg * gp) * mul40).toFixed(1),
      apg: p.ast_40 ?? +((p.tot_ast ?? p.apg * gp) * mul40).toFixed(1),
      stl_pg: p.stl_40 ?? +((p.tot_stl ?? (p.stl_pg || 0) * gp) * mul40).toFixed(1),
      blk_pg: p.blk_40 ?? +((p.tot_blk ?? (p.blk_pg || 0) * gp) * mul40).toFixed(1),
      tov_pg: p.tov_40 ?? +((p.tot_tov ?? (p.tov_pg || 0) * gp) * mul40).toFixed(1),
      fg2_m: +((p.fg2_m ?? 0) * mul40).toFixed(1), fg2_a: +((p.fg2_a ?? 0) * mul40).toFixed(1),
      fg3_m: +((p.fg3_m ?? 0) * mul40).toFixed(1), fg3_a: +((p.fg3_a ?? 0) * mul40).toFixed(1)
    };
    return map40[field] ?? p[field] ?? 0;
  }
  if (field === 'fg2_m') return p.fg2_mpg ?? (p.fg2_m / gp);
  if (field === 'fg2_a') return p.fg2_apg ?? (p.fg2_a / gp);
  if (field === 'fg3_m') return p.fg3_mpg ?? (p.fg3_m / gp);
  if (field === 'fg3_a') return p.fg3_apg ?? (p.fg3_a / gp);
  return p[field] ?? 0;
}

function _pScaleFmt(p, field) {
  const v = _pScaleVal(p, field);
  if (state.playerStatScale === 'TOTAL' && field !== 'mpg') return String(Math.round(v));
  return f1(v);
}

function _buildPlayerTableCols(preset, scale, includeTeam = false, includeStar = false) {
  const sSuf = scale === 'PER_40' ? '/40' : (scale === 'TOTAL' ? ' Tot' : '');
  const mLbl = scale === 'TOTAL' ? 'Min Tot' : 'Min';
  const base = [
    ...(includeTeam ? [{ id: 'team', lbl: 'Club', left: true, render: p => `<div class="team-inline">${teamLogoHtml(p.team_name, 19)}<span>${p.team_name}</span></div>` }] : []),
    { id: 'pos', lbl: 'Pos', center: true, render: p => `<span class="role-pill">${p.position_group}</span>` },
    { id: 'role', lbl: 'Rol', center: true, render: p => `<span class="role-pill role-${p.role_tier}">${p.role_tier}</span>` },
    { id: 'gp', lbl: mLabel('PJ', 'GP'), sort: 'gp', render: p => p.gp },
    { id: 'mpg', lbl: mLabel(mLbl, 'Min'), sort: 'mpg', render: p => `<strong>${_pScaleFmt(p, 'mpg')}</strong>` }
  ];
  const core = [
    { id: 'ppg', lbl: mLabel('Pts' + sSuf, 'PPG'), sort: 'ppg', render: p => `<strong>${_pScaleFmt(p, 'ppg')}</strong>` },
    { id: 'rpg', lbl: mLabel('Reb' + sSuf, 'RPG'), sort: 'rpg', render: p => _pScaleFmt(p, 'rpg') },
    { id: 'apg', lbl: mLabel('Ast' + sSuf, 'APG'), sort: 'apg', render: p => _pScaleFmt(p, 'apg') },
    { id: 'stl', lbl: 'Rob' + sSuf, sort: 'stl_pg', render: p => _pScaleFmt(p, 'stl_pg') },
    { id: 'blk', lbl: 'Tap' + sSuf, sort: 'blk_pg', render: p => _pScaleFmt(p, 'blk_pg') },
    { id: 'tov', lbl: 'Pér' + sSuf, sort: 'tov_pg', render: p => _pScaleFmt(p, 'tov_pg') },
    { id: 'ts', lbl: mLabel('TS%', 'TS'), sort: 'avg_ts_pct', render: p => pctPill(fp1(p.avg_ts_pct), p.avg_ts_pct_pct) },
    { id: 'usg', lbl: mLabel('USG%', 'USG'), sort: 'avg_usg_pct', render: p => fp1(p.avg_usg_pct) },
    { id: 'net', lbl: mLabel('NET On', 'Net'), sort: 'on_net', render: p => `<span class="${(p.on_net ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}"><strong>${fs1(p.on_net)}</strong></span>` },
    { id: 'gmsc', lbl: mLabel('GmSc', 'GmSc'), sort: 'game_score', render: p => `<strong>${f1(p.game_score)}</strong>` },
    { id: 'rk', lbl: mLabel('Rank', 'Rank99'), sort: 'rank_99', render: p => pctPill(p.rank_99, p.rank_99) }
  ];
  const shooting = [
    { id: 'ppg', lbl: mLabel('Pts' + sSuf, 'PPG'), sort: 'ppg', render: p => `<strong>${_pScaleFmt(p, 'ppg')}</strong>` },
    { id: 'fg2v', lbl: '2P' + sSuf, sort: 'fg2_apg', render: p => `${_pScaleFmt(p, 'fg2_m')}/${_pScaleFmt(p, 'fg2_a')}` },
    { id: 'fg2p', lbl: '2P%', sort: 'fg2_pct', render: p => fp1(p.fg2_pct) },
    { id: 'fg3v', lbl: '3P' + sSuf, sort: 'fg3_apg', render: p => `${_pScaleFmt(p, 'fg3_m')}/${_pScaleFmt(p, 'fg3_a')}` },
    { id: 'fg3p', lbl: '3P%', sort: 'fg3_pct', render: p => fp1(p.fg3_pct) },
    { id: 'fg3r', lbl: '3PAr', sort: 'fg3_rate', render: p => fp1(p.fg3_rate) },
    { id: 'ftp', lbl: 'TL%', sort: 'ft_pct', render: p => fp1(p.ft_pct) },
    { id: 'ftr', lbl: mLabel('FTr', 'FTr'), sort: 'ftr', render: p => f2(p.ftr) },
    { id: 'ts', lbl: mLabel('TS%', 'TS'), sort: 'avg_ts_pct', render: p => pctPill(fp1(p.avg_ts_pct), p.avg_ts_pct_pct) },
    { id: 'ppt2', lbl: mLabel('PPT 2', 'PPT2'), sort: 'avg_ppt2', render: p => f2(p.avg_ppt2) },
    { id: 'ppt3', lbl: mLabel('PPT 3', 'PPT3'), sort: 'avg_ppt3', render: p => f2(p.avg_ppt3) },
    { id: 'ast3', lbl: mLabel('%3P Ast', 'Ast3Pct'), sort: 'assisted_fg3_pct', render: p => fp1(p.assisted_fg3_pct) }
  ];
  const advanced = [
    { id: 'usg', lbl: mLabel('USG%', 'USG'), sort: 'avg_usg_pct', render: p => fp1(p.avg_usg_pct) },
    { id: 'astp', lbl: mLabel('AST%', 'ASTPct'), sort: 'avg_ast_pct', render: p => fp1(p.avg_ast_pct) },
    { id: 'astt', lbl: mLabel('AST/P', 'AstTov'), sort: 'ast_tov', render: p => f2(p.ast_tov) },
    { id: 'tovp', lbl: mLabel('TOV%', 'TOV'), sort: 'avg_tov_pct', render: p => fp1(p.avg_tov_pct) },
    { id: 'abs', lbl: mLabel('% Abs.', 'ShotShare'), sort: 'avg_shot_share_fg', render: p => fp1(p.avg_shot_share_fg) },
    { id: 'ppp', lbl: mLabel('PPP', 'PPP'), sort: 'ppp', render: p => f2(p.ppp) },
    { id: 'r40', lbl: mLabel('Reb/40', 'Reb40'), sort: 'reb_per_40', render: p => f1(p.reb_per_40) },
    { id: 'stk', lbl: mLabel('STOCKS', 'STOCKS'), sort: 'stocks', render: p => f1(p.stocks) },
    { id: 'ast2', lbl: mLabel('%2P Ast', 'Ast2Pct'), sort: 'assisted_fg2_pct', render: p => fp1(p.assisted_fg2_pct) },
    { id: 'net', lbl: mLabel('NET On', 'Net'), sort: 'on_net', render: p => `<span class="${(p.on_net ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}"><strong>${fs1(p.on_net)}</strong></span>` },
    { id: 'gmsc', lbl: mLabel('GmSc', 'GmSc'), sort: 'game_score', render: p => `<strong>${f1(p.game_score)}</strong>` },
    { id: 'rk', lbl: mLabel('Rank', 'Rank99'), sort: 'rank_99', render: p => pctPill(p.rank_99, p.rank_99) }
  ];
  if (preset === 'SHOOTING') return [...base, ...shooting];
  if (preset === 'ADVANCED') return [...base, ...advanced];
  if (preset === 'ALL') {
    const seen = new Set(base.map(c => c.id));
    const all = [...base];
    [...core, ...shooting, ...advanced].forEach(c => { if (!seen.has(c.id)) { seen.add(c.id); all.push(c); } });
    return all;
  }
  return [...base, ...core];
}

function renderTeamRoster() {
  const tbl = document.getElementById('rosterTable');
  if (!tbl || !state.activeTeam) return;
  const src = getProfileBundle();
  let roster = (src.players_summary || []).filter(p => p.team_name === state.activeTeam);
  if (state.rosterPosFilter !== 'ALL') {
    roster = roster.filter(p => p.position_group === state.rosterPosFilter);
  }

  const { col, dir } = state.rosterSort;
  const sCls = c => col === c ? (dir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';
  const sortVal = (p, c) => (['mpg', 'ppg', 'rpg', 'apg', 'stl_pg', 'blk_pg', 'tov_pg'].includes(c) ? _pScaleVal(p, c) : (p[c] ?? -9999));
  roster = [...roster].sort((a, b) => dir === 'desc' ? (sortVal(b, col) - sortVal(a, col)) : (sortVal(a, col) - sortVal(b, col)));
  window._lastRosterRows = roster;

  if (!state.spotlightPid || !roster.some(p => p.player_id === state.spotlightPid)) {
    state.spotlightPid = roster[0] ? roster[0].player_id : null;
  }

  const cols = _buildPlayerTableCols(state.rosterPreset || 'CORE', state.playerStatScale || 'PER_GAME', false, false);
  const rows = roster.map(p => {
    const selCls = p.player_id === state.spotlightPid ? 'row-selected' : '';
    return `
      <tr class="clickable ${selCls}" onclick="selectRosterPlayer(${p.player_id}, true)">
        <td class="left">
          <div class="team-inline">
            ${playerPhotoHtml(p, 28, true)}
            <div>
              <span class="entity-name">${p.full_name}</span>
              <span class="entity-sub">${p.player_archetype || p.position_group}</span>
            </div>
          </div>
        </td>
        ${cols.map(c => `<td class="${c.left ? 'left' : (c.center ? 'center' : '')}">${c.render(p)}</td>`).join('')}
      </tr>
    `;
  }).join('');

  tbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Jugador</th>
      ${cols.map(c => `<th class="${c.left ? 'left' : (c.center ? 'center' : '')} ${c.sort ? sCls(c.sort) : ''}" ${c.sort ? `onclick="sortRosterBy('${c.sort}')"` : ''}>${c.lbl}</th>`).join('')}
    </tr></thead>
    <tbody>${rows || `<tr><td colspan="${cols.length + 1}" class="left" style="color:var(--text-muted)">Sin jugadores registrados en esta vista.</td></tr>`}</tbody>
  `;
  bindTooltips(tbl);
  renderRosterPlayerSpotlight();
}

function jumpToScoutingSimilar(pid) {
  closePlayerDrawer();
  state.simTargetPid = pid;
  switchMainView('scouting');
  switchPlayersSubTab('similar');
  const p = findPlayerAnyLeague(pid).player;
  const inp = document.getElementById('simSearchInput');
  if (inp && p) inp.value = `${p.full_name} (${p.team_name})`;
  renderSimExplorer();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function jumpToComparePlayer(pid) {
  const p = findPlayerAnyLeague(pid).player;
  if (p) {
    state.cmpPlayerAPid = p.player_id;
    const inp = document.getElementById('cmpPlayerAInput');
    if (inp) inp.value = `${p.full_name} (${p.team_name})`;
  }
  switchMainView('compare');
  setTimeout(() => {
    document.getElementById('cmpPlayerAInput')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

function renderRosterPlayerSpotlight() {
  const box = document.getElementById('rosterPlayerSpotlight');
  if (!box) return;
  const src = getProfileBundle();
  const p = (src.players_summary || []).find(x => x.player_id === state.spotlightPid);
  if (!p) {
    box.innerHTML = '<p class="card-desc">Seleccioná un jugador del plantel para ver sus estadísticas detalladas y su mapa de tiro FIBA.</p>';
    return;
  }

  const ph = state.profilePhase || 'ALL';
  const pShots = (DATA.shots || []).filter(s => s.player_id === p.player_id && (ph === 'ALL' || s.phase === ph));
  const mode = state.spotlightShotMode || 'BOTH';

  const bars = [
    { lbl: 'Anotación (Pts)', val: p.ppg, pct: getPlayerPct(p, 'ppg') },
    { lbl: 'Eficiencia (TS%)', val: p.avg_ts_pct + '%', pct: getPlayerPct(p, 'avg_ts_pct') },
    { lbl: 'Uso Ofensivo (USG%)', val: p.avg_usg_pct + '%', pct: getPlayerPct(p, 'avg_usg_pct') },
    { lbl: 'PPT Campo', val: p.avg_pptc, pct: getPlayerPct(p, 'avg_pptc') },
    { lbl: 'Creación (AST%)', val: p.avg_ast_pct + '%', pct: getPlayerPct(p, 'avg_ast_pct') },
    { lbl: 'Rebote / 40 min', val: p.reb_per_40, pct: getPlayerPct(p, 'reb_per_40') },
    { lbl: 'Game Score', val: p.game_score, pct: getPlayerPct(p, 'game_score') }
  ].map(b => {
    const col = pctColorHex(b.pct);
    return `<div class="savant-row">
      <span style="color:var(--text-secondary);font-weight:600">${b.lbl}</span>
      <div class="savant-track">
        <div class="savant-fill" style="width:${b.pct}%;background:${col}"></div>
        <div class="savant-dot" style="left:${b.pct}%;background:${col}">${b.pct}</div>
      </div>
      <strong style="text-align:right">${b.val}</strong>
    </div>`;
  }).join('');

  const sims = computeSimilarPlayers(p.player_id, true, true, 4, false);

  box.innerHTML = `
    <div class="card-header" style="border-bottom:1px solid var(--border);padding-bottom:14px">
      <div class="team-inline" style="gap:14px">
        ${playerPhotoHtml(p, 56, true)}
        <div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:1.22rem;font-weight:800">${p.full_name}</h3>
            <span class="role-pill">${p.position_group}</span>
            ${p.height_cm ? `<span class="role-pill" title="${p.height_cm} cm">${fmtHeight(p.height_cm)}</span>` : ''}
            <span class="role-pill role-${p.role_tier}">${p.role_tier}</span>
            ${pctPill('Rank ' + p.rank_99, p.rank_99)}
          </div>
          <div class="team-inline" style="margin-top:5px;gap:6px;font-size:0.8rem;color:var(--text-secondary)">
            ${teamLogoHtml(p.team_name, 18)}
            <span><strong>${p.team_name}</strong> · ${p.player_archetype} · ${p.gp} PJ · ${p.mpg} min/PJ</span>
          </div>
        </div>
      </div>
      <div class="control-group">
        ${starBtnHtml(p)}
        <button class="btn-outline-sm" onclick="jumpToScoutingSimilar(${p.player_id})">Buscar similares →</button>
        <button class="btn-outline-sm" onclick="jumpToComparePlayer(${p.player_id})">Comparar cara a cara →</button>
      </div>
    </div>

    ${renderPlayerQualityStripHtml(p)}

    <div class="kpi-grid-6" style="margin-bottom:16px">
      <div class="kpi-card"><div class="kpi-label">Pts / Reb / Ast</div><div class="kpi-value" style="font-size:1.15rem">${p.ppg} / ${p.rpg} / ${p.apg}</div><div class="kpi-sub">Rob ${f1(p.stl_pg ?? 0)} · Tap ${f1(p.blk_pg ?? 0)} · Pér ${f1(p.tov_pg ?? 0)}</div></div>
      <div class="kpi-card"><div class="kpi-label">Splits (2P / 3P / TL)</div><div class="kpi-value" style="font-size:1.1rem">${p.fg2_pct}% / ${p.fg3_pct}% / ${p.ft_pct}%</div><div class="kpi-sub">${f1(p.fg2_mpg ?? (p.gp ? p.fg2_m / p.gp : 0))}/${f1(p.fg2_apg ?? (p.gp ? p.fg2_a / p.gp : 0))} 2P/PJ · ${f1(p.fg3_mpg ?? (p.gp ? p.fg3_m / p.gp : 0))}/${f1(p.fg3_apg ?? (p.gp ? p.fg3_a / p.gp : 0))} 3P/PJ · ${p.ft_m}/${p.ft_a} TL</div></div>
      <div class="kpi-card"><div class="kpi-label">${mLabel('TS% / PPP', 'TS')}</div><div class="kpi-value" style="font-size:1.15rem;color:var(--accent)">${p.avg_ts_pct}%</div><div class="kpi-sub">${p.ppp} pts/pos · FTr ${p.ftr}</div></div>
      <div class="kpi-card"><div class="kpi-label">${mLabel('USG% / % Absor.', 'USG')}</div><div class="kpi-value" style="font-size:1.15rem">${p.avg_usg_pct}%</div><div class="kpi-sub">Absorbe ${p.avg_shot_share_fg}% tiros</div></div>
      <div class="kpi-card"><div class="kpi-label">${mLabel('En Cancha NET', 'Net')}</div><div class="kpi-value" style="font-size:1.15rem;color:${(p.on_net ?? 0) >= 0 ? 'var(--pos)' : 'var(--neg)'}">${p.on_net !== null && p.on_net !== undefined ? (p.on_net > 0 ? '+' : '') + p.on_net : '—'}</div><div class="kpi-sub">ORtg ${p.on_ortg ?? '—'} · DRtg ${p.on_drtg ?? '—'}</div></div>
      <div class="kpi-card"><div class="kpi-label">${mLabel('Game Score', 'GmSc')}</div><div class="kpi-value" style="font-size:1.15rem">${p.game_score}</div><div class="kpi-sub">Estab. σ ${p.gmsc_std} · STOCKS ${p.stocks}</div></div>
    </div>

    <div class="spotlight-grid">
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <h4 class="card-title" style="margin:0">Mapa de Tiro FIBA (${pShots.length} tiros)</h4>
          <div class="segmented">
            <button class="seg-btn ${mode === 'ZONES' ? 'active' : ''}" onclick="setSpotlightShotMode('ZONES')">Zonas</button>
            <button class="seg-btn ${mode === 'BOTH' ? 'active' : ''}" onclick="setSpotlightShotMode('BOTH')">Combinado</button>
            <button class="seg-btn ${mode === 'DOTS' ? 'active' : ''}" onclick="setSpotlightShotMode('DOTS')">Puntos</button>
          </div>
        </div>
        <div class="svg-container">
          <svg id="spotlightCourtSvg" class="fiba-court" style="cursor:zoom-in" title="Clic para ampliar la cancha" onclick="openCourtZoom('spotlightCourtSvg')" viewBox="0 0 500 467"></svg>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">
          <div class="kpi-card" style="padding:10px 12px">
            <div class="kpi-label">Tiros de 2P / PJ (C / I)</div>
            <div class="kpi-value" style="font-size:1.15rem">${f1(p.fg2_mpg ?? (p.gp ? p.fg2_m / p.gp : 0))} / ${f1(p.fg2_apg ?? (p.gp ? p.fg2_a / p.gp : 0))} <span style="font-size:0.8rem;color:var(--accent)">${fp1(p.fg2_pct)}</span></div>
            <div class="kpi-sub">${p.fg2_m}/${p.fg2_a} en ${p.gp} PJ</div>
          </div>
          <div class="kpi-card" style="padding:10px 12px">
            <div class="kpi-label">Tiros de 3P / PJ (C / I)</div>
            <div class="kpi-value" style="font-size:1.15rem">${f1(p.fg3_mpg ?? (p.gp ? p.fg3_m / p.gp : 0))} / ${f1(p.fg3_apg ?? (p.gp ? p.fg3_a / p.gp : 0))} <span style="font-size:0.8rem;color:var(--info)">${fp1(p.fg3_pct)}</span></div>
            <div class="kpi-sub">${p.fg3_m}/${p.fg3_a} en ${p.gp} PJ</div>
          </div>
        </div>
      </div>

      <div>
        <div style="margin-bottom:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <h4 class="card-title" style="margin:0">Percentiles Individuales (vs. Liga)</h4>
            <div style="display:flex;gap:10px;font-size:0.74rem;color:var(--text-secondary)">
              <label style="cursor:pointer"><input type="checkbox" ${state.pctSamePos ? 'checked' : ''} onchange="togglePctScope('pos'); renderRosterPlayerSpotlight()"> Misma Posición</label>
              <label style="cursor:pointer"><input type="checkbox" ${state.pctSameRole ? 'checked' : ''} onchange="togglePctScope('role'); renderRosterPlayerSpotlight()"> Mismo Rol</label>
            </div>
          </div>
          ${bars}
        </div>

        <h4 class="card-title" style="margin-bottom:8px">Eficiencia por Zona de Tiro</h4>
        <div class="table-wrap" style="margin-bottom:14px"><table id="spotlightZoneTable" class="pro-table"></table></div>

        ${sims.length ? `
          <h4 class="card-title" style="margin-bottom:8px">Jugadores Más Similares en la Liga</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:8px">
            ${sims.map(s => `
              <div class="insight-item" style="margin:0;justify-content:space-between;cursor:pointer" onclick="openPlayerDrawer(${s.player_id})">
                <div class="team-inline" style="gap:7px;min-width:0">
                  ${teamLogoHtml(s.team_name, 20)}
                  <div style="min-width:0"><strong style="font-size:0.79rem">${s.full_name}</strong><span class="entity-sub">${s.team_name} · ${s.ppg} pts</span></div>
                </div>
                <span class="pct pct-5" style="min-width:44px;font-size:0.72rem">${s.similarity_pct}%</span>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;

  window._spotlightPlayerName = `${p.full_name} (${p.team_name})`;
  const zHtml = buildZoneTableHtml(pShots, Math.max(1, p.gp || 1), false, false);
  window._spotlightZoneTableHtml = zHtml;
  const sTbl = document.getElementById('spotlightZoneTable');
  if (sTbl) { sTbl.innerHTML = zHtml; bindTooltips(sTbl); }

  const sCourt = document.getElementById('spotlightCourtSvg');
  renderFibaCourt(sCourt, pShots, mode, false, Math.max(1, p.gp || 1), 'TOTAL');
  if (sCourt) {
    sCourt.querySelectorAll('.court-zone, .court-pill').forEach(el => {
      el.addEventListener('mouseenter', () => highlightCourtZone(el.dataset.zone));
      el.addEventListener('mouseleave', () => clearCourtZoneHighlight());
    });
  }
  bindTooltips(box);
}

/* ========== SUB-TAB 5: QUINTETOS Y QUÍMICA DEL EQUIPO ========== */
function setMinLineupMin(m, btn) {
  state.minLineupMin = m;
  state.showAllLineups = false;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTeamLineupsAll();
}
function toggleShowAllLineups() {
  state.showAllLineups = !state.showAllLineups;
  renderTeamLineupsAll();
}
function sortLineupsBy(col) {
  if (state.lineupSort.col === col) state.lineupSort.dir = state.lineupSort.dir === 'desc' ? 'asc' : 'desc';
  else state.lineupSort = { col, dir: (col === 'drtg' || col === 'tov_pct') ? 'asc' : 'desc' };
  renderTeamLineupsAll();
}
function sortAssistBy(col) {
  if (state.assistSort.col === col) state.assistSort.dir = state.assistSort.dir === 'desc' ? 'asc' : 'desc';
  else state.assistSort = { col, dir: 'desc' };
  renderTeamLineupsAll();
}
function sortSynergyBy(col) {
  if (state.synSort.col === col) state.synSort.dir = state.synSort.dir === 'desc' ? 'asc' : 'desc';
  else state.synSort = { col, dir: 'desc' };
  renderShotSynergy(state.activeTeam);
}
function sortOnOffBy(col) {
  if (state.onOffSort.col === col) state.onOffSort.dir = state.onOffSort.dir === 'desc' ? 'asc' : 'desc';
  else state.onOffSort = { col, dir: 'desc' };
  renderOnOffTable(state.activeTeam);
}

function renderTeamLineupsAll() {
  if (!state.activeTeam) return;
  const team = state.activeTeam;
  const src = getProfileBundle();

  // 1. Alineaciones de 5
  const { col: lCol, dir: lDir } = state.lineupSort;
  const lCls = c => lCol === c ? (lDir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';
  const allL = (src.lineups_summary || [])
    .filter(l => l.team_name === team && l.minutes >= state.minLineupMin)
    .sort((a, b) => {
      const av = a[lCol] ?? -9999;
      const bv = b[lCol] ?? -9999;
      return lDir === 'desc' ? (bv - av) : (av - bv);
    });
  const visibleL = state.showAllLineups ? allL : allL.slice(0, 15);
  const lTbl = document.getElementById('lineupsTable');
  lTbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Quinteto (5 Jugadores en Cancha)</th>
      <th class="${lCls('minutes')}" onclick="sortLineupsBy('minutes')">${mLabel('MIN', 'Min')}</th>
      <th class="${lCls('pace')}" onclick="sortLineupsBy('pace')">${mLabel('PACE', 'Pace')}</th>
      <th class="${lCls('ortg')}" onclick="sortLineupsBy('ortg')">${mLabel('ORtg', 'ORtg')}</th>
      <th class="${lCls('drtg')}" onclick="sortLineupsBy('drtg')">${mLabel('DRtg', 'DRtg')}</th>
      <th class="${lCls('net_rtg')}" onclick="sortLineupsBy('net_rtg')">${mLabel('NET', 'Net')}</th>
      <th class="${lCls('efg_pct')}" onclick="sortLineupsBy('efg_pct')">${mLabel('eFG%', 'eFG')}</th>
      <th class="${lCls('tov_pct')}" onclick="sortLineupsBy('tov_pct')">${mLabel('TOV%', 'TOV')}</th>
      <th class="${lCls('orb')}" onclick="sortLineupsBy('orb')">${mLabel('ORB', 'ORB')}</th>
      <th class="${lCls('poss')}" onclick="sortLineupsBy('poss')">${mLabel('POSS OFF', 'Poss')}</th>
      <th class="${lCls('poss_def')}" onclick="sortLineupsBy('poss_def')">${mLabel('POSS DEF', 'Poss')}</th>
    </tr></thead>
    <tbody>${visibleL.map(l => `
      <tr>
        <td class="left"><div class="lineup-chips">${(l.lineup_players || []).map(p => `<span class="p-chip" style="cursor:pointer" onclick="openPlayerDrawer(${p.id})">${p.name}</span>`).join('')}</div></td>
        <td><strong>${f1(l.minutes)}</strong></td>
        <td>${f1(l.pace)}</td>
        <td>${f1(l.ortg)}</td>
        <td>${f1(l.drtg)}</td>
        <td>${divBarHtml(l.net_rtg, 35)}</td>
        <td>${fp1(l.efg_pct)}</td>
        <td>${fp1(l.tov_pct)}</td>
        <td>${l.orb ?? '—'}</td>
        <td>${f1(l.poss)}</td>
        <td>${f1(l.poss_def)}</td>
      </tr>`).join('') || '<tr><td colspan="11" class="left" style="color:var(--text-muted)">Sin quintetos que superen el umbral de minutos seleccionado.</td></tr>'}
    </tbody>
  `;
  bindTooltips(lTbl);
  const moreWrap = document.getElementById('lineupsMoreWrap');
  if (moreWrap) {
    moreWrap.innerHTML = allL.length > 15
      ? `<button class="btn-outline-sm" onclick="toggleShowAllLineups()">${state.showAllLineups ? 'Mostrar Top 15' : `Ver todos los quintetos (${allL.length})`}</button>`
      : '';
  }

  // 2. On/Off
  renderOnOffTable(team);
  // 3. Rotaciones minuto a minuto
  renderRotations(team);
  // 4. Red de Asistencias
  const { col: aCol, dir: aDir } = state.assistSort;
  const aCls = c => aCol === c ? (aDir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';
  const aLinks = (src.assist_links || [])
    .filter(x => x.team_name === team)
    .sort((a, b) => aDir === 'desc' ? ((b[aCol] || 0) - (a[aCol] || 0)) : ((a[aCol] || 0) - (b[aCol] || 0)))
    .slice(0, 20);
  window._visibleAssistLinks = aLinks;
  const aTbl = document.getElementById('assistNetTable');
  aTbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Asistente → Anotador</th>
      <th class="left">Zona Principal de Definición</th>
      <th class="${aCls('ast')}" onclick="sortAssistBy('ast')">${mLabel('Asistencias', 'AssistVol')}</th>
      <th class="${aCls('pts')}" onclick="sortAssistBy('pts')">${mLabel('Puntos Generados', 'PtsGen')}</th>
    </tr></thead>
    <tbody>${aLinks.map((x, idx) => `
      <tr class="clickable" onclick="openAssistDrawer(${idx})" title="Clic para ver mapa y zonas de esta conexión">
        <td class="left"><strong>${x.assister}</strong> <span style="color:var(--accent)">→</span> <strong>${x.scorer}</strong></td>
        <td class="left"><span class="role-pill">${x.top_zone || '—'}</span></td>
        <td><strong>${x.ast}</strong></td>
        <td><strong>${x.pts} pts</strong></td>
      </tr>`).join('') || '<tr><td colspan="4" class="left" style="color:var(--text-muted)">Sin conexiones de asistencia registradas.</td></tr>'}
    </tbody>
  `;
  bindTooltips(aTbl);

  // 5. Creación Oculta (Shot Synergy)
  renderShotSynergy(team);
}

function ooDualCell(onVal, offVal, diffVal, maxScale, unit, higherIsBetter, dec = 1) {
  const fmt = v => (v === null || v === undefined || Number.isNaN(v)) ? '—' : Number(v).toFixed(dec);
  const w = v => (v === null || v === undefined || Number.isNaN(v)) ? 0 : Math.max(3, Math.min(100, (Math.abs(v) / maxScale) * 100));
  let dCls = 'neu', dTxt = '—';
  if (diffVal !== null && diffVal !== undefined && !Number.isNaN(diffVal)) {
    const sign = diffVal > 0 ? '+' : '';
    dTxt = `${sign}${Number(diffVal).toFixed(dec)}${unit ? ' ' + unit : ''}`;
    if (diffVal !== 0) dCls = (higherIsBetter ? diffVal > 0 : diffVal < 0) ? 'pos' : 'neg';
  }
  return `<div class="oo-cell" title="ON: ${fmt(onVal)} · OFF: ${fmt(offVal)} · Δ: ${dTxt}">
    <div class="oo-bar-row"><div class="oo-bar-track"><div class="oo-bar-on" style="width:${w(onVal).toFixed(1)}%"></div></div><span class="oo-val">${fmt(onVal)}</span></div>
    <div class="oo-bar-row"><div class="oo-bar-track"><div class="oo-bar-off" style="width:${w(offVal).toFixed(1)}%"></div></div><span class="oo-val off">${fmt(offVal)}</span></div>
    <div class="oo-delta ${dCls}">${dTxt}</div>
  </div>`;
}

function ooMinCell(onMin, offMin) {
  const tot = Math.max(1, (onMin || 0) + (offMin || 0));
  return `<div class="oo-cell" title="ON: ${onMin ?? 0} min · OFF: ${offMin ?? 0} min">
    <div class="oo-bar-row"><div class="oo-bar-track"><div class="oo-bar-on" style="width:${Math.min(100, ((onMin || 0) / tot) * 100).toFixed(1)}%"></div></div><span class="oo-val">${onMin ?? '—'}</span></div>
    <div class="oo-bar-row"><div class="oo-bar-track"><div class="oo-bar-off" style="width:${Math.min(100, ((offMin || 0) / tot) * 100).toFixed(1)}%"></div></div><span class="oo-val off">${offMin ?? '—'}</span></div>
    <div class="oo-delta neu">ON / OFF</div>
  </div>`;
}

function renderOnOffTable(team) {
  const src = getProfileBundle();
  const ooTbl = document.getElementById('onOffTable');
  if (!ooTbl) return;
  const { col, dir } = state.onOffSort;
  const sCls = c => col === c ? (dir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';

  const filtered = (src.on_off_rows || [])
    .filter(r => r.team_name === team && (r.on_poss || 0) > 0)
    .sort((a, b) => dir === 'desc' ? ((b[col] ?? -9999) - (a[col] ?? -9999)) : ((a[col] ?? -9999) - (b[col] ?? -9999)));

  const maxOrtg = Math.max(120, ...filtered.map(r => Math.max(r.on_ortg || 0, r.off_ortg || 0)));
  const maxDrtg = Math.max(120, ...filtered.map(r => Math.max(r.on_drtg || 0, r.off_drtg || 0)));
  const maxNet = Math.max(25, ...filtered.map(r => Math.max(Math.abs(r.on_net_rtg || 0), Math.abs(r.off_net_rtg || 0))));

  ooTbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Jugador</th>
      <th class="${sCls('on_min')}" onclick="sortOnOffBy('on_min')">${mLabel('MIN', 'Min')}</th>
      <th class="${sCls('ortg_diff')}" onclick="sortOnOffBy('ortg_diff')">${mLabel('ORtg', 'ORtg')}</th>
      <th class="${sCls('drtg_diff')}" onclick="sortOnOffBy('drtg_diff')">${mLabel('DRtg', 'DRtg')}</th>
      <th class="${sCls('on_off_diff')}" onclick="sortOnOffBy('on_off_diff')">${mLabel('NET', 'OnOff')}</th>
      <th class="${sCls('efg_diff')}" onclick="sortOnOffBy('efg_diff')">${mLabel('eFG%', 'eFG')}</th>
      <th class="${sCls('tov_diff')}" onclick="sortOnOffBy('tov_diff')">${mLabel('TOV%', 'TOV')}</th>
      <th class="${sCls('ftr_diff')}" onclick="sortOnOffBy('ftr_diff')">${mLabel('FTr', 'FTr')}</th>
    </tr></thead>
    <tbody>${filtered.map(r => `
      <tr class="clickable" onclick="openPlayerDrawer(${r.player_id})">
        <td class="left">
          <span class="entity-name">${r.player_name}</span>${r.low_sample ? '<span class="oo-badge-low">Muestra reducida</span>' : ''}
          <span class="entity-sub">${r.games_played || '?'} PJ · ${r.on_poss} pos ON</span>
        </td>
        <td>${ooMinCell(r.on_min, r.off_min)}</td>
        <td>${ooDualCell(r.on_ortg, r.off_ortg, r.ortg_diff, maxOrtg, '', true)}</td>
        <td>${ooDualCell(r.on_drtg, r.off_drtg, r.drtg_diff, maxDrtg, '', false)}</td>
        <td>${ooDualCell(r.on_net_rtg, r.off_net_rtg, r.on_off_diff, maxNet, '', true)}</td>
        <td>${ooDualCell(r.on_efg, r.off_efg, r.efg_diff, 80, 'pp', true)}</td>
        <td>${ooDualCell(r.on_tov, r.off_tov, r.tov_diff, 35, 'pp', false)}</td>
        <td>${ooDualCell(r.on_ftr, r.off_ftr, r.ftr_diff, 0.8, '', true, 2)}</td>
      </tr>`).join('') || '<tr><td colspan="8" class="left" style="color:var(--text-muted)">Sin datos On/Off para esta selección.</td></tr>'}
    </tbody>
  `;
  bindTooltips(ooTbl);
}

function rotLevelClass(pct) {
  if (pct >= 80) return 'rot-lvl-5';
  if (pct >= 60) return 'rot-lvl-4';
  if (pct >= 40) return 'rot-lvl-3';
  if (pct >= 20) return 'rot-lvl-2';
  if (pct > 0) return 'rot-lvl-1';
  return 'rot-lvl-0';
}
function formatRotClock(m) { return `Q${Math.floor(m / 10) + 1} · Min ${(m % 10) + 1}`; }

function renderRotations(team) {
  const src = getProfileBundle();
  const container = document.getElementById('rotationsContainer');
  const badgesEl = document.getElementById('rotationsHeaderBadges');
  if (!container) return;
  const rot = (src.rotations_by_team || {})[team];
  if (!rot || !rot.players || !rot.players.length) {
    if (badgesEl) badgesEl.innerHTML = '';
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.84rem">Sin datos suficientes de rotaciones Play-by-Play en esta fase.</p>';
    return;
  }

  window._currentRotation = rot;
  const m = state.rotMinute ?? 24;
  if (badgesEl) {
    const netSign = rot.team_net > 0 ? '+' : '';
    const netClr = rot.team_net >= 0 ? '#059669' : '#dc2626';
    badgesEl.innerHTML = `
      <div class="rot-kpi-pill"><div class="rk-lbl">Partidos</div><div class="rk-val">${rot.games_count}</div></div>
      <div class="rot-kpi-pill"><div class="rk-lbl">NET</div><div class="rk-val" style="color:${netClr}">${netSign}${rot.team_net}</div></div>
    `;
  }

  const margins = rot.margin_by_min || new Array(40).fill(0);
  const maxAbsM = Math.max(5, ...margins.map(v => Math.abs(v)));
  const svgW = 800, svgH = 54, midY = svgH / 2;
  const pts = margins.map((val, idx) => `${(((idx + 0.5) / 40) * svgW).toFixed(1)},${(midY - (val / maxAbsM) * (midY - 6)).toFixed(1)}`).join(' ');

  const rowsHtml = rot.players.map(p => {
    const cells = p.mins_by_min.map((pct, idx) => {
      const qEnd = (idx + 1) % 10 === 0 && idx < 39 ? ' q-end' : '';
      const act = idx === m ? ' active-min' : '';
      return `<div class="rot-cell ${rotLevelClass(pct)}${qEnd}${act}" data-min="${idx}" title="${p.player_name} · ${formatRotClock(idx)}: ${pct}% en cancha" onclick="updateRotationMinute(${idx})"></div>`;
    }).join('');
    const pmClr = p.pm >= 0 ? '#059669' : '#dc2626';
    const netClr = p.net >= 0 ? '#059669' : '#dc2626';
    return `<div class="rot-row" data-pid="${p.player_id}">
      <div class="rot-name" onclick="openPlayerDrawer(${p.player_id})">${p.player_name}</div>
      <div class="rot-cells">${cells}</div>
      <div class="rot-stat-vals">
        <span>${p.q_mpg[0]}</span><span>${p.q_mpg[1]}</span><span>${p.q_mpg[2]}</span><span>${p.q_mpg[3]}</span>
        <span class="strong">${p.mpg}</span>
        <span class="strong" style="color:${netClr}">${p.net > 0 ? '+' : ''}${p.net}</span>
        <span>${p.ortg}</span><span>${p.drtg}</span>
        <span class="strong" style="color:${pmClr}">${p.pm > 0 ? '+' : ''}${p.pm}</span>
      </div>
    </div>`;
  }).join('');

  container.innerHTML = `
    <div class="rot-legend">
      <span class="rot-leg-chip rot-lvl-1">&lt;20%</span>
      <span class="rot-leg-chip rot-lvl-2">20–40%</span>
      <span class="rot-leg-chip rot-lvl-3">40–60%</span>
      <span class="rot-leg-chip rot-lvl-4">60–80%</span>
      <span class="rot-leg-chip rot-lvl-5">80%+</span>
      <span style="color:var(--text-muted);margin-left:6px">% de partidos en cancha por minuto</span>
    </div>
    <div id="rotHighlightBox" class="rot-highlight-box"></div>
    <div class="rot-slider-wrap">
      <span style="font-size:0.74rem;font-weight:700;color:var(--text-secondary);min-width:112px">Minuto del partido</span>
      <input id="rotMinuteSlider" type="range" min="0" max="39" value="${m}" oninput="updateRotationMinute(Number(this.value))">
      <span id="rotMinuteLabel" style="font-size:0.78rem;font-weight:700;min-width:85px;text-align:right">${formatRotClock(m)}</span>
    </div>
    <div class="rot-grid-scroll"><div class="rot-matrix">
      <div class="rot-q-headers">
        <div style="text-align:right;padding-right:6px">Score margin</div>
        <svg id="rotMarginSvg" viewBox="0 0 ${svgW} ${svgH}" style="width:100%;height:${svgH}px;display:block">
          <line x1="0" y1="${midY}" x2="${svgW}" y2="${midY}" stroke="#cbd5e1" stroke-dasharray="3,3" stroke-width="1"/>
          <line x1="${svgW * 0.25}" y1="0" x2="${svgW * 0.25}" y2="${svgH}" stroke="#e2e8f0" stroke-width="1"/>
          <line x1="${svgW * 0.50}" y1="0" x2="${svgW * 0.50}" y2="${svgH}" stroke="#e2e8f0" stroke-width="1"/>
          <line x1="${svgW * 0.75}" y1="0" x2="${svgW * 0.75}" y2="${svgH}" stroke="#e2e8f0" stroke-width="1"/>
          <polyline fill="none" stroke="#0f172a" stroke-width="1.8" points="${pts}"/>
          <line id="rotMarginCursor" x1="0" y1="0" x2="0" y2="${svgH}" stroke="#c96b34" stroke-width="2"/>
        </svg>
        <div></div>
      </div>
      <div class="rot-q-headers">
        <div>Jugador</div>
        <div class="rot-q-cols"><span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span></div>
        <div class="rot-stat-cols">
          <span>Q1</span><span>Q2</span><span>Q3</span><span>Q4</span>
          <span>${mLabel('MPG', 'Min')}</span><span>${mLabel('NET', 'Net')}</span><span>${mLabel('ORtg', 'ORtg')}</span><span>${mLabel('DRtg', 'DRtg')}</span><span>${mLabel('+/-', 'PlusMinus')}</span>
        </div>
      </div>
      ${rowsHtml}
    </div></div>
  `;
  bindTooltips(container);
  updateRotationMinute(m);
}

function updateRotationMinute(m) {
  const rot = window._currentRotation;
  if (!rot) return;
  state.rotMinute = m;
  const slider = document.getElementById('rotMinuteSlider');
  if (slider && Number(slider.value) !== m) slider.value = m;
  const lbl = document.getElementById('rotMinuteLabel');
  if (lbl) lbl.textContent = formatRotClock(m);
  const cursor = document.getElementById('rotMarginCursor');
  if (cursor) {
    const cx = (((m + 0.5) / 40) * 800).toFixed(1);
    cursor.setAttribute('x1', cx); cursor.setAttribute('x2', cx);
  }
  document.querySelectorAll('#rotationsContainer .rot-cell.active-min').forEach(el => el.classList.remove('active-min'));
  document.querySelectorAll(`#rotationsContainer .rot-cell[data-min="${m}"]`).forEach(el => el.classList.add('active-min'));

  const tl = (rot.top_lineup_by_min || [])[m] || { pids: [], pct: 0, min: 0, pm: 0 };
  const topSet = new Set(tl.pids || []);
  document.querySelectorAll('#rotationsContainer .rot-row').forEach(row => {
    const pid = Number(row.getAttribute('data-pid'));
    row.querySelector('.rot-name')?.classList.toggle('in-top', topSet.has(pid));
  });

  const hlBox = document.getElementById('rotHighlightBox');
  if (hlBox) {
    const names = rot.player_names || {};
    const pills = (tl.pids || []).map(pid => `<span class="rot-player-pill">${names[String(pid)] || ('J' + pid)}</span>`).join('');
    const marginVal = (rot.margin_by_min || [])[m] ?? 0;
    hlBox.innerHTML = `
      <div>
        <div class="rot-hl-title">${formatRotClock(m)} · Quinteto más usado — ${tl.pct}% del tiempo</div>
        <div class="rot-lineup-pills">${pills || '<span style="color:var(--text-muted)">Sin quinteto registrado</span>'}</div>
      </div>
      <div class="rot-hl-meta">
        <div>Juntos <strong>${tl.min} min</strong> · <strong style="color:${tl.pm >= 0 ? '#059669' : '#dc2626'}">${tl.pm > 0 ? '+' : ''}${tl.pm}</strong> (${tl.pf ?? 0}-${tl.pa ?? 0})</div>
        <div>Score margin equipo: <strong style="color:${marginVal >= 0 ? '#059669' : '#dc2626'}">${marginVal > 0 ? '+' : ''}${marginVal}</strong></div>
      </div>
    `;
  }
}

function openAssistDrawer(idx) {
  const link = (window._visibleAssistLinks || [])[idx];
  if (!link) return;
  const zList = link.zones_breakdown || [];
  const fams = (DATA.shots_lookups && DATA.shots_lookups.families) || [];

  // 1) Zonas y cantidades EXACTAS de la conexión (coinciden 100% con la tabla)
  const zoneOverride = {};
  zList.forEach(z => {
    zoneOverride[z.zone] = { att: z.ast, made: z.ast, pts: z.pts || 0 };
  });

  // 2) Coordenadas exactas de las canastas asistidas vinculadas por partido y anotador
  let courtShots = (link.exact_shots || []).map(arr => ({
    coord_x: arr[0],
    coord_y: arr[1],
    shot_family: fams[arr[2]] || 'Pintura',
    shot_value: arr[3] || 2,
    made: true,
    player_name: link.scorer,
    team_name: link.team_name,
    period: 0
  }));

  // Fallback si la conexión no tuviera coordenadas emparejadas en el PBP
  if (!courtShots.length) {
    const allowedZones = new Set(zList.map(z => z.zone));
    const ph = state.profilePhase || 'ALL';
    courtShots = (DATA.shots || []).filter(s =>
      (ph === 'ALL' || s.phase === ph) &&
      s.player_id === link.scorer_id &&
      s.made &&
      (!allowedZones.size || allowedZones.has(s.shot_family))
    );
  }

  document.getElementById('drawerBody').innerHTML = `
    <div class="drawer-head">
      <div>
        <div class="kpi-label" style="margin-bottom:4px">Conexión de Asistencias (Play-by-Play)</div>
        <h2 style="margin:0;font-size:1.18rem">${link.assister} <span style="color:var(--accent)">→</span> ${link.scorer}</h2>
        <div class="team-inline" style="margin-top:6px;font-size:0.8rem;color:var(--text-secondary)">
          ${teamLogoHtml(link.team_name, 20)} <strong>${link.team_name}</strong> · ${link.ast} asistencias · ${link.pts} pts (${(link.pts / Math.max(1, link.ast)).toFixed(2)} pts/asist)
        </div>
      </div>
      <button class="close-btn" onclick="closePlayerDrawer()">&times;</button>
    </div>
    <div style="margin-bottom:16px">
      <h4 class="card-title" style="margin-bottom:4px">Mapa de Zonas y Tiros Exactos (${link.ast} canastas asistidas)</h4>
      <p class="card-desc" style="margin-bottom:10px">Cada punto verde marca la ubicación exacta del tiro convertido por ${link.scorer} tras asistencia de ${link.assister} · Clic en la cancha para ampliar</p>
      <div class="svg-container"><svg id="drawerCourtSvg" class="fiba-court" style="max-width:360px;cursor:zoom-in" title="Clic para ampliar" onclick="openCourtZoom('drawerCourtSvg')" viewBox="0 0 500 467"></svg></div>
    </div>
    <div class="table-wrap"><table class="pro-table">
      <thead><tr class="col-head"><th class="left">Zona</th><th>Asist.</th><th>% Conexión</th><th>Puntos</th></tr></thead>
      <tbody>${zList.map(z => `<tr data-zone="${z.zone}" onmouseenter="highlightCourtZone('${z.zone}')" onmouseleave="clearCourtZoneHighlight()"><td class="left"><strong>${z.zone}</strong></td><td><strong>${z.ast}</strong></td><td>${z.pct}%</td><td>${z.pts} pts</td></tr>`).join('') || '<tr><td colspan="4" class="left" style="color:var(--text-muted)">Sin coordenadas vinculadas.</td></tr>'}</tbody>
    </table></div>
  `;

  window._drawerPlayerName = `${link.assister} → ${link.scorer} (${link.team_name})`;
  window._drawerZoneTableHtml = `
    <thead><tr class="col-head"><th class="left">Zona</th><th>Asist.</th><th>% Conexión</th><th>Puntos</th></tr></thead>
    <tbody>${zList.map(z => `<tr data-zone="${z.zone}" onmouseenter="highlightCourtZone('${z.zone}')" onmouseleave="clearCourtZoneHighlight()"><td class="left"><strong>${z.zone}</strong></td><td><strong>${z.ast}</strong></td><td>${z.pct}%</td><td>${z.pts} pts</td></tr>`).join('')}</tbody>
  `;
  const dCourt = document.getElementById('drawerCourtSvg');
  renderFibaCourt(dCourt, courtShots, 'BOTH', true, 1, 'TOTAL', true, zoneOverride);
  if (dCourt) {
    dCourt.querySelectorAll('.court-zone, .court-pill').forEach(el => {
      el.addEventListener('mouseenter', () => highlightCourtZone(el.dataset.zone));
      el.addEventListener('mouseleave', () => clearCourtZoneHighlight());
    });
  }
  document.getElementById('playerDrawer').classList.add('open');
}

function renderShotSynergy(team) {
  const sTbl = document.getElementById('shotSynergyTable');
  if (!sTbl) return;
  const src = getProfileBundle();
  const { col, dir } = state.synSort;
  const sCls = c => col === c ? (dir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';
  const list = (src.shot_synergy || [])
    .filter(x => x.team_name === team)
    .sort((a, b) => dir === 'desc' ? ((b[col] || 0) - (a[col] || 0)) : ((a[col] || 0) - (b[col] || 0)))
    .slice(0, 20);

  sTbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Compañero (Creador) → Tirador</th>
      <th class="${sCls('min_together')}" onclick="sortSynergyBy('min_together')">${mLabel('Min Juntos', 'Min')}</th>
      <th class="${sCls('fga_together')}" onclick="sortSynergyBy('fga_together')">Tiros Juntos</th>
      <th class="${sCls('fga_with_40')}" onclick="sortSynergyBy('fga_with_40')">${mLabel('FGA/40 Con', 'SynFgaWith')}</th>
      <th class="${sCls('fga_without_40')}" onclick="sortSynergyBy('fga_without_40')">${mLabel('FGA/40 Sin', 'SynFgaWithout')}</th>
      <th class="${sCls('delta_fga_40')}" onclick="sortSynergyBy('delta_fga_40')">${mLabel('Δ Vol / 40m', 'SynDelta')}</th>
      <th class="${sCls('efg_together')}" onclick="sortSynergyBy('efg_together')">${mLabel('eFG% Juntos', 'eFG')}</th>
    </tr></thead>
    <tbody>${list.map(s => `
      <tr>
        <td class="left"><strong style="cursor:pointer" onclick="openPlayerDrawer(${s.creator_id})">${s.creator_name}</strong> <span style="color:var(--accent)">→</span> <strong style="cursor:pointer" onclick="openPlayerDrawer(${s.shooter_id})">${s.shooter_name}</strong></td>
        <td>${f1(s.min_together)}</td>
        <td>${s.fga_together}</td>
        <td><strong>${f1(s.fga_with_40)}</strong></td>
        <td>${f1(s.fga_without_40)}</td>
        <td>${divBarHtml(s.delta_fga_40, 12)}</td>
        <td>${fp1(s.efg_together)}</td>
      </tr>`).join('') || '<tr><td colspan="7" class="left" style="color:var(--text-muted)">Sin parejas que superen el umbral mínimo de minutos juntos y separados.</td></tr>'}
    </tbody>
  `;
  bindTooltips(sTbl);
}

/* ========== GLOBAL VIEW 2: PANORAMA DE LIGA ========== */
async function setSectionPhase(sec, phase, btn) {
  state.sectionPhase[sec] = phase;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  await ensurePhaseLoaded(state.leagueKey, phase, true);
  if (state.sectionPhase[sec] !== phase) return;
  if (sec === 'overview') renderOverview();
  else if (sec === 'players') {
    renderPlayers();
    populatePlayerPctSelect();
    renderPlayersPercentiles();
  }
}

function setStandingsView(mode, btn) {
  state.standingsView = mode;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderOverviewStandings((getPhaseData('overview').teams_summary || []).filter(inZone));
}

function buildStandingsTableHtml(teamList, showZoneCol = false) {
  const ph = state.sectionPhase.overview || 'ALL';
  const enriched = teamList.map(t => {
    let games = (DATA.team_games && DATA.team_games[t.team_name]) || [];
    if (ph !== 'ALL') games = games.filter(g => g.phase === ph);
    const homeW = games.filter(g => g.is_home && g.won).length;
    const homeL = games.filter(g => g.is_home && !g.won).length;
    const awayW = games.filter(g => !g.is_home && g.won).length;
    const awayL = games.filter(g => !g.is_home && !g.won).length;
    let streak = '—';
    if (games.length) {
      const firstW = games[0].won;
      let cnt = 0;
      for (const g of games) {
        if (g.won === firstW) cnt++; else break;
      }
      streak = `${firstW ? 'G' : 'P'}${cnt}`;
    }
    const last5 = games.slice(0, 5).reverse();
    const winPct = t.gp > 0 ? (t.wins / t.gp) * 100 : 0;
    const diffPg = Number((t.ppg - t.oppg).toFixed(1));
    const ptsTable = t.wins * 2 + t.losses;
    return { ...t, homeW, homeL, awayW, awayL, streak, last5, winPct, diffPg, ptsTable };
  }).sort((a, b) => (b.winPct - a.winPct) || (b.wins - a.wins) || (b.diffPg - a.diffPg) || (b.net_rtg - a.net_rtg));

  const rows = enriched.map((t, idx) => {
    const pos = idx + 1;
    const stCls = t.streak.startsWith('G') ? 'pos-txt' : (t.streak.startsWith('P') ? 'neg-txt' : '');
    const dCls = t.diffPg >= 0 ? 'pos-txt' : 'neg-txt';
    const last5Html = t.last5.map(g => `<span class="form-dot ${g.won ? 'win' : 'loss'}" title="${g.won ? 'Ganó' : 'Perdió'} ${g.pts_for}-${g.pts_against} vs ${g.opp_name} (${g.date_fmt})">${g.won ? 'G' : 'P'}</span>`).join('');
    return `
      <tr class="clickable" onclick="openTeamProfile('${t.team_name.replace(/'/g, "\\'")}')">
        <td class="left">
          <div class="team-inline">
            <span style="min-width:22px;font-weight:800;color:${pos <= 4 ? 'var(--accent)' : 'var(--text-muted)'}">${pos}°</span>
            ${teamLogoHtml(t, 24)}
            <div>
              <span class="entity-name">${t.team_name}</span>
              ${showZoneCol ? `<span class="entity-sub">${t.conference}</span>` : ''}
            </div>
          </div>
        </td>
        <td>${t.gp}</td>
        <td><strong class="pos-txt">${t.wins}</strong></td>
        <td><span class="neg-txt">${t.losses}</span></td>
        <td><strong>${t.winPct.toFixed(1)}%</strong></td>
        <td><strong>${t.ptsTable}</strong></td>
        <td>${f1(t.ppg)}</td>
        <td>${f1(t.oppg)}</td>
        <td class="${dCls}"><strong>${fs1(t.diffPg)}</strong></td>
        <td>${t.homeW}-${t.homeL}</td>
        <td>${t.awayW}-${t.awayL}</td>
        <td class="${stCls}"><strong>${t.streak}</strong></td>
        <td class="center"><div class="form-dots">${last5Html || '—'}</div></td>
      </tr>
    `;
  }).join('');

  return `
    <div class="table-wrap" style="border:none;border-radius:0"><table class="pro-table">
      <thead><tr class="col-head">
        <th class="left">Pos / Club</th>
        <th>${mLabel('PJ', 'GP')}</th>
        <th>G</th>
        <th>P</th>
        <th>% G</th>
        <th title="Puntos tabla FIBA (2 por triunfo, 1 por derrota)">Pts</th>
        <th>${mLabel('PF/PJ', 'PPG')}</th>
        <th>${mLabel('PC/PJ', 'OPPG')}</th>
        <th>Dif/PJ</th>
        <th>Local</th>
        <th>Visit.</th>
        <th>Racha</th>
        <th class="center">Últ. 5</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  `;
}

function renderOverviewStandings(ts) {
  const wrap = document.getElementById('overviewStandingsWrap');
  const modeWrap = document.getElementById('standingsModeWrap');
  if (!wrap) return;
  const zones = [...new Set(ts.map(t => t.conference).filter(Boolean))].sort();
  const hasMultipleZones = zones.length > 1;
  if (modeWrap) modeWrap.style.display = hasMultipleZones ? 'flex' : 'none';

  if (hasMultipleZones && state.standingsView === 'ZONES') {
    wrap.innerHTML = `<div class="standings-zone-grid">${zones.map(z => {
      const zTeams = ts.filter(t => t.conference === z);
      return `<div class="standings-zone-box">
        <div class="standings-zone-title"><span>Zona ${z}</span><span style="font-size:0.72rem;color:var(--text-muted);font-weight:600">${zTeams.length} equipos</span></div>
        ${buildStandingsTableHtml(zTeams, false)}
      </div>`;
    }).join('')}</div>`;
  } else {
    wrap.innerHTML = `<div class="table-wrap">${buildStandingsTableHtml(ts, hasMultipleZones)}</div>`;
  }
  bindTooltips(wrap);
}

function renderOverview() {
  const src = getPhaseData('overview');
  const ts = (src.teams_summary || []).filter(inZone);
  const ps = (src.players_summary || []).filter(inZone);
  const zShots = (DATA.shots || []).filter(s => (state.sectionPhase.overview === 'ALL' || s.phase === state.sectionPhase.overview) && inZone(s));
  const avgPace = (ts.reduce((a, t) => a + t.pace, 0) / Math.max(1, ts.length)).toFixed(1);
  const avgOrtg = (ts.reduce((a, t) => a + t.ortg, 0) / Math.max(1, ts.length)).toFixed(1);
  const topNet = ts[0];
  const topPlayer = ps[0];

  const filteredGamesCount = state.zone === 'ALL' && state.sectionPhase.overview === 'ALL'
    ? DATA.meta.games_count
    : Math.max(1, Math.round(ts.reduce((a, t) => a + (t.gp || 0), 0) / 2));

  document.getElementById('overviewKpis').innerHTML = `
    <div class="kpi-card">
      <div class="kpi-label">${state.zone === 'ALL' ? DATA.meta.league_name : `Zona ${state.zone}`}</div>
      <div class="kpi-value">${ts.length} <span style="font-size:0.88rem;color:var(--text-muted);font-weight:500">equipos</span></div>
      <div class="kpi-sub">${filteredGamesCount} partidos · ${zShots.length.toLocaleString('es-AR')} tiros</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">Referencia de Liga</div>
      <div class="kpi-value">${avgOrtg} <span style="font-size:0.85rem;color:var(--text-muted);font-weight:500">ORtg</span></div>
      <div class="kpi-sub">Ritmo promedio: ${avgPace} pos / 40m</div>
    </div>
    <div class="kpi-card" style="cursor:pointer" onclick="${topNet ? `openTeamProfile('${topNet.team_name.replace(/'/g, "\\'")}')` : ''}">
      <div class="kpi-label">Mejor Net Rating</div>
      <div class="kpi-value" style="color:var(--pos)">${topNet ? (topNet.net_rtg > 0 ? '+' : '') + topNet.net_rtg : '—'}</div>
      <div class="kpi-sub team-inline" style="margin-top:5px">${topNet ? `${teamLogoHtml(topNet, 18)} <span>${topNet.team_name} (${topNet.wins}-${topNet.losses})</span>` : '—'}</div>
    </div>
    <div class="kpi-card" style="cursor:pointer" onclick="${topPlayer ? `openPlayerDrawer(${topPlayer.player_id})` : ''}">
      <div class="kpi-label">Líder en Game Score</div>
      <div class="kpi-value" style="color:var(--accent)">${topPlayer ? topPlayer.game_score : '—'}</div>
      <div class="kpi-sub team-inline" style="margin-top:5px">${topPlayer ? `${teamLogoHtml(topPlayer.team_name, 18)} <span>${topPlayer.full_name} · ${topPlayer.team_name}</span>` : '—'}</div>
    </div>
  `;

  // 1. Tabla de Posiciones
  renderOverviewStandings(ts);

  // 2. Tabla Integral de Equipos
  renderOverviewTeamsTable(ts);

  // 3. Top 15 Líderes Individuales con logos (mínimo 10 min/PJ y 5 PJ)
  const qLeaders = ps.filter(p => p.mpg >= 10 && p.gp >= 5);
  const leaders = (qLeaders.length ? qLeaders : (ps.filter(p => p.gp >= 2).length ? ps.filter(p => p.gp >= 2) : ps)).slice(0, 15);
  const leadersBox = document.getElementById('overviewLeaders');
  leadersBox.innerHTML = `
    <div class="table-wrap"><table class="pro-table">
      <thead><tr class="col-head">
        <th class="left"># / Jugador</th><th class="left">Club</th><th class="center">Pos</th><th class="center">Rol</th>
        <th>${mLabel('PJ', 'GP')}</th><th>${mLabel('Min', 'Min')}</th>
        <th>${mLabel('Pts', 'PPG')}</th><th>${mLabel('Reb', 'RPG')}</th><th>${mLabel('Ast', 'APG')}</th>
        <th>${mLabel('TS%', 'TS')}</th><th>${mLabel('USG%', 'USG')}</th><th>${mLabel('GmSc', 'GmSc')}</th>
      </tr></thead>
      <tbody>${leaders.map((p, idx) => `
        <tr class="clickable" onclick="openPlayerDrawer(${p.player_id})">
          <td class="left"><div class="team-inline"><span style="min-width:22px;font-weight:800;color:${idx < 3 ? 'var(--accent)' : 'var(--text-muted)'}">${idx + 1}°</span>${playerPhotoHtml(p, 26, true)}<div><span class="entity-name">${p.full_name}</span><span class="entity-sub">${p.player_archetype}</span></div></div></td>
          <td class="left"><div class="team-inline">${teamLogoHtml(p.team_name, 22)}<span>${p.team_name}</span></div></td>
          <td class="center"><span class="role-pill">${p.position_group}</span></td>
          <td class="center"><span class="role-pill role-${p.role_tier}">${p.role_tier}</span></td>
          <td>${p.gp}</td><td>${f1(p.mpg)}</td>
          <td><strong>${f1(p.ppg)}</strong></td><td>${f1(p.rpg)}</td><td>${f1(p.apg)}</td>
          <td>${pctPill(fp1(p.avg_ts_pct), p.avg_ts_pct_pct)}</td>
          <td>${fp1(p.avg_usg_pct)}</td>
          <td><strong>${f1(p.game_score)}</strong></td>
        </tr>`).join('')}
      </tbody>
    </table></div>
  `;
  bindTooltips(leadersBox);

  // 4. Abajo: Mapa de Eficiencia + Hallazgos Clave
  renderEfficiencyLandscape(ts);

  const bestOff = [...ts].sort((a, b) => b.ortg - a.ortg)[0];
  const bestDef = [...ts].sort((a, b) => a.drtg - b.drtg)[0];
  const fastest = [...ts].sort((a, b) => b.pace - a.pace)[0];
  const bestTrans = [...ts].sort((a, b) => b.pts_off_tov - a.pts_off_tov)[0];
  const topAstLink = (src.assist_links || []).filter(inZone)[0];

  document.getElementById('overviewInsights').innerHTML = [
    bestOff && `<div class="insight-item" style="cursor:pointer" onclick="openTeamProfile('${bestOff.team_name.replace(/'/g, "\\'")}')">${teamLogoHtml(bestOff, 26)}<div><span class="insight-tag" style="margin-right:6px">Ataque</span><strong>${bestOff.team_name}</strong> lidera la eficiencia ofensiva con <strong>${bestOff.ortg} ORtg</strong> y <strong>${bestOff.efg_pct}% eFG</strong>.</div></div>`,
    bestDef && `<div class="insight-item" style="cursor:pointer" onclick="openTeamProfile('${bestDef.team_name.replace(/'/g, "\\'")}')">${teamLogoHtml(bestDef, 26)}<div><span class="insight-tag" style="margin-right:6px">Defensa</span><strong>${bestDef.team_name}</strong> marca el techo defensivo concediendo apenas <strong>${bestDef.drtg} pts / 100 pos</strong>.</div></div>`,
    bestTrans && `<div class="insight-item" style="cursor:pointer" onclick="openTeamProfile('${bestTrans.team_name.replace(/'/g, "\\'")}')">${teamLogoHtml(bestTrans, 26)}<div><span class="insight-tag" style="margin-right:6px">Transición</span><strong>${bestTrans.team_name}</strong> castiga mejor las pérdidas con <strong>${bestTrans.pts_off_tov} pts/PJ</strong> (ritmo: ${fastest.team_name} lidera con ${fastest.pace}).</div></div>`,
    topAstLink && `<div class="insight-item">${teamLogoHtml(topAstLink.team_name, 26)}<div><span class="insight-tag" style="margin-right:6px">Conexión</span><strong>${topAstLink.assister} → ${topAstLink.scorer}</strong> (${topAstLink.team_name}) lidera con <strong>${topAstLink.ast} asistencias</strong> (${topAstLink.pts} pts).</div></div>`
  ].filter(Boolean).join('');
}

function renderEfficiencyLandscape(ts) {
  const el = document.getElementById('landscapeSvg');
  if (!el || !ts.length) return;
  const W = 760, H = 370, padL = 56, padR = 26, padT = 26, padB = 42;
  const ortgs = ts.map(t => t.ortg), drtgs = ts.map(t => t.drtg);
  const minX = Math.floor(Math.min(...ortgs) - 4), maxX = Math.ceil(Math.max(...ortgs) + 4);
  const minY = Math.floor(Math.min(...drtgs) - 4), maxY = Math.ceil(Math.max(...drtgs) + 4);
  const avgX = ortgs.reduce((a, b) => a + b, 0) / ortgs.length;
  const avgY = drtgs.reduce((a, b) => a + b, 0) / drtgs.length;
  const sx = x => padL + ((x - minX) / Math.max(1, maxX - minX)) * (W - padL - padR);
  const sy = y => padT + ((y - minY) / Math.max(1, maxY - minY)) * (H - padT - padB);
  const avgPx = sx(avgX), avgPy = sy(avgY);

  // Líneas diagonales iso-Net-Rating (ORtg - DRtg = const -> DRtg = ORtg - c)
  const isoLines = [-10, 0, 10].map(c => {
    const x1 = minX, y1 = minX - c;
    const x2 = maxX, y2 = maxX - c;
    const lbl = c === 0 ? 'NET 0' : `NET ${c > 0 ? '+' : ''}${c}`;
    const mx = (minX + maxX) * 0.5 + c * 0.25;
    const my = mx - c;
    return `
      <line x1="${sx(x1).toFixed(1)}" y1="${sy(y1).toFixed(1)}" x2="${sx(x2).toFixed(1)}" y2="${sy(y2).toFixed(1)}" stroke="rgba(120,113,108,0.18)" stroke-width="${c === 0 ? '1.3' : '1'}" stroke-dasharray="${c === 0 ? '5 4' : '2 4'}" clip-path="url(#landClip)"/>
      ${my > minY + 1.5 && my < maxY - 1.5 ? `<text x="${sx(mx).toFixed(1)}" y="${(sy(my) - 3).toFixed(1)}" fill="rgba(120,113,108,0.55)" font-size="8.5" font-weight="600" clip-path="url(#landClip)">${lbl}</text>` : ''}
    `;
  }).join('');

  // En Federal (>36 eq.), destacar escudos de Top 8, Bottom 4 y El Talar; en ligas <=36 eq., escudos para todos
  const sortedByNet = [...ts].sort((a, b) => b.net_rtg - a.net_rtg);
  const featuredSet = new Set(
    ts.length <= 36
      ? ts.map(t => t.team_name)
      : [
          ...sortedByNet.slice(0, 8).map(t => t.team_name),
          ...sortedByNet.slice(-4).map(t => t.team_name),
          ...ts.filter(t => t.team_name.toUpperCase().includes('TALAR')).map(t => t.team_name)
        ]
  );

  let clipDefs = `<clipPath id="landClip"><rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" rx="6"/></clipPath>`;
  ts.forEach((t, idx) => {
    if (featuredSet.has(t.team_name) && t.logo_url) {
      const cx = sx(t.ortg), cy = sy(t.drtg);
      clipDefs += `<clipPath id="lgClip_${idx}"><circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="10.5"/></clipPath>`;
    }
  });

  let svg = `
    <defs>${clipDefs}</defs>
    <rect x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="#faf9f6" stroke="#e6e3db" rx="6"/>
    <rect x="${avgPx}" y="${padT}" width="${W - padR - avgPx}" height="${avgPy - padT}" fill="rgba(4,120,87,0.06)"/>
    <rect x="${padL}" y="${avgPy}" width="${avgPx - padL}" height="${H - padB - avgPy}" fill="rgba(190,18,60,0.05)"/>
    ${isoLines}
    <line x1="${avgPx}" y1="${padT}" x2="${avgPx}" y2="${H - padB}" stroke="#a8a29e" stroke-dasharray="4 4"/>
    <line x1="${padL}" y1="${avgPy}" x2="${W - padR}" y2="${avgPy}" stroke="#a8a29e" stroke-dasharray="4 4"/>
    <text x="${W - padR - 8}" y="${padT + 16}" text-anchor="end" fill="#047857" font-size="9.5" font-weight="700" letter-spacing="0.03em">ÉLITE (+ATAQUE · +DEFENSA)</text>
    <text x="${padL + 8}" y="${padT + 16}" text-anchor="start" fill="#1d4ed8" font-size="9.5" font-weight="600">PERFIL DEFENSIVO</text>
    <text x="${W - padR - 8}" y="${H - padB - 8}" text-anchor="end" fill="#b45309" font-size="9.5" font-weight="600">PERFIL OFENSIVO</text>
    <text x="${padL + 8}" y="${H - padB - 8}" text-anchor="start" fill="#be123c" font-size="9.5" font-weight="600">EN DESARROLLO</text>
    <text x="${(padL + W - padR) / 2}" y="${H - 10}" text-anchor="middle" fill="#57534e" font-size="10.5" font-weight="600">Eficiencia Ofensiva (ORtg) → Mejor</text>
    <text x="16" y="${(padT + H - padB) / 2}" text-anchor="middle" fill="#57534e" font-size="10.5" font-weight="600" transform="rotate(-90 16 ${(padT + H - padB) / 2})">Eficiencia Defensiva (DRtg) → Mejor arriba</text>
    <text x="${padL}" y="${H - padB + 15}" fill="#78716c" font-size="9.5">${minX}</text>
    <text x="${W - padR}" y="${H - padB + 15}" text-anchor="end" fill="#78716c" font-size="9.5">${maxX}</text>
    <text x="${padL - 8}" y="${padT + 8}" text-anchor="end" fill="#78716c" font-size="9.5">${minY}</text>
    <text x="${padL - 8}" y="${H - padB}" text-anchor="end" fill="#78716c" font-size="9.5">${maxY}</text>
  `;

  // Primero puntos secundarios, luego escudos destacados encima
  const secondary = ts.map((t, idx) => ({ t, idx })).filter(x => !featuredSet.has(x.t.team_name));
  const primary = ts.map((t, idx) => ({ t, idx })).filter(x => featuredSet.has(x.t.team_name));

  secondary.forEach(({ t }) => {
    const cx = sx(t.ortg), cy = sy(t.drtg);
    const col = t.net_rtg >= 5 ? '#047857' : t.net_rtg >= 0 ? '#1d4ed8' : t.net_rtg >= -5 ? '#d97706' : '#be123c';
    const safeName = t.team_name.replace(/'/g, "\\'");
    svg += `
      <g class="team-dot" data-team="${t.team_name}" data-ortg="${t.ortg}" data-drtg="${t.drtg}" data-net="${t.net_rtg}" data-adj="${t.adj_net_rtg ?? ''}" data-wl="${t.wins}-${t.losses}" style="cursor:pointer" onclick="openTeamProfile('${safeName}')">
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.8" fill="${col}" fill-opacity="0.72" stroke="#ffffff" stroke-width="1.2"/>
      </g>
    `;
  });

  primary.forEach(({ t, idx }) => {
    const cx = sx(t.ortg), cy = sy(t.drtg);
    const col = t.net_rtg >= 5 ? '#047857' : t.net_rtg >= 0 ? '#1d4ed8' : t.net_rtg >= -5 ? '#d97706' : '#be123c';
    const isTalar = t.team_name.toUpperCase().includes('TALAR');
    const shortLbl = t.team_name.split('(')[0].trim().slice(0, 14);
    const safeName = t.team_name.replace(/'/g, "\\'");
    const ringCol = isTalar ? '#b45309' : col;
    const inner = t.logo_url
      ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="11.5" fill="#ffffff" stroke="${ringCol}" stroke-width="${isTalar ? '2.4' : '1.6'}"/><image href="${t.logo_url}" x="${(cx - 10).toFixed(1)}" y="${(cy - 10).toFixed(1)}" width="20" height="20" clip-path="url(#lgClip_${idx})" preserveAspectRatio="xMidYMid meet"/>`
      : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.5" fill="${ringCol}" stroke="#ffffff" stroke-width="2"/>`;
    svg += `
      <g class="team-dot" data-team="${t.team_name}" data-ortg="${t.ortg}" data-drtg="${t.drtg}" data-net="${t.net_rtg}" data-adj="${t.adj_net_rtg ?? ''}" data-wl="${t.wins}-${t.losses}" style="cursor:pointer" onclick="openTeamProfile('${safeName}')">
        ${inner}
        <text x="${cx.toFixed(1)}" y="${(cy - 14.5).toFixed(1)}" text-anchor="middle" fill="${isTalar ? '#b45309' : '#1c1917'}" font-size="${isTalar ? '9.5' : '8.4'}" font-weight="${isTalar ? '800' : '600'}">${shortLbl}</text>
      </g>
    `;
  });

  el.innerHTML = svg;
  el.querySelectorAll('.team-dot').forEach(g => {
    g.addEventListener('mouseenter', () => {
      const d = g.dataset;
      const adjStr = d.adj !== '' ? ` · Adj. NET: <strong>${Number(d.adj) > 0 ? '+' : ''}${d.adj}</strong>` : '';
      tipEl.innerHTML = `<strong style="color:#fbbf24">${d.team}</strong> (${d.wl})<br>ORtg: <strong>${d.ortg}</strong> · DRtg: <strong>${d.drtg}</strong><br>Net: <strong>${Number(d.net) > 0 ? '+' : ''}${d.net}</strong>${adjStr}<div style="font-size:0.64rem;color:#a8a29e;margin-top:3px">Clic para abrir perfil del equipo</div>`;
      tipEl.style.display = 'block';
      positionTip(g);
    });
    g.addEventListener('mouseleave', () => { tipEl.style.display = 'none'; });
  });
}

const TEAM_ASC_COLS = new Set([
  'oppg', 'drtg', 'tov_pct', 'opp_efg_pct', 'opp_fg3_pct', 'opp_ftr',
  'sec_poss_off', 'opp_early_pct', 'punish_off',
  'tov_fresh', 'tov_tired', 'opp_rim_freq', 'opp_rim_fg', 'pf_pg'
]);

function setTeamTablePreset(preset, btn) {
  state.teamTablePreset = preset;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  renderOverviewTeamsTable((getPhaseData('overview').teams_summary || []).filter(inZone));
}

function sortOverviewTeamsBy(col) {
  if (state.teamSort.col === col) state.teamSort.dir = state.teamSort.dir === 'desc' ? 'asc' : 'desc';
  else state.teamSort = { col, dir: TEAM_ASC_COLS.has(col) ? 'asc' : 'desc' };
  renderOverviewTeamsTable((getPhaseData('overview').teams_summary || []).filter(inZone));
}

function renderOverviewTeamsTable(ts) {
  const tbl = document.getElementById('overviewTeamsTable');
  if (!tbl) return;
  const preset = state.teamTablePreset || 'CORE';
  const dietLeg = document.getElementById('overviewDietLegend');
  if (dietLeg) dietLeg.style.display = (preset === 'FACTORS' || preset === 'ALL') ? 'flex' : 'none';

  const { col, dir } = state.teamSort;
  const sCls = c => col === c ? (dir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';
  const sorted = [...ts].sort((a, b) => dir === 'desc' ? ((b[col] ?? -9999) - (a[col] ?? -9999)) : ((a[col] ?? -9999) - (b[col] ?? -9999)));
  window._lastOverviewTeams = sorted;
  const fmtOpt = (v, dec = 1, suf = '', signed = false) => {
    if (v === null || v === undefined || Number.isNaN(Number(v))) return '—';
    const n = Number(v);
    return `${signed && n > 0 ? '+' : ''}${n.toFixed(dec)}${suf}`;
  };

  const dietCell = t => `
    <div class="diet-wrap" title="Aro ${t.diet.rim}% · Media ${t.diet.mid}% · 3P Esq ${t.diet.c3}% · 3P 45°/Eje ${t.diet.atb3}%">
      <div class="diet-bar">
        <div class="d-rim" style="width:${t.diet.rim}%"></div>
        <div class="d-mid" style="width:${t.diet.mid}%"></div>
        <div class="d-c3" style="width:${t.diet.c3}%"></div>
        <div class="d-atb3" style="width:${t.diet.atb3}%"></div>
      </div>
      <span style="font-size:0.68rem;color:var(--text-muted)">Aro ${t.diet.rim}% · 3P ${(t.diet.c3 + t.diet.atb3).toFixed(0)}%</span>
    </div>`;

  const groupsDef = {
    CORE: [
      { group: 'Ritmo y Eficiencia', cols: [
        { k: 'ppg', lbl: mLabel('Pts', 'PPG'), r: t => f1(t.ppg) },
        { k: 'oppg', lbl: mLabel('Rec', 'OPPG'), r: t => f1(t.oppg) },
        { k: 'pace', lbl: mLabel('Pace', 'Pace'), r: t => f1(t.pace) },
        { k: 'ortg', lbl: mLabel('ORtg', 'ORtg'), r: t => pctPill(f1(t.ortg), t.ortg_pct) },
        { k: 'drtg', lbl: mLabel('DRtg', 'DRtg'), r: t => pctPill(f1(t.drtg), t.drtg_pct) },
        { k: 'net_rtg', lbl: mLabel('NET', 'Net'), r: t => pctPill(fs1(t.net_rtg), t.net_rtg_pct) }
      ]},
      { group: 'Calendario y Tendencia', cols: [
        { k: 'adj_net_rtg', lbl: mLabel('Adj. NET', 'AdjNet'), r: t => pctPill(fs1(t.adj_net_rtg), t.adj_net_rtg_pct) },
        { k: 'sos', lbl: mLabel('SOS', 'SOS'), r: t => `<span class="${(t.sos ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fs1(t.sos)}</span>` },
        { k: 'trend_net', lbl: 'Δ Últ. 5', r: t => `<span class="${(t.trend_net ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.trend_net, 1, '', true)}</span>` }
      ]},
      { group: 'Claves Ataque / Def.', cols: [
        { k: 'efg_pct', lbl: mLabel('eFG%', 'eFG'), r: t => pctPill(fp1(t.efg_pct), t.efg_pct_pct) },
        { k: 'opp_efg_pct', lbl: mLabel('Opp eFG%', 'OppEfg'), r: t => pctPill(fp1(t.opp_efg_pct), t.opp_efg_pct_pct) },
        { k: 'tov_pct', lbl: mLabel('TOV%', 'TOV'), r: t => fp1(t.tov_pct) },
        { k: 'orb_pct', lbl: mLabel('ORB%', 'ORB'), r: t => fp1(t.orb_pct) },
        { k: 'clutch_diff', lbl: mLabel('Clutch', 'Clutch'), r: t => `<span class="${(t.clutch_diff ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.clutch_diff, 0, '', true)}</span>` }
      ]}
    ],
    FACTORS: [
      { group: 'Four Factors Ofensivos', cols: [
        { k: 'ortg', lbl: mLabel('ORtg', 'ORtg'), r: t => pctPill(f1(t.ortg), t.ortg_pct) },
        { k: 'efg_pct', lbl: mLabel('eFG%', 'eFG'), r: t => pctPill(fp1(t.efg_pct), t.efg_pct_pct) },
        { k: 'ts_pct', lbl: mLabel('TS%', 'TS'), r: t => fp1(t.ts_pct) },
        { k: 'tov_pct', lbl: mLabel('TOV%', 'TOV'), r: t => pctPill(fp1(t.tov_pct), t.tov_pct_pct) },
        { k: 'orb_pct', lbl: mLabel('ORB%', 'ORB'), r: t => pctPill(fp1(t.orb_pct), t.orb_pct_pct) },
        { k: 'ftr', lbl: mLabel('FTr', 'FTr'), r: t => pctPill(f2(t.ftr), t.ftr_pct) }
      ]},
      { group: 'Producción PBP', cols: [
        { k: 'pts_off_tov', lbl: mLabel('Pts/Pér', 'PtsTov'), r: t => f1(t.pts_off_tov) },
        { k: 'second_chance', lbl: mLabel('2da Op', 'SecCh'), r: t => f1(t.second_chance) },
        { k: 'pts_per_orb', lbl: mLabel('Pts/ORB', 'PtsPerOrb'), r: t => f2(t.pts_per_orb) },
        { k: 'ast_fg_pct', lbl: mLabel('% Ast', 'AstFg'), r: t => fp1(t.ast_fg_pct) },
        { k: 'max_run', lbl: mLabel('Máx Parc.', 'MaxRun'), r: t => t.max_run ?? '—' }
      ]},
      { group: 'Dieta de Tiros', cols: [
        { k: null, lbl: 'Distribución', left: true, r: dietCell }
      ]}
    ],
    DEFENSE: [
      { group: 'Four Factors Defensivos', cols: [
        { k: 'drtg', lbl: mLabel('DRtg', 'DRtg'), r: t => pctPill(f1(t.drtg), t.drtg_pct) },
        { k: 'opp_efg_pct', lbl: mLabel('Opp eFG%', 'OppEfg'), r: t => pctPill(fp1(t.opp_efg_pct), t.opp_efg_pct_pct) },
        { k: 'opp_fg3_pct', lbl: mLabel('Opp 3P%', 'OppFg3'), r: t => fmtOpt(t.opp_fg3_pct, 1, '%') },
        { k: 'opp_fg3_rate', lbl: mLabel('Opp 3PAr', 'OppFg3Rate'), r: t => fmtOpt(t.opp_fg3_rate, 1, '%') },
        { k: 'opp_tov_pct', lbl: mLabel('Opp TOV%', 'OppTovPct'), r: t => pctPill(fmtOpt(t.opp_tov_pct, 1, '%'), t.opp_tov_pct_pct) },
        { k: 'drb_pct', lbl: mLabel('DRB%', 'DRB'), r: t => fp1(t.drb_pct) },
        { k: 'opp_ftr', lbl: mLabel('Opp FTr', 'OppFtr'), r: t => pctPill(fmtOpt(t.opp_ftr, 2), t.opp_ftr_pct) }
      ]},
      { group: 'Aro, Robos y Faltas', cols: [
        { k: 'live_tov_pct', lbl: mLabel('% Robos', 'LiveTovPct'), r: t => fmtOpt(t.live_tov_pct, 1, '%') },
        { k: 'opp_rim_freq', lbl: mLabel('Aro Riv.%', 'OppRimFreq'), r: t => fmtOpt(t.opp_rim_freq, 1, '%') },
        { k: 'opp_rim_fg', lbl: mLabel('FG Aro Riv.', 'OppRimFg'), r: t => fmtOpt(t.opp_rim_fg, 1, '%') },
        { k: 'pfd_pg', lbl: mLabel('F. Prov.', 'PfdPg'), r: t => fmtOpt(t.pfd_pg, 1) },
        { k: 'pf_pg', lbl: mLabel('F. Com.', 'PfPg'), r: t => fmtOpt(t.pf_pg, 1) },
        { k: 'foul_diff', lbl: mLabel('Bal. Faltas', 'FoulDiff'), r: t => `<strong class="${(t.foul_diff ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.foul_diff, 1, '', true)}</strong>` }
      ]}
    ],
    TEMPO: [
      { group: 'Reloj de 24s (Ataque y Defensa)', cols: [
        { k: 'pace', lbl: mLabel('Pace', 'Pace'), r: t => f1(t.pace) },
        { k: 'sec_poss_off', lbl: mLabel('Seg/Pos Of', 'SecPossOff'), r: t => fmtOpt(t.sec_poss_off, 1, 's') },
        { k: 'sec_poss_def', lbl: mLabel('Seg/Pos Def', 'SecPossDef'), r: t => fmtOpt(t.sec_poss_def, 1, 's') },
        { k: 'early_efg', lbl: mLabel('eFG 0-7s', 'EarlyEfg'), r: t => fmtOpt(t.early_efg, 1, '%') },
        { k: 'mid_efg', lbl: mLabel('eFG 8-15s', 'MidEfg'), r: t => fmtOpt(t.mid_efg, 1, '%') },
        { k: 'late_efg', lbl: mLabel('eFG 16-24s', 'LateEfg'), r: t => fmtOpt(t.late_efg, 1, '%') },
        { k: 'opp_early_pct', lbl: mLabel('Def 0-7s', 'OppEarly'), r: t => fmtOpt(t.opp_early_pct, 1, '%') },
        { k: 'opp_late_pct', lbl: mLabel('Def 16-24s', 'OppLate'), r: t => fmtOpt(t.opp_late_pct, 1, '%') }
      ]},
      { group: 'Castigo y Curva de Desgaste', cols: [
        { k: 'punish_def', lbl: mLabel('Cast. Rec.', 'PunishDef'), r: t => fmtOpt(t.punish_def, 1, 's') },
        { k: 'punish_off', lbl: mLabel('Cast. Prop.', 'PunishOff'), r: t => fmtOpt(t.punish_off, 1, 's') },
        { k: 'net_fresh', lbl: mLabel('NET 1-5m', 'NetFresh'), r: t => `<span class="${(t.net_fresh ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.net_fresh, 1, '', true)}</span>` },
        { k: 'net_tired', lbl: mLabel('NET 6-10m', 'NetTired'), r: t => `<span class="${(t.net_tired ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.net_tired, 1, '', true)}</span>` },
        { k: 'fatigue_delta', lbl: mLabel('Δ Desg.', 'FatigueDelta'), r: t => `<strong class="${(t.fatigue_delta ?? 0) >= 0 ? 'pos-txt' : 'neg-txt'}">${fmtOpt(t.fatigue_delta, 1, '', true)}</strong>` },
        { k: 'tov_fresh', lbl: mLabel('TOV 1-5m', 'TovFresh'), r: t => fmtOpt(t.tov_fresh, 1, '%') },
        { k: 'tov_tired', lbl: mLabel('TOV 6-10m', 'TovTired'), r: t => fmtOpt(t.tov_tired, 1, '%') }
      ]}
    ]
  };
  groupsDef.ALL = [...groupsDef.CORE.slice(0, 2), ...groupsDef.FACTORS, ...groupsDef.DEFENSE, ...groupsDef.TEMPO];
  // Deduplicate columns inside ALL while preserving group structure
  const activeGroups = preset === 'ALL' ? (() => {
    const seen = new Set();
    return groupsDef.ALL.map(g => ({
      group: g.group,
      cols: g.cols.filter(c => { const id = c.k || c.lbl; if (seen.has(id)) return false; seen.add(id); return true; })
    })).filter(g => g.cols.length);
  })() : (groupsDef[preset] || groupsDef.CORE);
  const flatCols = activeGroups.flatMap(g => g.cols);

  const rows = sorted.map(t => `
    <tr class="clickable" onclick="openTeamProfile('${t.team_name.replace(/'/g, "\\'")}')">
      <td class="left"><div class="team-inline">${teamLogoHtml(t, 24)}<div><span class="entity-name">${t.team_name}</span><span class="entity-sub">${t.conference} · ${t.wins}-${t.losses} (${t.gp} PJ)</span></div></div></td>
      ${flatCols.map(c => `<td class="${c.left ? 'left' : ''}">${c.r(t)}</td>`).join('')}
    </tr>
  `).join('');

  tbl.innerHTML = `
    <thead>
      <tr class="super-head">
        <th>Club</th>
        ${activeGroups.map(g => `<th colspan="${g.cols.length}">${g.group}</th>`).join('')}
      </tr>
      <tr class="col-head">
        <th class="left">Equipo</th>
        ${flatCols.map(c => `<th class="${c.left ? 'left' : ''} ${c.k ? sCls(c.k) : ''}" ${c.k ? `onclick="sortOverviewTeamsBy('${c.k}')"` : ''}>${c.lbl}</th>`).join('')}
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  `;
  bindTooltips(tbl);
}

/* ========== GLOBAL VIEW 3: SCOUTING (TODOS LOS JUGADORES + SIMILITUD DINÁMICA + PERCENTILES) ========== */
const SIM_PRESETS = {
  balanced: { creation: 30, efficiency: 20, shooting: 25, defense: 15, physical: 10 },
  shooter:  { creation: 10, efficiency: 25, shooting: 45, defense: 10, physical: 10 },
  creator:  { creation: 50, efficiency: 20, shooting: 15, defense: 10, physical: 5 },
  defender: { creation: 10, efficiency: 15, shooting: 15, defense: 45, physical: 15 },
  big:      { creation: 10, efficiency: 20, shooting: 15, defense: 35, physical: 20 }
};

const SIM_TRAIT_SPECS = [
  { col: 'ppg',              label: 'Anotación (Pts/PJ)',       key: 'PPG',    higherBetter: true,  dec: 1, suf: '' },
  { col: 'apg',              label: 'Asistencias (Ast/PJ)',     key: 'APG',    higherBetter: true,  dec: 1, suf: '' },
  { col: 'avg_ts_pct',       label: 'Eficiencia (TS%)',         key: 'TS',     higherBetter: true,  dec: 1, suf: '%' },
  { col: 'fg3_rate',         label: 'Volumen de 3P (3PAr)',     key: null,     higherBetter: true,  dec: 1, suf: '%' },
  { col: 'assisted_fg3_pct', label: '3P Catch & Shoot (%Asist)',key: 'Ast3Pct',higherBetter: true,  dec: 0, suf: '%' },
  { col: 'reb_per_40',       label: 'Rebote (Reb/40)',          key: 'Reb40',  higherBetter: true,  dec: 1, suf: '' },
  { col: 'stocks',           label: 'Defensa (Rob + Tap)',      key: 'STOCKS', higherBetter: true,  dec: 1, suf: '' },
  { col: 'avg_tov_pct',      label: 'Cuidado Balón (menos TOV)',key: 'TOV',    higherBetter: false, dec: 1, suf: '%' },
  { col: 'height_cm',        label: 'Altura (cm)',              key: null,     higherBetter: true,  dec: 0, suf: ' cm' }
];

const SIM_WEIGHT_SPECS = [
  { id: 'creation',   label: 'Rol y Creación (USG, AST%, Ast/40)' },
  { id: 'efficiency', label: 'Eficiencia y Libres (TS%, 2P%, 3P%, FTr)' },
  { id: 'shooting',   label: 'Mapa de Tiro y Recepción (Zonas, 3PAr, C&S)' },
  { id: 'defense',    label: 'Rebote y Defensa (ORB, DRB, Rob/Tap/Faltas)' },
  { id: 'physical',   label: 'Altura e Impacto Neto (cm y Net On)' }
];

const _LEAGUE_SHORT_NAMES = { lnb: 'LNB', argentina: 'Liga Arg.', desarrollo: 'LDD', federal: 'Federal' };
const _LEAGUE_TIER_RANK = { lnb: 1, argentina: 2, desarrollo: 2.5, federal: 3 };
const _leagueMomentsCache = {};

function getLeagueStatMoments(ds, leagueKey, cols) {
  const lk = leagueKey || (ds && ds.meta && ds.meta.league_key) || state.leagueKey || 'default';
  if (!_leagueMomentsCache[lk]) _leagueMomentsCache[lk] = {};
  const cache = _leagueMomentsCache[lk];
  const base = ((ds && ds.players_summary) || []).filter(p => p.mpg >= 8 && p.gp >= 3);
  const pool = base.length >= 10 ? base : ((ds && ds.players_summary) || []);
  cols.forEach(c => {
    if (cache[c]) return;
    const vals = pool.map(x => x[c]).filter(v => v !== null && v !== undefined && !Number.isNaN(Number(v))).map(Number);
    if (vals.length < 3) {
      cache[c] = { mean: 0, std: 1 };
      return;
    }
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const std = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 1;
    cache[c] = { mean, std };
  });
  return cache;
}

function getSimActiveLeagues() {
  const allKeys = getManifestKeys();
  if (!state.simTargetLeagues || !state.simTargetLeagues.length) {
    state.simTargetLeagues = [state.leagueKey || allKeys[0] || 'federal'];
  }
  return state.simTargetLeagues.filter(k => allKeys.includes(k));
}

function renderSimLeagueChips() {
  const box = document.getElementById('simLeagueChips');
  if (!box) return;
  const allKeys = getManifestKeys();
  const active = new Set(getSimActiveLeagues());
  const allSelected = allKeys.every(k => active.has(k));
  box.innerHTML = [
    ...allKeys.map(k => `<button type="button" class="sim-lg-chip ${active.has(k) ? 'active' : ''}" onclick="toggleSimTargetLeague('${k}')">${_LEAGUE_SHORT_NAMES[k] || k}</button>`),
    `<button type="button" class="sim-lg-chip all-btn ${allSelected ? 'active' : ''}" onclick="toggleAllSimLeagues()">Todas</button>`
  ].join('');
}

async function toggleSimTargetLeague(lk) {
  const cur = new Set(getSimActiveLeagues());
  if (cur.has(lk)) {
    if (cur.size === 1) return;
    cur.delete(lk);
  } else {
    cur.add(lk);
    if (!DATASETS[lk]) {
      await ensureLeagueLoaded(lk, true);
    }
  }
  state.simTargetLeagues = [...cur];
  renderSimLeagueChips();
  renderSimExplorer();
}

async function toggleAllSimLeagues() {
  const allKeys = getManifestKeys();
  const cur = new Set(getSimActiveLeagues());
  if (allKeys.every(k => cur.has(k))) {
    state.simTargetLeagues = [state.leagueKey || allKeys[0]];
  } else {
    if (getMissingLeagueKeys().length) {
      await ensureAllLeaguesLoaded('Cargando las 4 ligas para Jugadores Similares…');
    }
    state.simTargetLeagues = [...allKeys];
  }
  renderSimLeagueChips();
  renderSimExplorer();
}

function switchPlayersSubTab(tab, btn) {
  const seg = document.getElementById('playersSubTabSegmented');
  if (seg) {
    seg.querySelectorAll('.seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.sub === tab);
    });
  }
  const map = {
    table: 'playersMainWrap',
    similar: 'playersSimilarWrap',
    fit: 'playersFitWrap',
    shortlist: 'playersShortlistWrap',
    percentiles: 'playersPercentilesWrap'
  };
  Object.entries(map).forEach(([k, id]) => {
    const el = document.getElementById(id);
    if (el) el.style.display = (k === tab) ? 'block' : 'none';
  });
  const phaseSeg = document.getElementById('playersPhaseSeg');
  if (phaseSeg) phaseSeg.style.display = (tab === 'table' || tab === 'percentiles') ? 'inline-flex' : 'none';
  if (tab === 'similar') { renderSimControls(); renderSimExplorer(); }
  else if (tab === 'fit') { renderFitAnalyzer(); }
  else if (tab === 'shortlist') { renderShortlist(); }
  else if (tab === 'percentiles') { populatePlayerPctSelect(); renderPlayersPercentiles(); }
}

function applySimPreset(name, btn) {
  const p = SIM_PRESETS[name];
  if (!p) return;
  state.simWeights = { ...p };
  document.querySelectorAll('.sim-preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === name));
  renderSimControls();
  renderSimExplorer();
}

function resetSimControls() {
  state.simWeights = { ...SIM_PRESETS.balanced };
  state.simTraits = { ppg: 0, apg: 0, avg_ts_pct: 0, fg3_rate: 0, assisted_fg3_pct: 0, reb_per_40: 0, stocks: 0, avg_tov_pct: 0, height_cm: 0 };
  state.simTargetLeagues = [state.leagueKey || 'federal'];
  const strictEl = document.getElementById('simStrictMode');
  if (strictEl) strictEl.checked = false;
  const exEl = document.getElementById('simExcludeTeam');
  if (exEl) exEl.checked = false;
  const minEl = document.getElementById('simMinMpg');
  if (minEl) minEl.value = '12';
  const normEl = document.getElementById('simNormMode');
  if (normEl) normEl.value = 'INTRA';
  document.querySelectorAll('.sim-preset-btn').forEach(b => b.classList.toggle('active', b.dataset.preset === 'balanced'));
  renderSimLeagueChips();
  renderSimControls();
  renderSimExplorer();
}

function onSimWeightInput(id, val) {
  state.simWeights[id] = Number(val);
  document.querySelectorAll('.sim-preset-btn').forEach(b => b.classList.remove('active'));
  const tot = Math.max(1, Object.values(state.simWeights).reduce((a, b) => a + b, 0));
  SIM_WEIGHT_SPECS.forEach(w => {
    const bEl = document.getElementById(`simWBadge_${w.id}`);
    if (bEl) bEl.textContent = `${Math.round((state.simWeights[w.id] / tot) * 100)}%`;
  });
  renderSimExplorer();
}

function traitBadgeText(val) {
  if (val >= 2) return '+2 Mucho más';
  if (val === 1) return '+1 Más';
  if (val === -1) return '-1 Menos';
  if (val <= -2) return '-2 Mucho menos';
  return 'Igual';
}

function onSimTraitInput(col, val) {
  const v = Number(val);
  state.simTraits[col] = v;
  const bEl = document.getElementById(`simTBadge_${col}`);
  if (bEl) {
    bEl.textContent = traitBadgeText(v);
    bEl.className = `sim-slider-badge ${v > 0 ? 'boost-pos' : v < 0 ? 'boost-neg' : ''}`;
  }
  renderSimExplorer();
}

function renderSimControls() {
  renderSimLeagueChips();
  const wBox = document.getElementById('simWeightsSliders');
  const tBox = document.getElementById('simTraitSliders');
  if (wBox) {
    const tot = Math.max(1, Object.values(state.simWeights).reduce((a, b) => a + b, 0));
    wBox.innerHTML = SIM_WEIGHT_SPECS.map(w => {
      const pct = Math.round((state.simWeights[w.id] / tot) * 100);
      return `<div class="sim-slider-row">
        <div class="sim-slider-head"><span>${w.label}</span><span id="simWBadge_${w.id}" class="sim-slider-badge">${pct}%</span></div>
        <input class="sim-range" type="range" min="0" max="100" step="5" value="${state.simWeights[w.id]}" oninput="onSimWeightInput('${w.id}', this.value)" />
      </div>`;
    }).join('');
  }
  if (tBox) {
    tBox.innerHTML = SIM_TRAIT_SPECS.map(tr => {
      const v = state.simTraits[tr.col] || 0;
      const bCls = v > 0 ? 'boost-pos' : v < 0 ? 'boost-neg' : '';
      return `<div class="sim-slider-row">
        <div class="sim-slider-head"><span>${tr.key ? mLabel(tr.label, tr.key) : tr.label}</span><span id="simTBadge_${tr.col}" class="sim-slider-badge ${bCls}">${traitBadgeText(v)}</span></div>
        <input class="sim-range" type="range" min="-2" max="2" step="1" value="${v}" oninput="onSimTraitInput('${tr.col}', this.value)" />
      </div>`;
    }).join('');
    bindTooltips(tBox);
  }
}

function setPosFilter(pos, btn) {
  state.posFilter = pos;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderPlayers();
}
function setRoleFilter(role, btn) {
  state.roleFilter = role;
  btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderPlayers();
}
function sortPlayersBy(col) {
  if (state.playerSort.col === col) state.playerSort.dir = state.playerSort.dir === 'desc' ? 'asc' : 'desc';
  else state.playerSort = { col, dir: (col === 'on_drtg' || col === 'gmsc_std' || col === 'foul_trouble_pct') ? 'asc' : 'desc' };
  renderPlayers();
}
function togglePctScope(dim, drawerPid = null) {
  if (dim === 'pos') state.pctSamePos = !state.pctSamePos;
  if (dim === 'role') state.pctSameRole = !state.pctSameRole;
  if (drawerPid) openPlayerDrawer(drawerPid);
}
function getPlayerPct(player, col) {
  const pool = (DATA.players_summary || []).filter(p =>
    (!state.pctSamePos || p.position_group === player.position_group) &&
    (!state.pctSameRole || p.role_tier === player.role_tier)
  );
  if (pool.length <= 1) return player[`${col}_pct`] ?? 50;
  const v = Number(player[col] || 0);
  const below = pool.filter(x => Number(x[col] || 0) < v).length;
  const eq = pool.filter(x => Number(x[col] || 0) === v).length;
  return Math.max(1, Math.min(99, Math.round(((below + 0.5 * eq) / pool.length) * 100)));
}

function setPlayersPage(p) {
  state.playersPage = p;
  renderPlayers(false);
  document.getElementById('playersTable')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderPlayers(resetPage = true) {
  const tbl = document.getElementById('playersTable');
  if (!tbl) return;
  if (resetPage) state.playersPage = 1;
  const src = getPhaseData('players');
  const teamVal = document.getElementById('playerTeamSelect')?.value || 'ALL';
  const q = normText((document.getElementById('playerSearchInput')?.value || '').trim());
  const { col, dir } = state.playerSort;
  const sCls = c => col === c ? (dir === 'desc' ? 'sortable sorted-desc' : 'sortable sorted-asc') : 'sortable';

  const includeLow = Boolean(document.getElementById('playerIncludeLowSample')?.checked);
  const sortVal = (p, c) => (['mpg', 'ppg', 'rpg', 'apg', 'stl_pg', 'blk_pg', 'tov_pg'].includes(c) ? _pScaleVal(p, c) : (p[c] ?? -9999));
  const list = (src.players_summary || []).filter(p =>
    inZone(p) &&
    (includeLow || (p.mpg >= 10 && p.gp >= 5)) &&
    (state.posFilter === 'ALL' || p.position_group === state.posFilter) &&
    (state.roleFilter === 'ALL' || p.role_tier === state.roleFilter) &&
    (teamVal === 'ALL' || p.team_name === teamVal) &&
    (!q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q) || normText(p.player_archetype).includes(q))
  ).sort((a, b) => dir === 'desc' ? (sortVal(b, col) - sortVal(a, col)) : (sortVal(a, col) - sortVal(b, col)));
  window._lastPlayersRows = list;

  const cntTag = document.getElementById('playersCountTag');
  const phNow = state.sectionPhase.players || 'ALL';
  const phSuffix = phNow === 'TOP25' ? ' · vs. Top 25%' : (phNow === 'PLAYOFF' ? ' · Playoffs' : (phNow === 'REGULAR' ? ' · Fase Reg.' : ''));
  if (cntTag) cntTag.textContent = `${list.length} jugadores${phSuffix}`;

  const pageSize = state.playersPageSize || 60;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const page = Math.min(Math.max(1, state.playersPage || 1), totalPages);
  state.playersPage = page;
  const startIdx = (page - 1) * pageSize;
  const pageItems = list.slice(startIdx, startIdx + pageSize);

  const cols = _buildPlayerTableCols(state.playersPreset || 'CORE', state.playerStatScale || 'PER_GAME', true, true);
  const rows = pageItems.map(p => `
    <tr class="clickable" onclick="openPlayerDrawer(${p.player_id})">
      <td class="left"><div class="team-inline">${starBtnHtml(p)} ${playerPhotoHtml(p, 25, true)}<div><span class="entity-name">${p.full_name}</span><span class="entity-sub">${p.player_archetype}</span></div></div></td>
      ${cols.map(c => `<td class="${c.left ? 'left' : (c.center ? 'center' : '')}">${c.render(p)}</td>`).join('')}
    </tr>
  `).join('');

  tbl.innerHTML = `
    <thead><tr class="col-head">
      <th class="left">Jugador</th>
      ${cols.map(c => `<th class="${c.left ? 'left' : (c.center ? 'center' : '')} ${c.sort ? sCls(c.sort) : ''}" ${c.sort ? `onclick="sortPlayersBy('${c.sort}')"` : ''}>${c.lbl}</th>`).join('')}
    </tr></thead>
    <tbody>${rows || `<tr><td colspan="${cols.length + 1}" class="left" style="color:var(--text-muted)">Sin jugadores que coincidan con el filtro.</td></tr>`}</tbody>
  `;
  bindTooltips(tbl);

  const pgWrap = document.getElementById('playersPaginationWrap');
  if (pgWrap) {
    if (list.length <= pageSize) {
      pgWrap.innerHTML = `<span>Mostrando todos los <strong>${list.length}</strong> jugadores filtrados</span><span></span>`;
    } else {
      const endIdx = Math.min(list.length, startIdx + pageSize);
      pgWrap.innerHTML = `
        <span>Mostrando <strong>${startIdx + 1}–${endIdx}</strong> de <strong>${list.length}</strong> jugadores</span>
        <div class="pg-btns">
          <button type="button" class="btn-ghost-sm" ${page <= 1 ? 'disabled style="opacity:0.4;pointer-events:none"' : ''} onclick="setPlayersPage(${page - 1})">← Anterior</button>
          <span style="font-family:var(--font-mono);font-size:0.74rem;padding:0 4px">Pág. ${page} / ${totalPages}</span>
          <button type="button" class="btn-ghost-sm" ${page >= totalPages ? 'disabled style="opacity:0.4;pointer-events:none"' : ''} onclick="setPlayersPage(${page + 1})">Siguiente →</button>
        </div>
      `;
    }
  }
}

function exportActiveTableCsv(kind) {
  let headers = [], rows = [], fname = 'talar_analytics.csv';
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  if (kind === 'teams') {
    const list = window._lastOverviewTeams || DATA.teams_summary || [];
    headers = ['Equipo', 'Zona', 'PJ', 'G', 'P', 'PPG', 'OPPG', 'Pace', 'ORtg', 'DRtg', 'NET', 'Adj_NET', 'SOS', 'eFG%', 'TS%', 'TOV%', 'ORB%', 'DRB%', 'FTr', 'Opp_eFG%', 'Opp_3P%', 'Opp_TOV%', 'Opp_FTr', 'Pts_Pér', '2da_Op', '%Ast', 'Clutch'];
    rows = list.map(t => [t.team_name, t.conference, t.gp, t.wins, t.losses, t.ppg, t.oppg, t.pace, t.ortg, t.drtg, t.net_rtg, t.adj_net_rtg, t.sos, t.efg_pct, t.ts_pct, t.tov_pct, t.orb_pct, t.drb_pct, t.ftr, t.opp_efg_pct, t.opp_fg3_pct, t.opp_tov_pct, t.opp_ftr, t.pts_off_tov, t.second_chance, t.ast_fg_pct, t.clutch_diff]);
    fname = `equipos_${state.leagueKey || 'liga'}.csv`;
  } else {
    const list = kind === 'roster' ? (window._lastRosterRows || []) : (window._lastPlayersRows || []);
    headers = ['Jugador', 'Club', 'Pos', 'Altura_cm', 'Arquetipo', 'Rol', 'PJ', 'MPG', 'PPG', 'RPG', 'APG', 'Rob', 'Tap', 'Pér', '2P%', '3P%', 'TL%', 'TS%', 'USG%', 'AST%', 'TOV%', 'PPP', 'Pts_40', 'Reb_40', 'Ast_40', '%2P_Ast', '%3P_Ast', 'NET_On', 'GmSc', 'Rank'];
    rows = list.map(p => [p.full_name, p.team_name, p.position_group, p.height_cm ?? '', p.player_archetype, p.role_tier, p.gp, p.mpg, p.ppg, p.rpg, p.apg, p.stl_pg, p.blk_pg, p.tov_pg, p.fg2_pct, p.fg3_pct, p.ft_pct, p.avg_ts_pct, p.avg_usg_pct, p.avg_ast_pct, p.avg_tov_pct, p.ppp, p.pts_40, p.reb_per_40, p.ast_40, p.assisted_fg2_pct, p.assisted_fg3_pct, p.on_net, p.game_score, p.rank_99]);
    fname = kind === 'roster' ? `plantel_${(state.activeTeam || 'club').toLowerCase().replace(/\s+/g, '_')}.csv` : `jugadores_${state.leagueKey || 'liga'}.csv`;
  }
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = fname; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`CSV descargado (${rows.length} filas)`);
}

function matchPctTier(sim) {
  if (sim >= 82) return 'pct-5';
  if (sim >= 72) return 'pct-4';
  if (sim >= 60) return 'pct-3';
  if (sim >= 48) return 'pct-2';
  return 'pct-1';
}

function computeSimilarPlayers(targetPid, samePos, sameRole, topN = 5, crossLeague = false, customOpts = null) {
  const targetLeagues = (customOpts && customOpts.targetLeagues)
    ? customOpts.targetLeagues
    : (crossLeague ? getManifestKeys() : [state.leagueKey || (DATA.meta && DATA.meta.league_key) || 'federal']);

  const allPool = [];
  targetLeagues.forEach(lk => {
    const ds = (typeof DATASETS !== 'undefined' && DATASETS[lk]) || (lk === state.leagueKey ? DATA : null);
    if (ds && ds.players_summary) {
      ds.players_summary.forEach(p => allPool.push(p));
    }
  });

  const targetRes = findPlayerAnyLeague(targetPid);
  const target = targetRes.player || (DATA.players_summary || []).find(p => p.player_id === targetPid) || allPool.find(p => p.player_id === targetPid);
  if (!target) return [];
  const targetDs = targetRes.ds || DATA;
  const targetLgKey = target.league_key || (targetDs.meta && targetDs.meta.league_key) || state.leagueKey;

  const wCfg = (customOpts && customOpts.weights) || SIM_PRESETS.balanced;
  const traits = (customOpts && customOpts.traits) || {};
  const strict = Boolean(customOpts && customOpts.strict);
  const excludeSameTeam = Boolean(customOpts && customOpts.excludeSameTeam);
  const minMpg = Number((customOpts && customOpts.minMpg) ?? 10);
  const normMode = (customOpts && customOpts.normMode) || 'INTRA';
  const wSum = Math.max(1, (wCfg.creation || 0) + (wCfg.efficiency || 0) + (wCfg.shooting || 0) + (wCfg.defense || 0) + (wCfg.physical || 0));

  const pillars = [
    { id: 'creation',   name: 'Creación',    weight: (wCfg.creation || 0) / wSum,   cols: ['avg_usg_pct', 'avg_ast_pct', 'ast_40', 'avg_shot_share_fg', 'avg_tov_pct'] },
    { id: 'efficiency', name: 'Eficiencia',  weight: (wCfg.efficiency || 0) / wSum, cols: ['avg_ts_pct', 'fg2_pct', 'fg3_pct', 'ftr'] },
    { id: 'shooting',   name: 'Tiro y C&S',  weight: (wCfg.shooting || 0) / wSum,   cols: ['fg3_rate', 'shot_freq_rim', 'shot_freq_paint', 'shot_freq_mid', 'shot_freq_c3', 'shot_freq_perim', 'assisted_fg2_pct', 'assisted_fg3_pct'] },
    { id: 'defense',    name: 'Defensa/Reb', weight: (wCfg.defense || 0) / wSum,    cols: ['avg_orb_pct', 'avg_drb_pct', 'reb_per_40', 'stl_40', 'blk_40', 'pf_40'] },
    { id: 'physical',   name: 'Físico/Net',  weight: (wCfg.physical || 0) / wSum,   cols: ['height_cm', 'on_net'] }
  ].filter(pl => pl.weight > 0);

  const activeTraits = SIM_TRAIT_SPECS.filter(tr => (traits[tr.col] || 0) !== 0);
  const targetNormNm = normText(target.full_name);

  let pool = allPool.filter(p =>
    p.player_id !== targetPid &&
    normText(p.full_name) !== targetNormNm &&
    p.mpg >= minMpg && p.gp >= 4 &&
    (!excludeSameTeam || !(p.team_name === target.team_name && (p.league_key || state.leagueKey) === targetLgKey)) &&
    (!samePos || p.position_group === target.position_group) &&
    (!sameRole || p.role_tier === target.role_tier)
  );

  // Deduplicar si el mismo jugador aparece en dos ligas distintas del pool (conservar mayor minutos)
  const dedupMap = new Map();
  pool.forEach(p => {
    const nk = `${normText(p.full_name)}|${p.player_id}`;
    const prev = dedupMap.get(nk);
    if (!prev || (p.tot_min || 0) > (prev.tot_min || 0)) dedupMap.set(nk, p);
  });
  pool = [...dedupMap.values()];

  // Filtro estricto opcional: exigir superar al jugador referencia en cada rasgo ajustado
  if (strict && activeTraits.length) {
    pool = pool.filter(p => activeTraits.every(tr => {
      const shift = traits[tr.col];
      const pRaw = p[tr.col];
      const tRaw = target[tr.col];
      if (pRaw === null || pRaw === undefined || tRaw === null || tRaw === undefined) return false;
      const wantHigher = tr.higherBetter ? (shift > 0) : (shift < 0);
      return wantHigher ? (Number(pRaw) > Number(tRaw)) : (Number(pRaw) < Number(tRaw));
    }));
  }
  if (!pool.length) return [];

  const featureDefs = [];
  pillars.forEach(pl => {
    const perColW = pl.weight / pl.cols.length;
    pl.cols.forEach(c => featureDefs.push({ c, w: perColW, pId: pl.id, pName: pl.name, optional: (c === 'height_cm' || c === 'assisted_fg2_pct' || c === 'assisted_fg3_pct' || c === 'on_net') }));
  });

  const allCols = [...new Set([...featureDefs.map(f => f.c), ...activeTraits.map(t => t.col)])];

  const rawMeans = {}, rawStds = {};
  if (normMode === 'RAW') {
    const refAll = [target, ...allPool.filter(p => p.mpg >= 8 && p.gp >= 3)];
    allCols.forEach(c => {
      const vals = refAll.map(x => x[c]).filter(v => v !== null && v !== undefined && !Number.isNaN(Number(v))).map(Number);
      if (vals.length < 3) { rawMeans[c] = 0; rawStds[c] = 1; return; }
      const m = vals.reduce((a, b) => a + b, 0) / vals.length;
      const s = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / vals.length) || 1;
      rawMeans[c] = m; rawStds[c] = s;
    });
  }

  const getZ = (playerObj, col) => {
    const raw = playerObj[col];
    if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return null;
    if (normMode === 'RAW') {
      return Math.max(-4, Math.min(4, (Number(raw) - rawMeans[col]) / (rawStds[col] || 1)));
    }
    const lk = playerObj.league_key || targetLgKey;
    const ds = (typeof DATASETS !== 'undefined' && DATASETS[lk]) || (lk === state.leagueKey ? DATA : targetDs);
    const mom = getLeagueStatMoments(ds, lk, allCols)[col] || { mean: 0, std: 1 };
    return Math.max(-4, Math.min(4, (Number(raw) - mom.mean) / (mom.std || 1)));
  };

  const diffLabels = {
    avg_ts_pct: { lbl: 'TS%', dec: 1, suf: '%' },
    fg3_rate: { lbl: '3PAr', dec: 0, suf: '%' },
    avg_ast_pct: { lbl: 'AST%', dec: 1, suf: '%' },
    avg_usg_pct: { lbl: 'USG%', dec: 1, suf: '%' },
    reb_per_40: { lbl: 'Reb/40', dec: 1, suf: '' },
    blk_40: { lbl: 'Tap/40', dec: 1, suf: '' },
    stl_40: { lbl: 'Rob/40', dec: 1, suf: '' },
    assisted_fg3_pct: { lbl: '%3P C&S', dec: 0, suf: '%' },
    height_cm: { lbl: 'altura', dec: 0, suf: ' cm' },
    on_net: { lbl: 'Net On', dec: 1, suf: '' }
  };

  return pool.map(p => {
    let sqSum = 0, usedW = 0;
    const pDistAcc = {}, pWAcc = {};

    // 1) Distancia base de los 5 pilares (missing-safe para altura y C&S)
    featureDefs.forEach(f => {
      const tz = getZ(target, f.c);
      const pz = getZ(p, f.c);
      if (tz === null || pz === null) {
        if (f.optional) return;
      }
      const d = (pz ?? 0) - (tz ?? 0);
      sqSum += f.w * (d * d);
      usedW += f.w;
      pDistAcc[f.pId] = (pDistAcc[f.pId] || 0) + f.w * Math.abs(d);
      pWAcc[f.pId] = (pWAcc[f.pId] || 0) + f.w;
    });

    // 2) Pérdida asimétrica (Hinge) en rasgos direccionales desplazados:
    //    superar el objetivo pedido en la dirección deseada NO penaliza; solo penaliza quedarse corto
    activeTraits.forEach(tr => {
      const shift = traits[tr.col];
      const tw = 0.24 * Math.abs(shift);
      const tz = getZ(target, tr.col);
      const pz = getZ(p, tr.col);
      if (tz === null || pz === null) {
        sqSum += tw * 1.1;
        usedW += tw;
        return;
      }
      const dir = tr.higherBetter ? 1 : -1;
      const wantDir = dir * Math.sign(shift);
      const targetShifted = tz + dir * shift * 0.85;
      const surplus = (pz - targetShifted) * wantDir;
      const pen = surplus >= 0 ? 0 : (surplus * surplus);
      sqSum += tw * pen;
      usedW += tw;
    });

    const dist = Math.sqrt(sqSum / Math.max(0.01, usedW));
    const sim = Number(Math.max(5, Math.min(99.5, Math.exp(-0.46 * dist) * 100)).toFixed(1));

    const pillarScores = pillars.map(pl => {
      const avgAbs = pWAcc[pl.id] ? (pDistAcc[pl.id] / pWAcc[pl.id]) : 0.8;
      const pct = Math.max(10, Math.min(99, Math.round(Math.exp(-0.52 * avgAbs) * 100)));
      return { id: pl.id, name: pl.name, pct, dist: avgAbs };
    });
    const bestPillars = [...pillarScores].sort((a, b) => b.pct - a.pct);

    let bigDiffTxt = '';
    let maxZDiff = 0.75;
    Object.entries(diffLabels).forEach(([col, meta]) => {
      const tz = getZ(target, col);
      const pz = getZ(p, col);
      if (tz === null || pz === null) return;
      const az = Math.abs(pz - tz);
      if (az > maxZDiff) {
        maxZDiff = az;
        const rawD = Number(p[col]) - Number(target[col]);
        const sgn = rawD > 0 ? '+' : '';
        bigDiffTxt = `${sgn}${rawD.toFixed(meta.dec)}${meta.suf} ${meta.lbl}`;
      }
    });

    const simNote = `✓ ${bestPillars.slice(0, 2).map(x => x.name).join(' y ')}${bigDiffTxt ? ` · △ ${bigDiffTxt}` : ''}`;
    return {
      ...p,
      similarity_pct: sim,
      sim_note: simNote,
      sim_pillars: pillarScores
    };
  }).sort((a, b) => b.similarity_pct - a.similarity_pct).slice(0, topN);
}

function onSimSearchInput() {
  const input = document.getElementById('simSearchInput');
  const box = document.getElementById('simSuggestions');
  if (!input || !box) return;
  const q = normText(input.value.trim());
  const seen = new Set();
  const pool = [];
  const addFrom = ds => {
    ((ds && ds.players_summary) || []).forEach(p => {
      const key = `${p.league_key || ''}:${p.player_id}`;
      if (!seen.has(key)) { seen.add(key); pool.push(p); }
    });
  };
  addFrom(DATA);
  if (typeof DATASETS !== 'undefined') Object.values(DATASETS).forEach(addFrom);

  const matches = pool.filter(p => !q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q)).slice(0, 12);
  box.innerHTML = matches.length ? matches.map(p => `
    <div class="ac-item" onmousedown="selectSimPlayer(${p.player_id}, '${p.league_key || state.leagueKey || ''}')">
      <div class="team-inline" style="gap:7px">${teamLogoHtml(p.team_name, 18)}<div><strong>${p.full_name}</strong><span class="entity-sub">${p.team_name}${p.league_key && p.league_key !== state.leagueKey ? ' · ' + (_LEAGUE_SHORT_NAMES[p.league_key] || p.league_key) : ''}</span></div></div>
      <div style="display:flex;gap:4px"><span class="role-pill">${p.position_group}</span>${p.height_cm ? `<span class="role-pill">${fmtHeight(p.height_cm)}</span>` : ''}<span class="role-pill role-${p.role_tier}">${p.role_tier}</span></div>
    </div>
  `).join('') : '<div class="ac-item" style="color:var(--text-muted)">Sin coincidencias</div>';
  box.classList.add('open');
}

function selectSimPlayer(pid, lgKey = '') {
  const ds = (lgKey && typeof DATASETS !== 'undefined' && DATASETS[lgKey]) || null;
  const p = (ds && (ds.players_summary || []).find(x => x.player_id === pid)) || findPlayerAnyLeague(pid).player;
  if (!p) return;
  state.simTargetPid = pid;
  document.getElementById('simSearchInput').value = `${p.full_name} (${p.team_name})`;
  document.getElementById('simSuggestions').classList.remove('open');
  renderSimExplorer();
}

function findPlayerAnyLeague(pid) {
  let p = (DATA.players_summary || []).find(x => x.player_id === pid);
  if (p) return { player: p, ds: DATA };
  if (typeof DATASETS !== 'undefined') {
    for (const ds of Object.values(DATASETS)) {
      p = (ds.players_summary || []).find(x => x.player_id === pid);
      if (p) {
        ensureShotsDecoded(ds);
        return { player: p, ds };
      }
    }
  }
  return { player: null, ds: DATA };
}

function openCompareFromScouting() {
  const pid = state.simTargetPid || Number(document.getElementById('playerPctSelect')?.value || 0);
  if (pid) {
    const found = findPlayerAnyLeague(pid).player;
    if (found) {
      state.cmpPlayerAPid = found.player_id;
      const inpA = document.getElementById('cmpPlayerAInput');
      if (inpA) inpA.value = `${found.full_name} (${found.team_name})`;
    }
  }
  switchMainView('compare');
  setTimeout(() => {
    document.getElementById('cmpPlayerAInput')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

function compareTwoPlayers(pidA, pidB) {
  closePlayerDrawer();
  const a = findPlayerAnyLeague(pidA).player;
  const b = findPlayerAnyLeague(pidB).player;
  if (a) {
    state.cmpPlayerAPid = a.player_id;
    const inpA = document.getElementById('cmpPlayerAInput');
    if (inpA) inpA.value = `${a.full_name} (${a.team_name})`;
  }
  if (b) {
    state.cmpPlayerBPid = b.player_id;
    const inpB = document.getElementById('cmpPlayerBInput');
    if (inpB) inpB.value = `${b.full_name} (${b.team_name})`;
  }
  switchMainView('compare');
  setTimeout(() => {
    document.getElementById('cmpPlayerAInput')?.closest('.card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 50);
}

function renderSimExplorer() {
  const box = document.getElementById('simExplorerBox');
  if (!box) return;
  const pid = state.simTargetPid || (DATA.players_summary[0] && DATA.players_summary[0].player_id);
  const samePos = document.getElementById('simSamePos')?.checked ?? true;
  const sameRole = document.getElementById('simSameRole')?.checked ?? false;
  const excludeTeam = document.getElementById('simExcludeTeam')?.checked ?? false;
  const minMpg = Number(document.getElementById('simMinMpg')?.value || 12);
  const normMode = document.getElementById('simNormMode')?.value || 'INTRA';
  const targetLeagues = getSimActiveLeagues();
  const missingTarget = targetLeagues.filter(k => !DATASETS[k]);
  if (missingTarget.length) {
    Promise.all(missingTarget.map(k => ensureLeagueLoaded(k, true))).then(() => renderSimExplorer());
    return;
  }
  const crossLeague = targetLeagues.length > 1 || (targetLeagues[0] && targetLeagues[0] !== state.leagueKey);
  const strictMode = document.getElementById('simStrictMode')?.checked ?? false;
  const target = findPlayerAnyLeague(pid).player || (DATA.players_summary || []).find(p => p.player_id === pid);
  if (!target) return;

  renderSimLeagueChips();

  const miniCard = document.getElementById('simTargetMiniCard');
  if (miniCard) {
    miniCard.innerHTML = `
      <div class="team-inline" style="gap:9px">
        ${playerPhotoHtml(target, 34, true)} ${teamLogoHtml(target.team_name, 22)}
        <div style="min-width:0">
          <div style="font-weight:700;font-size:0.84rem">${target.full_name}</div>
          <div style="font-size:0.72rem;color:var(--text-muted)">${target.team_name} · ${target.position_group}${target.height_cm ? ' · ' + fmtHeight(target.height_cm) : ''} · ${target.role_tier}</div>
          <div style="font-size:0.73rem;color:var(--text-secondary);margin-top:2px"><strong>${target.ppg}</strong> pts · <strong>${target.apg}</strong> ast · <strong>${target.avg_ts_pct}%</strong> TS · <strong>${target.reb_per_40}</strong> r/40</div>
        </div>
      </div>
    `;
  }

  const sims = computeSimilarPlayers(pid, samePos, sameRole, 12, crossLeague, {
    targetLeagues,
    weights: state.simWeights,
    traits: state.simTraits,
    strict: strictMode,
    excludeSameTeam: excludeTeam,
    minMpg,
    normMode
  });

  const banner = document.getElementById('simSummaryBanner');
  if (banner) {
    const activeMods = SIM_TRAIT_SPECS.filter(tr => (state.simTraits[tr.col] || 0) !== 0);
    const lgLabel = targetLeagues.map(k => _LEAGUE_SHORT_NAMES[k] || k).join(' + ');
    const pills = [
      `<span class="sim-active-pill accent">Base: ${target.full_name}</span>`,
      `<span class="sim-active-pill">Mercado: ${lgLabel} (≥${minMpg}m)</span>`,
      ...(crossLeague ? [`<span class="sim-active-pill">${normMode === 'INTRA' ? 'Escala intra-liga' : 'Escala bruta'}</span>`] : []),
      ...activeMods.map(tr => {
        const v = state.simTraits[tr.col];
        return `<span class="sim-active-pill pos">${tr.label.split(' (')[0]}: ${traitBadgeText(v)}${strictMode ? ' (estricto)' : ''}</span>`;
      }),
      ...(!activeMods.length ? ['<span class="sim-active-pill">Modo: Clon más exacto</span>'] : [])
    ];
    banner.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <strong style="font-size:0.86rem">Perfil Buscado en Vivo</strong>
        <span class="status-chip">${sims.length} ${sims.length === 1 ? 'coincidencia' : 'coincidencias'} mostradas</span>
      </div>
      <div class="sim-active-pills">${pills.join('')}</div>
    `;
  }

  const deltaChip = (p, col, dec = 1, suf = '', higherBetter = true, isTarget = false) => {
    const rawP = p[col];
    if (rawP === null || rawP === undefined || Number.isNaN(Number(rawP))) return '—';
    const val = Number(rawP);
    const baseStr = col === 'height_cm' ? fmtHeight(val) : `${val.toFixed(dec)}${suf}`;
    if (isTarget || (state.simTraits[col] || 0) === 0 || target[col] === null || target[col] === undefined) return baseStr;
    const diff = val - Number(target[col]);
    if (Math.abs(diff) < 0.05) return baseStr;
    const good = higherBetter ? diff > 0 : diff < 0;
    const sign = diff > 0 ? '+' : '';
    const dStr = col === 'height_cm' ? `${sign}${Math.round(diff)}cm` : `${sign}${diff.toFixed(dec)}`;
    return `<strong>${baseStr}</strong><span class="sim-delta-chip ${good ? 'pos' : 'neg'}">${dStr}</span>`;
  };

  const renderPillarBars = p => {
    if (!p.sim_pillars || !p.sim_pillars.length) return '';
    return `<div class="sim-pillar-strip" title="${p.sim_pillars.map(x => `${x.name}: ${x.pct}%`).join(' · ')}">${p.sim_pillars.slice(0, 4).map(x =>
      `<span class="sim-p-chip"><span class="sim-p-lbl">${x.name.slice(0, 4)}</span><span class="sim-p-bar"><span style="width:${x.pct}%;background:${pctColorHex(x.pct)}"></span></span></span>`
    ).join('')}</div>`;
  };

  const rowHtml = (p, isTarget = false) => `
    <tr class="${isTarget ? '' : 'clickable'}" style="${isTarget ? 'background:var(--accent-soft)' : ''}" onclick="${isTarget ? '' : `openPlayerDrawer(${p.player_id})`}">
      <td class="left">
        <div class="team-inline">
          ${starBtnHtml(p)} ${playerPhotoHtml(p, 26, true)} ${teamLogoHtml(p.team_name, 20)}
          <div>
            <span class="entity-name">${p.full_name}${isTarget ? ' (Referencia)' : ''}</span>
            <span class="entity-sub">${p.team_name}${crossLeague && p.league_key ? ' · ' + (_LEAGUE_SHORT_NAMES[p.league_key] || p.league) : ''}${p.sim_note ? ' · ' + p.sim_note : ''}</span>
            ${isTarget ? '' : renderPillarBars(p)}
          </div>
        </div>
      </td>
      <td class="center"><span class="role-pill">${p.position_group}</span>${p.height_cm ? `<div style="font-size:0.67rem;color:var(--text-muted);margin-top:2px">${deltaChip(p, 'height_cm', 0, '', true, isTarget)}</div>` : ''}</td>
      <td class="center">${isTarget ? '<strong>100%</strong>' : `<span class="pct ${matchPctTier(p.similarity_pct)}">${p.similarity_pct}%</span>`}</td>
      <td>${p.mpg}</td>
      <td>${deltaChip(p, 'ppg', 1, '', true, isTarget)}</td>
      <td>${deltaChip(p, 'apg', 1, '', true, isTarget)}</td>
      <td>${deltaChip(p, 'avg_ts_pct', 1, '%', true, isTarget)}</td>
      <td>${p.avg_usg_pct}%</td>
      <td>${p.avg_ast_pct}%</td>
      <td>${deltaChip(p, 'fg3_rate', 1, '%', true, isTarget)}</td>
      <td>${deltaChip(p, 'assisted_fg3_pct', 0, '%', true, isTarget)}</td>
      <td>${deltaChip(p, 'avg_tov_pct', 1, '%', false, isTarget)}</td>
      <td>${deltaChip(p, 'stocks', 1, '', true, isTarget)}</td>
      <td>${deltaChip(p, 'reb_per_40', 1, '', true, isTarget)}</td>
      <td class="center">${isTarget ? '<span style="font-size:0.72rem;color:var(--text-muted)">Ref.</span>' : `<div style="display:flex;gap:4px;justify-content:center"><button class="btn-outline-sm" style="padding:3px 7px;font-size:0.69rem" onclick="event.stopPropagation(); compareTwoPlayers(${target.player_id}, ${p.player_id})">VS</button><button class="btn-outline-sm" style="padding:3px 7px;font-size:0.69rem" onclick="event.stopPropagation(); jumpToFitWithPlayer(${p.player_id}, '${p.league_key || state.leagueKey}')">Encaje</button></div>`}</td>
    </tr>
  `;

  box.innerHTML = `
    <div class="table-wrap"><table class="pro-table">
      <thead><tr class="col-head">
        <th class="left">Jugador, Club y Coincidencia</th><th class="center">Pos / Alt</th><th class="center">Match</th>
        <th>${mLabel('Min', 'Min')}</th><th>${mLabel('Pts', 'PPG')}</th><th>${mLabel('Ast', 'APG')}</th>
        <th>${mLabel('TS%', 'TS')}</th><th>${mLabel('USG%', 'USG')}</th><th>${mLabel('AST%', 'ASTPct')}</th>
        <th>3PAr</th><th>${mLabel('%3P C&S', 'Ast3Pct')}</th><th>${mLabel('TOV%', 'TOV')}</th><th>${mLabel('STOCKS', 'STOCKS')}</th><th>${mLabel('Reb/40', 'Reb40')}</th>
        <th class="center">Acción</th>
      </tr></thead>
      <tbody>${rowHtml(target, true)}${sims.map(s => rowHtml(s, false)).join('') || '<tr><td colspan="15" class="left" style="color:var(--text-muted);padding:18px">Ningún jugador cumple los filtros actuales. Probá sumar más ligas, bajar el mínimo de minutos o destildar "Exigir estrictamente".</td></tr>'}</tbody>
    </table></div>
  `;
  bindTooltips(box);
}

function selectPlayerPct(pid) {
  const sel = document.getElementById('playerPctSelect');
  if (sel) sel.value = String(pid);
  renderPlayersPercentiles();
}

function populatePlayerPctSelect() {
  const src = getPhaseData('players');
  const teamF = document.getElementById('playerPctTeamFilter')?.value || 'ALL';
  const sel = document.getElementById('playerPctSelect');
  if (!sel) return;
  const pool = (src.players_summary || []).filter(p => inZone(p) && (teamF === 'ALL' || p.team_name === teamF));
  const cur = sel.value;
  sel.innerHTML = pool.map(p => `<option value="${p.player_id}">${p.full_name} (${p.team_name})</option>`).join('');
  if (cur && pool.some(p => String(p.player_id) === String(cur))) sel.value = cur;
}

function renderPlayersPercentiles() {
  const src = getPhaseData('players');
  const sel = document.getElementById('playerPctSelect');
  const scope = document.getElementById('playerPctScope')?.value || 'ALL';
  const minMpg = Number(document.getElementById('playerPctMinMpg')?.value || 0);
  const allPool = (src.players_summary || []).filter(inZone);
  const pid = sel?.value || (allPool[0] && String(allPool[0].player_id)) || '';
  const target = allPool.find(p => String(p.player_id) === String(pid)) || allPool[0];
  if (!target) return;

  const reqGp = minMpg > 0 ? 5 : 0;
  let pool = allPool.filter(p => (p.mpg >= minMpg && p.gp >= reqGp) || String(p.player_id) === String(target.player_id));
  if (reqGp > 0 && pool.length < 5) {
    pool = allPool.filter(p => p.mpg >= minMpg || String(p.player_id) === String(target.player_id));
  }
  if (scope === 'POS') pool = pool.filter(p => p.position_group === target.position_group);
  else if (scope === 'ROLE') pool = pool.filter(p => p.role_tier === target.role_tier);

  const tag = document.getElementById('playerPctSampleTag');
  if (tag) tag.textContent = `${pool.length} jugadores`;

  const groups = [
    {
      title: 'Producción y Creación',
      metrics: [
        { label: 'Minutos / PJ', field: 'mpg', higher: true, dec: 1, tipKey: 'Min' },
        { label: 'Puntos / PJ', field: 'ppg', higher: true, dec: 1, tipKey: 'PPG' },
        { label: 'Rebotes / PJ', field: 'rpg', higher: true, dec: 1, tipKey: 'RPG' },
        { label: 'Asistencias / PJ', field: 'apg', higher: true, dec: 1, tipKey: 'APG' },
        { label: 'AST%', field: 'avg_ast_pct', higher: true, suf: '%', dec: 1, tipKey: 'ASTPct' },
        { label: 'Relación AST/Pér', field: 'ast_tov', higher: true, dec: 2, tipKey: 'AstTov' },
        { label: 'Uso Ofensivo (USG%)', field: 'avg_usg_pct', higher: true, suf: '%', dec: 1, tipKey: 'USG' }
      ]
    },
    {
      title: 'Eficiencia y Tiro',
      metrics: [
        { label: 'True Shooting %', field: 'avg_ts_pct', higher: true, suf: '%', dec: 1, tipKey: 'TS' },
        { label: 'Puntos / Posesión (PPP)', field: 'ppp', higher: true, dec: 2, tipKey: 'PPP' },
        { label: 'Tasa Libres (FTr%)', field: 'ftr_pct', higher: true, suf: '%', dec: 1, tipKey: 'FTr' },
        { label: 'PPT 2 (Dobles)', field: 'avg_ppt2', higher: true, dec: 2, tipKey: 'PPT2' },
        { label: 'PPT 3 (Triples)', field: 'avg_ppt3', higher: true, dec: 2, tipKey: 'PPT3' },
        { label: 'PPT Campo', field: 'avg_pptc', higher: true, dec: 2, tipKey: 'PPTC' },
        { label: '% Absorción Tiros', field: 'avg_shot_share_fg', higher: true, suf: '%', dec: 1, tipKey: 'ShotShare' }
      ]
    },
    {
      title: 'Defensa, En Cancha e Impacto',
      metrics: [
        { label: 'STOCKS (Robos+Tap)', field: 'stocks', higher: true, dec: 1, tipKey: 'STOCKS' },
        { label: 'ORtg en Cancha', field: 'on_ortg', higher: true, dec: 1, tipKey: 'ORtg' },
        { label: 'DRtg en Cancha', field: 'on_drtg', higher: false, dec: 1, tipKey: 'DRtg' },
        { label: 'NET en Cancha', field: 'on_net', higher: true, dec: 1, tipKey: 'Net' },
        { label: 'Game Score', field: 'game_score', higher: true, dec: 1, tipKey: 'GmSc' },
        { label: 'Rank Compuesto (0–99)', field: 'rank_99', higher: true, dec: 0, tipKey: 'Rank99' }
      ]
    }
  ];
  renderPercentileStripSection('playersPercentilesContainer', pool, target.player_id, 'player_id', 'full_name', groups, 'selectPlayerPct');
}

function renderPercentileStripSection(containerId, items, selectedId, idKey, nameKey, groups, onSelectFnName) {
  const container = document.getElementById(containerId);
  if (!container) return;
  if (!items.length) {
    container.innerHTML = '<p style="color:var(--text-muted);font-size:0.85rem">Sin datos suficientes en la muestra.</p>';
    return;
  }
  const selectedItem = items.find(x => String(x[idKey]) === String(selectedId)) || items[0];
  const svgW = 600, padX = 16, spanX = svgW - padX * 2, midY = 20;

  container.innerHTML = groups.map(grp => {
    const rowsHtml = grp.metrics.map(m => {
      const valid = items.filter(x => x[m.field] !== null && x[m.field] !== undefined && !Number.isNaN(Number(x[m.field])));
      if (!valid.length) return '';
      const pctOf = val => {
        if (valid.length <= 1) return 50;
        let below = 0, eq = 0;
        valid.forEach(x => { const v = Number(x[m.field]); if (m.higher ? v < val : v > val) below++; else if (v === val) eq++; });
        return Math.max(1, Math.min(99, Math.round(((below + 0.5 * eq) / valid.length) * 100)));
      };
      const selRaw = selectedItem[m.field];
      const hasSel = selRaw !== null && selRaw !== undefined && !Number.isNaN(Number(selRaw));
      const selVal = hasSel ? Number(selRaw) : null;
      const selPct = hasSel ? pctOf(selVal) : 50;
      const selClr = hasSel ? pctColorTier(selPct) : '#94a3b8';

      const dotsHtml = valid.map((item, idx) => {
        if (String(item[idKey]) === String(selectedItem[idKey])) return '';
        const v = Number(item[m.field]);
        const p = pctOf(v);
        const cx = padX + (p / 100) * spanX;
        const cy = midY + (((idx * 37) % 9) - 4) * 1.9;
        const fmtV = m.dec !== undefined ? v.toFixed(m.dec) : v;
        const safeId = String(item[idKey]).replace(/'/g, "\\'");
        const safeName = String(item[nameKey]).replace(/"/g, '&quot;');
        return `<circle class="pct-dot-other" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="3.2" fill="#94a3b8" fill-opacity="0.55" data-pct-tip="${safeName}: ${fmtV}${m.suf || ''} (Perc ${p})" onclick="${onSelectFnName}('${safeId}')"></circle>`;
      }).join('');

      let selMarker = '';
      if (hasSel) {
        const cx = padX + (selPct / 100) * spanX;
        const fmtSel = m.dec !== undefined ? selVal.toFixed(m.dec) : selVal;
        const initials = String(selectedItem[nameKey]).replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
        selMarker = `<g style="cursor:pointer" data-pct-tip="${String(selectedItem[nameKey]).replace(/"/g, '&quot;')}: ${fmtSel}${m.suf || ''} (Perc ${selPct})">
          <circle cx="${cx.toFixed(1)}" cy="${midY}" r="9.5" fill="#0f172a" stroke="${selClr}" stroke-width="2.8"/>
          <text x="${cx.toFixed(1)}" y="${midY + 2.8}" text-anchor="middle" fill="#ffffff" font-size="6.4" font-weight="800">${initials}</text>
          <text x="${cx.toFixed(1)}" y="${midY - 12.5}" text-anchor="middle" fill="${selClr}" font-size="9" font-weight="800">${fmtSel}${m.suf || ''}</text>
        </g>`;
      }
      return `<div class="pct-strip-row">
        <div class="pct-strip-label">${m.tipKey ? mLabel(m.label, m.tipKey) : m.label}</div>
        <svg class="pct-strip-svg" viewBox="0 0 ${svgW} 36">
          <line x1="${padX}" y1="${midY}" x2="${svgW - padX}" y2="${midY}" stroke="#e2e8f0" stroke-width="1.5"/>
          <line x1="${svgW / 2}" y1="${midY - 7}" x2="${svgW / 2}" y2="${midY + 7}" stroke="#cbd5e1" stroke-dasharray="2,2" stroke-width="1"/>
          ${dotsHtml}${selMarker}
        </svg>
        <div><span class="pct-pill-badge" style="background:${selClr}">${hasSel ? `Perc: ${selPct}` : '—'}</span></div>
      </div>`;
    }).join('');
    return rowsHtml.trim() ? `<div class="pct-group-card"><div class="pct-group-title">${grp.title}</div>${rowsHtml}</div>` : '';
  }).join('');

  bindTooltips(container);
  container.querySelectorAll('[data-pct-tip]').forEach(el => {
    el.addEventListener('mouseenter', () => {
      tipEl.innerHTML = `<strong>${el.getAttribute('data-pct-tip')}</strong><div style="font-size:0.65rem;color:#94a3b8">Clic para seleccionar</div>`;
      tipEl.style.display = 'block';
      positionTip(el);
    });
    el.addEventListener('mouseleave', () => { tipEl.style.display = 'none'; });
  });
}

/* ========== GLOBAL VIEW 4: COMPARADOR CARA A CARA ========== */
function renderCompareTeams() {
  const aName = document.getElementById('cmpTeamA')?.value;
  const bName = document.getElementById('cmpTeamB')?.value;
  const a = (DATA.teams_summary || []).find(t => t.team_name === aName);
  const b = (DATA.teams_summary || []).find(t => t.team_name === bName);
  const box = document.getElementById('cmpTeamsBox');
  if (!a || !b || !box) return;

  const specs = [
    { lbl: 'Récord (G-P)', av: `${a.wins}-${a.losses}`, bv: `${b.wins}-${b.losses}`, rawA: a.wins / Math.max(1, a.gp), rawB: b.wins / Math.max(1, b.gp), max: 1, high: true, bar: false },
    { lbl: 'Puntos a Favor / PJ', key: 'PPG', av: f1(a.ppg), bv: f1(b.ppg), rawA: a.ppg, rawB: b.ppg, max: 105, high: true, bar: true },
    { lbl: 'Puntos en Contra / PJ', key: 'OPPG', av: f1(a.oppg), bv: f1(b.oppg), rawA: a.oppg, rawB: b.oppg, max: 105, high: false, bar: true },
    { lbl: 'Pace (Posesiones/40m)', key: 'Pace', av: f1(a.pace), bv: f1(b.pace), rawA: a.pace, rawB: b.pace, max: 90, high: true, bar: true },
    { lbl: 'ORtg (Eficiencia Of.)', key: 'ORtg', av: f1(a.ortg), bv: f1(b.ortg), rawA: a.ortg, rawB: b.ortg, max: 130, high: true, bar: true },
    { lbl: 'DRtg (Eficiencia Def.)', key: 'DRtg', av: f1(a.drtg), bv: f1(b.drtg), rawA: a.drtg, rawB: b.drtg, max: 130, high: false, bar: true },
    { lbl: 'Net Rating', key: 'Net', av: fs1(a.net_rtg), bv: fs1(b.net_rtg), rawA: a.net_rtg, rawB: b.net_rtg, max: 30, high: true, bar: false },
    { lbl: 'Net Ajustado (SRS)', key: 'AdjNet', av: fs1(a.adj_net_rtg), bv: fs1(b.adj_net_rtg), rawA: a.adj_net_rtg ?? a.net_rtg, rawB: b.adj_net_rtg ?? b.net_rtg, max: 30, high: true, bar: false },
    { lbl: 'Fuerza Calendario (SOS)', key: 'SOS', av: fs1(a.sos), bv: fs1(b.sos), rawA: a.sos ?? 0, rawB: b.sos ?? 0, max: 15, high: true, bar: false },
    { lbl: 'eFG%', key: 'eFG', av: fp1(a.efg_pct), bv: fp1(b.efg_pct), rawA: a.efg_pct, rawB: b.efg_pct, max: 65, high: true, bar: true },
    { lbl: 'Opp eFG% (Defensa)', key: 'OppEfg', av: fp1(a.opp_efg_pct), bv: fp1(b.opp_efg_pct), rawA: a.opp_efg_pct ?? 50, rawB: b.opp_efg_pct ?? 50, max: 65, high: false, bar: true },
    { lbl: 'TOV% (Menor es mejor)', key: 'TOV', av: fp1(a.tov_pct), bv: fp1(b.tov_pct), rawA: a.tov_pct, rawB: b.tov_pct, max: 25, high: false, bar: true },
    { lbl: 'Opp TOV% (Forzadas)', key: 'OppTovPct', av: fp1(a.opp_tov_pct), bv: fp1(b.opp_tov_pct), rawA: a.opp_tov_pct ?? 15, rawB: b.opp_tov_pct ?? 15, max: 25, high: true, bar: true },
    { lbl: 'ORB%', key: 'ORB', av: fp1(a.orb_pct), bv: fp1(b.orb_pct), rawA: a.orb_pct, rawB: b.orb_pct, max: 45, high: true, bar: true },
    { lbl: 'DRB%', key: 'DRB', av: fp1(a.drb_pct), bv: fp1(b.drb_pct), rawA: a.drb_pct, rawB: b.drb_pct, max: 85, high: true, bar: true },
    { lbl: 'FTr', key: 'FTr', av: f2(a.ftr), bv: f2(b.ftr), rawA: a.ftr, rawB: b.ftr, max: 0.6, high: true, bar: true },
    { lbl: 'Opp FTr (Defensa)', key: 'OppFtr', av: f2(a.opp_ftr), bv: f2(b.opp_ftr), rawA: a.opp_ftr ?? 0.28, rawB: b.opp_ftr ?? 0.28, max: 0.6, high: false, bar: true },
    { lbl: 'Puntos tras Pérdida', key: 'PtsTov', av: f1(a.pts_off_tov), bv: f1(b.pts_off_tov), rawA: a.pts_off_tov, rawB: b.pts_off_tov, max: 25, high: true, bar: true },
    { lbl: '2da Oportunidad', key: 'SecCh', av: f1(a.second_chance), bv: f1(b.second_chance), rawA: a.second_chance, rawB: b.second_chance, max: 20, high: true, bar: true },
    { lbl: '% Canastas Asistidas', key: 'AstFg', av: fp1(a.ast_fg_pct), bv: fp1(b.ast_fg_pct), rawA: a.ast_fg_pct, rawB: b.ast_fg_pct, max: 85, high: true, bar: true }
  ];

  box.innerHTML = `
    <div class="cmp-teams-hero">
      <div class="team-inline" style="justify-content:flex-end;text-align:right;cursor:pointer" onclick="openTeamProfile('${a.team_name.replace(/'/g, "\\'")}')">
        <div><div style="font-weight:800;color:var(--accent);font-size:1rem">${a.team_name}</div><div style="font-size:0.75rem;color:var(--text-muted)">${a.conference} · ${a.wins}-${a.losses}</div></div>
        ${teamLogoHtml(a, 42)}
      </div>
      <div style="font-weight:800;color:var(--text-muted);font-size:0.85rem">VS</div>
      <div class="team-inline" style="cursor:pointer" onclick="openTeamProfile('${b.team_name.replace(/'/g, "\\'")}')">
        ${teamLogoHtml(b, 42)}
        <div><div style="font-weight:800;color:var(--info);font-size:1rem">${b.team_name}</div><div style="font-size:0.75rem;color:var(--text-muted)">${b.conference} · ${b.wins}-${b.losses}</div></div>
      </div>
    </div>
    ${specs.map(s => {
      const aWins = s.high ? s.rawA > s.rawB : s.rawA < s.rawB;
      const bWins = s.high ? s.rawB > s.rawA : s.rawB < s.rawA;
      const aw = s.bar ? Math.min(100, Math.max(0, (s.rawA / s.max) * 100)).toFixed(1) : (aWins ? 72 : 44);
      const bw = s.bar ? Math.min(100, Math.max(0, (s.rawB / s.max) * 100)).toFixed(1) : (bWins ? 72 : 44);
      return `<div class="matchup-row">
        <strong style="text-align:right;color:${aWins ? 'var(--accent)' : 'var(--text-secondary)'}">${s.av}</strong>
        <div class="m-bar-left"><div class="m-fill-a ${aWins ? '' : 'm-fill-muted'}" style="width:${aw}%"></div></div>
        <div style="text-align:center;color:var(--text-secondary);font-size:0.74rem;font-weight:600">${s.key ? mLabel(s.lbl, s.key) : s.lbl}</div>
        <div class="m-bar-right"><div class="m-fill-b ${bWins ? '' : 'm-fill-muted'}" style="width:${bw}%"></div></div>
        <strong style="text-align:left;color:${bWins ? 'var(--info)' : 'var(--text-secondary)'}">${s.bv}</strong>
      </div>`;
    }).join('')}
  `;
  bindTooltips(box);
}

async function onCmpCrossLeagueToggle() {
  state.cmpCrossLeague = Boolean(document.getElementById('cmpCrossLeague')?.checked);
  if (state.cmpCrossLeague && getMissingLeagueKeys().length) {
    await ensureAllLeaguesLoaded('Cargando las 4 ligas para Comparador…');
  }
}

function onCmpPlayerInput(side) {
  const input = document.getElementById(`cmpPlayer${side}Input`);
  const box = document.getElementById(`cmpPlayer${side}Sugg`);
  if (!input || !box) return;
  const cross = Boolean(document.getElementById('cmpCrossLeague')?.checked);
  if (cross && getMissingLeagueKeys().length) {
    ensureAllLeaguesLoaded('Cargando las 4 ligas para Comparador…').then(() => onCmpPlayerInput(side));
    return;
  }
  const pool = cross && typeof DATASETS !== 'undefined'
    ? Object.values(DATASETS).flatMap(ds => ds.players_summary || [])
    : (DATA.players_summary || []);
  const shortLg = { lnb: 'LNB', argentina: 'Liga Arg.', desarrollo: 'LDD', federal: 'Federal' };
  const q = normText(input.value.trim());
  const matches = pool.filter(p => !q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q)).slice(0, 12);
  box.innerHTML = matches.length ? matches.map(p => `
    <div class="ac-item" onmousedown="selectCmpPlayer('${side}', ${p.player_id})">
      <div class="team-inline" style="gap:7px">${teamLogoHtml(p.team_name, 18)}<div><strong>${p.full_name}</strong><span class="entity-sub">${p.team_name}${cross && p.league_key ? ' · ' + (shortLg[p.league_key] || p.league_key) : ''}</span></div></div>
      <div style="display:flex;gap:4px"><span class="role-pill">${p.position_group}</span><span class="role-pill role-${p.role_tier}">${p.role_tier}</span></div>
    </div>
  `).join('') : '<div class="ac-item" style="color:var(--text-muted)">Sin coincidencias</div>';
  box.classList.add('open');
}

function selectCmpPlayer(side, pid) {
  const p = findPlayerAnyLeague(pid).player;
  if (!p) return;
  if (side === 'A') state.cmpPlayerAPid = pid; else state.cmpPlayerBPid = pid;
  document.getElementById(`cmpPlayer${side}Input`).value = `${p.full_name} (${p.team_name})`;
  document.getElementById(`cmpPlayer${side}Sugg`).classList.remove('open');
  renderComparePlayers();
}

function renderComparePlayers() {
  const resA = findPlayerAnyLeague(state.cmpPlayerAPid);
  const resB = findPlayerAnyLeague(state.cmpPlayerBPid);
  const a = resA.player;
  const b = resB.player;
  const box = document.getElementById('cmpPlayersBox');
  if (!a || !b || !box) return;

  const fg2MpgA = a.fg2_mpg ?? (a.gp ? a.fg2_m / a.gp : 0);
  const fg2MpgB = b.fg2_mpg ?? (b.gp ? b.fg2_m / b.gp : 0);
  const fg2ApgA = a.fg2_apg ?? (a.gp ? a.fg2_a / a.gp : 0);
  const fg2ApgB = b.fg2_apg ?? (b.gp ? b.fg2_a / b.gp : 0);
  const fg3MpgA = a.fg3_mpg ?? (a.gp ? a.fg3_m / a.gp : 0);
  const fg3MpgB = b.fg3_mpg ?? (b.gp ? b.fg3_m / b.gp : 0);
  const fg3ApgA = a.fg3_apg ?? (a.gp ? a.fg3_a / a.gp : 0);
  const fg3ApgB = b.fg3_apg ?? (b.gp ? b.fg3_a / b.gp : 0);
  const ftApgA = a.ft_apg ?? (a.gp ? a.ft_a / a.gp : 0);
  const ftApgB = b.ft_apg ?? (b.gp ? b.ft_a / b.gp : 0);

  const basicRows = [
    { lbl: 'Minutos / PJ', key: 'Min', av: f1(a.mpg), bv: f1(b.mpg), rawA: a.mpg, rawB: b.mpg, max: 40, high: true },
    { lbl: 'Puntos / PJ', key: 'PPG', av: f1(a.ppg), bv: f1(b.ppg), rawA: a.ppg, rawB: b.ppg, max: 30, high: true },
    { lbl: 'Rebotes / PJ', key: 'RPG', av: f1(a.rpg), bv: f1(b.rpg), rawA: a.rpg, rawB: b.rpg, max: 15, high: true },
    { lbl: 'Reb. Ofensivos / PJ', av: f1(a.orb_pg ?? 0), bv: f1(b.orb_pg ?? 0), rawA: a.orb_pg ?? 0, rawB: b.orb_pg ?? 0, max: 6, high: true },
    { lbl: 'Reb. Defensivos / PJ', av: f1(a.drb_pg ?? 0), bv: f1(b.drb_pg ?? 0), rawA: a.drb_pg ?? 0, rawB: b.drb_pg ?? 0, max: 12, high: true },
    { lbl: 'Asistencias / PJ', key: 'APG', av: f1(a.apg), bv: f1(b.apg), rawA: a.apg, rawB: b.apg, max: 10, high: true },
    { lbl: 'Robos / PJ', av: f1(a.stl_pg ?? 0), bv: f1(b.stl_pg ?? 0), rawA: a.stl_pg ?? 0, rawB: b.stl_pg ?? 0, max: 4, high: true },
    { lbl: 'Tapones / PJ', av: f1(a.blk_pg ?? 0), bv: f1(b.blk_pg ?? 0), rawA: a.blk_pg ?? 0, rawB: b.blk_pg ?? 0, max: 3, high: true },
    { lbl: 'Pérdidas / PJ ↓', av: f1(a.tov_pg ?? 0), bv: f1(b.tov_pg ?? 0), rawA: a.tov_pg ?? 0, rawB: b.tov_pg ?? 0, max: 5, high: false },
    { lbl: 'Faltas / PJ ↓', av: f1(a.pf_pg ?? 0), bv: f1(b.pf_pg ?? 0), rawA: a.pf_pg ?? 0, rawB: b.pf_pg ?? 0, max: 5, high: false },
    { lbl: 'Tiros de 2P (C/I) / PJ', av: `${f1(fg2MpgA)}/${f1(fg2ApgA)}`, bv: `${f1(fg2MpgB)}/${f1(fg2ApgB)}`, rawA: fg2ApgA, rawB: fg2ApgB, max: 15, high: true },
    { lbl: 'Acierto 2P (%)', av: fp1(a.fg2_pct), bv: fp1(b.fg2_pct), rawA: a.fg2_pct ?? 0, rawB: b.fg2_pct ?? 0, max: 80, high: true },
    { lbl: 'Tiros de 3P (C/I) / PJ', av: `${f1(fg3MpgA)}/${f1(fg3ApgA)}`, bv: `${f1(fg3MpgB)}/${f1(fg3ApgB)}`, rawA: fg3ApgA, rawB: fg3ApgB, max: 12, high: true },
    { lbl: 'Acierto 3P (%)', av: fp1(a.fg3_pct), bv: fp1(b.fg3_pct), rawA: a.fg3_pct ?? 0, rawB: b.fg3_pct ?? 0, max: 60, high: true },
    { lbl: 'Libres Int. / PJ', av: f1(ftApgA), bv: f1(ftApgB), rawA: ftApgA, rawB: ftApgB, max: 10, high: true },
    { lbl: 'Acierto TL (%)', av: fp1(a.ft_pct), bv: fp1(b.ft_pct), rawA: a.ft_pct ?? 0, rawB: b.ft_pct ?? 0, max: 100, high: true }
  ];

  const advRows = [
    { lbl: 'True Shooting (TS%)', key: 'TS', av: fp1(a.avg_ts_pct), bv: fp1(b.avg_ts_pct), rawA: a.avg_ts_pct, rawB: b.avg_ts_pct, max: 80, high: true },
    { lbl: 'Puntos x Posesión (PPP)', key: 'PPP', av: f2(a.ppp), bv: f2(b.ppp), rawA: a.ppp, rawB: b.ppp, max: 1.5, high: true },
    { lbl: 'Uso Ofensivo (USG%)', key: 'USG', av: fp1(a.avg_usg_pct), bv: fp1(b.avg_usg_pct), rawA: a.avg_usg_pct, rawB: b.avg_usg_pct, max: 40, high: true },
    { lbl: 'Tasa de Pérdidas (TOV% ↓)', key: 'TOV', av: fp1(a.avg_tov_pct ?? 0), bv: fp1(b.avg_tov_pct ?? 0), rawA: a.avg_tov_pct ?? 0, rawB: b.avg_tov_pct ?? 0, max: 35, high: false },
    { lbl: 'Tasa de Triples (3PAr)', av: fp1(a.fg3_rate ?? 0), bv: fp1(b.fg3_rate ?? 0), rawA: a.fg3_rate ?? 0, rawB: b.fg3_rate ?? 0, max: 100, high: true },
    { lbl: 'Tasa de Libres (FTr)', key: 'FTr', av: f2(a.ftr ?? 0), bv: f2(b.ftr ?? 0), rawA: a.ftr ?? 0, rawB: b.ftr ?? 0, max: 0.8, high: true },
    { lbl: 'PPT 2', key: 'PPT2', av: f2(a.avg_ppt2), bv: f2(b.avg_ppt2), rawA: a.avg_ppt2, rawB: b.avg_ppt2, max: 1.5, high: true },
    { lbl: 'PPT 3', key: 'PPT3', av: f2(a.avg_ppt3), bv: f2(b.avg_ppt3), rawA: a.avg_ppt3, rawB: b.avg_ppt3, max: 1.8, high: true },
    { lbl: 'AST%', key: 'ASTPct', av: fp1(a.avg_ast_pct), bv: fp1(b.avg_ast_pct), rawA: a.avg_ast_pct, rawB: b.avg_ast_pct, max: 45, high: true },
    { lbl: 'Ratio AST / Pérdida', key: 'AstTov', av: f2(a.ast_tov), bv: f2(b.ast_tov), rawA: a.ast_tov, rawB: b.ast_tov, max: 4, high: true },
    { lbl: 'Robos / 40 min', av: f1(a.stl_40 ?? 0), bv: f1(b.stl_40 ?? 0), rawA: a.stl_40 ?? 0, rawB: b.stl_40 ?? 0, max: 4, high: true },
    { lbl: 'Tapones / 40 min', av: f1(a.blk_40 ?? 0), bv: f1(b.blk_40 ?? 0), rawA: a.blk_40 ?? 0, rawB: b.blk_40 ?? 0, max: 3, high: true },
    { lbl: 'Game Score', key: 'GmSc', av: f1(a.game_score), bv: f1(b.game_score), rawA: a.game_score, rawB: b.game_score, max: 25, high: true }
  ];

  const renderMatchupRows = list => list.map(s => {
    const aWins = s.high ? s.rawA > s.rawB : s.rawA < s.rawB;
    const bWins = s.high ? s.rawB > s.rawA : s.rawB < s.rawA;
    const aw = Math.min(100, Math.max(0, (s.rawA / s.max) * 100)).toFixed(1);
    const bw = Math.min(100, Math.max(0, (s.rawB / s.max) * 100)).toFixed(1);
    return `<div class="matchup-row">
      <strong style="text-align:right;color:${aWins ? 'var(--accent)' : 'var(--text-secondary)'}">${s.av}</strong>
      <div class="m-bar-left"><div class="m-fill-a ${aWins ? '' : 'm-fill-muted'}" style="width:${aw}%"></div></div>
      <div style="text-align:center;color:var(--text-secondary);font-size:0.74rem;font-weight:600">${s.key ? mLabel(s.lbl, s.key) : s.lbl}</div>
      <div class="m-bar-right"><div class="m-fill-b ${bWins ? '' : 'm-fill-muted'}" style="width:${bw}%"></div></div>
      <strong style="text-align:left;color:${bWins ? 'var(--info)' : 'var(--text-secondary)'}">${s.bv}</strong>
    </div>`;
  }).join('');

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px;padding:12px;background:var(--surface-elevated);border-radius:10px;border:1px solid var(--border)">
      <div class="team-inline" style="cursor:pointer" onclick="openPlayerDrawer(${a.player_id})">
        ${playerPhotoHtml(a, 38, true)} ${teamLogoHtml(a.team_name, 26)}
        <div><strong style="color:var(--accent);font-size:1rem">${a.full_name}</strong><span class="entity-sub">${a.team_name} · ${a.position_group}${a.height_cm ? ` · ${fmtHeight(a.height_cm)}` : ''} · ${a.role_tier} (${a.gp} PJ)</span></div>
      </div>
      <div class="team-inline" style="text-align:right;cursor:pointer" onclick="openPlayerDrawer(${b.player_id})">
        <div><strong style="color:var(--info);font-size:1rem">${b.full_name}</strong><span class="entity-sub">${b.team_name} · ${b.position_group}${b.height_cm ? ` · ${fmtHeight(b.height_cm)}` : ''} · ${b.role_tier} (${b.gp} PJ)</span></div>
        ${teamLogoHtml(b.team_name, 26)} ${playerPhotoHtml(b, 38, true)}
      </div>
    </div>
    <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-muted);margin:10px 0 6px">Estadísticas Básicas y Tiros por Partido</div>
    ${renderMatchupRows(basicRows)}
    <div style="font-size:0.74rem;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-muted);margin:16px 0 6px">Estadísticas Avanzadas y Eficiencia</div>
    ${renderMatchupRows(advRows)}
    <div class="grid-2" style="margin-top:18px;margin-bottom:0">
      <div class="svg-container" style="flex-direction:column;align-items:center;padding:12px">
        <div style="font-size:0.82rem;font-weight:700;color:var(--accent);margin-bottom:8px">Mapa de Tiro · ${a.full_name}</div>
        <svg id="cmpCourtA" class="fiba-court" style="max-width:340px" viewBox="0 0 500 467"></svg>
      </div>
      <div class="svg-container" style="flex-direction:column;align-items:center;padding:12px">
        <div style="font-size:0.82rem;font-weight:700;color:var(--info);margin-bottom:8px">Mapa de Tiro · ${b.full_name}</div>
        <svg id="cmpCourtB" class="fiba-court" style="max-width:340px" viewBox="0 0 500 467"></svg>
      </div>
    </div>
  `;
  bindTooltips(box);
  renderFibaCourt(document.getElementById('cmpCourtA'), (resA.ds.shots || []).filter(s => s.player_id === a.player_id), 'BOTH', true, a.gp, 'PER_GAME');
  renderFibaCourt(document.getElementById('cmpCourtB'), (resB.ds.shots || []).filter(s => s.player_id === b.player_id), 'BOTH', true, b.gp, 'PER_GAME');
}

/* ========== GLOBAL VIEW 5: INFORME PRE-PARTIDO ========== */
function setPrematchCourtSide(side, btn) {
  state.prematchCourtSide = side;
  if (btn && btn.parentElement) {
    btn.parentElement.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  const d = window._prematchCourtData;
  const preCourt = document.getElementById('prematchCourtSvg');
  if (d && preCourt) {
    renderFibaCourt(preCourt, side === 'DEF' ? d.rivalDefShots : d.rivalShots, 'ZONES', false, d.rivalGames, 'PER_GAME');
  }
}

function loadPrematchNextGame() {
  const teamAName = document.getElementById('preTeamA')?.value;
  if (!teamAName) return;
  const nextG = ((DATA.upcoming_games && DATA.upcoming_games[teamAName]) || [])[0];
  if (!nextG) return;
  const preB = document.getElementById('preTeamB');
  if (preB && nextG.opp_name) {
    preB.value = nextG.opp_name;
    renderPrematch();
    showToast(`Cargado próximo cruce: ${teamAName} vs ${nextG.opp_name} (${nextG.date_fmt})`);
  }
}

function renderPrematch() {
  const teamAName = document.getElementById('preTeamA')?.value;
  const teamBName = document.getElementById('preTeamB')?.value;
  const nextBtn = document.getElementById('preNextGameBtn');
  if (nextBtn) {
    const nextG = teamAName ? ((DATA.upcoming_games && DATA.upcoming_games[teamAName]) || [])[0] : null;
    if (nextG && nextG.opp_name && nextG.opp_name !== teamBName && (DATA.teams_summary || []).some(x => x.team_name === nextG.opp_name)) {
      nextBtn.style.display = 'inline-flex';
      nextBtn.textContent = `Próximo: vs ${nextG.opp_name} (${nextG.date_fmt})`;
    } else {
      nextBtn.style.display = 'none';
    }
  }
  const a = (DATA.teams_summary || []).find(t => t.team_name === teamAName);
  const b = (DATA.teams_summary || []).find(t => t.team_name === teamBName);
  const sheet = document.getElementById('prematchSheet');
  if (!a || !b || !sheet) return;
  syncUrlHash();

  const specs = [
    { lbl: 'Pace (Ritmo)', key: 'Pace', av: a.pace, bv: b.pace, max: 90, high: true, fmt: v => f1(v) },
    { lbl: 'ORtg (Ataque)', key: 'ORtg', av: a.ortg, bv: b.ortg, max: 130, high: true, fmt: v => f1(v) },
    { lbl: 'DRtg (Defensa)', key: 'DRtg', av: a.drtg, bv: b.drtg, max: 130, high: false, fmt: v => f1(v) },
    { lbl: 'Net Ajustado (SRS)', key: 'AdjNet', av: a.adj_net_rtg ?? a.net_rtg, bv: b.adj_net_rtg ?? b.net_rtg, max: 25, high: true, fmt: v => fs1(v) },
    { lbl: 'eFG% (Tiro Efectivo)', key: 'eFG', av: a.efg_pct, bv: b.efg_pct, max: 70, high: true, fmt: v => fp1(v) },
    { lbl: 'Opp eFG% (Tiro Cedido)', key: 'OppEfg', av: a.opp_efg_pct ?? 50, bv: b.opp_efg_pct ?? 50, max: 70, high: false, fmt: v => fp1(v) },
    { lbl: 'TOV% (Pérdidas)', key: 'TOV', av: a.tov_pct, bv: b.tov_pct, max: 28, high: false, fmt: v => fp1(v) },
    { lbl: 'ORB% (Rebote Of.)', key: 'ORB', av: a.orb_pct, bv: b.orb_pct, max: 45, high: true, fmt: v => fp1(v) },
    { lbl: 'FTr (Libres / FGA)', key: 'FTr', av: a.ftr, bv: b.ftr, max: 0.6, high: true, fmt: v => f2(v) },
    { lbl: 'Opp FTr (Libres Cedidos)', key: 'OppFtr', av: a.opp_ftr ?? 0.28, bv: b.opp_ftr ?? 0.28, max: 0.6, high: false, fmt: v => f2(v) },
    { lbl: '% Canastas Asistidas', key: 'AstFg', av: a.ast_fg_pct, bv: b.ast_fg_pct, max: 85, high: true, fmt: v => fp1(v) },
    { lbl: 'Puntos tras Pérdida', key: 'PtsTov', av: a.pts_off_tov, bv: b.pts_off_tov, max: 28, high: true, fmt: v => f1(v) },
    { lbl: '2da Oportunidad', key: 'SecCh', av: a.second_chance, bv: b.second_chance, max: 20, high: true, fmt: v => f1(v) }
  ];

  const matchupHtml = specs.map(s => {
    const aWins = s.high ? s.av > s.bv : s.av < s.bv;
    const bWins = s.high ? s.bv > s.av : s.bv < s.av;
    return `
      <div class="matchup-row">
        <strong style="color:${aWins ? 'var(--accent)' : 'var(--text-secondary)'};text-align:right">${s.fmt(s.av)}</strong>
        <div class="m-bar-left"><div class="m-fill-a ${aWins ? '' : 'm-fill-muted'}" style="width:${Math.min(100, (s.av / s.max) * 100).toFixed(1)}%"></div></div>
        <div style="text-align:center;color:var(--text-secondary);font-size:0.74rem;font-weight:600">${mLabel(s.lbl, s.key)}</div>
        <div class="m-bar-right"><div class="m-fill-b ${bWins ? '' : 'm-fill-muted'}" style="width:${Math.min(100, (s.bv / s.max) * 100).toFixed(1)}%"></div></div>
        <strong style="color:${bWins ? 'var(--info)' : 'var(--text-secondary)'};text-align:left">${s.fmt(s.bv)}</strong>
      </div>
    `;
  }).join('');

  const threats = (DATA.players_summary || []).filter(p => p.team_name === b.team_name).slice(0, 3);
  const threatsHtml = threats.map((p, idx) => {
    const pShots = (DATA.shots || []).filter(s => s.player_id === p.player_id);
    const zCount = {};
    pShots.forEach(s => { zCount[s.shot_family] = (zCount[s.shot_family] || 0) + 1; });
    const topZone = Object.entries(zCount).sort((x, y) => y[1] - x[1])[0]?.[0] || null;
    let plan = `Contestar tiro en ${topZone || 'su zona fuerte'} y obligar a definir incómodo`;
    if ((p.fg3_rate ?? 0) >= 45 && (p.assisted_fg_pct ?? 0) >= 55) plan = 'Negar recepción 3P y salir rápido al cierre (Catch & Shoot)';
    else if ((p.fg3_rate ?? 0) >= 45) plan = 'Contener triple tras drible y pasar bloqueos directos por arriba';
    else if ((p.ftr ?? 0) >= 0.38) plan = 'Contener penetración al aro sin regalar faltas (alto FTr)';
    else if ((p.avg_tov_pct ?? 0) >= 17) plan = 'Presionar balón y negar líneas de pase (alto % pérdidas)';
    else if (p.avg_ast_pct >= 22) plan = 'Atraparlo / contener Pick & Roll para cortar descargas';
    return `
      <div class="threat-card" style="cursor:pointer" onclick="openPlayerDrawer(${p.player_id})">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span class="insight-tag">Foco #${idx + 1}</span>
          <span class="role-pill role-${p.role_tier}">${p.position_group} · ${p.role_tier}</span>
        </div>
        <div class="team-inline" style="margin-bottom:8px;gap:10px">
          ${playerPhotoHtml(p, 38, true)}
          <div><div style="font-size:0.96rem;font-weight:700">${p.full_name}</div><div style="font-size:0.73rem;color:var(--text-muted)">${p.player_archetype}${p.height_cm ? ' · ' + fmtHeight(p.height_cm) : ''}${topZone ? ' · ' + topZone : ''}</div></div>
        </div>
        <div style="font-size:0.79rem;color:var(--text-secondary);margin-bottom:8px"><strong>${p.ppg}</strong> pts · <strong>${p.rpg}</strong> reb · <strong>${p.apg}</strong> ast (${p.mpg} min)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;font-size:0.74rem;padding:8px;background:var(--surface);border:1px solid var(--border);border-radius:6px;margin-bottom:8px">
          <div>TS%: <strong>${p.avg_ts_pct}%</strong></div><div>USG%: <strong>${p.avg_usg_pct}%</strong></div>
          <div>3PAr: <strong>${p.fg3_rate ?? '—'}%</strong></div><div>FTr: <strong>${p.ftr ?? '—'}</strong></div>
          <div>% Ast: <strong>${p.assisted_fg_pct ?? '—'}%</strong></div><div>TOV%: <strong>${p.avg_tov_pct ?? '—'}%</strong></div>
        </div>
        <div style="font-size:0.73rem;background:var(--accent-soft);border-left:2.5px solid var(--accent);padding:5px 8px;border-radius:4px"><strong>Plan:</strong> ${plan}</div>
      </div>
    `;
  }).join('');

  const rivalShots = (DATA.shots || []).filter(s => s.team_name === b.team_name);
  const rivalDefShots = (DATA.shots || []).filter(s => s.defending_team_name === b.team_name);
  const rivalGames = Math.max(1, b.gp, new Set(rivalShots.map(s => s.game_id)).size);

  const summarizeZ = list => {
    const m = {};
    list.forEach(s => { if (!m[s.shot_family]) m[s.shot_family] = { att: 0, made: 0, pts: 0 }; m[s.shot_family].att++; if (s.made) { m[s.shot_family].made++; m[s.shot_family].pts += s.shot_value; } });
    return Object.entries(m).map(([fam, z]) => {
      const fg = z.att ? (z.made / z.att) * 100 : 0;
      const freq = (z.att / Math.max(1, list.length)) * 100;
      const lg = leagueZoneAvg[fam] || { fg, freq };
      return { fam, ...z, fg, freq, diff: fg - lg.fg, ppt: z.att ? z.pts / z.att : 0 };
    }).filter(z => z.att >= 3);
  };
  const rZones = summarizeZ(rivalShots);
  const hotZones = [...rZones].sort((x, y) => (y.diff * Math.log1p(y.att)) - (x.diff * Math.log1p(x.att))).slice(0, 2);
  const coldZone = [...rZones].sort((x, y) => x.diff - y.diff)[0];
  const vulnZones = summarizeZ(rivalDefShots).sort((x, y) => (y.diff * Math.log1p(y.att)) - (x.diff * Math.log1p(x.att))).slice(0, 2);

  const opportunities = [], risks = [];
  if (a.orb_pct >= 26 || a.orb_pct > b.orb_pct + 2) opportunities.push(`<strong>Dominio en Cristal Ofensivo:</strong> ${a.team_name} captura ${a.orb_pct}% ORB (vs ${b.orb_pct}% rival) y suma ${a.second_chance} pts de 2da oportunidad.`);
  if (a.tov_pct < b.tov_pct - 1.5 || b.tov_pct >= 15) opportunities.push(`<strong>Presión sobre el Balón:</strong> ${b.team_name} pierde ${b.tov_pct}% de posesiones (vs ${a.tov_pct}% propio).`);
  if (a.ortg > b.drtg) opportunities.push(`<strong>Ventaja Ofensiva Estructural:</strong> El ataque de ${a.team_name} (${a.ortg} ORtg) supera el DRtg concedido por ${b.team_name} (${b.drtg}).`);
  if (b.fatigue_delta !== null && b.fatigue_delta <= -7) opportunities.push(`<strong>Caída Física en Cierre (Min 6–10):</strong> ${b.team_name} cae ${b.fatigue_delta} Net Rating en los últimos 5 min de cada cuarto.`);
  if (!opportunities.length) opportunities.push(`<strong>Eficiencia y Disciplina:</strong> Sostener cuidado del balón (${a.tov_pct}% TOV%) y atacar el aro (${a.diet.rim}%).`);

  if (b.ortg > a.drtg) risks.push(`<strong>Poderío Ofensivo Rival:</strong> ${b.team_name} produce ${b.ortg} ORtg frente a los ${a.drtg} DRtg propios.`);
  if (hotZones[0]) risks.push(`<strong>Punto Álgido (${hotZones[0].fam}):</strong> El rival convierte ${hotZones[0].fg.toFixed(1)}% (${hotZones[0].diff > 0 ? '+' : ''}${hotZones[0].diff.toFixed(1)}% vs Liga).`);
  if (b.pts_off_tov >= 10 || b.pace > a.pace + 2.5) risks.push(`<strong>Transición y Ritmo Rival:</strong> ${b.team_name} corre a ${b.pace} pos/40m y castiga con ${b.pts_off_tov} pts tras pérdida.`);
  if (!risks.length) risks.push(`<strong>Control de Rebote y Faltas:</strong> Evitar segundas oportunidades (${b.second_chance} pts/PJ) y faltas tempranas.`);

  const aq = (DATA.quarters_by_team || {})[a.team_name] || [];
  const bq = (DATA.quarters_by_team || {})[b.team_name] || [];
  const ownLineup = (DATA.lineups_summary || []).find(l => l.team_name === a.team_name && l.minutes >= 2);
  const rivalLineup = (DATA.lineups_summary || []).find(l => l.team_name === b.team_name && l.minutes >= 2);
  const rivalAssists = (DATA.assist_links || []).filter(x => x.team_name === b.team_name).slice(0, 3);
  const ownAssists = (DATA.assist_links || []).filter(x => x.team_name === a.team_name).slice(0, 2);
  const preSide = state.prematchCourtSide || 'OFF';
  const fmtM = (v, s = '') => (v === null || v === undefined) ? '—' : `${v}${s}`;
  const fmtS = v => (v === null || v === undefined) ? '—' : `${v > 0 ? '+' : ''}${v}`;
  const clsS = v => (v === null || v === undefined) ? '' : (v >= 0 ? 'pos-txt' : 'neg-txt');

  sheet.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;padding-bottom:14px;border-bottom:1px solid var(--border);margin-bottom:16px">
      <div class="team-inline" style="gap:12px">
        ${teamLogoHtml(a, 42)}
        <div>
          <div class="kpi-label">Informe Pre-Partido Ejecutivo · ${DATA.meta.league_name}</div>
          <h2 style="margin:2px 0 0;font-size:1.3rem"><span style="color:var(--accent)">${a.team_name}</span> <span style="color:var(--text-muted);font-size:1rem">vs</span> <span style="color:var(--info)">${b.team_name}</span></h2>
        </div>
        ${teamLogoHtml(b, 42)}
      </div>
      <div style="font-size:0.79rem;color:var(--text-secondary);text-align:right">
        <div><strong>${a.wins}-${a.losses}</strong> (L5: ${a.last5_split?.wins ?? 0}-${a.last5_split?.losses ?? 0} · NET ${fs1(a.last5_split?.net_rtg)}) vs <strong>${b.wins}-${b.losses}</strong> (L5: ${b.last5_split?.wins ?? 0}-${b.last5_split?.losses ?? 0} · NET ${fs1(b.last5_split?.net_rtg)})</div>
        <div style="font-size:0.72rem;color:var(--text-muted);margin-top:2px">Adj. NET: <strong>${fs1(a.adj_net_rtg)}</strong> (SOS ${fs1(a.sos)}) vs <strong>${fs1(b.adj_net_rtg)}</strong> (SOS ${fs1(b.sos)}) · Cerrados ≤5: ${a.close_w ?? 0}-${a.close_l ?? 0} vs ${b.close_w ?? 0}-${b.close_l ?? 0}</div>
      </div>
    </div>

    <div class="grid-2">
      <div><h4 class="card-title" style="margin-bottom:10px;color:var(--pos)">Oportunidades y Ventajas de ${a.team_name}</h4>${opportunities.map(o => `<div class="insight-item" style="border-left:3px solid var(--pos)"><div>${o}</div></div>`).join('')}</div>
      <div><h4 class="card-title" style="margin-bottom:10px;color:var(--neg)">Riesgos y Alertas ante ${b.team_name}</h4>${risks.map(r => `<div class="insight-item" style="border-left:3px solid var(--neg)"><div>${r}</div></div>`).join('')}</div>
    </div>

    <div style="margin-bottom:20px"><h4 class="card-title" style="margin-bottom:10px">Comparativa Cara a Cara (Four Factors y Producción)</h4>${matchupHtml}</div>

    <div style="margin-bottom:20px">
      <h4 class="card-title" style="margin-bottom:10px">Saldo por Cuarto (Promedio por Partido)</h4>
      <div class="quarter-grid">
        ${[0, 1, 2, 3].map(i => {
          const qa = aq[i] || { q: `Q${i + 1}`, diff: 0, efg: 0 };
          const qb = bq[i] || { q: `Q${i + 1}`, diff: 0, efg: 0 };
          const aPg = (qa.diff / Math.max(1, a.gp)).toFixed(1);
          const bPg = (qb.diff / Math.max(1, b.gp)).toFixed(1);
          return `<div class="q-card">
            <strong style="font-size:0.85rem">${qa.q}</strong>
            <div style="font-size:0.8rem;margin:6px 0 3px"><span style="color:var(--accent);font-weight:700">${a.team_name}:</span> <strong>${aPg > 0 ? '+' : ''}${aPg}</strong> (${qa.efg}%)</div>
            <div style="font-size:0.8rem"><span style="color:var(--info);font-weight:700">${b.team_name}:</span> <strong>${bPg > 0 ? '+' : ''}${bPg}</strong> (${qb.efg}%)</div>
          </div>`;
        }).join('')}
      </div>
    </div>

    <div style="margin-bottom:20px">
      <h4 class="card-title" style="margin-bottom:10px">Consumo de Reloj 24s, Desgaste y Perfil Defensivo</h4>
      <div class="table-wrap"><table class="pro-table">
        <thead><tr class="col-head">
          <th class="left">Equipo</th><th>${mLabel('eFG 0–7s', 'EarlyEfg')}</th><th>${mLabel('eFG 16–24s', 'LateEfg')}</th>
          <th>${mLabel('Δ Desgaste', 'FatigueDelta')}</th><th>${mLabel('Opp TOV%', 'OppTovPct')}</th>
          <th>${mLabel('DRB%', 'DRB')}</th><th>${mLabel('Def Aro FG%', 'OppRimFg')}</th><th>${mLabel('Bal. Faltas', 'FoulDiff')}</th>
        </tr></thead>
        <tbody>${[a, b].map((t, idx) => `<tr>
          <td class="left"><div class="team-inline">${teamLogoHtml(t, 20)}<strong style="color:${idx === 0 ? 'var(--accent)' : 'var(--info)'}">${t.team_name}</strong></div></td>
          <td><strong>${fmtM(t.early_efg, '%')}</strong></td><td>${fmtM(t.late_efg, '%')}</td>
          <td class="${clsS(t.fatigue_delta)}"><strong>${fmtS(t.fatigue_delta)}</strong></td>
          <td>${fmtM(t.opp_tov_pct, '%')}</td><td>${fmtM(t.drb_pct, '%')}</td>
          <td>${fmtM(t.opp_rim_fg, '%')}</td><td class="${clsS(t.foul_diff)}"><strong>${fmtS(t.foul_diff)}</strong></td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>

    ${rZones.length ? `
      <div style="margin-bottom:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <h4 class="card-title" style="margin:0">Mapa de Tiros de ${b.team_name} (${(rivalShots.length / rivalGames).toFixed(1)} tiros/PJ)</h4>
          <div class="segmented">
            <button class="seg-btn ${preSide === 'OFF' ? 'active' : ''}" onclick="setPrematchCourtSide('OFF', this)">Ataque Rival (Peligro)</button>
            <button class="seg-btn ${preSide === 'DEF' ? 'active' : ''}" onclick="setPrematchCourtSide('DEF', this)">Defensa Rival (Dónde atacar)</button>
          </div>
        </div>
        <div class="grid-10-12" style="margin-bottom:0">
          <div class="svg-container"><svg id="prematchCourtSvg" class="fiba-court" style="max-width:390px" viewBox="0 0 500 467"></svg></div>
          <div>
            ${hotZones.map((z, i) => `<div class="insight-item" style="border-left:3px solid var(--neg)"><span class="insight-tag" style="background:var(--neg-bg);color:var(--neg)">Peligro #${i + 1}</span><div><strong>${z.fam}:</strong> ${(z.made / rivalGames).toFixed(1)}/${(z.att / rivalGames).toFixed(1)} pp (<strong>${z.fg.toFixed(1)}%</strong> · ${z.diff > 0 ? '+' : ''}${z.diff.toFixed(1)}% vs Liga)</div></div>`).join('')}
            ${coldZone ? `<div class="insight-item" style="border-left:3px solid var(--info)"><span class="insight-tag" style="background:var(--info-bg);color:var(--info)">Conceder</span><div><strong>${coldZone.fam}:</strong> ${coldZone.fg.toFixed(1)}% (${coldZone.diff.toFixed(1)}% vs Liga)</div></div>` : ''}
            ${vulnZones.map((z, i) => `<div class="insight-item" style="border-left:3px solid var(--pos)"><span class="insight-tag" style="background:var(--pos-bg);color:var(--pos)">Atacar #${i + 1}</span><div><strong>Debilidad (${z.fam}):</strong> concede <strong>${z.fg.toFixed(1)}%</strong> (${z.diff > 0 ? '+' : ''}${z.diff.toFixed(1)}% vs Liga)</div></div>`).join('')}
          </div>
        </div>
      </div>
    ` : ''}

    <div style="margin-bottom:20px">
      <h4 class="card-title" style="margin-bottom:10px">Principales Amenazas Individuales de ${b.team_name}</h4>
      <div class="threat-grid">${threatsHtml}</div>
    </div>

    <div class="grid-2" style="margin-bottom:0">
      <div>
        <h4 class="card-title" style="margin-bottom:10px">Quintetos Referencia</h4>
        ${ownLineup ? `<div class="threat-card" style="margin-bottom:10px;border-left:3px solid var(--accent)"><div class="team-inline" style="margin-bottom:6px">${teamLogoHtml(a, 20)}<strong style="color:var(--accent);font-size:0.78rem">${a.team_name}</strong></div><div class="lineup-chips" style="margin-bottom:6px">${(ownLineup.lineup_players || []).map(pl => `<span class="p-chip">${pl.name}</span>`).join('')}</div><div style="font-size:0.77rem;color:var(--text-secondary)">${ownLineup.minutes} min · ORtg ${ownLineup.ortg} · DRtg ${ownLineup.drtg} · Net <strong>${ownLineup.net_rtg > 0 ? '+' : ''}${ownLineup.net_rtg}</strong></div></div>` : ''}
        ${rivalLineup ? `<div class="threat-card" style="border-left:3px solid var(--info)"><div class="team-inline" style="margin-bottom:6px">${teamLogoHtml(b, 20)}<strong style="color:var(--info);font-size:0.78rem">${b.team_name}</strong></div><div class="lineup-chips" style="margin-bottom:6px">${(rivalLineup.lineup_players || []).map(pl => `<span class="p-chip">${pl.name}</span>`).join('')}</div><div style="font-size:0.77rem;color:var(--text-secondary)">${rivalLineup.minutes} min · ORtg ${rivalLineup.ortg} · DRtg ${rivalLineup.drtg} · Net <strong>${rivalLineup.net_rtg > 0 ? '+' : ''}${rivalLineup.net_rtg}</strong></div></div>` : ''}
      </div>
      <div>
        <h4 class="card-title" style="margin-bottom:10px">Química Ofensiva (Asistencias Clave)</h4>
        ${rivalAssists.map(l => `<div class="insight-item" style="justify-content:space-between"><div><span class="insight-tag" style="background:var(--neg-bg);color:var(--neg);margin-right:6px">Cortar</span><strong>${l.assister} → ${l.scorer}</strong><span class="entity-sub">${l.top_zone || ''}</span></div><strong>${l.ast} ast (${l.pts} pts)</strong></div>`).join('')}
        ${ownAssists.map(l => `<div class="insight-item" style="justify-content:space-between;border-left:3px solid var(--accent)"><div><span class="insight-tag" style="margin-right:6px">Propia</span><strong>${l.assister} → ${l.scorer}</strong><span class="entity-sub">${l.top_zone || ''}</span></div><strong>${l.ast} ast (${l.pts} pts)</strong></div>`).join('')}
      </div>
    </div>
  `;

  bindTooltips(sheet);
  window._prematchCourtData = { rivalShots, rivalDefShots, rivalGames };
  const preCourt = document.getElementById('prematchCourtSvg');
  if (preCourt) renderFibaCourt(preCourt, preSide === 'DEF' ? rivalDefShots : rivalShots, 'ZONES', false, rivalGames, 'PER_GAME');
}

/* ========== MODAL DE BOXSCORE DEL PARTIDO ========== */
function openGameBoxscore(gameId) {
  const bx = DATA.game_boxscores && DATA.game_boxscores[String(gameId)];
  if (!bx) { showToast('Sin planilla detallada disponible para este partido'); return; }
  const lkTeams = (DATA.shots_lookups && DATA.shots_lookups.teams) || {};
  const lkPlayers = (DATA.shots_lookups && DATA.shots_lookups.players) || {};
  const pById = {};
  (DATA.players_summary || []).forEach(p => { pById[p.player_id] = p; });
  const hName = lkTeams[String(bx.h)] || `Equipo ${bx.h}`;
  const aName = lkTeams[String(bx.a)] || `Equipo ${bx.a}`;
  const hWin = bx.hs >= bx.as;

  const qHtml = (bx.hq && bx.hq.length === 4 && bx.aq && bx.aq.length === 4)
    ? `<div class="bx-quarters">${[0, 1, 2, 3].map(i => `<div><div style="color:var(--text-muted);font-size:0.65rem">Q${i + 1}</div><div><strong>${bx.hq[i]}</strong>-${bx.aq[i]}</div></div>`).join('')}</div>`
    : '';

  const ffHtml = (bx.hff && bx.hff.length >= 5 && bx.aff && bx.aff.length >= 5) ? `
    <div class="bx-ff-grid">
      ${[
        ['ORtg', bx.hff[0], bx.aff[0], true, ''],
        ['eFG%', bx.hff[1], bx.aff[1], true, '%'],
        ['TOV%', bx.hff[2], bx.aff[2], false, '%'],
        ['ORB%', bx.hff[3], bx.aff[3], true, '%'],
        ['FTr', bx.hff[4], bx.aff[4], true, '']
      ].map(([lbl, hv, av, hi, s]) => {
        const hw = hi ? hv > av : hv < av;
        const aw = hi ? av > hv : av < hv;
        return `<div class="bx-ff-box"><div class="bx-ff-lbl">${lbl}</div><div class="bx-ff-vals"><span style="color:${hw ? 'var(--accent)' : 'var(--text-secondary)'}">${hv}${s}</span><span style="color:var(--border-strong)">·</span><span style="color:${aw ? 'var(--info)' : 'var(--text-secondary)'}">${av}${s}</span></div></div>`;
      }).join('')}
    </div>` : '';

  const renderTeamBox = (tName, rows, accentVar) => `
    <div style="margin-bottom:16px">
      <div class="team-inline" style="margin-bottom:8px;gap:8px">
        ${teamLogoHtml(tName, 22)}
        <h4 class="card-title" style="margin:0;color:${accentVar}">${tName}</h4>
      </div>
      <div class="table-wrap"><table class="pro-table">
        <thead><tr class="col-head">
          <th class="left">Jugador</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>Rob</th><th>Tap</th><th>Pér</th><th>2P</th><th>3P</th><th>TL</th><th>+/-</th><th>GmSc</th>
        </tr></thead>
        <tbody>${rows.map(r => {
          const po = pById[r[0]];
          const nm = (po && po.full_name) || lkPlayers[String(r[0])] || `#${r[0]}`;
          return `<tr class="clickable" onclick="closeGameBoxscoreModal(); openPlayerDrawer(${r[0]})">
            <td class="left"><span class="entity-name">${nm}</span></td>
            <td>${r[1]}</td><td><strong>${r[2]}</strong></td><td>${r[3]}</td><td>${r[4]}</td>
            <td>${r[5]}</td><td>${r[6]}</td><td>${r[7]}</td>
            <td>${r[8]}/${r[9]}</td><td>${r[10]}/${r[11]}</td><td>${r[12]}/${r[13]}</td>
            <td class="${r[14] >= 0 ? 'pos-txt' : 'neg-txt'}">${r[14] > 0 ? '+' : ''}${r[14]}</td>
            <td><strong>${r[15]}</strong></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>
    </div>`;

  document.getElementById('gameBoxscoreTitle').textContent = `Planilla del Partido · ${bx.d || ''}${bx.hff && bx.hff[5] ? ' · Pace ' + bx.hff[5] : ''}`;
  document.getElementById('gameBoxscoreBody').innerHTML = `
    <div class="bx-scoreboard">
      <div class="team-inline" style="justify-content:flex-end;text-align:right;cursor:pointer" onclick="closeGameBoxscoreModal(); openTeamProfile('${hName.replace(/'/g, "\\'")}')">
        <div><div style="font-weight:800;font-size:1rem;color:${hWin ? 'var(--accent)' : 'var(--text)'}">${hName}</div><div style="font-size:0.71rem;color:var(--text-muted)">Local</div></div>
        ${teamLogoHtml(hName, 40)}
      </div>
      <div style="text-align:center">
        <div class="bx-score-num"><span style="color:${hWin ? 'var(--pos)' : 'var(--text)'}">${bx.hs}</span> <span style="color:var(--text-muted);font-size:1.3rem">–</span> <span style="color:${!hWin ? 'var(--pos)' : 'var(--text)'}">${bx.as}</span></div>
        ${qHtml}
      </div>
      <div class="team-inline" style="cursor:pointer" onclick="closeGameBoxscoreModal(); openTeamProfile('${aName.replace(/'/g, "\\'")}')">
        ${teamLogoHtml(aName, 40)}
        <div><div style="font-weight:800;font-size:1rem;color:${!hWin ? 'var(--info)' : 'var(--text)'}">${aName}</div><div style="font-size:0.71rem;color:var(--text-muted)">Visitante</div></div>
      </div>
    </div>
    ${ffHtml}
    ${renderTeamBox(hName, bx.hb || [], 'var(--accent)')}
    ${renderTeamBox(aName, bx.ab || [], 'var(--info)')}
  `;
  document.getElementById('gameBoxscoreModal').classList.add('open');
}

function getPlayerGameLog(pid, dsRef) {
  const bxMap = (dsRef && dsRef.game_boxscores) || {};
  const lkTeams = (dsRef && dsRef.shots_lookups && dsRef.shots_lookups.teams) || {};
  const out = [];
  Object.entries(bxMap).forEach(([gid, bx]) => {
    const checkSide = (rows, isHome) => {
      const hit = (rows || []).find(r => r[0] === pid);
      if (!hit) return;
      const oppId = isHome ? bx.a : bx.h;
      const won = isHome ? (bx.hs > bx.as) : (bx.as > bx.hs);
      out.push({
        gid, iso: bx.iso || '', date: bx.d || '—', isHome, won,
        opp: lkTeams[String(oppId)] || `Equipo ${oppId}`,
        score: isHome ? `${bx.hs}-${bx.as}` : `${bx.as}-${bx.hs}`,
        min: hit[1], pts: hit[2], reb: hit[3], ast: hit[4], stl: hit[5], blk: hit[6], tov: hit[7],
        fg2: `${hit[8]}/${hit[9]}`, fg3: `${hit[10]}/${hit[11]}`, ft: `${hit[12]}/${hit[13]}`, pm: hit[14], gmsc: hit[15]
      });
    };
    checkSide(bx.hb, true);
    checkSide(bx.ab, false);
  });
  return out.sort((a, b) => b.iso.localeCompare(a.iso));
}

function switchDrawerTab(tab) {
  state.drawerTab = tab;
  document.querySelectorAll('#drawerBody .drawer-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === tab));
  document.querySelectorAll('#drawerBody .drawer-pane').forEach(p => p.classList.toggle('active', p.id === `dpane-${tab}`));
}

/* ========== SLIDE-OVER SCOUTING DOSSIER (FICHA DE JUGADOR CON TABS Y GAME LOG) ========== */
function openPlayerDrawer(pid) {
  let dsUsed = DATA;
  let p = (DATA.players_summary || []).find(x => x.player_id === pid);
  let pShots = (DATA.shots || []).filter(s => s.player_id === pid);
  if (!p && typeof DATASETS !== 'undefined') {
    for (const ds of Object.values(DATASETS)) {
      const found = (ds.players_summary || []).find(x => x.player_id === pid);
      if (found) {
        ensureShotsDecoded(ds);
        dsUsed = ds;
        p = found;
        pShots = (ds.shots || []).filter(s => s.player_id === pid);
        break;
      }
    }
  }
  if (!p) return;
  state.drawerPid = pid;
  const activeTab = state.drawerTab || 'profile';

  const bars = [
    { lbl: 'Anotación (Pts)', val: p.ppg, pct: getPlayerPct(p, 'ppg') },
    { lbl: 'Eficiencia (TS%)', val: p.avg_ts_pct + '%', pct: getPlayerPct(p, 'avg_ts_pct') },
    { lbl: 'Uso Ofensivo (USG%)', val: p.avg_usg_pct + '%', pct: getPlayerPct(p, 'avg_usg_pct') },
    { lbl: 'PPT Campo', val: p.avg_pptc, pct: getPlayerPct(p, 'avg_pptc') },
    { lbl: 'Creación (AST%)', val: p.avg_ast_pct + '%', pct: getPlayerPct(p, 'avg_ast_pct') },
    { lbl: 'Rebote / 40 min', val: p.reb_per_40, pct: getPlayerPct(p, 'reb_per_40') },
    { lbl: 'Game Score', val: p.game_score, pct: getPlayerPct(p, 'game_score') }
  ].map(b => {
    const col = pctColorHex(b.pct);
    return `<div class="savant-row">
      <span style="color:var(--text-secondary)">${b.lbl}</span>
      <div class="savant-track"><div class="savant-fill" style="width:${b.pct}%;background:${col}"></div><div class="savant-dot" style="left:${b.pct}%;background:${col}">${b.pct}</div></div>
      <strong style="text-align:right">${b.val}</strong>
    </div>`;
  }).join('');

  const sims = computeSimilarPlayers(p.player_id, true, true, 5, false);
  const glog = getPlayerGameLog(p.player_id, dsUsed);
  const glogChron = [...glog].reverse();
  let sparkHtml = '';
  if (glogChron.length >= 2) {
    const sw = 480, sh = 74, px = 14, py = 12;
    const vals = glogChron.map(g => g.gmsc);
    const mn = Math.min(0, ...vals), mx = Math.max(15, ...vals);
    const ptsStr = glogChron.map((g, i) => {
      const x = px + (i / Math.max(1, glogChron.length - 1)) * (sw - 2 * px);
      const y = sh - py - ((g.gmsc - mn) / Math.max(1, mx - mn)) * (sh - 2 * py);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const avgY = sh - py - (((p.game_score || 0) - mn) / Math.max(1, mx - mn)) * (sh - 2 * py);
    const dots = glogChron.map((g, i) => {
      const x = px + (i / Math.max(1, glogChron.length - 1)) * (sw - 2 * px);
      const y = sh - py - ((g.gmsc - mn) / Math.max(1, mx - mn)) * (sh - 2 * py);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${g.won ? '#047857' : '#be123c'}" stroke="#fff" stroke-width="1"><title>${g.date} vs ${g.opp}: ${g.pts} pts · ${g.reb} reb · ${g.ast} ast · GmSc ${g.gmsc}</title></circle>`;
    }).join('');
    sparkHtml = `
      <div style="background:var(--surface-elevated);border:1px solid var(--border);border-radius:9px;padding:10px 12px;margin-bottom:12px">
        <div style="display:flex;justify-content:space-between;font-size:0.71rem;color:var(--text-muted);margin-bottom:4px"><span>Evolución de Game Score (${glogChron.length} PJ)</span><span>Prom. ${f1(p.game_score)}</span></div>
        <svg viewBox="0 0 ${sw} ${sh}" style="width:100%;height:74px;display:block">
          <line x1="${px}" y1="${avgY.toFixed(1)}" x2="${sw - px}" y2="${avgY.toFixed(1)}" stroke="#d4d0c5" stroke-dasharray="3 3"/>
          <polyline fill="none" stroke="#b45309" stroke-width="2" points="${ptsStr}"/>
          ${dots}
        </svg>
      </div>`;
  }

  const glogTableHtml = glog.length ? `
    ${sparkHtml}
    <div class="table-wrap"><table class="pro-table" style="font-size:0.74rem">
      <thead><tr class="col-head"><th class="left">Fecha / Rival</th><th>Min</th><th>Pts</th><th>Reb</th><th>Ast</th><th>2P</th><th>3P</th><th>GmSc</th></tr></thead>
      <tbody>${glog.map(g => `
        <tr class="clickable" onclick="closePlayerDrawer(); openGameBoxscore('${String(g.gid).replace(/'/g, "\\'")}')" title="Clic para abrir el Boxscore completo">
          <td class="left"><span class="wl-badge ${g.won ? 'win' : 'loss'}" style="width:17px;height:17px;font-size:0.62rem;margin-right:5px">${g.won ? 'G' : 'P'}</span><strong>${g.opp.split('(')[0].trim().slice(0, 15)}</strong><span class="entity-sub">${g.date} · ${g.isHome ? 'L' : 'V'} (${g.score})</span></td>
          <td>${g.min}</td><td><strong>${g.pts}</strong></td><td>${g.reb}</td><td>${g.ast}</td><td>${g.fg2}</td><td>${g.fg3}</td><td><strong>${g.gmsc}</strong></td>
        </tr>`).join('')}
      </tbody>
    </table></div>
  ` : '<p class="card-desc">Sin registro partido a partido disponible para este jugador.</p>';

  document.getElementById('drawerBody').innerHTML = `
    <div class="drawer-head">
      <div class="team-inline" style="gap:12px">
        ${playerPhotoHtml(p, 52, true)}
        <div>
          <h2 style="margin:0;font-size:1.18rem">${p.full_name}</h2>
          <div class="team-inline" style="margin-top:4px;gap:6px;font-size:0.8rem;color:var(--text-secondary)">
            ${teamLogoHtml(p.team_name, 18)}
            <strong style="cursor:pointer" onclick="closePlayerDrawer(); openTeamProfile('${p.team_name.replace(/'/g, "\\'")}')">${p.team_name}</strong>
            <span>· ${p.position_group}${p.height_cm ? ` · <strong style="color:var(--text-primary)" title="${p.height_cm} cm">${fmtHeight(p.height_cm)}</strong>` : ''} · ${p.role_tier} (${p.gp} PJ · ${p.mpg}m)</span>
          </div>
          <div style="font-size:0.75rem;color:var(--accent);font-weight:700;margin-top:2px">${p.player_archetype}</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:flex-end">
        ${starBtnHtml(p)}
        <button class="btn-ghost-sm" onclick="copyCurrentShareLink()" title="Copiar enlace directo a esta ficha">Link</button>
        <button class="close-btn" onclick="closePlayerDrawer()">&times;</button>
      </div>
    </div>

    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:-8px 0 12px">
      <button class="btn-outline-sm" style="padding:4px 9px;font-size:0.72rem" onclick="closePlayerDrawer(); jumpToComparePlayer(${p.player_id})">⇄ Comparar</button>
      <button class="btn-outline-sm" style="padding:4px 9px;font-size:0.72rem" onclick="closePlayerDrawer(); jumpToFitWithPlayer(${p.player_id}, '${p.league_key || state.leagueKey || 'federal'}')">Simular Encaje</button>
      <button class="btn-outline-sm" style="padding:4px 9px;font-size:0.72rem" onclick="jumpToScoutingSimilar(${p.player_id})">Explorar Similares →</button>
    </div>

    <div class="drawer-tabs">
      <button class="drawer-tab ${activeTab === 'profile' ? 'active' : ''}" data-dtab="profile" onclick="switchDrawerTab('profile')">Perfil y Percentiles</button>
      <button class="drawer-tab ${activeTab === 'shots' ? 'active' : ''}" data-dtab="shots" onclick="switchDrawerTab('shots')">Mapa de Tiro (${pShots.length})</button>
      <button class="drawer-tab ${activeTab === 'gamelog' ? 'active' : ''}" data-dtab="gamelog" onclick="switchDrawerTab('gamelog')">Partido a Partido (${glog.length})</button>
      <button class="drawer-tab ${activeTab === 'similar' ? 'active' : ''}" data-dtab="similar" onclick="switchDrawerTab('similar')">Similares (${sims.length})</button>
    </div>

    <div id="dpane-profile" class="drawer-pane ${activeTab === 'profile' ? 'active' : ''}">
      <div class="kpi-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:8px">
        <div class="kpi-card" style="padding:10px"><div class="kpi-label">Pts</div><div class="kpi-value" style="font-size:1.3rem">${p.ppg}</div></div>
        <div class="kpi-card" style="padding:10px"><div class="kpi-label">Reb</div><div class="kpi-value" style="font-size:1.3rem">${p.rpg}</div></div>
        <div class="kpi-card" style="padding:10px"><div class="kpi-label">Ast</div><div class="kpi-value" style="font-size:1.3rem">${p.apg}</div></div>
        <div class="kpi-card" style="padding:10px"><div class="kpi-label">TS%</div><div class="kpi-value" style="font-size:1.3rem;color:var(--accent)">${p.avg_ts_pct}%</div></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:14px;font-size:0.74rem">
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">2P / PJ</div><div><strong>${f1(p.fg2_mpg ?? (p.gp ? p.fg2_m / p.gp : 0))}/${f1(p.fg2_apg ?? (p.gp ? p.fg2_a / p.gp : 0))}</strong> (${fp1(p.fg2_pct)})</div></div>
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">3P / PJ</div><div><strong>${f1(p.fg3_mpg ?? (p.gp ? p.fg3_m / p.gp : 0))}/${f1(p.fg3_apg ?? (p.gp ? p.fg3_a / p.gp : 0))}</strong> (${fp1(p.fg3_pct)})</div></div>
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">TL / PJ</div><div><strong>${f1(p.ft_apg ?? (p.gp ? p.ft_a / p.gp : 0))}</strong> (${fp1(p.ft_pct)})</div></div>
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">${mLabel('% 2P Asist.', 'Ast2Pct')}</div><div><strong>${fp1(p.assisted_fg2_pct)}</strong></div></div>
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">${mLabel('% 3P Asist.', 'Ast3Pct')}</div><div><strong>${fp1(p.assisted_fg3_pct)}</strong></div></div>
        <div class="kpi-card" style="padding:7px 9px"><div class="kpi-label">Pts / 40 min</div><div><strong>${f1(p.pts_40)}</strong> · Ast/40 ${f1(p.ast_40)}</div></div>
      </div>

      ${renderPlayerQualityStripHtml(p)}

      <div style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <h4 class="card-title" style="margin:0">Percentiles Individuales</h4>
          <div style="display:flex;gap:8px;font-size:0.72rem">
            <label style="cursor:pointer"><input type="checkbox" ${state.pctSamePos ? 'checked' : ''} onchange="togglePctScope('pos', ${p.player_id})"> Misma Pos.</label>
            <label style="cursor:pointer"><input type="checkbox" ${state.pctSameRole ? 'checked' : ''} onchange="togglePctScope('role', ${p.player_id})"> Mismo Rol</label>
          </div>
        </div>
        ${bars}
      </div>
    </div>

    <div id="dpane-shots" class="drawer-pane ${activeTab === 'shots' ? 'active' : ''}">
      <h4 class="card-title" style="margin-bottom:8px">Mapa de Tiros FIBA (${pShots.length} intentos · Clic para ampliar)</h4>
      <div class="svg-container">
        <svg id="drawerCourtSvg" class="fiba-court" style="max-width:360px;cursor:zoom-in" onclick="openCourtZoom('drawerCourtSvg')" viewBox="0 0 500 467"></svg>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">
        <div class="kpi-card" style="padding:9px 11px">
          <div class="kpi-label">Tiros de 2P / PJ (C / I)</div>
          <div class="kpi-value" style="font-size:1.15rem">${f1(p.fg2_mpg ?? (p.gp ? p.fg2_m / p.gp : 0))} / ${f1(p.fg2_apg ?? (p.gp ? p.fg2_a / p.gp : 0))} <span style="font-size:0.78rem;color:var(--accent)">${fp1(p.fg2_pct)}</span></div>
          <div class="kpi-sub">${p.fg2_m}/${p.fg2_a} en ${p.gp} PJ · ${fp1(p.assisted_fg2_pct)} asist.</div>
        </div>
        <div class="kpi-card" style="padding:9px 11px">
          <div class="kpi-label">Tiros de 3P / PJ (C / I)</div>
          <div class="kpi-value" style="font-size:1.15rem">${f1(p.fg3_mpg ?? (p.gp ? p.fg3_m / p.gp : 0))} / ${f1(p.fg3_apg ?? (p.gp ? p.fg3_a / p.gp : 0))} <span style="font-size:0.78rem;color:var(--info)">${fp1(p.fg3_pct)}</span></div>
          <div class="kpi-sub">${p.fg3_m}/${p.fg3_a} en ${p.gp} PJ · ${fp1(p.assisted_fg3_pct)} C&amp;S</div>
        </div>
      </div>
    </div>

    <div id="dpane-gamelog" class="drawer-pane ${activeTab === 'gamelog' ? 'active' : ''}">
      ${glogTableHtml}
    </div>

    <div id="dpane-similar" class="drawer-pane ${activeTab === 'similar' ? 'active' : ''}">
      <h4 class="card-title" style="margin-bottom:8px">Jugadores Similares (${p.position_group} · ${p.role_tier})</h4>
      ${sims.map(s => `
        <div class="insight-item" style="justify-content:space-between;cursor:pointer" onclick="openPlayerDrawer(${s.player_id})">
          <div class="team-inline" style="gap:7px">${teamLogoHtml(s.team_name, 20)}<div><strong>${s.full_name}</strong><span class="entity-sub">${s.team_name} · ${s.ppg} pts · ${s.avg_ts_pct}% TS</span></div></div>
          <span class="pct pct-5">${s.similarity_pct}%</span>
        </div>
      `).join('') || '<p class="card-desc">Sin similares bajo el filtro actual.</p>'}
    </div>
  `;

  window._drawerPlayerName = `${p.full_name} (${p.team_name})`;
  window._drawerZoneTableHtml = buildZoneTableHtml(pShots, Math.max(1, p.gp || 1), false, false);
  const dCourt = document.getElementById('drawerCourtSvg');
  renderFibaCourt(dCourt, pShots, 'BOTH', true);
  if (dCourt) {
    dCourt.querySelectorAll('.court-zone, .court-pill').forEach(el => {
      el.addEventListener('mouseenter', () => highlightCourtZone(el.dataset.zone));
      el.addEventListener('mouseleave', () => clearCourtZoneHighlight());
    });
  }
  bindTooltips(document.getElementById('drawerBody'));
  document.getElementById('playerDrawer').classList.add('open');
  syncUrlHash();
}
function closePlayerDrawer() {
  document.getElementById('playerDrawer').classList.remove('open');
  state.drawerPid = null;
  syncUrlHash();
}

/* ========== INICIALIZACIÓN DE CONTEXTO DE LIGA Y DROPDOWNS ========== */
function populateGlobalDropdowns() {
  const allTeams = [...(DATA.teams_summary || [])].sort((a, b) => a.team_name.localeCompare(b.team_name, 'es'));
  const filteredTeams = allTeams.filter(inZone);
  const allOpts = allTeams.map(t => `<option value="${t.team_name}">${t.team_name}</option>`).join('');
  const zoneOpts = filteredTeams.map(t => `<option value="${t.team_name}">${t.team_name}</option>`).join('');

  const jumpSel = document.getElementById('profileTeamJump');
  if (jumpSel) jumpSel.innerHTML = allOpts;

  const pTeam = document.getElementById('playerTeamSelect');
  if (pTeam) pTeam.innerHTML = '<option value="ALL">Todos los equipos</option>' + zoneOpts;

  const pPctTeam = document.getElementById('playerPctTeamFilter');
  if (pPctTeam) pPctTeam.innerHTML = '<option value="ALL">Todos los equipos</option>' + zoneOpts;

  const fitSel = document.getElementById('fitTeamSelect');
  if (fitSel) {
    fitSel.innerHTML = allOpts;
    const defFit = allTeams.find(t => t.team_name.toUpperCase().includes('EL TALAR'))?.team_name || allTeams[0]?.team_name || '';
    fitSel.value = defFit;
  }

  const cmpA = document.getElementById('cmpTeamA');
  const cmpB = document.getElementById('cmpTeamB');
  const preA = document.getElementById('preTeamA');
  const preB = document.getElementById('preTeamB');
  if (cmpA && cmpB) {
    cmpA.innerHTML = allOpts;
    cmpB.innerHTML = allOpts;
    const defA = allTeams.find(t => t.team_name.toUpperCase().includes('EL TALAR'))?.team_name || allTeams[0]?.team_name || '';
    const defB = allTeams.find(t => t.team_name !== defA)?.team_name || defA;
    cmpA.value = defA;
    cmpB.value = defB;
  }
  if (preA && preB) {
    preA.innerHTML = allOpts;
    preB.innerHTML = allOpts;
    const defA = allTeams.find(t => t.team_name.toUpperCase().includes('EL TALAR'))?.team_name || allTeams[0]?.team_name || '';
    const defB = allTeams.find(t => t.team_name !== defA)?.team_name || defA;
    preA.value = defA;
    preB.value = defB;
  }
}

function initLeagueContext() {
  const meta = DATA.meta || {};
  const chip = document.getElementById('statusChipText');
  if (chip) {
    const fresh = meta.last_game_date ? ` · Act. ${meta.last_game_date}` : (meta.last_updated ? ` · ${meta.last_updated}` : '');
    chip.textContent = `${meta.games_count} PJ · ${meta.teams_count} eq.${fresh}`;
    if (meta.last_updated) chip.parentElement?.setAttribute('title', `Última sincronización: ${meta.last_updated}`);
  }

  const zones = [...new Set((DATA.teams_summary || []).map(t => t.conference).filter(Boolean))].sort();
  const zSel = document.getElementById('globalZoneSelect');
  if (zSel) {
    zSel.innerHTML = `<option value="ALL">Todas las zonas (${zones.length})</option>` +
      zones.map(z => `<option value="${z}">Zona ${z}</option>`).join('');
    zSel.value = 'ALL';
  }

  populateGlobalDropdowns();
  populatePlayerPctSelect();

  const ps = DATA.players_summary || [];
  if (ps.length) {
    state.simTargetPid = ps[0].player_id;
    const simInp = document.getElementById('simSearchInput');
    if (simInp) simInp.value = `${ps[0].full_name} (${ps[0].team_name})`;
    state.cmpPlayerAPid = ps[0].player_id;
    state.cmpPlayerBPid = (ps[1] || ps[0]).player_id;
    const ca = document.getElementById('cmpPlayerAInput');
    const cb = document.getElementById('cmpPlayerBInput');
    if (ca) ca.value = `${ps[0].full_name} (${ps[0].team_name})`;
    if (cb) cb.value = `${(ps[1] || ps[0]).full_name} (${(ps[1] || ps[0]).team_name})`;
  }
}

document.addEventListener('click', e => {
  if (!e.target.closest('.ac-wrap')) {
    ['simSuggestions', 'cmpPlayerASugg', 'cmpPlayerBSugg', 'fitPlayerSugg'].forEach(id => {
      document.getElementById(id)?.classList.remove('open');
    });
  }
});

/* ========== MÓDULO A: MI SHORTLIST / CARPETA DE SEGUIMIENTO (localStorage) ========== */
const SHORTLIST_KEY = 'talar_analytics_shortlist_v1';
const SHORTLIST_API = '/api/shortlist';
let _shortlistSyncTimer = null;

function loadShortlist() {
  try {
    const raw = localStorage.getItem(SHORTLIST_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function pushShortlistToServer(arr, debounceMs = 0) {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
  const send = () => {
    fetch(SHORTLIST_API, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: arr }),
    }).catch(() => {});
  };
  if (_shortlistSyncTimer) {
    clearTimeout(_shortlistSyncTimer);
    _shortlistSyncTimer = null;
  }
  if (debounceMs > 0) {
    _shortlistSyncTimer = setTimeout(send, debounceMs);
  } else {
    send();
  }
}

function refreshStarButtonsFromStorage() {
  const keys = new Set(loadShortlist().map(x => x.key));
  document.querySelectorAll('.star-btn[data-star-key]').forEach(btn => {
    const on = keys.has(btn.getAttribute('data-star-key'));
    btn.classList.toggle('starred', on);
    btn.textContent = on ? '★' : '☆';
    btn.title = on ? 'Quitar de Mi Shortlist' : 'Guardar en Mi Shortlist';
  });
}

async function syncShortlistFromServer() {
  if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
  try {
    const res = await fetch(SHORTLIST_API, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    if (!Array.isArray(data?.items)) return;
    if (data.items.length > 0) {
      saveShortlist(data.items, { skipRemote: true });
      refreshStarButtonsFromStorage();
      const slWrap = document.getElementById('playersShortlistWrap');
      if (slWrap && slWrap.style.display !== 'none') renderShortlist();
    } else {
      const localItems = loadShortlist();
      if (localItems.length > 0) {
        pushShortlistToServer(localItems, 0);
      }
    }
  } catch (_) {}
}

function saveShortlist(arr, opts = {}) {
  try { localStorage.setItem(SHORTLIST_KEY, JSON.stringify(arr)); } catch (e) {}
  updateShortlistBadge();
  if (!opts.skipRemote) {
    pushShortlistToServer(arr, opts.debounceMs || 0);
  }
}

function shortlistItemKey(pid, leagueKey) {
  return `${leagueKey || state.leagueKey || 'federal'}:${pid}`;
}

function isStarred(pid, leagueKey) {
  const k = shortlistItemKey(pid, leagueKey);
  return loadShortlist().some(x => x.key === k);
}

function updateShortlistBadge() {
  const el = document.getElementById('shortlistTabCount');
  if (el) el.textContent = String(loadShortlist().length);
}

function starBtnHtml(p) {
  if (!p) return '';
  const lk = p.league_key || state.leagueKey || 'federal';
  const on = isStarred(p.player_id, lk);
  return `<button class="star-btn ${on ? 'starred' : ''}" data-star-key="${shortlistItemKey(p.player_id, lk)}" title="${on ? 'Quitar de Mi Shortlist' : 'Guardar en Mi Shortlist'}" onclick="event.stopPropagation(); toggleShortlist(${p.player_id}, '${lk}')">${on ? '★' : '☆'}</button>`;
}

function toggleShortlist(pid, leagueKey) {
  const lk = leagueKey || state.leagueKey || 'federal';
  const k = shortlistItemKey(pid, lk);
  let arr = loadShortlist();
  const exists = arr.some(x => x.key === k);
  if (exists) {
    arr = arr.filter(x => x.key !== k);
  } else {
    arr.unshift({ key: k, pid: Number(pid), leagueKey: lk, note: '', addedAt: new Date().toISOString().slice(0, 10) });
  }
  saveShortlist(arr);

  // Sincronizar todos los botones estrella visibles en pantalla
  document.querySelectorAll(`.star-btn[data-star-key="${k}"]`).forEach(btn => {
    const nowOn = !exists;
    btn.classList.toggle('starred', nowOn);
    btn.textContent = nowOn ? '★' : '☆';
    btn.title = nowOn ? 'Quitar de Mi Shortlist' : 'Guardar en Mi Shortlist';
  });
  const slWrap = document.getElementById('playersShortlistWrap');
  if (slWrap && slWrap.style.display !== 'none') renderShortlist();
}

function setShortlistNote(key, val) {
  const arr = loadShortlist();
  const item = arr.find(x => x.key === key);
  if (item) {
    item.note = val;
    saveShortlist(arr, { debounceMs: 450 });
  }
}

function clearShortlist() {
  if (!loadShortlist().length) return;
  saveShortlist([]);
  document.querySelectorAll('.star-btn.starred').forEach(btn => {
    btn.classList.remove('starred');
    btn.textContent = '☆';
  });
  renderShortlist();
}

function resolveShortlistPlayers() {
  const arr = loadShortlist();
  return arr.map(item => {
    const ds = (typeof DATASETS !== 'undefined' && DATASETS[item.leagueKey]) || DATA;
    const p = (ds.players_summary || []).find(x => x.player_id === item.pid) || findPlayerAnyLeague(item.pid).player;
    return p ? { ...item, player: p } : null;
  }).filter(Boolean);
}

function exportShortlistCsv() {
  const items = resolveShortlistPlayers();
  if (!items.length) return;
  const headers = ['Jugador', 'Club', 'Liga', 'Pos', 'Rol', 'PJ', 'Min', 'Pts', 'Reb', 'Ast', 'TS%', 'USG%', 'AST%', '3PAr%', 'TOV%', 'STOCKS', 'GmSc', 'GmSc vs Top25%', 'Notas'];
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(';'),
    ...items.map(({ player: p, note }) => [
      p.full_name, p.team_name, p.league || '', p.position_group, p.role_tier,
      p.gp, p.mpg, p.ppg, p.rpg, p.apg, p.avg_ts_pct, p.avg_usg_pct, p.avg_ast_pct,
      p.fg3_rate, p.avg_tov_pct, p.stocks, p.game_score,
      p.q_splits?.top?.gmsc ?? '', note || ''
    ].map(esc).join(';'))
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `talar_analytics_shortlist_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function renderShortlist() {
  const box = document.getElementById('shortlistContainer');
  if (!box) return;
  const rawList = loadShortlist();
  const missingLeagues = [...new Set(rawList.map(it => it.leagueKey).filter(k => k && !DATASETS[k] && getManifestKeys().includes(k)))];
  if (missingLeagues.length) {
    showDataLoading('Cargando datos de tu Shortlist…');
    Promise.all(missingLeagues.map(k => ensureLeagueLoaded(k, false)))
      .finally(() => {
        hideDataLoading();
        renderShortlist();
      });
    return;
  }
  const items = resolveShortlistPlayers();
  if (!items.length) {
    box.innerHTML = `<div class="upcoming-empty" style="padding:36px 20px">
      <div style="font-size:1.5rem;margin-bottom:6px;color:var(--accent-bright)">☆</div>
      <div style="font-weight:700;color:var(--text);margin-bottom:4px">Tu Shortlist está vacía</div>
      <div style="font-size:0.8rem">Hacé clic en la estrella <strong>☆</strong> en cualquier jugador (desde <em>Todos los Jugadores</em>, <em>Jugadores Similares</em> o la ficha de un jugador) para sumarlo a tu carpeta de seguimiento.</div>
    </div>`;
    return;
  }

  const rows = items.map(({ key, player: p, note }) => {
    const topG = p.q_splits?.top?.gmsc;
    const safeKey = key.replace(/'/g, "\\'");
    const safeNote = String(note || '').replace(/"/g, '&quot;');
    return `
      <tr class="clickable" onclick="openPlayerDrawer(${p.player_id})">
        <td class="left"><div class="team-inline">${starBtnHtml(p)} ${playerPhotoHtml(p, 26, true)} ${teamLogoHtml(p.team_name, 20)}<div><span class="entity-name">${p.full_name}</span><span class="entity-sub">${p.team_name} · ${p.league || ''}</span></div></div></td>
        <td class="center"><span class="role-pill">${p.position_group}</span></td>
        <td class="center"><span class="role-pill role-${p.role_tier}">${p.role_tier}</span></td>
        <td>${p.mpg}</td>
        <td><strong>${p.ppg}</strong></td>
        <td>${p.rpg}</td>
        <td>${p.apg}</td>
        <td>${pctPill(p.avg_ts_pct + '%', p.avg_ts_pct_pct)}</td>
        <td>${p.avg_usg_pct}%</td>
        <td><strong>${p.game_score}</strong></td>
        <td>${topG !== null && topG !== undefined ? `<strong>${topG}</strong>` : '—'}</td>
        <td class="left" onclick="event.stopPropagation()">
          <input class="sl-note-input" type="text" value="${safeNote}" placeholder="Agregar nota de scouting..." oninput="setShortlistNote('${safeKey}', this.value)" />
        </td>
        <td class="center" onclick="event.stopPropagation()">
          <button class="btn-outline-sm" style="padding:3px 8px;font-size:0.7rem" onclick="jumpToFitWithPlayer(${p.player_id}, '${p.league_key || state.leagueKey}')">Encaje →</button>
        </td>
      </tr>
    `;
  }).join('');

  box.innerHTML = `
    <div class="table-wrap"><table class="pro-table">
      <thead><tr class="col-head">
        <th class="left">Jugador y Club</th><th class="center">Pos</th><th class="center">Rol</th>
        <th>${mLabel('Min', 'Min')}</th><th>${mLabel('Pts', 'PPG')}</th><th>${mLabel('Reb', 'RPG')}</th><th>${mLabel('Ast', 'APG')}</th>
        <th>${mLabel('TS%', 'TS')}</th><th>${mLabel('USG%', 'USG')}</th><th>${mLabel('GmSc', 'GmSc')}</th><th>vs Top 25%</th>
        <th class="left">Notas Propias</th><th class="center">Simulador</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
  `;
  bindTooltips(box);
}

/* ========== MÓDULO B: PRUEBA DE CALIDAD (VS RIVALES TOP 25%, LOCAL/VISIT. Y ÚLTIMOS 5) ========== */
function renderPlayerQualityStripHtml(p) {
  const q = p && p.q_splits;
  if (!q) return '';
  const fmt = (v, s = '') => (v === null || v === undefined) ? '—' : `${v}${s}`;
  const dTop = q.delta_top_gmsc;
  const dCls = dTop === null || dTop === undefined ? '' : (dTop >= 0 ? 'pos-txt' : 'neg-txt');
  const dTxt = dTop === null || dTop === undefined ? '' : ` (<span class="${dCls}">${dTop > 0 ? '+' : ''}${dTop}</span>)`;
  const tr = q.trend_gmsc;
  const trCls = tr === null || tr === undefined ? '' : (tr >= 0 ? 'pos-txt' : 'neg-txt');
  const trTxt = tr === null || tr === undefined ? '' : ` (<span class="${trCls}">${tr > 0 ? '+' : ''}${tr}</span>)`;

  return `
    <div class="q-mini-strip">
      <div class="q-mini-box">
        <div class="q-mini-title">vs. Rivales Top 25% (${q.top?.gp || 0} PJ)</div>
        <div class="q-mini-vals">
          GmSc <strong>${fmt(q.top?.gmsc)}</strong>${dTxt}<br>
          <span style="font-size:0.74rem;color:var(--text-secondary)">${fmt(q.top?.ppg)} pts · ${fmt(q.top?.ts, '%')} TS (Resto: ${fmt(q.rest?.gmsc)} GmSc)</span>
        </div>
      </div>
      <div class="q-mini-box">
        <div class="q-mini-title">Local vs. Visitante</div>
        <div class="q-mini-vals">
          Local: <strong>${fmt(q.home?.gmsc)}</strong> GmSc <span style="font-size:0.72rem;color:var(--text-muted)">(${q.home?.gp || 0} PJ)</span><br>
          <span style="font-size:0.74rem;color:var(--text-secondary)">Visit.: <strong>${fmt(q.away?.gmsc)}</strong> GmSc (${fmt(q.away?.ppg)} pts · ${q.away?.gp || 0} PJ)</span>
        </div>
      </div>
      <div class="q-mini-box">
        <div class="q-mini-title">Últimos 5 Partidos (${q.last5?.gp || 0} PJ)</div>
        <div class="q-mini-vals">
          GmSc <strong>${fmt(q.last5?.gmsc)}</strong>${trTxt}<br>
          <span style="font-size:0.74rem;color:var(--text-secondary)">${fmt(q.last5?.ppg)} pts · ${fmt(q.last5?.ts, '%')} TS</span>
        </div>
      </div>
    </div>
  `;
}

/* ========== MÓDULO C: SIMULADOR DE ENCAJE EN UN EQUIPO (FIT ANALYZER v2) ========== */
const _fitLeagueIndexCache = {};

function _pctFromSorted(sortedArr, val, higherBetter = true) {
  const n = sortedArr.length;
  if (n <= 1) return 50;
  let lo = 0, hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedArr[mid] < val) lo = mid + 1;
    else hi = mid;
  }
  const below = lo;
  const rankFrac = higherBetter ? (below / n) : (1 - below / n);
  return Math.max(1, Math.min(99, Math.round(rankFrac * 100)));
}

function getLeagueFitIndex(ds, leagueKey) {
  const lk = leagueKey || (ds && ds.meta && ds.meta.league_key) || state.leagueKey || 'default';
  if (_fitLeagueIndexCache[lk]) return _fitLeagueIndexCache[lk];
  ensureShotsDecoded(ds);
  const ps = (ds && ds.players_summary) || [];
  const active = ps.filter(p => p.mpg >= 8 && p.gp >= 3);
  const pool = active.length >= 10 ? active : ps;

  const fields = ['avg_ppt3', 'fg3_pct', 'fg3_rate', 'avg_ts_pct', 'avg_ast_pct', 'avg_tov_pct', 'ftr', 'avg_orb_pct', 'avg_drb_pct', 'stocks', 'stl_40', 'blk_40', 'on_net', 'on_drtg', 'game_score', 'reb_per_40'];
  const allSorted = {};
  const posSorted = { Base: {}, Exterior: {}, Interior: {} };
  fields.forEach(f => {
    const validVal = v => v !== null && v !== undefined && !Number.isNaN(Number(v)) && (f !== 'on_drtg' || Number(v) >= 40);
    allSorted[f] = pool.map(x => x[f]).filter(validVal).map(Number).sort((a, b) => a - b);
    ['Base', 'Exterior', 'Interior'].forEach(pos => {
      posSorted[pos][f] = pool.filter(x => x.position_group === pos).map(x => x[f]).filter(validVal).map(Number).sort((a, b) => a - b);
    });
  });

  // Promedios de acierto por zona de ESTA liga (corrige sesgo cross-league en zonas frías)
  const zoneTot = {};
  ((ds && ds.shots) || []).forEach(s => {
    const fam = s.shot_family;
    if (!fam) return;
    if (!zoneTot[fam]) zoneTot[fam] = { att: 0, made: 0 };
    zoneTot[fam].att++;
    if (s.made) zoneTot[fam].made++;
  });
  const zoneFg = {};
  Object.entries(zoneTot).forEach(([fam, z]) => {
    zoneFg[fam] = z.att ? (z.made / z.att) * 100 : 40;
  });

  // Mapa rápido de tiros por player_id en esta liga (para puntuar zonas frías en O(1))
  const shotsByPid = {};
  ((ds && ds.shots) || []).forEach(s => {
    if (!s.player_id || !s.shot_family) return;
    if (!shotsByPid[s.player_id]) shotsByPid[s.player_id] = {};
    const m = shotsByPid[s.player_id];
    if (!m[s.shot_family]) m[s.shot_family] = { att: 0, made: 0 };
    m[s.shot_family].att++;
    if (s.made) m[s.shot_family].made++;
  });

  // Promedio de producción posicional en la liga (para detectar huecos del plantel destino)
  const posBench = {};
  ['Base', 'Exterior', 'Interior'].forEach(pos => {
    const sub = pool.filter(x => x.position_group === pos);
    const wSum = sub.reduce((a, x) => a + (x.tot_min || x.mpg || 1), 0) || 1;
    const wAvg = col => sub.reduce((a, x) => a + Number(x[col] || 0) * (x.tot_min || x.mpg || 1), 0) / wSum;
    const hts = sub.map(x => x.height_cm).filter(Boolean);
    posBench[pos] = {
      gmsc: wAvg('game_score'),
      ts: wAvg('avg_ts_pct'),
      net: wAvg('on_net'),
      avgHeight: hts.length ? (hts.reduce((a, b) => a + b, 0) / hts.length) : null
    };
  });

  const idx = { allSorted, posSorted, zoneFg, shotsByPid, posBench };
  _fitLeagueIndexCache[lk] = idx;
  return idx;
}

const POS_FIT_DIM_WEIGHTS = {
  Base:     { spacing: 1.15, eff: 1.10, creation: 1.45, ballsec: 1.35, ftr: 0.90, orb: 0.25, drb: 0.45, perimDef: 1.20, rimDef: 0.20 },
  Exterior: { spacing: 1.35, eff: 1.15, creation: 0.80, ballsec: 1.00, ftr: 1.00, orb: 0.65, drb: 0.85, perimDef: 1.20, rimDef: 0.55 },
  Interior: { spacing: 0.50, eff: 1.25, creation: 0.35, ballsec: 0.80, ftr: 1.15, orb: 1.45, drb: 1.45, perimDef: 0.65, rimDef: 1.45 }
};

function buildFitTeamContext(teamObj) {
  const allTeams = DATA.teams_summary || [];
  const destLgKey = state.leagueKey || (DATA.meta && DATA.meta.league_key) || 'federal';
  const destIdx = getLeagueFitIndex(DATA, destLgKey);
  const teamPctOf = (field, high) => computeRankInfo(allTeams, teamObj, field, high).pct;

  const teamPcts = {
    fg3_pct: teamPctOf('fg3_pct', true),
    ts_pct: teamPctOf('ts_pct', true),
    ast_fg_pct: teamPctOf('ast_fg_pct', true),
    tov_pct: teamPctOf('tov_pct', false),
    ftr: teamPctOf('ftr', true),
    orb_pct: teamPctOf('orb_pct', true),
    drb_pct: teamPctOf('drb_pct', true),
    opp_tov_pct: teamPctOf('opp_tov_pct', true),
    opp_efg_pct: teamPctOf('opp_efg_pct', false)
  };

  // Zonas frías reales del equipo destino
  const teamShots = (DATA.shots || []).filter(s => s.team_name === teamObj.team_name);
  const tzMap = {};
  teamShots.forEach(s => {
    if (!s.shot_family) return;
    if (!tzMap[s.shot_family]) tzMap[s.shot_family] = { att: 0, made: 0 };
    tzMap[s.shot_family].att++;
    if (s.made) tzMap[s.shot_family].made++;
  });
  const coldZones = Object.entries(tzMap).map(([fam, z]) => {
    const fg = z.att ? (z.made / z.att) * 100 : 0;
    const lg = destIdx.zoneFg[fam] ?? fg;
    return { fam, att: z.att, fg, diff: fg - lg };
  }).filter(z => z.att >= 10 && z.diff <= -1.5).sort((a, b) => a.diff - b.diff).slice(0, 3);

  // Análisis del plantel actual por posición
  const destRoster = (DATA.players_summary || []).filter(p => p.team_name === teamObj.team_name && p.mpg >= 8);
  const creatorLoad = destRoster.filter(p => p.mpg >= 14 && (p.avg_usg_pct || 0) >= 21 && (p.avg_ast_pct || 0) >= 16).length;
  const posHealth = {};
  ['Base', 'Exterior', 'Interior'].forEach(pos => {
    const sub = destRoster.filter(p => p.position_group === pos);
    const wSum = sub.reduce((a, x) => a + (x.tot_min || x.mpg || 1), 0);
    const gmsc = wSum ? sub.reduce((a, x) => a + Number(x.game_score || 0) * (x.tot_min || x.mpg || 1), 0) / wSum : 0;
    const ts = wSum ? sub.reduce((a, x) => a + Number(x.avg_ts_pct || 0) * (x.tot_min || x.mpg || 1), 0) / wSum : 0;
    const hts = sub.map(x => x.height_cm).filter(Boolean);
    const avgHt = hts.length ? (hts.reduce((a, b) => a + b, 0) / hts.length) : null;
    const bench = destIdx.posBench[pos] || { gmsc: 7, ts: 52 };
    const starters = sub.filter(p => p.mpg >= 18).length;
    const depthLow = pos === 'Base' ? (sub.length < 2 || starters < 1) : (sub.length < 3 || starters < 2);
    // Score de necesidad posicional (0..100, mayor = mayor hueco en esa posición)
    const gmscGap = (bench.gmsc - gmsc) * 8.5;
    const tsGap = (bench.ts - ts) * 1.4;
    const needScore = Math.max(15, Math.min(96, Math.round(52 + gmscGap + tsGap + (depthLow ? 14 : 0))));
    const tag = needScore >= 68 ? 'Hueco prioritario' : needScore >= 46 ? 'Equilibrado' : 'Cubierto';
    const cls = needScore >= 68 ? 'warn' : needScore >= 46 ? 'neutral' : 'cover';
    posHealth[pos] = { count: sub.length, starters, gmsc, ts, avgHt, needScore, tag, cls };
  });

  // Momentos de superposición sobre el plantel destino + liga
  const overlapCols = ['avg_usg_pct', 'avg_ast_pct', 'avg_ts_pct', 'fg3_rate', 'reb_per_40', 'shot_freq_rim', 'shot_freq_c3', 'shot_freq_perim'];
  const oMom = getLeagueStatMoments(DATA, destLgKey, overlapCols);

  return { teamObj, destLgKey, destIdx, teamPcts, coldZones, destRoster, creatorLoad, posHealth, overlapCols, oMom };
}

function jumpToFitWithPlayer(pid, leagueKey) {
  state.fitCandidatePid = Number(pid);
  state.fitCandidateLeague = leagueKey || state.leagueKey;
  switchMainView('scouting');
  switchPlayersSubTab('fit');
}

function onFitTeamChange() {
  state.fitSwapPid = null;
  renderFitAnalyzer();
}

function onFitSwapChange() {
  const val = document.getElementById('fitSwapSelect')?.value || '';
  state.fitSwapPid = val ? Number(val) : null;
  renderFitAnalyzer();
}

function setFitRecFilter(kind, val) {
  if (kind === 'pos') state.fitRecPos = val;
  else if (kind === 'league') state.fitRecLeague = val;
  else if (kind === 'role') state.fitRecRole = val;
  renderFitAnalyzer();
}

function getFitCandidatePool() {
  const cross = document.getElementById('fitCrossLeague')?.checked ?? true;
  if (cross && typeof DATASETS !== 'undefined') {
    return Object.values(DATASETS).flatMap(ds => ds.players_summary || []);
  }
  return DATA.players_summary || [];
}

function onFitCandidateInput(openList = true) {
  const input = document.getElementById('fitPlayerInput');
  const box = document.getElementById('fitPlayerSugg');
  if (!input || !box) return;
  if (!openList) { box.classList.remove('open'); return; }
  const cross = document.getElementById('fitCrossLeague')?.checked ?? true;
  if (cross && getMissingLeagueKeys().length) {
    ensureAllLeaguesLoaded('Cargando las 4 ligas para Encaje en Plantel…').then(() => onFitCandidateInput(true));
    return;
  }
  const q = normText(input.value.trim());
  const teamDest = document.getElementById('fitTeamSelect')?.value || '';
  const matches = getFitCandidatePool()
    .filter(p => !(p.team_name === teamDest && (p.league_key || state.leagueKey) === state.leagueKey) && (!q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q)))
    .slice(0, 12);

  box.innerHTML = matches.length ? matches.map(p => `
    <div class="ac-item" onmousedown="selectFitCandidate(${p.player_id}, '${p.league_key || state.leagueKey}')">
      <div class="team-inline" style="gap:7px">${teamLogoHtml(p.team_name, 18)}<div><strong>${p.full_name}</strong><span class="entity-sub">${p.team_name} · ${_LEAGUE_SHORT_NAMES[p.league_key] || p.league || ''}</span></div></div>
      <div style="display:flex;gap:4px"><span class="role-pill">${p.position_group}</span>${p.height_cm ? `<span class="role-pill">${fmtHeight(p.height_cm)}</span>` : ''}<span class="role-pill role-${p.role_tier}">${p.role_tier}</span></div>
    </div>
  `).join('') : '<div class="ac-item" style="color:var(--text-muted)">Sin coincidencias</div>';
  box.classList.add('open');
}

function selectFitCandidate(pid, leagueKey) {
  state.fitCandidatePid = Number(pid);
  state.fitCandidateLeague = leagueKey || state.leagueKey;
  const ds = (leagueKey && typeof DATASETS !== 'undefined' && DATASETS[leagueKey]) || null;
  const found = (ds && (ds.players_summary || []).find(x => x.player_id === Number(pid))) || findPlayerAnyLeague(pid).player;
  const inp = document.getElementById('fitPlayerInput');
  if (inp && found) inp.value = `${found.full_name} (${found.team_name})`;
  document.getElementById('fitPlayerSugg')?.classList.remove('open');
  renderFitAnalyzer();
}

function computeFitForPair(teamObj, playerObj, playerDs, teamCtx = null, swapPlayer = null) {
  const ctx = teamCtx || buildFitTeamContext(teamObj);
  const pLgKey = playerObj.league_key || (playerDs && playerDs.meta && playerDs.meta.league_key) || state.leagueKey;
  const pIdx = getLeagueFitIndex(playerDs || DATA, pLgKey);
  const pos = playerObj.position_group || 'Exterior';
  const posW = POS_FIT_DIM_WEIGHTS[pos] || POS_FIT_DIM_WEIGHTS.Exterior;

  // Percentil justo: 60% dentro de su propia posición + 40% liga completa (no castiga al Base por ORB ni al 5 por AST)
  const pPctOf = (field, high) => {
    const raw = playerObj[field];
    if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return 50;
    const v = Number(raw);
    if (field === 'on_drtg' && v < 40) return 50;
    const pArr = (pIdx.posSorted[pos] && pIdx.posSorted[pos][field]) || [];
    const aArr = pIdx.allSorted[field] || [];
    const posP = pArr.length >= 5 ? _pctFromSorted(pArr, v, high) : _pctFromSorted(aArr, v, high);
    const allP = _pctFromSorted(aArr, v, high);
    return Math.round(0.60 * posP + 0.40 * allP);
  };

  const tP = ctx.teamPcts;
  const dims = [
    { id: 'spacing',  name: 'Espaciado Exterior (3P)',  tLbl: '3P%',      tVal: `${teamObj.fg3_pct ?? 0}%`,     tPct: tP.fg3_pct,     pLbl: 'PPT 3',  pVal: `${playerObj.avg_ppt3} (${playerObj.fg3_pct ?? 0}%)`, pPct: Math.round(0.65 * pPctOf('avg_ppt3', true) + 0.35 * pPctOf('fg3_rate', true)) },
    { id: 'eff',      name: 'Eficiencia de Anotación',  tLbl: 'TS%',      tVal: `${teamObj.ts_pct}%`,           tPct: tP.ts_pct,      pLbl: 'TS%',    pVal: `${playerObj.avg_ts_pct}%`,                           pPct: pPctOf('avg_ts_pct', true) },
    { id: 'creation', name: 'Creación y Fluidez',       tLbl: '% Asist.', tVal: `${teamObj.ast_fg_pct}%`,       tPct: tP.ast_fg_pct,  pLbl: 'AST%',   pVal: `${playerObj.avg_ast_pct}%`,                          pPct: pPctOf('avg_ast_pct', true) },
    { id: 'ballsec',  name: 'Cuidado del Balón',        tLbl: 'TOV%',     tVal: `${teamObj.tov_pct}%`,          tPct: tP.tov_pct,     pLbl: 'TOV%',   pVal: `${playerObj.avg_tov_pct ?? 0}%`,                     pPct: pPctOf('avg_tov_pct', false) },
    { id: 'ftr',      name: 'Agresividad al Aro / TL',  tLbl: 'FTr',      tVal: `${teamObj.ftr}`,               tPct: tP.ftr,         pLbl: 'FTr',    pVal: `${playerObj.ftr}`,                                   pPct: pPctOf('ftr', true) },
    { id: 'orb',      name: 'Rebote Ofensivo',          tLbl: 'ORB%',     tVal: `${teamObj.orb_pct}%`,          tPct: tP.orb_pct,     pLbl: 'ORB%',   pVal: `${playerObj.avg_orb_pct ?? 0}%`,                     pPct: pPctOf('avg_orb_pct', true) },
    { id: 'drb',      name: 'Rebote Defensivo',         tLbl: 'DRB%',     tVal: `${teamObj.drb_pct}%`,          tPct: tP.drb_pct,     pLbl: 'DRB%',   pVal: `${playerObj.avg_drb_pct ?? 0}%`,                     pPct: pPctOf('avg_drb_pct', true) },
    { id: 'perimDef', name: 'Disrupción Perimetral',    tLbl: 'Opp TOV%', tVal: `${teamObj.opp_tov_pct ?? '—'}%`,tPct: tP.opp_tov_pct, pLbl: 'Rob/40', pVal: `${f1(playerObj.stl_40)} (${playerObj.stocks} st)`,   pPct: Math.round(0.65 * pPctOf('stl_40', true) + 0.35 * pPctOf('stocks', true)) },
    { id: 'rimDef',   name: 'Defensa / Protección Aro', tLbl: 'Opp eFG%', tVal: `${teamObj.opp_efg_pct ?? '—'}%`,tPct: tP.opp_efg_pct, pLbl: 'Tap/40', pVal: `${f1(playerObj.blk_40)} · DRtg ${f1(playerObj.on_drtg)}`, pPct: Math.round(0.55 * pPctOf('blk_40', true) + 0.45 * pPctOf('on_drtg', false)) }
  ];

  // PILAR 1 (40%): Cobertura de déficits ponderada por necesidad continua e incumbencia posicional
  let defSum = 0, defW = 0, deficitsCovered = 0;
  dims.forEach(d => {
    const relW = posW[d.id] ?? 1.0;
    const needW = (0.45 + 1.85 * Math.pow(Math.max(0, 100 - d.tPct) / 100, 1.35)) * relW;
    let status = 'neutral', statusLbl = 'Neutral';
    if (relW < 0.45) {
      status = 'neutral'; statusLbl = 'Rol secundario';
    } else if (d.tPct < 45 && d.pPct >= 62) {
      status = 'cover'; statusLbl = 'Cubre déficit'; deficitsCovered++;
    } else if (d.tPct >= 45 && d.pPct >= 70) {
      status = 'boost'; statusLbl = 'Potencia fortaleza';
    } else if (d.tPct < 45 && d.pPct < 40) {
      status = 'warn'; statusLbl = 'No resuelve déficit';
    }
    d.relW = relW;
    d.status = status;
    d.statusLbl = statusLbl;
    defSum += d.pPct * needW;
    defW += needW;
  });
  const deficitScore = Math.round(defSum / Math.max(0.01, defW));

  // PILAR 2 (25%): Necesidad posicional + Complemento de uso / juego sin balón (o Upgrade en modo Swap)
  const pHealth = ctx.posHealth[pos] || { needScore: 55, avgHt: null };
  let posUseScore = pHealth.needScore;
  let usageNote = '';
  const ast3 = playerObj.assisted_fg3_pct;
  const ast2 = playerObj.assisted_fg2_pct;
  const usg = Number(playerObj.avg_usg_pct || 18);
  const astPct = Number(playerObj.avg_ast_pct || 10);

  if (swapPlayer) {
    // En modo reemplazo: premiar cuánto mejora el candidato sobre el jugador saliente
    const dGmsc = (Number(playerObj.game_score || 0) - Number(swapPlayer.game_score || 0)) * 5.2;
    const dTs = (Number(playerObj.avg_ts_pct || 50) - Number(swapPlayer.avg_ts_pct || 50)) * 1.4;
    const samePosBonus = swapPlayer.position_group === pos ? 10 : -8;
    posUseScore = Math.max(15, Math.min(98, Math.round(62 + dGmsc + dTs + samePosBonus)));
    usageNote = swapPlayer.position_group === pos
      ? `Reemplazo directo de ${swapPlayer.full_name} (${pos}): ${dGmsc >= 0 ? 'eleva' : 'reduce'} producción neta.`
      : `Cambio de perfil posicional: sale ${swapPlayer.position_group} (${swapPlayer.full_name}) y entra ${pos}.`;
  } else {
    const isOffBall = ((ast3 !== null && ast3 !== undefined && ast3 >= 62) || (ast2 !== null && ast2 !== undefined && ast2 >= 58)) && usg <= 22.5;
    const isBallDom = usg >= 24.5 && (ast3 === null || ast3 === undefined || ast3 < 52);
    if (ctx.creatorLoad >= 2 && isOffBall) {
      posUseScore += 12;
      usageNote = `Excelente complemento sin balón (${ast3 != null ? Math.round(ast3) + '% 3P asist.' : 'finalizador'}): potencia a los ${ctx.creatorLoad} creadores ya existentes.`;
    } else if (tP.ast_fg_pct < 45 && astPct >= 18) {
      posUseScore += 11;
      usageNote = `Aporta generación sobre el drible (AST% ${astPct}%) para un ataque con baja fluidez de pase.`;
    } else if (ctx.creatorLoad >= 2 && isBallDom) {
      posUseScore -= 13;
      usageNote = `Alerta de choque de uso: ${teamObj.team_name} ya tiene ${ctx.creatorLoad} generadores de alto USG% y el candidato demanda ${usg}% USG%.`;
    } else {
      usageNote = `Balance de uso manejable (USG% ${usg}% · ${ast3 != null ? Math.round(ast3) + '% 3P C&S' : 'rol equilibrado'}).`;
    }
    posUseScore = Math.max(15, Math.min(98, Math.round(posUseScore)));
  }

  // PILAR 3 (15%): Sinergia de Zonas Frías (comparando al candidato contra SU PROPIA liga)
  const candZonesRaw = pIdx.shotsByPid[playerObj.player_id] || {};
  const candZoneMap = {};
  Object.entries(candZonesRaw).forEach(([fam, z]) => {
    const fg = z.att ? (z.made / z.att) * 100 : 0;
    const lg = pIdx.zoneFg[fam] ?? fg;
    candZoneMap[fam] = { fam, att: z.att, fg, diff: fg - lg };
  });
  let zoneScore = 58;
  let coldZonesHelped = 0;
  if (ctx.coldZones.length) {
    let zAcc = 0, zCnt = 0;
    ctx.coldZones.forEach(tz => {
      const cz = candZoneMap[tz.fam];
      if (cz && cz.att >= 4) {
        const zP = Math.max(15, Math.min(98, Math.round(56 + cz.diff * 3.4)));
        if (cz.diff >= 2.0) coldZonesHelped++;
        zAcc += zP;
        zCnt++;
      } else {
        zAcc += 46;
        zCnt++;
      }
    });
    zoneScore = Math.round(zAcc / Math.max(1, zCnt));
  }

  // Superposición real con el plantel destino (excluyendo al jugador saliente en modo Swap)
  const overlaps = ctx.destRoster
    .filter(rp => !swapPlayer || rp.player_id !== swapPlayer.player_id)
    .map(rp => {
      const sq = ctx.overlapCols.reduce((acc, c) => {
        const std = (ctx.oMom[c] && ctx.oMom[c].std) || 1;
        return acc + (((Number(rp[c] || 0) - Number(playerObj[c] || 0)) / std) ** 2);
      }, 0) / ctx.overlapCols.length;
      const sim = Number((Math.exp(-0.46 * Math.sqrt(sq)) * 100).toFixed(0));
      return { ...rp, overlap_pct: sim, samePos: rp.position_group === pos };
    })
    .sort((a, b) => (b.samePos - a.samePos) || (b.overlap_pct - a.overlap_pct));

  // PILAR 4 (20%): Impacto Neto, Ritmo, Altura y Penalización por Redundancia
  const gmscPct = pPctOf('game_score', true);
  const netPct = pPctOf('on_net', true);
  let impactScore = Math.round(0.55 * gmscPct + 0.45 * netPct);
  const paceDiff = Math.abs((playerObj.team_pace || 72) - (teamObj.pace || 72));
  if (paceDiff <= 3.5) impactScore += 4;
  else if (paceDiff > 6.5) impactScore -= 6;
  const htBonus = (playerObj.height_cm && pHealth.avgHt && (playerObj.height_cm - pHealth.avgHt) >= 4) ? 5 : 0;
  impactScore += htBonus;
  const topSamePosStarter = overlaps.find(o => o.samePos && o.mpg >= 18);
  const redundancyPenalty = (!swapPlayer && topSamePosStarter && topSamePosStarter.overlap_pct >= 78) ? 10 : 0;
  impactScore = Math.max(15, Math.min(98, impactScore - redundancyPenalty));

  // Factor transparente de salto de categoría (cross-league translation)
  const destTier = _LEAGUE_TIER_RANK[ctx.destLgKey] ?? 2;
  const candTier = _LEAGUE_TIER_RANK[pLgKey] ?? destTier;
  const tierGap = candTier - destTier; // >0: sube de categoría (ej. Federal -> LNB); <0: baja de categoría
  let tierAdj = 0;
  let tierNotice = '';
  if (tierGap >= 0.5) {
    tierAdj = -Math.round(tierGap * 3.5);
    tierNotice = `Salto de categoría (${_LEAGUE_SHORT_NAMES[pLgKey] || pLgKey} → ${_LEAGUE_SHORT_NAMES[ctx.destLgKey] || ctx.destLgKey}): se aplicó ajuste de traducción (${tierAdj} pts)`;
  } else if (tierGap <= -0.5) {
    tierAdj = 2;
    tierNotice = `Experiencia en categoría superior (${_LEAGUE_SHORT_NAMES[pLgKey] || pLgKey} → ${_LEAGUE_SHORT_NAMES[ctx.destLgKey] || ctx.destLgKey})`;
  }

  const rawFit = 0.40 * deficitScore + 0.25 * posUseScore + 0.15 * zoneScore + 0.20 * impactScore + tierAdj;
  const fitScore = Math.max(15, Math.min(99, Math.round(rawFit)));

  return {
    fitScore,
    subScores: { deficit: deficitScore, posUse: posUseScore, zones: zoneScore, impact: impactScore },
    dims,
    deficitsCovered,
    coldZonesHelped,
    candZoneMap,
    overlaps: overlaps.slice(0, 3),
    redundancyPenalty,
    paceDiff,
    usageNote,
    tierNotice,
    tierGap
  };
}

function renderFitAnalyzer() {
  const out = document.getElementById('fitAnalyzerOutput');
  const teamName = document.getElementById('fitTeamSelect')?.value;
  if (!out || !teamName) return;
  const cross = document.getElementById('fitCrossLeague')?.checked ?? true;
  if (cross && getMissingLeagueKeys().length) {
    ensureAllLeaguesLoaded('Cargando las 4 ligas para Encaje en Plantel…').then(() => renderFitAnalyzer());
    return;
  }
  const teamObj = (DATA.teams_summary || []).find(t => t.team_name === teamName);
  if (!teamObj) return;

  const teamCtx = buildFitTeamContext(teamObj);

  // Poblar selector de Reemplazo (Swap) con la rotación actual del club destino
  const swapSel = document.getElementById('fitSwapSelect');
  if (swapSel) {
    const rosterSorted = [...teamCtx.destRoster].sort((a, b) => (b.mpg || 0) - (a.mpg || 0));
    swapSel.innerHTML = `<option value="">+ Refuerzo adicional</option>` +
      rosterSorted.map(rp => `<option value="${rp.player_id}">Reemplazar a: ${rp.full_name} (${rp.position_group} · ${rp.mpg}m)</option>`).join('');
    if (state.fitSwapPid && rosterSorted.some(r => r.player_id === state.fitSwapPid)) {
      swapSel.value = String(state.fitSwapPid);
    } else {
      state.fitSwapPid = null;
      swapSel.value = '';
    }
  }
  const swapPlayer = state.fitSwapPid ? teamCtx.destRoster.find(r => r.player_id === state.fitSwapPid) || null : null;

  // Si no hay candidato elegido, elegir automáticamente el #1 mejor encaje real para este club
  let candRes = state.fitCandidatePid ? findPlayerAnyLeague(state.fitCandidatePid) : { player: null, ds: DATA };
  if (state.fitCandidateLeague && typeof DATASETS !== 'undefined' && DATASETS[state.fitCandidateLeague]) {
    const exactDs = DATASETS[state.fitCandidateLeague];
    const exactP = (exactDs.players_summary || []).find(p => p.player_id === state.fitCandidatePid);
    if (exactP) candRes = { player: exactP, ds: exactDs };
  }
  if (!candRes.player || (candRes.player.team_name === teamName && (candRes.player.league_key || state.leagueKey) === state.leagueKey)) {
    const fallback = (DATA.players_summary || []).find(p => p.team_name !== teamName && p.mpg >= 16);
    if (fallback) {
      state.fitCandidatePid = fallback.player_id;
      state.fitCandidateLeague = fallback.league_key || state.leagueKey;
      candRes = { player: fallback, ds: DATA };
      const inp = document.getElementById('fitPlayerInput');
      if (inp) inp.value = `${fallback.full_name} (${fallback.team_name})`;
    }
  }
  const cand = candRes.player;
  if (!cand) { out.innerHTML = ''; return; }

  const fit = computeFitForPair(teamObj, cand, candRes.ds, teamCtx, swapPlayer);

  // Top 10 recomendaciones filtrables del mercado (ultrarrápido gracias a _fitLeagueIndexCache)
  const recPos = state.fitRecPos || 'ALL';
  const recLg = state.fitRecLeague || 'ALL';
  const recRole = state.fitRecRole || 'ALL';
  const rawPool = getFitCandidatePool();
  const seenRec = new Set();
  const poolRecs = rawPool.filter(p => {
    const plk = p.league_key || state.leagueKey;
    if (p.team_name === teamName && plk === state.leagueKey) return false;
    if (p.mpg < 14 || p.gp < 4) return false;
    if (recPos !== 'ALL' && p.position_group !== recPos) return false;
    if (recLg === 'CURRENT' && plk !== state.leagueKey) return false;
    if (recLg !== 'ALL' && recLg !== 'CURRENT' && plk !== recLg) return false;
    if (recRole !== 'ALL' && p.role_tier !== recRole) return false;
    const dk = `${normText(p.full_name)}|${p.player_id}`;
    if (seenRec.has(dk)) return false;
    seenRec.add(dk);
    return true;
  });

  const topFits = poolRecs.map(p => {
    const dsOfP = (typeof DATASETS !== 'undefined' && DATASETS[p.league_key]) || DATA;
    const f = computeFitForPair(teamObj, p, dsOfP, teamCtx, swapPlayer);
    return { p, fitScore: f.fitScore, covered: f.deficitsCovered, sub: f.subScores, tierGap: f.tierGap };
  }).sort((a, b) => (b.fitScore - a.fitScore) || (b.covered - a.covered)).slice(0, 10);

  // Top 3 déficits reales del equipo destino para el strip diagnóstico
  const teamDeficitsTop = [
    { lbl: '3P%', pct: teamCtx.teamPcts.fg3_pct, val: `${teamObj.fg3_pct ?? 0}%` },
    { lbl: 'TS%', pct: teamCtx.teamPcts.ts_pct, val: `${teamObj.ts_pct}%` },
    { lbl: '% Asist.', pct: teamCtx.teamPcts.ast_fg_pct, val: `${teamObj.ast_fg_pct}%` },
    { lbl: 'TOV%', pct: teamCtx.teamPcts.tov_pct, val: `${teamObj.tov_pct}%` },
    { lbl: 'ORB%', pct: teamCtx.teamPcts.orb_pct, val: `${teamObj.orb_pct}%` },
    { lbl: 'DRB%', pct: teamCtx.teamPcts.drb_pct, val: `${teamObj.drb_pct}%` },
    { lbl: 'Opp eFG%', pct: teamCtx.teamPcts.opp_efg_pct, val: `${teamObj.opp_efg_pct ?? '—'}%` },
    { lbl: 'Opp TOV%', pct: teamCtx.teamPcts.opp_tov_pct, val: `${teamObj.opp_tov_pct ?? '—'}%` }
  ].sort((a, b) => a.pct - b.pct).slice(0, 3);

  const scoreClr = fit.fitScore >= 75 ? '#047857' : fit.fitScore >= 58 ? '#b45309' : '#be123c';
  const r = 38, C = 2 * Math.PI * r;
  const dash = `${((fit.fitScore / 100) * C).toFixed(1)} ${C.toFixed(1)}`;
  const verdict = fit.fitScore >= 75
    ? `Encaje muy alto: cubre ${fit.deficitsCovered} déficit(s) clave de ${teamObj.team_name} y complementa la rotación.`
    : fit.fitScore >= 58
      ? `Encaje sólido: suma valor en ${fit.deficitsCovered} área(s) de necesidad con adaptación táctica manejable.`
      : `Encaje moderado/bajo: sus fortalezas no atacan las prioridades actuales de ${teamObj.team_name} o hay redundancia.`;

  const paceNote = Math.abs((cand.team_pace || 72) - (teamObj.pace || 72)) <= 3.5
    ? `Ritmo muy compatible (${cand.team_pace} vs. ${teamObj.pace} pos/40m).`
    : (cand.team_pace > teamObj.pace
      ? `Viene de un ritmo más rápido (${cand.team_pace} vs. ${teamObj.pace} pos/40m): requerirá adaptación a más 5×5 estacionado.`
      : `Viene de un ritmo más pausado (${cand.team_pace} vs. ${teamObj.pace} pos/40m): ganará posesiones en transición.`);

  // Tarjeta What-If Swap si se eligió un jugador saliente
  let swapHtml = '';
  if (swapPlayer) {
    const swapMetrics = [
      { lbl: 'Pts / 40m', a: cand.pts_40, b: swapPlayer.pts_40, dec: 1, suf: '', high: true },
      { lbl: 'TS%', a: cand.avg_ts_pct, b: swapPlayer.avg_ts_pct, dec: 1, suf: '%', high: true },
      { lbl: '3P%', a: cand.fg3_pct, b: swapPlayer.fg3_pct, dec: 1, suf: '%', high: true },
      { lbl: 'AST%', a: cand.avg_ast_pct, b: swapPlayer.avg_ast_pct, dec: 1, suf: '%', high: true },
      { lbl: 'Reb / 40m', a: cand.reb_per_40, b: swapPlayer.reb_per_40, dec: 1, suf: '', high: true },
      { lbl: 'STOCKS', a: cand.stocks, b: swapPlayer.stocks, dec: 1, suf: '', high: true },
      { lbl: 'TOV%', a: cand.avg_tov_pct, b: swapPlayer.avg_tov_pct, dec: 1, suf: '%', high: false },
      { lbl: 'Net On', a: cand.on_net, b: swapPlayer.on_net, dec: 1, suf: '', high: true },
      ...(cand.height_cm && swapPlayer.height_cm ? [{ lbl: 'Altura', a: cand.height_cm, b: swapPlayer.height_cm, dec: 0, suf: ' cm', high: true }] : [])
    ];
    swapHtml = `
      <div class="card fit-swap-card">
        <div class="card-header" style="margin-bottom:10px">
          <div>
            <h3 class="card-title">Simulación de Reemplazo (What-If): Entra ${cand.full_name} ↔ Sale ${swapPlayer.full_name}</h3>
            <p class="card-desc">Delta directo por indicador al reemplazar a ${swapPlayer.full_name} (${swapPlayer.position_group} · ${swapPlayer.mpg} min/PJ) en la rotación de ${teamObj.team_name}</p>
          </div>
          <button class="btn-outline-sm" onclick="compareTwoPlayers(${cand.player_id}, ${swapPlayer.player_id})">Comparar completo →</button>
        </div>
        <div class="fit-swap-grid">
          ${swapMetrics.map(m => {
            const va = Number(m.a ?? 0), vb = Number(m.b ?? 0);
            const d = va - vb;
            const good = m.high ? d > 0.05 : d < -0.05;
            const bad = m.high ? d < -0.05 : d > 0.05;
            const sgn = d > 0 ? '+' : '';
            const aTxt = m.lbl === 'Altura' ? fmtHeight(va) : `${va.toFixed(m.dec)}${m.suf}`;
            const bTxt = m.lbl === 'Altura' ? fmtHeight(vb) : `${vb.toFixed(m.dec)}${m.suf}`;
            return `<div class="fit-swap-cell">
              <div class="kpi-label">${m.lbl}</div>
              <div style="font-size:0.96rem;font-weight:800;margin:2px 0">${aTxt} <span class="sim-delta-chip ${good ? 'pos' : bad ? 'neg' : ''}">${sgn}${d.toFixed(m.dec)}${m.suf === ' cm' ? 'cm' : ''}</span></div>
              <div style="font-size:0.68rem;color:var(--text-muted)">Saliente: ${bTxt}</div>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;
  }

  const subBarsHtml = [
    { lbl: 'Déficits (40%)', val: fit.subScores.deficit },
    { lbl: 'Posición / Uso (25%)', val: fit.subScores.posUse },
    { lbl: 'Zonas Frías (15%)', val: fit.subScores.zones },
    { lbl: 'Impacto / Redund. (20%)', val: fit.subScores.impact }
  ].map(sb => `
    <div class="fit-sub-item">
      <div style="display:flex;justify-content:space-between;font-size:0.7rem;color:var(--text-secondary)"><span>${sb.lbl}</span><strong>${sb.val}</strong></div>
      <div class="fit-sub-track"><div style="width:${sb.val}%;background:${pctColorHex(sb.val)}"></div></div>
    </div>
  `).join('');

  out.innerHTML = `
    <div class="card fit-needs-strip">
      <div class="fit-needs-col">
        <div class="fit-needs-title">Diagnóstico de ${teamObj.team_name} · Mayores Déficits</div>
        <div class="fit-needs-pills">
          ${teamDeficitsTop.map(d => `<span class="fit-need-pill"><strong>${d.lbl}</strong> ${d.val} <span style="color:var(--neg)">(P${d.pct})</span></span>`).join('')}
        </div>
      </div>
      <div class="fit-needs-col">
        <div class="fit-needs-title">Balance Posicional del Plantel (clic para filtrar mercado)</div>
        <div class="fit-needs-pills">
          ${['Base', 'Exterior', 'Interior'].map(pos => {
            const ph = teamCtx.posHealth[pos];
            const active = state.fitRecPos === pos;
            return `<button type="button" class="fit-pos-pill ${ph.cls} ${active ? 'selected' : ''}" onclick="setFitRecFilter('pos', '${active ? 'ALL' : pos}')" title="${ph.count} jugadores · GmSc prom. ${ph.gmsc.toFixed(1)}${ph.avgHt ? ' · Alt. prom. ' + fmtHeight(ph.avgHt) : ''}">
              <strong>${pos}s</strong> · ${ph.tag}${ph.avgHt ? ` (${fmtHeight(ph.avgHt)})` : ''}
            </button>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="fit-hero-card">
      <div style="text-align:center">
        <svg viewBox="0 0 96 96" width="96" height="96">
          <circle cx="48" cy="48" r="${r}" fill="none" stroke="#e7e3d8" stroke-width="8"/>
          <circle cx="48" cy="48" r="${r}" fill="none" stroke="${scoreClr}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${dash}" transform="rotate(-90 48 48)"/>
          <text x="48" y="47" text-anchor="middle" fill="#141413" font-size="22" font-weight="800">${fit.fitScore}</text>
          <text x="48" y="61" text-anchor="middle" fill="#78716c" font-size="8.5" font-weight="700">FIT / 100</text>
        </svg>
      </div>
      <div>
        <div class="team-inline" style="gap:10px;flex-wrap:wrap;margin-bottom:6px">
          ${playerPhotoHtml(cand, 42, true)}
          <div>
            <div style="font-size:1.12rem;font-weight:800">${cand.full_name} <span style="color:var(--text-muted);font-weight:500">${swapPlayer ? '↔' : '→'}</span> <span style="color:var(--accent)">${teamObj.team_name}</span>${swapPlayer ? ` <span class="fit-badge boost" style="vertical-align:middle;margin-left:4px">Por ${swapPlayer.full_name}</span>` : ''}</div>
            <div class="team-inline" style="gap:6px;font-size:0.78rem;color:var(--text-secondary)">
              ${teamLogoHtml(cand.team_name, 18)} <span>Actual: ${cand.team_name} (${_LEAGUE_SHORT_NAMES[cand.league_key] || cand.league || ''}) · ${cand.position_group}${cand.height_cm ? ' · ' + fmtHeight(cand.height_cm) : ''} · ${cand.role_tier} · ${cand.ppg} pts · ${cand.avg_ts_pct}% TS</span>
            </div>
          </div>
        </div>
        <div style="font-size:0.83rem;color:var(--text);font-weight:500;margin-bottom:8px">${verdict}</div>
        ${fit.tierNotice ? `<div class="fit-tier-note">${fit.tierNotice}</div>` : ''}
        <div class="fit-sub-grid">${subBarsHtml}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:7px;align-items:flex-end">
        <div class="team-inline" style="gap:6px">${starBtnHtml(cand)} ${teamLogoHtml(teamObj, 38)}</div>
        <button class="btn-outline-sm" onclick="openPlayerDrawer(${cand.player_id})">Ver ficha del candidato</button>
      </div>
    </div>

    ${swapHtml}

    <div class="grid-2">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Matriz: Déficits de ${teamObj.team_name} vs. Aporte del Candidato</h3>
            <p class="card-desc">Percentiles del club (Ofensivos y Defensivos) cruzados contra percentiles posicionales de ${cand.full_name} (${cand.position_group})</p>
          </div>
        </div>
        <div class="table-wrap"><table class="pro-table">
          <thead><tr class="col-head">
            <th class="left">Dimensión</th><th>Equipo (Perc)</th><th>Candidato (Perc)</th><th class="center">Diagnóstico</th>
          </tr></thead>
          <tbody>${fit.dims.map(d => `
            <tr style="${d.relW < 0.45 ? 'opacity:0.62' : ''}">
              <td class="left"><strong>${d.name}</strong>${d.relW >= 1.25 ? ' <span style="font-size:0.64rem;color:var(--accent);font-weight:700">★ Clave ' + cand.position_group + '</span>' : ''}</td>
              <td>${d.tVal} <span style="color:var(--text-muted);font-size:0.72rem">(P${d.tPct})</span></td>
              <td><strong>${d.pVal}</strong> <span style="color:var(--text-muted);font-size:0.72rem">(P${d.pPct})</span></td>
              <td class="center"><span class="fit-badge ${d.status}">${d.statusLbl}</span></td>
            </tr>`).join('')}
          </tbody>
        </table></div>
      </div>

      <div>
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Zonas Frías de ${teamObj.team_name} vs. Acierto del Candidato</h3>
              <p class="card-desc">Sectores donde el club tira por debajo de su liga vs. rendimiento de ${cand.full_name} respecto a su propia liga</p>
            </div>
          </div>
          ${teamCtx.coldZones.length ? teamCtx.coldZones.map(tz => {
            const cz = fit.candZoneMap[tz.fam];
            const helps = cz && cz.att >= 4 && cz.diff >= 2;
            return `<div class="insight-item" style="justify-content:space-between;border-left:3px solid ${helps ? 'var(--pos)' : 'var(--border-strong)'}">
              <div>
                <strong>${tz.fam}</strong>
                <span class="entity-sub">${teamObj.team_name}: ${tz.fg.toFixed(1)}% (${tz.diff.toFixed(1)}% vs liga)</span>
              </div>
              <div style="text-align:right">
                ${cz && cz.att >= 3 ? `<strong>${cz.fg.toFixed(1)}%</strong> (${cz.att} tiros)<span class="entity-sub ${cz.diff >= 0 ? 'pos-txt' : 'neg-txt'}">${cz.diff > 0 ? '+' : ''}${cz.diff.toFixed(1)}% vs su liga</span>` : '<span style="font-size:0.74rem;color:var(--text-muted)">Bajo volumen</span>'}
              </div>
            </div>`;
          }).join('') : '<p class="card-desc">El equipo no presenta zonas frías marcadas en su mapa de tiros.</p>'}
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Superposición y Complemento de Uso</h3>
              <p class="card-desc">Jugadores actuales de ${teamObj.team_name} con perfil más parecido${swapPlayer ? ` (excluyendo a ${swapPlayer.full_name})` : ''}</p>
            </div>
          </div>
          ${fit.overlaps.map(o => `
            <div class="insight-item" style="justify-content:space-between;cursor:pointer" onclick="openPlayerDrawer(${o.player_id})">
              <div class="team-inline" style="gap:8px">${playerPhotoHtml(o, 28, true)}<div><strong>${o.full_name}</strong><span class="entity-sub">${o.position_group}${o.height_cm ? ' · ' + fmtHeight(o.height_cm) : ''} · ${o.role_tier} · ${o.ppg} pts · ${o.mpg}m</span></div></div>
              <span class="fit-badge ${o.overlap_pct >= 78 && o.samePos ? 'warn' : 'neutral'}">${o.overlap_pct}% similitud</span>
            </div>
          `).join('')}
          <div style="margin-top:10px;padding:9px 11px;border-radius:8px;background:var(--surface-elevated);border:1px solid var(--border);font-size:0.77rem;color:var(--text-secondary);line-height:1.45">
            <div><strong>Uso y Juego sin Balón:</strong> ${fit.usageNote}</div>
            <div style="margin-top:4px"><strong>Ritmo:</strong> ${paceNote}${fit.redundancyPenalty ? ' <strong style="color:var(--neg)">(-10 pts por redundancia con titular)</strong>' : ''}</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header" style="gap:10px">
        <div>
          <h3 class="card-title">Top 10 Mejores Encajes en el Mercado para ${teamObj.team_name}${swapPlayer ? ` (Reemplazando a ${swapPlayer.full_name})` : ''}</h3>
          <p class="card-desc">Ordenados por Fit Score v2 (≥14 min/PJ) · Filtrá por posición, liga origen o rol · Clic para simular</p>
        </div>
        <div class="control-group" style="flex-wrap:wrap">
          <div class="segmented">
            ${['ALL', 'Base', 'Exterior', 'Interior'].map(v => `<button class="seg-btn ${recPos === v ? 'active' : ''}" onclick="setFitRecFilter('pos', '${v}')">${v === 'ALL' ? 'Todas Pos.' : v}</button>`).join('')}
          </div>
          <select class="pro-select" style="font-size:0.76rem;padding:5px 8px" onchange="setFitRecFilter('league', this.value)">
            <option value="ALL" ${recLg === 'ALL' ? 'selected' : ''}>Todas las ligas</option>
            <option value="CURRENT" ${recLg === 'CURRENT' ? 'selected' : ''}>Solo liga actual</option>
            ${getManifestKeys().map(k => `<option value="${k}" ${recLg === k ? 'selected' : ''}>${_LEAGUE_SHORT_NAMES[k] || k}</option>`).join('')}
          </select>
          <select class="pro-select" style="font-size:0.76rem;padding:5px 8px" onchange="setFitRecFilter('role', this.value)">
            <option value="ALL" ${recRole === 'ALL' ? 'selected' : ''}>Cualquier rol</option>
            <option value="Titular" ${recRole === 'Titular' ? 'selected' : ''}>Titular</option>
            <option value="Normal" ${recRole === 'Normal' ? 'selected' : ''}>Rotación</option>
          </select>
        </div>
      </div>
      <div class="fit-recs-grid">
        ${topFits.length ? topFits.map(({ p, fitScore, covered, sub, tierGap }) => `
          <div class="fit-rec-card" onclick="selectFitCandidate(${p.player_id}, '${p.league_key || state.leagueKey}')">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div class="team-inline" style="gap:8px;min-width:0">
                ${playerPhotoHtml(p, 30, true)} ${teamLogoHtml(p.team_name, 20)}
                <div style="min-width:0">
                  <div style="font-size:0.82rem;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.full_name}</div>
                  <div class="entity-sub">${p.team_name} · ${_LEAGUE_SHORT_NAMES[p.league_key] || p.league || ''}</div>
                </div>
              </div>
              <span class="pct ${matchPctTier(fitScore)}" style="min-width:42px">${fitScore}</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;font-size:0.68rem">
              <span class="role-pill">${p.position_group}</span>
              ${p.height_cm ? `<span class="role-pill">${fmtHeight(p.height_cm)}</span>` : ''}
              <span class="role-pill">${covered} déf.</span>
              ${tierGap >= 0.5 ? `<span class="role-pill" style="color:var(--warn);border-color:rgba(180,83,9,0.3)">↑ Salto cat.</span>` : ''}
            </div>
            <div class="fit-rec-subs">
              <span>Déf <strong>${sub.deficit}</strong></span>
              <span>Pos <strong>${sub.posUse}</strong></span>
              <span>Zon <strong>${sub.zones}</strong></span>
              <span>Imp <strong>${sub.impact}</strong></span>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:7px;padding-top:6px;border-top:1px solid var(--border)">
              <span style="font-size:0.71rem;color:var(--text-secondary)">${p.ppg} pts · ${p.avg_ts_pct}% TS · ${p.mpg}m</span>
              <div style="display:flex;gap:4px" onclick="event.stopPropagation()">
                ${starBtnHtml(p)}
                <button class="btn-outline-sm" style="padding:2px 6px;font-size:0.68rem" onclick="openPlayerDrawer(${p.player_id})">Ficha</button>
              </div>
            </div>
          </div>
        `).join('') : '<p class="card-desc">No hay candidatos con esos filtros de posición, liga y rol.</p>'}
      </div>
    </div>
  `;
  bindTooltips(out);
}

/* ========== GLOBAL QUICK SEARCH (CTRL+K / /) ========== */
let _qsFlatItems = [];
let _qsActiveIdx = 0;

function openQuickSearch() {
  const modal = document.getElementById('quickSearchModal');
  const inp = document.getElementById('quickSearchInput');
  if (!modal || !inp) return;
  modal.classList.add('open');
  inp.value = '';
  _qsActiveIdx = 0;
  renderQuickSearchResults();
  if (!_searchIndexCache && getMissingLeagueKeys().length) {
    ensureSearchIndexLoaded().then(() => {
      if (modal.classList.contains('open')) renderQuickSearchResults();
    });
  }
  setTimeout(() => inp.focus(), 20);
}

function closeQuickSearch() {
  document.getElementById('quickSearchModal')?.classList.remove('open');
}

function renderQuickSearchResults() {
  const box = document.getElementById('quickSearchResults');
  const inp = document.getElementById('quickSearchInput');
  if (!box || !inp) return;
  const q = normText(inp.value.trim());

  const shortLeague = { lnb: 'LNB', argentina: 'Liga Arg.', desarrollo: 'LDD', federal: 'Federal' };
  const teamHits = [];
  const playerHits = [];

  if (_searchIndexCache && getMissingLeagueKeys().length) {
    const rankOrder = [state.leagueKey, 'lnb', 'argentina', 'desarrollo', 'federal'].filter((k, i, a) => k && a.indexOf(k) === i);
    const byOrder = (a, b) => {
      const ia = rankOrder.indexOf(a.leagueKey);
      const ib = rankOrder.indexOf(b.leagueKey);
      return (ia === -1 ? 9 : ia) - (ib === -1 ? 9 : ib);
    };
    const allTeams = [...(_searchIndexCache.teams || [])].sort(byOrder);
    for (const t of allTeams) {
      if (!q || normText(t.team_name).includes(q) || normText(t.conference).includes(q)) {
        teamHits.push({ type: 'team', leagueKey: t.leagueKey, leagueTag: shortLeague[t.leagueKey] || t.leagueKey, obj: t });
        if (!q && teamHits.length >= 6) break;
      }
      if (teamHits.length >= 8) break;
    }
    const allPlayers = [...(_searchIndexCache.players || [])].sort(byOrder);
    for (const p of allPlayers) {
      if (!q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q) || normText(p.player_archetype).includes(q)) {
        playerHits.push({ type: 'player', leagueKey: p.leagueKey, leagueTag: shortLeague[p.leagueKey] || p.leagueKey, obj: p });
        if (!q && playerHits.length >= 6) break;
      }
      if (playerHits.length >= 10) break;
    }
  } else {
    const leagueOrder = [state.leagueKey, 'lnb', 'argentina', 'desarrollo', 'federal']
      .filter((k, i, arr) => k && DATASETS[k] && arr.indexOf(k) === i);
    for (const lk of leagueOrder) {
      const ds = DATASETS[lk];
      const teams = ds.teams_summary || [];
      for (const t of teams) {
        if (!q || normText(t.team_name).includes(q) || normText(t.conference).includes(q)) {
          teamHits.push({ type: 'team', leagueKey: lk, leagueTag: shortLeague[lk] || lk, obj: t });
          if (!q && teamHits.length >= 6) break;
        }
        if (teamHits.length >= 8) break;
      }
      const players = ds.players_summary || [];
      for (const p of players) {
        if (!q || normText(p.full_name).includes(q) || normText(p.team_name).includes(q) || normText(p.player_archetype).includes(q)) {
          playerHits.push({ type: 'player', leagueKey: lk, leagueTag: shortLeague[lk] || lk, obj: p });
          if (!q && playerHits.length >= 6) break;
        }
        if (playerHits.length >= 10) break;
      }
    }
  }

  _qsFlatItems = [...teamHits.slice(0, 6), ...playerHits.slice(0, 8)];
  if (_qsActiveIdx >= _qsFlatItems.length) _qsActiveIdx = 0;

  if (!_qsFlatItems.length) {
    box.innerHTML = `<div style="padding:26px;text-align:center;color:var(--text-muted);font-size:0.84rem">Sin coincidencias para "<strong>${inp.value}</strong>".</div>`;
    return;
  }

  let html = '';
  let idx = 0;
  const teamsSlice = teamHits.slice(0, 6);
  const playersSlice = playerHits.slice(0, 8);

  if (teamsSlice.length) {
    html += `<div class="qs-group-lbl">${q ? 'Clubes encontrados' : 'Clubes destacados'}</div>`;
    html += teamsSlice.map(it => {
      const i = idx++;
      const t = it.obj;
      return `
        <div class="qs-item ${i === _qsActiveIdx ? 'active' : ''}" data-qs-idx="${i}" onclick="executeQuickSearchItem(${i})" onmouseenter="setQsActive(${i})">
          <div class="team-inline" style="gap:9px;min-width:0">
            ${teamLogoHtml(t, 24, t.logo_url || '')}
            <div style="min-width:0">
              <div class="entity-name">${t.team_name}</div>
              <span class="entity-sub">${t.wins}-${t.losses} (${t.gp} PJ) · Net ${fs1(t.net_rtg)}</span>
            </div>
          </div>
          <div class="qs-item-right">
            <span class="qs-league-tag">${it.leagueTag}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  if (playersSlice.length) {
    html += `<div class="qs-group-lbl">${q ? 'Jugadores encontrados' : 'Líderes en Game Score'}</div>`;
    html += playersSlice.map(it => {
      const i = idx++;
      const p = it.obj;
      return `
        <div class="qs-item ${i === _qsActiveIdx ? 'active' : ''}" data-qs-idx="${i}" onclick="executeQuickSearchItem(${i})" onmouseenter="setQsActive(${i})">
          <div class="team-inline" style="gap:9px;min-width:0">
            ${playerPhotoHtml(p, 26, true)}
            <div style="min-width:0">
              <div class="entity-name">${p.full_name}</div>
              <span class="entity-sub">${p.team_name} · ${p.position_group} · ${f1(p.ppg)} pts · ${fp1(p.avg_ts_pct)} TS</span>
            </div>
          </div>
          <div class="qs-item-right">
            <strong style="color:var(--accent)">${f1(p.game_score)} GmSc</strong>
            <span class="qs-league-tag">${it.leagueTag}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  box.innerHTML = html;
}

function setQsActive(i) {
  _qsActiveIdx = i;
  document.querySelectorAll('#quickSearchResults .qs-item').forEach(el => {
    el.classList.toggle('active', Number(el.dataset.qsIdx) === i);
  });
}

function onQuickSearchKeydown(e) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    if (_qsFlatItems.length) setQsActive((_qsActiveIdx + 1) % _qsFlatItems.length);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    if (_qsFlatItems.length) setQsActive((_qsActiveIdx - 1 + _qsFlatItems.length) % _qsFlatItems.length);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (_qsFlatItems[_qsActiveIdx]) executeQuickSearchItem(_qsActiveIdx);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeQuickSearch();
  }
}

async function executeQuickSearchItem(i) {
  const it = _qsFlatItems[i];
  if (!it) return;
  closeQuickSearch();
  const inLanding = document.getElementById('landingScreen')?.style.display !== 'none';
  if (inLanding || state.leagueKey !== it.leagueKey || !DATASETS[it.leagueKey]) {
    await enterLeague(it.leagueKey);
  }
  if (it.type === 'team') {
    openTeamProfile(it.obj.team_name);
  } else if (it.type === 'player') {
    openPlayerDrawer(it.obj.player_id);
  }
}

function bindGlobalShortcuts() {
  document.addEventListener('keydown', e => {
    const gateOpen = document.getElementById('authGateScreen')?.style.display !== 'none';
    if (gateOpen) return;
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const modal = document.getElementById('quickSearchModal');
      if (modal && modal.classList.contains('open')) closeQuickSearch();
      else openQuickSearch();
      return;
    }
    if (e.key === '/' && !isEditing) {
      e.preventDefault();
      openQuickSearch();
      return;
    }
    if (e.key === 'Escape') {
      closeQuickSearch();
      closeMetricModal();
      closeCourtZoom();
      closeTeamFixtureModal();
      closePlayerDrawer();
    }
  });
}

/* ========== PANTALLA DE ACCESO CON CONTRASEÑA & CANVAS SLOW-MOTION ========== */
const AUTH_SESSION_KEY = 'talar_analytics_auth_v1';
let _gateRafId = null;
let _gateCleanup = null;
let _gateGlCtx = null;

function _checkGateKey(val) {
  const s = String(val || '').trim().toLowerCase();
  const expected = [109, 111, 114, 109, 101, 106].map(c => String.fromCharCode(c)).join('');
  return s === expected;
}

function toggleGatePassVisibility() {
  const inp = document.getElementById('authPasswordInput');
  if (!inp) return;
  inp.type = inp.type === 'password' ? 'text' : 'password';
  inp.focus();
}

function unlockGate(immediate = false) {
  const gate = document.getElementById('authGateScreen');
  const landing = document.getElementById('landingScreen');
  if (!gate || !landing) return;
  const afterUnlock = () => {
    if (window.location.hash && window.location.hash.length > 2) {
      restoreFromUrlHash();
    }
  };
  if (immediate) {
    stopGateBallsCanvas();
    gate.style.display = 'none';
    landing.style.display = 'flex';
    afterUnlock();
    return;
  }
  gate.classList.add('is-unlocking');
  setTimeout(() => {
    stopGateBallsCanvas();
    gate.style.display = 'none';
    landing.style.display = 'flex';
    afterUnlock();
  }, 430);
}

function submitGatePassword(e) {
  if (e) e.preventDefault();
  const inp = document.getElementById('authPasswordInput');
  const err = document.getElementById('authErrorMsg');
  const card = document.getElementById('authCard');
  if (!inp) return;

  if (_checkGateKey(inp.value)) {
    try { sessionStorage.setItem(AUTH_SESSION_KEY, 'ok'); } catch (_) {}
    if (err) err.textContent = '';
    unlockGate(false);
  } else {
    if (err) err.textContent = 'Contraseña incorrecta. Verificá e intentá nuevamente.';
    if (card) {
      card.classList.remove('shake');
      void card.offsetWidth;
      card.classList.add('shake');
    }
    inp.select();
  }
}

function lockGate() {
  try { sessionStorage.removeItem(AUTH_SESSION_KEY); } catch (_) {}
  if (typeof closeQuickSearch === 'function') closeQuickSearch();
  if (typeof closePlayerDrawer === 'function') closePlayerDrawer();
  const gate = document.getElementById('authGateScreen');
  const landing = document.getElementById('landingScreen');
  const workspace = document.getElementById('appWorkspace');
  const inp = document.getElementById('authPasswordInput');
  const err = document.getElementById('authErrorMsg');
  if (workspace) workspace.style.display = 'none';
  if (landing) landing.style.display = 'none';
  if (err) err.textContent = '';
  if (inp) {
    inp.value = '';
    inp.type = 'password';
  }
  if (gate) {
    gate.classList.remove('is-unlocking');
    gate.style.display = 'flex';
  }
  initGateBallsCanvas();
  if (window.innerWidth > 900) {
    setTimeout(() => { if (inp) inp.focus(); }, 60);
  }
}

function stopGateBallsCanvas() {
  if (_gateRafId !== null) {
    cancelAnimationFrame(_gateRafId);
    _gateRafId = null;
  }
  if (typeof _gateCleanup === 'function') {
    _gateCleanup();
    _gateCleanup = null;
  }
}

function initGateBallsCanvas() {
  stopGateBallsCanvas();
  const canvas = document.getElementById('gateBallsCanvas');
  if (!canvas) return;

  if (!_gateGlCtx) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' })
      || canvas.getContext('experimental-webgl', { antialias: true, alpha: false });
    if (!gl) return;

  const vsSrc = `
    attribute vec2 aPos;
    void main() {
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const fsSrc = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 uRes;
    uniform float uTime;
    uniform vec2 uMouse;

    vec3 hash33(vec3 p) {
      p = fract(p * vec3(0.1031, 0.1030, 0.0973));
      p += dot(p, p.yxz + 33.33);
      return fract((p.xxy + p.yxx) * p.zyx);
    }

    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }

    float vnoise(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
            mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
        mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
            mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
        f.z
      );
    }

    // 3D Voronoi/Worley micro-pebbles: devuelve (distMin, vector desde el centro de la burbuja)
    vec4 pebbleWorley(vec3 p, float scale) {
      vec3 sp = p * scale;
      vec3 id = floor(sp);
      vec3 fr = fract(sp);
      float md = 8.0;
      vec3 bestDiff = vec3(0.0);
      for (int z = -1; z <= 1; z++) {
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec3 nb = vec3(float(x), float(y), float(z));
            vec3 rnd = hash33(id + nb);
            vec3 pt = nb + 0.14 + 0.72 * rnd;
            vec3 diff = fr - pt;
            float d = dot(diff, diff);
            if (d < md) {
              md = d;
              bestDiff = diff;
            }
          }
        }
      }
      return vec4(sqrt(md), bestDiff);
    }

    mat3 rotX(float a) {
      float c = cos(a), s = sin(a);
      return mat3(1.0, 0.0, 0.0,  0.0, c, -s,  0.0, s, c);
    }
    mat3 rotY(float a) {
      float c = cos(a), s = sin(a);
      return mat3(c, 0.0, s,  0.0, 1.0, 0.0,  -s, 0.0, c);
    }
    mat3 rotZ(float a) {
      float c = cos(a), s = sin(a);
      return mat3(c, -s, 0.0,  s, c, 0.0,  0.0, 0.0, 1.0);
    }

    // Distancia exacta en superficie esférica a las 8 costuras reglamentarias + gradiente tangencial
    vec4 basketballSeam(vec3 p) {
      // 1. Ecuador (y = 0)
      float dEq = abs(p.y);
      vec3 gEq = vec3(0.0, sign(p.y), 0.0);
      gEq = normalize(gEq - dot(gEq, p) * p + vec3(1e-5));

      // 2. Meridiano (z = 0)
      float dMer = abs(p.z);
      vec3 gMer = vec3(0.0, 0.0, sign(p.z));
      gMer = normalize(gMer - dot(gMer, p) * p + vec3(1e-5));

      // 3. Costillas curvas laterales reglamentarias (2 arcos simétricos cerrados en ±x)
      float ax = abs(p.x);
      float fRib = ax - (0.355 + 0.395 * p.y * p.y);
      vec3 rawG = vec3(sign(p.x), -0.79 * p.y, 0.0);
      vec3 tanG = rawG - dot(rawG, p) * p;
      float gLen = max(0.08, length(tanG));
      float dRib = abs(fRib) / gLen;
      vec3 gRib = (tanG / gLen) * sign(fRib);

      float d = dEq;
      vec3 g = gEq;
      if (dMer < d) { d = dMer; g = gMer; }
      if (dRib < d) { d = dRib; g = gRib; }
      return vec4(d, g);
    }

    // ACES Filmic Tone Mapping para profundidad cinematográfica
    vec3 acesFilm(vec3 x) {
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }

    void main() {
      vec2 frag = gl_FragCoord.xy;
      float minDim = min(uRes.x, uRes.y);
      bool isMobile = uRes.x < uRes.y * 1.05;

      // Posición heroica de la pelota: más alejada en el estudio negro para que respire mejor
      vec2 ballCenterPx = isMobile
        ? vec2(uRes.x * 0.50, uRes.y * 0.74)
        : vec2(uRes.x * 0.62, uRes.y * 0.50);

      float ballScale = isMobile ? 0.30 : 0.36;
      vec2 uv = (frag - ballCenterPx) / (minDim * ballScale);

      // Fondo negro puro de estudio (#000000) idéntico al video de referencia
      vec3 bg = vec3(0.0);

      // Cámara macro teleobjetivo en perspectiva
      vec3 ro = vec3(0.0, 0.0, 3.65);
      vec3 rd = normalize(vec3(uv * 1.08, -3.55));

      float b = dot(ro, rd);
      float c = dot(ro, ro) - 1.0;
      float disc = b * b - c;

      if (disc <= 0.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }

      float sqrtD = sqrt(disc);
      float tHit = -b - sqrtD;
      vec3 posW = ro + rd * tHit;
      vec3 Nw = normalize(posW);
      vec3 V = -rd;

      // Antialiasing ultra-limpio en la silueta 4K
      float edgeAA = smoothstep(0.0, 0.045, sqrtD);

      // Rotación 3D continua e ininterrumpida (~5.8s por vuelta, eje inclinado como el video de referencia)
      float spin = uTime * 1.08;
      mat3 R = rotZ(0.38) * rotX(0.24) * rotY(spin) * rotX(0.32);
      mat3 Rinv = mat3(
        R[0][0], R[1][0], R[2][0],
        R[0][1], R[1][1], R[2][1],
        R[0][2], R[1][2], R[2][2]
      );
      vec3 pObj = normalize(R * Nw);

      // 1. Geometría de costuras reglamentarias + bisel 3D
      vec4 seam = basketballSeam(pObj);
      float dSeam = seam.x;
      vec3 gSeamObj = seam.yzw;

      float wChannel = 0.0155;
      float wBevel = 0.0320;
      float seamMask = 1.0 - smoothstep(wChannel - 0.0032, wChannel + 0.0032, dSeam);
      float bevelMask = smoothstep(wChannel * 0.7, wBevel, dSeam) * (1.0 - smoothstep(wBevel * 0.72, wBevel + 0.014, dSeam));

      // 2. Micro-pebbles 3D de cuero (alta densidad 4K, cero costuras UV, empaquetado compacto)
      vec4 w1 = pebbleWorley(pObj, 56.0);
      float pebDist = w1.x;
      float pebDome = pow(smoothstep(0.76, 0.12, pebDist), 0.88);
      vec3 pebGradObj = w1.yzw - dot(w1.yzw, pObj) * pObj;

      // Micro-grano secundario y variación orgánica del cuero
      float grainFine = vnoise(pObj * 155.0);
      float leatherPatch = vnoise(pObj * 5.5) * 0.55 + vnoise(pObj * 14.0) * 0.45;

      // Perturbación analítica de normales (cuero granulado + hundimiento real del canal negro)
      float pebStrength = (1.0 - seamMask) * smoothstep(wChannel, wBevel * 1.05, dSeam);
      vec3 nPerturbObj = pebGradObj * (0.54 * pebStrength) - gSeamObj * (0.68 * bevelMask);
      vec3 nPerturbW = Rinv * nPerturbObj;
      vec3 N = normalize(Nw + nPerturbW);

      // Albedo físicamente realista: cuero naranja-terracota oscuro y profundo Spalding/Wilson vs goma negra mate
      vec3 leatherBase = mix(vec3(0.26, 0.056, 0.010), vec3(0.42, 0.100, 0.017), leatherPatch);
      // Cresta de cada burbuja ligeramente más cálida, valle más profundo (micro-AO)
      vec3 leatherCol = leatherBase * (0.68 + 0.36 * pebDome) * (0.93 + 0.14 * grainFine);
      vec3 channelCol = vec3(0.010, 0.009, 0.009) * (0.85 + 0.25 * grainFine);
      vec3 albedo = mix(leatherCol, channelCol, seamMask);
      // Sombra de oclusión ambiental dentro del surco
      float seamAO = mix(1.0, 0.38, (1.0 - smoothstep(wChannel, wBevel * 1.15, dSeam)) * (1.0 - seamMask * 0.4));
      albedo *= seamAO;

      // Iluminación de estudio Chiaroscuro low-key (más oscura y dramática, caída aterciopelada al negro)
      vec3 L1 = normalize(vec3(-0.38 + uMouse.x * 0.14, 0.70 - uMouse.y * 0.10, 0.52));
      vec3 L2 = normalize(vec3(0.65, 0.32, -0.68)); // Rim light trasero ultra sutil

      float NdotL1 = max(dot(N, L1), 0.0);
      float wrapDiff = max((dot(N, L1) + 0.04) / 1.04, 0.0);
      float softShadow = smoothstep(-0.08, 0.74, dot(Nw, L1));

      // Especular GGX / Blinn-Phong de alta nitidez sobre cada micro-burbuja de cuero
      vec3 H1 = normalize(L1 + V);
      float NdotH1 = max(dot(N, H1), 0.0);
      float specPow = mix(52.0, 18.0, seamMask);
      float specAmp = mix(0.22, 0.03, seamMask) * (0.45 + 0.75 * pebDome);
      float spec1 = pow(NdotH1, specPow) * specAmp * smoothstep(0.0, 0.22, NdotL1);

      // Reflejo especular contenido del softbox de estudio
      float broadSpec = pow(NdotH1, 9.5) * mix(0.045, 0.008, seamMask) * NdotL1;

      // Luz de contorno sutil (rim) para despegar la silueta del negro puro
      float fresnel = pow(1.0 - max(dot(Nw, V), 0.0), 4.6);
      float rimMask = max(dot(N, L2), 0.0);
      vec3 rimCol = vec3(0.24, 0.095, 0.03) * fresnel * (0.05 + 0.20 * rimMask);

      // Luz ambiente mínima para conservar el negro profundo en el hemisferio en sombra
      vec3 amb = albedo * vec3(0.007, 0.004, 0.003);

      vec3 keyLightCol = vec3(1.04, 0.91, 0.78);
      vec3 col = amb
        + albedo * keyLightCol * (wrapDiff * 0.88 * softShadow + NdotL1 * 0.36)
        + keyLightCol * (spec1 + broadSpec) * softShadow
        + rimCol;

      col = acesFilm(col * 0.84);
      col = mix(bg, col, edgeAA);
      col = pow(max(col, 0.0), vec3(1.0 / 2.2));
      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Shader error:', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  };

  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return;

  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const locPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(locPos);
  gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(prog, 'uRes');
  const uTime = gl.getUniformLocation(prog, 'uTime');
  const uMouse = gl.getUniformLocation(prog, 'uMouse');
  _gateGlCtx = { gl, uRes, uTime, uMouse };
  }

  const { gl, uRes, uTime, uMouse } = _gateGlCtx;
  const mouse = { tx: 0, ty: 0, x: 0, y: 0 };
  const onMove = ev => {
    mouse.tx = (ev.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    mouse.ty = (ev.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
  };
  window.addEventListener('mousemove', onMove, { passive: true });

  const resize = () => {
    const isMobileDev = window.innerWidth <= 900 || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    const dpr = isMobileDev ? Math.min(1.25, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const onCtxLost = ev => {
    ev.preventDefault();
    stopGateBallsCanvas();
  };
  canvas.addEventListener('webglcontextlost', onCtxLost, false);
  resize();
  window.addEventListener('resize', resize);
  _gateCleanup = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('resize', resize);
    canvas.removeEventListener('webglcontextlost', onCtxLost, false);
  };

  let t0 = null;
  const render = ts => {
    if (t0 === null) t0 = ts;
    const t = (ts - t0) / 1000;
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    _gateRafId = requestAnimationFrame(render);
  };
  _gateRafId = requestAnimationFrame(render);
}

function init() {
  renderLanding();
  updateShortlistBadge();
  syncShortlistFromServer();
  bindTooltips(document);
  bindGlobalShortcuts();

  let unlocked = false;
  try { unlocked = sessionStorage.getItem(AUTH_SESSION_KEY) === 'ok'; } catch (_) {}
  if (unlocked) {
    unlockGate(true);
  } else {
    initGateBallsCanvas();
    if (window.innerWidth > 900) {
      setTimeout(() => document.getElementById('authPasswordInput')?.focus(), 80);
    }
  }
  window.addEventListener('hashchange', () => {
    if (!_suppressHashSync) restoreFromUrlHash();
  });
}

init();
