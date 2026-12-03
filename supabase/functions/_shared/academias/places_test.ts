import { assertEquals, assertRejects } from "@std/assert";
import { buscarAcademias, paraAcademias, PLACES_URL, PlacesIndisponivel } from "./places.ts";

Deno.test("traduz a resposta e descarta lugar sem nome ou sem posição", () => {
  const academias = paraAcademias({
    places: [
      {
        id: "abc",
        displayName: { text: " Scot Academia " },
        shortFormattedAddress: "R. Nossa Sra. do Rosário, 15",
        location: { latitude: -21.85, longitude: -45.29 },
      },
      { id: "sem-nome", location: { latitude: 1, longitude: 2 } },
      { id: "sem-posicao", displayName: { text: "X" } },
      { id: "sem-endereco", displayName: { text: "CBQ Fitness" }, location: { latitude: 3, longitude: 4 } },
    ],
  });
  assertEquals(academias, [
    {
      id: "google/abc",
      name: "Scot Academia",
      address: "R. Nossa Sra. do Rosário, 15",
      location: { latitude: -21.85, longitude: -45.29 },
    },
    { id: "google/sem-endereco", name: "CBQ Fitness", address: null, location: { latitude: 3, longitude: 4 } },
  ]);
  assertEquals(paraAcademias({}), []);
});

Deno.test("pede só os campos mínimos, com a chave no cabeçalho", async () => {
  let pedido: Request | null = null;
  const fakeFetch: typeof fetch = (input, init) => {
    pedido = new Request(input as string, init);
    return Promise.resolve(Response.json({ places: [] }));
  };
  assertEquals(await buscarAcademias("CHAVE", -21.85, -45.29, 4000, fakeFetch), []);
  const p = pedido as unknown as Request;
  assertEquals(p.url, PLACES_URL);
  assertEquals(p.headers.get("X-Goog-Api-Key"), "CHAVE");
  assertEquals(
    p.headers.get("X-Goog-FieldMask"),
    "places.id,places.displayName,places.shortFormattedAddress,places.location",
  );
  const corpo = await p.json();
  assertEquals(corpo.includedTypes, ["gym", "fitness_center"]);
  assertEquals(corpo.locationRestriction.circle, { center: { latitude: -21.85, longitude: -45.29 }, radius: 4000 });
});

Deno.test("erro do Google vira PlacesIndisponivel com o motivo", async () => {
  const fakeFetch: typeof fetch = () =>
    Promise.resolve(new Response('{"error":{"status":"PERMISSION_DENIED"}}', { status: 403 }));
  await assertRejects(
    () => buscarAcademias("CHAVE", 0, 0, 1000, fakeFetch),
    PlacesIndisponivel,
    "Places respondeu 403",
  );
});
