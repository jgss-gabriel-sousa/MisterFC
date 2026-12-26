import { z } from 'zod';

export const SCHEMA_VERSION = '1.0.0' as const;

export const IdSchema = z
  .string()
  .min(1)
  .regex(/^[a-z0-9_]+$/, 'ID deve conter apenas letras minúsculas, números e underscore.');

export const AttributeValueSchema = z.number().int().min(1).max(100);
export const PercentageValueSchema = z.number().min(0).max(100);
export const MatchRatingSchema = z.number().min(0).max(10);

export const OutfieldAttributesSchema = z
  .object({
    finalizacao: AttributeValueSchema,
    passe: AttributeValueSchema,
    drible: AttributeValueSchema,
    defesa: AttributeValueSchema,
    velocidade: AttributeValueSchema,
    fisico: AttributeValueSchema,
    visaoJogo: AttributeValueSchema,
  })
  .strict();

export const GoalkeeperAttributesSchema = z
  .object({
    reflexos: AttributeValueSchema,
    jogoAereo: AttributeValueSchema,
    saidaComPes: AttributeValueSchema,
    agilidade: AttributeValueSchema,
    fisico: AttributeValueSchema,
    posicionamento: AttributeValueSchema,
    defesaPenaltis: AttributeValueSchema,
  })
  .strict();

export const PrimaryPositionSchema = z.enum(['GOL', 'ZAG', 'LAT', 'MEI', 'ATA']);
export const PreferredFootSchema = z.enum(['direito', 'esquerdo', 'ambidestro']);
export const PreferredSideSchema = z.enum(['direito', 'esquerdo', 'centro', 'ambos']);

export const PlayerRoleSchema = z.enum([
  'goleiro',
  'rebatedor',
  'construtor',
  'defensivo',
  'alaOfensivo',
  'volanteMarcador',
  'boxToBox',
  'armador',
  'pivo',
  'falso9',
  'atacanteProfundidade',
]);

export const PersonalityTraitSchema = z.enum([
  'decisivo',
  'lider',
  'inconsistente',
  'vidro',
  'racudo',
]);

export const PostureSchema = z.enum([
  'retranca',
  'defensivo',
  'equilibrado',
  'ofensivo',
  'tudoOuNada',
]);

export const PassingStyleSchema = z.enum(['curto', 'misto', 'direto']);
export const DefensiveLineSchema = z.enum(['baixa', 'media', 'alta']);
export const MarkingIntensitySchema = z.enum(['baixa', 'media', 'pressaoAlta']);
export const PitchConditionSchema = z.enum(['excelente', 'muitoBom', 'ruim', 'pessimo']);

export const TacticalSetupSchema = z
  .object({
    formation: z.string().min(3),
    postura: PostureSchema,
    estiloPasse: PassingStyleSchema,
    linhaDefensiva: DefensiveLineSchema,
    intensidadeMarcacao: MarkingIntensitySchema,
    roleBySlot: z.record(z.string().min(1), PlayerRoleSchema),
  })
  .strict();

const BasePlayerMatchStateSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  position: PrimaryPositionSchema,
  secondaryPositions: z.array(PrimaryPositionSchema).default([]),
  preferredFoot: PreferredFootSchema,
  preferredSide: PreferredSideSchema,
  assignedPosition: PrimaryPositionSchema.optional(),
  assignedSide: PreferredSideSchema.optional(),
  role: PlayerRoleSchema,
  traits: z.array(PersonalityTraitSchema).min(1).max(2),
  energy: PercentageValueSchema,
  moral: PercentageValueSchema,
  yellowCards: z.number().int().min(0).max(2).default(0),
  redCard: z.boolean().default(false),
  injured: z.boolean().default(false),
});

export const GoalkeeperMatchStateSchema = BasePlayerMatchStateSchema.extend({
  isGoalkeeper: z.literal(true),
  attributes: GoalkeeperAttributesSchema,
}).strict();

export const OutfieldMatchStateSchema = BasePlayerMatchStateSchema.extend({
  isGoalkeeper: z.literal(false),
  attributes: OutfieldAttributesSchema,
}).strict();

export const PlayerMatchStateSchema = z.discriminatedUnion('isGoalkeeper', [
  GoalkeeperMatchStateSchema,
  OutfieldMatchStateSchema,
]);

export const TeamSheetSchema = z
  .object({
    clubId: IdSchema,
    name: z.string().min(1),
    starters: z.array(PlayerMatchStateSchema).length(11),
    bench: z.array(PlayerMatchStateSchema),
    tactics: TacticalSetupSchema,
    reputation: PercentageValueSchema,
    fanTrust: PercentageValueSchema,
  })
  .strict();

export const MatchConfigSchema = z
  .object({
    seed: z.number().int(),
    neutralVenue: z.boolean(),
    isFinal: z.boolean(),
    isKnockout: z.boolean(),
    allowPenalties: z.boolean(),
    matchWeight: z.number().min(0.5).max(5),
    stadiumCapacity: z.number().int().min(0),
    pitchCondition: PitchConditionSchema,
    maxSubstitutions: z.number().int().min(1).max(7).optional(),
    mode: z.enum(['full', 'fast']),
  })
  .strict();

export const MatchInputSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    homeTeam: TeamSheetSchema,
    awayTeam: TeamSheetSchema,
    config: MatchConfigSchema,
  })
  .strict();

export const MarkovStateSchema = z.enum([
  'posseIntermediaria',
  'posseOfensiva',
  'posseDefensiva',
  'finalizacao',
  'contraAtaque',
  'bolaParada',
  'escanteio',
  'penalti',
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'desarme',
  'falta',
]);

export const MatchEventTypeSchema = z.enum([
  'inicioPartida',
  'inicioSegundoTempo',
  'gol',
  'defesaGoleiro',
  'finalizacaoFora',
  'desarme',
  'falta',
  'contraAtaque',
  'escanteio',
  'penalti',
  'rebote',
  'encaixe',
  'sobra',
  'cartaoAmarelo',
  'cartaoVermelho',
  'lesao',
  'substituicao',
  'fimPartida',
]);

export const MatchEventSchema = z
  .object({
    minute: z.number().int().min(0),
    type: MatchEventTypeSchema,
    teamId: IdSchema,
    opponentTeamId: IdSchema,
    authorPlayerId: IdSchema.optional(),
    assistPlayerId: IdSchema.optional(),
    stateSequence: z.array(MarkovStateSchema),
    xg: z.number().min(0).max(1).optional(),
    homeScore: z.number().int().min(0),
    awayScore: z.number().int().min(0),
  })
  .strict();

export const TelemetryPeriodKeySchema = z.enum([
  'total',
  'firstHalf',
  'secondHalf',
  '0_15',
  '16_30',
  '31_45',
  '46_60',
  '61_75',
  '76_90',
]);

export const TeamTelemetryMetricsSchema = z
  .object({
    xg: z.number().min(0),
    shots: z.number().int().min(0),
    shotsOnTarget: z.number().int().min(0),
    bigChances: z.number().int().min(0),
    shotsInsideBox: z.number().int().min(0),
    possessionMinutes: z.number().int().min(0),
    possessionPct: PercentageValueSchema,
    passesAttempted: z.number().int().min(0),
    passesCompleted: z.number().int().min(0),
    passAccuracyPct: PercentageValueSchema,
    finalThirdPasses: z.number().int().min(0),
    crosses: z.number().int().min(0),
    ppda: z.number().min(0),
    tackles: z.number().int().min(0),
    interceptions: z.number().int().min(0),
    clearances: z.number().int().min(0),
    groundDuelsWon: z.number().int().min(0),
    groundDuelsTotal: z.number().int().min(0),
    aerialDuelsWon: z.number().int().min(0),
    aerialDuelsTotal: z.number().int().min(0),
    quickRecoveries: z.number().int().min(0),
    xgotFaced: z.number().min(0),
    goalsPrevented: z.number(),
    difficultSaves: z.number().int().min(0),
    keeperSweeps: z.number().int().min(0),
  })
  .strict();

export const PeriodTelemetrySliceSchema = z
  .object({
    home: TeamTelemetryMetricsSchema,
    away: TeamTelemetryMetricsSchema,
  })
  .strict();

export const TelemetryByPeriodSchema = z
  .object({
    total: PeriodTelemetrySliceSchema,
    firstHalf: PeriodTelemetrySliceSchema,
    secondHalf: PeriodTelemetrySliceSchema,
    '0_15': PeriodTelemetrySliceSchema,
    '16_30': PeriodTelemetrySliceSchema,
    '31_45': PeriodTelemetrySliceSchema,
    '46_60': PeriodTelemetrySliceSchema,
    '61_75': PeriodTelemetrySliceSchema,
    '76_90': PeriodTelemetrySliceSchema,
  })
  .strict();

export const MomentumPointSchema = z
  .object({
    minute: z.number().int().min(1),
    homePressure: PercentageValueSchema,
    awayPressure: PercentageValueSchema,
    netMomentum: z.number().min(-100).max(100),
  })
  .strict();

export const ShotMapOutcomeSchema = z.enum(['gol', 'defesaGoleiro', 'finalizacaoFora']);

export const ShotMapPointSchema = z
  .object({
    id: z.string().min(1),
    minute: z.number().int().min(1),
    teamId: IdSchema,
    playerId: IdSchema.optional(),
    assistPlayerId: IdSchema.optional(),
    x: PercentageValueSchema,
    y: PercentageValueSchema,
    xg: z.number().min(0).max(1),
    xgot: z.number().min(0).max(1),
    outcome: ShotMapOutcomeSchema,
    insideBox: z.boolean(),
    isBigChance: z.boolean(),
    isPenalty: z.boolean(),
    isRebound: z.boolean(),
    eventIndex: z.number().int().min(0),
  })
  .strict();

export const ActionZoneGridSchema = z
  .object({
    defensiveThird: PercentageValueSchema,
    middleThird: PercentageValueSchema,
    attackingThird: PercentageValueSchema,
    leftFlank: PercentageValueSchema,
    centerLane: PercentageValueSchema,
    rightFlank: PercentageValueSchema,
  })
  .strict();

export const HeatmapCellSchema = z
  .object({
    gx: z.number().int().min(0).max(5),
    gy: z.number().int().min(0).max(3),
    weight: z.number().min(0),
  })
  .strict();

export const PassNetworkNodeSchema = z
  .object({
    playerId: IdSchema,
    teamId: IdSchema,
    avgX: PercentageValueSchema,
    avgY: PercentageValueSchema,
    touches: z.number().int().min(0),
    passesCompleted: z.number().int().min(0),
  })
  .strict();

export const PassNetworkEdgeSchema = z
  .object({
    fromPlayerId: IdSchema,
    toPlayerId: IdSchema,
    teamId: IdSchema,
    count: z.number().int().min(1),
  })
  .strict();

export const PlayerTrendBadgeSchema = z.enum([
  'emAlta',
  'quedaFisica',
  'riscoCartao',
  'decisivo',
  'abaixoEsperado',
]);

export const MatchDecisionTriggerSeveritySchema = z.enum(['warning', 'danger', 'info']);

export const MatchDecisionTriggerKindSchema = z.enum([
  'fadigaCritica',
  'riscoExpulsao',
  'quedaXg',
  'pressaoAdversaria',
  'substituicaoImpacto',
]);

export const MatchDecisionTriggerSchema = z
  .object({
    id: z.string().min(1),
    minute: z.number().int().min(1),
    teamId: IdSchema,
    severity: MatchDecisionTriggerSeveritySchema,
    kind: MatchDecisionTriggerKindSchema,
    playerId: IdSchema.optional(),
    metricValue: z.number().optional(),
  })
  .strict();

export const MatchTelemetrySchema = z
  .object({
    byPeriod: TelemetryByPeriodSchema,
    momentum: z.array(MomentumPointSchema),
    shots: z.array(ShotMapPointSchema),
    zones: z
      .object({
        home: ActionZoneGridSchema,
        away: ActionZoneGridSchema,
      })
      .strict(),
    teamHeatmaps: z
      .object({
        home: z.array(HeatmapCellSchema),
        away: z.array(HeatmapCellSchema),
      })
      .strict(),
    playerHeatmaps: z.record(IdSchema, z.array(HeatmapCellSchema)),
    passNodes: z.array(PassNetworkNodeSchema),
    passEdges: z.array(PassNetworkEdgeSchema),
    triggers: z.array(MatchDecisionTriggerSchema),
  })
  .strict();

export const PlayerMatchStatsSchema = z
  .object({
    playerId: IdSchema,
    teamId: IdSchema,
    minutesPlayed: z.number().int().min(0),
    goals: z.number().int().min(0),
    assists: z.number().int().min(0),
    shots: z.number().int().min(0),
    shotsOnTarget: z.number().int().min(0),
    saves: z.number().int().min(0),
    tackles: z.number().int().min(0),
    xg: z.number().min(0),
    rating: MatchRatingSchema,
    endEnergy: PercentageValueSchema,
    yellowCards: z.number().int().min(0).max(2),
    redCard: z.boolean(),
    injured: z.boolean(),
    bigChancesCreated: z.number().int().min(0).default(0),
    passesAttempted: z.number().int().min(0).default(0),
    passesCompleted: z.number().int().min(0).default(0),
    keyPasses: z.number().int().min(0).default(0),
    interceptions: z.number().int().min(0).default(0),
    clearances: z.number().int().min(0).default(0),
    duelsWon: z.number().int().min(0).default(0),
    duelsTotal: z.number().int().min(0).default(0),
    errorsLeadingToShot: z.number().int().min(0).default(0),
    xgotFaced: z.number().min(0).default(0),
    goalsPrevented: z.number().default(0),
    difficultSaves: z.number().int().min(0).default(0),
    keeperSweeps: z.number().int().min(0).default(0),
    trends: z.array(PlayerTrendBadgeSchema).default([]),
  })
  .strict();

export const MatchStatsSchema = z
  .object({
    homePossessionMinutes: z.number().int().min(0),
    awayPossessionMinutes: z.number().int().min(0),
    homePossessionPct: PercentageValueSchema,
    awayPossessionPct: PercentageValueSchema,
    homeShots: z.number().int().min(0),
    awayShots: z.number().int().min(0),
    homeShotsOnTarget: z.number().int().min(0),
    awayShotsOnTarget: z.number().int().min(0),
    homeXg: z.number().min(0),
    awayXg: z.number().min(0),
    homeTackles: z.number().int().min(0),
    awayTackles: z.number().int().min(0),
    homeSaves: z.number().int().min(0),
    awaySaves: z.number().int().min(0),
    attendance: z.number().int().min(0),
  })
  .strict();

export const PenaltyShootoutSchema = z
  .object({
    homeScore: z.number().int().min(0),
    awayScore: z.number().int().min(0),
    rounds: z.number().int().min(5),
    winnerTeamId: IdSchema,
  })
  .strict();

export const MatchResultSchema = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    seed: z.number().int(),
    durationMinutes: z.number().int().min(90),
    homeTeamId: IdSchema,
    awayTeamId: IdSchema,
    homeGoals: z.number().int().min(0),
    awayGoals: z.number().int().min(0),
    penaltyShootout: PenaltyShootoutSchema.optional(),
    stats: MatchStatsSchema,
    events: z.array(MatchEventSchema),
    playerStats: z.array(PlayerMatchStatsSchema),
    telemetry: MatchTelemetrySchema.optional(),
  })
  .strict();

export type Id = z.infer<typeof IdSchema>;
export type OutfieldAttributes = z.infer<typeof OutfieldAttributesSchema>;
export type GoalkeeperAttributes = z.infer<typeof GoalkeeperAttributesSchema>;
export type PrimaryPosition = z.infer<typeof PrimaryPositionSchema>;
export type PreferredFoot = z.infer<typeof PreferredFootSchema>;
export type PreferredSide = z.infer<typeof PreferredSideSchema>;
export type PlayerRole = z.infer<typeof PlayerRoleSchema>;
export type PersonalityTrait = z.infer<typeof PersonalityTraitSchema>;
export type Posture = z.infer<typeof PostureSchema>;
export type PassingStyle = z.infer<typeof PassingStyleSchema>;
export type DefensiveLine = z.infer<typeof DefensiveLineSchema>;
export type MarkingIntensity = z.infer<typeof MarkingIntensitySchema>;
export type PitchCondition = z.infer<typeof PitchConditionSchema>;
export type TacticalSetup = z.infer<typeof TacticalSetupSchema>;
export type PlayerMatchState = z.infer<typeof PlayerMatchStateSchema>;
export type TeamSheet = z.infer<typeof TeamSheetSchema>;
export type MatchConfig = z.infer<typeof MatchConfigSchema>;
export type MatchInput = z.infer<typeof MatchInputSchema>;
export type MarkovState = z.infer<typeof MarkovStateSchema>;
export type MatchEventType = z.infer<typeof MatchEventTypeSchema>;
export type MatchEvent = z.infer<typeof MatchEventSchema>;
export type TelemetryPeriodKey = z.infer<typeof TelemetryPeriodKeySchema>;
export type TeamTelemetryMetrics = z.infer<typeof TeamTelemetryMetricsSchema>;
export type PeriodTelemetrySlice = z.infer<typeof PeriodTelemetrySliceSchema>;
export type TelemetryByPeriod = z.infer<typeof TelemetryByPeriodSchema>;
export type MomentumPoint = z.infer<typeof MomentumPointSchema>;
export type ShotMapOutcome = z.infer<typeof ShotMapOutcomeSchema>;
export type ShotMapPoint = z.infer<typeof ShotMapPointSchema>;
export type ActionZoneGrid = z.infer<typeof ActionZoneGridSchema>;
export type HeatmapCell = z.infer<typeof HeatmapCellSchema>;
export type PassNetworkNode = z.infer<typeof PassNetworkNodeSchema>;
export type PassNetworkEdge = z.infer<typeof PassNetworkEdgeSchema>;
export type PlayerTrendBadge = z.infer<typeof PlayerTrendBadgeSchema>;
export type MatchDecisionTriggerSeverity = z.infer<typeof MatchDecisionTriggerSeveritySchema>;
export type MatchDecisionTriggerKind = z.infer<typeof MatchDecisionTriggerKindSchema>;
export type MatchDecisionTrigger = z.infer<typeof MatchDecisionTriggerSchema>;
export type MatchTelemetry = z.infer<typeof MatchTelemetrySchema>;
export type PlayerMatchStats = z.infer<typeof PlayerMatchStatsSchema>;
export type MatchStats = z.infer<typeof MatchStatsSchema>;
export type PenaltyShootout = z.infer<typeof PenaltyShootoutSchema>;
export type MatchResult = z.infer<typeof MatchResultSchema>;
