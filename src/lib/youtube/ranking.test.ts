import { describe, expect, it } from "vitest";

import { dedupeVideos, rankKaraokeFirst } from "./ranking";
import type { YouTubeVideo } from "./types";

function video(
  videoId: string,
  title: string,
  channelTitle: string | null = null
): YouTubeVideo {
  return { videoId, title, channelTitle, thumbnailUrl: null, durationSeconds: null };
}

describe("rankKaraokeFirst", () => {
  it("sobe versões de karaokê/instrumental sem remover as outras", () => {
    const input = [
      video("a", "Evidências (ao vivo)"),
      video("b", "Evidências - Karaokê"),
      video("c", "Evidências playback"),
    ];

    const ranked = rankKaraokeFirst(input);

    expect(ranked.map((v) => v.videoId)).toEqual(["b", "c", "a"]);
    expect(ranked).toHaveLength(3);
  });

  it("usa o canal como sinal e mantém a ordem relativa", () => {
    const input = [
      video("a", "Boate Azul"),
      video("b", "Boate Azul", "Karaokê Brasil"),
      video("c", "Outra música"),
    ];

    expect(rankKaraokeFirst(input).map((v) => v.videoId)).toEqual(["b", "a", "c"]);
  });

  it("não reordena quando ninguém tem sinal", () => {
    const input = [video("a", "Um"), video("b", "Dois"), video("c", "Três")];
    expect(rankKaraokeFirst(input).map((v) => v.videoId)).toEqual(["a", "b", "c"]);
  });
});

describe("dedupeVideos", () => {
  it("remove ids repetidos preservando a primeira ocorrência", () => {
    const input = [video("a", "A"), video("b", "B"), video("a", "A de novo")];
    expect(dedupeVideos(input).map((v) => v.videoId)).toEqual(["a", "b"]);
  });
});
