import { Load, SetLog } from "@px/core";
import { DrizzleSetLogRepository } from "../set-log-repository";
import { setLogs } from "../schema";
import { createTestDb } from "./sqlite-test-db";

function makeLog(
  id: string,
  overrides: Partial<{
    exerciseId: string;
    sessionDate: string;
    setNumber: number;
    loadKg: number;
    completedAt: Date;
  }> = {},
): SetLog {
  return SetLog.create({
    id,
    sessionDate: overrides.sessionDate ?? "2026-09-11",
    exerciseId: overrides.exerciseId ?? "supino",
    exerciseName: "Supino reto",
    setNumber: overrides.setNumber ?? 1,
    targetReps: 8,
    previousLoad: Load.fromKg(60),
    load: Load.fromKg(overrides.loadKg ?? 62.5),
    completedAt: overrides.completedAt ?? new Date("2026-09-11T19:00:00Z"),
  });
}

describe("DrizzleSetLogRepository (SQLite real + migrations do app)", () => {
  let testDb: ReturnType<typeof createTestDb>;
  let dono: string | null;
  let repo: DrizzleSetLogRepository;
  let close: () => void;

  beforeEach(() => {
    testDb = createTestDb();
    dono = "u1";
    repo = new DrizzleSetLogRepository(testDb.db, () => dono);
    close = testDb.close;
  });
  afterEach(() => close());

  it("save + byId faz a volta completa linha ↔ entidade", async () => {
    const log = makeLog("a");
    await repo.save(log);

    const loaded = await repo.byId("a");

    expect(loaded).not.toBeNull();
    expect(loaded!.load.kg).toBe(62.5);
    expect(loaded!.previousLoad.kg).toBe(60);
    expect(loaded!.completedAt.toISOString()).toBe("2026-09-11T19:00:00.000Z");
    expect(loaded!.syncStatus).toBe("pending");
    expect(await repo.byId("nao-existe")).toBeNull();
  });

  it("duas contas no mesmo aparelho: nenhuma vê nem envia a série da outra", async () => {
    await repo.save(makeLog("do-u1"));
    await repo.save(makeLog("apagada-do-u1"));
    await repo.markDeleted(["apagada-do-u1"]);

    dono = "u2";
    expect(await repo.pending()).toEqual([]);
    expect(await repo.deletedIds()).toEqual([]);
    expect(await repo.bySessionDate("2026-09-11")).toEqual([]);
    expect(await repo.byExercise("supino")).toEqual([]);
    expect(await repo.lastLoadKgForExercise("supino")).toBeNull();

    dono = "u1";
    expect((await repo.pending()).map((l) => l.id)).toEqual(["do-u1"]);
  });

  it("séries de antes da coluna de dono ficam com a primeira conta que entrar", async () => {
    await repo.save(makeLog("antiga"));
    await testDb.db.update(setLogs).set({ userId: null });
    expect(await repo.pending()).toEqual([]);

    await repo.adoptOrphans();
    expect((await repo.pending()).map((l) => l.id)).toEqual(["antiga"]);

    dono = "u2";
    await repo.adoptOrphans();
    expect(await repo.pending()).toEqual([]);
  });

  it("sem ninguém logado não grava série sem dono", async () => {
    dono = null;
    await expect(repo.save(makeLog("x"))).rejects.toThrow("Ninguém logado");
  });

  it("motivo da recusa fica guardado e some quando a série sobe", async () => {
    const motivo = async () =>
      (await testDb.db.select({ e: setLogs.syncError }).from(setLogs))[0]!.e;
    await repo.save(makeLog("a"));
    await repo.markRejected("a", "carga inválida");
    expect(await motivo()).toBe("carga inválida");
    expect(await repo.pending()).toHaveLength(1);

    await repo.markSynced(["a"]);
    expect(await motivo()).toBeNull();
  });

  it("save de novo com o mesmo id atualiza em vez de duplicar", async () => {
    await repo.save(makeLog("a"));
    await repo.save((await repo.byId("a"))!.markSynced());

    expect(await repo.pending()).toHaveLength(0);
    expect((await repo.byId("a"))!.syncStatus).toBe("synced");
  });

  it("pending lista só o que falta enviar, na ordem de conclusão", async () => {
    await repo.save(makeLog("b", { completedAt: new Date("2026-09-11T19:05:00Z") }));
    await repo.save(makeLog("a", { completedAt: new Date("2026-09-11T19:00:00Z") }));
    await repo.save(makeLog("c"));
    await repo.markSynced(["c"]);

    expect((await repo.pending()).map((l) => l.id)).toEqual(["a", "b"]);
  });

  it("tombstone some das leituras mas continua visível pro sync", async () => {
    await repo.save(makeLog("a", { setNumber: 1, loadKg: 60 }));
    await repo.save(
      makeLog("b", {
        setNumber: 2,
        loadKg: 70,
        completedAt: new Date("2026-09-11T19:10:00Z"),
      }),
    );
    await repo.markSynced(["a", "b"]);
    await repo.markDeleted(["b"]);

    expect(await repo.deletedIds()).toEqual(["b"]);
    expect((await repo.bySessionDate("2026-09-11")).map((l) => l.id)).toEqual([
      "a",
    ]);
    expect((await repo.byExercise("supino")).map((l) => l.id)).toEqual(["a"]);
    // a carga do tombstone (70) não pode virar "carga anterior"
    expect(await repo.lastLoadKgForExercise("supino")).toBe(60);
    expect(await repo.pending()).toHaveLength(0);
  });

  it("remove apaga de vez", async () => {
    await repo.save(makeLog("a"));
    await repo.markDeleted(["a"]);
    await repo.remove(["a"]);

    expect(await repo.byId("a")).toBeNull();
    expect(await repo.deletedIds()).toEqual([]);
  });

  it("lastLoadKgForExercise pega a mais recente do exercício certo", async () => {
    await repo.save(
      makeLog("velha", { loadKg: 50, completedAt: new Date("2026-09-01T10:00:00Z") }),
    );
    await repo.save(
      makeLog("nova", { loadKg: 65, completedAt: new Date("2026-09-10T10:00:00Z") }),
    );
    await repo.save(
      makeLog("outro", {
        exerciseId: "agachamento",
        loadKg: 120,
        completedAt: new Date("2026-09-11T10:00:00Z"),
      }),
    );

    expect(await repo.lastLoadKgForExercise("supino")).toBe(65);
    expect(await repo.lastLoadKgForExercise("remada")).toBeNull();
  });

  it("listas vazias nas operações em lote são no-op", async () => {
    await repo.save(makeLog("a"));
    await repo.markSynced([]);
    await repo.markDeleted([]);
    await repo.remove([]);

    expect(await repo.pending()).toHaveLength(1);
  });
});
