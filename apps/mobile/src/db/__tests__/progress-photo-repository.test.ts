import { ProgressPhoto } from "@px/core";
import { DrizzleProgressPhotoRepository } from "../progress-photo-repository";
import { createTestDb } from "./sqlite-test-db";

function capture(id: string, userId: string, takenAt: string) {
  return ProgressPhoto.capture({
    id,
    userId,
    localUri: `file:///docs/progress-photos/${id}.jpg`,
    takenAt: new Date(takenAt),
  });
}

describe("DrizzleProgressPhotoRepository (SQLite real)", () => {
  let dono: string | null;
  let repo: DrizzleProgressPhotoRepository;
  let close: () => void;

  beforeEach(() => {
    const testDb = createTestDb();
    dono = "u1";
    repo = new DrizzleProgressPhotoRepository(testDb.db, () => dono);
    close = testDb.close;
  });
  afterEach(() => close());

  it("foto nasce pending, sem caminho remoto", async () => {
    await repo.save(capture("p1", "u1", "2026-09-01T10:00:00Z"));

    const [pending] = await repo.pendingUpload();

    expect(pending!.syncStatus).toBe("pending");
    expect(pending!.remotePath).toBeNull();
    expect(pending!.localUri).toBe("file:///docs/progress-photos/p1.jpg");
  });

  it("markUploaded grava o caminho do bucket e tira da fila", async () => {
    await repo.save(capture("p1", "u1", "2026-09-01T10:00:00Z"));
    await repo.save(capture("p2", "u1", "2026-09-02T10:00:00Z"));

    await repo.markUploaded("p1", "u1/p1.jpg");

    expect((await repo.pendingUpload()).map((p) => p.id)).toEqual(["p2"]);
    const [latest, older] = await repo.listByUser("u1");
    expect(latest!.id).toBe("p2");
    expect(older!.remotePath).toBe("u1/p1.jpg");
    expect(older!.syncStatus).toBe("synced");
  });

  it("só as fotos de quem está logado entram na fila de envio e de remoção", async () => {
    await repo.save(capture("a", "u1", "2026-09-01T10:00:00Z"));
    await repo.save(capture("b", "u1", "2026-09-02T10:00:00Z"));
    await repo.markDeleted("b");

    dono = "u2";
    expect(await repo.pendingUpload()).toEqual([]);
    expect(await repo.pendingDeletion()).toEqual([]);

    dono = "u1";
    expect((await repo.pendingUpload()).map((p) => p.id)).toEqual(["a"]);
    expect((await repo.pendingDeletion()).map((p) => p.id)).toEqual(["b"]);
  });

  it("listByUser devolve só as do dono, da mais nova pra mais velha", async () => {
    await repo.save(capture("a", "u1", "2026-09-01T10:00:00Z"));
    await repo.save(capture("b", "u2", "2026-09-05T10:00:00Z"));
    await repo.save(capture("c", "u1", "2026-09-03T10:00:00Z"));

    expect((await repo.listByUser("u1")).map((p) => p.id)).toEqual(["c", "a"]);
  });

  it("guarda e devolve a posição de onde a foto foi tirada", async () => {
    await repo.save(
      ProgressPhoto.capture({
        id: "p9",
        userId: "u1",
        localUri: "file:///docs/progress-photos/p9.jpg",
        takenAt: new Date("2026-10-29T10:00:00Z"),
        location: { latitude: -23.5614, longitude: -46.6559 },
      }),
    );

    const [foto] = await repo.listByUser("u1");

    expect(foto!.location).toEqual({ latitude: -23.5614, longitude: -46.6559 });
  });

  it("foto sem posição continua sem posição", async () => {
    await repo.save(capture("p1", "u1", "2026-09-01T10:00:00Z"));

    const [foto] = await repo.listByUser("u1");

    expect(foto!.location).toBeNull();
  });

  it("apagada vira tombstone: sai da galeria, mas o id continua conhecido", async () => {
    await repo.save(capture("p1", "u1", "2026-09-01T10:00:00Z"));
    await repo.save(capture("p2", "u1", "2026-09-02T10:00:00Z"));

    await repo.markDeleted("p1");

    expect((await repo.listByUser("u1")).map((p) => p.id)).toEqual(["p2"]);
    expect((await repo.knownIds("u1")).sort()).toEqual(["p1", "p2"]);
    expect((await repo.pendingDeletion()).map((p) => p.id)).toEqual(["p1"]);
    expect((await repo.pendingUpload()).map((p) => p.id)).toEqual(["p2"]);
    expect((await repo.byId("p1"))!.syncStatus).toBe("deleted");
  });

  it("remove apaga a linha de vez", async () => {
    await repo.save(capture("p1", "u1", "2026-09-01T10:00:00Z"));
    await repo.markDeleted("p1");

    await repo.remove("p1");

    expect(await repo.byId("p1")).toBeNull();
    expect(await repo.knownIds("u1")).toEqual([]);
  });
});
