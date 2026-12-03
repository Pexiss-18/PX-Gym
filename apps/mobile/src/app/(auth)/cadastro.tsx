import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { MIN_PASSWORD_LENGTH } from "@px/core";
import { useAuth } from "@/adapters/hooks/useAuth";
import { Aviso, Botao, Campo } from "@/adapters/screens/ui";
import { CabecalhoForm, CampoSenha, TelaAuth, authStyles } from "@/adapters/screens/auth-ui";

export default function CadastroScreen() {
  const { cadastrar, entrar } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit() {
    setLoading(true);
    setError(null);
    // Regras de senha/e-mail moram no SignUpUseCase (@px/core).
    const result = await cadastrar(email, password, confirm);
    if (result.erro) {
      setError(result.erro);
      setLoading(false);
    } else if (result.confirmacaoEnviada) {
      // Sem sessão ainda: o provedor espera o clique no link do e-mail.
      setConfirmationSent(true);
      setLoading(false);
    } else {
      // Conta criada já liberada: entra direto; o Stack.Protected troca de área
      // e o questionário de boas-vindas monta o perfil.
      const { erro } = await entrar(email, password);
      if (erro) {
        setError(erro);
        setLoading(false);
      }
    }
  }

  function irParaLogin() {
    if (router.canGoBack()) router.back();
    else router.replace("/login");
  }

  return (
    <TelaAuth compacta slogan="Leva menos de um minuto.">
      <View style={authStyles.cartaoForm}>
        <CabecalhoForm titulo="Criar conta" apoio="Comece a acompanhar seu progresso hoje." />
        {confirmationSent ? (
          <>
            <Aviso
              tipo="sucesso"
              texto="Conta criada! Enviamos um link de confirmação pro seu e-mail. Depois de confirmar, é só entrar com sua senha."
            />
            <Botao titulo="Ir para o login" onPress={irParaLogin} />
          </>
        ) : (
          <>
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
              value={password}
              onChangeText={setPassword}
              autoComplete="new-password"
              textContentType="newPassword"
              placeholder={`Pelo menos ${MIN_PASSWORD_LENGTH} caracteres`}
            />
            <CampoSenha
              rotulo="Confirmar senha"
              value={confirm}
              onChangeText={setConfirm}
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={() => void handleSubmit()}
            />
            {error ? <Aviso tipo="erro" texto={error} /> : null}
            <Botao titulo="Criar conta" carregando={loading} onPress={() => void handleSubmit()} />
          </>
        )}
      </View>

      <View style={authStyles.rodape}>
        <Pressable onPress={irParaLogin} accessibilityRole="link" style={authStyles.linkRodape}>
          <Text style={authStyles.linkRodapeTexto}>
            Já tem conta? <Text style={authStyles.destaque}>Entrar</Text>
          </Text>
        </Pressable>
      </View>
    </TelaAuth>
  );
}
