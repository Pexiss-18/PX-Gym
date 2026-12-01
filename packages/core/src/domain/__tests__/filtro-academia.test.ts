import { ehAcademia } from "../services/filtro-academia";

describe("ehAcademia", () => {
  it.each([
    "Smart Fit", "Bluefit", "Academia Corpo e Ação", "RW Fitness", "Box CrossFit Savassi",
    "Academia Musculação e Pilates", "Iron Gym", "Bio Ritmo",
  ])("%s entra", (name) => {
    expect(ehAcademia({ name })).toBe(true);
  });

  it.each([
    "Studio Pilates Vida", "Estúdio de Pilates", "Studio Fit Pilates", "Espaço Yoga", "Trilha da Serra",
    "Rota das Cachoeiras", "Academia de Dança Corpo", "Academia de Judô", "Gracie Jiu-Jitsu",
    "Clínica de Fisioterapia", "Arena Beach Tennis", "Escola de Natação", "Academia Mineira de Letras",
    "Parque Municipal", "Academia ao ar livre da praça", "Academia Sino-Brasileira de Kung Fu", "Academia Fit Dance", "FitDance Studio",
  ])("%s não entra", (name) => {
    expect(ehAcademia({ name })).toBe(false);
  });

  it("o esporte marcado no mapa decide quando o nome não diz", () => {
    expect(ehAcademia({ name: "Studio Alfa", tags: { sport: "pilates" } })).toBe(false);
    expect(ehAcademia({ name: "Studio Alfa", tags: { sport: "yoga;pilates" } })).toBe(false);
    expect(ehAcademia({ name: "Studio Alfa", tags: { sport: "martial_arts" } })).toBe(false);
    expect(ehAcademia({ name: "Studio Alfa", tags: { sport: "pilates; fitness" } })).toBe(true);
    expect(ehAcademia({ name: "Studio Alfa", tags: { sport: "Musculação" } })).toBe(true);
    expect(ehAcademia({ name: "Studio Alfa", tags: {} })).toBe(true);
  });

  it("trilha, rota, ginástica de praça, sala de prédio e lugar sem nome ficam de fora", () => {
    expect(ehAcademia({ name: "Academia X", tags: { highway: "path" } })).toBe(false);
    expect(ehAcademia({ name: "Academia X", tags: { route: "hiking" } })).toBe(false);
    expect(ehAcademia({ name: "Academia X", tags: { leisure: "fitness_station" } })).toBe(false);
    expect(ehAcademia({ name: "Academia X", tags: { access: "private" } })).toBe(false);
    expect(ehAcademia({ name: " " })).toBe(false);
    expect(ehAcademia({})).toBe(false);
  });
});
