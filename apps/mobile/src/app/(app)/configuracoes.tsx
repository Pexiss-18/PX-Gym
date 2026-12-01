import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useNavigation } from "expo-router";
import { DrawerActions } from "expo-router/react-navigation";
import Constants from "expo-constants";
import { KeyRound, LogOut, Menu, RefreshCw } from "lucide-react-native";
import { colors } from "@px/tokens";
import { Screen } from "@/components/screen";
import { BackButton } from "@/components/back-button";
import { GlassCard } from "@/components/glass-card";
import { Field } from "@/components/field";
import { PillButton } from "@/components/pill-button";
import { useAuth } from "@/adapters/hooks/useAuth";
import { trySyncPhotos } from "@/lib/photos";
import { usePendingSync } from "@/lib/use-local-data";
import { trySyncSetLogs } from "@/lib/workout";
import {
  carregarDadosDeExemplo,
  removerDadosDeExemplo,
} from "@/lib/dados-exemplo";

/**
 * Configurações: conta (e-mail + sair), estado da sincronização offline-first
 * (pendências ao vivo do SQLite + sync manual) e versão do app.
 */
export default function ConfiguracoesScreen() {
  const navigation = useNavigation();
  const { sessao, sair } = useAuth();

  const pending = usePendingSync();

  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function syncNow() {
    if (!sessao || syncing) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const result = await trySyncSetLogs(sessao.usuario.id);
      const photos = await trySyncPhotos(sessao.usuario.id);

      if (result.status === "offline" && photos?.status === "offline") {
        setFeedback(
          "Sem conexão agora — tudo fica guardado no aparelho e sobe sozinho quando a rede voltar.",
        );
        return;
      }
      const parts: string[] = [];
      if (result.synced > 0) parts.push(`${result.synced} série(s) enviada(s)`);
      if (result.removed > 0)
        parts.push(`${result.removed} remoção(ões) aplicada(s)`);
      if (photos && photos.uploaded > 0)
        parts.push(`${photos.uploaded} foto(s) enviada(s)`);
      if (photos && photos.removed > 0)
        parts.push(`${photos.removed} foto(s) apagada(s) da nuvem`);
      if (photos && photos.restored > 0)
        parts.push(`${photos.restored} foto(s) recuperada(s) da nuvem`);

      // Havia rede, mas o servidor recusou ou não respondeu: não é "sem conexão".
      const failed =
        result.status === "error" || photos === null || photos.failed > 0;
      if (failed) {
        parts.push(
          parts.length === 0
            ? "O servidor não respondeu agora — o que falta continua guardado no aparelho e tenta de novo sozinho"
            : "o resto fica pra próxima tentativa",
        );
      }
      setFeedback(parts.length > 0 ? parts.join(" · ") : "Tudo em dia.");
    } finally {
      setSyncing(false);
    }
  }

  function confirmSignOut() {
    Alert.alert(
      "Sair da conta?",
      "Seus registros locais continuam salvos no aparelho.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Sair", style: "destructive", onPress: () => void sair() },
      ],
    );
  }

  return (
    <Screen bottomInset={24}>
      <View className="mb-6 flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-3">
          <BackButton />
          <Text className="flex-1 font-sans-semibold text-3xl text-paper">
            Configurações
          </Text>
        </View>
        <Pressable
          onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
          className="h-10 w-10 items-center justify-center rounded-full border border-hairline bg-glass-fill"
        >
          <Menu size={18} color={colors.paperForeground} />
        </Pressable>
      </View>

      <View className="gap-5">
        <View>
          <Text className="mb-2 font-sans-medium text-xs text-fog">Conta</Text>
          <GlassCard className="p-2">
            <View className="p-3.5">
              <Text className="font-sans text-[11px] text-fog">E-mail</Text>
              <Text className="font-sans-medium text-sm text-paper">
                {sessao?.usuario.email}
              </Text>
            </View>
            <TrocarSenha />
            <Pressable
              onPress={confirmSignOut}
              className="mt-1 flex-row items-center gap-3 rounded-px-md p-3.5 active:bg-glass-fill"
            >
              <LogOut size={18} color={colors.alertRed} />
              <Text className="font-sans-medium text-sm text-alert">
                Sair da conta
              </Text>
            </Pressable>
          </GlassCard>
        </View>

        <View>
          <Text className="mb-2 font-sans-medium text-xs text-fog">
            Sincronização
          </Text>
          <GlassCard>
            {pending.allSynced ? (
              <View className="flex-row items-center gap-2">
                <View className="h-2 w-2 rounded-full bg-volt" />
                <Text className="font-sans text-sm text-paper">
                  Tudo sincronizado com a nuvem.
                </Text>
              </View>
            ) : (
              <View className="gap-2">
                <SyncRow label="Séries aguardando envio" count={pending.sets} />
                <SyncRow
                  label="Destas, recusadas pelo servidor"
                  count={pending.rejected}
                />
                <SyncRow
                  label="Remoções aguardando envio"
                  count={pending.removals}
                />
                <SyncRow
                  label="Fotos aguardando upload"
                  count={pending.photos}
                />
              </View>
            )}

            <View className="mt-4">
              <PillButton
                variant="ghost"
                loading={syncing}
                onPress={() => void syncNow()}
              >
                Sincronizar agora
              </PillButton>
            </View>

            {feedback ? (
              <View className="mt-3 flex-row items-start gap-2">
                <RefreshCw size={13} color={colors.fogMuted} />
                <Text className="flex-1 font-sans text-xs text-fog">
                  {feedback}
                </Text>
              </View>
            ) : null}
          </GlassCard>
        </View>

        {__DEV__ && sessao ? <DadosDeExemplo userId={sessao.usuario.id} /> : null}

        <View>
          <Text className="mb-2 font-sans-medium text-xs text-fog">Sobre</Text>
          <GlassCard>
            <View className="flex-row items-baseline justify-between">
              <Text className="font-sans text-sm text-fog">Versão</Text>
              <Text className="font-mono text-sm text-paper">
                {Constants.expoConfig?.version ?? "0.1.0"}
              </Text>
            </View>
            <Text className="mt-3 font-sans text-xs text-fog">
              Px GYM — treino e nutrição offline-first. Seus registros ficam no
              aparelho e sincronizam com a nuvem quando há conexão.
            </Text>
          </GlassCard>
        </View>
      </View>
    </Screen>
  );
}

/** Troca da senha: é assim que a senha provisória vira a da pessoa. */
function TrocarSenha() {
  const { trocarSenha } = useAuth();
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [trocada, setTrocada] = useState(false);

  async function salvar() {
    if (salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await trocarSenha(atual, nova, confirmacao);
      if (r.erro) {
        setErro(r.erro);
        return;
      }
      setAtual("");
      setNova("");
      setConfirmacao("");
      setAberto(false);
      setTrocada(true);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View>
      <Pressable
        onPress={() => {
          setAberto((v) => !v);
          setErro(null);
          setTrocada(false);
        }}
        accessibilityRole="button"
        className="flex-row items-center gap-3 rounded-px-md p-3.5 active:bg-glass-fill"
      >
        <KeyRound size={18} color={colors.paperForeground} />
        <Text className="font-sans-medium text-sm text-paper">Trocar senha</Text>
      </Pressable>
      {trocada ? (
        <Text className="px-3.5 pb-2 font-sans text-xs text-volt">Senha trocada.</Text>
      ) : null}
      {aberto ? (
        <View className="gap-3 p-3.5">
          <Field
            label="Senha atual"
            value={atual}
            onChangeText={setAtual}
            secureTextEntry
            autoComplete="current-password"
          />
          <Field
            label="Senha nova"
            value={nova}
            onChangeText={setNova}
            secureTextEntry
            autoComplete="new-password"
          />
          <Field
            label="Confirmar senha nova"
            value={confirmacao}
            onChangeText={setConfirmacao}
            secureTextEntry
            autoComplete="new-password"
          />
          {erro ? <Text className="font-sans text-sm text-protein">{erro}</Text> : null}
          <PillButton loading={salvando} onPress={() => void salvar()}>
            Salvar senha nova
          </PillButton>
        </View>
      ) : null}
    </View>
  );
}

/** Só em desenvolvimento: popula a conta para demonstração e limpa depois. */
function DadosDeExemplo({ userId }: { userId: string }) {
  const [busy, setBusy] = useState<"carregar" | "remover" | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function carregar() {
    setBusy("carregar");
    setFeedback(null);
    try {
      const r = await carregarDadosDeExemplo(userId);
      setFeedback(
        r.nuvem === "ok"
          ? `${r.series} séries no aparelho, 4 avaliações e 1 plano de dieta na nuvem.`
          : `${r.series} séries no aparelho, mas a nuvem recusou as avaliações: ${r.mensagem}`,
      );
    } catch (e) {
      setFeedback(`Não deu certo: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  }

  async function remover() {
    setBusy("remover");
    setFeedback(null);
    try {
      await removerDadosDeExemplo(userId);
      setFeedback("Dados de exemplo removidos. O que você registrou de verdade continua aí.");
    } catch (e) {
      setFeedback(`Não deu certo: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View>
      <Text className="mb-2 font-sans-medium text-xs text-fog">
        Dados de exemplo (desenvolvimento)
      </Text>
      <GlassCard>
        <Text className="font-sans text-sm text-fog">
          Oito semanas de treino, quatro avaliações e um plano de dieta, para
          demonstrar o app. Tudo fica marcado e sai com o botão de remover.
        </Text>
        <View className="mt-4 gap-2">
          <PillButton loading={busy === "carregar"} onPress={() => void carregar()}>
            Carregar dados de exemplo
          </PillButton>
          <PillButton
            variant="ghost"
            loading={busy === "remover"}
            onPress={() => void remover()}
          >
            Remover dados de exemplo
          </PillButton>
        </View>
        {feedback ? (
          <Text className="mt-3 font-sans text-xs text-fog">{feedback}</Text>
        ) : null}
      </GlassCard>
    </View>
  );
}

function SyncRow({ label, count }: { label: string; count: number }) {
  if (count === 0) return null;
  return (
    <View className="flex-row items-center justify-between">
      <View className="flex-row items-center gap-2">
        <View className="h-2 w-2 rounded-full bg-carbs" />
        <Text className="font-sans text-sm text-paper">{label}</Text>
      </View>
      <Text className="font-mono text-sm text-paper">{count}</Text>
    </View>
  );
}
