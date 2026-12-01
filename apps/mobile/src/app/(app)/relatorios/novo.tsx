import { router } from "expo-router";
import { CampoDeData } from "@/components/campo-de-data";
import { NovoCicloScreen } from "@/adapters/screens/NovoCicloScreen";

export default function NovoCicloRoute() {
  return (
    <NovoCicloScreen
      CampoData={CampoDeData}
      onVoltar={() => router.back()}
      onCriado={(cicloId) => router.replace(`/relatorios/${cicloId}`)}
    />
  );
}
