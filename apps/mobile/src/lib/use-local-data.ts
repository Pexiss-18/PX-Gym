import { useMemo } from "react";
import { and, desc, eq, ne } from "drizzle-orm";
import { useLiveQuery } from "drizzle-orm/expo-sqlite";
import type { ProgressPhoto } from "@px/core";
import { useAuth } from "@/adapters/hooks/useAuth";
import { db } from "@/db";
import { rowToProgressPhoto } from "@/db/progress-photo-repository";
import { progressPhotos, setLogs } from "@/db/schema";

/*
 * Leituras reativas do SQLite pras telas de fotos e de configurações — mesmo
 * papel do use-workout-data: a consulta mora aqui, a tela só desenha.
 */

export type PendingSync = {
  /** Séries registradas que ainda não subiram. */
  sets: number;
  /** Das que não subiram, quantas o servidor recusou. */
  rejected: number;
  /** Séries desmarcadas e fotos apagadas (tombstones) aguardando remoção no backend. */
  removals: number;
  /** Fotos aguardando upload. */
  photos: number;
  allSynced: boolean;
};

/** Contagem ao vivo do que falta sincronizar (a "fila" é a coluna sync_status). */
export function usePendingSync(): PendingSync {
  const userId = useAuth().sessao?.usuario.id ?? "";
  const { data: unsyncedSets } = useLiveQuery(
    db
      .select({ status: setLogs.syncStatus, error: setLogs.syncError })
      .from(setLogs)
      .where(and(eq(setLogs.userId, userId), ne(setLogs.syncStatus, "synced"))),
    [userId],
  );
  const { data: unsyncedPhotos } = useLiveQuery(
    db
      .select({ status: progressPhotos.syncStatus })
      .from(progressPhotos)
      .where(and(eq(progressPhotos.userId, userId), ne(progressPhotos.syncStatus, "synced"))),
    [userId],
  );

  return useMemo(() => {
    const sets =
      unsyncedSets?.filter((r) => r.status === "pending").length ?? 0;
    const rejected =
      unsyncedSets?.filter((r) => r.status === "pending" && r.error !== null).length ?? 0;
    const removals =
      (unsyncedSets?.filter((r) => r.status === "deleted").length ?? 0) +
      (unsyncedPhotos?.filter((r) => r.status === "deleted").length ?? 0);
    const photos =
      unsyncedPhotos?.filter((r) => r.status === "pending").length ?? 0;
    return { sets, rejected, removals, photos, allSynced: sets + removals + photos === 0 };
  }, [unsyncedSets, unsyncedPhotos]);
}

/** Galeria do usuário, da foto mais nova pra mais velha, direto do aparelho. */
export function useProgressPhotos(userId: string): ProgressPhoto[] {
  const { data } = useLiveQuery(
    db
      .select()
      .from(progressPhotos)
      .where(
        and(
          eq(progressPhotos.userId, userId),
          ne(progressPhotos.syncStatus, "deleted"),
        ),
      )
      .orderBy(desc(progressPhotos.takenAt)),
    [userId],
  );
  return useMemo(() => (data ?? []).map(rowToProgressPhoto), [data]);
}
