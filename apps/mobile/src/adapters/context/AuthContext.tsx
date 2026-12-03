import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import {
  MIN_PASSWORD_LENGTH,
  NOME_MAX,
  NOME_MIN,
  type AuthRejection,
  type RecoveryResult,
  type RecusaNome,
  type RecusaToken,
  type Sessao,
} from "@px/core";
import type { ServicosAuth } from "../composicao";

/*
 * Context API da sessão. Mora na camada de adapters: domínio e aplicação
 * nunca importam isto. O <AuthProvider> envolve a raiz do app e qualquer
 * tela lê o usuário logado com useAuth() — sem prop drilling de "usuario"
 * por cinco níveis de componente.
 */

export const MENSAGENS_RECUSA: Record<AuthRejection, string> = {
  "invalid-email": "Confira o e-mail — o formato não parece válido.",
  "missing-password": "Digite sua senha.",
  "password-too-short": `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  "password-mismatch": "As senhas não conferem.",
  "invalid-credentials": "E-mail ou senha inválidos.",
  "email-not-confirmed": "Confirme seu e-mail pelo link que enviamos antes de entrar.",
  "email-taken": "Já existe uma conta com esse e-mail.",
  "signup-disabled": "O cadastro está fechado. Peça sua conta a quem administra o Px GYM.",
  "invalid-code": "Código errado ou vencido. Confira o e-mail ou peça outro.",
  "same-password": "A senha nova precisa ser diferente da atual.",
  "weak-password": "Essa senha é fraca demais — tente uma mais longa.",
  "rate-limited": "Muitas tentativas seguidas. Espere um pouco e tente de novo.",
  network: "Sem conexão com o servidor. Confira sua internet e tente de novo.",
  unknown: "Não foi possível concluir agora. Tente novamente.",
};

export const MENSAGENS_TOKEN: Record<RecusaToken, string> = {
  "token-invalido": "Código não encontrado. Confira com o aluno.",
  "token-expirado": "Este código expirou. Peça um novo ao aluno.",
  "token-revogado": "Este código foi cancelado pelo aluno.",
  "acompanhamento-encerrado": "O acompanhamento deste aluno já foi encerrado.",
};

export const MENSAGENS_NOME: Record<RecusaNome, string> = {
  ...MENSAGENS_RECUSA,
  "nome-invalido": `Digite seu nome (de ${NOME_MIN} a ${NOME_MAX} letras).`,
  "sem-sessao": "Sua sessão expirou. Entre de novo pra salvar o nome.",
};

export type EstadoAuth = {
  sessao: Sessao | null;
  /** true enquanto a sessão salva no aparelho ainda está sendo lida. */
  carregando: boolean;
  entrar(email: string, senha: string): Promise<{ erro: string | null }>;
  entrarComToken(token: string): Promise<{ erro: string | null }>;
  cadastrar(
    email: string,
    senha: string,
    confirmacao: string,
  ): Promise<{ erro: string | null; confirmacaoEnviada: boolean }>;
  trocarSenha(atual: string, nova: string, confirmacao: string): Promise<{ erro: string | null }>;
  /** "Esqueci a senha": pedir o código, conferir, escolher a senha nova. */
  recuperacao: {
    pedir(email: string): Promise<{ erro: string | null }>;
    conferir(email: string, codigo: string): Promise<{ erro: string | null }>;
    definir(nova: string, confirmacao: string): Promise<{ erro: string | null }>;
    cancelar(): Promise<void>;
  };
  /** Troca o nome de exibição; a sessão em memória já sai com o nome novo. */
  atualizarNome(nome: string): Promise<{ erro: string | null }>;
  sair(): Promise<void>;
};

export const AuthContext = createContext<EstadoAuth | null>(null);

export function AuthProvider({
  servicos,
  children,
}: PropsWithChildren<{ servicos: ServicosAuth }>) {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  const [carregando, setCarregando] = useState(true);

  // Abertura do app: sessão salva no SecureStore (se ainda valer).
  useEffect(() => {
    let ativo = true;
    servicos.restaurar
      .execute()
      .catch(() => null)
      .then((salva) => {
        if (!ativo) return;
        setSessao(salva);
        setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [servicos]);

  const entrar = useCallback(
    async (email: string, senha: string) => {
      const r = await servicos.autenticar.execute({ email, senha });
      if (r.status === "recusado") return { erro: MENSAGENS_RECUSA[r.motivo] };
      setSessao(r.sessao);
      return { erro: null };
    },
    [servicos],
  );

  const entrarComToken = useCallback(
    async (token: string) => {
      const r = await servicos.acessarViaToken.execute({ token }).catch(() => null);
      if (!r) return { erro: MENSAGENS_RECUSA.network };
      if (r.status === "recusado") return { erro: MENSAGENS_TOKEN[r.motivo] };
      setSessao(r.sessao);
      return { erro: null };
    },
    [servicos],
  );

  const cadastrar = useCallback(
    async (email: string, senha: string, confirmacao: string) => {
      const r = await servicos.cadastrar.execute({
        email,
        password: senha,
        passwordConfirmation: confirmacao,
      });
      return {
        erro: r.status === "rejected" ? MENSAGENS_RECUSA[r.reason] : null,
        confirmacaoEnviada: r.status === "confirmation-sent",
      };
    },
    [servicos],
  );

  const email = sessao?.usuario.email ?? "";
  const trocarSenha = useCallback(
    async (atual: string, nova: string, confirmacao: string) => {
      const r = await servicos.trocarSenha.execute({
        email,
        current: atual,
        next: nova,
        confirmation: confirmacao,
      });
      if (r.status === "changed") return { erro: null };
      // Aqui o e-mail já é o da conta: só a senha atual pode estar errada.
      if (r.reason === "invalid-credentials") return { erro: "A senha atual está errada." };
      return { erro: MENSAGENS_RECUSA[r.reason] };
    },
    [servicos, email],
  );

  const recuperacao = useMemo(() => {
    const erroDe = (r: RecoveryResult) => ({
      erro: r.status === "ok" ? null : MENSAGENS_RECUSA[r.reason],
    });
    return {
      pedir: async (para: string) => erroDe(await servicos.recuperarSenha.request(para)),
      conferir: async (para: string, codigo: string) =>
        erroDe(await servicos.recuperarSenha.verify(para, codigo)),
      definir: async (nova: string, confirmacao: string) =>
        erroDe(await servicos.recuperarSenha.setPassword(nova, confirmacao)),
      cancelar: () => servicos.recuperarSenha.cancel().catch(() => undefined),
    };
  }, [servicos]);

  const atualizarNome = useCallback(
    async (nome: string) => {
      const r = await servicos.atualizarNome.execute({ nome }).catch(() => null);
      if (!r) return { erro: MENSAGENS_RECUSA.network };
      if (r.status === "recusado") return { erro: MENSAGENS_NOME[r.motivo] };
      setSessao(r.sessao);
      return { erro: null };
    },
    [servicos],
  );

  const sair = useCallback(async () => {
    try {
      await servicos.encerrar.execute();
    } catch {
      // Sem rede pra avisar o provedor: o use case já apagou a sessão do
      // aparelho, então a saída local vale do mesmo jeito.
    }
    setSessao(null);
  }, [servicos]);

  const valor = useMemo<EstadoAuth>(
    () => ({ sessao, carregando, entrar, entrarComToken, cadastrar, trocarSenha, recuperacao, atualizarNome, sair }),
    [sessao, carregando, entrar, entrarComToken, cadastrar, trocarSenha, recuperacao, atualizarNome, sair],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
