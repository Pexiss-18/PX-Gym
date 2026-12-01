import type {
  ConnectivityStatus,
  PlanGenerationGateway,
  PlanGenerationLog,
  PlanPart,
} from "../../domain/contracts";

export type ResumeQueuedPlansResult = {
  /** Partes que ficaram prontas agora. */
  done: PlanPart[];
  /** Pedidos que continuam esperando a cota, por parte. */
  queued: Partial<Record<PlanPart, string>>;
};

/**
 * Retoma sozinho os pedidos que ficaram na fila quando a cota da IA acabou.
 * Só o pedido mais novo de cada parte: um pedido velho na fila não pode passar
 * por cima de um plano gerado depois dele.
 */
export class ResumeQueuedPlansUseCase {
  constructor(
    private readonly log: PlanGenerationLog,
    private readonly gateway: PlanGenerationGateway,
    private readonly connectivity: ConnectivityStatus,
  ) {}

  async execute(userId: string): Promise<ResumeQueuedPlansResult> {
    const result: ResumeQueuedPlansResult = { done: [], queued: {} };
    if (!(await this.connectivity.isOnline())) return result;

    const recent = await this.log.recent(userId);
    for (const part of ["workout", "nutrition"] as const) {
      const latest = recent.find((g) => g.part === part);
      if (latest?.status !== "queued") continue;
      try {
        const request = { generationId: latest.id };
        const outcome =
          part === "workout"
            ? await this.gateway.generateWorkout(userId, request)
            : await this.gateway.generateNutrition(userId, request);
        if (outcome.status === "done") {
          result.done.push(part);
        } else {
          result.queued[part] = outcome.generationId;
        }
      } catch {
        // Falhou de vez (o servidor registra o erro) ou a rede caiu: se ainda
        // estiver na fila, a próxima rodada acha de novo.
      }
    }
    return result;
  }
}
