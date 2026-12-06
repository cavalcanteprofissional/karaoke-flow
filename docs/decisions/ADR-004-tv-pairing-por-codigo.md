# ADR-004: Pareamento de TV por código substitui o token na URL (emenda ao ADR-002)

**Status:** `Accepted`
**Data:** 2026-12-01
**Autores:** Engenharia/Produto
**Tags:** segurança, player, kiosk, TV, pareamento, emenda
**Emenda:** [ADR-002](./ADR-002-player-isolated-by-token-and-kiosk-only.md)
**Spec:** [`docs/engenharia/tv-pairing-por-codigo.md`](../engenharia/tv-pairing-por-codigo.md)

## 1. Contexto

O [ADR-002](./ADR-002-player-isolated-by-token-and-kiosk-only.md) aceitou, em
2026-10-04, o modelo **B (token de capacidade na URL: `/player/<codigo>?token=…`)
+ E (gate humano obrigatório)** para a tela pública (TV/kiosk), e rejeitou a
**alternativa C** ("sessão dedicada / login temporário p/ TV via código curto")
por complexidade e UX de setup.

Desde então, duas coisas mudaram:

1. A [auditoria de RLS](../engenharia/auditoria-rls.md) §7 registrou o
   `player_token` na URL como a credencial exposta pelo F2 e apontou o
   **pareamento por código + cookie `HttpOnly`** como a **correção de raiz**.
2. O [dossiê competitivo](../produto/analise-concorrente-karaokebrasil.md) §8
   mostrou que o concorrente direto conecta a TV digitando **6 números** no
   painel — e que isso importa para o modelo híbrido/self-host (TV box caseira),
   onde digitar uma URL com UUID no controle remoto é inviável. Além disso, o
   `rotate_player_token` de hoje revoga o link **e derruba a TV**.

## 2. Decisão

**Aceitar a emenda:** o **pareamento por código passa a ser o caminho principal**
para a TV, e o `?token=` vira **compatibilidade/legado**.

1. **Entrada por código** — a TV abre `/tv`, mostra um **código de 6 dígitos** e
   o painel do apresentador autoriza digitando o código (`tv_claim_pairing`,
   host-only).
2. **Credencial de dispositivo** — após o pareamento, a TV usa um token opaco em
   **cookie `HttpOnly`** (`karaoke_tv`), guardado no banco **apenas como
   `sha256`**. Não é segredo na URL.
3. **Por dispositivo, não por sala** — revogar/rotacionar o link da sala
   (`rotate_player_token`) **não** derruba TVs pareadas; revogar uma TV não afeta
   as outras.
4. **Várias TVs na mesma sala** — modelo **uma principal + N secundárias**: a
   principal avança a fila e pode "Trancar TV"; as secundárias espelham em modo
   visualizador. Promoção manual pelo painel e fallback automático ao revogar a
   principal.
5. **Coexistência** — o link `?token=` continua funcionando; a precedência no
   servidor é token > dispositivo > sessão (`player_room_id` de 3 args).

## 3. O que **não** muda (o ADR-002 segue válido)

- **Gate humano obrigatório (E).** `autoplay: 0`, o player só inicia por gesto
  humano. O pareamento não reintroduz autoplay.
- **Isolamento da tela pública.** A TV continua com credencial distinta dos
  celulares de participantes.
- **A alternativa C como *login* continua rejeitada.** O que entra aqui **não é
  sessão de pessoa**: não há `auth.users`, não há cookie do Supabase, não há
  "login temporário". É um **token de capacidade de dispositivo**, opaco e
  revogável — a mesma natureza do token atual, só que (a) fora da URL e (b) por
  aparelho.

## 4. Alternativas consideradas

| Alternativa | Prós | Contras |
|---|---|---|
| **Manter só token na URL (ADR-002 como está)** | Zero mudança. | Setup ruim no controle remoto; segredo em histórico/log/print; rotação derruba a TV; auditoria §7 fica em aberto. |
| **Login temporário da TV (alternativa C do ADR-002)** | Sem token. | Cria sessão de pessoa; superfície de auth; UX de re-parear; complexidade. Rejeitada. |
| **Pareamento por código + cookie HttpOnly (esta ADR)** | Setup de 6 dígitos; segredo fora da URL; revogação por aparelho; desacopla rotação; habilita self-host. | Introduz tabela e RPCs novas; cookie precisa de cuidado (HttpOnly/Secure); múltiplas TVs exigem papel principal. |

## 5. Consequências

### Positivas

- **Self-host/TV box** vira plug-and-play: abre `/tv`, digita 6 números no
  celular.
- **Menos vazamento**: nenhum segredo na URL; só hash no banco.
- **Revogação granular** por dispositivo, independente do token da sala.
- **Múltiplas telas** com semântica clara (principal manda, secundárias
  espelham), sem corrida de `onEnded` nem "Trancar TV" derrubando a outra TV.
- **Aderência à auditoria de RLS** §7 (correção de raiz).

### Negativas / custos

- **Nova superfície**: tabela `tv_pairings` + RPCs de pareamento/claim/promote/
  revoke, com RLS sem policies e tudo por `security definer`.
- **Cookie**: precisa de `HttpOnly`, `Secure` (produção) e `SameSite=Lax`.
- **Força bruta de código**: mitigada por `claim_attempts`, TTL de 10 min,
  host-only e código de uso único; rate limit de borda é follow-up (Fase 8).
- **Bypass residual**: um host que veja o código de outra TV pode vinculá-la à
  sala dele; a TV mostra o nome da sala e permite re-parear, e o vínculo é
  revogável.

## 6. Implementação (referências)

- Spec completa: [`tv-pairing-por-codigo.md`](../engenharia/tv-pairing-por-codigo.md).
- Migration: `supabase/migrations/20261201000001_tv_pairings.sql`.
- Rota: `src/app/tv/page.tsx`; tela: `src/components/rooms/tv-pairing-screen.tsx`.
- Lib/actions: `src/lib/rooms/tv-pairing.ts`,
  `src/lib/rooms/tv-pairing-actions.ts`.
- Integração no player: `src/app/player/[codigo]/page.tsx`,
  `src/lib/rooms/playback-actions.ts`, `src/components/rooms/player-kiosk.tsx`.
- Painel: `src/components/rooms/playback-controls.tsx`.
- Verificação: `scripts/smoke-tv-pairing.sql`, `TESTING.md`.

## 7. Revisão

Esta ADR **emenda** o ADR-002 apenas na escolha do **caminho principal de
credencial da TV** (código/cookie em vez de token na URL). Os demais pontos do
ADR-002 (isolamento da tela pública, gate humano, rotação da credencial de sala)
permanecem. Se o pareamento for revertido, basta desligar o card/rota novo — o
caminho `?token=` continua vivo por design.
