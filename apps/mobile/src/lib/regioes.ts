import type { RegiaoSensivel } from "@px/core";

/** "Nenhuma" só existe na tela: no perfil, sem dor = lista vazia. */
export type EscolhaRegiao = RegiaoSensivel | "nenhuma";

export const OPCOES_REGIAO: { value: EscolhaRegiao; label: string }[] = [
  { value: "nenhuma", label: "Nenhuma" },
  { value: "ombro", label: "Ombro" },
  { value: "lombar", label: "Lombar" },
  { value: "joelho", label: "Joelho" },
  { value: "cotovelo", label: "Cotovelo" },
  { value: "punho", label: "Punho" },
];

/**
 * "Nenhuma" e as regiões se excluem: marcar "Nenhuma" limpa as regiões, e
 * marcar uma região tira o "Nenhuma".
 */
export function alternarRegioes(antes: EscolhaRegiao[], depois: EscolhaRegiao[]): EscolhaRegiao[] {
  const marcouNenhuma = depois.includes("nenhuma") && !antes.includes("nenhuma");
  if (marcouNenhuma) return ["nenhuma"];
  return depois.filter((r) => r !== "nenhuma");
}

/** O que vai pro perfil: só as regiões de verdade. */
export function regioesDoPerfil(escolhas: EscolhaRegiao[]): RegiaoSensivel[] {
  return escolhas.filter((r): r is RegiaoSensivel => r !== "nenhuma");
}
