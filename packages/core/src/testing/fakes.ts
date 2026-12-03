import type { SetLog } from "../domain/entities/set-log";
import type { ProgressPhoto } from "../domain/entities/progress-photo";
import type { BodyAssessment } from "../domain/entities/body-assessment";
import type { TrainingProfile } from "../domain/entities/training-profile";
import type { WorkoutPlan } from "../domain/entities/workout-plan";
import type { NutritionPlan } from "../domain/entities/nutrition-plan";
import type { Gym } from "../domain/entities/gym";
import type { GeoPoint } from "../domain/value-objects/geo";
import { LocationUnavailableError, RecordRejectedError } from "../domain/errors";
import type {
  AssessmentRepository,
  AssessmentPdfReader,
  PdfAssessmentReading,
  PlanGenerationGateway,
  PlanGenerationRequest,
  TrainingProfileRepository,
  WorkoutGenerationOutcome,
  NutritionGenerationOutcome,
  WorkoutPlanCache,
  NutritionPlanCache,
  PlanGenerationLog,
  PlanGenerationRecord,
  AuthStepOutcome,
  ChangePasswordOutcome,
  AuthGateway,
  Clock,
  ConnectivityStatus,
  IdGenerator,
  LocationGateway,
  LocationPermission,
  NearbyGymsCache,
  NearbyGymsFinder,
  NearbyGymsSnapshot,
  LocalPhotoFiles,
  NutritionPlanRepository,
  ProgressPhotoCloud,
  ProgressPhotoRepository,
  ProgressPhotoUploader,
  RemoteProgressPhoto,
  SetLogRepository,
  SignInOutcome,
  SignUpOutcome,
  WorkoutSyncGateway,
} from "../domain/contracts";

export class FixedClock implements Clock {
  constructor(private readonly date: Date) {}
  now() {
    return this.date;
  }
}

export class SequenceIds implements IdGenerator {
  private n = 0;
  next() {
    return `id-${++this.n}`;
  }
}

export class FakeConnectivity implements ConnectivityStatus {
  constructor(public online: boolean) {}
  async isOnline() {
    return this.online;
  }
}

export class InMemorySetLogs implements SetLogRepository {
  logs: SetLog[] = [];

  async save(log: SetLog) {
    this.logs.push(log);
  }
  async byId(id: string) {
    return this.logs.find((l) => l.id === id) ?? null;
  }
  async pending() {
    return this.logs.filter((l) => l.syncStatus === "pending");
  }
  async markSynced(ids: string[]) {
    this.logs = this.logs.map((l) =>
      ids.includes(l.id) ? l.markSynced() : l,
    );
  }
  rejections = new Map<string, string>();
  async markRejected(id: string, reason: string) {
    this.rejections.set(id, reason);
  }
  async markDeleted(ids: string[]) {
    this.logs = this.logs.map((l) =>
      ids.includes(l.id) ? l.markDeleted() : l,
    );
  }
  async deletedIds() {
    return this.logs
      .filter((l) => l.syncStatus === "deleted")
      .map((l) => l.id);
  }
  async remove(ids: string[]) {
    this.logs = this.logs.filter((l) => !ids.includes(l.id));
  }
  async lastLoadKgForExercise(exerciseId: string) {
    const forExercise = this.logs.filter(
      (l) => l.exerciseId === exerciseId && l.syncStatus !== "deleted",
    );
    const last = forExercise[forExercise.length - 1];
    return last ? last.load.kg : null;
  }
  async bySessionDate(sessionDate: string) {
    return this.logs.filter(
      (l) => l.sessionDate === sessionDate && l.syncStatus !== "deleted",
    );
  }
  async byExercise(exerciseId: string) {
    return this.logs.filter(
      (l) => l.exerciseId === exerciseId && l.syncStatus !== "deleted",
    );
  }
}

export class FakeSyncGateway implements WorkoutSyncGateway {
  pushed: SetLog[][] = [];
  deleted: string[][] = [];
  failNext = false;
  /** Ids que o servidor recusa; o lote que tiver um deles é recusado inteiro. */
  rejectIds = new Set<string>();
  /** Ids em que a rede cai. */
  dropIds = new Set<string>();

  async pushSetLogs(logs: SetLog[]) {
    if (logs.some((l) => this.rejectIds.has(l.id))) throw new RecordRejectedError("recusado");
    if (logs.some((l) => this.dropIds.has(l.id))) throw new Error("network down");
    if (this.failNext) {
      this.failNext = false;
      throw new Error("network down");
    }
    this.pushed.push(logs);
  }

  async deleteSetLogs(ids: string[]) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("network down");
    }
    this.deleted.push(ids);
  }
}

export class InMemoryPhotos implements ProgressPhotoRepository {
  photos: ProgressPhoto[] = [];

  async save(photo: ProgressPhoto) {
    this.photos.push(photo);
  }
  async pendingUpload() {
    return this.photos.filter((p) => p.syncStatus === "pending");
  }
  async markUploaded(id: string, remotePath: string) {
    this.photos = this.photos.map((p) =>
      p.id === id ? p.markUploaded(remotePath) : p,
    );
  }
  async listByUser(userId: string) {
    return this.photos.filter(
      (p) => p.userId === userId && p.syncStatus !== "deleted",
    );
  }
  async byId(id: string) {
    return this.photos.find((p) => p.id === id) ?? null;
  }
  async knownIds(userId: string) {
    return this.photos.filter((p) => p.userId === userId).map((p) => p.id);
  }
  async markDeleted(id: string) {
    this.photos = this.photos.map((p) => (p.id === id ? p.markDeleted() : p));
  }
  async pendingDeletion() {
    return this.photos.filter((p) => p.syncStatus === "deleted");
  }
  async remove(id: string) {
    this.photos = this.photos.filter((p) => p.id !== id);
  }
}

/** Nuvem falsa: `remote` é o que está no bucket; `failNext` derruba uma chamada. */
export class FakePhotoCloud implements ProgressPhotoCloud {
  removed: string[] = [];
  downloads = 0;
  failNext = false;

  constructor(public remote: RemoteProgressPhoto[] = []) {}

  private maybeFail() {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("network down");
    }
  }

  async list(userId: string) {
    return this.remote.filter((r) => r.userId === userId);
  }
  async download(photo: RemoteProgressPhoto) {
    this.maybeFail();
    this.downloads++;
    return `file:///docs/progress-photos/${photo.id}.jpg`;
  }
  async remove(photo: ProgressPhoto) {
    this.maybeFail();
    this.removed.push(photo.id);
    this.remote = this.remote.filter((r) => r.id !== photo.id);
  }
}

export class FakePhotoFiles implements LocalPhotoFiles {
  removed: string[] = [];
  remove(localUri: string) {
    this.removed.push(localUri);
  }
}

export class FakeUploader implements ProgressPhotoUploader {
  uploads = 0;
  attempts = 0;
  failNext = false;
  /** Erro devolvido em todas as tentativas (ex.: nuvem cheia). */
  failWith: Error | null = null;

  async upload(photo: ProgressPhoto) {
    this.attempts++;
    if (this.failWith) throw this.failWith;
    if (this.failNext) {
      this.failNext = false;
      throw new Error("upload failed");
    }
    this.uploads++;
    return `${photo.userId}/progress/${photo.id}.jpg`;
  }
}

export class InMemoryAssessments implements AssessmentRepository {
  constructor(public assessments: BodyAssessment[] = []) {}

  async byId(id: string) {
    return this.assessments.find((a) => a.id === id) ?? null;
  }
  async listByUser(userId: string) {
    return this.assessments.filter((a) => a.userId === userId);
  }
  async latestReviewed(userId: string) {
    return (
      this.assessments
        .filter((a) => a.userId === userId && a.status === "reviewed")
        .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime())[0] ??
      null
    );
  }
  async createManual(assessment: BodyAssessment) {
    this.assessments.push(assessment);
    return assessment;
  }
}

/**
 * GPS falso: `position` null simula aparelho sem fix; `onRequest` é a
 * resposta do "diálogo" de permissão.
 */
export class FakeLocation implements LocationGateway {
  requests = 0;

  constructor(
    public current: LocationPermission,
    public position: GeoPoint | null,
    public onRequest: LocationPermission = current,
  ) {}

  async permission() {
    return this.current;
  }
  async requestPermission() {
    this.requests++;
    this.current = this.onRequest;
    return this.current;
  }
  async currentPosition() {
    if (!this.position) throw new LocationUnavailableError("sem fix de GPS");
    return this.position;
  }
}

export class FakeGymFinder implements NearbyGymsFinder {
  searches: { center: GeoPoint; radiusMeters: number }[] = [];
  failNext = false;

  constructor(private readonly gyms: Gym[]) {}

  async search(center: GeoPoint, radiusMeters: number) {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("overpass fora do ar");
    }
    this.searches.push({ center, radiusMeters });
    return this.gyms;
  }
}

/** Provedor de identidade falso: responde o que o cenário configurar. */
export class FakeAuthGateway implements AuthGateway {
  calls: { op: "signIn" | "signUp" | "changePassword" | "requestReset" | "verifyCode"; email: string }[] = [];
  signInOutcome: SignInOutcome = {
    ok: true,
    sessao: {
      usuario: { id: "u-aluno", nome: "Paulo", email: "paulo@exemplo.com", papel: "aluno" },
      token: "tok-123",
      expiraEm: null,
    },
  };
  signUpOutcome: SignUpOutcome = { ok: true, needsConfirmation: false };
  changePasswordOutcome: ChangePasswordOutcome = { ok: true };
  signedOut = false;

  async signIn(email: string) {
    this.calls.push({ op: "signIn", email });
    return this.signInOutcome;
  }
  async signUp(email: string) {
    this.calls.push({ op: "signUp", email });
    return this.signUpOutcome;
  }
  async changePassword(email: string) {
    this.calls.push({ op: "changePassword", email });
    return this.changePasswordOutcome;
  }
  recoveryOutcome: AuthStepOutcome = { ok: true };
  newPassword: string | null = null;
  async requestPasswordReset(email: string) {
    this.calls.push({ op: "requestReset", email });
    return this.recoveryOutcome;
  }
  async verifyRecoveryCode(email: string) {
    this.calls.push({ op: "verifyCode", email });
    return this.recoveryOutcome;
  }
  async setRecoveredPassword(next: string) {
    if (this.recoveryOutcome.ok) this.newPassword = next;
    return this.recoveryOutcome;
  }
  providerSession: "active" | "missing" | "unknown" = "active";
  async sessionStatus() {
    return this.providerSession;
  }
  updateNameOutcome: AuthStepOutcome = { ok: true };
  names: string[] = [];
  async updateName(name: string) {
    if (this.updateNameOutcome.ok) this.names.push(name);
    return this.updateNameOutcome;
  }
  async signOut() {
    this.signedOut = true;
  }
}

export class InMemoryPlans implements NutritionPlanRepository {
  plans: NutritionPlan[] = [];

  async save(plan: NutritionPlan) {
    this.plans.push(plan);
  }
  async latestForUser(userId: string) {
    return this.plans.filter((p) => p.userId === userId).slice(-1)[0] ?? null;
  }
  async byAssessment(assessmentId: string) {
    return this.plans.find((p) => p.assessmentId === assessmentId) ?? null;
  }
}

export class InMemoryTrainingProfiles implements TrainingProfileRepository {
  profiles = new Map<string, TrainingProfile>();
  async get(userId: string) {
    return this.profiles.get(userId) ?? null;
  }
  async save(profile: TrainingProfile) {
    this.profiles.set(profile.userId, profile);
  }
}

/** Serve tanto de "servidor" quanto de cópia no aparelho nos testes. */
export class InMemoryWorkoutPlans implements WorkoutPlanCache {
  plans = new Map<string, WorkoutPlan>();
  async get(userId: string) {
    return this.plans.get(userId) ?? null;
  }
  async put(plan: WorkoutPlan) {
    this.plans.set(plan.userId, plan);
  }
  async clear(userId: string) {
    this.plans.delete(userId);
  }
}

/** Serve tanto de "servidor" quanto de cópia no aparelho nos testes. */
export class InMemoryNutritionPlans implements NutritionPlanCache {
  plans = new Map<string, NutritionPlan>();
  async latestForUser(userId: string) {
    return this.plans.get(userId) ?? null;
  }
  async put(plan: NutritionPlan) {
    this.plans.set(plan.userId, plan);
  }
  async clear(userId: string) {
    this.plans.delete(userId);
  }
}

export class FakePlanGenerationLog implements PlanGenerationLog {
  records: PlanGenerationRecord[] = [];
  async recent() {
    return this.records;
  }
}

/** Geração falsa: responde na ordem de `respostas`; `erro` faz a próxima falhar. */
export class FakePlanGenerationGateway implements PlanGenerationGateway {
  pedidos: PlanGenerationRequest[] = [];
  respostas: WorkoutGenerationOutcome[] = [];
  respostasDieta: NutritionGenerationOutcome[] = [];
  erro: Error | null = null;
  async generateWorkout(_userId: string, request: PlanGenerationRequest) {
    this.pedidos.push(request);
    if (this.erro) throw this.erro;
    const resposta = this.respostas.shift();
    if (!resposta) throw new Error("sem resposta configurada");
    return resposta;
  }
  async generateNutrition(_userId: string, request: PlanGenerationRequest) {
    this.pedidos.push(request);
    if (this.erro) throw this.erro;
    const resposta = this.respostasDieta.shift();
    if (!resposta) throw new Error("sem resposta configurada");
    return resposta;
  }
}


/** Leitura falsa de PDF: devolve `resposta` ou lança `erro`. */
export class FakeAssessmentPdfReader implements AssessmentPdfReader {
  lidos: Uint8Array[] = [];
  erro: Error | null = null;
  constructor(public resposta: PdfAssessmentReading) {}
  async read(_userId: string, pdf: Uint8Array) {
    this.lidos.push(pdf);
    if (this.erro) throw this.erro;
    return this.resposta;
  }
}

export class FakeGymsCache implements NearbyGymsCache {
  snapshot: NearbyGymsSnapshot | null = null;

  async save(snapshot: NearbyGymsSnapshot) {
    this.snapshot = snapshot;
  }

  async load() {
    return this.snapshot;
  }
}
