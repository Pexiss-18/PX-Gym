import { AtualizarNomeUseCase, nomeValido, normalizarNome } from "../use-cases/atualizar-nome";
import { SessionStorageFake } from "../../testing/fakes-ciclo";
import { FakeAuthGateway } from "../../testing/fakes";
import type { Sessao } from "../../domain/value-objects/sessao";

const SESSAO: Sessao = {
  usuario: { id: "u-aluno", nome: "Paulo", email: "paulo@exemplo.com", papel: "aluno" },
  token: "tok-123",
  expiraEm: null,
};

function montar(sessao: Sessao | null = SESSAO) {
  const auth = new FakeAuthGateway();
  const sessoes = new SessionStorageFake(sessao);
  return { auth, sessoes, caso: new AtualizarNomeUseCase(auth, sessoes) };
}

describe("nome de exibição", () => {
  it("normaliza espaços", () => {
    expect(normalizarNome("  Ana   Paula ")).toBe("Ana Paula");
  });

  it.each(["", " ", "A", "12", "--", "x".repeat(61)])("recusa %p", (nome) => {
    expect(nomeValido(nome)).toBe(false);
  });

  it.each(["Jo", "Paulo Rogério", "Zé", "x".repeat(60)])("aceita %p", (nome) => {
    expect(nomeValido(nome)).toBe(true);
  });
});

describe("AtualizarNomeUseCase", () => {
  it("grava no provedor e atualiza a sessão guardada no aparelho", async () => {
    const { auth, sessoes, caso } = montar();
    const r = await caso.execute({ nome: "  Paulo   Rogério " });
    expect(r).toEqual({
      status: "atualizado",
      sessao: { ...SESSAO, usuario: { ...SESSAO.usuario, nome: "Paulo Rogério" } },
    });
    expect(auth.names).toEqual(["Paulo Rogério"]);
    expect(sessoes.sessao?.usuario.nome).toBe("Paulo Rogério");
    expect(sessoes.sessao?.token).toBe("tok-123");
  });

  it("nome inválido não vai à rede", async () => {
    const { auth, caso } = montar();
    expect(await caso.execute({ nome: " a " })).toEqual({ status: "recusado", motivo: "nome-invalido" });
    expect(auth.names).toEqual([]);
  });

  it("sem sessão no aparelho não grava nada", async () => {
    const { auth, caso } = montar(null);
    expect(await caso.execute({ nome: "Paulo" })).toEqual({ status: "recusado", motivo: "sem-sessao" });
    expect(auth.names).toEqual([]);
  });

  it("falha do provedor mantém a sessão como estava", async () => {
    const { auth, sessoes, caso } = montar();
    auth.updateNameOutcome = { ok: false, reason: "network" };
    expect(await caso.execute({ nome: "Paulo Rogério" })).toEqual({ status: "recusado", motivo: "network" });
    expect(sessoes.sessao).toEqual(SESSAO);
  });
});
