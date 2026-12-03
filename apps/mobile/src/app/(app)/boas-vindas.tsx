import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ChevronLeft } from "lucide-react-native";
import { colors } from "@px/tokens";
import { nomeValido, type Nivel, type Objetivo, type Sexo } from "@px/core";
import { Screen } from "@/components/screen";
import { GlassCard } from "@/components/glass-card";
import { Field } from "@/components/field";
import { DateField } from "@/components/date-field";
import { PillButton } from "@/components/pill-button";
import { ChoiceChips } from "@/components/choice-chips";
import { ProgressBar } from "@/components/progress-bar";
import { SimboloPx } from "@/components/logo";
import { useAuth } from "@/adapters/hooks/useAuth";
import { saveTrainingProfileUseCase } from "@/lib/plans";
import { usePerfilInicial } from "@/lib/perfil-inicial";
import { OPCOES_REGIAO, alternarRegioes, regioesDoPerfil, type EscolhaRegiao } from "@/lib/regioes";

const OBJETIVOS: { value: Objetivo; label: string }[] = [
  { value: "hipertrofia", label: "Ganhar massa" },
  { value: "emagrecimento", label: "Emagrecer" },
  { value: "forca", label: "Força" },
  { value: "condicionamento", label: "Condicionamento" },
  { value: "saude", label: "Saúde" },
];
const NIVEIS: { value: Nivel; label: string }[] = [
  { value: "iniciante", label: "Iniciante" },
  { value: "intermediario", label: "Intermediário" },
  { value: "avancado", label: "Avançado" },
];
const SEXOS: { value: Sexo; label: string }[] = [
  { value: "feminino", label: "Feminino" },
  { value: "masculino", label: "Masculino" },
];
const DIAS = [2, 3, 4, 5, 6].map((d) => ({ value: d, label: `${d}x` }));
const MINUTOS = [30, 45, 60, 75, 90].map((m) => ({ value: m, label: `${m} min` }));

/** Idade completa hoje, a partir de AAAA-MM-DD (null se a data não existe). */
function idade(iso: string, hoje = new Date()): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let anos = hoje.getFullYear() - ano;
  if (hoje.getMonth() + 1 < mes || (hoje.getMonth() + 1 === mes && hoje.getDate() < dia)) anos--;
  return anos;
}

type Passo = {
  titulo: string;
  dica?: string;
  /** Mensagem do que falta; null = pode avançar. */
  validar(): string | null;
  conteudo: ReactNode;
};

/**
 * Questionário de boas-vindas: aparece uma vez, logo depois do cadastro, e
 * monta o perfil (nome + perfil de treino). Tudo fica editável depois em
 * Perfil → Meus dados. Peso e medidas ficam pra avaliação.
 */
export default function BoasVindasScreen() {
  const { sessao, atualizarNome } = useAuth();
  const { concluir } = usePerfilInicial();
  const userId = sessao?.usuario.id;

  const [passo, setPasso] = useState(0);
  const [nome, setNome] = useState("");
  const [nascimento, setNascimento] = useState("");
  const [sexo, setSexo] = useState<Sexo | null>(null);
  const [altura, setAltura] = useState("");
  const [objetivo, setObjetivo] = useState<Objetivo | null>(null);
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [dias, setDias] = useState<number | null>(null);
  const [minutos, setMinutos] = useState<number | null>(60);
  const [regioes, setRegioes] = useState<EscolhaRegiao[]>([]);
  const [restricoes, setRestricoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const primeiroNome = nome.trim().split(/\s+/)[0] ?? "";
  const alturaCm = Number(altura.trim().replace(",", "."));
  const anos = idade(nascimento);

  const passos: Passo[] = [
    {
      titulo: "Como podemos te chamar?",
      dica: "É o nome que aparece no app e nos seus relatórios.",
      validar: () => (nomeValido(nome) ? null : "Digite seu nome."),
      conteudo: (
        <Field
          label="Nome"
          value={nome}
          onChangeText={setNome}
          placeholder="Ex.: Ana Souza"
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          autoFocus
        />
      ),
    },
    {
      titulo: `Quando você nasceu${primeiroNome ? `, ${primeiroNome}` : ""}?`,
      dica: "Sua idade entra no cálculo do treino e da dieta.",
      validar: () => {
        if (!nascimento) return "Escolha sua data de nascimento.";
        if (anos === null || anos < 14 || anos > 90) return "O app atende pessoas de 14 a 90 anos.";
        return null;
      },
      conteudo: (
        <View className="gap-3">
          <DateField
            label="Data de nascimento"
            value={nascimento}
            onChange={setNascimento}
            placeholder="DD/MM/AAAA"
            initialDate={new Date(2000, 0, 1)}
            minimumDate={new Date(1920, 0, 1)}
          />
          {anos !== null ? (
            <Text className="font-sans text-sm text-fog">{anos} anos</Text>
          ) : null}
        </View>
      ),
    },
    {
      titulo: "Qual é o seu sexo?",
      dica: "Usado nas fórmulas de gasto calórico e composição corporal.",
      validar: () => (sexo ? null : "Escolha uma opção."),
      conteudo: <ChoiceChips label="Sexo" options={SEXOS} value={sexo} onChange={setSexo} />,
    },
    {
      titulo: "Qual é a sua altura?",
      validar: () =>
        Number.isFinite(alturaCm) && alturaCm >= 120 && alturaCm <= 230
          ? null
          : "Informe uma altura entre 120 e 230 cm.",
      conteudo: (
        <Field
          label="Altura (cm)"
          value={altura}
          onChangeText={setAltura}
          keyboardType="decimal-pad"
          placeholder="Ex.: 172"
        />
      ),
    },
    {
      titulo: "Qual é o seu objetivo principal?",
      validar: () => (objetivo ? null : "Escolha um objetivo."),
      conteudo: (
        <ChoiceChips label="Objetivo" options={OBJETIVOS} value={objetivo} onChange={setObjetivo} />
      ),
    },
    {
      titulo: "Qual é a sua experiência com musculação?",
      validar: () => (nivel ? null : "Escolha uma opção."),
      conteudo: <ChoiceChips label="Experiência" options={NIVEIS} value={nivel} onChange={setNivel} />,
    },
    {
      titulo: "Como é a sua rotina de treino?",
      validar: () => (dias && minutos ? null : "Escolha os dias e o tempo de treino."),
      conteudo: (
        <View className="gap-5">
          <ChoiceChips label="Dias por semana" options={DIAS} value={dias} onChange={setDias} />
          <ChoiceChips label="Tempo por treino" options={MINUTOS} value={minutos} onChange={setMinutos} />
        </View>
      ),
    },
    {
      titulo: "Sente dor ou tem lesão em alguma região?",
      dica: "Os exercícios que forçam essas regiões ficam de fora do seu treino.",
      validar: () =>
        regioes.length > 0 ? null : "Marque as regiões ou \"Nenhuma\".",
      conteudo: (
        <View className="gap-5">
          <ChoiceChips
            label="Regiões"
            options={OPCOES_REGIAO}
            multiple
            value={regioes}
            onChange={(novas) => setRegioes((antes) => alternarRegioes(antes, novas))}
          />
          <Field
            label="Outras restrições (opcional)"
            value={restricoes}
            onChangeText={setRestricoes}
            placeholder="Ex.: desconforto no ombro direito acima da cabeça"
            multiline
          />
        </View>
      ),
    },
  ];

  const atual = passos[passo]!;
  const ultimo = passo === passos.length - 1;

  function voltar() {
    setErro(null);
    setPasso((p) => Math.max(0, p - 1));
  }

  async function avancar() {
    if (salvando) return;
    const problema = atual.validar();
    if (problema) {
      setErro(problema);
      return;
    }
    setErro(null);
    if (!ultimo) {
      setPasso((p) => p + 1);
      return;
    }
    if (!userId || !sexo || !objetivo || !nivel || !dias || !minutos) return;

    setSalvando(true);
    const resultado = await saveTrainingProfileUseCase.execute({
      userId,
      sex: sexo,
      birthDate: nascimento,
      heightCm: alturaCm,
      goal: objetivo,
      level: nivel,
      daysPerWeek: dias,
      minutesPerSession: minutos,
      sensitiveRegions: regioesDoPerfil(regioes),
      restrictions: restricoes,
    });
    if (!resultado.ok) {
      if (__DEV__) console.warn("[perfil] não salvou:", resultado.erro.tipo, resultado.erro.mensagem);
      setSalvando(false);
      setErro(
        resultado.erro.tipo === "falha-externa"
          ? "Não deu pra salvar agora. Confira sua internet e tente de novo."
          : resultado.erro.mensagem,
      );
      return;
    }
    // Perfil salvo: o nome é só exibição, então uma falha aqui não prende a
    // pessoa no questionário (dá pra corrigir em Meus dados).
    await atualizarNome(nome);
    await concluir();
  }

  return (
    <Screen avoidKeyboard bottomInset={32}>
      <View className="mb-8 gap-3">
        <View className="h-10 flex-row items-center justify-between">
          {passo > 0 ? (
            <Pressable
              onPress={voltar}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              hitSlop={12}
              className="flex-row items-center gap-1 active:opacity-60"
            >
              <ChevronLeft size={18} color={colors.fogMuted} />
              <Text className="font-sans-medium text-sm text-fog">Voltar</Text>
            </Pressable>
          ) : (
            <SimboloPx altura={28} />
          )}
          <Text className="font-sans text-sm text-fog">
            {passo + 1} de {passos.length}
          </Text>
        </View>
        <ProgressBar fraction={(passo + 1) / passos.length} color={colors.voltLime} height={6} />
      </View>

      <View className="flex-1">
        {passo === 0 ? (
          <Text className="mb-2 font-sans text-sm text-volt">Bem-vindo ao Px GYM!</Text>
        ) : null}
        <Text className="font-sans-semibold text-3xl text-paper">{atual.titulo}</Text>
        {atual.dica ? <Text className="mt-2 font-sans text-sm text-fog">{atual.dica}</Text> : null}

        <GlassCard className="mt-6">{atual.conteudo}</GlassCard>

        {erro ? <Text className="mt-4 font-sans text-sm text-protein">{erro}</Text> : null}
      </View>

      <View className="mt-8">
        <PillButton onPress={avancar} loading={salvando}>
          {ultimo ? "Concluir" : "Continuar"}
        </PillButton>
      </View>
    </Screen>
  );
}
