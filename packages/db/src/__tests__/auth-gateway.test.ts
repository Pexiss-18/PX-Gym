import {
  AuthApiError,
  AuthRetryableFetchError,
} from "@supabase/supabase-js";
import type { PxSupabaseClient } from "../client";
import { SupabaseAuthGateway, paraSessao, toAuthFailure } from "../auth-gateway";

function apiError(code: string | undefined, status = 400) {
  const error = new AuthApiError("recusado", status, code);
  return error;
}

describe("toAuthFailure", () => {
  it("falha de rede (DNS, projeto pausado, modo avião) vira network", () => {
    expect(
      toAuthFailure(new AuthRetryableFetchError("fetch failed", 0)),
    ).toBe("network");
  });

  it.each([
    ["invalid_credentials", "invalid-credentials"],
    ["email_not_confirmed", "email-not-confirmed"],
    ["user_already_exists", "email-taken"],
    ["email_exists", "email-taken"],
    ["signup_disabled", "signup-disabled"],
    ["same_password", "same-password"],
    ["otp_expired", "invalid-code"],
    ["weak_password", "weak-password"],
    ["over_email_send_rate_limit", "rate-limited"],
    ["over_request_rate_limit", "rate-limited"],
  ])("code %s → %s", (code, expected) => {
    expect(toAuthFailure(apiError(code))).toBe(expected);
  });

  it("servidor antigo: 400 sem code é credencial inválida", () => {
    expect(toAuthFailure(apiError(undefined, 400))).toBe("invalid-credentials");
  });

  it("qualquer outra coisa é unknown", () => {
    expect(toAuthFailure(apiError(undefined, 500))).toBe("unknown");
    expect(toAuthFailure(new Error("boom"))).toBe("unknown");
  });
});

function fakeAuthClient(auth: Record<string, unknown>) {
  return { auth } as unknown as PxSupabaseClient;
}

describe("SupabaseAuthGateway", () => {
  it("signIn ok devolve a sessão traduzida pro domínio", async () => {
    const client = fakeAuthClient({
      signInWithPassword: async () => ({
        data: {
          session: {
            access_token: "jwt",
            user: { id: "u1", email: "paulo@exemplo.com", user_metadata: {} },
          },
        },
        error: null,
      }),
    });
    expect(await new SupabaseAuthGateway(client).signIn("a@b.co", "x")).toEqual({
      ok: true,
      sessao: {
        usuario: { id: "u1", nome: "Paulo", email: "paulo@exemplo.com", papel: "aluno" },
        token: "jwt",
        expiraEm: null,
      },
    });
  });

  it("nome vem do user_metadata e papel do app_metadata", () => {
    const s = paraSessao({
      access_token: "jwt",
      user: { id: "u2", email: "c@x.com", user_metadata: { name: " Carla " }, app_metadata: { papel: "coordenacao" } },
    });
    expect(s.usuario).toMatchObject({ nome: "Carla", papel: "coordenacao" });
    expect(
      paraSessao({ access_token: "j", user: { id: "u3", app_metadata: { papel: "admin" } } }).usuario,
    ).toMatchObject({ nome: "Atleta", papel: "aluno", email: "" });
  });

  it("papel escrito pela própria pessoa no user_metadata é ignorado", () => {
    const s = paraSessao({
      access_token: "j",
      user: { id: "u4", email: "x@x.com", user_metadata: { papel: "coordenacao" } },
    });
    expect(s.usuario.papel).toBe("aluno");
  });

  it("changePassword confere a senha atual antes de trocar", async () => {
    const updateUser = jest.fn(async () => ({ error: null }));
    const certo = fakeAuthClient({ signInWithPassword: async () => ({ data: {}, error: null }), updateUser });
    expect(await new SupabaseAuthGateway(certo).changePassword("a@b.co", "atual", "nova123")).toEqual({ ok: true });
    expect(updateUser).toHaveBeenCalledWith({ password: "nova123" });

    updateUser.mockClear();
    const errado = fakeAuthClient({
      signInWithPassword: async () => ({ data: {}, error: apiError("invalid_credentials") }),
      updateUser,
    });
    expect(await new SupabaseAuthGateway(errado).changePassword("a@b.co", "x", "nova123")).toEqual({
      ok: false,
      reason: "invalid-credentials",
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("recuperação: confere o código, troca a senha e sai de todos os aparelhos", async () => {
    const resetPasswordForEmail = jest.fn(async () => ({ error: null }));
    const verifyOtp = jest.fn(async () => ({ error: null }));
    const updateUser = jest.fn(async () => ({ error: null }));
    const signOut = jest.fn(async () => ({ error: null }));
    const gw = new SupabaseAuthGateway(fakeAuthClient({ resetPasswordForEmail, verifyOtp, updateUser, signOut }));

    expect(await gw.requestPasswordReset("a@b.co")).toEqual({ ok: true });
    expect(await gw.verifyRecoveryCode("a@b.co", "123456")).toEqual({ ok: true });
    expect(await gw.setRecoveredPassword("nova123")).toEqual({ ok: true });
    expect(verifyOtp).toHaveBeenCalledWith({ email: "a@b.co", token: "123456", type: "recovery" });
    expect(updateUser).toHaveBeenCalledWith({ password: "nova123" });
    expect(signOut).toHaveBeenCalledWith({ scope: "global" });
  });

  it("recuperação: código errado, limite e senha recusada têm motivo próprio", async () => {
    const signOut = jest.fn();
    const gw = (over: Record<string, unknown>) => new SupabaseAuthGateway(fakeAuthClient({ signOut, ...over }));
    const erro = (code: string | undefined, status?: number) => async () => ({ error: apiError(code, status) });

    expect(await gw({ verifyOtp: erro("otp_expired", 403) }).verifyRecoveryCode("a@b.co", "1")).toEqual({ ok: false, reason: "invalid-code" });
    expect(await gw({ verifyOtp: erro(undefined, 403) }).verifyRecoveryCode("a@b.co", "1")).toEqual({ ok: false, reason: "invalid-code" });
    expect(await gw({ resetPasswordForEmail: erro("over_email_send_rate_limit", 429) }).requestPasswordReset("a@b.co")).toEqual({ ok: false, reason: "rate-limited" });
    expect(await gw({ updateUser: erro("weak_password", 422) }).setRecoveredPassword("x")).toEqual({ ok: false, reason: "weak-password" });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("sessionStatus confere se o supabase-js ainda tem a sessão desse usuário", async () => {
    const com = (data: unknown, error: unknown = null) =>
      new SupabaseAuthGateway(fakeAuthClient({ getSession: async () => ({ data, error }) }));
    expect(await com({ session: { user: { id: "u1" } } }).sessionStatus("u1")).toBe("active");
    expect(await com({ session: { user: { id: "outro" } } }).sessionStatus("u1")).toBe("missing");
    expect(await com({ session: null }).sessionStatus("u1")).toBe("missing");
    // refresh recusado (token revogado) = sem sessão; sem rede = não dá pra saber
    expect(await com({ session: null }, apiError("refresh_token_not_found")).sessionStatus("u1")).toBe("missing");
    expect(await com({ session: null }, new AuthRetryableFetchError("offline", 0)).sessionStatus("u1")).toBe("unknown");
  });

  it("updateName grava o nome no user_metadata, de onde paraSessao o lê", async () => {
    const updateUser = jest.fn(async () => ({ error: null }));
    const gw = new SupabaseAuthGateway(fakeAuthClient({ updateUser }));
    expect(await gw.updateName("Paulo Rogério")).toEqual({ ok: true });
    expect(updateUser).toHaveBeenCalledWith({ data: { name: "Paulo Rogério" } });

    const semRede = new SupabaseAuthGateway(
      fakeAuthClient({ updateUser: async () => ({ error: new AuthRetryableFetchError("offline", 0) }) }),
    );
    expect(await semRede.updateName("Paulo")).toEqual({ ok: false, reason: "network" });
  });

  it("signIn sem rede não diz que a senha está errada", async () => {
    const client = fakeAuthClient({
      signInWithPassword: async () => ({
        data: {},
        error: new AuthRetryableFetchError("fetch failed", 0),
      }),
    });
    expect(await new SupabaseAuthGateway(client).signIn("a@b.co", "x")).toEqual(
      { ok: false, reason: "network" },
    );
  });

  it("signUp sem sessão = confirmação de e-mail pendente", async () => {
    const client = fakeAuthClient({
      signUp: async () => ({ data: { session: null, user: {} }, error: null }),
    });
    expect(
      await new SupabaseAuthGateway(client).signUp("a@b.co", "segredo"),
    ).toEqual({ ok: true, needsConfirmation: true });
  });

  it("signUp com sessão = entra direto", async () => {
    const client = fakeAuthClient({
      signUp: async () => ({
        data: { session: { access_token: "t" }, user: {} },
        error: null,
      }),
    });
    expect(
      await new SupabaseAuthGateway(client).signUp("a@b.co", "segredo"),
    ).toEqual({ ok: true, needsConfirmation: false });
  });

  it("signOut não explode sem rede (a sessão local sai de qualquer jeito)", async () => {
    const signOut = jest.fn(async () => ({
      error: new AuthRetryableFetchError("fetch failed", 0),
    }));
    const client = fakeAuthClient({ signOut });

    await expect(new SupabaseAuthGateway(client).signOut()).resolves.toBeUndefined();
    expect(signOut).toHaveBeenCalledTimes(1);
  });
});
