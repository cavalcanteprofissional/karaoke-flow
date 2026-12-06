const LEGACY_CHROMIUM_MAX = 110;

export function isLegacyTvBrowser(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  if (!/Web0S|webOS/i.test(userAgent)) return false;
  const match = userAgent.match(/Chrome\/(\d+)/);
  if (!match) return true;
  return Number(match[1]) <= LEGACY_CHROMIUM_MAX;
}
