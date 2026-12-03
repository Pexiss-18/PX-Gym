import { ehAcademia, type GeoPoint, type Gym, type NearbyGymsFinder } from "@px/core";
import type { PxSupabaseClient } from "../client";
import { traduzirErroDaFuncao } from "../functions-error";

/**
 * Academias pelo Google Places, via Edge Function nearby-gyms (a chave do
 * Google fica no servidor). O Google cobre negócios que o OpenStreetMap não
 * tem, como academias de cidade pequena. O mesmo filtro do OSM tira pilates,
 * dança e afins. Falhou (função sem chave, Google fora)? Lança, e o
 * FirstAvailableGymFinder passa pra próxima fonte.
 */
export class SupabaseGymFinder implements NearbyGymsFinder {
  constructor(private readonly client: PxSupabaseClient) {}

  async search(center: GeoPoint, radiusMeters: number): Promise<Gym[]> {
    const { data, error } = await this.client.functions.invoke<{ gyms: Gym[] }>("nearby-gyms", {
      body: {
        latitude: center.latitude,
        longitude: center.longitude,
        radius: Math.round(radiusMeters),
      },
    });
    if (error) throw await traduzirErroDaFuncao(error);
    if (!data || !Array.isArray(data.gyms)) throw new Error("nearby-gyms respondeu vazio");
    return data.gyms.filter((gym) => ehAcademia({ name: gym.name }));
  }
}
