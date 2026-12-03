import { useContext, useState, type PropsWithChildren } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { Eye, EyeOff } from "lucide-react-native";
import { colors, glass, radius, spacing } from "@px/tokens";
import { pedirCampoVisivel, useKeyboardAwareScroll } from "../../components/keyboard-aware";
import { MarcaPx } from "../../components/logo";
import { fontes, styles as ui } from "./ui";

/*
 * Moldura das telas de entrada (login, cadastro): a marca no topo, um brilho
 * ambiente nos cantos (DESIGN.md: 5–7%, longe do texto) e o formulário
 * centralizado quando o teclado está fechado.
 */
export function TelaAuth({
  children,
  slogan = "Treino, dieta e evolução no mesmo lugar.",
  compacta = false,
}: PropsWithChildren<{ slogan?: string; compacta?: boolean }>) {
  // Sem SafeAreaProvider (testes) cai pra zero em vez de quebrar.
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const { scrollRef, scrollProps, espaco } = useKeyboardAwareScroll();
  return (
    <View style={styles.tela}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.brilho, styles.brilhoTopo]} />
        <View style={[styles.brilho, styles.brilhoBase]} />
      </View>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.conteudo,
          { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardDismissMode="interactive"
        {...scrollProps}
      >
        <View style={[styles.cabeca, compacta && styles.cabecaCompacta]}>
          <MarcaPx altura={compacta ? 48 : 64} />
          <Text style={styles.slogan}>{slogan}</Text>
        </View>
        {children}
        {espaco > 0 ? <View style={{ height: espaco }} /> : null}
      </ScrollView>
    </View>
  );
}

/** Título e apoio no alto do cartão do formulário. */
export function CabecalhoForm({ titulo, apoio }: { titulo: string; apoio?: string }) {
  return (
    <View style={styles.cabecalhoForm}>
      <Text style={styles.tituloForm} accessibilityRole="header">
        {titulo}
      </Text>
      {apoio ? <Text style={ui.textoFraco}>{apoio}</Text> : null}
    </View>
  );
}

/** Campo de senha com o olho pra mostrar/ocultar o que foi digitado. */
export function CampoSenha({
  rotulo,
  onFocus,
  ...props
}: Omit<TextInputProps, "secureTextEntry"> & { rotulo: string }) {
  const [visivel, setVisivel] = useState(false);
  const Icone = visivel ? EyeOff : Eye;
  return (
    <View style={ui.campo}>
      <Text style={ui.rotulo}>{rotulo}</Text>
      <View style={styles.senha}>
        <TextInput
          accessibilityLabel={rotulo}
          placeholderTextColor={colors.fogMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={[ui.input, styles.senhaInput]}
          {...props}
          secureTextEntry={!visivel}
          onFocus={(e) => {
            pedirCampoVisivel();
            onFocus?.(e);
          }}
        />
        <Pressable
          onPress={() => setVisivel((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={visivel ? `Ocultar ${rotulo.toLowerCase()}` : `Mostrar ${rotulo.toLowerCase()}`}
          hitSlop={8}
          style={styles.olho}
        >
          <Icone size={18} color={colors.fogMuted} />
        </Pressable>
      </View>
    </View>
  );
}

/** Linha "ou" entre a ação principal e a alternativa. */
export function Divisor({ texto = "ou" }: { texto?: string }) {
  return (
    <View style={styles.divisor} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.traco} />
      <Text style={styles.divisorTexto}>{texto}</Text>
      <View style={styles.traco} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.inkGround, overflow: "hidden" },
  brilho: { position: "absolute", width: 360, height: 360, borderRadius: radius.full },
  brilhoTopo: {
    top: -140,
    right: -120,
    experimental_backgroundImage:
      "radial-gradient(circle, rgba(176,236,0,0.07) 0%, rgba(176,236,0,0) 70%)",
  },
  brilhoBase: {
    bottom: -160,
    left: -140,
    experimental_backgroundImage:
      "radial-gradient(circle, rgba(253,118,93,0.05) 0%, rgba(253,118,93,0) 70%)",
  },
  conteudo: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: spacing.md,
    gap: spacing.md,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  cabeca: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.md },
  cabecaCompacta: { marginBottom: 0 },
  slogan: { color: colors.fogMuted, fontSize: 14, fontFamily: fontes.regular, textAlign: "center" },
  cabecalhoForm: { gap: 4, marginBottom: spacing.xs },
  tituloForm: { color: colors.paperForeground, fontSize: 20, fontFamily: fontes.semibold, letterSpacing: -0.2 },
  senha: { justifyContent: "center" },
  senhaInput: { paddingRight: 48 },
  olho: {
    position: "absolute",
    right: 6,
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  divisor: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  traco: { flex: 1, height: 1, backgroundColor: colors.hairlineBorder },
  divisorTexto: { color: colors.fogMuted, fontSize: 12, fontFamily: fontes.medio },
});

export const authStyles = StyleSheet.create({
  /** Link discreto, alinhado à direita, logo abaixo da senha. */
  linkMiudo: { alignSelf: "flex-end", paddingVertical: 4 },
  linkMiudoTexto: { color: colors.fogMuted, fontSize: 13, fontFamily: fontes.medio },
  rodape: { alignItems: "center", gap: spacing.sm },
  linkRodape: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6 },
  linkRodapeTexto: { color: colors.fogMuted, fontSize: 13, fontFamily: fontes.medio },
  destaque: { color: colors.voltLime, fontFamily: fontes.semibold },
  cartaoForm: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.hairlineBorder,
    backgroundColor: glass.fill,
    padding: spacing.lg,
    gap: spacing.sm,
  },
});
