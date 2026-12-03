import { FindNearbyGymsUseCase } from "@px/core";
import { SupabaseGymFinder } from "@px/db";
import { LocationGatewayExpo } from "@/adapters/gateways/LocationGatewayExpo";
import { NearbyGymsCacheAsyncStorage } from "@/adapters/gateways/NearbyGymsCacheAsyncStorage";
import { FirstAvailableGymFinder } from "@/adapters/gateways/FirstAvailableGymFinder";
import { NominatimGymFinder } from "@/adapters/gateways/NominatimGymFinder";
import {
  OVERPASS_ESPELHOS,
  OVERPASS_PRINCIPAL,
  OverpassGymFinder,
} from "@/adapters/gateways/OverpassGymFinder";
import { supabase } from "./supabase";
import { systemClock } from "./system";

/*
 * Busca de academias pelo OpenStreetMap (grátis, sem chave): Overpass
 * principal, Nominatim e os espelhos do Overpass. Quando todos caem, a tela
 * mostra a última busca guardada no aparelho; quando a busca vem vazia, a tela
 * oferece abrir o Google Maps (só um link, sem custo).
 *
 * Google Places (desligado): a Edge Function nearby-gyms busca no Google com a
 * chave no servidor e cobre academias que o OSM não tem. Exige conta de
 * faturamento no Google Cloud. Pra ligar: publicar a função, salvar o secret
 * GOOGLE_PLACES_KEY no Supabase e definir EXPO_PUBLIC_BUSCA_GOOGLE=1.
 */
const BUSCA_GOOGLE = process.env.EXPO_PUBLIC_BUSCA_GOOGLE === "1";

export const findNearbyGymsUseCase = new FindNearbyGymsUseCase(
  new FirstAvailableGymFinder([
    ...(BUSCA_GOOGLE ? [new SupabaseGymFinder(supabase)] : []),
    new OverpassGymFinder([OVERPASS_PRINCIPAL]),
    new NominatimGymFinder(),
    new OverpassGymFinder(OVERPASS_ESPELHOS),
  ]),
  new LocationGatewayExpo(),
  { cache: new NearbyGymsCacheAsyncStorage(), clock: systemClock },
);
