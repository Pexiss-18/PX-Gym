import type { SetLog } from "../../domain/entities/set-log";
import { RecordRejectedError } from "../../domain/errors";
import type {
  ConnectivityStatus,
  SetLogRepository,
  WorkoutSyncGateway,
} from "../../domain/contracts";

export type SyncResult =
  | { status: "offline"; synced: 0; removed: 0 }
  | { status: "nothing-to-sync"; synced: 0; removed: 0 }
  | { status: "synced"; synced: number; removed: number }
  /**
   * Havia rede, mas o backend recusou ou não respondeu. O que não foi
   * confirmado continua pending/tombstone; synced/removed contam o que chegou
   * a ser confirmado antes da falha.
   */
  | { status: "error"; synced: number; removed: number };

/**
 * Empurra os registros de série pendentes pro backend e resolve os
 * tombstones (séries desmarcadas depois de sincronizadas), removendo-os do
 * backend e só então do banco local. Chamado quando o NetInfo detecta conexão
 * de volta e no foreground do app. Se o push falhar, os registros continuam
 * pending — nada se perde — e o resultado "error" diferencia isso de estar
 * offline.
 *
 * Um registro recusado pelo servidor (RecordRejectedError) não segura os
 * outros: o lote é reenviado linha a linha e só o culpado fica pending, com o
 * motivo da recusa guardado.
 */
export class SyncPendingSetLogsUseCase {
  constructor(
    private readonly setLogs: SetLogRepository,
    private readonly gateway: WorkoutSyncGateway,
    private readonly connectivity: ConnectivityStatus,
  ) {}

  async execute(): Promise<SyncResult> {
    if (!(await this.connectivity.isOnline())) {
      return { status: "offline", synced: 0, removed: 0 };
    }

    const pending = await this.setLogs.pending();
    const deletedIds = await this.setLogs.deletedIds();
    if (pending.length === 0 && deletedIds.length === 0) {
      return { status: "nothing-to-sync", synced: 0, removed: 0 };
    }

    const push = await this.push(pending);
    if (push.synced.length > 0) await this.setLogs.markSynced(push.synced);
    // A rede caiu no meio: nada de insistir nas exclusões agora.
    if (push.interrupted) {
      return { status: "error", synced: push.synced.length, removed: 0 };
    }

    if (deletedIds.length > 0) {
      try {
        await this.gateway.deleteSetLogs(deletedIds);
      } catch {
        return { status: "error", synced: push.synced.length, removed: 0 };
      }
      await this.setLogs.remove(deletedIds);
    }

    return {
      status: push.rejected ? "error" : "synced",
      synced: push.synced.length,
      removed: deletedIds.length,
    };
  }

  /** Envia em lote; recusado, reenvia um a um pra isolar o registro culpado. */
  private async push(
    logs: SetLog[],
  ): Promise<{ synced: string[]; rejected: boolean; interrupted: boolean }> {
    if (logs.length === 0) return { synced: [], rejected: false, interrupted: false };
    try {
      await this.gateway.pushSetLogs(logs);
      return { synced: logs.map((l) => l.id), rejected: false, interrupted: false };
    } catch (error) {
      if (!(error instanceof RecordRejectedError)) {
        return { synced: [], rejected: false, interrupted: true };
      }
      if (logs.length === 1) {
        await this.setLogs.markRejected(logs[0]!.id, error.message);
        return { synced: [], rejected: true, interrupted: false };
      }
    }

    const synced: string[] = [];
    let rejected = false;
    for (const log of logs) {
      const one = await this.push([log]);
      synced.push(...one.synced);
      rejected ||= one.rejected;
      if (one.interrupted) return { synced, rejected, interrupted: true };
    }
    return { synced, rejected, interrupted: false };
  }
}
