import { alternarRegioes, regioesDoPerfil } from "../regioes";

describe("regiões com dor", () => {
  it("marcar Nenhuma limpa as regiões", () => {
    expect(alternarRegioes(["ombro", "joelho"], ["ombro", "joelho", "nenhuma"])).toEqual(["nenhuma"]);
  });

  it("marcar uma região tira o Nenhuma", () => {
    expect(alternarRegioes(["nenhuma"], ["nenhuma", "lombar"])).toEqual(["lombar"]);
  });

  it("desmarcar segue normal", () => {
    expect(alternarRegioes(["ombro", "lombar"], ["lombar"])).toEqual(["lombar"]);
    expect(alternarRegioes(["nenhuma"], [])).toEqual([]);
  });

  it("Nenhuma não vai pro perfil", () => {
    expect(regioesDoPerfil(["nenhuma"])).toEqual([]);
    expect(regioesDoPerfil(["ombro", "punho"])).toEqual(["ombro", "punho"]);
  });
});
