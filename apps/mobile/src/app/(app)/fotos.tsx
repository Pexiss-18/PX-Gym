import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { router, useNavigation } from "expo-router";
import { DrawerActions } from "expo-router/react-navigation";
import { Image } from "expo-image";
import { ImageIcon, Menu, User } from "lucide-react-native";
import { colors } from "@px/tokens";
import { Screen } from "@/components/screen";
import { BackButton } from "@/components/back-button";
import { GlassCard } from "@/components/glass-card";
import { PhotoViewer } from "@/components/photo-viewer";
import { PillButton } from "@/components/pill-button";
import { useAuth } from "@/adapters/hooks/useAuth";
import { MODO_MOCK } from "@/lib/modo";
import { apagarFotoMock, useFotosMock } from "@/lib/fotos-mock";

type FotoDaGaleria = {
  id: string;
  localUri?: string;
  demo?: boolean;
  takenAt: Date;
  syncStatus: string;
  /** Onde foi tirada; null sem permissão ou sem sinal (e no modo mock). */
  location?: { latitude: number; longitude: number } | null;
};

// No modo mock a galeria vive em memória; o módulo do SQLite nem é carregado.
const useFotos: (userId: string) => FotoDaGaleria[] = MODO_MOCK
  ? useFotosMock
  : // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("@/lib/use-local-data").useProgressPhotos;

const apagarFoto: (id: string) => Promise<unknown> = MODO_MOCK
  ? async (id) => apagarFotoMock(id)
  : // eslint-disable-next-line @typescript-eslint/no-require-imports
    require("@/lib/photos").deleteProgressPhoto;

/** Confirmação antes de apagar: a foto sai do aparelho e da nuvem. */
function confirmarExclusao(foto: FotoDaGaleria) {
  Alert.alert(
    "Apagar esta foto?",
    `Foto de ${formatDay(foto.takenAt)}. Ela sai do aparelho e da nuvem — não dá pra desfazer.`,
    [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: () => {
          apagarFoto(foto.id).catch(() =>
            Alert.alert("Não deu pra apagar", "Tente de novo em instantes."),
          );
        },
      },
    ],
  );
}

function formatDay(ms: Date): string {
  return ms.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

/** Galeria offline-first: as fotos moram no aparelho; o dot mostra o sync. */
export default function FotosScreen() {
  const navigation = useNavigation();
  const { sessao } = useAuth();
  const photos = useFotos(sessao?.usuario.id ?? "");
  // Índice da foto aberta em tela cheia; null = galeria.
  const [aberta, setAberta] = useState<number | null>(null);

  return (
    <Screen bottomInset={24}>
      <View className="mb-6 flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center gap-3">
          <BackButton />
          <View>
            <Text className="font-sans text-sm text-fog">Progresso</Text>
            <Text className="font-sans-semibold text-3xl text-paper">Fotos</Text>
          </View>
        </View>
        <Pressable
          onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
          className="h-10 w-10 items-center justify-center rounded-full border border-hairline bg-glass-fill"
        >
          <Menu size={18} color={colors.paperForeground} />
        </Pressable>
      </View>

      <View className="mb-5">
        <PillButton onPress={() => router.push((MODO_MOCK ? "/camera-demo" : "/camera") as never)}>
          Tirar foto de hoje
        </PillButton>
      </View>

      {photos.length === 0 ? (
        <GlassCard className="items-center py-10">
          <View className="h-14 w-14 items-center justify-center rounded-full bg-glass-strong">
            <ImageIcon size={24} color={colors.fogMuted} />
          </View>
          <Text className="mt-4 font-sans-semibold text-base text-paper">
            Nenhuma foto ainda
          </Text>
          <Text className="mt-1 px-6 text-center font-sans text-sm text-fog">
            Registre uma foto por semana no mesmo ângulo — é o jeito mais
            honesto de ver o progresso que a balança esconde.
          </Text>
        </GlassCard>
      ) : (
        <View className="flex-row flex-wrap justify-between gap-y-3">
          {photos.map((photo, i) => (
            <Pressable
              key={photo.id}
              className="w-[31.5%]"
              onPress={() => setAberta(i)}
              onLongPress={() => confirmarExclusao(photo)}
              accessibilityRole="button"
              accessibilityLabel={`Abrir foto de ${formatDay(photo.takenAt)}`}
              accessibilityHint="Toque para ver em tela cheia, segure para apagar"
            >
              <View className="aspect-square overflow-hidden rounded-px-md border border-hairline">
                {photo.demo ? (
                  <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#262a32" }}>
                    <User size={44} color={colors.fogMuted} strokeWidth={1.4} />
                  </View>
                ) : (
                  <Image
                    source={{ uri: photo.localUri }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="cover"
                    transition={150}
                  />
                )}
                <View
                  className="absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full"
                  style={{
                    backgroundColor:
                      photo.syncStatus === "synced"
                        ? colors.voltLime
                        : colors.carbsAmber,
                  }}
                />
              </View>
              <Text className="mt-1 text-center font-sans text-[11px] text-fog">
                {formatDay(photo.takenAt)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {photos.length > 0 ? (
        <View className="mt-5 flex-row items-center justify-center gap-4">
          <View className="flex-row items-center gap-1.5">
            <View
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colors.voltLime }}
            />
            <Text className="font-sans text-[11px] text-fog">na nuvem</Text>
          </View>
          <View className="flex-row items-center gap-1.5">
            <View
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: colors.carbsAmber }}
            />
            <Text className="font-sans text-[11px] text-fog">
              aguardando envio
            </Text>
          </View>
        </View>
      ) : null}
      {photos.length > 0 ? (
        <Text className="mt-2 text-center font-sans text-[11px] text-fog">
          Toque numa foto para ver em tela cheia, segure para apagar.
        </Text>
      ) : null}

      <PhotoViewer
        photos={photos}
        index={aberta}
        onClose={() => setAberta(null)}
        onDelete={confirmarExclusao}
      />
    </Screen>
  );
}
