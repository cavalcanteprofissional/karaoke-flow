import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";
import { buildSuggestions } from "@/lib/youtube/suggest";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Sugestões locais (corpus curado + variações "karaokê/instrumental/playback").
 *
 * Não usa o endpoint de sugestões do Google: é não-oficial, frágil e pode mudar
 * sem aviso. Custo zero e previsível; o usuário digita as letras e o combobox
 * completa. As sugestões são só texto — quando escolhidas, viram a busca real.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json(
      { error: "Faça login para buscar músicas.", code: "UNAUTHENTICATED" },
      { status: 401, headers: NO_STORE }
    );
  }

  const query = request.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json(
    { suggestions: buildSuggestions(query) },
    { headers: NO_STORE }
  );
}
