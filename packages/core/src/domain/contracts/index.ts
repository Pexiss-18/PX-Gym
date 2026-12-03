import type { SetLog } from "../entities/set-log";
import type { Workout } from "../entities/workout";
import type { BodyAssessment, ExtractedAssessment } from "../entities/body-assessment";
import type { TrainingProfile } from "../entities/training-profile";
import type { WorkoutPlan } from "../entities/workout-plan";
import type {
  NutritionPlan,
  NutritionPlanDraft,
} from "../entities/nutrition-plan";
import type { ProgressPhoto } from "../entities/progress-photo";
import type { CardioSession } from "../entities/cardio-session";
import type { Gym } from "../entities/gym";
import type { GeoPoint } from "../value-objects/geo";
import type { Sessao } from "../value-objects/sessao";

export * from "./ciclo";

/*
 * Ports (interfaces) da Clean Architecture: o domínio define o contrato,
 * a infraestrutura implementa — SQLite/Drizzle no mobile, Supabase no
 * packages/db, fakes em memória nos testes.
 */

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

export interface ConnectivityStatus {
  isOnline(): Promise<boolean>;
}

/**
 * Persistência local (offline-first) dos registros de série.
 * Tombstones (syncStatus "deleted") nunca aparecem nas consultas de leitura
 * (bySessionDate, lastLoadKgForExercise) — só em deletedIds(), pro sync.
 */
export interface SetLogRepository {
  save(log: SetLog): Promise<void>;
  byId(id: string): Promise<SetLog | null>;
  /** Registros ainda não enviados ao backend. */
  pending(): Promise<SetLog[]>;
  markSynced(ids: string[]): Promise<void>;
  /** O servidor recusou o registro: continua pending, com o motivo guardado. */
  markRejected(id: string, reason: string): Promise<void>;
  /** Vira tombstone: série desmarcada que ainda precisa ser removida do backend. */
  markDeleted(ids: string[]): Promise<void>;
  /** Ids dos tombstones aguardando remoção remota. */
  deletedIds(): Promise<string[]>;
  /** Apaga registros locais de vez (série pending desmarcada ou tombstone já resolvido). */
  remove(ids: string[]): Promise<void>;
  /** Última carga registrada por exercício, pra calcular progressão. */
  lastLoadKgForExercise(exerciseId: string): Promise<number | null>;
  bySessionDate(sessionDate: string): Promise<SetLog[]>;
  /** Histórico completo de um exercício, pra montar a curva de progressão. */
  byExercise(exerciseId: string): Promise<SetLog[]>;
}

/** Envio dos registros locais pro backend quando a conexão volta. */
export interface WorkoutSyncGateway {
  pushSetLogs(logs: SetLog[]): Promise<void>;
  deleteSetLogs(ids: string[]): Promise<void>;
}

export interface WorkoutRepository {
  todaysWorkout(userId: string): Promise<Workout | null>;
  byId(id: string): Promise<Workout | null>;
}

export interface AssessmentRepository {
  byId(id: string): Promise<BodyAssessment | null>;
  listByUser(userId: string): Promise<BodyAssessment[]>;
  latestReviewed(userId: string): Promise<BodyAssessment | null>;
  /**
   * Grava a avaliação conferida no app (digitada, ou lida do PDF e conferida)
   * e devolve como ficou salva.
   */
  createManual(assessment: BodyAssessment): Promise<BodyAssessment>;
}

/** O que a IA leu do PDF: a pessoa confere antes de virar avaliação. */
export type PdfAssessmentReading = {
  /** Onde o PDF ficou guardado ({userId}/{id}.pdf). */
  pdfPath: string;
  extracted: ExtractedAssessment;
};

/**
 * Guarda o PDF da avaliação e pede a leitura à IA. Recusa do servidor (não é
 * avaliação, limite do dia) lança BusinessRuleError com a mensagem dele.
 */
export interface AssessmentPdfReader {
  read(userId: string, pdf: Uint8Array): Promise<PdfAssessmentReading>;
}

export interface NutritionPlanRepository {
  save(plan: NutritionPlan): Promise<void>;
  latestForUser(userId: string): Promise<NutritionPlan | null>;
  byAssessment(assessmentId: string): Promise<NutritionPlan | null>;
}

/** Gerador do plano nutricional (implementado pela Anthropic API no backend). */
export interface NutritionPlanGenerator {
  generate(assessment: BodyAssessment): Promise<NutritionPlanDraft>;
}

export interface ProgressPhotoRepository {
  save(photo: ProgressPhoto): Promise<void>;
  byId(id: string): Promise<ProgressPhoto | null>;
  pendingUpload(): Promise<ProgressPhoto[]>;
  markUploaded(id: string, remotePath: string): Promise<void>;
  /** Galeria: as fotos apagadas (tombstones) ficam de fora. */
  listByUser(userId: string): Promise<ProgressPhoto[]>;
  /**
   * Todos os ids que o aparelho conhece, tombstones inclusive — é o que
   * impede a restauração de trazer de volta uma foto recém-apagada.
   */
  knownIds(userId: string): Promise<string[]>;
  markDeleted(id: string): Promise<void>;
  pendingDeletion(): Promise<ProgressPhoto[]>;
  /** Apaga a linha de vez (depois que a nuvem confirmou a remoção). */
  remove(id: string): Promise<void>;
}

/** Upload da foto pro storage remoto; retorna o caminho no bucket. */
export interface ProgressPhotoUploader {
  upload(photo: ProgressPhoto): Promise<string>;
}

/** Foto que existe na nuvem: linha da tabela + arquivo no bucket. */
export type RemoteProgressPhoto = {
  id: string;
  userId: string;
  remotePath: string;
  takenAt: Date;
  note: string | null;
};

/**
 * O resto do ciclo de vida da foto na nuvem. Remover é idempotente:
 * apagar o que já não existe não é erro (o retry do tombstone depende disso).
 */
export interface ProgressPhotoCloud {
  list(userId: string): Promise<RemoteProgressPhoto[]>;
  /** Baixa o arquivo pro aparelho e devolve a URI local. */
  download(photo: RemoteProgressPhoto): Promise<string>;
  remove(photo: ProgressPhoto): Promise<void>;
}

/** Arquivos de foto no aparelho. Apagar o que não existe não é erro. */
export interface LocalPhotoFiles {
  remove(localUri: string): void;
}

/** Fonte de academias próximas (Overpass/OSM no mobile; trocável por Places). */
export interface NearbyGymsFinder {
  search(center: GeoPoint, radiusMeters: number): Promise<Gym[]>;
}

/** A última busca de academias que deu certo: o que o finder devolveu, de onde e quando. */
export type NearbyGymsSnapshot = {
  center: GeoPoint;
  gyms: Gym[];
  savedAt: Date;
};

/**
 * Guarda a última busca no aparelho, pra tela ter o que mostrar quando o
 * finder cair (o Overpass público vive lotado). Fica só no celular.
 */
export interface NearbyGymsCache {
  save(snapshot: NearbyGymsSnapshot): Promise<void>;
  load(): Promise<NearbyGymsSnapshot | null>;
}

/**
 * Estado da permissão de localização em primeiro plano. "blocked" = negada
 * sem poder perguntar de novo; só as configurações do sistema resolvem.
 */
export type LocationPermission =
  | "granted"
  | "undetermined"
  | "denied"
  | "blocked";

/** Gateway do GPS do aparelho (expo-location no mobile, fake nos testes). */
export interface LocationGateway {
  /** Consulta a permissão sem abrir diálogo nenhum. */
  permission(): Promise<LocationPermission>;
  /** Abre o diálogo do sistema — só chamar a partir de um gesto do usuário. */
  requestPermission(): Promise<LocationPermission>;
  /** Posição do usuário; lança LocationUnavailableError se não houver fix. */
  currentPosition(): Promise<GeoPoint>;
}

/** Por que o provedor de autenticação recusou a operação. */
export type AuthFailure =
  | "invalid-credentials"
  | "email-not-confirmed"
  | "email-taken"
  /** O provedor não aceita cadastro: só o administrador cria contas. */
  | "signup-disabled"
  | "same-password"
  /** Código de recuperação errado ou vencido. */
  | "invalid-code"
  | "weak-password"
  | "rate-limited"
  | "network"
  | "unknown";

export type SignInOutcome =
  | { ok: true; sessao: Sessao }
  | { ok: false; reason: AuthFailure };

export type SignUpOutcome =
  | { ok: true; needsConfirmation: boolean }
  | { ok: false; reason: AuthFailure };

export type ChangePasswordOutcome = { ok: true } | { ok: false; reason: AuthFailure };

export type AuthStepOutcome = { ok: true } | { ok: false; reason: AuthFailure };

/** Gateway do provedor de identidade (Supabase Auth no packages/db). */
export interface AuthGateway {
  /** Em caso de sucesso, devolve a sessão já traduzida pro domínio (com papel). */
  signIn(email: string, password: string): Promise<SignInOutcome>;
  signUp(email: string, password: string): Promise<SignUpOutcome>;
  /** Confere a senha atual antes de trocar. */
  changePassword(email: string, current: string, next: string): Promise<ChangePasswordOutcome>;
  /** Manda o código de recuperação por e-mail (responde igual se a conta não existir). */
  requestPasswordReset(email: string): Promise<AuthStepOutcome>;
  /** Confere o código; a partir daqui setRecoveredPassword é permitido. */
  verifyRecoveryCode(email: string, code: string): Promise<AuthStepOutcome>;
  /** Grava a senha nova e encerra as sessões da conta em todos os aparelhos. */
  setRecoveredPassword(next: string): Promise<AuthStepOutcome>;
  /**
   * O provedor ainda tem sessão desse usuário? "unknown" = não deu pra saber
   * (sem rede): quem chama não deve deslogar por isso.
   */
  sessionStatus(userId: string): Promise<"active" | "missing" | "unknown">;
  /** Grava o nome de exibição da pessoa logada (o que a sessão traz como `nome`). */
  updateName(name: string): Promise<AuthStepOutcome>;
  /** Encerra a sessão local — mesmo sem rede pra revogar no provedor. */
  signOut(): Promise<void>;
}

export interface CardioSessionRepository {
  save(session: CardioSession): Promise<void>;
  listByUser(userId: string): Promise<CardioSession[]>;
}

/** Perfil de treino (user_profiles no Supabase). */
export interface TrainingProfileRepository {
  get(userId: string): Promise<TrainingProfile | null>;
  save(profile: TrainingProfile): Promise<void>;
}

/** De onde vem o treino ativo (workout_plans no Supabase). */
export interface ActiveWorkoutPlanSource {
  get(userId: string): Promise<WorkoutPlan | null>;
}

/** Cópia do treino ativo no aparelho, pra abrir sem internet. */
export interface WorkoutPlanCache extends ActiveWorkoutPlanSource {
  put(plan: WorkoutPlan): Promise<void>;
  clear(userId: string): Promise<void>;
}

/** De onde vem a dieta ativa (nutrition_plans no Supabase). */
export interface ActiveNutritionPlanSource {
  latestForUser(userId: string): Promise<NutritionPlan | null>;
}

/** Cópia da dieta ativa no aparelho, pra abrir sem internet. */
export interface NutritionPlanCache extends ActiveNutritionPlanSource {
  put(plan: NutritionPlan): Promise<void>;
  clear(userId: string): Promise<void>;
}

export type PlanPart = "workout" | "nutrition";

/** Um pedido de geração guardado no servidor (plan_generations). */
export type PlanGenerationRecord = {
  id: string;
  part: PlanPart;
  status: "queued" | "generating" | "done";
};

/** Os pedidos recentes da pessoa, do mais novo pro mais antigo (sem os que deram erro). */
export interface PlanGenerationLog {
  recent(userId: string): Promise<PlanGenerationRecord[]>;
}

/** O que pedir à Edge Function generate-plan. */
export type PlanGenerationRequest =
  | { assessmentId: string }
  | { feedback: string }
  | { generationId: string };

export type WorkoutGenerationOutcome =
  | { status: "done"; plan: WorkoutPlan }
  /** A cota da IA acabou: o pedido ficou na fila com esse id. */
  | { status: "queued"; generationId: string };

export type NutritionGenerationOutcome =
  | { status: "done"; plan: NutritionPlan }
  /** A cota da IA acabou: o pedido ficou na fila com esse id. */
  | { status: "queued"; generationId: string };

/**
 * Geração do treino e da dieta por IA, em pedidos separados. Recusa do
 * servidor (limite, perfil incompleto, avaliação não revisada) lança
 * BusinessRuleError com a mensagem dele.
 */
export interface PlanGenerationGateway {
  generateWorkout(userId: string, request: PlanGenerationRequest): Promise<WorkoutGenerationOutcome>;
  generateNutrition(userId: string, request: PlanGenerationRequest): Promise<NutritionGenerationOutcome>;
}

