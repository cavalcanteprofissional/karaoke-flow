import { describe, expect, it } from "vitest";

import { formatDurationSeconds, formatViewCount } from "./format";

describe("formatDurationSeconds", () => {
  it("formata apenas minutos", () => {
    expect(formatDurationSeconds(225)).toBe("3:45");
  });

  it("adiciona zero à esquerda nos segundos", () => {
    expect(formatDurationSeconds(300)).toBe("5:00");
  });

  it("inclui horas quando vídeo é longo", () => {
    expect(formatDurationSeconds(3723)).toBe("1:02:03");
  });

  it("zero vira 0:00", () => {
    expect(formatDurationSeconds(0)).toBe("0:00");
  });

  it("null/undefined/inválido retornam null", () => {
    expect(formatDurationSeconds(null)).toBeNull();
    expect(formatDurationSeconds(undefined)).toBeNull();
    expect(formatDurationSeconds(-1)).toBeNull();
  });
});

describe("formatViewCount", () => {
  it("mostra contagem pequena no singular/plural", () => {
    expect(formatViewCount(0)).toBe("0 visualizações");
    expect(formatViewCount(1)).toBe("1 visualização");
    expect(formatViewCount(999)).toBe("999 visualizações");
  });

  it("compacta em mil, mi e bi", () => {
    expect(formatViewCount(1500)).toBe("1,5 mil de visualizações");
    expect(formatViewCount(1000)).toBe("1 mil de visualizações");
    expect(formatViewCount(2_400_000)).toBe("2,4 mi de visualizações");
    expect(formatViewCount(3_100_000_000)).toBe("3,1 bi de visualizações");
  });

  it("arredonda valores grandes sem decimal", () => {
    expect(formatViewCount(125_000_000)).toBe("125 mi de visualizações");
  });

  it("null/undefined/inválido retornam null", () => {
    expect(formatViewCount(null)).toBeNull();
    expect(formatViewCount(undefined)).toBeNull();
    expect(formatViewCount(-5)).toBeNull();
  });
});
