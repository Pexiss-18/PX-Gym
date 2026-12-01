import type { AcompanhamentoGateway, NovoCiclo } from "../../domain/contracts";
import { CicloAvaliacao } from "../../domain/entities/ciclo-avaliacao";
import type { UsuarioAutenticado } from "../../domain/value-objects/sessao";
import { SequenceIds } from "../../testing/fakes";
import { CicloAvaliacaoRepositoryFake } from "../../testing/fakes-ciclo";
import { AbrirCicloUseCase } from "../use-cases/abrir-ciclo";
import { CodigoPersonalUseCase } from "../use-cases/codigo-personal";

const ALUNO: UsuarioAutenticado = { id: "u1", nome: "Ana", email: "a@b.co", papel: "aluno" };
const OK = { usuario: ALUNO, titulo: " Dezembro ", personalNome: "Carla", academia: "Px", inicio: "2026-12-01", fim: "2026-12-31", horasMinimas: 12 };

class GatewayFake implements AcompanhamentoGateway {
  abertos: NovoCiclo[] = [];
  revogados: string[] = [];
  erro: Error | null = null;
  async abrirCiclo(_aluno: { id: string; nome: string }, novo: NovoCiclo) {
    if (this.erro) throw this.erro;
    this.abertos.push(novo);
    return "ciclo-novo";
  }
  async emitirCodigo(id: string) {
    return { codigo: `COD-${id}`, expiraEm: new Date("2026-12-31") };
  }
  async revogarCodigo(id: string) {
    this.revogados.push(id);
  }
}

describe("AbrirCicloUseCase", () => {
  const montar = () => {
    const gateway = new GatewayFake();
    return { gateway, useCase: new AbrirCicloUseCase(gateway, new SequenceIds()) };
  };

  it("abre com o teto de horas calculado pelo período", async () => {
    const { gateway, useCase } = montar();
    expect(await useCase.execute(OK)).toEqual({ ok: true, valor: { cicloId: "ciclo-novo" } });
    expect(gateway.abertos[0]).toMatchObject({ titulo: "Dezembro", horasMinimas: 12, horasPeriodo: 31 * 4 });
  });

  it.each([
    [{ titulo: " " }, "título"],
    [{ personalNome: "" }, "personal"],
    [{ academia: "" }, "academia"],
    [{ horasMinimas: 0 }, "horas mínimas"],
    [{ horasMinimas: NaN }, "horas mínimas"],
    [{ horasMinimas: 500 }, "maior que o período"],
    [{ fim: "2026-11-01" }, "termina antes"],
    [{ inicio: "ontem" }, "AAAA-MM-DD"],
  ])("recusa %j sem ir ao servidor", async (mudanca, trecho) => {
    const { gateway, useCase } = montar();
    const r = await useCase.execute({ ...OK, ...mudanca });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro.mensagem).toContain(trecho);
    expect(gateway.abertos).toHaveLength(0);
  });

  it("só aluno abre; falha do servidor vira mensagem", async () => {
    const { gateway, useCase } = montar();
    const r = await useCase.execute({ ...OK, usuario: { ...ALUNO, papel: "personal" } });
    expect(r).toMatchObject({ ok: false, erro: { tipo: "sem-permissao" } });
    gateway.erro = new Error("Sem conexão");
    expect(await useCase.execute(OK)).toMatchObject({ ok: false, erro: { tipo: "falha-externa", mensagem: "Sem conexão" } });
  });
});

describe("CodigoPersonalUseCase", () => {
  const ciclo = CicloAvaliacao.abrir({ id: "c1", acompanhamentoId: "a1", alunoId: "u1", personalId: "p1", titulo: "T", inicio: "2026-12-01", fim: "2026-12-31", horasMinimas: 2, horasPeriodo: 40 });
  const montar = () => {
    const gateway = new GatewayFake();
    return { gateway, useCase: new CodigoPersonalUseCase(new CicloAvaliacaoRepositoryFake([ciclo]), gateway) };
  };

  it("emite e revoga no acompanhamento do ciclo", async () => {
    const { gateway, useCase } = montar();
    expect(await useCase.emitir({ usuario: ALUNO, cicloId: "c1" })).toMatchObject({ ok: true, valor: { codigo: "COD-a1" } });
    expect((await useCase.revogar({ usuario: ALUNO, cicloId: "c1" })).ok).toBe(true);
    expect(gateway.revogados).toEqual(["a1"]);
  });

  it("só o aluno daquele ciclo", async () => {
    const { useCase } = montar();
    expect(await useCase.emitir({ usuario: { ...ALUNO, id: "outro" }, cicloId: "c1" })).toMatchObject({ ok: false, erro: { tipo: "sem-permissao" } });
    expect(await useCase.emitir({ usuario: ALUNO, cicloId: "nada" })).toMatchObject({ ok: false, erro: { tipo: "nao-encontrado" } });
  });

  it("falha do servidor vira resultado", async () => {
    const { gateway, useCase } = montar();
    gateway.emitirCodigo = () => Promise.reject(new Error("caiu"));
    expect(await useCase.emitir({ usuario: ALUNO, cicloId: "c1" })).toMatchObject({ ok: false, erro: { mensagem: "caiu" } });
  });
});
