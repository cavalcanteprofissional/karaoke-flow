import { describe, expect, it } from "vitest";

import { looksLikeYouTubeInput, parseYouTubeVideoId } from "./url";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeVideoId", () => {
  it("aceita o id colado direto", () => {
    expect(parseYouTubeVideoId(ID)).toBe(ID);
  });

  it("aceita watch?v=", () => {
    expect(parseYouTubeVideoId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID);
    expect(parseYouTubeVideoId(`youtube.com/watch?v=${ID}&t=42s`)).toBe(ID);
    expect(parseYouTubeVideoId(`https://m.youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it("aceita youtu.be", () => {
    expect(parseYouTubeVideoId(`https://youtu.be/${ID}?t=10`)).toBe(ID);
  });

  it("aceita shorts, embed e live", () => {
    expect(parseYouTubeVideoId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
    expect(parseYouTubeVideoId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
    expect(parseYouTubeVideoId(`https://www.youtube.com/live/${ID}`)).toBe(ID);
  });

  it("aceita music.youtube.com", () => {
    expect(parseYouTubeVideoId(`https://music.youtube.com/watch?v=${ID}`)).toBe(ID);
  });

  it("recusa hosts e formatos inválidos", () => {
    expect(parseYouTubeVideoId("https://vimeo.com/123456")).toBeNull();
    expect(parseYouTubeVideoId("https://www.youtube.com/watch?v=curto")).toBeNull();
    expect(parseYouTubeVideoId("   ")).toBeNull();
    expect(parseYouTubeVideoId("não é um link")).toBeNull();
  });
});

describe("looksLikeYouTubeInput", () => {
  it("reconhece links e ids", () => {
    expect(looksLikeYouTubeInput(`https://youtu.be/${ID}`)).toBe(true);
    expect(looksLikeYouTubeInput(ID)).toBe(true);
    expect(looksLikeYouTubeInput("qualquer youtube.com")).toBe(true);
  });

  it("não confunde uma busca normal", () => {
    expect(looksLikeYouTubeInput("evidencias chitaozinho")).toBe(false);
    expect(looksLikeYouTubeInput("  ")).toBe(false);
  });
});
