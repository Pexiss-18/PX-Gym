import { Text, View } from "react-native";
import { colors } from "@px/tokens";
import type { GeoPoint, NearbyGym } from "@px/core";
import { GYM_MAP_STYLE } from "./gym-map-style";

/**
 * Mapa das academias — versão Android: MapLibre com tiles vetoriais do
 * OpenStreetMap (OpenFreeMap), sem chave e sem billing. A conta Google Cloud
 * do projeto está sem faturamento, então o Google Maps renderizaria um mapa
 * em branco no APK.
 */

/*
 * O MapLibre é módulo nativo: existe no APK, não no Expo Go. Importado no
 * topo, derrubava o app INTEIRO no Expo Go Android (o Expo Router carrega
 * todas as rotas). Carregado sob demanda, só a área do mapa degrada — a
 * lista de academias continua funcionando.
 */
type MapLibre = typeof import("@maplibre/maplibre-react-native");
let maplibre: MapLibre | null | undefined;
function carregarMapLibre(): MapLibre | null {
  if (maplibre === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      maplibre = require("@maplibre/maplibre-react-native") as MapLibre;
    } catch {
      maplibre = null;
    }
  }
  return maplibre;
}

export function GymMap({
  center,
  gyms,
}: {
  center: GeoPoint;
  gyms: NearbyGym[];
}) {
  const ml = carregarMapLibre();
  if (!ml) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 16 }}>
        <Text style={{ color: colors.fogMuted, textAlign: "center" }}>
          Mapa disponível só no app instalado (APK). A lista abaixo funciona normalmente.
        </Text>
      </View>
    );
  }
  const { Camera, Map, Marker, UserLocation } = ml;
  return (
    <Map style={{ flex: 1 }} mapStyle={GYM_MAP_STYLE}>
      <Camera
        initialViewState={{
          center: [center.longitude, center.latitude],
          zoom: 13,
        }}
      />
      <UserLocation />
      {gyms.map((gymItem) => (
        <Marker
          key={gymItem.id}
          id={gymItem.id}
          lngLat={[gymItem.location.longitude, gymItem.location.latitude]}
        >
          <View
            style={{
              height: 18,
              width: 18,
              borderRadius: 9,
              backgroundColor: colors.voltLime,
              borderWidth: 3,
              borderColor: colors.inkSurface,
            }}
          />
        </Marker>
      ))}
    </Map>
  );
}
