import { Acompanhamento, type AcompanhamentoProps } from "../domain/entities/acompanhamento";
import { CicloAvaliacao, type Avaliacao, type Signatario } from "../domain/entities/ciclo-avaliacao";
import { Assinatura } from "../domain/value-objects/assinatura";
import { Coordenada } from "../domain/value-objects/coordenada";
import { Criterio } from "../domain/value-objects/criterio";
import type { StatusCiclo, StatusSincronizacao } from "../domain/value-objects/status";

/*
 * O relatório do ciclo em JSON: o mesmo formato no SQLite do aparelho e nas
 * funções do Supabase (migration 0009), pra existir um tradutor só.
 */

export type ItemJson = {
  chave: string;
  tipo: "atividade" | "avaliacao" | "assinatura";
  dados: Record<string, unknown>;
  /** Só no aparelho: o que veio do servidor é synced. */
  status?: StatusSincronizacao;
};

export type CicloJson = {
  id: string;
  acompanhamentoId: string;
  alunoId: string;
  personalId: string;
  titulo: string;
  inicio: string;
  fim: string;
  horasMinimas: number;
  horasPeriodo: number;
  status: StatusCiclo;
  devolucoes: { motivo: string; em: string }[];
  aprovadoEm: string | null;
  itens: ItemJson[];
  acompanhamento: AcompanhamentoProps;
};

function avaliacaoJson(a: Avaliacao): Record<string, unknown> {
  return {
    criterios: a.criterios.map((c) => ({ nome: c.nome, nota: c.nota })),
    comentario: a.comentario,
    registradaEm: a.registradaEm.toISOString(),
  };
}

export function itensDoCiclo(ciclo: CicloAvaliacao): ItemJson[] {
  const itens: ItemJson[] = ciclo.atividades.map((a) => ({
    chave: a.id,
    tipo: "atividade",
    status: a.statusSincronizacao,
    dados: {
      data: a.data,
      descricao: a.descricao,
      horas: a.horas,
      local: a.local
        ? {
            latitude: a.local.latitude,
            longitude: a.local.longitude,
            timestamp: a.local.timestamp.toISOString(),
          }
        : null,
    },
  }));
  for (const [quem, a] of [
    ["personal", ciclo.avaliacaoPersonal],
    ["aluno", ciclo.autoAvaliacao],
  ] as const) {
    if (!a) continue;
    itens.push({
      chave: `avaliacao:${quem}`,
      tipo: "avaliacao",
      status: a.statusSincronizacao,
      dados: avaliacaoJson(a),
    });
  }
  for (const a of ciclo.assinaturas) {
    itens.push({
      chave: `assinatura:${a.signatario}`,
      tipo: "assinatura",
      status: a.statusSincronizacao,
      dados: { base64: a.assinatura.base64, em: a.assinatura.timestamp.toISOString() },
    });
  }
  return itens;
}

/** Estado do agregado em JSON; o acompanhamento vem de quem já o conhece. */
export function cicloParaJson(ciclo: CicloAvaliacao, anterior: CicloJson): CicloJson {
  return {
    ...anterior,
    status: ciclo.status,
    devolucoes: ciclo.devolucoes.map((d) => ({ motivo: d.motivo, em: d.em.toISOString() })),
    aprovadoEm: ciclo.aprovadoEm?.toISOString() ?? null,
    itens: itensDoCiclo(ciclo),
  };
}

type LocalJson = { latitude: number; longitude: number; timestamp: string } | null;

export function jsonParaCiclo(json: CicloJson): CicloAvaliacao {
  const status = (i: ItemJson): StatusSincronizacao => i.status ?? "synced";
  const avaliacao = (quem: Signatario): Avaliacao | null => {
    const item = json.itens.find((i) => i.chave === `avaliacao:${quem}`);
    if (!item) return null;
    const d = item.dados as { criterios: { nome: string; nota: number }[]; comentario?: string; registradaEm: string };
    return {
      criterios: d.criterios.map((c) => Criterio.criar(c.nome, Number(c.nota))),
      comentario: d.comentario ?? "",
      registradaEm: new Date(d.registradaEm),
      statusSincronizacao: status(item),
    };
  };
  return CicloAvaliacao.restaurar({
    id: json.id,
    acompanhamentoId: json.acompanhamentoId,
    alunoId: json.alunoId,
    personalId: json.personalId,
    titulo: json.titulo,
    inicio: json.inicio,
    fim: json.fim,
    horasMinimas: Number(json.horasMinimas),
    horasPeriodo: Number(json.horasPeriodo),
    status: json.status,
    atividades: json.itens
      .filter((i) => i.tipo === "atividade")
      .map((i) => {
        const d = i.dados as { data: string; descricao: string; horas: number; local?: LocalJson };
        return {
          id: i.chave,
          data: d.data,
          descricao: d.descricao,
          horas: Number(d.horas),
          local: d.local
            ? Coordenada.criar(d.local.latitude, d.local.longitude, new Date(d.local.timestamp))
            : null,
          statusSincronizacao: status(i),
        };
      }),
    avaliacaoPersonal: avaliacao("personal"),
    autoAvaliacao: avaliacao("aluno"),
    assinaturas: json.itens
      .filter((i) => i.tipo === "assinatura")
      .map((i) => {
        const d = i.dados as { base64: string; em: string };
        return {
          signatario: i.chave.slice("assinatura:".length) as Signatario,
          assinatura: Assinatura.criar(d.base64, new Date(d.em)),
          statusSincronizacao: status(i),
        };
      }),
    devolucoes: json.devolucoes.map((d) => ({ motivo: d.motivo, em: new Date(d.em) })),
    aprovadoEm: json.aprovadoEm ? new Date(json.aprovadoEm) : null,
  });
}

export function jsonParaAcompanhamento(json: AcompanhamentoProps): Acompanhamento {
  return Acompanhamento.restaurar(json);
}

/**
 * Junta o que veio do servidor com o que o aparelho ainda não enviou. O
 * servidor manda; do aparelho só sobrevive o que está pendente. Assinatura
 * pendente de antes de uma devolução não vale mais: o conteúdo vai mudar.
 */
export function mesclarCiclo(remoto: CicloJson, local: CicloJson | null): CicloJson {
  const itens = new Map<string, ItemJson>(
    remoto.itens.map((i) => [i.chave, { ...i, status: "synced" }]),
  );
  const aberto = remoto.status === "em_andamento" || remoto.status === "devolvido";
  const assinado = remoto.itens.some((i) => i.tipo === "assinatura");
  const devolvidoDepois = (local?.devolucoes.length ?? 0) < remoto.devolucoes.length;

  for (const item of local?.itens ?? []) {
    if ((item.status ?? "synced") === "synced") continue;
    if (item.tipo === "atividade" && !itens.has(item.chave)) itens.set(item.chave, item);
    if (item.tipo === "avaliacao" && aberto && !assinado) itens.set(item.chave, item);
    if (item.tipo === "assinatura" && aberto && !devolvidoDepois && !itens.has(item.chave)) {
      itens.set(item.chave, item);
    }
  }

  const todos = [...itens.values()];
  const duasAssinaturas = todos.filter((i) => i.tipo === "assinatura").length === 2;
  return {
    ...remoto,
    itens: todos,
    status: aberto && duasAssinaturas ? "aguardando_aprovacao" : remoto.status,
  };
}
