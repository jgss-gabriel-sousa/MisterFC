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
export type PlayerMatchStats = z.infer<typeof PlayerMatchStatsSchema>;
export type MatchStats = z.infer<typeof MatchStatsSchema>;
export type PenaltyShootout = z.infer<typeof PenaltyShootoutSchema>;
export type MatchResult = z.infer<typeof MatchResultSchema>;
