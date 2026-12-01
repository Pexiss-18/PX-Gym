import { Assinatura, Criterio, SincronizarFilaUseCase, jsonParaCiclo, type CicloJson, type ItemJson } from "@px/core";
import { createTestDb } from "@/db/__tests__/sqlite-test-db";
import { DrizzleCiclosLocais } from "@/db/ciclos-locais";
import {
  AcompanhamentosSincronizados,
  CicloRepositorySincronizado,
  SincronizacaoGatewaySupabase,
  type CiclosRemotos,
} from "../CicloRepositorySincronizado";
import { relatorioHtml } from "../relatorio-html";

const SIG = "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=";
const AGORA = new Date("2026-12-02T10:00:00Z");
const ACOMP = {
  id: "a1", alunoId: "u1", alunoNome: "Ana", personalId: "p1", personalNome: "Carla",
  academia: "Px", inicio: "2026-12-01", fim: "2027-03-01", encerradoEm: null,
};
const BASE: CicloJson = {
  id: "c1", acompanhamentoId: "a1", alunoId: "u1", personalId: "p1", titulo: "Dezembro",
  inicio: "2026-12-01", fim: "2026-12-31", horasMinimas: 2, horasPeriodo: 40, status: "em_andamento",
  devolucoes: [], aprovadoEm: null, itens: [], acompanhamento: ACOMP,
};
const avaliacao = (quem: string): ItemJson => ({
  chave: `avaliacao:${quem}`, tipo: "avaliacao",
  dados: { criterios: [{ nome: "X", nota: 8 }], comentario: "", registradaEm: AGORA.toISOString() },
});

/** Servidor de mentira com o mesmo contrato das funções da migration 0009. */
class Servidor implements CiclosRemotos {
  ciclos: CicloJson[] = [structuredClone(BASE)];
  envios: string[][] = [];
  fora = false;
  async listar() {
    if (this.fora) throw new Error("fora do ar");
    return structuredClone(this.ciclos);
  }
  async abrir(alunoNome: string) {
    const novo = { ...structuredClone(BASE), id: "c2", acompanhamento: { ...ACOMP, alunoNome } };
    this.ciclos.push(novo);
    return novo;
  }
  async enviarItens(id: string, itens: ItemJson[]) {
    if (this.fora) throw new Error("fora do ar");
    this.envios.push(itens.map((i) => i.chave));
    const c = this.ciclos.find((x) => x.id === id)!;
    for (const { chave, tipo, dados } of itens) {
      c.itens = [...c.itens.filter((x) => x.chave !== chave), { chave, tipo, dados }];
    }
    return c;
  }
  async decidir(id: string, aprovar: boolean, motivo: string | null) {
    const c = this.ciclos.find((x) => x.id === id)!;
    if (aprovar) Object.assign(c, { status: "aprovado", aprovadoEm: AGORA.toISOString() });
    else {
      c.status = "devolvido";
      c.itens = c.itens.filter((i) => i.tipo !== "assinatura");
      c.devolucoes.push({ motivo: motivo!, em: AGORA.toISOString() });
    }
    return structuredClone(c);
  }
  async emitirCodigo() {
    return { codigo: "ABC234-DEF567", expiraEm: new Date("2026-12-31") };
  }
  revogado = false;
  async revogarCodigo() {
    this.revogado = true;
  }
  async consultarCodigo(codigo: string) {
    if (codigo !== "ABC234-DEF567") return null;
    return { emitidoEm: AGORA.toISOString(), expiraEm: "2026-12-31T00:00:00Z", revogadoEm: null, acompanhamento: ACOMP };
  }
}

function montar() {
  const testDb = createTestDb();
  const servidor = new Servidor();
  const estado = { online: true, dono: "u1" as string | null, relogio: 0 };
  const conectividade = { isOnline: async () => estado.online };
  const local = new DrizzleCiclosLocais(testDb.db);
  const repo = new CicloRepositorySincronizado(local, servidor, conectividade, () => estado.dono, () => estado.relogio);
  const sync = new SincronizarFilaUseCase(repo, new SincronizacaoGatewaySupabase(servidor), conectividade);
  return { testDb, servidor, estado, repo, sync, local, acomp: new AcompanhamentosSincronizados(repo, servidor) };
}

const treino = (id: string, horas = 2) => ({ id, data: "2026-12-02", descricao: "Treino A", horas, local: null });

describe("relatórios do ciclo (SQLite real + servidor)", () => {
  it("baixa do servidor e continua lendo sem rede", async () => {
    const m = montar();
    expect((await m.repo.listarPorAluno("u1")).map((c) => c.titulo)).toEqual(["Dezembro"]);
    m.estado.online = false;
    expect((await m.repo.porId("c1"))?.titulo).toBe("Dezembro");
    expect((await m.acomp.porId("a1"))?.personalNome).toBe("Carla");
    m.testDb.close();
  });

  it("treino registrado sem rede fica no aparelho e sobe quando ela volta", async () => {
    const m = montar();
    const ciclo = (await m.repo.porId("c1"))!;
    m.estado.online = false;
    ciclo.registrarAtividade(treino("t1"));
    await m.repo.salvar(ciclo);
    expect((await m.sync.execute()).status).toBe("offline");

    m.estado.online = true;
    m.estado.relogio = 60_000;
    expect(await m.sync.execute()).toMatchObject({ status: "concluido", enviados: 1, falhas: 0 });
    expect(m.servidor.ciclos[0]!.itens.map((i) => i.chave)).toEqual(["t1"]);
    expect((await m.repo.porId("c1"))!.atividades[0]!.statusSincronizacao).toBe("synced");
    m.testDb.close();
  });

  it("a assinatura leva junto o que está sendo assinado, num envio só", async () => {
    const m = montar();
    m.servidor.ciclos[0]!.itens = [avaliacao("personal")];
    const ciclo = (await m.repo.porId("c1"))!;
    ciclo.registrarAtividade(treino("t1"));
    ciclo.registrarAutoAvaliacao({ criterios: [Criterio.criar("Sono", 7)], comentario: "", agora: AGORA });
    ciclo.assinar("aluno", Assinatura.criar(SIG, AGORA));
    await m.repo.salvar(ciclo);
    await m.sync.execute();
    expect(m.servidor.envios[0]).toEqual(["t1", "avaliacao:aluno", "assinatura:aluno"]);
    m.testDb.close();
  });

  it("servidor fora: item vira erro e volta na próxima rodada", async () => {
    const m = montar();
    const ciclo = (await m.repo.porId("c1"))!;
    ciclo.registrarAtividade(treino("t1"));
    await m.repo.salvar(ciclo);
    m.servidor.fora = true;
    expect(await m.sync.execute()).toMatchObject({ falhas: 1 });
    m.servidor.fora = false;
    expect(await m.sync.execute()).toMatchObject({ enviados: 1 });
    m.testDb.close();
  });

  it("avaliação do personal aparece pro aluno na próxima busca", async () => {
    const m = montar();
    await m.repo.porId("c1");
    m.servidor.ciclos[0]!.itens = [avaliacao("personal")];
    expect((await m.repo.porId("c1"))!.avaliacaoPersonal).toBeNull(); // busca recente
    m.estado.relogio = 60_000;
    expect((await m.repo.porId("c1"))!.avaliacaoPersonal).not.toBeNull();
    m.testDb.close();
  });

  it("aprovar e devolver vão direto ao servidor; sem ele, nada muda no aparelho", async () => {
    const m = montar();
    m.estado.dono = "coord";
    m.servidor.ciclos[0] = {
      ...structuredClone(BASE),
      status: "aguardando_aprovacao",
      itens: [treinoJson("t1"), avaliacao("personal"), avaliacao("aluno"), assinatura("aluno"), assinatura("personal")],
    };
    const ciclo = (await m.repo.porId("c1"))!;
    ciclo.devolver("faltou detalhar os treinos", AGORA);
    await m.repo.salvar(ciclo);
    expect(m.servidor.ciclos[0]!.devolucoes[0]!.motivo).toBe("faltou detalhar os treinos");
    expect((await m.repo.porId("c1"))!.assinaturas).toHaveLength(0);

    m.servidor.ciclos[0] = { ...structuredClone(m.servidor.ciclos[0]!), status: "aguardando_aprovacao" };
    m.estado.relogio = 60_000;
    const outro = (await m.repo.porId("c1"))!;
    outro.aprovar(AGORA);
    m.servidor.decidir = () => Promise.reject(new Error("fora do ar"));
    await expect(m.repo.salvar(outro)).rejects.toThrow("fora do ar");
    expect((await m.repo.porId("c1"))!.status).toBe("aguardando_aprovacao");
    m.testDb.close();
  });

  it("cada conta só vê os próprios ciclos no aparelho; ciclo que sumiu do servidor sai", async () => {
    const m = montar();
    await m.repo.porId("c1");
    m.estado.dono = "u2";
    m.estado.online = false;
    expect(await m.repo.listarTodos()).toEqual([]);
    m.estado.dono = null;
    expect(await m.repo.listarTodos()).toEqual([]);
    expect(await m.repo.porId("c1")).toBeNull();
    await expect(m.repo.salvar(jsonParaCiclo(BASE))).rejects.toThrow("Ninguém logado");

    Object.assign(m.estado, { dono: "u1", online: true, relogio: 60_000 });
    m.servidor.ciclos = [];
    expect(await m.repo.listarTodos()).toEqual([]);
    m.testDb.close();
  });

  it("abrir ciclo guarda no aparelho; código do personal entra e é desconhecido quando errado", async () => {
    const m = montar();
    const id = await m.acomp.abrirCiclo({ id: "u1", nome: "Ana" }, { titulo: "T", personalNome: "C", academia: "P", inicio: "a", fim: "b", horasMinimas: 1, horasPeriodo: 4 });
    expect((await m.repo.porId(id))?.id).toBe("c2");
    expect(await m.acomp.tokens.porToken("ERRADO")).toBeNull();
    expect((await m.acomp.tokens.porToken("ABC234-DEF567"))?.personalId).toBe("p1");
    m.estado.dono = "p1";
    expect((await m.acomp.porId("a1"))?.academia).toBe("Px");
    expect((await m.acomp.emitirCodigo("a1")).codigo).toBe("ABC234-DEF567");
    await m.acomp.revogarCodigo("a1");
    expect(m.servidor.revogado).toBe(true);
    m.testDb.close();
  });
});

function treinoJson(chave: string): ItemJson {
  return { chave, tipo: "atividade", dados: { data: "2026-12-02", descricao: "Treino A", horas: 2, local: null } };
}
function assinatura(quem: string): ItemJson {
  return { chave: `assinatura:${quem}`, tipo: "assinatura", dados: { base64: SIG, em: AGORA.toISOString() } };
}

describe("relatorioHtml", () => {
  it("traz o conteúdo e não deixa o texto da pessoa virar HTML", () => {
    const html = relatorioHtml({
      cicloId: "c1", titulo: "<b>Dezembro</b>", alunoNome: "Ana", personalNome: "Carla", academia: "Px & Cia",
      periodo: "2026-12-01 a 2026-12-31", horasTotais: 2.5, horasMinimas: 2,
      atividades: [{ data: "2026-12-02", descricao: "<script>x</script>", horas: 2.5 }],
      avaliacaoPersonal: [{ nome: "Técnica", nota: 8.5, faixa: "B" }], autoAvaliacao: [],
      assinaturas: [
        { signatario: "aluno", dataUri: "data:image/svg+xml;base64,AAAA", em: AGORA },
        { signatario: "personal", dataUri: "data:image/svg+xml;base64,BBBB", em: AGORA },
      ],
      aprovadoEm: AGORA,
    });
    expect(html).toContain("01/12/2026 a 31/12/2026");
    expect(html).toContain("8,5");
    expect(html).toContain("Carla (personal)");
    expect(html).toContain("data:image/svg+xml;base64,AAAA");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>Dezembro");
  });
});
