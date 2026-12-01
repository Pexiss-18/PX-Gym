import { Text } from "react-native";

const TEXTOS = {
  treino:
    "Treino montado por IA a partir dos seus dados. Não substitui o acompanhamento de um profissional de educação física: se sentir dor, pare e procure um.",
  dieta:
    "Dieta montada por IA a partir dos seus dados. Não substitui nutricionista ou médico, principalmente se você tem alguma doença, alergia ou está grávida.",
} as const;

const PRIVACIDADE =
  "Sua avaliação e seu perfil são enviados ao Google Gemini (plano gratuito), que pode usar esses dados pra melhorar os modelos dele.";

/** Plano de IA não é prescrição; e pra onde vão os dados de quem pede um. */
export function AiNotice({
  part,
  className = "",
}: {
  part: keyof typeof TEXTOS;
  className?: string;
}) {
  return (
    <Text className={`font-sans text-xs leading-5 text-fog ${className}`}>
      {TEXTOS[part]} {PRIVACIDADE}
    </Text>
  );
}

/** Antes de enviar o PDF: o arquivo inteiro vai pra IA. */
export function AiPdfNotice({ className = "" }: { className?: string }) {
  return (
    <Text className={`font-sans text-xs leading-5 text-fog ${className}`}>
      O PDF é enviado ao Google Gemini (plano gratuito), que pode usar o
      conteúdo pra melhorar os modelos dele. Se preferir, digite os números.
    </Text>
  );
}
