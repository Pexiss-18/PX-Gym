import { router } from "expo-router";
import { RecuperarSenhaScreen } from "@/adapters/screens/RecuperarSenhaScreen";

export default function RecuperarSenhaRoute() {
  return <RecuperarSenhaScreen onVoltar={() => (router.canGoBack() ? router.back() : router.replace("/login"))} />;
}
