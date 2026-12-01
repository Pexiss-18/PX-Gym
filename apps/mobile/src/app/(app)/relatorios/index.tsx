import { useCallback } from "react";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { DrawerActions } from "expo-router/react-navigation";
import { useCasosDeUso } from "@/adapters/context/CasosDeUsoContext";
import { HistoricoRelatoriosScreen } from "@/adapters/screens/HistoricoRelatoriosScreen";
import { useAuth } from "@/adapters/hooks/useAuth";

export default function HistoricoRelatoriosRoute() {
  const navigation = useNavigation();
  const { sessao } = useAuth();
  const { notificarMudanca } = useCasosDeUso();
  // Voltar à lista relê: outra pessoa pode ter avaliado ou aprovado.
  useFocusEffect(useCallback(() => notificarMudanca(), [notificarMudanca]));
  // Aluno chega pelo menu lateral (volta pro app); personal e coordenação
  // têm aqui a tela inicial, sem pra onde voltar.
  const aluno = sessao?.usuario.papel === "aluno";
  return (
    <HistoricoRelatoriosScreen
      onAbrir={(cicloId) => router.push(`/relatorios/${cicloId}`)}
      onNovoCiclo={() => router.push("/relatorios/novo")}
      onVoltar={
        aluno
          ? () => (router.canGoBack() ? router.back() : navigation.dispatch(DrawerActions.openDrawer()))
          : undefined
      }
    />
  );
}
