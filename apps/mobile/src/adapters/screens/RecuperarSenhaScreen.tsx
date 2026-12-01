import { useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { useAuth } from "../hooks/useAuth";
import { Aviso, Botao, Campo, Cartao, Tela, styles as ui } from "./ui";

type Passo = "email" | "codigo" | "senha" | "pronto";

/**
 * "Esqueci a senha": a pessoa recebe um código por e-mail e escolhe a senha
 * nova. A resposta ao pedido é a mesma com ou sem conta, pra ninguém descobrir
 * quem usa o app.
 */
export function RecuperarSenhaScreen({ onVoltar }: { onVoltar: () => void }) {
  const { recuperacao } = useAuth();
  const [passo, setPasso] = useState<Passo>("email");
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [nova, setNova] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Código conferido abre uma sessão: sair da tela no meio precisa fechá-la.
  const aberta = useRef(false);
  useEffect(
    () => () => {
      if (aberta.current) void recuperacao.cancelar();
    },
    [recuperacao],
  );

  async function rodar(acao: () => Promise<{ erro: string | null }>, depois: () => void) {
    if (enviando) return;
    setEnviando(true);
    setErro(null);
    setAviso(null);
    const r = await acao();
    setEnviando(false);
    if (r.erro) setErro(r.erro);
    else depois();
  }

  const pedir = (reenvio = false) =>
    rodar(
      () => recuperacao.pedir(email),
      () => {
        setPasso("codigo");
        if (reenvio) setAviso("Se houver conta com esse e-mail, um código novo foi enviado.");
      },
    );

  return (
    <Tela titulo="Esqueci a senha" subtitulo="Escolha uma senha nova com o código do e-mail." onVoltar={onVoltar}>
      <Cartao>
        {passo === "email" ? (
          <>
            <Campo
              rotulo="E-mail da conta"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
            />
            {erro ? <Aviso tipo="erro" texto={erro} /> : null}
            <Botao titulo="Enviar código" carregando={enviando} onPress={() => void pedir()} />
          </>
        ) : null}

        {passo === "codigo" ? (
          <>
            <Text style={ui.texto}>
              Se houver conta com {email.trim()}, o código chega em instantes. Olhe também o spam.
            </Text>
            <Campo
              rotulo="Código do e-mail"
              value={codigo}
              onChangeText={setCodigo}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              maxLength={12}
            />
            {erro ? <Aviso tipo="erro" texto={erro} /> : null}
            {aviso ? <Aviso tipo="info" texto={aviso} /> : null}
            <Botao
              titulo="Conferir código"
              carregando={enviando}
              onPress={() =>
                void rodar(
                  () => recuperacao.conferir(email, codigo),
                  () => {
                    aberta.current = true;
                    setPasso("senha");
                  },
                )
              }
            />
            <Botao titulo="Enviar outro código" variante="secundario" desabilitado={enviando} onPress={() => void pedir(true)} />
          </>
        ) : null}

        {passo === "senha" ? (
          <>
            <Campo rotulo="Senha nova" value={nova} onChangeText={setNova} secureTextEntry autoComplete="new-password" />
            <Campo
              rotulo="Confirmar senha nova"
              value={confirmacao}
              onChangeText={setConfirmacao}
              secureTextEntry
              autoComplete="new-password"
            />
            {erro ? <Aviso tipo="erro" texto={erro} /> : null}
            <Botao
              titulo="Salvar senha nova"
              carregando={enviando}
              onPress={() =>
                void rodar(
                  () => recuperacao.definir(nova, confirmacao),
                  () => {
                    aberta.current = false;
                    setPasso("pronto");
                  },
                )
              }
            />
          </>
        ) : null}

        {passo === "pronto" ? (
          <>
            <Aviso tipo="sucesso" texto="Senha trocada. Por segurança, a conta saiu de todos os aparelhos." />
            <Botao titulo="Entrar" onPress={onVoltar} />
          </>
        ) : null}
      </Cartao>
    </Tela>
  );
}
