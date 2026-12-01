import {
  Acompanhamento,
  CicloAvaliacao,
  TokenPersonal,
  type AcompanhamentoGateway,
  type AcompanhamentoProps,
  type AcompanhamentoRepository,
  type CicloAvaliacaoProps,
  type CicloAvaliacaoRepository,
  type Clock,
  type IdGenerator,
  type NovoCiclo,
  type TokenPersonalProps,
  type TokenPersonalRepository,
} from "@px/core";

/*
 * Repositórios do modo mock e dos testes: um Map no lugar do banco. Guardam
 * PROPS, não instâncias — cada leitura reidrata um agregado novo, igual um
 * banco faria. No modo real quem implementa as mesmas interfaces é o
 * CicloRepositorySincronizado (SQLite + Supabase); nenhum use case muda.
 */

export class CicloAvaliacaoRepositoryMemoria implements CicloAvaliacaoRepository {
  private readonly dados = new Map<string, CicloAvaliacaoProps>();

  constructor(iniciais: CicloAvaliacao[] = []) {
    for (const c of iniciais) this.dados.set(c.id, c.toProps());
  }

  async salvar(ciclo: CicloAvaliacao) {
    this.dados.set(ciclo.id, ciclo.toProps());
  }
  async porId(id: string) {
    const props = this.dados.get(id);
    return props ? CicloAvaliacao.restaurar(props) : null;
  }
  async listarPorAluno(alunoId: string) {
    return (await this.listarTodos()).filter((c) => c.alunoId === alunoId);
  }
  async listarPorPersonal(personalId: string) {
    return (await this.listarTodos()).filter((c) => c.personalId === personalId);
  }
  async listarTodos() {
    return [...this.dados.values()].map((p) => CicloAvaliacao.restaurar(p));
  }
}

export class AcompanhamentoRepositoryMemoria implements AcompanhamentoRepository {
  private readonly dados = new Map<string, AcompanhamentoProps>();

  constructor(iniciais: Acompanhamento[] = []) {
    for (const a of iniciais) this.guardar(a);
  }

  guardar(a: Acompanhamento) {
    this.dados.set(a.id, a.toProps());
  }

  async porId(id: string) {
    const props = this.dados.get(id);
    return props ? Acompanhamento.restaurar(props) : null;
  }
}

/** Abre ciclos e emite códigos nos Maps. */
export class AcompanhamentoGatewayMemoria implements AcompanhamentoGateway {
  constructor(
    private readonly ciclos: CicloAvaliacaoRepositoryMemoria,
    private readonly acompanhamentos: AcompanhamentoRepositoryMemoria,
    private readonly tokens: TokenPersonalRepositoryMemoria,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async abrirCiclo(aluno: { id: string; nome: string }, novo: NovoCiclo): Promise<string> {
    const acomp = Acompanhamento.iniciar({
      id: `acomp-${this.ids.next()}`,
      alunoId: aluno.id,
      alunoNome: aluno.nome,
      personalId: `personal-${this.ids.next()}`,
      personalNome: novo.personalNome,
      academia: novo.academia,
      inicio: novo.inicio,
      fim: "2999-12-31",
    });
    this.acompanhamentos.guardar(acomp);
    const ciclo = CicloAvaliacao.abrir({
      ...novo,
      id: `ciclo-${this.ids.next()}`,
      acompanhamentoId: acomp.id,
      alunoId: aluno.id,
      personalId: acomp.personalId,
    });
    await this.ciclos.salvar(ciclo);
    return ciclo.id;
  }

  async emitirCodigo(acompanhamentoId: string) {
    const acomp = (await this.acompanhamentos.porId(acompanhamentoId))!;
    await this.revogarCodigo(acompanhamentoId);
    const token = TokenPersonal.emitir({
      token: `CODIGO-${this.ids.next()}`,
      acompanhamentoId,
      personalId: acomp.personalId,
      personalNome: acomp.personalNome,
      agora: this.clock.now(),
      validadeHoras: 24 * 30,
    });
    await this.tokens.salvar(token);
    return { codigo: token.token, expiraEm: token.expiraEm };
  }

  async revogarCodigo(acompanhamentoId: string) {
    this.tokens.revogarDo(acompanhamentoId, this.clock.now());
  }
}

export class TokenPersonalRepositoryMemoria implements TokenPersonalRepository {
  private readonly dados = new Map<string, TokenPersonalProps>();

  constructor(iniciais: TokenPersonal[] = []) {
    for (const t of iniciais) this.dados.set(t.token, t.toProps());
  }

  revogarDo(acompanhamentoId: string, agora: Date) {
    for (const [chave, t] of this.dados) {
      if (t.acompanhamentoId === acompanhamentoId && !t.revogadoEm) {
        this.dados.set(chave, { ...t, revogadoEm: agora });
      }
    }
  }
  async porToken(token: string) {
    const props = this.dados.get(token);
    return props ? TokenPersonal.restaurar(props) : null;
  }
  async salvar(token: TokenPersonal) {
    this.dados.set(token.token, token.toProps());
  }
}
