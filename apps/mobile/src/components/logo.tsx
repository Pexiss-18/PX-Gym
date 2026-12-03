import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, Mask, Rect } from "react-native-svg";
import { colors } from "@px/tokens";

/*
 * Símbolo do Px GYM: um "P" cuja haste é a barra e a barriga é uma anilha
 * encaixada nela (furo no centro, sulco do disco). Mesma geometria de
 * scripts/gerar-icones.mjs, que gera os ícones do app — mudou lá, mude aqui.
 */
const HASTE = { x: 239, y: 210, w: 140, h: 604 };
const ANILHA = { cx: 549, cy: 446, r: 236 };
const FOLGA = 22;
const FURO = 74;
const SULCO = { r: 160, w: 18 };

// Recorte justo em volta do símbolo (sem margem).
const VB = { x: HASTE.x, y: HASTE.y, w: ANILHA.cx + ANILHA.r - HASTE.x, h: HASTE.h };

export function SimboloPx({ altura = 56, cor = colors.voltLime }: { altura?: number; cor?: string }) {
  const largura = (altura * VB.w) / VB.h;
  return (
    <Svg
      width={largura}
      height={altura}
      viewBox={`${VB.x} ${VB.y} ${VB.w} ${VB.h}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Defs>
        <Mask id="px-barra" maskUnits="userSpaceOnUse" x={VB.x} y={VB.y} width={VB.w} height={VB.h}>
          <Rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="white" />
          <Circle cx={ANILHA.cx} cy={ANILHA.cy} r={ANILHA.r + FOLGA} fill="black" />
        </Mask>
        <Mask id="px-anilha" maskUnits="userSpaceOnUse" x={VB.x} y={VB.y} width={VB.w} height={VB.h}>
          <Rect x={VB.x} y={VB.y} width={VB.w} height={VB.h} fill="white" />
          <Circle cx={ANILHA.cx} cy={ANILHA.cy} r={FURO} fill="black" />
          <Circle cx={ANILHA.cx} cy={ANILHA.cy} r={SULCO.r} fill="none" stroke="black" strokeWidth={SULCO.w} />
        </Mask>
      </Defs>
      <Rect
        x={HASTE.x}
        y={HASTE.y}
        width={HASTE.w}
        height={HASTE.h}
        rx={HASTE.w / 2}
        fill={cor}
        mask="url(#px-barra)"
      />
      <Circle cx={ANILHA.cx} cy={ANILHA.cy} r={ANILHA.r} fill={cor} mask="url(#px-anilha)" />
    </Svg>
  );
}

/** Símbolo + nome "Px GYM", centralizados (telas de entrada). */
export function MarcaPx({ altura = 64 }: { altura?: number }) {
  return (
    <View style={styles.marca} accessible accessibilityRole="image" accessibilityLabel="Px GYM">
      <SimboloPx altura={altura} />
      <Text style={styles.nome}>
        Px <Text style={styles.gym}>GYM</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  marca: { alignItems: "center", gap: 14 },
  nome: {
    color: colors.paperForeground,
    fontFamily: "Geist_600SemiBold",
    fontSize: 26,
    letterSpacing: -0.5,
  },
  gym: { color: colors.voltLime },
});
