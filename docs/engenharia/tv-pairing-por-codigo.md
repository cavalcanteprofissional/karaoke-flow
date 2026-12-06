# Spec — Pareamento de TV por código (`/tv`)

> **Status:** **aprovada pelo PO em 2026-12-01** (Q1–Q7 + modelo
> **principal/secundária** para várias TVs na mesma sala). **Implementação D.1
> entregue em 2026-12-01** (migration, libs, `/tv`, painel e testes); migration e
> smoke SQL ainda **não aplicados** por falta de ambiente. A emenda ao
> [ADR-002](../decisions/ADR-002-player-isolated-by-token-and-kiosk-only.md)
> está em [`ADR-004`](../decisions/ADR-004-tv-pairing-por-codigo.md).
> **Origem:** dossiê competitivo — [§8](../produto/analise-concorrente-karaokebrasil.md#8-alvo-de-engenharia-reversa-pareamento-de-tv-por-código).
> **Relação:** complementa as migrations `20260926000027` (token de capacidade),
> `20260927000029` (player por sessão), `20261005000044` (`release_current_item`)
> e a §7 da [auditoria de RLS](./auditoria-rls.md) (que já registra o pareamento
> como "correção de raiz" do token em URL).

## 1. Problema (por que esta spec existe)

Hoje a TV entra por **link com token de capacidade na URL**:
`/player/<codigo>?token=<uuid>` (`src/app/player/[codigo]/page.tsx:44`,
`src/lib/rooms/playback-actions.ts:38`). Funciona e é seguro na fronteira do
banco (`player_room_id` confere o token dentro da RPC), mas tem três dores reais:

1. **Setup ruim em TV box / smart TV.** Configurar um dispositivo cuja única
   entrada é um controle remoto exige digitar uma URL longa com um UUID. É o
   exato cenário do modelo self-host ("roda no meu servidor, na minha TV box").
2. **O segredo viaja na URL.** `?token=` aparece em histórico, logs de proxy,
   prints, QR e referrers. O próprio ADR-002 trata isso como trade-off conhecido;
   a auditoria de RLS aponta o pareamento como a correção de raiz.
3. **Rotação acoplada.** `rotate_player_token` revoga o link **e derruba a TV
   atual**, porque o token é a única credencial do aparelho. Revogar um link
   vazado não deveria obrigar a reconfigurar a TV.

**Objetivo:** a TV abre `/tv`, mostra um **código curto**, e o painel do
apresentador autoriza digitando esse código. A TV passa a usar uma **credencial
de dispositivo em cookie `HttpOnly`** — sem segredo na URL. O link `?token=`
**continua funcionando** (compatibilidade/legado).

## 2. Fora de escopo

- Login/conta de usuário na TV (não é "sessão de pessoa" — é credencial de
  aparelho; ver §3 e a nota sobre o ADR-002).
- App nativo/loja. Continua navegador/quiosque.
- Múltiplas salas por TV ao mesmo tempo.
- Rate limit de borda definitivo (a Fase 8 não o entregou); aqui só as
  mitigações possíveis no banco + TTL (§7).
- **Em escopo:** **várias TVs na mesma sala** (ex.: TV do palco + TV do lounge).
  O modelo é **uma principal + N secundárias** (§4.1): a principal avança e
  tranca; as secundárias espelham o vídeo em modo visualizador.

## 3. Decisão de modelo (o que difere do ADR-002)

O ADR-002 rejeitou a **alternativa C ("sessão dedicada / login temporário p/ TV
via código curto")**. O que propomos **não é login**: não há `auth.users`, não há
sessão de pessoa, não há cookie de autenticação do Supabase. É um **token de
capacidade opaco** (como o atual), com duas mudanças: (a) sai da URL e vai para
cookie `HttpOnly`; (b) é por **dispositivo**, não por sala — então rotacionar o
link da sala não derruba a TV, e revogar uma TV não afeta outras.

Essa diferença precisa constar na **emenda ao ADR-002** (novo ADR ou seção de
revisão): "pareamento por código passa a ser o caminho principal; `?token=`
vira compatibilidade".

## 4. Modelo de dados — tabela `tv_pairings`

Migration nova: `supabase/migrations/20261201000001_tv_pairings.sql`.

```sql
create type public.tv_pairing_status as enum ('pending', 'paired', 'expired', 'revoked');

create table public.tv_pairings (
  id                  uuid primary key default gen_random_uuid(),
  code                text not null,                         -- 6 dígitos
  device_token_hash   text not null,                         -- sha256 hex (64)
  room_id             uuid references public.rooms (id) on delete cascade,
  status              public.tv_pairing_status not null default 'pending',
  device_label        text,
  is_primary          boolean not null default false,          -- 1 por sala pareada
  claim_attempts      integer not null default 0,
  created_at          timestamptz not null default now(),
  expires_at          timestamptz not null default now() + interval '10 minutes',
  paired_at           timestamptz,
  revoked_at          timestamptz,
  last_seen_at        timestamptz
);

-- Código ativo único (só `pending`); ao expirar/revogar, libera o código.
create unique index tv_pairings_pending_code_uidx
  on public.tv_pairings (code) where status = 'pending';
-- No máximo UMA principal por sala pareada (as demais são secundárias/mirror).
create unique index tv_pairings_one_primary_per_room_uidx
  on public.tv_pairings (room_id)
  where status = 'paired' and is_primary;
create index tv_pairings_device_hash_idx on public.tv_pairings (device_token_hash);
create index tv_pairings_room_idx on public.tv_pairings (room_id);

alter table public.tv_pairings enable row level security;
-- Sem policies: nenhum acesso direto por PostgREST. Tudo via RPC security definer.
revoke all on table public.tv_pairings from anon, authenticated;
```

**Decisões embutidas:**

- **Token do dispositivo nunca é guardado em claro** — só `sha256` hex. O valor
  bruto só existe no cookie e no servidor Next no momento da criação.
- **`code` de 6 dígitos numéricos** (`^\d{6}$`), gerado no **servidor Next** com
  `crypto` (não no cliente), com retry em colisão (índice único parcial).
- **Sem `expires_at` para `paired`**: o pareamento vale até revogar ou a sala
  ser apagada. O TTL de 10 min vale só para `pending`.
- **`claim_attempts`** serve de freio ao "chute" do código (§7).

### 4.1 Várias TVs na mesma sala — principal × secundárias

O karaokê pode ter mais de uma tela (palco + lounge, projetor + TV). O modelo
confirmado pelo PO em 2026-12-01:

- **Principal (`is_primary = true`)**: única por sala (índice parcial acima).
  Pode **avançar a fila** e pode **"Trancar TV"** (release). É a "TV que manda".
- **Secundárias (`is_primary = false`)**: espelham o mesmo vídeo em **modo
  visualizador** — o caminho que já existe no kiosk (`isTv = false` →
  `canAdvance = false`, sem gate de áudio e sem "Trancar TV").
- **Quem vira principal:**
  - o **primeiro** dispositivo a parear numa sala vira principal;
  - se a principal for **revogada**, a secundária mais antiga (`paired_at`
    menor) é promovida automaticamente;
  - o host pode **promover** qualquer TV da lista a principal
    (`tv_promote_pairing`), rebaixando a atual.
- **Por que não deixar todas como controladoras:** dois `onEnded`
  independentes avançam a sala com frações de segundo de diferença, e o
  "Trancar TV" de um aparelho devolve a música para `approved` mesmo com a
  outra TV ainda tocando (`release_current_item`, `20261005000044:85-95`). O
  papel de principal elimina os dois problemas sem mudar o modelo de fila
  (o advisory lock + `p_finished_item_id` continuam sendo a rede de segurança).

## 5. Contrato de RPCs

Todas `security definer`, `set search_path = public, pg_catalog`, `revoke all
from public` e `grant execute` só a quem precisa. Ao final da migration:
`notify pgrst, 'reload schema';` (lição do PGRST201 de 27/09 — assinatura nova
sem notify aparece como "RPC não encontrada").

### 5.1 Criação e status (TV, anônima)

```sql
-- A TV pede um código. O app gera code + device_token e envia só o hash.
create function public.tv_create_pairing(
  p_code text,
  p_device_token_hash text,
  p_device_label text default null
) returns jsonb;  -- { ok, pairing_id, code, expires_at }
```

- Valida `p_code ~ '^\d{6}$'` e `p_device_token_hash ~ '^[0-9a-f]{64}$'`.
- Insere `pending` com `expires_at = now() + 10 min`. Colisão de `code` volta
  `{ ok:false, error:'code_taken' }` e o app tenta outro (até N vezes).
- Encerra **todos** os pareamentos `pending` do mesmo `device_token_hash` antes
  de inserir (reabrir a tela recicla o aparelho; nada de dois códigos vivos).

```sql
-- A TV consulta o estado do seu pareamento (poll).
create function public.tv_pairing_status(p_device_token_hash text)
returns jsonb;  -- { ok, status, room_code, room_name, expires_at }
```

- Marca como `expired` se `pending` e `expires_at < now()`.
- Se `paired`, devolve `room_code`/`room_name` (só o necessário para a tela).
- Atualiza `last_seen_at` no máximo **uma vez por minuto** por TV (o poll da
  `/tv` é de 3 s; escrever a cada leitura seria write amplification).

### 5.2 Autorização pelo painel (host)

```sql
-- O apresentador digita o código e vincula à sala dele.
create function public.tv_claim_pairing(p_code text, p_room_id uuid)
returns jsonb;  -- { ok, room_code } | { ok:false, error }
```

- Exige `auth.uid()` e `is_host(p_room_id, auth.uid())` (mesmo guard do
  `set_playback`, migration `20260926000027`).
- Só aceita `pending` e não expirado; `claim_attempts >= 10` → `{ ok:false,
  error:'too_many_attempts' }`. O contador sobe quando o código **existe** e o
  chamador é o host — não-host nem chega a queimar tentativa (freio de força
  bruta, §7).
- Sucesso: `room_id`, `status='paired'`, `paired_at=now()`, `expires_at=null`.
- **Uma TV, uma sala:** reparear revoga os vínculos `pending`/`paired` antigos do
  mesmo `device_token_hash` antes de gravar o novo (evita a TV "principal" em
  duas salas ao mesmo tempo).
- **Principal:** se a sala ainda não tem principal, este vira principal
  (`is_primary = true`); senão entra como secundária. O índice parcial impede
  duas principais.

```sql
create function public.tv_revoke_pairing(p_pairing_id uuid) returns jsonb;
create function public.tv_promote_pairing(p_pairing_id uuid) returns jsonb;
create function public.tv_rename_pairing(p_pairing_id uuid, p_device_label text) returns jsonb;
create function public.tv_list_pairings(p_room_id uuid) returns jsonb;  -- TVs conectadas
```

- `revoke`: host da sala do pareamento; `status='revoked'`, `revoked_at=now()`.
  Se era a principal, a secundária mais antiga (`paired_at` asc) é promovida.
- `promote`: host; rebaixa a principal atual e marca a escolhida (mesma ordem
  de operação para o índice parcial não colidir: `set is_primary=false` em todas,
  depois `set is_primary=true` na escolhida).
- `rename`: host; edita `device_label` (trim, até 40 chars; vazio limpa e volta
  ao fallback "TV"). Não é sensível e fica no próprio `tv_pairings`.
- `list`: host; devolve `id`, `device_label`, `is_primary`, `created_at`,
  `last_seen_at` (sem hash).

### 5.3 Porta de autorização do player (interna)

```sql
-- Pareamento → sala, se válido. Interna (revoked para PUBLIC).
create function public.tv_room_id(p_device_token_hash text) returns uuid;
```

- `paired`, não revogado, `rooms.status='active'` → `room_id`; senão `null`.
- É só leitura (a função é `stable`); o "vista por último" do painel vem de
  `tv_pairing_status`, que atualiza `last_seen_at` no máximo 1×/min (§5.1).

```sql
-- O dispositivo pareado é a principal da sala? (controla avançar/trancar)
create function public.tv_is_primary(p_device_token_hash text) returns boolean;
```

```sql
-- Overload de 3 args: token OU dispositivo OU sessão, nesta ordem.
create function public.player_room_id(
  p_room_code text,
  p_token uuid,
  p_device_token_hash text
) returns uuid;
```

Precedência explícita: (1) `p_token` preenchido → token da sala (comportamento
atual); (2) `p_device_token_hash` → `tv_room_id`, **conferindo que o código da
URL é o da sala pareada** (device de sala X em URL da sala Y = inválido);
(3) sessão (`auth.uid()` dono/membro `approved`). Token errado **não** cai para
dispositivo nem para sessão — mantém a mensagem "player inválido" (lição da
migration `20260927000029`).

### 5.4 Overloads das RPCs do player

Para não quebrar chamadores antigos, criar overloads com o parâmetro extra (o
parâmetro novo **muda a aridade**, então é overload — não `create or replace`):

```sql
get_player_state(p_room_code text, p_token uuid, p_device_token_hash text)
claim_next_song(p_room_code text, p_token uuid, p_finished_item_id uuid, p_device_token_hash text)
release_current_item(p_room_code text, p_token uuid, p_device_token_hash text)
```

Cada overload delega para a lógica atual usando `player_room_id(..., device_hash)`.
As assinaturas antigas continuam válidas (token/sessão). `grant execute` a
`anon, authenticated`.

**Guard de principal (só nas escritas por dispositivo):** `claim_next_song` e
`release_current_item` com `p_device_token_hash` exigem `tv_is_primary(hash)` —
secundária recebe `{ ok:false, error:'not_primary' }` e o kiosk a trata como
visualizador. Leitura (`get_player_state`) vale para qualquer pareada. O caminho
**token** (legado) continua podendo avançar/trancar como antes; o caminho
**sessão** continua sendo só leitura no kiosk (`canAdvance=false` no cliente e
sem release).

> **PostgREST:** parâmetros nomeados. O app envia sempre `p_room_code` +
> `p_device_token_hash` (dispositivo) **ou** `p_token` (legado). Como a aridade
> muda, não há ambiguidade de sobrecarga.

## 6. Fluxo de UX

### 6.1 `/tv` (novo, público, sem login)

`src/app/tv/page.tsx` + `src/components/rooms/tv-pairing-screen.tsx`.

1. **Sem cookie** → a tela chama `startTvPairingAction()` (Server Action, pode
   setar cookie) que gera `code` + `device_token` e grava o hash. Mostra o
   **código em 6 dígitos grande** + "Digite este código no painel do
   apresentador" + contagem de 10 min.
2. **Com cookie, `pending`** → mostra o mesmo código e faz **poll** de
   `getTvPairingStatusAction()` a cada 3 s.
3. **`paired`** → `router.refresh()` re-renderiza a página que lê o cookie e
   monta o **mesmo `PlayerKiosk`** já existente, autenticando por dispositivo. O
   status informa `is_primary`: principal entra como controladora (`isTv = true`
   via dispositivo); secundária entra como visualizadora (`canAdvance = false`,
   sem "Trancar TV"), mas com o vídeo e o áudio locais.
4. **`expired`/`revoked`/sem pareamento** → gera novo código (com lembrete de
   "conectar outra conta" no painel).

Cookie: **`karaoke_tv`**, `HttpOnly`, `SameSite=Lax`, `Secure` em produção,
`Path=/`, `Max-Age` ~30 dias, valor = `device_token` bruto. Nunca lido por JS.

### 6.2 Painel do apresentador

Em `src/components/rooms/playback-controls.tsx` (card "Player da TV"), adicionar
**"Conectar TV por código"**: um input de 6 dígitos + botão que chama
`claimTvPairingAction(code)` para a sala atual. Sucesso → toast "TV conectada".
Abaixo, a lista `tv_list_pairings` com, por dispositivo: rótulo, selo
**"principal"**, **"Tornar principal"** (promover) e **"Desconectar"**
(revogar). O card de **link continua** (legado/QR).

### 6.3 Player

`src/app/player/[codigo]/page.tsx` passa a: ler `?token=`; se ausente, o
**servidor** lê o cookie `karaoke_tv`, calcula o hash e chama
`getTvDeviceSessionAction()` só para saber o papel (`deviceAuth`/`devicePrimary`).
O hash **nunca vai para o cliente** — ele é credencial para as RPCs
("pass-the-hash"), então `getPlayerStateAction`/`claimNextSongAction`/
`releaseCurrentItemAction` releem o cookie e calculam o hash na Server Action
(§5.4). `PlayerKiosk` recebe apenas `deviceAuth`/`devicePrimary`: principal
controla (`canAdvance=true`); secundária espelha com áudio local, sem avançar nem
"Trancar TV". `?token=` e a sessão continuam iguais.

## 7. Segurança e abuso

| Risco | Mitigação |
|---|---|
| Segredo na URL | Removido no caminho novo (cookie `HttpOnly`). `?token=` segue por compatibilidade. |
| Força bruta do código (6 dígitos) | `claim_attempts >= 10` bloqueia; só **host autenticado** chega a `tv_claim_pairing`; TTL 10 min; código de uso único. |
| Spam de pareamentos `pending` | TTL curto + `tv_create_pairing` encerra pendentes do mesmo hash; rate limit de borda fica como follow-up (Fase 8). |
| Roubo de cookie | `HttpOnly` + `Secure` + `SameSite=Lax`; token por dispositivo e revogável individualmente; hash no banco (vazamento do dump não revela token). |
| Sequestro do código (host de outra sala pareia a TV) | Claim exige `is_host`; a TV mostra **nome da sala** após parear e permite "conectar outra conta"; vínculo é revogável. Risco residual documentado (a TV confirma o nome). |
| Vazamento da credencial no banco | Só `sha256`; comparar sempre por hash. |
| Rotação derrubar a TV | Resolvido: TV usa credencial de dispositivo, não o `player_token` da sala. |
| Duas TVs avançarem/trancarem juntas | Só a **principal** escreve (`tv_is_primary` no claim/release); secundárias são espelho. Advisory lock + `p_finished_item_id` seguem como rede de segurança. |
| Acesso direto à tabela | RLS sem policies + `revoke all`; tudo por RPC `security definer`. |

## 8. Compatibilidade e migração

- **Aditiva.** Nenhuma coluna/RPC existente é removida. `?token=` continua.
- Um dispositivo pareado **não** depende de `rooms.player_token`; rotacionar o
  link não o afeta.
- Precedência no servidor: `?token=` > cookie de dispositivo > sessão (definida
  em `player_room_id` de 3 args). A TV nova usa só cookie.
- `delete from rooms` → `on delete cascade` remove `tv_pairings`.
- Sem backfill (tabela nova).

## 9. Arquivos entregues (implementação)

**Criados**
- `supabase/migrations/20261201000001_tv_pairings.sql` (§4–§5). **Não aplicada.**
- `scripts/smoke-tv-pairing.sql` (§10). **Não rodado** (sem ambiente).
- `src/lib/rooms/tv-pairing.ts` — schemas zod (`codeSchema` `^\d{6}$`, hash hex)
  e helpers puros (normalizar código, precedência de credencial).
- `src/lib/rooms/tv-pairing-server.ts` — crypto (`token`, hash sha256, código) e
  cookie `karaoke_tv`; **nunca** importar de componente cliente.
- `src/lib/rooms/tv-pairing-actions.ts` — Server Actions: `startTvPairingAction`,
  `getTvPairingStatusAction`, `getTvDeviceSessionAction`, `claimTvPairingAction`,
  `revokeTvPairingAction`, `promoteTvPairingAction`, `listTvPairingsAction`.
- `src/app/tv/page.tsx` — rota pública; `robots: { index:false }`; pareado+ativo
  monta o kiosk, senão mostra o código.
- `src/components/rooms/tv-pairing-screen.tsx` — código + poll.
- `src/lib/rooms/tv-pairing.test.ts` e `tv-pairing-server.test.ts`.

**Tocados**
- `src/app/player/[codigo]/page.tsx` — lê o cookie e repassa o **papel**.
- `src/lib/rooms/playback-actions.ts` — lê o cookie e chama os overloads.
- `src/components/rooms/player-kiosk.tsx` — `deviceAuth`/`devicePrimary`.
- `src/components/rooms/playback-controls.tsx` — card "Conectar TV por código"
  + lista/promover/desconectar.
- `src/components/rooms/playback-controls.test.tsx` — mocks das novas actions e
  casos de conectar/promover.

**Docs de rastro**
- [`docs/decisions/ADR-004-tv-pairing-por-codigo.md`](../decisions/ADR-004-tv-pairing-por-codigo.md)
  — emenda ao ADR-002 (pareamento por código passa a ser o caminho principal).
- `docs/engenharia/auditoria-rls.md` §7 — marcar o item como endereçado.
- `README.md` (roadmap + docs de engenharia), `TESTING.md` (roteiro manual da
  TV), `CHANGELOG.md`, `TODO.md`.

## 10. Testes

**Vitest**
- `tv-pairing.test.ts`: `codeSchema`/normalização (6 dígitos, rejeita
  5/7/letras), precedência (token > dispositivo > sessão), tradução de erros e
  `parseTvPairingRow` sem vazar hash.
- `tv-pairing-server.test.ts`: token base64url opaco, sha256 hex determinístico,
  código sempre com 6 dígitos e cookie `HttpOnly`/`SameSite=Lax`/30 dias.
- `playback-controls.test.tsx`: conectar pelo código e promover a principal.

**Smoke SQL (`scripts/smoke-tv-pairing.sql`, no padrão de
`scripts/smoke-rls-audit.sql`)**
- `anon` cria pareamento → `status=pending`.
- `tv_claim_pairing` por **não-host** → erro; por host → `paired`.
- `tv_pairing_status` sem hash / hash errado → não vaza sala.
- Dispositivo pareado lê `get_player_state`, dá `claim_next_song` e
  `release_current_item` (overload) da **sua** sala.
- Código de outra sala na URL (`p_room_code` ≠ sala pareada) → inválido.
- `expired` (força `expires_at` no passado) → recusa; código liberado.
- `revoked` → recusa imediatamente.
- `claim_attempts` bloqueia após 10 tentativas.
- `?token=` (legado) continua funcionando após a migration.
- Tabela não é legível por `anon`/`authenticated` direto.

**Manual (TV real)**
- Abrir `/tv` na TV box → código aparece; digitar no painel → TV vira player.
- Desligar/religar a TV → continua pareada (cookie).
- "Desconectar" no painel → TV volta a mostrar código.
- Rotacionar o link (`rotate_player_token`) **não** derruba a TV pareada.

## 11. Decisões aprovadas com o PO (2026-12-01)

| # | Pergunta | Decisão |
|---|---|---|
| Q1 | Várias TVs por sala? | **Sim** — **uma principal + N secundárias** (§4.1), cada uma revogável. Principal avança/tranca; secundária espelha. Promoção manual pelo painel + fallback automático ao revogar a principal. |
| Q2 | TTL do código | **10 min** (só `pending`). |
| Q3 | Formato do código | **6 dígitos numéricos** (facilita controle remoto). |
| Q4 | `/tv` cria pareamento livremente? | **Sim** (necessário para qualquer TV); freio = TTL + `claim_attempts` + host-only. |
| Q5 | Pré-escopo por bar na URL (`/tv?bar=`)? | **Não agora** — o host vincula a sala no claim. |
| Q6 | Rótulo do dispositivo | **Nome editável no painel** (`device_label`) para achar a TV certa. |
| Q7 | Expiração após pareado | **Nenhuma** (só revogação/remoção da sala). |

## 12. Rollout

1. ADR-003 (emenda ao ADR-002). **Feito.**
2. Migration `20261201000001` + smoke (aditiva; nada quebra).
3. Lógica/rotas + testes (principal/secundária incluídos).
4. Card no painel (conectar/lista/promover/desconectar); manter link como legado.
5. Atualizar `auditoria-rls.md` §7, `README`, `TESTING`, `CHANGELOG`, `TODO`.
6. Follow-up (Fase 8): rate limit de borda para `tv_create_pairing`/`claim`.
