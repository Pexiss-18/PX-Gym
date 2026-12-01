import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

/**
 * Tabela local (SQLite) dos registros de série — a fonte da verdade durante o
 * treino. Espelha o SetLog do domínio; sync_status controla o que ainda falta
 * empurrar pro Supabase (tabela set_logs, migration 0002).
 */
export const setLogs = sqliteTable(
  "set_logs",
  {
    id: text("id").primaryKey(),
    /** Dono da série; null = gravada antes da coluna existir (adotada no login). */
    userId: text("user_id"),
    sessionDate: text("session_date").notNull(),
    exerciseId: text("exercise_id").notNull(),
    exerciseName: text("exercise_name").notNull(),
    setNumber: integer("set_number").notNull(),
    targetReps: integer("target_reps").notNull(),
    previousLoadKg: real("previous_load_kg").notNull(),
    loadKg: real("load_kg").notNull(),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }).notNull(),
    // "deleted" = tombstone aguardando remoção no Supabase (só coluna text, sem migration)
    syncStatus: text("sync_status")
      .$type<"pending" | "synced" | "deleted">()
      .notNull()
      .default("pending"),
    /** Por que o servidor recusou a série na última tentativa. */
    syncError: text("sync_error"),
  },
  (t) => [
    index("set_logs_session_date_idx").on(t.sessionDate),
    index("set_logs_exercise_completed_idx").on(t.exerciseId, t.completedAt),
    index("set_logs_sync_status_idx").on(t.syncStatus),
  ],
);

export type SetLogRow = typeof setLogs.$inferSelect;

/**
 * Fotos de progresso — o arquivo mora no diretório de documentos do app
 * (local_uri); remote_path é a chave no Cloudflare R2 depois do upload.
 */
export const progressPhotos = sqliteTable(
  "progress_photos",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    localUri: text("local_uri").notNull(),
    remotePath: text("remote_path"),
    takenAt: integer("taken_at", { mode: "timestamp_ms" }).notNull(),
    note: text("note"),
    /** Onde a foto foi tirada; fica só no aparelho (não sobe pro Supabase). */
    latitude: real("latitude"),
    longitude: real("longitude"),
    /** "deleted" = tombstone: apagada aqui, falta remover na nuvem. */
    syncStatus: text("sync_status")
      .$type<"pending" | "synced" | "deleted">()
      .notNull()
      .default("pending"),
  },
  (t) => [
    index("progress_photos_user_taken_idx").on(t.userId, t.takenAt),
    index("progress_photos_sync_status_idx").on(t.syncStatus),
  ],
);

export type ProgressPhotoLocalRow = typeof progressPhotos.$inferSelect;

/**
 * Cópia do treino ativo gerado pela IA (workout_plans no Supabase), pra a aba
 * Treino abrir sem internet. Uma linha por pessoa; o plano vai em JSON.
 */
export const workoutPlanCache = sqliteTable("workout_plan_cache", {
  userId: text("user_id").primaryKey(),
  planId: text("plan_id").notNull(),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/** Cópia da dieta ativa (nutrition_plans no Supabase), no mesmo molde do treino. */
export const nutritionPlanCache = sqliteTable("nutrition_plan_cache", {
  userId: text("user_id").primaryKey(),
  planId: text("plan_id").notNull(),
  payload: text("payload").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * Relatórios do ciclo no aparelho, um JSON por ciclo e por conta (CicloJson do
 * @px/core). O status de cada item diz o que ainda falta enviar.
 */
export const ciclosLocais = sqliteTable(
  "ciclos_locais",
  {
    dono: text("dono").notNull(),
    id: text("id").notNull(),
    payload: text("payload").notNull(),
  },
  (t) => [primaryKey({ columns: [t.dono, t.id] })],
);
