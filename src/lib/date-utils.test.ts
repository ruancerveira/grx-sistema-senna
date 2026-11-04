import { describe, it, expect } from "vitest";
import { getStrictWeekRange, isDateInFiscalWeek } from "./date-utils";

describe("date-utils - Intervalo Estrito de Semana (Segunda a Domingo)", () => {
  it("calcula corretamente Segunda a Domingo quando a data de referência é uma Quarta-feira", () => {
    // 2026-11-04 é quarta-feira
    const range = getStrictWeekRange("2026-11-04");
    expect(range.startIso).toBe("2026-11-02"); // Segunda-feira
    expect(range.endIso).toBe("2026-11-08");   // Domingo
    expect(range.startDateTimeIso).toBe("2026-11-02T00:00:00-03:00");
    expect(range.endDateTimeIso).toBe("2026-11-08T23:59:59-03:00");
  });

  it("calcula Segunda a Domingo quando a data de referência é a própria Segunda-feira", () => {
    // 2026-11-02 é segunda-feira
    const range = getStrictWeekRange("2026-11-02");
    expect(range.startIso).toBe("2026-11-02");
    expect(range.endIso).toBe("2026-11-08");
  });

  it("calcula Segunda a Domingo quando a data de referência é Domingo", () => {
    // 2026-11-08 é domingo
    const range = getStrictWeekRange("2026-11-08");
    expect(range.startIso).toBe("2026-11-02");
    expect(range.endIso).toBe("2026-11-08");
  });

  it("gerencia transição de virada de mês (ex: 31 de Outubro caindo em Sábado)", () => {
    // 2026-10-31 é sábado. Segunda dessa semana foi 26/10/2026 e domingo foi 01/11/2026.
    const range = getStrictWeekRange("2026-10-31");
    expect(range.startIso).toBe("2026-10-26");
    expect(range.endIso).toBe("2026-11-01");
  });

  it("valida corretamente se datas pertencem à semana fiscal", () => {
    const ref = "2026-11-04"; // Quarta-feira (semana 02/11 a 08/11)
    expect(isDateInFiscalWeek("2026-11-02", ref)).toBe(true);  // Segunda
    expect(isDateInFiscalWeek("2026-11-05", ref)).toBe(true);  // Quinta
    expect(isDateInFiscalWeek("2026-11-08", ref)).toBe(true);  // Domingo
    expect(isDateInFiscalWeek("2026-11-01", ref)).toBe(false); // Domingo anterior
    expect(isDateInFiscalWeek("2026-11-09", ref)).toBe(false); // Segunda seguinte
  });
});
