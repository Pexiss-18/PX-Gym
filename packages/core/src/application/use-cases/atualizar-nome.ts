import type { AuthFailure, AuthGateway, SessionStorage } from "../../domain/contracts";
import type { Sessao } from "../../domain/value-objects/sessao";

export const NOME_MIN = 2;
export const NOME_MAX = 60;

export type RecusaNome = "nome-invalido" | "sem-sessao" | AuthFailure;

export type ResultadoNome =
  | { status: "atualizado"; sessao: Sessao }
  | { status: "recusado"; motivo: RecusaNome };

/** Tira espaços das pontas e junta os repetidos: "  Ana   Paula " → "Ana Paula". */
export function normalizarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

/** Nome de exibição aceito: de 2 a 60 caracteres, com pelo menos uma letra. */
export function nomeValido(nome: string): boolean {
  const n = normalizarNome(nome);
  return n.length >= NOME_MIN && n.length <= NOME_MAX && /\p{L}/u.test(n);
}

/**
 * Troca o nome de exibição da pessoa logada: grava no provedor e atualiza a
 * sessão guardada no aparelho, pra o nome novo aparecer sem sair e entrar.
 */
export class AtualizarNomeUseCase {
  constructor(
    private readonly auth: AuthGateway,
    private readonly sessoes: SessionStorage,
  ) {}

  async execute(input: { nome: string }): Promise<ResultadoNome> {
    if (!nomeValido(input.nome)) return { status: "recusado", motivo: "nome-invalido" };
    const nome = normalizarNome(input.nome);

    const atual = await this.sessoes.carregar();
    if (!atual) return { status: "recusado", motivo: "sem-sessao" };

    const resposta = await this.auth.updateName(nome);
    if (!resposta.ok) return { status: "recusado", motivo: resposta.reason };

    const sessao: Sessao = { ...atual, usuario: { ...atual.usuario, nome } };
    await this.sessoes.salvar(sessao);
    return { status: "atualizado", sessao };
  }
}
