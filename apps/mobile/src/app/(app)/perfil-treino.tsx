import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { router } from "expo-router";
import { colors } from "@px/tokens";
import { nomeValido, normalizarNome, type Nivel, type Objetivo, type Sexo } from "@px/core";
import { Screen } from "@/components/screen";
import { BackButton } from "@/components/back-button";
import { GlassCard } from "@/components/glass-card";
import { Field } from "@/components/field";
import { DateField } from "@/components/date-field";
import { PillButton } from "@/components/pill-button";
import { ChoiceChips } from "@/components/choice-chips";
import { useAuth } from "@/adapters/hooks/useAuth";
import { saveTrainingProfileUseCase, trainingProfileRepository } from "@/lib/plans";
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

/**
 * Meus dados: o nome de exibição e o perfil de treino (o que a IA precisa
 * saber pra montar o treino e a dieta). É o mesmo que o questionário de
 * boas-vindas preenche. As faixas são validadas no domínio
 * (SaveTrainingProfileUseCase).
 */
export default function PerfilTreinoScreen() {
  const { sessao, atualizarNome } = useAuth();
  const userId = sessao?.usuario.id;
  const nomeAtual = sessao?.usuario.nome ?? "";
  const [carregando, setCarregando] = useState(true);
  const [nome, setNome] = useState(nomeAtual);
  const [sexo, setSexo] = useState<Sexo | null>(null);
  const [nascimento, setNascimento] = useState("");
  const [altura, setAltura] = useState("");
  const [objetivo, setObjetivo] = useState<Objetivo | null>(null);
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [dias, setDias] = useState<number | null>(null);
  const [minutos, setMinutos] = useState<number | null>(60);
  const [regioes, setRegioes] = useState<EscolhaRegiao[]>([]);
  const [restricoes, setRestricoes] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!userId) return;
    trainingProfileRepository
      .get(userId)
      .then((perfil) => {
        if (!perfil) return;
        setSexo(perfil.sex);
        setNascimento(perfil.birthDate);
        setAltura(String(perfil.heightCm).replace(".", ","));
        setObjetivo(perfil.goal);
        setNivel(perfil.level);
        setDias(perfil.daysPerWeek);
        setMinutos(perfil.minutesPerSession);
        setRegioes(perfil.sensitiveRegions.length > 0 ? perfil.sensitiveRegions : ["nenhuma"]);
        setRestricoes(perfil.restrictions);
      })
      .catch(() => setErro("Não deu pra carregar seu perfil. Confira a internet."))
      .finally(() => setCarregando(false));
  }, [userId]);

  async function salvar() {
    if (!userId || salvando) return;
    if (!sexo || !objetivo || !nivel || !dias || !minutos || !nascimento || !altura.trim()) {
      setErro("Preencha todos os campos marcados com *.");
      return;
    }
    if (!nomeValido(nome)) {
      setErro("Digite seu nome.");
      return;
    }
    setErro(null);
    setSalvando(true);
    const resultado = await saveTrainingProfileUseCase.execute({
      userId,
      sex: sexo,
      birthDate: nascimento,
      heightCm: Number(altura.trim().replace(",", ".")),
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
    if (normalizarNome(nome) !== nomeAtual) {
      const { erro: erroNome } = await atualizarNome(nome);
      if (erroNome) {
        setSalvando(false);
        setErro(erroNome);
        return;
      }
    }
    setSalvando(false);
    router.back();
  }

  return (
    <Screen avoidKeyboard bottomInset={32}>
      <View className="mb-6 flex-row items-center gap-3">
        <BackButton />
        <View>
          <Text className="font-sans text-sm text-fog">Perfil</Text>
          <Text className="font-sans-semibold text-3xl text-paper">Meus dados</Text>
        </View>
      </View>

      {carregando ? (
        <View className="items-center py-16">
          <ActivityIndicator color={colors.voltLime} />
        </View>
      ) : (
        <>
          <Text className="mb-4 font-sans text-sm text-fog">
            É com isso que a IA monta o seu treino e a sua dieta, junto com a sua
            avaliação corporal.
          </Text>

          <GlassCard className="mb-5 gap-5">
            <Field
              label="Nome *"
              value={nome}
              onChangeText={setNome}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
            />
          </GlassCard>

          <GlassCard className="gap-5">
            <ChoiceChips label="Objetivo *" options={OBJETIVOS} value={objetivo} onChange={setObjetivo} />
            <ChoiceChips label="Experiência com musculação *" options={NIVEIS} value={nivel} onChange={setNivel} />
            <ChoiceChips label="Dias de treino por semana *" options={DIAS} value={dias} onChange={setDias} />
            <ChoiceChips label="Tempo por treino *" options={MINUTOS} value={minutos} onChange={setMinutos} />
          </GlassCard>

          <GlassCard className="mt-5 gap-5">
            <ChoiceChips label="Sexo *" options={SEXOS} value={sexo} onChange={setSexo} />
            <DateField
              label="Data de nascimento *"
              value={nascimento}
              onChange={setNascimento}
              placeholder="DD/MM/AAAA"
              initialDate={new Date(2000, 0, 1)}
              minimumDate={new Date(1920, 0, 1)}
            />
            <Field
              label="Altura (cm) *"
              value={altura}
              onChangeText={setAltura}
              keyboardType="decimal-pad"
              placeholder="Ex.: 172"
            />
          </GlassCard>

          <GlassCard className="mt-5 gap-5">
            <ChoiceChips
              label="Tem dor ou lesão em alguma região?"
              options={OPCOES_REGIAO}
              multiple
              value={regioes}
              onChange={(novas) => setRegioes((antes) => alternarRegioes(antes, novas))}
            />
            <Field
              label="Outras restrições"
              value={restricoes}
              onChangeText={setRestricoes}
              placeholder="Ex.: desconforto no ombro direito acima da cabeça"
              multiline
            />
          </GlassCard>

          {erro ? <Text className="mt-4 font-sans text-sm text-protein">{erro}</Text> : null}

          <View className="mt-6">
            <PillButton onPress={salvar} loading={salvando}>
              Salvar
            </PillButton>
          </View>
        </>
      )}
    </Screen>
  );
}
