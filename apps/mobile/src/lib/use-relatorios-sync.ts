import { useEffect } from "react";
import { AppState } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { useCasosDeUso } from "@/adapters/context/CasosDeUsoContext";
import { useAuth } from "@/adapters/hooks/useAuth";
import { MODO_MOCK } from "./modo";

/**
 * Fila dos relatórios do ciclo: envia o pendente depois de cada mudança, e ao
 * voltar a rede ou o app avisa as telas pra relerem (a leitura busca do
 * servidor). Falha é silenciosa: o item continua na fila.
 */
export function useRelatoriosSync() {
  const { casos, versao, notificarMudanca } = useCasosDeUso();
  const userId = useAuth().sessao?.usuario.id;

  useEffect(() => {
    if (!userId || MODO_MOCK) return;
    casos.sincronizarFila
      .execute()
      .then((r) => {
        if (r.status === "concluido" && r.enviados > 0) notificarMudanca();
      })
      .catch(() => undefined);
  }, [casos, versao, notificarMudanca, userId]);

  useEffect(() => {
    if (!userId || MODO_MOCK) return;
    const rede = NetInfo.addEventListener((s) => {
      if (s.isConnected) notificarMudanca();
    });
    const app = AppState.addEventListener("change", (s) => {
      if (s === "active") notificarMudanca();
    });
    return () => {
      rede();
      app.remove();
    };
  }, [notificarMudanca, userId]);
}
