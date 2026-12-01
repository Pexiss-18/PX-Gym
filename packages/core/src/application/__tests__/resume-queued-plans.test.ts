import type { WorkoutPlan } from "../../domain/entities/workout-plan";
import { ResumeQueuedPlansUseCase } from "../use-cases/resume-queued-plans";
import { FakeConnectivity, FakePlanGenerationGateway, FakePlanGenerationLog } from "../../testing/fakes";

const TREINO: WorkoutPlan = {
  id: "w-1", userId: "u", name: "AB", rationale: ".", days: [], sources: [],
  createdAt: new Date("2026-12-01T10:00:00Z"),
};

function setup(online = true) {
  const log = new FakePlanGenerationLog();
  const gateway = new FakePlanGenerationGateway();
  const useCase = new ResumeQueuedPlansUseCase(log, gateway, new FakeConnectivity(online));
  return { log, gateway, useCase };
}

describe("ResumeQueuedPlansUseCase", () => {
  it("retoma o pedido que ficou na fila", async () => {
    const { log, gateway, useCase } = setup();
    log.records = [{ id: "g-1", part: "workout", status: "queued" }];
    gateway.respostas.push({ status: "done", plan: TREINO });

    expect(await useCase.execute("u")).toEqual({ done: ["workout"], queued: {} });
    expect(gateway.pedidos).toEqual([{ generationId: "g-1" }]);
  });

  it("não retoma pedido velho quando há um mais novo da mesma parte", async () => {
    const { log, gateway, useCase } = setup();
    log.records = [
      { id: "g-2", part: "workout", status: "done" },
      { id: "g-1", part: "workout", status: "queued" },
    ];
    expect(await useCase.execute("u")).toEqual({ done: [], queued: {} });
    expect(gateway.pedidos).toHaveLength(0);
  });

  it("cota ainda esgotada: informa o que continua esperando", async () => {
    const { log, gateway, useCase } = setup();
    log.records = [{ id: "g-3", part: "nutrition", status: "queued" }];
    gateway.respostasDieta.push({ status: "queued", generationId: "g-3" });
    expect(await useCase.execute("u")).toEqual({ done: [], queued: { nutrition: "g-3" } });
  });

  it("falha de uma parte não impede a outra", async () => {
    const { log, gateway, useCase } = setup();
    log.records = [
      { id: "g-4", part: "nutrition", status: "queued" },
      { id: "g-5", part: "workout", status: "queued" },
    ];
    gateway.generateWorkout = () => Promise.reject(new Error("502"));
    gateway.respostasDieta.push({ status: "queued", generationId: "g-4" });
    expect(await useCase.execute("u")).toEqual({ done: [], queued: { nutrition: "g-4" } });
  });

  it("sem internet não consulta nada", async () => {
    const { log, gateway, useCase } = setup(false);
    log.records = [{ id: "g-1", part: "workout", status: "queued" }];
    expect(await useCase.execute("u")).toEqual({ done: [], queued: {} });
    expect(gateway.pedidos).toHaveLength(0);
  });
});
