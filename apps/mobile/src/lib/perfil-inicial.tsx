import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useAuth } from "@/adapters/hooks/useAuth";
import { MODO_MOCK } from "./modo";
import { trainingProfileRepository } from "./plans";

/*
 * Questionário de boas-vindas: aluno sem perfil (user_profiles) responde
 * antes de usar o app. Quando o perfil existe, uma marca no aparelho evita
 * perguntar ao Supabase em toda abertura. Sem internet (ou servidor lento) o
 * app abre normal: a pergunta volta na próxima abertura com rede.
 */

export type StatusPerfilInicial = "verificando" | "pendente" | "completo";

const PRAZO_MS = 6000;
const chave = (userId: string) => `px:perfil-inicial:${userId}`;

type Estado = { status: StatusPerfilInicial; concluir(): Promise<void> };

const PerfilInicialContext = createContext<Estado | null>(null);

function comPrazo<T>(promessa: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<T>((_, rejeitar) => {
    timer = setTimeout(() => rejeitar(new Error("prazo")), PRAZO_MS);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

export function PerfilInicialProvider({ children }: PropsWithChildren) {
  const { sessao } = useAuth();
  const userId = sessao?.usuario.id ?? null;
  const precisaVerificar = !MODO_MOCK && !!userId && sessao?.usuario.papel === "aluno";
  // A resposta vale só pra conta que foi verificada: trocou de conta, verifica de novo.
  const [resposta, setResposta] = useState<{
    userId: string;
    status: Exclude<StatusPerfilInicial, "verificando">;
  } | null>(null);
  const status: StatusPerfilInicial = !precisaVerificar
    ? "completo"
    : resposta?.userId === userId
      ? resposta.status
      : "verificando";

  useEffect(() => {
    if (!precisaVerificar || !userId) return;
    let ativo = true;
    const responder = (s: "pendente" | "completo") => {
      if (ativo) setResposta({ userId, status: s });
    };
    (async () => {
      const marcado = await AsyncStorage.getItem(chave(userId)).catch(() => null);
      if (marcado) return responder("completo");
      try {
        const perfil = await comPrazo(trainingProfileRepository.get(userId));
        if (!perfil) return responder("pendente");
        await AsyncStorage.setItem(chave(userId), "1").catch(() => undefined);
        responder("completo");
      } catch {
        responder("completo");
      }
    })();
    return () => {
      ativo = false;
    };
  }, [precisaVerificar, userId]);

  const concluir = useCallback(async () => {
    if (!userId) return;
    await AsyncStorage.setItem(chave(userId), "1").catch(() => undefined);
    setResposta({ userId, status: "completo" });
  }, [userId]);

  const valor = useMemo(() => ({ status, concluir }), [status, concluir]);
  return <PerfilInicialContext.Provider value={valor}>{children}</PerfilInicialContext.Provider>;
}

export function usePerfilInicial(): Estado {
  const estado = useContext(PerfilInicialContext);
  if (!estado) throw new Error("usePerfilInicial fora do PerfilInicialProvider");
  return estado;
}
