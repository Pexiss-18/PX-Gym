import { BusinessRuleError, type AcompanhamentoProps, type CicloJson, type CodigoPersonal, type ItemJson, type NovoCiclo } from "@px/core";
import type { PxSupabaseClient } from "../client";

export type CodigoConsultado = {
  emitidoEm: string;
  expiraEm: string;
  revogadoEm: string | null;
  acompanhamento: AcompanhamentoProps;
};

/**
 * Relatório do ciclo no Supabase: só funções (migration 0009), que conferem
 * quem pede. `codigo` devolve o código do personal quando a sessão é dele.
 */
export class SupabaseCiclos {
  constructor(
    private readonly client: PxSupabaseClient,
    private readonly codigo: () => string | null,
  ) {}

  async listar(): Promise<CicloJson[]> {
    return this.chamar<CicloJson[]>("listar_ciclos", { p_codigo: this.codigo() });
  }

  async abrir(alunoNome: string, novo: NovoCiclo): Promise<CicloJson> {
    return this.chamar<CicloJson>("abrir_ciclo", { p_dados: { ...novo, alunoNome } });
  }

  async enviarItens(cicloId: string, itens: ItemJson[]): Promise<CicloJson> {
    return this.chamar<CicloJson>("enviar_itens_ciclo", {
      p_ciclo: cicloId,
      p_itens: itens.map(({ chave, tipo, dados }) => ({ chave, tipo, dados })),
      p_codigo: this.codigo(),
    });
  }

  async decidir(cicloId: string, aprovar: boolean, motivo: string | null): Promise<CicloJson> {
    return this.chamar<CicloJson>("decidir_ciclo", { p_ciclo: cicloId, p_aprovar: aprovar, p_motivo: motivo });
  }

  async emitirCodigo(acompanhamentoId: string): Promise<CodigoPersonal> {
    const r = await this.chamar<{ codigo: string; expiraEm: string }>("emitir_codigo_personal", {
      p_acompanhamento: acompanhamentoId,
    });
    return { codigo: r.codigo, expiraEm: new Date(r.expiraEm) };
  }

  async revogarCodigo(acompanhamentoId: string): Promise<void> {
    await this.chamar("revogar_codigo_personal", { p_acompanhamento: acompanhamentoId });
  }

  async consultarCodigo(codigo: string): Promise<CodigoConsultado | null> {
    return this.chamar<CodigoConsultado | null>("consultar_codigo_personal", { p_codigo: codigo });
  }

  private async chamar<T>(funcao: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(funcao, args);
    if (!error) return data as T;
    // Sem sessão válida o Postgres recusa a função, em inglês.
    if (/^permission denied/.test(error.message)) {
      throw new BusinessRuleError("Sua sessão expirou. Saia e entre de novo.");
    }
    // P0001 = raise exception da função, com mensagem escrita pra pessoa.
    if (error.code === "P0001" || error.code === "42501") throw new BusinessRuleError(error.message);
    throw new Error("Não deu pra falar com o servidor. Confira sua internet e tente de novo.");
  }
}
