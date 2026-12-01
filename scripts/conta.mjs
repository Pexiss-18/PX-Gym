/**
 * Contas do Px GYM, pra quem administra o projeto. O cadastro normal é pelo app; isto serve pra
 * redefinir senha esquecida e pra criar contas se o cadastro for fechado.
 *
 *   npm run conta -- criar fulano@exemplo.com   cria a conta já confirmada
 *   npm run conta -- senha fulano@exemplo.com   redefine a senha de uma conta
 *   npm run conta -- criar fulano@exemplo.com coordenacao
 *                                               conta que aprova relatórios
 *
 * Os dois mostram uma senha provisória: a pessoa troca em Configurações.
 *
 * Precisa de SUPABASE_SERVICE_ROLE_KEY no ambiente (painel do Supabase >
 * Project Settings > API Keys). Essa chave ignora o RLS: não grave em arquivo
 * do repositório. No PowerShell, sem deixar no histórico:
 *
 *   $s = Read-Host -AsSecureString "service_role"
 *   $env:SUPABASE_SERVICE_ROLE_KEY = [Net.NetworkCredential]::new("", $s).Password
 */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

const [acao, email, papel] = process.argv.slice(2);
const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;

function sair(mensagem) {
  console.error(mensagem);
  process.exit(1);
}

if (!["criar", "senha"].includes(acao) || !email?.includes("@")) {
  sair("Uso: npm run conta -- criar|senha <e-mail> [coordenacao]");
}
if (papel && (acao !== "criar" || papel !== "coordenacao")) sair("O único papel que se dá na criação é coordenacao.");
if (!chave) sair("Defina SUPABASE_SERVICE_ROLE_KEY (veja o começo de scripts/conta.mjs).");

const eas = JSON.parse(readFileSync(new URL("../apps/mobile/eas.json", import.meta.url), "utf8"));
const base = `${eas.build.preview.env.EXPO_PUBLIC_SUPABASE_URL}/auth/v1/admin/users`;

async function chamar(caminho, metodo, corpo) {
  const resposta = await fetch(base + caminho, {
    method: metodo,
    headers: {
      apikey: chave,
      // As chaves novas (sb_secret_...) não são JWT e vão só no apikey.
      ...(chave.startsWith("sb_") ? {} : { Authorization: `Bearer ${chave}` }),
      "Content-Type": "application/json",
    },
    body: corpo && JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) sair(`Supabase respondeu ${resposta.status}: ${dados.msg ?? dados.message ?? "sem detalhe"}`);
  return dados;
}

async function idDe(procurado) {
  for (let pagina = 1; ; pagina++) {
    const { users } = await chamar(`?page=${pagina}&per_page=200`, "GET");
    const achado = users.find((u) => u.email?.toLowerCase() === procurado.toLowerCase());
    if (achado) return achado.id;
    if (users.length < 200) sair("Não existe conta com esse e-mail.");
  }
}

const senha = randomBytes(9).toString("base64url");
if (acao === "criar") {
  await chamar("", "POST", { email, password: senha, email_confirm: true,
    // app_metadata: a própria pessoa não consegue alterar
    ...(papel ? { app_metadata: { papel } } : {}),
  });
} else {
  await chamar(`/${await idDe(email)}`, "PUT", { password: senha });
}
console.log(`Pronto. Senha provisória de ${email}: ${senha}`);
