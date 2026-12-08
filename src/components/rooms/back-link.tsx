import Link from "next/link";
import { ArrowLeft } from "lucide-react";

type BackLinkProps = {
  roomCode: string;
  label?: string;
};

/**
 * Volta para a tela ao vivo da sala. Cada tela de configuração da Fase 17
 * monta a própria navegação (o repo não tem `layout.tsx` em `[codigo]` —
 * o mesmo padrão da rota `buscar`).
 *
 * `min-h-11` mantém o alvo de toque em 44px, alinhado ao botão padrão do
 * design system: o link é a navegação de saída de toda tela de config.
 */
export function BackLink({ roomCode, label }: BackLinkProps) {
  return (
    <Link
      href={`/salas/${roomCode}`}
      className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1.5 py-1 text-sm transition-colors"
    >
      <ArrowLeft className="size-3.5" />
      {label ?? `Voltar à sala ${roomCode}`}
    </Link>
  );
}
