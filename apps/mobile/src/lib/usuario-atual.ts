import type { Sessao } from "@px/core";

/*
 * Quem está logado, pro código fora do React (repositórios e sync). O layout
 * raiz atualiza a cada mudança de sessão.
 */
let atual: Sessao | null = null;

export function definirSessaoAtual(sessao: Sessao | null): void {
  atual = sessao;
}

export const usuarioAtual = (): string | null => atual?.usuario.id ?? null;

const PREFIXO_CODIGO = "token:";

/** Código do personal que entrou sem conta; null pra quem tem conta. */
export function codigoAtual(): string | null {
  return atual?.token.startsWith(PREFIXO_CODIGO) ? atual.token.slice(PREFIXO_CODIGO.length) : null;
}
