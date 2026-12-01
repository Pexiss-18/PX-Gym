/*
 * O OpenStreetMap marca como leisure=fitness_centre muita coisa que não é
 * academia de musculação (pilates, ioga, dança, luta, trilha). Aqui fica a
 * regra do que aparece em "Academias por perto".
 */

/** Esportes que existem dentro de uma academia. */
const ESPORTES_DE_ACADEMIA = new Set([
  "fitness",
  // usos comuns no Brasil pra dizer "academia"
  "gymnastics",
  "musculacao",
  "gym",
  "gymnasium",
  "multi",
  "weightlifting",
  "powerlifting",
  "bodybuilding",
  "weight_training",
  "crossfit",
  "cross_training",
  "functional_training",
  "cardio",
]);

/** Nome que diz com certeza que é academia, mesmo oferecendo outras aulas. */
const E_ACADEMIA = /muscula|fitness|\bfit\b|\bgym\b|crossfit|cross training|body ?building|smart ?fit|bluefit|bodytech/;

/** Nome que diz que é outra coisa. */
const NAO_E_ACADEMIA =
  /pilates|\byoga\b|\bioga\b|medita|trilha|\brota\b|trail|caminhada|\bparque\b|\bpraca\b|\bpista\b|danca|\bdance\b|ballet|\bbale\b|zumba|jiu|\bjudo\b|karate|taekwondo|muay|kung fu|piscina|ao ar livre|kickbox|\bboxe\b|boxing|capoeira|\bkrav|aikido|\bluta|marcia|natacao|swim|hidro|\btenis\b|tennis|padel|squash|futebol|futsal|volei|\bbeach\b|\barena\b|\bquadra|escalada|climb|fisio|clinica|estetica|\bspa\b|massagem|ortoped|reabilita|escola|\bclube\b|\bdojo\b|\bpole\b|\bcirco\b|militar|policia|letras|ciencias/;

const semAcento = (texto: string) =>
  texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export type LugarDoMapa = { name?: string | null; tags?: Readonly<Record<string, string>> };

/** Este lugar do mapa é uma academia aberta ao público? */
export function ehAcademia({ name, tags = {} }: LugarDoMapa): boolean {
  // Trilha, rota e ginástica ao ar livre não são academia.
  if (tags.highway || tags.route || tags.leisure === "fitness_station") return false;
  // Sala de ginástica de prédio ou hotel: não dá pra entrar.
  if (tags.access === "private" || tags.access === "no" || tags.access === "residents") return false;
  // Sem nome não dá pra saber o que é, nem pra chegar lá.
  if (!name?.trim()) return false;

  const nome = semAcento(name);
  // Pilates, ioga e dança no nome mandam: "Studio Fit Pilates" não é, a não
  // ser que o nome também fale em musculação.
  if (/pilates|\byoga\b|\bioga\b|trilha|danca|dance\b/.test(nome) && !/muscula/.test(nome)) return false;
  if (E_ACADEMIA.test(nome)) return true;
  if (NAO_E_ACADEMIA.test(nome)) return false;

  const esportes = semAcento(tags.sport ?? "").split(";").map((s) => s.trim()).filter(Boolean);
  return esportes.length === 0 || esportes.some((s) => ESPORTES_DE_ACADEMIA.has(s));
}
