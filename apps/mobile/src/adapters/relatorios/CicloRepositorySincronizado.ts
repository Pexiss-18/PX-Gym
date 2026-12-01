import {
  TokenPersonal,
  cicloParaJson,
  itensDoCiclo,
  jsonParaAcompanhamento,
  jsonParaCiclo,
  mesclarCiclo,
  type Acompanhamento,
  type AcompanhamentoGateway,
  type AcompanhamentoProps,
  type AcompanhamentoRepository,
  type CicloAvaliacao,
  type CicloAvaliacaoRepository,
  type CicloJson,
  type CodigoPersonal,
  type ConnectivityStatus,
  type ItemJson,
  type ItemSincronizavel,
  type NovoCiclo,
  type SincronizacaoGateway,
  type TokenPersonalRepository,
} from "@px/core";

/** O lado do aparelho (SQLite). */
export interface CiclosLocais {
  listar(dono: string): Promise<CicloJson[]>;
  obter(dono: string, id: string): Promise<CicloJson | null>;
  gravar(dono: string, ciclo: CicloJson): Promise<void>;
  /** Apaga os ciclos da conta que não estão na lista. */
  manterSo(dono: string, ids: string[]): Promise<void>;
}

/** O lado do servidor (SupabaseCiclos no @px/db). */
export interface CiclosRemotos {
  listar(): Promise<CicloJson[]>;
  abrir(alunoNome: string, novo: NovoCiclo): Promise<CicloJson>;
  enviarItens(cicloId: string, itens: ItemJson[]): Promise<CicloJson>;
  decidir(cicloId: string, aprovar: boolean, motivo: string | null): Promise<CicloJson>;
  emitirCodigo(acompanhamentoId: string): Promise<CodigoPersonal>;
  revogarCodigo(acompanhamentoId: string): Promise<void>;
  consultarCodigo(codigo: string): Promise<{
    emitidoEm: string;
    expiraEm: string;
    revogadoEm: string | null;
    acompanhamento: AcompanhamentoProps;
  } | null>;
}

/** Rede ruim não pode segurar a tela: depois disso vale o que há no aparelho. */
const ESPERA_MS = 8_000;
/** Várias telas leem ao mesmo tempo; não precisa buscar a cada leitura. */
const INTERVALO_MS = 10_000;

/**
 * Relatórios do ciclo offline-first: as telas leem e escrevem no aparelho, e o
 * servidor manda quando responde (mesclarCiclo). Treino, avaliação e
 * assinatura sobem pela fila; aprovar e devolver são na hora, porque a decisão
 * da coordenação não pode existir só num aparelho.
 */
export class CicloRepositorySincronizado implements CicloAvaliacaoRepository {
  private ultima: { dono: string; em: number } | null = null;
  private fila: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly local: CiclosLocais,
    private readonly remoto: CiclosRemotos,
    private readonly conectividade: ConnectivityStatus,
    private readonly dono: () => string | null,
    private readonly agora: () => number = Date.now,
  ) {}

  async porId(id: string): Promise<CicloAvaliacao | null> {
    await this.puxar();
    const dono = this.dono();
    const json = dono ? await this.local.obter(dono, id) : null;
    return json ? jsonParaCiclo(json) : null;
  }

  async listarPorAluno(alunoId: string) {
    return (await this.listarTodos()).filter((c) => c.alunoId === alunoId);
  }

  async listarPorPersonal(personalId: string) {
    return (await this.listarTodos()).filter((c) => c.personalId === personalId);
  }

  async listarTodos(): Promise<CicloAvaliacao[]> {
    await this.puxar();
    const dono = this.dono();
    return dono ? (await this.local.listar(dono)).map(jsonParaCiclo) : [];
  }

  async salvar(ciclo: CicloAvaliacao): Promise<void> {
    const dono = this.dono();
    if (!dono) throw new Error("Ninguém logado.");
    await this.exclusivo(async () => {
      const anterior = await this.local.obter(dono, ciclo.id);
      if (!anterior) throw new Error("Ciclo não encontrado no aparelho.");
      const novo = cicloParaJson(ciclo, anterior);
      const decidiu =
        novo.status !== anterior.status && (novo.status === "aprovado" || novo.status === "devolvido");
      if (!decidiu) return this.local.gravar(dono, novo);

      const aprovar = novo.status === "aprovado";
      const motivo = aprovar ? null : (novo.devolucoes.at(-1)?.motivo ?? "");
      const doServidor = await this.remoto.decidir(ciclo.id, aprovar, motivo);
      return this.local.gravar(dono, mesclarCiclo(doServidor, null));
    });
  }

  async acompanhamento(id: string): Promise<Acompanhamento | null> {
    const dono = this.dono();
    if (!dono) return null;
    const ciclo = (await this.local.listar(dono)).find((c) => c.acompanhamentoId === id);
    return ciclo ? jsonParaAcompanhamento(ciclo.acompanhamento) : null;
  }

  /** Ciclo recém-aberto no servidor entra no aparelho. */
  async receber(json: CicloJson): Promise<void> {
    const dono = this.dono();
    if (dono) await this.exclusivo(() => this.local.gravar(dono, mesclarCiclo(json, null)));
  }

  /** Traz do servidor o que mudou. Falha é silenciosa: vale o do aparelho. */
  async puxar(forcar = false): Promise<void> {
    if (!(await this.conectividade.isOnline().catch(() => false))) return;
    const dono = this.dono();
    if (!dono) return;
    const recente = this.ultima?.dono === dono && this.agora() - this.ultima.em < INTERVALO_MS;
    if (recente && !forcar) return;
    this.ultima = { dono, em: this.agora() };
    try {
      const remotos = await comPrazo(this.remoto.listar(), ESPERA_MS);
      // Trocou a conta durante a busca: a resposta era da outra.
      if (this.dono() !== dono) return;
      await this.exclusivo(async () => {
        for (const remoto of remotos) {
          const mesclado = mesclarCiclo(remoto, await this.local.obter(dono, remoto.id));
          await this.local.gravar(dono, mesclado);
        }
        await this.local.manterSo(dono, remotos.map((c) => c.id));
      });
    } catch {
      // a próxima leitura tenta de novo
      this.ultima = null;
    }
  }

  /** Uma escrita por vez, senão a busca do servidor apagaria um salvamento. */
  private exclusivo<T>(tarefa: () => Promise<T>): Promise<T> {
    const resultado = this.fila.then(tarefa);
    this.fila = resultado.catch(() => undefined);
    return resultado;
  }
}

/** Códigos e acompanhamentos, no servidor. */
export class AcompanhamentosSincronizados
  implements AcompanhamentoRepository, AcompanhamentoGateway
{
  /** Vindo do código, antes de o personal ter qualquer ciclo no aparelho. */
  private doCodigo: AcompanhamentoProps | null = null;

  constructor(
    private readonly ciclos: CicloRepositorySincronizado,
    private readonly remoto: CiclosRemotos,
  ) {}

  async porId(id: string): Promise<Acompanhamento | null> {
    if (this.doCodigo?.id === id) return jsonParaAcompanhamento(this.doCodigo);
    return this.ciclos.acompanhamento(id);
  }

  async abrirCiclo(aluno: { id: string; nome: string }, novo: NovoCiclo): Promise<string> {
    const json = await this.remoto.abrir(aluno.nome, novo);
    await this.ciclos.receber(json);
    return json.id;
  }

  emitirCodigo(acompanhamentoId: string) {
    return this.remoto.emitirCodigo(acompanhamentoId);
  }

  revogarCodigo(acompanhamentoId: string) {
    return this.remoto.revogarCodigo(acompanhamentoId);
  }

  /** Visão de TokenPersonalRepository: o servidor é quem conhece os códigos. */
  readonly tokens: TokenPersonalRepository = {
    porToken: async (codigo) => {
      const achado = await this.remoto.consultarCodigo(codigo);
      if (!achado) return null;
      const a = (this.doCodigo = achado.acompanhamento);
      return TokenPersonal.restaurar({
        token: codigo,
        acompanhamentoId: a.id,
        personalId: a.personalId,
        personalNome: a.personalNome,
        emitidoEm: new Date(achado.emitidoEm),
        expiraEm: new Date(achado.expiraEm),
        revogadoEm: achado.revogadoEm ? new Date(achado.revogadoEm) : null,
      });
    },
    salvar: async () => {
      throw new Error("O código do personal só muda no servidor.");
    },
  };
}

/** Envia um item da fila. A assinatura leva junto o que ela está assinando. */
export class SincronizacaoGatewaySupabase implements SincronizacaoGateway {
  constructor(private readonly remoto: CiclosRemotos) {}

  async enviar(item: ItemSincronizavel, ciclo: CicloAvaliacao): Promise<void> {
    const pendentes = itensDoCiclo(ciclo).filter((i) => i.status !== "synced");
    const itens =
      item.tipo === "assinatura" ? pendentes : pendentes.filter((i) => i.chave === item.chave);
    if (itens.length > 0) await this.remoto.enviarItens(ciclo.id, itens);
  }
}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("tempo esgotado")), ms);
    promessa.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
