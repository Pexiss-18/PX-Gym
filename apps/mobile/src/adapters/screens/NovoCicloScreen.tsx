import { useState, type ComponentType } from "react";
import { Text } from "react-native";
import { useAbrirCiclo } from "../hooks/useRelatorios";
import { CampoDataTexto, type PropsCampoData } from "./CampoData";
import { hojeIso, lerHoras } from "./formato";
import { Aviso, Botao, Campo, Cartao, Tela, styles as ui } from "./ui";

/** Último dia do mês da data (AAAA-MM-DD). */
function fimDoMes(iso: string): string {
  const [a, m] = iso.split("-").map(Number);
  return hojeIso(new Date(a!, m!, 0));
}

/** O aluno abre um ciclo. As regras são do AbrirCicloUseCase. */
export function NovoCicloScreen({
  onVoltar,
  onCriado,
  hoje = hojeIso(),
  CampoData = CampoDataTexto,
}: {
  onVoltar: () => void;
  onCriado: (cicloId: string) => void;
  hoje?: string;
  CampoData?: ComponentType<PropsCampoData>;
}) {
  const { estado, erro, abrir } = useAbrirCiclo();
  const [titulo, setTitulo] = useState("");
  const [personalNome, setPersonal] = useState("");
  const [academia, setAcademia] = useState("");
  const [inicio, setInicio] = useState(hoje);
  const [fim, setFim] = useState(fimDoMes(hoje));
  const [horas, setHoras] = useState("12");

  async function criar() {
    const id = await abrir({
      titulo,
      personalNome,
      academia,
      inicio: inicio.trim(),
      fim: fim.trim(),
      horasMinimas: lerHoras(horas),
    });
    if (id) onCriado(id);
  }

  return (
    <Tela titulo="Novo ciclo" subtitulo="O relatório de um período de treino com seu personal." onVoltar={onVoltar}>
      <Cartao>
        <Campo rotulo="Título" value={titulo} onChangeText={setTitulo} placeholder="Dezembro — Hipertrofia" maxLength={80} />
        <Campo rotulo="Nome do personal" value={personalNome} onChangeText={setPersonal} maxLength={80} />
        <Campo rotulo="Academia" value={academia} onChangeText={setAcademia} maxLength={80} />
        <CampoData rotulo="Início" valor={inicio} onMudar={setInicio} />
        <CampoData rotulo="Fim" valor={fim} onMudar={setFim} />
        <Campo rotulo="Horas mínimas" value={horas} onChangeText={setHoras} keyboardType="decimal-pad" />
        {erro ? <Aviso tipo="erro" texto={erro} /> : null}
        <Botao titulo="Criar ciclo" carregando={estado === "salvando"} onPress={() => void criar()} />
        <Text style={ui.textoFraco}>Criar o ciclo precisa de internet. Depois, dá pra registrar treinos sem rede.</Text>
      </Cartao>
    </Tela>
  );
}
