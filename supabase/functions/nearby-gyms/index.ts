import "@supabase/functions-js/edge-runtime.d.ts";
import { withSupabase } from "@supabase/server";
import { z } from "zod";
import { buscarAcademias, RAIO_MAX, RAIO_MIN } from "../_shared/academias/places.ts";

const corpoSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radius: z.number().int().min(RAIO_MIN).max(RAIO_MAX),
});

function falha(status: number, error: string, code?: string): Response {
  return Response.json({ error, code }, { status });
}

/**
 * POST /nearby-gyms — academias perto de um ponto, pelo Google Places.
 *   { latitude, longitude, radius } → { gyms: [{ id, name, address, location }] }
 *
 * Só usuário logado (o JWT é conferido aqui, como nas outras funções). A
 * chave do Google fica no secret GOOGLE_PLACES_KEY; sem ela, 503
 * { code: "not_configured" } e o app cai pro OpenStreetMap.
 */
export default {
  fetch: withSupabase({ auth: "user" }, async (req) => {
    if (req.method !== "POST") return falha(405, "Use POST.");

    const chave = Deno.env.get("GOOGLE_PLACES_KEY");
    if (!chave) return falha(503, "Busca do Google não configurada.", "not_configured");

    const corpo = corpoSchema.safeParse(await req.json().catch(() => null));
    if (!corpo.success) return falha(400, "Dados do pedido inválidos.");
    const { latitude, longitude, radius } = corpo.data;

    try {
      const gyms = await buscarAcademias(chave, latitude, longitude, radius);
      return Response.json({ gyms });
    } catch (erro) {
      console.error("[nearby-gyms]", erro instanceof Error ? erro.message : erro);
      return falha(502, "A busca do Google não respondeu.", "upstream");
    }
  }),
};
