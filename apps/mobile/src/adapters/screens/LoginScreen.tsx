import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { KeyRound } from "lucide-react-native";
import { colors, spacing } from "@px/tokens";
import { useAuth } from "../hooks/useAuth";
import { Aviso, Botao, Campo, Cartao, fontes, styles as ui } from "./ui";
import { CabecalhoForm, CampoSenha, Divisor, TelaAuth, authStyles } from "./auth-ui";

export type ContaDemo = { rotulo: string; email: string; senha: string };

/**
 * Login. Fala só com o useAuth (Context API); quem valida e-mail/senha é o
 * AutenticarUsuarioUseCase por trás dele. `contasDemo` mostra atalhos pras
 * contas do stub — só no modo de demonstração.
 */
export function LoginScreen({
  onCriarConta,
  onAcessoPersonal,
  onEsqueciSenha,
  contasDemo = [],
}: {
  onCriarConta: () => void;
  onAcessoPersonal: () => void;
  onEsqueciSenha: () => void;
  contasDemo?: ContaDemo[];
}) {
  const { entrar } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [estado, setEstado] = useState<"idle" | "entrando">("idle");
  const [erro, setErro] = useState<string | null>(null);

  async function enviar() {
    setEstado("entrando");
    setErro(null);
    const r = await entrar(email, senha);
    // Sucesso: o layout raiz troca pra área logada sozinho (Stack.Protected).
    if (r.erro) {
      setErro(r.erro);
      setEstado("idle");
    }
  }

  return (
    <TelaAuth>
      <View style={authStyles.cartaoForm}>
        <CabecalhoForm titulo="Entrar" apoio="Que bom te ver de novo." />
        <Campo
          rotulo="E-mail"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          placeholder="voce@email.com"
        />
        <CampoSenha
          rotulo="Senha"
          value={senha}
          onChangeText={setSenha}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => void enviar()}
        />
        <Pressable onPress={onEsqueciSenha} accessibilityRole="link" hitSlop={8} style={authStyles.linkMiudo}>
          <Text style={authStyles.linkMiudoTexto}>Esqueci a senha</Text>
        </Pressable>
        {erro ? <Aviso tipo="erro" texto={erro} /> : null}
        <Botao titulo="Entrar" carregando={estado === "entrando"} onPress={() => void enviar()} />
        <Divisor />
        <Botao titulo="Criar conta" variante="secundario" onPress={onCriarConta} />
      </View>

      {contasDemo.length > 0 ? (
        <Cartao>
          <Text style={ui.textoFraco}>Modo demonstração — entrar como:</Text>
          <View style={styles.chips}>
            {contasDemo.map((c) => (
              <Pressable
                key={c.email}
                onPress={() => {
                  setEmail(c.email);
                  setSenha(c.senha);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Preencher conta ${c.rotulo}`}
                style={styles.chip}
              >
                <Text style={styles.chipTexto}>{c.rotulo}</Text>
              </Pressable>
            ))}
          </View>
        </Cartao>
      ) : null}

      <View style={authStyles.rodape}>
        <Pressable onPress={onAcessoPersonal} accessibilityRole="link" style={authStyles.linkRodape}>
          <KeyRound size={14} color={colors.fogMuted} />
          <Text style={authStyles.linkRodapeTexto}>Sou personal, tenho um código</Text>
        </Pressable>
      </View>
    </TelaAuth>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairlineBorder,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipTexto: { color: colors.paperForeground, fontSize: 13, fontFamily: fontes.medio },
});
