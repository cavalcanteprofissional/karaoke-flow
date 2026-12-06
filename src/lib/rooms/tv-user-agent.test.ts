import { describe, expect, it } from "vitest";

import { isLegacyTvBrowser } from "./tv-user-agent";

const WEBOS = (chrome: string) =>
  `Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chrome} Safari/537.36 WebAppManager`;

describe("isLegacyTvBrowser", () => {
  it("reconhece webOS até Chromium 110 como legado", () => {
    expect(isLegacyTvBrowser(WEBOS("68.0.3440.106"))).toBe(true);
    expect(isLegacyTvBrowser(WEBOS("87.0.4280.88"))).toBe(true);
    expect(isLegacyTvBrowser(WEBOS("108.0.0.0"))).toBe(true);
    expect(isLegacyTvBrowser(WEBOS("110.0.0.0"))).toBe(true);
  });

  it("deixa webOS 111+ usar a tela React", () => {
    expect(isLegacyTvBrowser(WEBOS("111.0.0.0"))).toBe(false);
    expect(isLegacyTvBrowser(WEBOS("120.0.0.0"))).toBe(false);
  });

  it("não desvia navegadores que não são webOS", () => {
    expect(isLegacyTvBrowser(`Mozilla/5.0 Chrome/68.0.0.0 Safari/537.36`)).toBe(false);
    expect(isLegacyTvBrowser(null)).toBe(false);
  });

  it("trata webOS sem Chrome como legado", () => {
    expect(isLegacyTvBrowser("Mozilla/5.0 (Web0S; Linux/SmartTV)")).toBe(true);
  });
});
