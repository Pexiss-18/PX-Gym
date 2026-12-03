// Gera os ícones e a splash do app a partir do símbolo vetorial do Px GYM:
// um "P" cuja haste é a barra e a barriga é uma anilha encaixada nela.
//
// Uso (de dentro de apps/mobile): node scripts/gerar-icones.mjs
// A mesma geometria está em src/components/logo.tsx — mudou aqui, mude lá.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const sharp = require("sharp");

const VOLT = "#b0ec00";
const INK = "#0a0b0e";
const BRANCO = "#ffffff";

/** Geometria num quadro de 1024, já centralizada. */
export const SIMBOLO = {
  haste: { x: 239, y: 210, w: 140, h: 604 },
  anilha: { cx: 549, cy: 446, r: 236 },
  folga: 22,
  furo: 74,
  sulco: { r: 160, w: 18 },
};

function simboloSvg({ cor, fundo = null, escala = 1 }) {
  const { haste, anilha, folga, furo, sulco } = SIMBOLO;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <mask id="barra" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="white"/>
      <circle cx="${anilha.cx}" cy="${anilha.cy}" r="${anilha.r + folga}" fill="black"/>
    </mask>
    <mask id="anilha" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="white"/>
      <circle cx="${anilha.cx}" cy="${anilha.cy}" r="${furo}" fill="black"/>
      <circle cx="${anilha.cx}" cy="${anilha.cy}" r="${sulco.r}" fill="none" stroke="black" stroke-width="${sulco.w}"/>
    </mask>
  </defs>
  ${fundo ? `<rect width="1024" height="1024" fill="${fundo}"/>` : ""}
  <g transform="translate(512 512) scale(${escala}) translate(-512 -512)">
    <rect x="${haste.x}" y="${haste.y}" width="${haste.w}" height="${haste.h}" rx="${haste.w / 2}" fill="${cor}" mask="url(#barra)"/>
    <circle cx="${anilha.cx}" cy="${anilha.cy}" r="${anilha.r}" fill="${cor}" mask="url(#anilha)"/>
  </g>
</svg>`;
}

const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "assets", "images");
const png = (svg, tamanho) => sharp(Buffer.from(svg)).resize(tamanho, tamanho).png();

const saidas = [
  // iOS/Expo: o sistema arredonda os cantos; o símbolo ocupa ~60% do quadro.
  ["icon.png", simboloSvg({ cor: VOLT, fundo: INK, escala: 1.12 }), 1024],
  // Android adaptativo: o launcher recorta ~66% do centro; o símbolo fica na zona segura.
  ["android-icon-foreground.png", simboloSvg({ cor: VOLT, escala: 0.64 }), 1024],
  ["android-icon-background.png", `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${INK}"/></svg>`, 1024],
  ["android-icon-monochrome.png", simboloSvg({ cor: BRANCO, escala: 0.64 }), 1024],
  // Splash: só o símbolo, sem fundo (a cor vem do app.json).
  ["splash-icon.png", simboloSvg({ cor: VOLT, escala: 1.2 }), 1024],
  ["favicon.png", simboloSvg({ cor: VOLT, fundo: INK, escala: 1.2 }), 48],
];

for (const [nome, svg, tamanho] of saidas) {
  await png(svg, tamanho).toFile(path.join(pasta, nome));
  console.log("gerado", nome);
}
writeFileSync(path.join(pasta, "logo.svg"), simboloSvg({ cor: VOLT }));
console.log("gerado logo.svg");
