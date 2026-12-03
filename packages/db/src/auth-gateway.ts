import {
  isAuthError,
  isAuthRetryableFetchError,
} from "@supabase/supabase-js";
import type {
  AuthFailure,
  AuthGateway,
  AuthStepOutcome,
  ChangePasswordOutcome,
  Papel,
  Sessao,
  SignInOutcome,
  SignUpOutcome,
} from "@px/core";
import type { PxSupabaseClient } from "./client";

/** Traduz o erro do Supabase Auth pra linguagem do domínio. */
export function toAuthFailure(error: unknown): AuthFailure {
  // Sem rede / DNS / servidor pausado: o supabase-js embrulha o fetch nisso.
  if (isAuthRetryableFetchError(error)) return "network";
  if (!isAuthError(error)) return "unknown";

  switch (error.code) {
    case "invalid_credentials":
      return "invalid-credentials";
    case "email_not_confirmed":
      return "email-not-confirmed";
    case "user_already_exists":
    case "email_exists":
      return "email-taken";
    case "signup_disabled":
      return "signup-disabled";
    case "otp_expired":
      return "invalid-code";
    case "same_password":
      return "same-password";
    case "weak_password":
      return "weak-password";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "rate-limited";
  }
  // Servidores antigos respondem login errado com 400 e sem code.
  if (error.status === 400) return "invalid-credentials";
  return "unknown";
}

/** Implementação Supabase Auth do AuthGateway (e-mail e senha). */
export class SupabaseAuthGateway implements AuthGateway {
  constructor(private readonly client: PxSupabaseClient) {}

  async signIn(email: string, password: string): Promise<SignInOutcome> {
    const { data, error } = await this.client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) return { ok: false, reason: toAuthFailure(error) };
    return { ok: true, sessao: paraSessao(data.session) };
  }

  async signUp(email: string, password: string): Promise<SignUpOutcome> {
    const { data, error } = await this.client.auth.signUp({ email, password });
    if (error) return { ok: false, reason: toAuthFailure(error) };
    // Com confirmação de e-mail ligada no projeto, a conta nasce sem sessão.
    return { ok: true, needsConfirmation: data.session === null };
  }

  async changePassword(
    email: string,
    current: string,
    next: string,
  ): Promise<ChangePasswordOutcome> {
    // updateUser só exige a sessão; entrar de novo prova que a pessoa sabe a
    // senha atual (celular destravado na mão de outra pessoa não basta).
    const login = await this.client.auth.signInWithPassword({ email, password: current });
    if (login.error) return { ok: false, reason: toAuthFailure(login.error) };
    const { error } = await this.client.auth.updateUser({ password: next });
    if (error) return { ok: false, reason: toAuthFailure(error) };
    return { ok: true };
  }

  async requestPasswordReset(email: string): Promise<AuthStepOutcome> {
    const { error } = await this.client.auth.resetPasswordForEmail(email);
    if (error) return { ok: false, reason: toAuthFailure(error) };
    return { ok: true };
  }

  async verifyRecoveryCode(email: string, code: string): Promise<AuthStepOutcome> {
    const { error } = await this.client.auth.verifyOtp({ email, token: code, type: "recovery" });
    if (!error) return { ok: true };
    // Aqui só existe código: qualquer 4xx que não seja limite é código recusado.
    const reason = toAuthFailure(error);
    return { ok: false, reason: reason === "invalid-credentials" || reason === "unknown" ? "invalid-code" : reason };
  }

  async setRecoveredPassword(next: string): Promise<AuthStepOutcome> {
    const { error } = await this.client.auth.updateUser({ password: next });
    if (error) return { ok: false, reason: toAuthFailure(error) };
    // Quem tinha a senha antiga (ou um aparelho perdido) sai de todo lugar.
    await this.client.auth.signOut({ scope: "global" });
    return { ok: true };
  }

  async sessionStatus(userId: string): Promise<"active" | "missing" | "unknown"> {
    // getSession lê do aparelho e só vai à rede se precisar renovar o token.
    const { data, error } = await this.client.auth.getSession();
    if (error) return isAuthRetryableFetchError(error) ? "unknown" : "missing";
    return data.session?.user.id === userId ? "active" : "missing";
  }

  async updateName(name: string): Promise<AuthStepOutcome> {
    // user_metadata.name é de onde paraSessao tira o nome nos próximos logins.
    const { error } = await this.client.auth.updateUser({ data: { name } });
    if (error) return { ok: false, reason: toAuthFailure(error) };
    return { ok: true };
  }

  async signOut(): Promise<void> {
    // O supabase-js remove a sessão local mesmo quando a revogação remota
    // falha (sem rede), então o erro aqui não impede a saída.
    await this.client.auth.signOut();
  }
}

const PAPEIS: readonly Papel[] = ["aluno", "personal", "coordenacao"];

type SessaoSupabase = {
  access_token: string;
  user: {
    id: string;
    email?: string;
    user_metadata?: Record<string, unknown>;
    app_metadata?: Record<string, unknown>;
  };
};

/**
 * Traduz a sessão do Supabase pro domínio. O papel vem do app_metadata,
 * que só o servidor altera (o user_metadata a própria pessoa edita); quem não
 * tem é aluno. Sem expiração local: o supabase-js renova o token.
 */
export function paraSessao(sessao: SessaoSupabase): Sessao {
  const meta = sessao.user.user_metadata ?? {};
  const email = sessao.user.email ?? "";
  const papelMeta = sessao.user.app_metadata?.papel as Papel;
  const papel = PAPEIS.includes(papelMeta) ? papelMeta : "aluno";
  const nomeMeta = typeof meta.name === "string" ? meta.name.trim() : "";
  const prefixo = email.split("@")[0] ?? "";
  const nome = nomeMeta || prefixo.charAt(0).toUpperCase() + prefixo.slice(1) || "Atleta";
  return {
    usuario: { id: sessao.user.id, nome, email, papel },
    token: sessao.access_token,
    expiraEm: null,
  };
}
