export function formatDurationSeconds(total: number | null | undefined): string | null {
  if (total === null || total === undefined || !Number.isFinite(total) || total < 0)
    return null;
  const seconds = Math.floor(total % 60);
  const minutes = Math.floor((total / 60) % 60);
  const hours = Math.floor(total / 3600);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Visualizações compactas em pt-BR, no formato do YouTube ("1,2 mi de
 * visualizações", "345 mil de visualizações"). Retorna `null` quando o número
 * não é confiável — a linha simplesmente não mostra a contagem.
 */
export function formatViewCount(total: number | null | undefined): string | null {
  if (total === null || total === undefined || !Number.isFinite(total) || total < 0)
    return null;

  const value = Math.floor(total);
  if (value < 1000) {
    return `${value} ${value === 1 ? "visualização" : "visualizações"}`;
  }

  const units: Array<{ limit: number; suffix: string }> = [
    { limit: 1_000_000_000, suffix: "bi" },
    { limit: 1_000_000, suffix: "mi" },
    { limit: 1_000, suffix: "mil" },
  ];

  for (const unit of units) {
    if (value >= unit.limit) {
      const scaled = value / unit.limit;
      const formatted =
        scaled >= 100
          ? String(Math.round(scaled))
          : scaled.toFixed(1).replace(".", ",").replace(/,0$/, "");
      return `${formatted} ${unit.suffix} de visualizações`;
    }
  }

  return `${value} visualizações`;
}
