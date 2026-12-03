import type { AuthGateway, Clock, SessionStorage } from "../../domain/contracts";
import { sessaoValida, type Sessao } from "../../domain/value-objects/sessao";

/**
 * Abertura do app: devolve a sessão guardada se ainda valer. Sessão
 * vencida é apagada — não adianta entrar com ela.
 *
 * Sessão do provedor (expiraEm null) também é conferida com o `auth`: se o
 * provedor já não tem sessão desse usuário (senha trocada em outro aparelho,
 * token revogado), a do aparelho é apagada. Sem isso o app parecia logado,
 * mas o banco recusava tudo por RLS. Sem rede ("unknown"), mantém.
 */
export class RestaurarSessaoUseCase {
  constructor(
    private readonly sessoes: SessionStorage,
    private readonly clock: Clock,
    private readonly auth?: Pick<AuthGateway, "sessionStatus">,
  ) {}

  async execute(): Promise<Sessao | null> {
    const sessao = await this.sessoes.carregar();
    if (!sessao) return null;
    if (!sessaoValida(sessao, this.clock.now())) {
      await this.sessoes.limpar();
      return null;
    }
    if (sessao.expiraEm === null && this.auth) {
      const status = await this.auth.sessionStatus(sessao.usuario.id).catch(() => "unknown" as const);
      if (status === "missing") {
        await this.sessoes.limpar();
        return null;
      }
    }
    return sessao;
  }
}

/** Sair: encerra no provedor e apaga do aparelho, mesmo sem rede. */
export class EncerrarSessaoUseCase {
  constructor(
    private readonly auth: AuthGateway,
    private readonly sessoes: SessionStorage,
  ) {}

  async execute(): Promise<void> {
    try {
      await this.auth.signOut();
    } finally {
      await this.sessoes.limpar();
    }
  }
}
