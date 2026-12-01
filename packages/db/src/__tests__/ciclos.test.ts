import { BusinessRuleError } from "@px/core";
import type { PxSupabaseClient } from "../client";
import { SupabaseCiclos } from "../repositories/ciclos";

function montar(resposta: { data?: unknown; error?: { code?: string; message: string } | null }, codigo: string | null = null) {
  const rpc = jest.fn(async () => ({ data: resposta.data ?? null, error: resposta.error ?? null }));
  return { rpc, ciclos: new SupabaseCiclos({ rpc } as unknown as PxSupabaseClient, () => codigo) };
}

describe("SupabaseCiclos", () => {
  it("lista com o código do personal quando a sessão é dele", async () => {
    const { rpc, ciclos } = montar({ data: [] }, "ABC");
    expect(await ciclos.listar()).toEqual([]);
    expect(rpc).toHaveBeenCalledWith("listar_ciclos", { p_codigo: "ABC" });
  });

  it("envia itens sem o status, que é só do aparelho", async () => {
    const { rpc, ciclos } = montar({ data: {} });
    await ciclos.enviarItens("c1", [{ chave: "t1", tipo: "atividade", dados: { horas: 1 }, status: "pending" }]);
    expect(rpc).toHaveBeenCalledWith("enviar_itens_ciclo", { p_ciclo: "c1", p_itens: [{ chave: "t1", tipo: "atividade", dados: { horas: 1 } }], p_codigo: null });
  });

  it("abre, decide, revoga e emite", async () => {
    const { rpc, ciclos } = montar({ data: { codigo: "X-Y", expiraEm: "2026-12-31T00:00:00Z" } });
    await ciclos.abrir("Ana", { titulo: "T", personalNome: "C", academia: "P", inicio: "a", fim: "b", horasMinimas: 1, horasPeriodo: 2 });
    await ciclos.decidir("c1", false, "motivo");
    await ciclos.revogarCodigo("a1");
    expect(await ciclos.emitirCodigo("a1")).toEqual({ codigo: "X-Y", expiraEm: new Date("2026-12-31T00:00:00Z") });
    expect(rpc.mock.calls.map((c: unknown[]) => c[0])).toEqual(["abrir_ciclo", "decidir_ciclo", "revogar_codigo_personal", "emitir_codigo_personal"]);
  });

  it("código desconhecido é null; recusa do servidor é regra; o resto é falta de conexão", async () => {
    expect(await montar({ data: null }).ciclos.consultarCodigo("X")).toBeNull();
    await expect(montar({ error: { code: "P0001", message: "Faltam horas." } }).ciclos.listar()).rejects.toThrow(new BusinessRuleError("Faltam horas."));
    await expect(montar({ error: { code: "42501", message: "permission denied for function abrir_ciclo" } }).ciclos.listar()).rejects.toThrow("sessão expirou");
    await expect(montar({ error: { message: "TypeError: fetch failed" } }).ciclos.listar()).rejects.toThrow("Confira sua internet");
  });
});
