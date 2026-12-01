import type { RelatorioParaPdf } from "@px/core";
import { dataBr, horas } from "../screens/formato";

const esc = (texto: string) =>
  texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n: number) => String(n).replace(".", ",");
const dia = (d: Date) => d.toLocaleDateString("pt-BR");

function notas(titulo: string, linhas: RelatorioParaPdf["avaliacaoPersonal"]): string {
  const corpo = linhas
    .map((l) => `<tr><td>${esc(l.nome)}</td><td class="n">${num(l.nota)}</td><td class="n">${esc(l.faixa)}</td></tr>`)
    .join("");
  return `<h2>${titulo}</h2><table><tr><th>Critério</th><th class="n">Nota</th><th class="n">Faixa</th></tr>${corpo}</table>`;
}

/** O relatório do ciclo em HTML, pro expo-print virar PDF. */
export function relatorioHtml(r: RelatorioParaPdf): string {
  const [inicio, fim] = r.periodo.split(" a ");
  const treinos = r.atividades
    .map((a) => `<tr><td>${dataBr(a.data)}</td><td>${esc(a.descricao)}</td><td class="n">${horas(a.horas)}</td></tr>`)
    .join("");
  const assinaturas = r.assinaturas
    .map(
      (a) =>
        `<div class="sig"><img src="${esc(a.dataUri)}"/><p>${esc(
          a.signatario === "aluno" ? `${r.alunoNome} (aluno)` : `${r.personalNome} (personal)`,
        )}<br/>${dia(a.em)}</p></div>`,
    )
    .join("");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><style>
@page{margin:18mm}
body{font-family:Helvetica,Arial,sans-serif;color:#16181d;font-size:12px}
h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:20px 0 6px}
p{margin:2px 0}table{width:100%;border-collapse:collapse}
th,td{text-align:left;padding:5px 6px;border-bottom:1px solid #d8dbe0}.n{text-align:right}
.sigs{display:flex;gap:24px;margin-top:10px}.sig{flex:1;text-align:center}
.sig img{height:70px;max-width:100%}.sig p{border-top:1px solid #16181d;padding-top:4px}
</style></head><body>
<h1>${esc(r.titulo)}</h1>
<p>Px GYM · Relatório do ciclo</p>
<p><b>Aluno:</b> ${esc(r.alunoNome)} · <b>Personal:</b> ${esc(r.personalNome)} · <b>Academia:</b> ${esc(r.academia)}</p>
<p><b>Período:</b> ${dataBr(inicio ?? "")} a ${dataBr(fim ?? "")} · <b>Carga horária:</b> ${horas(r.horasTotais)} (mínimo ${horas(r.horasMinimas)})</p>
<h2>Treinos</h2><table><tr><th>Data</th><th>Treino</th><th class="n">Duração</th></tr>${treinos}</table>
${notas("Avaliação do personal", r.avaliacaoPersonal)}
${notas("Autoavaliação do aluno", r.autoAvaliacao)}
<h2>Assinaturas</h2><div class="sigs">${assinaturas}</div>
<p style="margin-top:18px">Aprovado pela coordenação em ${dia(r.aprovadoEm)}.</p>
</body></html>`;
}
