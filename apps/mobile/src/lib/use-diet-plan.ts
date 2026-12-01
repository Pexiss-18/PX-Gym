import { useCallback, useState, useSyncExternalStore } from "react";
import type { NutritionGenerationOutcome, NutritionPlan, Resultado } from "@px/core";
import { useAuth } from "@/adapters/hooks/useAuth";
import { toGenerationError, type GenerationError } from "@/components/generation-feedback";
import { generateDietPlanUseCase, loadActiveNutritionPlanUseCase } from "./plans";
import { useRemote, type Remote } from "./remote";

/*
 * Aviso de que a dieta mudou fora da tela (a fila da IA andou sozinha) e o
 * pedido que continua esperando, por conta.
 */
type DietQueue = { userId: string | null; version: number; queuedGenerationId: string | null };
let queue: DietQueue = { userId: null, version: 0, queuedGenerationId: null };
const listeners = new Set<() => void>();

function updateQueue(patch: Partial<DietQueue>) {
  queue = { ...queue, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function useDietQueue(): DietQueue {
  return useSyncExternalStore(subscribe, () => queue);
}

export function setQueuedDiet(userId: string, queuedGenerationId: string | null) {
  updateQueue({ userId, queuedGenerationId });
}

/** Chegou dieta nova pela fila: quem mostra a dieta recarrega. */
export function notifyDietReady(userId: string) {
  updateQueue({ userId, queuedGenerationId: null, version: queue.version + 1 });
}

/** Dieta ativa: do servidor, ou a cópia do aparelho sem internet. */
export function useLatestPlan(): Remote<NutritionPlan | null> {
  const { version } = useDietQueue();
  // a versão muda a identidade da função, e o useRemote busca de novo
  const fetchPlan = useCallback(
    (userId: string) => {
      void version;
      return loadActiveNutritionPlanUseCase.execute(userId);
    },
    [version],
  );
  return useRemote(fetchPlan);
}

/**
 * Ações da dieta gerada por IA. `busy` enquanto a Edge Function trabalha
 * (pode levar até um minuto); `error` com a mensagem pronta; `generated` é a
 * dieta que acabou de sair, pra tela trocar sem esperar recarregar.
 */
export function useDietGeneration() {
  const { sessao } = useAuth();
  const userId = sessao?.usuario.id;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<GenerationError | null>(null);
  const [generated, setGenerated] = useState<NutritionPlan | null>(null);
  const fila = useDietQueue();
  const queuedGenerationId = fila.userId === userId ? fila.queuedGenerationId : null;
  // dieta que veio da fila é mais nova que a gerada nesta tela: vale a do servidor
  const [seenVersion, setSeenVersion] = useState(0);

  const run = useCallback(
    async (call: () => Promise<Resultado<NutritionGenerationOutcome>>): Promise<boolean> => {
      if (!userId || busy) return false;
      setBusy(true);
      setError(null);
      try {
        const r = await call();
        if (!r.ok) {
          setError(toGenerationError(r.erro.mensagem));
          return false;
        }
        if (r.valor.status === "done") {
          setGenerated(r.valor.plan);
          setSeenVersion(queue.version);
          setQueuedDiet(userId, null);
        } else {
          setQueuedDiet(userId, r.valor.generationId);
        }
        return true;
      } finally {
        setBusy(false);
      }
    },
    [userId, busy],
  );

  return {
    busy,
    error,
    generated: seenVersion === fila.version ? generated : null,
    queuedGenerationId,
    clearError: () => setError(null),
    generate: () => run(() => generateDietPlanUseCase.generate(userId!)),
    requestChange: (feedback: string) => run(() => generateDietPlanUseCase.requestChange(userId!, feedback)),
    resume: (generationId: string) => run(() => generateDietPlanUseCase.resume(userId!, generationId)),
  };
}
