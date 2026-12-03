import type { PxSupabaseClient } from "../client";
import { SupabaseGymFinder } from "../repositories/nearby-gyms";

function fakeClient(resposta: { data: unknown; error: unknown }) {
  const invoke = jest.fn(async () => resposta);
  return { client: { functions: { invoke } } as unknown as PxSupabaseClient, invoke };
}

const academia = (name: string) => ({
  id: `google/${name}`,
  name,
  address: null,
  location: { latitude: -21.85, longitude: -45.29 },
});

describe("SupabaseGymFinder", () => {
  it("chama a nearby-gyms com o centro e o raio, e tira o que não é academia", async () => {
    const { client, invoke } = fakeClient({
      data: { gyms: [academia("Scot Academia"), academia("Studio Pilates Bem Estar"), academia("CBQ FITNESS")] },
      error: null,
    });
    const gyms = await new SupabaseGymFinder(client).search({ latitude: -21.85, longitude: -45.29 }, 4000.4);
    expect(invoke).toHaveBeenCalledWith("nearby-gyms", {
      body: { latitude: -21.85, longitude: -45.29, radius: 4000 },
    });
    expect(gyms.map((g) => g.name)).toEqual(["Scot Academia", "CBQ FITNESS"]);
  });

  it("função fora (sem chave, Google caiu) lança, pra a próxima fonte assumir", async () => {
    const { client } = fakeClient({ data: null, error: new Error("503") });
    await expect(new SupabaseGymFinder(client).search({ latitude: 0, longitude: 0 }, 1000)).rejects.toThrow();
  });

  it("resposta sem lista também lança", async () => {
    const { client } = fakeClient({ data: {}, error: null });
    await expect(new SupabaseGymFinder(client).search({ latitude: 0, longitude: 0 }, 1000)).rejects.toThrow(
      "nearby-gyms respondeu vazio",
    );
  });
});
