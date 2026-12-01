import { DateField } from "./date-field";
import type { PropsCampoData } from "@/adapters/screens/CampoData";

/** O calendário do sistema no formato que as telas do relatório pedem. */
export function CampoDeData({ rotulo, valor, onMudar }: PropsCampoData) {
  return (
    <DateField label={rotulo} value={valor} onChange={onMudar} maximumDate={new Date(2100, 0, 1)} initialDate={new Date()} />
  );
}
