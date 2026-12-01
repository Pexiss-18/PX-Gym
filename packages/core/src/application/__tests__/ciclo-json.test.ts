import { CicloAvaliacao } from "../../domain/entities/ciclo-avaliacao";
import { Assinatura } from "../../domain/value-objects/assinatura";
import { Coordenada } from "../../domain/value-objects/coordenada";
import { Criterio } from "../../domain/value-objects/criterio";
import { cicloParaJson, jsonParaCiclo, mesclarCiclo, type CicloJson, type ItemJson } from "../ciclo-json";

const SIG = "PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=";
const AGORA = new Date("2026-12-01T10:00:00.000Z");

const BASE: CicloJson = {
  id: "c1", acompanhamentoId: "a1", alunoId: "u1", personalId: "p1", titulo: "Ciclo",
  inicio: "2026-12-01", fim: "2026-12-31", horasMinimas: 2, horasPeriodo: 40,
  status: "em_andamento", devolucoes: [], aprovadoEm: null, itens: [],
  acompanhamento: {
    id: "a1", alunoId: "u1", alunoNome: "Ana", personalId: "p1", personalNome: "Carla",
    academia: "Px", inicio: "2026-12-01", fim: "2027-03-01", encerradoEm: null,
  },
};
const treino = (chave: string, status?: ItemJson["status"]): ItemJson => ({
  chave, tipo: "atividade", status, dados: { data: "2026-12-02", descricao: "Treino A", horas: 1.5, local: null },
});
const assinatura = (quem: string, status?: ItemJson["status"]): ItemJson => ({
  chave: `assinatura:${quem}`, tipo: "assinatura", status, dados: { base64: SIG, em: AGORA.toISOString() },
});

describe("ciclo em JSON", () => {
  it("vai e volta sem perder nada", () => {
    const ciclo = jsonParaCiclo(BASE);
    ciclo.registrarAtividade({ id: "t1", data: "2026-12-02", descricao: "Treino A", horas: 2.5, local: Coordenada.criar(-19.9, -43.9, AGORA) });
    ciclo.registrarAvaliacaoPersonal({ criterios: [Criterio.criar("Técnica", 8.5)], comentario: "bom", agora: AGORA });
    ciclo.registrarAutoAvaliacao({ criterios: [Criterio.criar("Sono", 6)], comentario: "", agora: AGORA });
    ciclo.assinar("aluno", Assinatura.criar(SIG, AGORA));

    const json = JSON.parse(JSON.stringify(cicloParaJson(ciclo, BASE))) as CicloJson;
    expect(jsonParaCiclo(json).toProps()).toEqual(ciclo.toProps());
    expect(json.acompanhamento).toEqual(BASE.acompanhamento);
  });

  it("devolvido e aprovado guardam as datas", () => {
    const ciclo = jsonParaCiclo({ ...BASE, status: "aprovado", aprovadoEm: AGORA.toISOString(), devolucoes: [{ motivo: "faltou", em: AGORA.toISOString() }] });
    expect(ciclo.aprovadoEm).toEqual(AGORA);
    expect(ciclo.devolucoes).toEqual([{ motivo: "faltou", em: AGORA }]);
    expect(ciclo).toBeInstanceOf(CicloAvaliacao);
  });
});

describe("mesclarCiclo", () => {
  it("o que veio do servidor entra como sincronizado", () => {
    const m = mesclarCiclo({ ...BASE, itens: [treino("t1")] }, null);
    expect(m.itens).toEqual([treino("t1", "synced")]);
  });

  it("treino pendente do aparelho sobrevive; item já sincronizado que sumiu do servidor, não", () => {
    const m = mesclarCiclo({ ...BASE, itens: [treino("t1")] }, { ...BASE, itens: [treino("velho", "synced"), treino("novo", "pending"), treino("falhou", "error")] });
    expect(m.itens.map((i) => i.chave)).toEqual(["t1", "novo", "falhou"]);
  });

  it("avaliação pendente vence a do servidor, menos quando alguém já assinou", () => {
    const av = (nota: number, status?: ItemJson["status"]): ItemJson => ({ chave: "avaliacao:aluno", tipo: "avaliacao", status, dados: { criterios: [{ nome: "Sono", nota }], comentario: "", registradaEm: AGORA.toISOString() } });
    const local = { ...BASE, itens: [av(9, "pending")] };
    expect(mesclarCiclo({ ...BASE, itens: [av(5)] }, local).itens[0]!.dados).toEqual(av(9).dados);
    const assinado = mesclarCiclo({ ...BASE, itens: [av(5), assinatura("personal")] }, local);
    expect(assinado.itens[0]).toEqual(av(5, "synced"));
  });

  it("assinatura pendente completa as duas e leva pra aprovação", () => {
    const m = mesclarCiclo({ ...BASE, itens: [assinatura("personal")] }, { ...BASE, itens: [assinatura("aluno", "pending")] });
    expect(m.status).toBe("aguardando_aprovacao");
  });

  it("assinatura pendente de antes da devolução é descartada", () => {
    const remoto: CicloJson = { ...BASE, status: "devolvido", devolucoes: [{ motivo: "x", em: AGORA.toISOString() }] };
    expect(mesclarCiclo(remoto, { ...BASE, itens: [assinatura("aluno", "pending")] }).itens).toEqual([]);
  });
});
