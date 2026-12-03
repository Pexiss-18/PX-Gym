import { ChangePasswordUseCase, RecoverPasswordUseCase, SignUpUseCase } from "../use-cases/auth";
import { AutenticarUsuarioUseCase } from "../use-cases/autenticar-usuario";
import { EncerrarSessaoUseCase, RestaurarSessaoUseCase } from "../use-cases/gerenciar-sessao";
import { SessionStorageFake } from "../../testing/fakes-ciclo";
import { FixedClock } from "../../testing/fakes";
import { Email } from "../../domain/value-objects/email";
import { InvalidValueError } from "../../domain/errors";
import { FakeAuthGateway } from "../../testing/fakes";

describe("Email", () => {
  it("normaliza espaços e maiúsculas", () => {
    expect(Email.parse("  Paulo@Exemplo.COM ").value).toBe("paulo@exemplo.com");
  });

  it.each(["", "paulo", "paulo@", "@exemplo.com", "paulo@exemplo", "a b@c.com"])(
    "rejeita %p",
    (raw) => {
      expect(Email.isValid(raw)).toBe(false);
      expect(() => Email.parse(raw)).toThrow(InvalidValueError);
    },
  );
});

describe("AutenticarUsuarioUseCase", () => {
  const setup = () => {
    const auth = new FakeAuthGateway();
    const sessoes = new SessionStorageFake();
    return { auth, sessoes, useCase: new AutenticarUsuarioUseCase(auth, sessoes) };
  };

  it("entra, manda o e-mail normalizado e guarda a sessão no aparelho", async () => {
    const { auth, sessoes, useCase } = setup();
    const result = await useCase.execute({ email: " Paulo@Exemplo.com", senha: "segredo" });

    expect(result.status).toBe("autenticado");
    expect(auth.calls).toEqual([{ op: "signIn", email: "paulo@exemplo.com" }]);
    expect(sessoes.sessao?.usuario.papel).toBe("aluno");
  });

  it("e-mail malformado é recusado sem ir à rede", async () => {
    const { auth, sessoes, useCase } = setup();
    const result = await useCase.execute({ email: "paulo", senha: "segredo" });

    expect(result).toEqual({ status: "recusado", motivo: "invalid-email" });
    expect(auth.calls).toHaveLength(0);
    expect(sessoes.sessao).toBeNull();
  });

  it("senha vazia é recusada sem ir à rede", async () => {
    const { auth, useCase } = setup();
    const result = await useCase.execute({ email: "paulo@exemplo.com", senha: "" });

    expect(result).toEqual({ status: "recusado", motivo: "missing-password" });
    expect(auth.calls).toHaveLength(0);
  });

  it("repassa o motivo do provedor (ex.: sem rede) em vez de culpar a senha", async () => {
    const { auth, sessoes, useCase } = setup();
    auth.signInOutcome = { ok: false, reason: "network" };

    const result = await useCase.execute({ email: "paulo@exemplo.com", senha: "segredo" });

    expect(result).toEqual({ status: "recusado", motivo: "network" });
    expect(sessoes.sessao).toBeNull();
  });
});

describe("RestaurarSessaoUseCase / EncerrarSessaoUseCase", () => {
  const agora = new Date("2026-09-29T12:00:00Z");
  const usuario = { id: "u", nome: "U", email: "u@x.com", papel: "aluno" as const };

  it("sem nada guardado, não há sessão", async () => {
    expect(await new RestaurarSessaoUseCase(new SessionStorageFake(), new FixedClock(agora)).execute()).toBeNull();
  });

  it("devolve a sessão guardada que ainda vale", async () => {
    const sessao = { usuario, token: "t", expiraEm: new Date("2026-10-01T00:00:00Z") };
    const restaurada = await new RestaurarSessaoUseCase(new SessionStorageFake(sessao), new FixedClock(agora)).execute();
    expect(restaurada).toEqual(sessao);
  });

  it("sessão do provedor que o provedor já não tem é apagada (evita o app logado sem poder salvar)", async () => {
    const sessoes = new SessionStorageFake({ usuario, token: "t", expiraEm: null });
    const auth = new FakeAuthGateway();
    auth.providerSession = "missing";
    expect(await new RestaurarSessaoUseCase(sessoes, new FixedClock(agora), auth).execute()).toBeNull();
    expect(sessoes.sessao).toBeNull();
  });

  it("sem rede pra conferir, mantém a sessão do provedor", async () => {
    const sessao = { usuario, token: "t", expiraEm: null };
    const auth = new FakeAuthGateway();
    auth.providerSession = "unknown";
    expect(await new RestaurarSessaoUseCase(new SessionStorageFake(sessao), new FixedClock(agora), auth).execute()).toEqual(sessao);
    auth.providerSession = "active";
    expect(await new RestaurarSessaoUseCase(new SessionStorageFake(sessao), new FixedClock(agora), auth).execute()).toEqual(sessao);
  });

  it("sessão de personal por código (com validade) não depende do provedor", async () => {
    const sessao = { usuario: { ...usuario, papel: "personal" as const }, token: "token:abc", expiraEm: new Date("2026-10-01T00:00:00Z") };
    const auth = new FakeAuthGateway();
    auth.providerSession = "missing";
    expect(await new RestaurarSessaoUseCase(new SessionStorageFake(sessao), new FixedClock(agora), auth).execute()).toEqual(sessao);
  });

  it("sessão vencida é apagada do aparelho", async () => {
    const sessoes = new SessionStorageFake({ usuario, token: "t", expiraEm: new Date("2026-09-01T00:00:00Z") });
    expect(await new RestaurarSessaoUseCase(sessoes, new FixedClock(agora)).execute()).toBeNull();
    expect(sessoes.sessao).toBeNull();
  });

  it("sair apaga a sessão local mesmo se o provedor falhar", async () => {
    const auth = new FakeAuthGateway();
    auth.signOut = async () => {
      throw new Error("sem rede");
    };
    const sessoes = new SessionStorageFake({ usuario, token: "t", expiraEm: null });
    await expect(new EncerrarSessaoUseCase(auth, sessoes).execute()).rejects.toThrow("sem rede");
    expect(sessoes.sessao).toBeNull();
  });

  it("sair encerra no provedor", async () => {
    const auth = new FakeAuthGateway();
    await new EncerrarSessaoUseCase(auth, new SessionStorageFake()).execute();
    expect(auth.signedOut).toBe(true);
  });
});

describe("SignUpUseCase", () => {
  const valid = {
    email: "paulo@exemplo.com",
    password: "segredo1",
    passwordConfirmation: "segredo1",
  };

  it("cria conta com sessão imediata", async () => {
    const auth = new FakeAuthGateway();
    expect(await new SignUpUseCase(auth).execute(valid)).toEqual({
      status: "signed-up",
    });
  });

  it("projeto com confirmação de e-mail: avisa que o link foi enviado", async () => {
    const auth = new FakeAuthGateway();
    auth.signUpOutcome = { ok: true, needsConfirmation: true };

    expect(await new SignUpUseCase(auth).execute(valid)).toEqual({
      status: "confirmation-sent",
    });
  });

  it("senha curta é recusada antes da rede", async () => {
    const auth = new FakeAuthGateway();
    const result = await new SignUpUseCase(auth).execute({
      ...valid,
      password: "12345",
      passwordConfirmation: "12345",
    });

    expect(result).toEqual({ status: "rejected", reason: "password-too-short" });
    expect(auth.calls).toHaveLength(0);
  });

  it("confirmação diferente é recusada antes da rede", async () => {
    const auth = new FakeAuthGateway();
    const result = await new SignUpUseCase(auth).execute({
      ...valid,
      passwordConfirmation: "outra-senha",
    });

    expect(result).toEqual({ status: "rejected", reason: "password-mismatch" });
    expect(auth.calls).toHaveLength(0);
  });

  it("e-mail já cadastrado vem do provedor", async () => {
    const auth = new FakeAuthGateway();
    auth.signUpOutcome = { ok: false, reason: "email-taken" };

    expect(await new SignUpUseCase(auth).execute(valid)).toEqual({
      status: "rejected",
      reason: "email-taken",
    });
  });
});

describe("ChangePasswordUseCase", () => {
  const OK = { email: "a@b.co", current: "antiga1", next: "novasenha", confirmation: "novasenha" };

  it("troca a senha", async () => {
    const auth = new FakeAuthGateway();
    expect(await new ChangePasswordUseCase(auth).execute(OK)).toEqual({ status: "changed" });
    expect(auth.calls).toEqual([{ op: "changePassword", email: "a@b.co" }]);
  });

  it.each([
    [{ current: "" }, "missing-password"],
    [{ next: "123", confirmation: "123" }, "password-too-short"],
    [{ confirmation: "outra-coisa" }, "password-mismatch"],
    [{ next: "antiga1", confirmation: "antiga1" }, "same-password"],
  ])("recusa %j sem ir à rede", async (mudanca, reason) => {
    const auth = new FakeAuthGateway();
    expect(await new ChangePasswordUseCase(auth).execute({ ...OK, ...mudanca })).toEqual({ status: "rejected", reason });
    expect(auth.calls).toHaveLength(0);
  });

  it("senha atual errada volta do provedor", async () => {
    const auth = new FakeAuthGateway();
    auth.changePasswordOutcome = { ok: false, reason: "invalid-credentials" };
    expect(await new ChangePasswordUseCase(auth).execute(OK)).toEqual({ status: "rejected", reason: "invalid-credentials" });
  });
});

describe("RecoverPasswordUseCase", () => {
  const montar = () => {
    const auth = new FakeAuthGateway();
    return { auth, useCase: new RecoverPasswordUseCase(auth) };
  };

  it("pede, confere e troca", async () => {
    const { auth, useCase } = montar();
    expect(await useCase.request(" Ana@B.co ")).toEqual({ status: "ok" });
    expect(await useCase.verify("ana@b.co", " 123 456 ")).toEqual({ status: "ok" });
    expect(await useCase.setPassword("novasenha", "novasenha")).toEqual({ status: "ok" });
    expect(auth.newPassword).toBe("novasenha");
    expect(auth.calls.map((c) => [c.op, c.email])).toEqual([["requestReset", "ana@b.co"], ["verifyCode", "ana@b.co"]]);
  });

  it("recusa o que dá pra recusar sem ir à rede", async () => {
    const { auth, useCase } = montar();
    expect(await useCase.request("x")).toEqual({ status: "rejected", reason: "invalid-email" });
    expect(await useCase.verify("x", "123456")).toEqual({ status: "rejected", reason: "invalid-email" });
    expect(await useCase.verify("a@b.co", "12ab")).toEqual({ status: "rejected", reason: "invalid-code" });
    expect(await useCase.setPassword("123", "123")).toEqual({ status: "rejected", reason: "password-too-short" });
    expect(await useCase.setPassword("novasenha", "outra")).toEqual({ status: "rejected", reason: "password-mismatch" });
    expect(auth.calls).toHaveLength(0);
    expect(auth.newPassword).toBeNull();
  });

  it("código errado volta do provedor; desistir encerra a sessão aberta pelo código", async () => {
    const { auth, useCase } = montar();
    auth.recoveryOutcome = { ok: false, reason: "invalid-code" };
    expect(await useCase.verify("a@b.co", "000000")).toEqual({ status: "rejected", reason: "invalid-code" });
    await useCase.cancel();
    expect(auth.signedOut).toBe(true);
  });
});
