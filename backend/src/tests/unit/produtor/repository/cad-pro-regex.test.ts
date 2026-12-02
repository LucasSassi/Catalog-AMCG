import { buildCadProRegex } from "../../../../infraestructure/repository/produtor/produtor.repository.read";

function casaCom(gravado: string, numeroNormalizado: string): boolean {
  return new RegExp(buildCadProRegex(numeroNormalizado), "i").test(gravado);
}

describe("Quando montar a regex de busca do CAD/PRO", () => {
  it.each(["123", "CAD-123", "cad 123", "CAD/PRO 123", "12.3", "1-2-3", " 123 "])(
    "Deve casar o número gravado %j com 123",
    (gravado) => {
      expect(casaCom(gravado, "123")).toBe(true);
    },
  );

  it.each(["1234", "0123", "12", "CAD-1234", "PRO-123"])(
    "Deve rejeitar o número gravado %j para 123",
    (gravado) => {
      expect(casaCom(gravado, "123")).toBe(false);
    },
  );

  it("Deve tratar caracteres especiais do número como literais", () => {
    expect(casaCom("1a3", "1.3")).toBe(false);
  });
});
