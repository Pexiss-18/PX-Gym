import type { LocationGateway } from "@px/core";
import { SupabaseAuthGateway } from "@px/db";
import { MODO_MOCK } from "@/lib/modo";
import { criarRelatoriosReais } from "@/lib/relatorios";
import { supabase } from "@/lib/supabase";
import { cryptoIds, systemClock } from "@/lib/system";
import {
  CHAVE_SESSAO,
  CHAVE_SESSAO_REAL,
  SessionStorageSecureStore,
} from "./auth/SessionStorageSecureStore";
import { criarComposicao } from "./composicao";
import { LocationGatewayExpo } from "./gateways/LocationGatewayExpo";
import { LocationGatewaySimulado, SENHA_DEMO } from "./memoria/gateways-simulados";
import type { ContaDemo } from "./screens/LoginScreen";

export { MODO_MOCK };

/*
 * Login e relatórios do ciclo são os reais (Supabase e SQLite). Com
 * EXPO_PUBLIC_MODO_MOCK=1, login por stub e relatórios em Map.
 */
export const composicao = criarComposicao({
  clock: systemClock,
  ids: cryptoIds,
  // Uma chave por modo: a sessão do stub (id "u-aluno") não pode ser
  // restaurada no modo real, onde o Supabase recusa o id e nada carrega.
  sessoes: new SessionStorageSecureStore(MODO_MOCK ? CHAVE_SESSAO : CHAVE_SESSAO_REAL),
  auth: MODO_MOCK ? undefined : new SupabaseAuthGateway(supabase),
  relatorios: MODO_MOCK ? undefined : criarRelatoriosReais(),
});

/** GPS do check-in: simulado no modo mock, o do aparelho fora dele. */
export const localizacao: LocationGateway = MODO_MOCK
  ? new LocationGatewaySimulado()
  : new LocationGatewayExpo();

export const CONTAS_DEMO: ContaDemo[] = MODO_MOCK
  ? [
      { rotulo: "Aluno", email: "aluno@pxgym.dev", senha: SENHA_DEMO },
      { rotulo: "Personal", email: "personal@pxgym.dev", senha: SENHA_DEMO },
      { rotulo: "Coordenação", email: "coordenacao@pxgym.dev", senha: SENHA_DEMO },
    ]
  : [];
