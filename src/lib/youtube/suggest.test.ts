import { describe, expect, it } from "vitest";

import { buildSuggestions } from "./suggest";

describe("buildSuggestions", () => {
  it("devolve o corpus quando a consulta está vazia", () => {
    const suggestions = buildSuggestions("");
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.length).toBeLessThanOrEqual(8);
  });

  it("encontra artistas do corpus por prefixo, ignorando acentos", () => {
    const suggestions = buildSuggestions("marilia");
    expect(suggestions).toContain("Marília Mendonça");
  });

  it("adiciona variações de karaokê para o texto digitado", () => {
    const suggestions = buildSuggestions("evidencias");
    expect(suggestions).toContain("evidencias karaokê");
    expect(suggestions).toContain("evidencias instrumental");
  });

  it("não repete a própria consulta e limita o resultado", () => {
    const suggestions = buildSuggestions("rock", 3);
    expect(suggestions.length).toBeLessThanOrEqual(3);
    expect(suggestions.map((s) => s.toLowerCase())).not.toContain("rock");
  });
});
