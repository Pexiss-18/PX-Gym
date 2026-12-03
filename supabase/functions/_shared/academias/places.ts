/**
 * Academias perto de um ponto pela Places API (New) do Google — Nearby Search.
 * Roda só no servidor: a chave (secret GOOGLE_PLACES_KEY) nunca vai pro app,
 * que é de repositório público.
 *
 * Custo: a FieldMask pede só id, nome, endereço curto e posição (o mínimo pra
 * lista e o mapa). Coloque uma cota diária na chave no Google Cloud pra o
 * gasto nunca passar da faixa gratuita.
 */

export const PLACES_URL = "https://places.googleapis.com/v1/places:searchNearby";
export const RAIO_MIN = 500;
export const RAIO_MAX = 10_000;

const FIELD_MASK = "places.id,places.displayName,places.shortFormattedAddress,places.location";

export type Academia = {
  id: string;
  name: string;
  address: string | null;
  location: { latitude: number; longitude: number };
};

type RespostaPlaces = {
  places?: {
    id?: string;
    displayName?: { text?: string };
    shortFormattedAddress?: string;
    location?: { latitude?: number; longitude?: number };
  }[];
};

export class PlacesIndisponivel extends Error {}

/** Corpo do pedido: academias (gym e fitness_center), as mais perto primeiro. */
export function pedidoNearby(latitude: number, longitude: number, raio: number) {
  return {
    includedTypes: ["gym", "fitness_center"],
    maxResultCount: 20,
    rankPreference: "DISTANCE",
    languageCode: "pt-BR",
    regionCode: "BR",
    locationRestriction: { circle: { center: { latitude, longitude }, radius: raio } },
  };
}

/** Resposta do Google → academias com nome e posição (o resto é descartado). */
export function paraAcademias(resposta: RespostaPlaces): Academia[] {
  const academias: Academia[] = [];
  for (const lugar of resposta.places ?? []) {
    const nome = lugar.displayName?.text?.trim();
    const lat = lugar.location?.latitude;
    const lon = lugar.location?.longitude;
    if (!lugar.id || !nome || typeof lat !== "number" || typeof lon !== "number") continue;
    academias.push({
      // prefixo próprio: não colide com os ids do OpenStreetMap ("node/123")
      id: `google/${lugar.id}`,
      name: nome,
      address: lugar.shortFormattedAddress?.trim() || null,
      location: { latitude: lat, longitude: lon },
    });
  }
  return academias;
}

export async function buscarAcademias(
  chave: string,
  latitude: number,
  longitude: number,
  raio: number,
  fazerFetch: typeof fetch = fetch,
): Promise<Academia[]> {
  const resposta = await fazerFetch(PLACES_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": chave,
      "X-Goog-FieldMask": FIELD_MASK,
    },
    body: JSON.stringify(pedidoNearby(latitude, longitude, raio)),
  });
  if (!resposta.ok) {
    // O corpo do Google explica (chave inválida, API desligada, cota): vai pro log.
    const detalhe = await resposta.text().catch(() => "");
    throw new PlacesIndisponivel(`Places respondeu ${resposta.status}: ${detalhe.slice(0, 300)}`);
  }
  return paraAcademias((await resposta.json()) as RespostaPlaces);
}
