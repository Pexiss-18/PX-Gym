import { linkAcademiasNoMaps } from "../maps-link";

describe("linkAcademiasNoMaps", () => {
  it("busca academia centrada na posição, com 5 casas decimais", () => {
    expect(linkAcademiasNoMaps({ latitude: -21.854012345, longitude: -45.293 })).toBe(
      "https://www.google.com/maps/search/academia/@-21.85401,-45.29300,14z",
    );
  });
});
