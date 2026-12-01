import { SupabaseCiclos } from "@px/db";
import {
  AcompanhamentosSincronizados,
  CicloRepositorySincronizado,
  SincronizacaoGatewaySupabase,
} from "@/adapters/relatorios/CicloRepositorySincronizado";
import { PdfGatewayExpo } from "@/adapters/relatorios/PdfGatewayExpo";
import type { DependenciasRelatorios } from "@/adapters/composicao";
import { db } from "@/db";
import { DrizzleCiclosLocais } from "@/db/ciclos-locais";
import { supabase } from "./supabase";
import { netInfoConnectivity } from "./system";
import { codigoAtual, usuarioAtual } from "./usuario-atual";

/** Relatórios do ciclo no modo real: SQLite no aparelho, Supabase na nuvem. */
export function criarRelatoriosReais(): DependenciasRelatorios {
  const remoto = new SupabaseCiclos(supabase, codigoAtual);
  const ciclos = new CicloRepositorySincronizado(
    new DrizzleCiclosLocais(db),
    remoto,
    netInfoConnectivity,
    usuarioAtual,
  );
  const acompanhamentos = new AcompanhamentosSincronizados(ciclos, remoto);
  return {
    ciclos,
    acompanhamentos,
    gateway: acompanhamentos,
    tokens: acompanhamentos.tokens,
    sincronizacao: new SincronizacaoGatewaySupabase(remoto),
    conectividade: netInfoConnectivity,
    pdf: new PdfGatewayExpo(),
  };
}
