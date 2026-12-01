import type { StyleSpecification } from "@maplibre/maplibre-react-native";

/*
 * Fundo do mapa das academias (Android). O raster do OpenStreetMap vinha com
 * trilhas, estúdios e lojas desenhados na imagem, misturados com os nossos
 * pontos. Este estilo usa os tiles vetoriais do OpenFreeMap (dados do OSM,
 * grátis e sem chave) e desenha só água, verde, ruas e nomes de lugar: os
 * únicos pontos na tela são as academias da busca.
 */
const VIAS = ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"];
const FONTE = ["Noto Sans Regular"];

export const GYM_MAP_STYLE: StyleSpecification = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    mapa: {
      type: "vector",
      url: "https://tiles.openfreemap.org/planet",
      attribution: "© OpenMapTiles © OpenStreetMap contributors",
    },
  },
  layers: [
    { id: "fundo", type: "background", paint: { "background-color": "#16181d" } },
    {
      id: "verde",
      type: "fill",
      source: "mapa",
      "source-layer": "landcover",
      filter: ["in", ["get", "class"], ["literal", ["wood", "grass"]]],
      paint: { "fill-color": "#1a2320", "fill-opacity": 0.7 },
    },
    {
      id: "agua",
      type: "fill",
      source: "mapa",
      "source-layer": "water",
      paint: { "fill-color": "#1d2a3a" },
    },
    {
      id: "vias",
      type: "line",
      source: "mapa",
      "source-layer": "transportation",
      filter: ["in", ["get", "class"], ["literal", VIAS]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          ["get", "class"],
          ["motorway", "trunk", "primary"],
          "#4a505c",
          ["secondary", "tertiary"],
          "#3a3f49",
          "#2c3038",
        ],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 14, 2.2, 18, 9],
      },
    },
    {
      id: "nomes-das-vias",
      type: "symbol",
      source: "mapa",
      "source-layer": "transportation_name",
      minzoom: 14,
      filter: ["in", ["get", "class"], ["literal", VIAS]],
      layout: {
        "symbol-placement": "line",
        "text-field": ["get", "name"],
        "text-font": FONTE,
        "text-size": 11,
      },
      paint: { "text-color": "#9aa1ad", "text-halo-color": "#16181d", "text-halo-width": 1.2 },
    },
    {
      id: "nomes-dos-lugares",
      type: "symbol",
      source: "mapa",
      "source-layer": "place",
      filter: [
        "in",
        ["get", "class"],
        ["literal", ["city", "town", "village", "suburb", "neighbourhood", "quarter"]],
      ],
      layout: {
        "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
        "text-font": FONTE,
        "text-size": ["match", ["get", "class"], ["city", "town"], 15, 12],
      },
      paint: { "text-color": "#c9ced8", "text-halo-color": "#16181d", "text-halo-width": 1.4 },
    },
  ],
};
