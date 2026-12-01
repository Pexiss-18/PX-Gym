import { fireEvent, screen } from "@testing-library/react-native";
import { FakeAuthGateway } from "@px/core/testing/fakes";
import { montar } from "../../__tests__/utils/montar";
import { RecuperarSenhaScreen } from "../RecuperarSenhaScreen";

async function ateOCodigo(auth: FakeAuthGateway, voltar = jest.fn()) {
  const { renderizar } = montar({ auth });
  const tela = await renderizar(<RecuperarSenhaScreen onVoltar={voltar} />);
  await fireEvent.changeText(await screen.findByLabelText("E-mail da conta"), "ana@b.co");
  await fireEvent.press(screen.getByRole("button", { name: "Enviar código" }));
  await screen.findByLabelText("Código do e-mail");
  return { tela, voltar };
}

async function conferir() {
  await fireEvent.changeText(screen.getByLabelText("Código do e-mail"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Conferir código" }));
}

describe("RecuperarSenhaScreen", () => {
  it("pede o código, confere e troca a senha", async () => {
    const auth = new FakeAuthGateway();
    const { voltar } = await ateOCodigo(auth);
    expect(screen.getByText(/Se houver conta com ana@b.co/)).toBeTruthy();
    await conferir();
    await fireEvent.changeText(await screen.findByLabelText("Senha nova"), "novasenha");
    await fireEvent.changeText(screen.getByLabelText("Confirmar senha nova"), "novasenha");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar senha nova" }));

    expect(await screen.findByText(/Senha trocada/)).toBeTruthy();
    expect(auth.newPassword).toBe("novasenha");
    await fireEvent.press(screen.getByRole("button", { name: "Entrar" }));
    expect(voltar).toHaveBeenCalled();
  });

  it("código errado explica e deixa pedir outro", async () => {
    const auth = new FakeAuthGateway();
    await ateOCodigo(auth);
    auth.recoveryOutcome = { ok: false, reason: "invalid-code" };
    await conferir();
    expect(await screen.findByText(/Código errado ou vencido/)).toBeTruthy();
    auth.recoveryOutcome = { ok: true };
    await fireEvent.press(screen.getByRole("button", { name: "Enviar outro código" }));
    expect(await screen.findByText(/um código novo foi enviado/)).toBeTruthy();
  });

  it("sair da tela depois do código encerra a sessão aberta por ele", async () => {
    const auth = new FakeAuthGateway();
    const { tela } = await ateOCodigo(auth);
    await conferir();
    await screen.findByLabelText("Senha nova");
    await tela.unmount();
    expect(auth.signedOut).toBe(true);
  });
});
