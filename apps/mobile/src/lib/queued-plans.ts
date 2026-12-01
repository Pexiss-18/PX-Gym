import { resumeQueuedPlansUseCase } from "./plans";
import { notifyDietReady, setQueuedDiet } from "./use-diet-plan";
import { reloadActivePlan, setQueuedGeneration } from "./use-workout-plan";

/** Cada tentativa pode gastar a cota da IA: no máximo uma a cada 15 minutos. */
const INTERVALO_MS = 15 * 60_000;
const ultima = new Map<string, number>();

/** Retoma a fila da IA sem propagar falha (mesmo contrato dos outros syncs). */
export async function tryResumeQueuedPlans(userId: string): Promise<void> {
  if (Date.now() - (ultima.get(userId) ?? 0) < INTERVALO_MS) return;
  ultima.set(userId, Date.now());
  try {
    const { done, queued } = await resumeQueuedPlansUseCase.execute(userId);
    if (done.includes("workout")) await reloadActivePlan(userId);
    else if (queued.workout) setQueuedGeneration(queued.workout, userId);
    if (done.includes("nutrition")) notifyDietReady(userId);
    else if (queued.nutrition) setQueuedDiet(userId, queued.nutrition);
  } catch {
    // servidor fora do ar: a próxima rodada tenta de novo
  }
}
