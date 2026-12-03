import type { GeoPoint } from "@px/core";

/**
 * Link do Google Maps buscando academias em volta da pessoa. Abre no app do
 * Maps se estiver instalado (link universal) ou no navegador. Grátis, sem
 * chave: é só um link, não usa a API do Google.
 */
export function linkAcademiasNoMaps({ latitude, longitude }: GeoPoint): string {
  const coord = (n: number) => n.toFixed(5);
  return `https://www.google.com/maps/search/academia/@${coord(latitude)},${coord(longitude)},14z`;
}
