import { router, useLocalSearchParams } from "expo-router";
import { AtividadesFormScreen } from "@/adapters/screens/AtividadesFormScreen";
import { CampoDeData } from "@/components/campo-de-data";
import { localizacao } from "@/adapters/instancia";

export default function AtividadesRoute() {
  const { cicloId } = useLocalSearchParams<{ cicloId: string }>();
  return <AtividadesFormScreen cicloId={cicloId} localizacao={localizacao} CampoData={CampoDeData} onVoltar={() => router.back()} />;
}
