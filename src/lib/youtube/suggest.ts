/**
 * Sugestões de busca locais (custo zero de cota).
 *
 * O endpoint de sugestões do Google é não-oficial e frágil; aqui combinamos um
 * corpus curado de karaokê com variações úteis do próprio texto digitado
 * ("<x> karaokê", "<x> instrumental", …). Nada de chamada externa: a rota só
 * devolve strings, e a busca de verdade continua na `search.list`.
 */
const KARAOKE_CORPUS = [
  "Evidências Chitãozinho e Xororó",
  "Boate Azul",
  "Ana Castela",
  "Marília Mendonça",
  "Jorge e Mateus",
  "Henrique e Juliano",
  "Gusttavo Lima",
  "Luan Santana",
  "Michel Teló",
  "Zezé Di Camargo e Luciano",
  "Leandro e Leonardo",
  "Chitãozinho e Xororó",
  "Roberto Carlos",
  "Legião Urbana",
  "Skank",
  "Capital Inicial",
  "Titãs",
  "Cazuza",
  "Raul Seixas",
  "Tim Maia",
  "Anitta",
  "Ludmilla",
  "Ivete Sangalo",
  "Cláudia Leitte",
  "Bell Marques",
  "Taylor Swift",
  "Adele",
  "Ed Sheeran",
  "Bruno Mars",
  "Queen",
  "Bon Jovi",
  "Coldplay",
  "The Beatles",
  "ABBA",
  "Elton John",
  "karaokê anos 80",
  "karaokê anos 90",
  "karaokê anos 2000",
  "karaokê sertanejo",
  "karaokê pop",
  "karaokê rock",
  "karaokê gospel",
  "karaokê pagode",
  "karaokê axé",
  "karaokê forró",
  "karaokê internacional",
];

const QUALIFIERS = ["karaokê", "instrumental", "playback", "com letra"];

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

export function buildSuggestions(input: string, limit = 8): string[] {
  const query = input.trim();
  if (!query) return KARAOKE_CORPUS.slice(0, limit);

  const normalizedQuery = normalize(query);
  const corpusMatches = KARAOKE_CORPUS.filter((item) => {
    const normalizedItem = normalize(item);
    return normalizedItem !== normalizedQuery && normalizedItem.includes(normalizedQuery);
  }).sort((a, b) => {
    const startsA = normalize(a).startsWith(normalizedQuery) ? 0 : 1;
    const startsB = normalize(b).startsWith(normalizedQuery) ? 0 : 1;
    return startsA - startsB;
  });

  const variants = QUALIFIERS.map((qualifier) => `${query} ${qualifier}`);

  const seen = new Set<string>([normalizedQuery]);
  const suggestions: string[] = [];
  for (const candidate of [...corpusMatches, ...variants]) {
    const key = normalize(candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push(candidate);
    if (suggestions.length >= limit) break;
  }

  return suggestions;
}
