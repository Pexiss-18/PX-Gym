import { Campo } from "./ui";

export type PropsCampoData = { rotulo: string; valor: string; onMudar: (iso: string) => void };

/** Data digitada (AAAA-MM-DD). O app troca pelo calendário do sistema. */
export function CampoDataTexto({ rotulo, valor, onMudar }: PropsCampoData) {
  return <Campo rotulo={`${rotulo} (AAAA-MM-DD)`} value={valor} onChangeText={onMudar} autoCapitalize="none" />;
}
