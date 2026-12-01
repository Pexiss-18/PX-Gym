import { Email } from "../../domain/value-objects/email";
import type { AuthFailure, AuthGateway } from "../../domain/contracts";

/** Mínimo do Supabase Auth por padrão — validar antes evita ida à rede à toa. */
export const MIN_PASSWORD_LENGTH = 6;

/** Motivo de recusa: regra local (sem rede) ou resposta do provedor. */
export type AuthRejection =
  | "invalid-email"
  | "missing-password"
  | "password-too-short"
  | "password-mismatch"
  | AuthFailure;

export type SignUpResult =
  | { status: "signed-up" }
  /** Conta criada, mas o provedor exige clicar no link enviado por e-mail. */
  | { status: "confirmation-sent" }
  | { status: "rejected"; reason: AuthRejection };

/** Cadastro de conta nova com confirmação de senha. */
export class SignUpUseCase {
  constructor(private readonly auth: AuthGateway) {}

  async execute(input: {
    email: string;
    password: string;
    passwordConfirmation: string;
  }): Promise<SignUpResult> {
    if (!Email.isValid(input.email)) {
      return { status: "rejected", reason: "invalid-email" };
    }
    if (input.password.length < MIN_PASSWORD_LENGTH) {
      return { status: "rejected", reason: "password-too-short" };
    }
    if (input.password !== input.passwordConfirmation) {
      return { status: "rejected", reason: "password-mismatch" };
    }

    const outcome = await this.auth.signUp(
      Email.parse(input.email).value,
      input.password,
    );
    if (!outcome.ok) return { status: "rejected", reason: outcome.reason };
    return outcome.needsConfirmation
      ? { status: "confirmation-sent" }
      : { status: "signed-up" };
  }
}

export type ChangePasswordResult =
  | { status: "changed" }
  | { status: "rejected"; reason: AuthRejection };

/** Troca da própria senha, com a pessoa já logada. */
export class ChangePasswordUseCase {
  constructor(private readonly auth: AuthGateway) {}

  async execute(input: {
    email: string;
    current: string;
    next: string;
    confirmation: string;
  }): Promise<ChangePasswordResult> {
    if (input.current.length === 0) return { status: "rejected", reason: "missing-password" };
    if (input.next.length < MIN_PASSWORD_LENGTH) {
      return { status: "rejected", reason: "password-too-short" };
    }
    if (input.next !== input.confirmation) {
      return { status: "rejected", reason: "password-mismatch" };
    }
    if (input.next === input.current) return { status: "rejected", reason: "same-password" };

    const outcome = await this.auth.changePassword(input.email, input.current, input.next);
    return outcome.ok ? { status: "changed" } : { status: "rejected", reason: outcome.reason };
  }
}

export type RecoveryResult = { status: "ok" } | { status: "rejected"; reason: AuthRejection };

/**
 * "Esqueci a senha" em três passos: pedir o código, conferir, escolher a senha
 * nova. Pedir nunca diz se o e-mail tem conta: quem tem recebe o código.
 */
export class RecoverPasswordUseCase {
  constructor(private readonly auth: AuthGateway) {}

  async request(email: string): Promise<RecoveryResult> {
    if (!Email.isValid(email)) return { status: "rejected", reason: "invalid-email" };
    return resultado(await this.auth.requestPasswordReset(Email.parse(email).value));
  }

  async verify(email: string, code: string): Promise<RecoveryResult> {
    if (!Email.isValid(email)) return { status: "rejected", reason: "invalid-email" };
    const limpo = code.replace(/\s/g, "");
    if (!/^\d{6,10}$/.test(limpo)) return { status: "rejected", reason: "invalid-code" };
    return resultado(await this.auth.verifyRecoveryCode(Email.parse(email).value, limpo));
  }

  async setPassword(next: string, confirmation: string): Promise<RecoveryResult> {
    if (next.length < MIN_PASSWORD_LENGTH) return { status: "rejected", reason: "password-too-short" };
    if (next !== confirmation) return { status: "rejected", reason: "password-mismatch" };
    return resultado(await this.auth.setRecoveredPassword(next));
  }

  /** Desistiu no meio: o código conferido não pode deixar sessão aberta. */
  async cancel(): Promise<void> {
    await this.auth.signOut();
  }
}

function resultado(o: { ok: true } | { ok: false; reason: AuthFailure }): RecoveryResult {
  return o.ok ? { status: "ok" } : { status: "rejected", reason: o.reason };
}
