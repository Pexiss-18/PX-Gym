import { fireEvent, screen } from "@testing-library/react-native";
import { ALUNO, montar } from "../../__tests__/utils/montar";
import { NovoCicloScreen } from "../NovoCicloScreen";
import { RelatorioScreen } from "../RelatorioScreen";

const acoes = { onVoltar: jest.fn(), onRegistrarTreino: jest.fn(), onAvaliar: jest.fn(), onAssinar: jest.fn() };

describe("NovoCicloScreen", () => {
  it("cria o ciclo com o mês atual sugerido", async () => {
    const criado = jest.fn();
    const { renderizar, casos } = montar({ logado: ALUNO });
    await renderizar(<NovoCicloScreen hoje="2026-09-29" onVoltar={jest.fn()} onCriado={criado} />);
    expect((await screen.findByLabelText("Fim (AAAA-MM-DD)")).props.value).toBe("2026-09-30");

    await fireEvent.changeText(screen.getByLabelText("Título"), "Outubro");
    await fireEvent.changeText(screen.getByLabelText("Nome do personal"), "Bia");
    await fireEvent.changeText(screen.getByLabelText("Academia"), "Px Centro");
    await fireEvent.changeText(screen.getByLabelText("Horas mínimas"), "2");
    await fireEvent.press(screen.getByRole("button", { name: "Criar ciclo" }));

    await screen.findByRole("button", { name: "Criar ciclo" });
    expect(criado).toHaveBeenCalledTimes(1);
    const lista = await casos.listarRelatorios.execute({ usuario: ALUNO });
    expect(lista.map((c) => c.titulo)).toContain("Outubro");
  });

  it("mostra o que falta preencher", async () => {
    const criado = jest.fn();
    const { renderizar } = montar({ logado: ALUNO });
    await renderizar(<NovoCicloScreen onVoltar={jest.fn()} onCriado={criado} />);
    await fireEvent.press(await screen.findByRole("button", { name: "Criar ciclo" }));
    expect(await screen.findByText("Diga o nome do personal.")).toBeTruthy();
    expect(criado).not.toHaveBeenCalled();
  });
});

describe("RelatorioScreen — acesso do personal", () => {
  it("gera o código, que entra de verdade, e cancela", async () => {
    const { renderizar } = montar({ logado: ALUNO });
    await renderizar(<RelatorioScreen cicloId="ciclo-3" {...acoes} />);
    await fireEvent.press(await screen.findByRole("button", { name: "Gerar código do personal" }));
    expect((await screen.findByLabelText("Código do personal")).props.children).toMatch(/^CODIGO-/);

    await fireEvent.press(screen.getByRole("button", { name: "Cancelar acesso do personal" }));
    expect(await screen.findByText("Código cancelado.")).toBeTruthy();
    expect(screen.queryByLabelText("Código do personal")).toBeNull();
  });
});
