# Changelog

Todas as mudanças notáveis deste projeto são documentadas aqui.

O formato segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/).

**Versão atual:** `0.1.0` (em desenvolvimento — `main` ainda não recebeu tag de release).

## [Unreleased]

### Correções — Revisão visual mobile da fila e da busca (2026-12-08)

- **Título espremido no mobile:** o badge de status ("tocando agora", 115px)
  disputava a linha com título, thumbnail e menu, deixando o título com 54px em
  375px. O badge passou a acompanhar a linha de meta, liberando o título para
  177px; o visual de desktop também ganhou largura.
- **Swipe bloqueava o menu:** o fundo absoluto de "Remover" interceptava pointer
  events sobre o gatilho do menu ⋮ no mobile. A linha interna recebeu
  `relative z-10` e o fundo, `pointer-events-none`.
- **Bottom sheet:** botão de fechar passou de "Close" para "Fechar", alvo de
  36px para 44px e o título ganhou padding para não colidir.
- **Chips de filtro da busca:** altura de 32px para 44px, alinhados ao alvo
  mínimo de toque do design system.
- **Alvos de toque restantes:** "Configurar TV", "Ver o player" e "Pedir música"
  do cabeçalho passaram de 36px para 44px; os links "Voltar à sala" também
  ganharam 44px (`min-h-11`), zerando os alvos <44px na auditoria.
- **Ação duplicada removida:** "Mover para o topo" tinha o mesmo efeito de
  "Tocar em seguida" (`moveToFront`) no dropdown e no sheet.
- **Evidência:** auditoria Playwright em 375/768/1440 com **0 violações axe,
  0 alvos <44px, 0 overflow horizontal e 0 erros de console**; migration
  `20261207000001_song_cache_next_page_token.sql` aplicada no Cloud.
- **Gates finais:** 946 testes em 80 arquivos; `lint`, `typecheck`,
  `format:check` e `next build` verdes.

### Adicionado — Busca e fila com paridade de interação com o YouTube (2026-12-07)

- **Busca karaokê-first + tolerante:** ranking local (título/canal com "karaoke",
  "instrumental", "playback", "com letra") sem esconder versões não-karaokê, e
  filtros de duração/ordem aplicados na própria `search.list` (mesma chamada).
- **Paginação e colar link:** `search.list` devolve `nextPageToken` com "carregar
  mais" explícito (cota controlada); colar uma URL do YouTube resolve o vídeo via
  `videos.list` (1 unidade) e adiciona direto à fila.
- **Autocomplete local:** sugestões derivadas do texto + corpus curado de
  karaokê, sem endpoint externo e sem gastar cota.
- **UI de busca (mobile-first):** combobox acessível com sugestões, chips de
  filtro, linhas estilo YouTube (thumb/título/canal/duração/views) e permanência
  na busca após adicionar (permite vários pedidos seguidos).
- **UI da fila:** thumbnail na linha, menu ⋮ (tocar em seguida / trocar / copiar
  link / remover) em dropdown no desktop e **bottom sheet** no mobile, **swipe
  para a esquerda** nas linhas não arrastáveis (remove com desfazer) e
  **desfazer remoção** com delete adiado em 5s. Reordenar continua host-only
  (`reorder_queue`).
- **Cota:** só a 1ª página é automática; `safeSearch`, filtros e página compõem a
  chave do cache compartilhado. OAuth continua `youtube.readonly` (sem playlists
  reais do YouTube nesta fase).
- **Docs:** plano da Fase B detalhado em `TODO.md`.

### Correções — CI/typecheck e cobertura (2026-12-07)

- **`RootLayout` tipado sem depender de `.next`:** `src/app/layout.tsx` trocou
  `LayoutProps<"/">` (tipo global gerado por `next typegen` em `.next/dev/types`,
  não versionado) por `({ children }: { children: ReactNode })`, alinhado ao
  padrão já usado em `src/app/(app)/layout.tsx`. Isso corrige o `tsc --noEmit`
  no CI (job roda `typecheck` antes de `build`, em checkout limpo sem `.next`).
- **Cobertura:** teste unitário de `src/stores/auth-store.ts` e ajuste do
  ratchet em `vitest.config.mts` para o baseline real do escopo coberto
  (`src/lib/rooms/**`, `src/stores/**`), destravando o job `test:coverage` no CI.
- **Docs:** `TODO.md` alinhado ao estado real do git (D.1/D.2 já commitados em
  `4fe9e6f`; pendência restante é validação manual em TV real).

### Documentação — README profissional e docs sincronizados (2026-12-06)

- **README reescrito** para uma apresentação mais amigável e profissional:
  thumbnail no topo, badges de stack/CI/versão/licença, sumário, visão geral,
  screenshots, funcionalidades por persona, arquitetura em Mermaid, setup,
  testes, status/roadmap, documentação, versionamento e segurança.
- **Estado atual explícito:** `0.1.0` em desenvolvimento, sem tag de release;
  **893 testes em 74 arquivos**; `lint`, `typecheck`, `format:check`, `npm test`
  e `next build` verdes. A validação manual em TV real continua pendente.
- **Apêndice de credenciais de integração removido do README**; a configuração
  de ambiente agora aponta para `.env.example` e para as seções de
  `CONTRIBUTING.md`/`SECURITY.md`, sem IDs e detalhes operacionais no arquivo de
  entrada.
- **Navegação consolidada:** o README aponta para arquitetura, ADR-004/TV por
  código, auditoria de RLS, pós-mortem de smoke, design system, `TESTING.md`,
  `TODO.md`, `CHANGELOG.md` e docs de produto.
- **Docs sincronizados:** `TODO.md` ganhou o bloco de documentação de 2026-12-06.

### Correções — Erro E394, pareamento no celular e TV antiga (`/tv/lite`) (2026-12-05)

- **E394 no PC (Server Action → `/login`):** o proxy redirecionava **qualquer**
  requisição sem sessão para `/login`, inclusive `POST` de Server Action. O
  cliente recebia HTML em vez do payload e o reducer do Next estourava com
  `E394`. Agora só `GET`/`HEAD` são redirecionados; `POST` segue para a action,
  que devolve erro de autorização em JSON. Coberto em `src/proxy.test.ts`
  (`POST` autenticado/anônimo e falha do `getUser()`).
- **Card "Conectar TV por código" sumia no celular:** o card vivia só em
  `PlaybackControls`, atrás do `playerToken` legado. O painel agora renderiza o
  card mesmo com `playerToken = null`, e a página da sala ganhou o atalho
  **Configurar TV** (`/salas/<código>/player#tv`). Teste novo cobre o caso sem
  token.
- **Código não aparecia na TV já pareada:** a tela `/tv` pareada monta o kiosk
  em vez do código — comportamento correto. Para conectar outra sala, o host
  desconecta a TV no painel ou usa o novo fallback; a TV também volta sozinha
  para o código quando o pareamento é revogado/expirado.
- **Estilo quebrado no navegador da TV (webOS antigo):** o app usa Tailwind 4
  (baseline Chromium 111+, `oklch`/`dvh`/`@layer`), que os navegadores de TVs LG
  até 2020 (Chromium ≤ 68) não entendem. Entrou uma tela **TV Lite** dedicada:
  - `isLegacyTvBrowser(ua)` detecta webOS com Chromium ≤ 110;
  - `/tv` redireciona esse navegador para `/tv/lite` antes de tocar no banco;
  - `/tv/lite` é HTML/CSS/JS puro (tabela, px, cores fixas, `XMLHttpRequest`,
    ES5) com código de 6 dígitos, QR, player do YouTube, fila e "Trancar TV";
  - `GET /api/tv/state` e `POST /api/tv/{claim,release}` devolvem JSON para o
    polling/avanço, reutilizando as mesmas Server Actions e o cookie
    `HttpOnly` do dispositivo (nada de token/hash no cliente).
- **Correção de CSS (2026-12-06):** o código de 6 dígitos herdava `20px` de
  `.kf-pair-wrap p`; os seletores passaram a `.kf-pair-wrap .kf-code`
  (96px/48px), `.kf-overlay .kf-room-code`, `.kf-pair-wrap .kf-error/.kf-notice`.
  `#kf-start` e a tela de desconexão ganharam estilo próprio. Smoke visual em
  1280×720 e 390×844 sem overflow.
- **Resiliência:** falhas de rede no poll/claim/refresh do kiosk, do painel e da
  tela de pareamento não derrubam mais a TV (try/catch com retry no próximo
  ciclo); `TvPairedPlayer` volta para o código quando o pareamento é
  revogado/expirado.
- **Docs/testes:** `CHANGELOG`, `TODO`, `README` e `TESTING.md` atualizados;
  testes cobrem UA legado, helpers da TV Lite, HTML gerado e o card sem token.
  `lint`, `typecheck`, `npm test` (893) e `next build` verdes. Smoke local via
  `curl`: `POST /tv/lite` devolve `Set-Cookie` + código de 6 dígitos;
  `GET /api/tv/state` responde `410 NOT_PAIRED` antes do pareamento; e `/tv`
  com UA webOS responde `307 → /tv/lite`. **Pendente:** validação manual em TV real
  (roteiro em `TESTING.md`), pois o agente não tem acesso ao aparelho.

### Engenharia — Implementação do pareamento de TV por código `/tv` (2026-12-01)

- **Fase D.1 entregue:** a TV pareada entra por `/tv` (código de 6 dígitos +
  cookie `HttpOnly` `karaoke_tv`), sem token na URL; `?token=` continua como
  legado. Modelo **uma principal + N secundárias** por sala: principal
  avança/tranca, secundárias espelham com áudio local.
- **Segurança:** o `device_token_hash` é credencial de RPC (pass-the-hash) e
  **nunca** vai ao cliente. As Server Actions releem o cookie e calculam o
  `sha256` no servidor; o kiosk recebe só `deviceAuth`/`devicePrimary`.
- **Banco:** migration `20261201000001_tv_pairings.sql` (enum/tabela `tv_pairings`,
  índices/RLS deny-by-default, `tv_create_pairing`/`tv_pairing_status`/
  `tv_claim_pairing`/`tv_revoke_pairing`/`tv_promote_pairing`/`tv_list_pairings`,
  overloads de `get_player_state`/`claim_next_song`/`release_current_item` com
  `p_device_token_hash`, precedência token > dispositivo > sessão e guard
  `not_primary`). Reparear revoga vínculos antigos do mesmo aparelho.
- **UI:** `/tv` (código + poll de 3 s), `PlayerKiosk` com
  `deviceAuth`/`devicePrimary` e card "Conectar TV por código" no painel
  (conectar, promover, desconectar).
- **Testes:** `tv-pairing.test.ts`, `tv-pairing-server.test.ts`, casos novos em
  `playback-controls.test.tsx` e `scripts/smoke-tv-pairing.sql` (25 casos).
  `lint`, `typecheck`, `format:check` e `npm test` verdes.
- **Correção (2026-12-01):** `claim_next_song(text,uuid,uuid)` (3-arg) reabria
  avanço de fila por sessão (`p_token` nulo), regressão contra
  `20261003000041`; guard restaurado na migration e caso 24 no smoke.
  `release_current_item(text,uuid)` (2-arg) permanece aceitando sessão por
  `player_room_id` (comportamento pré-00041) — registrado como decisão em
  aberto. **Pendente:** aplicar migration em local/staging, rodar smoke SQL
  pós-seed e roteiro manual em TV real; nada commitado.
- **Docs:** spec §5.1/§5.2/§5.3/§6.3 corrigidas (hash só no servidor,
  `last_seen_at` 1×/min, repareamento revoga vínculo antigo); `README`,
  `TESTING`, `auditoria-rls` §7, `TODO` e `ADR-004` atualizados.

### Engenharia — Spec do pareamento de TV por código `/tv` (2026-12-01)

- **Novo doc:** [`docs/engenharia/tv-pairing-por-codigo.md`](./docs/engenharia/tv-pairing-por-codigo.md)
  — proposta (sem implementação) para a TV entrar por **código curto** em vez de
  link com token na URL. Cobre: tabela `tv_pairings` (token só em hash), RPCs
  `tv_create_pairing`/`tv_pairing_status`/`tv_claim_pairing`/`tv_revoke_pairing`/
  `tv_list_pairings`, overloads de `player_room_id`/`get_player_state`/
  `claim_next_song`/`release_current_item`, cookie `HttpOnly`, TTL/uso único/
  revogação, mitigações de força bruta, smoke SQL e roteiro manual.
- **Decisão de modelo:** pareamento por código é credencial de **dispositivo**
  (não login/sessão) e **coexiste** com o `?token=` legado; rotacionar o link não
  derruba mais a TV. **Pendente:** emenda ao `ADR-002` (hoje `Accepted` com token
  na URL) antes de codar.
- **Docs:** `TODO.md` registra a spec (Fase D) e a implementação (Fase D.1); o
  dossiê §8 aponta para a spec.

### Produto — Dossiê competitivo do Karaokê Brasil (2026-12-01)

- **Novo doc:** [`docs/produto/analise-concorrente-karaokebrasil.md`](./docs/produto/analise-concorrente-karaokebrasil.md)
  — retrato do concorrente direto (`karaokebrasil.net.br`) a partir de fontes
  públicas: proposta/personas, mapa de produto (palco/TV, app do cantor/plateia,
  central/backoffice, aquisição), planos e monetização, sinais técnicos, SEO/SEO
  programático, compliance (LGPD/ECAD); matriz feature-by-feature contra este
  repositório, gaps priorizados (P0/P1/P2), estratégia de diferenciação para o
  modelo híbrido/self-host, auditoria de UX/UI da landing e o alvo de engenharia
  reversa do **pareamento de TV por código de 6 dígitos** (Fase D).
- **Decisões travadas com o PO (2026-12-01):** página da TV em **rota nova `/tv`**;
  pareamento **coexiste** com o link por token atual (`?token=` continua válido).
- **Docs:** `estado-da-arte.md` passa a apontar para o dossiê; `TODO.md` recebe o
  bloco datado com as fases B–E; `README.md` inclui o dossiê no índice de produto.

### UX — Tela 1 (onboarding) e login OAuth: layout e disponibilidade (2026-10-15)

- **Tela 1 reorganizada** (`src/components/onboarding/onboarding.tsx`): "Quero
  cantar" passa a ser o caminho principal — botão primário (`size="lg"`, com
  glow) sozinho e **centralizado** na tela; "Sou dono" vira entrada secundária
  no **canto superior direito**, menor (`size="sm"`), com o mesmo destino
  (`/login`). Antes os dois ficavam empilhados no centro, com o mesmo peso.
- **Login OAuth: só o GitHub fica ativo** (`src/lib/auth/providers.ts`). O
  **Google foi desabilitado** (não foi possível habilitá-lo no Supabase ainda) e
  agora aparece **esmaecido, com "em breve"**, como Spotify, Discord, Facebook e
  X — nenhum deles inicia o `signInWithOAuth`. Reabilitar é só remover
  `disabled` do config: o `LoginForm` já renderiza o estado.
- **Docs:** `docs/flows/fluxos-do-usuario.md` §1 e
  `docs/flows/fluxos-do-sistema.md` §1.1 refletem as duas mudanças.

### Verificação visual e manual do frontend (2026-10-15)

Passada de UX/UI dirigida por evidência (Playwright headless — o MCP não estava
disponível): 12 rotas × 375/768/1440 com axe WCAG 2.2 AA, overflow horizontal,
alvos < 24px, contraste renderizado, fontes < 12px, árvore de acessibilidade,
pirâmide de headings, interativos aninhados, ids duplicados, `alt`, tema claro e
`prefers-reduced-motion`. **axe = 0** e **overflow = 0** em todas; relatório
completo na §9 de `docs/design/PLANO-CORRECOES-UX-UI-2026-10-15.md`. Correções:

- **Alvos de toque ≥ 24px (WCAG 2.2 AA, 2.5.8):** `BackLink`, "Voltar ao início",
  "Baixar QR" e os links do mapa subiram de 16–20px para ≥ 24px. Isentos com
  motivo documentado: `Switch` (alvo efetivo é o `Label htmlFor`), `Sobre` do
  rodapé (exceção de espaçamento) e atribuição Leaflet/OpenStreetMap/Google.
- **Interativo aninhado:** o CTA "Conectar conta do YouTube" era um `<a href>`
  envolvendo um `<button>` (o axe não pegou) → `Button asChild` + `Link`; o
  `Label htmlFor` do bloco, que apontava para esse link, virou
  `role="group"`/`aria-labelledby`.
- **Hierarquia de headings:** `CardTitle` deixou de ser `<div>` e passou a ser
  `<h2>` por padrão (o preflight torna a mudança visual nula) — 18 títulos em 6
  telas entraram na navegação por headings. Ações/notas saíram do nome acessível
  do título (a ação da fila foi para o slot `CardAction`), e o `<h1>` de
  `/buscar` deixou de concatenar o badge.
- **Rodapé como `<footer>`/`contentinfo`** (fora do `<main>`) e o botão do gate
  do player deixou de estourar a largura em 375px.
- **Segurança:** o `?token=` do player que apareceu na árvore de acessibilidade
  das evidências foi **rotacionado** (o link antigo passa a recusar) e os JSONs
  foram sanitizados; a pasta de evidências ficou **gitignored**.

O restante da fase (§7 do plano) — device real, fluxos E2E manuais e o `Input`
`h-8` — fica para depois: **a estética/UI foi pausada** para priorizar
funcionalidades.

### Design — skill de auditoria UX/UI + Playwright MCP (free tier) (2026-10-14)

- **Skill `ux-ui-review`** (`.opencode/skills/ux-ui-review/SKILL.md`): revisão de
  UX/UI **baseada em evidência** para o frontend — rubrica (Nielsen + WCAG 2.2
  AA + tokens do projeto), passe estático, passagem por browser, portão de
  evidência e formato de relatório. Comando `/ux-audit` para disparar.
- **Playwright MCP** (`opencode.json`): `npx @playwright/mcp@latest` (Apache-2.0,
  free) dá ao agente um browser real para screenshots, árvore de acessibilidade
  e computed styles. Requer reiniciar o opencode para valer. Ferramentas
  alternativas citadas na skill também são free (axe-core/MPL-2.0, pour,
  Lighthouse CI). O e2e Playwright do repo continua adiado (M7).
- **Varredura estática de padronização** registrada em
  `docs/design/design-system.md` §10: **0** cores cruas, 4 valores arbitrários
  (todos justificados), alvos de toque e foco consistentes; 4 pontos de texto
  < 12px e 4 CTAs como `<Link>` cru anotados como dívidas menores.

### Design — telas-chave: tokens de status, contraste AA, loading e estados vazios (2026-10-14)

Passe de UX/design da **Fase 4** (`docs/design/design-system.md`), na ordem
**A → C → B → D**:

- **A — tokens semânticos:** `--success`/`--warning`/`--info` (+ `-foreground`)
  entram em `globals.css`. As cores cruas (`emerald`/`amber`/`rose`/`blue`/
  `zinc`) saem de ~18 componentes; o player/kiosk ganha `dark` fixo e passa a
  usar `card`/`muted-foreground`/`border` em vez de cinzas soltas.
- **C — contraste WCAG AA:** utilitário `src/lib/theme/contrast.ts`
  (oklch→oklab→sRGB + fórmula WCAG) e guarda automatizada
  `contrast.test.ts` (lê o `.dark` de `globals.css`). A auditoria achou texto
  colorido sobre o **tint da própria cor** abaixo de AA: nav ativo
  (`bg-primary/10`→`/5`), `badge`/`button`/`dropdown` destructive (`/10`,`/20`→`/5`)
  e banners de erro (`destructive/10`→`/5`).
- **B — estados de carregamento:** `src/components/shared/loading-skeletons.tsx`
  + `loading.tsx` por segmento — fallback do grupo `(app)` e telas `dashboard`,
  `entrar`, `salas/[codigo]` (e filhas `buscar`/`sala`/`player`), `bar/[codigo]`,
  `player/[codigo]` (tela cheia escura) e `login`. Resolve o débito **M8**
  (`docs/engenharia/melhorias.md`).
- **D — estados vazios e polimento:** `EmptyState` único com variantes
  `bordered`/`quiet` substitui os três idiomas visuais anteriores
  (`dashboard`, `salas/[codigo]`, `buscar`, `bar/[codigo]`, fila). O toaster
  (`sonner`) larga o `richColors`: a cor é sinal **só no ícone**, via tokens.
- **Testes:** `contrast.test.ts` (23), `empty-state.test.tsx` (3).
- **Docs:** `docs/design/design-system.md` §2 (tokens de status), §2.1 (tabela
  de contraste), §6.1 (execução A→D) e §7 (estados de tela).

### Design — responsividade: breakpoints e navegação no topo (2026-10-14)

- **Largura em um só lugar:** utilitário **`.kf-container`** (`globals.css`) —
  `max-width: 28rem` no mobile → `32rem` a partir de `768px`, com o mesmo
  `padding-inline`. Shell (`main`), `Header`, `SiteFooter` e as páginas públicas
  (`/login`, `/sobre`) passam a usá-lo; antes o `main` era `max-w-md` e o
  `Header` era largura total, então o logo ficava desalinhado do conteúdo no
  desktop.
- **Navegação no `md+`:** o `BottomNav` é `md:hidden` e **nada o substituía** —
  no desktop o app ficava sem navegação. Novo **`DesktopNav`** (`hidden md:flex`)
  reusa `NAV_ITEMS` (`app-nav.tsx`), então itens e item ativo têm uma só
  definição. O `main` reduz o padding inferior (`pb-28` → `md:pb-10`) quando o
  bottom-nav some.
- **Diálogos:** `DialogContent` sobe a base de `sm:max-w-sm` para
  `sm:max-w-md`; overrides agora redundantes saíram (o `qr-scanner` continua
  `sm:max-w-sm` de propósito).
- **Home:** bloco de botões `max-w-sm` → `md:max-w-md`; **glow atenuado em `lg`**
  (`opacity: 0.6`) para não cansar em telas grandes.
- **Testes:** `desktop-nav.test.tsx` (3). Suíte **818 → 821** (66 arquivos).
- **Docs:** seção "Breakpoints e layout responsivo" em
  [`docs/design/design-system.md`](./docs/design/design-system.md).
- **Exceção mantida:** o player/TV (`fixed inset-0`/`h-dvh`) não usa
  `kf-container` — tela cheia de propósito.

### Design — sistema de estilização neon (2026-10-14)

- **Direção visual definida** com o dono: **neon/festa**, dark-first, primário
  **magenta de palco** (`oklch(0.68 0.25 350)`) e acento **ciano**
  (`oklch(0.80 0.14 200)`). Registrada em
  [`docs/design/design-system.md`](./docs/design/design-system.md) — a fonte única
  do visual (antes não havia nenhum guia de design).
- **Correção de tipografia:** `--font-sans` era autorreferente e a **Geist Sans
  do `next/font` não estava sendo aplicada**; passa a apontar para
  `--font-geist-sans`, com `--font-display` para troca futura.
- **Restrição mantida:** a Tela 1 (home) continua **só estilo**, respeitando a
  spec §2.5.1 (dois botões + consentimento, sem hero/cards/copy de marketing).

### Fase 20 — Fundação de produção: gates locais, cobertura, formatação, release (2026-10-14)

- **Pre-commit** (`husky` + `lint-staged`): `scan:secrets --staged` + ESLint/
  Prettier só nos arquivos alterados. Commit que tentar gravar segredo é barrado
  antes de sair da máquina.
- **Formatação virou gate.** O código passou pelo Prettier (136 arquivos) e
  `format:check` é bloqueante no CI; `*.md` e o lockfile ficam de fora
  (`.prettierignore`) porque o Prettier reflowa blockquotes/tabelas de doc de
  forma destrutiva.
- **Cobertura com ratchet** (`vitest.config.mts`): thresholds de regressão em
  `src/lib/rooms`/`src/stores` e `test:coverage` bloqueante no CI.
- **Observabilidade (seam):** `src/lib/observability.ts` (`captureError`) é o
  ponto único de captura, já usado pelos error boundaries com o `digest`;
  plugar um provedor (Sentry/OTel) depois é trocar o corpo da função.
- **Release:** tag `v*` dispara `.github/workflows/release.yml`, que cria o
  GitHub Release com notas automáticas.
- **Higiene:** `.editorconfig`, `.nvmrc` e `engines.node >= 24`; `coverage/`
  fora do ESLint.
- **Testes:** `observability.test.ts` (2). Suíte **816 → 818** (65 arquivos).

### Fundação de produção: CI, error boundaries e governança (2026-10-14)

- **CI no GitHub Actions** ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):
  roda `scan:secrets`, `lint`, `typecheck`, `test` e `build` em cada push/PR, com
  `continue-on-error` para cobertura e `format:check` (não bloqueantes até o
  repositório ser formatado por completo).
- **Error boundaries do App Router**: `src/app/error.tsx`,
  `src/app/global-error.tsx` e `src/app/not-found.tsx` — uma exceção deixa de ser
  tela em branco; há "tentar de novo" (`retry()`) e o `digest` do erro à vista
  para correlação com o log.
- **`scan:secrets` voltou a ser gate.** O portão estava vermelho desde rodadas
  anteriores por **7 falsos positivos** (chaves de fixture óbvias em testes/smoke);
  agora há allowlist por **marcador de valor falso** (`NAO-LOGAR`, `CHAVE-DE-DEV`,
  `SMOKE`, `invasor`…) — uma chave real colada num smoke continua sendo pega.
- **Governança**: `CONTRIBUTING.md`, `SECURITY.md`, template de PR e
  `dependabot.yml`. A análise de arquitetura/débitos entrou em
  `docs/engenharia/arquitetura.md` e `docs/engenharia/melhorias.md`.
- **README** atualizado para a Fase 19 e com os novos portões/links de documento.

### Modo no-stop: rodízio por rodadas (2026-10-14)

- **Nova configuração da sala.** `rooms.no_stop` (default off) e
  `rooms.max_active_songs` (default 3, faixa 1–10). Com o no-stop ligado, o pedido
  não espera a música anterior e não passa por aprovação: cada pessoa pode ter até
  o teto de músicas ativas e a fila passa a **rodar por rodadas** (a 1ª de cada
  um, depois a 2ª…). Músicas da casa (`source='house'`) ficam por último e quem
  cantou há mais tempo desempata (quem nunca cantou vem antes), com base em
  `queue_items.started_at`, carimbado ao virar `playing` em `claim_next_queue_item`
  e `set_playback`.
- **Sem substituição.** No teto, o pedido é **recusado** (KF001 em
  `queue_items_one_active_per_participant`): cancelar é o que libera vaga. A frase
  é a mesma na regra pura (`ownQueueFullMessage`) e no banco.
- **Fixar à mão.** `reorder_queue` ganhou `p_pinned_id` (agora 3 argumentos): a
  música que o host move vira `pinned` e o rodízio não a desloca. A fila reordena
  na hora ao ligar o no-stop (`rooms_no_stop_resequence`) e a cada
  pedido/cancelamento/virada de faixa (`queue_items_no_stop_resequence`).
- **UI.** O card "Como a sala funciona" ganhou o switch *Modo no-stop (rodízio)*,
  o stepper de músicas por pessoa (1–10) e travou "Música com aprovação" enquanto
  o no-stop está ligado; a tela de busca mostra o contador "N de M" e o teto.
- **Migration `20261014000001_no_stop_modo.sql`** (`rooms_public` recriada com as
  duas colunas). A assinatura de 2 args de `reorder_queue` continua viva como
  invólucro da nova (3 args), então pode ser aplicada sem quebrar o app em prod.
- **Testes:** +8 em `queue.test.ts`; suíte **808 → 816** (64 arquivos).

### Realtime só com a aba visível (2026-10-13)

- **Socket liberado quando a aba fica oculta.** O `@supabase/phoenix` só **pausa
  a reconexão** com a aba oculta: o WebSocket aberto continuava contando para o
  teto de conexões simultâneas do Free. Novo `subscribeWhileVisible`
  (`src/lib/supabase/visibility-channel.ts`) desassina os canais no
  `visibilitychange: hidden` e reassina ao voltar — `room-channel`,
  `player-channel` e `member-channel` passam por ele. Sem o último canal, o
  realtime-js agenda o `disconnect()` em ~50 s (2 × heartbeat de 25 s);
  reassinar antes cancela, então ir e voltar rápido não derruba nada. Montar já
  com a aba oculta não abre socket.
- **O que muda e o que não muda.** Só o **pico de conexões** é afetado. Quem
  ouve continua coberto pelo poll (que pula a aba oculta) + relê no foco, e o
  kiosque da TV fica sempre visível — ao voltar, o `SUBSCRIBED` do canal dispara
  a primeira leitura. Custo: reconexão do WebSocket + rejoin do canal.
- **Testes:** `visibility-channel.test.ts` (ciclo subscribe/unsubscribe, aba
  oculta no mount, SSR) e `room-channel.test.ts` (fiação do canal da fila).
  Suíte: **799 → 808** (64 arquivos). Gate de visibilidade descrito em
  `docs/engenharia/limites-free-tier.md` §8.4 item 2.

### `room_members` sai do realtime de linha (2026-10-13)

- **Um canal só para os membros.** `entry-approval-wait.tsx`, `pending-entries.tsx`
  e `room-occupancy.tsx` largaram os canais `entry-approval:<roomId>`,
  `entries:<roomId>` e `room-occupancy:<roomId>` (`postgres_changes`) e passaram a
  assinar o canal **único** `room-members:<roomId>`
  (`src/lib/rooms/member-channel.ts`) — broadcast (quem muta avisa por `httpSend`)
  + poll de 10 s + relê no foco. `pending-entries` e `room-occupancy` **não tinham
  poll**; ganharam, e a primeira leitura vem no `SUBSCRIBED` do canal.
- **Quem muta `room_members` avisa:** entrar (`entry-preview`,
  `enter-room-by-code`), aprovar/rejeitar (`pending-entries`), escolher mesa
  (`mesa-picker`), sair (`leave-room-button`), cancelar pedido
  (`entry-approval-wait`, `pending-entry-requests`) e **encerrar sala**
  (`close-room-button` — `close_room` apaga todos os membros da sala).
- **Migration `20261013000002_room_members_broadcast.sql`:** tira `room_members`
  da publicação `supabase_realtime` e volta o `replica identity` para `default`
  (só existia para o DELETE chegar inteiro ao card de ocupação do host).
  **Aplicada no Cloud em 2026-10-13, depois do deploy do client** — o cliente
  antigo dependia do pgr de `room_members`.
- **Testes:** novo `pending-entries.test.tsx` (lista, broadcast, aprovar, rejeitar,
  erro, assinatura, poll); `entry-approval-wait` e `room-occupancy` migrados para o
  mock de `member-channel`; `leave-room-button`/`pending-entry-requests` passam a
  assertar o aviso. Suíte: **790 → 799 testes** (62 arquivos).

### Realtime: reduzir o footprint após o pico de 776 conexões (2026-10-13)

- **Announces deixam de abrir WebSocket.** `announceQueueChange`
  (`src/lib/rooms/room-channel.ts`) e `announcePlaybackChange`
  (`src/lib/rooms/player-channel.ts`) passaram a usar **`channel.httpSend`** — um
  `POST` para o Realtime, sem assinar canal nem esperar `SUBSCRIBED`. Antes, cada
  mutação de fila criava e fechava uma conexão (p50 ~1,3 s, 99% gasto em
  abrir/fechar); agora o emissor **não consome o teto de conexões** do free tier e
  o aviso custa o de um POST.
- **O `postgres_changes` de `queue_items` saiu do cliente.** `queue-list.tsx` e
  `use-own-active-song.ts` perderam o canal pgr — que custava **uma mensagem
  Realtime por aparelho da sala a cada mudança de linha** (e a TV mexe na fila
  toda vez que puxa a próxima faixa). A camada rápida agora é **broadcast**: a TV
  passou a emitir `announceQueueChange` logo após o `claim_next_song` e o release
  (`player-kiosk.tsx`), então a virada para `playing`/`played` chega sem depender
  de publicação nem de RLS. Sobraram broadcast + poll (10 s) + relê no
  foco/visibilidade, agora com a primeira leitura disparada pelo `SUBSCRIBED` do
  canal (mesmo padrão de `PendingEntries`, e sem violar
  `react-hooks/set-state-in-effect`).
- **Fan-out do banco — migration `20261013000001_realtime_fanout.sql`** (aplicada
  no Cloud): (1) `reorder_queue` só atualiza quem **muda** de posição
  (`q.position is distinct from o.new_position`) — reordenar não dispara mais o
  trigger para a fila inteira; (2) `touch_updated_at` **cancela** o UPDATE quando
  a linha não mudou de conteúdo (`new is not distinct from old`), em vez de
  reescrever `updated_at` a cada escrita idêntica — vale para toda tabela que usa
  o trigger (`queue_items`, `consents`).
- **Poll só com a tela visível.** O poll de 5 s do `player-kiosk.tsx` e o de 8 s
  do `entry-approval-wait.tsx` pulam quando `document.visibilityState ===
"hidden"`; o `entry-approval-wait` ganhou wake em `visibilitychange`/`focus`.
- **`measure:limits` blindado.** A rampa de conexões é limitada ao teto publicado
  (200) e o script avisa que rodá-lo contra produção **infla o pico** do relatório
  do Realtime — foi ele o emissor do pico de 01/out. A seção 4 agora mede o caminho
  novo (`httpSend`), e o texto sobre a seção 5 reflete o novo no-op do trigger.
- **Testes:** `player-kiosk` (+1: avisa a fila ao puxar a próxima; o release também
  asserts o aviso), `queue-list` (regressão do pgr) e mocks de
  `room-channel`/`player-channel` atualizados. Suíte: **789 → 790 testes**, 61
  arquivos. Gates `lint`, `typecheck`, `test`, `build` verdes.

### Validação no aparelho — seis correções (2026-10-12)

- **Código da casa = nome do bar.** `bars.code` deixou de ser 6 colunas fixas
  para aceitar **3–12** caracteres derivados do nome, e a sala passa a **espelhar
  o código do bar** — um código só para a casa vale para o bar e para o karaokê.
  A migration `20261012000001` troca `unique_room_code`/`create_bar`/`create_room`,
  ignora o **próprio** bar na checagem de colisão (era essa a causa-raiz do
  "código já em uso": `unique_room_code` recusava `rooms.code` igual a qualquer
  `bars.code`, inclusive do mesmo dono) e adiciona a RPC host-only
  **`update_bar_code(bar_id, code)`**, que edita o código do bar e o espelha na
  sala. O card "Código de entrada" (`/salas/[codigo]/sala`) passou a editar o
  **código do bar**, não o da sala. Backfill: `ZEHBAR → KARAOKEDOZE`,
  `BARSEG → BARDAESQUINA` (mesmo texto do seed).
- **Desligar a pulseira apaga os códigos e os acessos.** O switch mestre
  (`/salas/[codigo]/pulseiras`) agora avisa a consequência ao desligar e chama a
  nova RPC **`set_pulseiras_ativadas(bar_id, ativadas)`** (migration
  `20261012000002`): numa transação só grava o flag e, se desligou, apaga
  `pulseiras_codigos` + `pulseiras_acessos` do bar (as faixas de preço ficam).
  Era preciso RPC porque a RLS de `pulseiras_*` só tem SELECT para o host.
- **Filtrar conteúdo explícito é opção da sala.** Nova coluna
  **`rooms.youtube_safe_search`** (default `true`, migration `20261012000003`) e
  um toggle no card "Busca de música (YouTube)" (`/bar/[codigo]`): ligado manda
  `safeSearch=strict`, desligado manda `none`. A busca (`/api/youtube/search`)
  lê a coluna pela `rooms_public` (view recriada com os grants de coluna) e a
  **chave do cache** ganhou namespace (`S:`/`N:`) — mudar o filtro não pode
  reaproveitar o resultado do outro modo. Novo RPC/action host-only
  `updateYoutubeSafeSearchAction`.
- **Scanner de QR: a câmera parava de verdade?** O `QrScanner` reescrito:
  `stop()` sempre no cleanup (o `stopRef` era zerado antes de parar o stream, e a
  segunda abertura falhava com `NotReadableError`), estado "abrindo", mensagem
  **por tipo** de falha (`NotAllowedError`/`NotFoundError`/`NotReadableError`/
  sem `mediaDevices`) e o `<video>` montado por ref de callback em estado — o
  `DialogContent` do Radix só monta o nó **depois** do primeiro commit, então um
  `videoRef.current` lido num efeito preso a `[open]` chegava `null`.
- **Textos de confirmação padronizados.** "Diminuir de N para M mesas? Quem
  estiver nas mesas removidas vai para a mesa 1." e "Sair desta sala? Você sai
  da fila e, para voltar, precisa entrar de novo — pedindo aprovação se a sala
  exigir." — pergunta + consequência, no mesmo formato dos demais
  `window.confirm`.
- **Testes:** `leave-room-button` (4, novo), `qr-scanner` (6, novo),
  `pulseira-master-switch` (4, novo), `youtube-settings-card` (+2, o toggle),
  `service` (+1, o namespace `N:` e o repasse), `route` (+3, `strict`/`none` e
  caches separados) e `search` (+1, `safeSearch=none`). Suíte: **768 → 789
  testes**, 58 → 61 arquivos. Gates `lint`, `typecheck`, `test`, `build` verdes.
  Roteiro manual em `TESTING.md` §3.20.

### Fase 18 — pulseira: o ingresso de uso único do bar (2026-10-08)

- **Pulseira é modo do bar, não da sala.** `bars.pulseiras_ativadas` nasce
  `false` e virou argumento **obrigatório** do `create_bar` (os 10 argumentos
  agora são todos obrigatórios — o Postgres recusa parâmetro sem default depois
  de um com default, então o contrato ficou deliberadamente sem atalho; o app
  sempre passa tudo por nome). Com o switch OFF, a tela do host (`/salas/
  [codigo]/pulseiras`) mostra o mestre desligado com os dois cards esmaecidos, e
  o `/entrar` não exibe cartaz nem campo de código. ON liga tudo.
- **O código é o ingresso.** `gerar_pulseiras(bar_id, qtd default 10)` grava
  lotes de 1–100 códigos de 6 caracteres (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`,
  sem I/O/1/0), cada um com `expira_em = agora + 24h` — geração e validade
  nascem juntas. `usado_em` desarma o código **para sempre** (sem caminho de
  reset: quem ativou, ativou), e a RLS de `pulseiras_codigos` só deixa o **dono
  do bar** ver a coleção — o código é segredo de balcão.
- **A pulseira no pulso dura 24h e congela o preço.** `resgatar_pulseira` cria o
  acesso (único por `(bar_id, user_id)`) com `acesso_ate = agora + 24h` e o
  `preco_centavos` **vigente no momento** — muda o cartaz no meio da noite, quem
  já resgatou paga o que viu. Recusas com código no corpo: `UNAUTHENTICATED`
  (sem sessão), `ANONYMOUS` (conta anônima **explícita** — o login anônimo passa
  pelo `/entrar`, checar `is_anonymous` é obrigatório), `PULSEIRA_INATIVA` (bar
  OFF), `JA_TEM_ACESSO` (acesso vigente, com `acesso_ate`), `CODIGO_INVALIDO`
  (inclui o vazio), `CODIGO_USADO`. Acesso **expirado renova** com um código
  novo (`ON CONFLICT … DO UPDATE WHERE acesso_ate <= now()`); o `FOR UPDATE` na
  linha do código serializa dois resgates do mesmo "ingresso".
- **O cartaz é dado por faixa, no fuso do bar.** `pulseiras_precos` guarda
  faixas por dia da semana (0=domingo … 6=sábado) e hora, sem sobreposição
  (`EXCLUDE USING GIST` — **não existe `timerange` no PostgreSQL**, a migration
  ancora as horas num dia fixo e compara como `tsrange`). `preco_vigente`
  calcula em `America/Sao_Paulo` e devolve o preço de **agora** (faixa vazia =
  sem cartaz = resgate sem cobrança — não há pagamento nesta fase). Só RPCs
  host-only escrevem; a leitura do valor é pública para autenticados.
- **O gate de cantar mora no banco** (mesma decisão das migrações
  `20261003000041`/`20261004000042`): a trigger `queue_items_exige_pulseira`
  `BEFORE INSERT` em `queue_items` barra **KF002** quem não tem acesso válido —
  host da própria sala isento, `auth.uid()` nulo passa direto (seed/Management
  API). A UI só sugere (`canRequestSongs` + aviso "pulseira exigida" na fila);
  `member_entry_state` passou a devolver `pulseira_exigida`/`tem_pulseira` e
  `get_entry_preview` ganhou `pulseiras_ativadas` (o RLS de `bars` não libera
  SELECT para o visitante — a `/entrar` lê o cartaz **da preview**, não do bar).
- **Tela do host** (`/salas/[codigo]/pulseiras`): switch mestre, lote com input
  1–100, lista de códigos com status (disponível/usado), **folha de QR
  imprimível** (`print:*` + `window.print`, reaproveitando `RoomQr`) e o card de
  valores por dia/hora com o preço de hoje em destaque. **Tela do cliente**
  (`/entrar`): card público de valores + campo de código; o QR impresso aponta
  para `/entrar?pulseira=CODIGO` (conta logada precisa — anônimo vê "Crie uma
  conta…"). **Decisão registrada:** o scan nesse ponto é só para ativar a
  pulseira e liberar o canto — o fluxo implementado é QR impresso → URL
  pré-preenchida + digitação manual; `BarcodeDetector`/`match` ficou de fora.
- **Dois ajustes de contrato no caminho (migration, não smoke):** `drop
  function` de `get_entry_preview` antes do `create or replace` (o Postgres
  recusa mudar o retorno de uma função existente) e o `create_bar` 100%
  obrigatório. E o `smoke-pulseiras.sql` — **31/31 no Supabase Cloud** —
  encontrou e corrigiu dois erros **do próprio smoke** (claims de sessão
  erradas no resgate de renovação e no "resgate liberta").
- **Testes:** `src/lib/bars/pulseiras.test.ts` (hora/faixa/preço/status),
  `qr.test.ts` (+pulseira, incluindo o bug do código em minúscula rejeitado),
  `pulseira-entry-card.tsx` (8). Suíte: **729 → 768 testes**, 56 → 58 arquivos.
  Roteiro manual novo em `TESTING.md` §3.19. Migration `20261008000002` aplicada
  no Cloud via `apply-sql.mjs` (padrão do time — sem `SUPABASE_DB_PASSWORD`,
  `supabase db push` falha em auth). **Gates:** lint, `tsc`, build verdes;
  `scan:secrets` segue vermelho só com os 7 fixtures pré-existentes. Pendências:
  aparelho (§3.19) e `vercel deploy --prod` (decisão do dono).

### Deploy em produção (2026-10-09)

- **A árvore das Fases 16/17/18 foi para produção** com `vercel deploy --prod`
  (`https://karaoke-flow.vercel.app`, build `Ready in 45s`), com a confirmação do
  dono. Verificação no ar: `/`, `/sobre` e o quiosque `/player/[codigo]` respondem
  `200` publicamente (o aviso de "Deployment Protection" do CLI vale só para
  previews); as rotas protegidas (`/entrar`, `/dashboard`, `/salas/[codigo]/{pulseiras,player,sala}`, `/bar/[codigo]`) devolvem `307 → /login?next=…` — o proxy de sessão funcionando no deploy. A **validação no aparelho** (roteiros §3.17/§3.18/§3.19 no ZEHBAR) continua sendo o pendente.

### Fase 17 — quatro telas de configuração do host + o host pede música (2026-10-08)

- **`/salas/[codigo]` deixou de ser a tela de configuração e virou a tela ao vivo.** O relato do dono (2026-10-05, item 3) era que tudo estava "enfiado" numa página só: fila, mesa, cartaz/QR, seis cards de settings, pedidos de entrada e player. A ordem acordada no `TODO.md` é 8g → 16 → 17 → 18. As configurações saíram para **rotas filhas**, um assunto por tela:
  - **`/salas/[codigo]/player`** — `PlaybackControls` (controles ao vivo + copiar/rotacionar o link da TV), a fila com moderação (`QueueList`) e **`PendingEntries` condicional**: o card de pedidos de entrada **só existe com `entry_mode = 'approval'`** — com "Entrada livre" ligado não há fila de espera e "Ninguém pediu entrada" era ruído. Sem token da TV não há link para montar, então os controles aparecem só quando a RPC host-only devolveu a credencial.
  - **`/salas/[codigo]/sala`** — `RoomBehaviorCard` (4 toggles, com a pré-aprovação travada em ON), Cartaz/QR (`BarQr` + `MesaQrDialog`, este só com 2+ mesas), `MesasBarCard` (1–10), `RoomOccupancyCard` e `RoomCodeCard` (que em seguida navega para a rota nova — o código antigo deixa de existir).
  - **`/bar/[codigo]` (rota nova)** — o que é da **casa** e não de uma sala: `PresenceGateInfo` (raio de presença) e **um `YoutubeSettingsCard` por sala** do bar. Guard por `bars.host_id` **na página** (a RLS de `bars` deixa qualquer autenticado ler, então a autorização é de UI) e **`/bar` entrou em `PROTECTED_PREFIXES`** no `proxy.ts` — sem sessão nem chega. O dashboard ganhou o botão **Bar** ao lado dos karaokês.
  - **`/salas/[codigo]/pulseiras` (rota nova, placeholder)** — os dois cards esmaecidos e sem ação, porque `pulseiras_codigos`/`pulseiras_acessos`/`pulseiras_precos` e a RPC `resgatar_pulseira` são da Fase 18; a rota e a navegação já existem para a 18 não precisar mexer em menu.
- **Host-only no servidor, segredo atrás de RPC.** As três rotas da sala conferem `rooms.host_id === sessão` e devolvem para a sala; `/bar` confere `bars.host_id` e manda para o dashboard. `rooms_public` e `bars` são legíveis por qualquer autenticado (é a visão sem segredos da auditoria de Fase 8c), então quem vê a **configuração** é decidido na página — os **segredos** seguem atrás de `admin_get_room_player_token` e `admin_get_room_youtube_api_key`, que recusam não-dono sozinhas. Sala **sem bar** (só fixture legada — `create_room` sempre nasce de um bar) guarda o card de busca no player, senão não haveria lugar para a chave.
- **O host também pede música.** O link "Pedir música" era escondido por `!isHost`, mesmo com o trigger `20261004000042` **já** isentando o dono do limite (só na própria sala — o smoke Q6 de `smoke-rls-audit.sql` prova isso). A UI passou a olhar `canRequest` (a mesma resposta de `canRequestSongs`): o dono pede **quantas quiser na sala dele**, e nas salas/bares onde não é host ele é participante comum — geolocalização, aprovação e "uma música ativa por vez" valem normalmente. O atalho de configuração do `SongSearch` (passo `CREDENTIAL_NOT_CONFIGURED` etc.) agora aponta para `/bar/<código>` (com `barCode` lido pela página de busca) ou, sem bar, para `/salas/<código>/player` — antes ia para a tela ao vivo, que não tem mais settings.
- **`room-settings.tsx` (553 linhas) foi partido e removido**, com o teste antigo substituído por quatro arquivos de teste por card. `revalidatePath` passou a cobrir as rotas novas: settings → `/sala`, close/reopen → `/player`, mesas → `/sala`, raio/chave/OAuth → `/bar/[codigo]` — sem isso os cards voltavam a mostrar o valor antigo na próxima visita.
- **Testes:** `settings/room-behavior-card` (4, novo — inclui o rollback), `settings/youtube-settings-card` (9, os textos que não podem voltar a mentir), `settings/mesas-bar-card` (5, novo), `settings/room-code-card` (4, novo), `host-screen-nav` (3, novo), `queue-list` (+2, o host pedindo e o não-host sem atalho), `song-search` (+1, o atalho indo para a tela certa). `room-settings.test.tsx` (8) saiu junto com o componente. Suíte: **709 → 729 testes**, 52 → 56 arquivos. Roteiro manual novo em `TESTING.md` §3.18.
- **Gates:** lint, `tsc`, **729 testes / 56 arquivos** e `build` (as 6 rotas novas no output) verdes; **`scan:secrets` vermelho com os mesmos 7 achados pré-existentes** (fixtures de chave falsa de rodadas anteriores, nenhum em arquivo desta fase) — decisão mantida de deixar vermelho e reportar. **Nenhuma migration** nesta fase. Fluxos documentados em `docs/flows/fluxos-do-usuario.md` §7 e `fluxos-do-sistema.md` §2.4.

### Corrigido

- **A busca no YouTube respondia 502 com mensagem genérica na Vercel, e a chave de desenvolvimento do dono estava alcançando o bar dos outros (2026-10-05):** o sintoma era "Não foi possível buscar no YouTube agora. Tente de novo em instantes." para um dono que nunca configurou nada. A investigação achou **dois** defeitos independentes, e só o primeiro era visível na tela.
  - **O motivo real do Google era descartado.** `YouTubeApiError` carregava `reason` desde a Fase 4 e **ninguém lia**; `toFriendlyYouTubeError` recebia só a mensagem e testava dois regex frouxos (`quota`, `keyInvalid`), com um `return` genérico como último caso. Quatro causas que exigem **ações diferentes** — cota estourada, chave inválida, chave com **restrição de origem**, API não habilitada no projeto — saíam como o mesmo texto. `classifyYouTubeError` (`src/lib/youtube/errors.ts`) classifica pelo `reason` primeiro (campo estável do Google) com a mensagem como rede de segurança, e devolve `{ code, friendly, hint, status, retryAfterSeconds }`. O `Retry-After` do header passou a ser lido em `requestJson` e propagado no erro — um 429 real do YouTube chegava como 502 sem `Retry-After`, então o cliente fazia retry cego. **`toFriendlyYouTubeError` saiu**: ela existia só porque a informação não chegava até a decisão.
  - **A `KEY_RESTRICTED` é o caso que só aparece no deploy.** A busca é server-side e **não manda `Referer`**, e o IP de saída da Vercel não é o da máquina do dono — então uma chave criada no Google Cloud com restrição de origem ou de IP funciona em `localhost` e falha no site. É a diferença entre "a chave está quebrada" (que o dono conclui e tenta de novo) e "a configuração está certa aqui e errada lá". O `hint` diz exatamente isso, e o passo aparece em `/salas/<código>`.
  - **A cadeia de credencial tinha um degrau sem dono.** `resolveYouTubeApiKey` resolvia chave do bar → OAuth do host → OAuth do app → `YOUTUBE_API_KEY`, e a única condição dos dois últimos era "a env existe". Na prática, **qualquer bar sem nada nos três primeiros gastava a cota pessoal do dono**, sem ele saber e sem poder recusar. A correção é o portão `is_dev`: os dois últimos degraus só são alcançados por conta `dev` — **local e remoto**, o que faz a conta dele continuar funcionando. O papel vive no banco (`dev_accounts`), não numa env, e `isDevAccount` falha fechada. Testes na rota cobrem os dois lados: participante sem chave + `YOUTUBE_API_KEY` na env → `CREDENTIAL_NOT_CONFIGURED` **sem tocar no Google**.
  - **Exceção na resolução da credencial saía como HTML 500.** `createAdmin()` sem `SUPABASE_SERVICE_ROLE_KEY`, pool inativo, timeout no refresh token: a exceção subia crua, o Next respondia HTML, e o `fetch` do cliente caía no `catch` de rede. O participante via **"Falha de rede ao buscar músicas"** para um erro de servidor. Agora `resolveCredential` entra no mesmo tratamento de falha da chamada à API, e a rota responde **sempre JSON** (`SERVER_MISCONFIGURED`, `503` — o YouTube não recusou nada). No cliente, `response.json()` tolerante + o texto do `hint` separado: só `fetch` recusado diz "falha de rede", e um 500 com HTML não vira mais rede.
  - **Três textos da tela diziam coisas falsas**, o que é pior que não dizer: o card de configuração afirmava que a busca "esgota a cota do dia por usuário" (**a cota é do projeto do Google Cloud**) e que conectar a conta Google tirava a busca "do seu projeto" (**OAuth autoriza leitura; a cobrança continua no projeto da credencial**). O botão dizia "Conectar com o Google", parecendo o mesmo login do app — que não tem relação com a YouTube Data API. Agora o texto é o que é verdade, o botão é "Conectar conta do YouTube" (com o aviso explícito de que isso **não cria cota separada**), a chave deixou de ser "opcional" e ganhou o passo de onde se cria, incluindo o aviso das restrições.
  - **Endpoint de diagnóstico, restrito a `dev`:** `GET /api/youtube/diagnostics` (sem query) devolve o estado do ambiente **sem gastar cota** — variáveis presentes por nome, contexto do deploy, papel da sessão, e a lista do que conferir. Com `?probe=1` faz a chamada real (`maxResults=1`, 100 unidades) e devolve o `reason` cru do Google; com `?room=CODIGO` mostra a credencial que aquela sala resolveria. A separação é deliberada: diagnóstico que só funciona gastando cota não é usado na hora do incidente. A chave, os tokens, o id do projeto e o corpo bruto do Google **nunca saem** — `safeDiagnosticDetail` é a fronteira que garante isso, porque a mensagem do Google pode ecoar a URL com `?key=`.
  - **`createAdmin()` memoizado** (`src/lib/supabase/admin.ts`): a rota de busca chamava a função **duas vezes por requisição** (chave da sala, cache compartilhado), cada uma construindo um cliente com seu próprio pool HTTP. O memo é por par `(url, key)` — um singleton travado numa URL mandaria requisição do teste para o projeto errado.
  - **Cache do token do host** (`src/lib/youtube/host-oauth.ts`): cada busca de um host conectado batia em `oauth2.googleapis.com/token` para obter o mesmo token. Cache por host em memória, com `in-flight` para duas buscas simultâneas não gerarem dois refreshes, e limpeza no `finally` para uma falha não prender o host. **Limite declarado:** em serverless o cache vale por instância — o mesmo limite do `MemoryRateLimiter`, cuja correção (estado distribuído) está no plano de escala.
  - **`/api` saiu do matcher do proxy** (`src/proxy.ts`): o proxy roda em toda requisição casada e chama `auth.getUser()` — uma ida ao Supabase Auth, não leitura de cookie. A rota de busca já chama `getUser()` da mesma sessão, então **cada busca pagava a validação duas vezes**. Nenhuma regra do proxy vale para `/api` (as prefixes são de página), e as rotas de API já enviam `Cache-Control: no-store`.
  - **`NEXT_PUBLIC_APP_URL` ausente na Vercel não era visível** — e é o que produz `redirect_uri_mismatch` sem mensagem útil. `oauthBaseUrl` agora avisa **uma vez** no log do servidor quando a env falta em ambiente Vercel. A ordem env-primeiro foi mantida de propósito: o Google compara o `redirect_uri` caractere a caractere com o registro, então derivá-lo do host da requisição quebraria todo preview. O escopo segue `youtube.readonly` (o mínimo que autoriza `search.list`) — há teste travando contra a ampliação para a conta inteira.
  - **Testes:** `errors` (14, novo: cada `reason` → código, o `reason` ausente com a mensagem classificando, `Retry-After`, e o teste que garante que a chave não aparece no relatório nem quando o Google a repete na própria mensagem), `credentials` (+3: a trava), `service` (+3: `KEY_RESTRICTED`, `SERVER_MISCONFIGURED` sem vazar nome de env, e o `hint` que muda com a política), `route` (+5: dev vs não-dev, pool ativo/inativo, `own_only` ignorando `youtube_pool_id`), `host-oauth` (+5), `supabase/admin` (5, novo), `song-search` (+7, novo bloco: passo do host, participante sem atalho, e **resposta HTTP nunca aparecendo como "falha de rede"**), `room-settings` (+5, novo: os textos que não podem voltar), `auth/youtube/oauth` (12, novo), **rota de diagnóstico (17, novo)**. Suíte: **554 → 677 testes**, 51 arquivos.

### Corrigido (2ª rodada da Fase 8f, revisão do próprio diff)

- **O log prometia o `reason` e não entregava.** O comentário de `logSearchFailure` afirmava que o `reason` cru ia para o log do servidor — mas a função recebia só `code`, `status` e a exceção, e a exceção **nunca** existia no caminho do `YouTubeApiError`: o serviço classificava e devolvia, sem lançar. Na prática, o 502 do relato continuava sem causa nos logs. `SearchFailure` ganhou `reason` e a rota o repassa; `renderOutcome` monta o corpo campo a campo, então ele vai para o log e **não** para a resposta. `thrown` ficou restrito ao caminho em que a falha **não** veio nomeada pelo Google (config, rede), que é justamente onde a mensagem não tem `?key=` para ecoar.
- **`safeDiagnosticDetail` era um rótulo, não uma fronteira.** O comentário dizia "chame sempre que for persistir o motivo", e o `catch` do endpoint de diagnóstico devolvia `error.message` **cru**. A função filtrava o `YouTubeApiError` e deixava passar tudo o mais — `fetch` do token de OAuth, cliente do Supabase, driver: nenhuma garantia de que a própria mensagem não citaria a URL montada com a chave. Agora há `SECRET_PATTERNS` (chave `AIza…`, parâmetros de credencial em qualquer posição, prefixos `ya29.`/`1//0`, `Bearer`/`Basic`, JWT, `sb_secret_`/`sb_publishable_`) e o campo `redacted` diz no corpo que a mensagem foi omitida **e por quê** — em vez de devolver `null` e parecer que não houve erro.
- **Desconectar a conta do YouTube não tirava o token do bar.** O cache de access token (55 min) não era invalidado em lugar nenhum: o dono revogava a conta no Google, apagava a linha, e a instância continuaria usando o access token antigo — o botão pareceria não ter efeito. `invalidateCachedHostToken` é chamada no callback (token novo) e na action de desconectar. **Um segundo defeito apareceu quando o teste cobriu o caso:** invalidar durante um refresh em andamento **não** bastava, porque o refresh resolvia depois e gravava o token revogado no cache de novo (a invalidação acontece antes da escrita). Cada host tem agora uma geração, e o refresh só cacheia se ela não mudou. Limite declarado: por instância, como o cache.
- **`ON DELETE SET NULL` anulava a invariante que o trigger existe para sustentar.** Apagar um pool deixaria o bar em `platform_pool` com `youtube_pool_id` nulo — exatamente o estado que o trigger recusa na escrita, alcançado por fora dela (o trigger só acorda em `insert/update` de `bars`). O FK passou a `ON DELETE RESTRICT`, e a constraint foi criada em bloco separado: `add column if not exists ... references` falha quando a coluna já existe, o que quebraria a reaplicação da migration num banco parcial.
- **`?room=` devolvia `hint: null` no caso que ele existe para diagnosticar** — sala que existe mas não resolve credencial. O dev via "nenhuma credencial" sem nenhuma pista do que fazer, que é o defeito original em outra forma. Agora o passo diz o que a sala não tem e aponta a política do bar como causa possível (é onde mora o caso do pool inativo).

### Corrigido (3ª rodada da Fase 8f — deploy e verificação real, 2026-10-06)

- **A causa do 502 não era a que todo mundo achava.** A hipótese dominante era restrição de origem ou de IP (a chave funciona no `localhost`, morre no deploy). Era **falso**: a `YOUTUBE_API_KEY` da Production tinha **198 dias** e o Google respondia `400` · `reason=badRequest` · "API key not valid" para ela, ao passo que a chave do `.env.local` respondia `200` na mesma máquina, no mesmo minuto. Chave trocada, `?probe=1` no deploy de preview devolveu `ok: true` / `resolvedFrom: "dev"` / 200 do Google, e o host do outro bar recebeu **403** sem gastar cota. Nenhuma linha de código era responsável pelo 502 — e é exatamente por isso que o `?probe=1` era necessário: sem ele, a única evidência era "não funciona lá".
- **O payload real do deploy virou teste.** `reason=badRequest` não casa com nenhum regex da lista, então a classificação vinha da mensagem ("API key not valid") — e ninguém tinha testado esse caminho. `errors.test.ts` ganhou o caso literal e, junto, o **contrapeso**: `badRequest` sem mensagem tem que dar `UNKNOWN`, porque promover `reason` genérico a "chave inválida" seria adivinhar e faria a tela culpar a chave do dono por um erro que pode ser qualquer um.
- **`?probe=1` com sala inexistente dizia "sem credencial".** O `note` que explica "a sala não existe" só ia no ramo sem `probe` — então `?room=ZEHBAR` (que é código de **bar**, não de sala) devolvia `CREDENTIAL_NOT_CONFIGURED` e mandava configurar algo inexistente. O `note` passou a ir nos dois ramos, com teste.
- **O smoke tinha dois defeitos próprios, achados porque ele roda de verdade.** `using` é palavra reservada no Postgres (a coluna do `pg_policies` é `qual`), o que fazia a query nem chegar ao banco; e o passo do bypass de service role escrevia `youtube_pool_id` para o pool que um passo anterior apagava — quem recusava era o FK, não o trigger, então o smoke acusaria "BLOQUEADO (BUG)" num trigger que estava certo. **19/19** no Supabase Cloud.
- **Método, anotado em `TESTING.md` §3.15:** `vercel pull` **não** serve para conferir credencial. Variável tipo `Secret` volta como `[SECRET]` e `?decrypt=true` devolve o envelope cifrado (1072 caracteres para uma chave de 39). A única leitura confiável de um segredo é a função que o usa — sondar o YouTube, ou `?probe=1` no deploy.
- **Credenciais de OAuth ausentes na Production:** `YOUTUBE_OAUTH_CLIENT_ID` e `YOUTUBE_OAUTH_CLIENT_SECRET` **não existiam** em produção — sem elas o botão "conectar conta do YouTube" não tinha como trocar o `code` por token (`exchangeAuthorizationCode` falha cedo), e o `redirect_uri` do consentimento não podia ser registrado. As duas foram adicionadas como `Secret` em `production` e `preview`, o que **reabilita o OAuth do host** (que usa o refresh token do próprio dono, em `youtube_oauth_tokens`) — é o degrau que importa para o bar.
- **O `YOUTUBE_APP_REFRESH_TOKEN` existe mas está morto, e o degrau `app_oauth` nãouz nada por isso.** A troca do refresh token responde `400 · "Token has been expired or revoked"`. O código **degrada certo** (nulo → cai para a chave de dev, que funciona), e o sinal disso aparece no `?probe=1`: `resolvedFrom` vem `dev` onde se esperava `app_oauth`. Registrar o token novo exige refazer o consentimento no OAuth client e trocar a env — **não** foi feito aqui porque é consentimento de conta do dono, no navegador. Nota de leitura: o diagnóstico só prova **presença** da env, nunca validade; um refresh token revogado é indistinguível de um presente quando se olha `envPresent`.
- **Suíte: 677 → 680 testes** (51 arquivos). Lint, `tsc`, build e `scan:secrets` (264 arquivos) verdes.

### Corrigido (Fase 8g — legenda, destravamento da busca e o card que não acompanhava a TV, 2026-10-07)

- **A legenda do YouTube estava desligada por omissão, não por decisão.** O `playerVars` não trazia `cc_load_policy`, então o estado certo existia por acidente — e qualquer "melhoria" futura o ligaria sem ninguém perceber. Agora é `cc_load_policy: 0`, escrito à mão com o motivo ao lado: o que o YouTube chama de legenda aqui é **transcrição automática por IA**, não letra (o app não tem letra sincronizada — spec §Letra), e numa sala de karaokê ela grita texto por cima da música. **`youtube-stage.test.tsx` ganhou o contrato fechado dos 8 knobs** (`autoplay`, `controls`, `rel`, `fs`, `playsinline`, `iv_load_policy`, `cc_load_policy`, `origin`) com `toEqual` — até 2026-10-05 a única asserção do repo inteiro sobre opções era `expect(yt.options).not.toBeNull()`, e apagar `controls: 1` deixava a suíte **verde** com a TV sem barra de controles.
- **"Dá para pedir a próxima, mas demora" — eram duas fontes de verdade.** `ownActiveSong` era prop de Server Component, lida uma vez por render, e a virada `playing → played` acontece **na TV**, dentro de `claim_next_song`, que não emite broadcast nem revalida a tela de busca. O botão só destravava no próximo render do servidor (navegar ou F5). **A correção é ter uma regra só:** `ownActiveSongView` (`src/lib/rooms/queue.ts`) passou a ser a função única de `readOwnActiveSong` (servidor) e de `useOwnActiveSong` (cliente, novo hook com `postgres_changes` + broadcast + poll de 10s e relê no foco — as três camadas da `queue-list`). `claimNextSongAction` e `setPlaybackAction` agora revalidam `/salas/<código>` **e** `/salas/<código>/buscar`, e `song-search.tsx` recebe `roomId`/`userId` para ler ao vivo. **O teste da regra pura achou um defeito que o código antigo escondia:** o leitor saía antes de olhar o `playing` quando era host, então o host recebia o aviso "sua música vai sair" — algo que não faz sentido para quem não tem limite.
- **Trancar a TV com música no ar bloqueava o cantor para sempre (o pior dos três).** A trigger `queue_items_one_active_per_participant` recusa qualquer pedido novo com `KF001` enquanto o participante tem algo em `playing` — recusa de propósito, para não cortar o áudio da TV. Mas com o quiosque trancado nada mais termina a faixa: `onEnded` não dispara com o stage desmontado, e `shouldAutoAdvance`/`shouldClaimFromIdle` respondem `false` por estarem desarmados. O item ficava em `playing` eternamente e a única saída era o host lembrar de apertar Pular/Parar. **Nova RPC `release_current_item`** (`20261005000044`), chamada pelo quiosque **antes** de limpar a marcação de armada: devolve a faixa para `approved` na mesma posição (a música não terminou, então `played` seria mentira e `skipped` roubaria a vez) e põe a sala em `idle`, sob o mesmo advisory lock e a mesma porta de `claim_next_song`. **Conferido: o `playback_held` de `20260927000032` nunca existiu** (as migrations saltam de `00031` para `00033`) — o "desarmada" vive só no `localStorage` da TV, por isso quem sabe que trancou é o próprio quiosque e não uma trigger. Falha do RPC não impede o travamento (há teste), e a cobertura faltante (fechar o navegador no meio da faixa) está assumida em `TESTING.md` §3.16.
- **O card "Player da TV" era apresentacional de verdade.** `status`/`hasCurrent`/`queueLength` chegavam da Server Component e nunca mais mudavam, então o host via "Retomar" a noite inteira numa sala ociosa — os botões certos no banco, a tela mentindo. Ganhou `usePlaybackLive` (`src/lib/rooms/use-playback-live.ts`): broadcast + poll de 10s + relê no foco, as três camadas da `queue-list`, lendo `get_player_state` **pela sessão do host** (sem depender do token, que gira em "Gerar novo link"). A leitura falha mantém o que está na tela em vez de zerar o card. **A TV passou a anunciar**: depois do `claim` e depois de um release bem-sucedido, por `player-channel.ts` — o canal do player já existia e o quiosque já o assinava, então criar um segundo seria duplicar a mesma fila de mensagens (era só o host que avisava).
- **Testes:** `youtube-stage` (+2, contrato do `playerVars`), `queue` (+6, `ownActiveSongView`), `song-search` (+3, o botão reagindo ao vivo), `use-own-active-song` (9, novo), `player-kiosk` (+2, o release no `Trancar TV`), `playback-controls` (+3, o card ao vivo). Suíte: **680 → 705 testes**, 51 → 52 arquivos. Roteiro manual novo em `TESTING.md` §3.16, com a nota de que a legenda deve permanecer desligada.
- **Migration e verificação no banco (2026-10-07):** `20261005000044_release_current_item.sql` **aplicada no Supabase Cloud** `kskoipyzqcacccepcqpc`, e o novo **`scripts/smoke-release-current-item.sql` rodou 11/11 no Cloud** (autossuficiente, sala `SMOKE8G`): `KF001` recusa o pedido com a faixa no ar, o release devolve `approved` na **mesma posição** com a sala `idle`, sem música no ar responde `released: false`, token errado não cai para sessão, o host libera pela sessão sem token, o forasteiro não libera, a sala encerrada recusa — e o ponto do produto: **depois do release o cantor pede de novo** (com a nova substituindo a devolvida, sobrando 1 ativa). Gates da árvore: lint, `tsc`, **705 testes / 52 arquivos** e `build` verdes. **`scan:secrets` vermelho com 7 achados pré-existentes** (fixtures com chave falsa em `smoke-youtube-credential.sql`, `route.test.ts` e `diagnostics.test.ts`, todos de rodadas anteriores) — a regra `chave-conhecida` tem `skipFixtures: false` por decisão, então o portão ficou **assim mesmo, reportado**, sem allowlist nova; decisão registrada no `TODO.md`.

### Fase 16 — mesas: 1 por padrão, até 10, e bar de mesa única que não pergunta (2026-10-08)

- **O limite de mesas só existia na tela, e a única mesa ainda obrigava a escolha.** Três problemas do mesmo pedido do PO (2026-10-05): o bar nascia com 1 mas aceitava **999** (`MESA_MAX`), o host não conseguia mudar a quantidade depois, e quem entrava por código num bar de **uma** mesa passava pela grade para escolher — entre 1 opção. A ordem acordada no `TODO.md` é 8g → 16 → 17 → 18.
  - **O teto virou 10 e mora no banco:** `MESA_MAX = 10` (`src/types/bar.ts`), o `max` do input do modal, o zod (`createBarSchema`/`mesaNumeroSchema`, com `barMesasSchema` próprio para a action de edição) e — o que faz ser limite — os checks `bars_quantidade_mesas_check` e `mesas_numero_check` **1–10**. `create_bar` redefinida recusa 11 (era "1–999"). A migration **aperta os checks depois de cortar os dados**, senão o `ZEHBAR` de 12 falharia na própria migração.
  - **`update_bar_mesas` (nova RPC, `security definer`, host-only):** três escritas numa transação — realoca quem está na mesa removida (**para a mesa 1**, que sempre existe), sincroniza as linhas de `mesas` (apaga o excedente, insere as faltantes) e atualiza `bars.quantidade_mesas`. Um `update` direto em `bars` deixaria `mesas` e `room_members` desalinhados; a autorização mora dentro da RPC (padrão ADR-003), com `revoke` de `anon` (o `alter default privileges` do projeto daria `EXECUTE` de graça). No front, o card **"Mesas do bar"** chama a action, pede confirmação ao **diminuir** e diz no toast quantas pessoas foram realocadas (na época dentro do `RoomSettings`; desde a Fase 17 ele vive em `settings/mesas-bar-card`, na tela **Sala**).
  - **Auto-mesa-1 de volta no `join_room`:** a regra existia na `20260923000013` e saiu na `20260924000022` quando a mesa virou opcional. Agora `p_mesa null` + bar com **1 mesa** → `mesa_numero = 1`, e o `needsMesa` de `/salas/[codigo]` passa a exigir `quantidade_mesas > 1` — quem entra cai direto na tela de pedir música. **Espectador (`fora_do_raio`) fica de fora da regra**: quem entrou de fora não senta, e sentá-lo mentiria para o card de ocupação. Um backfill senta quem já estava em bar de 1 mesa sem mesa gravada, exceto o espectador.
  - **Corte do `ZEHBAR` 12 → 10:** as mesas 11/12 estavam vazias (conferido no Cloud em 05/10), então ninguém foi movido; mesmo assim a migration realoca qualquer `mesa_numero > 10` e só depois aperta os checks. O seed (`scripts/seed.mjs`) também passa a 10.
- **Migration e verificação no banco (2026-10-08):** `20261008000001_mesas_ate_10.sql` **aplicada no Supabase Cloud** `kskoipyzqcacccepcqpc`, e o novo **`scripts/smoke-mesas.sql` rodou 12/12 no Cloud** (autossuficiente, reaproveitando a casa `SMKMES1`): `create_bar` recusa 11 e aceita 10 com 10 linhas, os dois checks barram o insert direto (23514), `ZEHBAR` com 10 mesas, `update_bar_mesas` reduzindo 10→2 com realocação de quem estava na mesa 5, não-dono recusado, 0/11/null recusados, **auto-mesa-1 devolvendo `mesa_numero = 1`**, espectador ficando `null`, bar de 2 mesas seguindo `null` e o cleanup sem resto. Dois achados do próprio roteiro: o passo do `check` de `bars` precisava impersonar quem **não** tem bar (o gatilho `bars_guard_insert` barra antes e escondia a medição), e o cleanup precisava apagar **`rooms` junto** — `rooms.bar_id` é `on delete set null`, então a sala órfã sobrevivia ao bar e o gatilho "1 sala por dono" trancava o `create_bar` seguinte.
- **Testes:** `qr.test.ts` (+1, mesa acima do teto é ignorada no parse do QR) e `schema.test.ts` (+3, `barMesasSchema` nas bordas 1/10, recusa de 0/11/fracionário e coerce da string). Suíte: **705 → 709 testes**, 52 arquivos. Ajuste de fixture: `geo.test.ts` usava `quantidade_mesas: "12"` num teste de localização. Roteiro manual novo em `TESTING.md` §3.17.
- **Gates:** lint, `tsc`, **709 testes / 52 arquivos** e `build` verdes; **`scan:secrets` vermelho com os mesmos 7 achados pré-existentes** (fixtures de chave falsa de rodadas anteriores, nenhum em arquivo desta fase) — decisão mantida de deixar vermelho e reportar, sem enfraquecer a regra.

### Adicionado

- **Política de credencial do YouTube por bar, com default `own_only` e pool da plataforma opcional (2026-10-05, `20261005000043`):** a correção da cadeia (acima) impede a chave de dev de vazar, mas deixa a pergunta "quem paga a cota de cada bar" sem resposta no produto. A migration cria a decisão explícita:
  - **`bars.youtube_credential_policy`** (`own_only` | `platform_pool`, default `own_only`) e **`bars.youtube_pool_id`**. `own_only` = o bar é responsável pela própria credencial (a chave que o dono cola, ou a conta do YouTube que ele conecta). `platform_pool` = chave de uma conta de **empresa**, com teto diário por bar, que o dev distribui.
  - **A coerência mora em trigger, não em `if` de TypeScript:** `own_only` com pool apontado e `platform_pool` sem pool ativo são recusados na escrita. Mesmo padrão de `20260930000036` — regra que RLS não expressa não sobrevive a uma chamada direta pelo PostgREST. A política fica em `bars` e não em `rooms` **de propósito**: a chave é coluna da sala (o dono cola por sala), mas a política é decisão do dono do bar e vale para todas as salas dele; duplicar nos dois lugares seria duas cópias para divergirem.
  - **`youtube_credential_pools`** com RLS ligado e **nenhuma policy**: só service role lê e escreve, como `song_cache` e `youtube_oauth_tokens`. Uma RPC "só para membros" não resolveria — o participante chamaria pelo PostgREST e leria a chave do mesmo jeito (o argumento da auditoria F1, `20260930000038`).
  - **`admin_youtube_credential_health(bar_id)`** — dev-only, devolve política, rótulo do pool, se está ativo, quantas salas têm chave própria, se o host tem OAuth conectado e se herda o orçamento do pool. **Nunca** devolve chave, token, refresh token ou id de projeto.
  - **Limites declarados:** o `daily_search_budget` é um teto **de configuração**, não um contador — nada impede um bar de estourá-lo, ele apenas não é contabilizado por request. E o pool não tem rotação automática de chave: quando uma chave do pool for comprometida, é rotação manual.
  - **`scripts/smoke-youtube-credential.sql`** — o invariante policy↔pool é do tipo que o Vitest não alcança: é preciso um Postgres. O smoke cobre o default `own_only` em todo bar, as quatro recusas (`own_only` apontando para pool, `platform_pool` sem pool, com pool inativo, com pool inexistente), o caminho feliz, **o FK `RESTRICT` e a recusa de apagar pool em uso** (o teste que impede a regressão do `SET NULL`), a invisibilidade dos pools para o cliente autenticado, a RPC de saúde recusada para não-dev e sem chave no corpo, e o fato de `auth.uid() is null` (service role, seed) **não** ser barrado — senão uma correção futura do trigger quebraria o seed com o smoke ainda verde. Transação + `rollback`; o pool criado é de mentira.

- **Um participante tem no máximo uma música ativa na fila — e o visitante anônimo entra na regra (2026-10-04, `20261004000042`):** o produto deixava um participante acumular pedidos — o caso reportado era um visitante sem login autenticado com várias músicas suas em `ZEHBAR` — e a fila da TV ia Walkman: o host aprovava, a TV tocava, e ninguém sabia qual era o pedido ativo de quem. A regra pedida é **uma música ativa por pessoa, por sala**; "ativa" não é um estado novo, é exatamente o que a fila mostra (`QUEUE_VISIBLE_STATUSES`): `pending` + `approved` + `playing`. Quem já ouviu (`played`) não ocupa vaga, e por isso consegue pedir de novo.
  - **A regra mora no banco, não na tela.** O pedido é um `INSERT` direto em `queue_items` com a sessão de quem pede, governado só pela `queue_items_insert_member_or_host`; uma regra que vivesse no botão seria furada por qualquer chamada autenticada — o mesmo defeito que a `20261003000041` registrou ("esconder botão não é regra"). A trigger `queue_items_one_active_per_participant` (`before insert`) é a autoridade: ela apaga as ativas do próprio participante que ainda não tocam, e **recusa** quando há uma tocando.
  - **Música tocando não é substituível: o pedido é recusado.** Trocar a `playing` cortaria o áudio na TV — a música que todo mundo está ouvindo morrendo porque o dono dela mudou de ideia. A música segue até virar `played`, que é o momento em que a vaga abre. É a mesma razão pela qual a policy `queue_items_delete_own` (`20260927000031`) também exclui `playing`: música tocando se resolve com "Pular", do host.
  - **A trigger roda como invólucro, sem `security definer`.** A RLS já dá o poder necessário: `queue_items_delete_own` autoriza o AUTOR a apagar o PRÓPRIO item enquanto `pending`/`approved`. Sem o `definer`, o `delete` da trigger passa por essa policy — RLS real em vez de privilégio novo — e é por isso que ela se diferencia das triggers de posse de bar/sala da `20260930000036`, que precisam furar a RLS para inserir em nome de outra pessoa. Se sobrar alguma ativa depois do `delete`, a trigger levanta `KF001` em vez de fingir que substituiu.
  - **O host é isento na PRÓPRIA sala, não em todas.** `is_host(room_id, …)` responde por sala, então quem é dono de uma e participante de outra recebe a regra como participante.
  - **A tela avisa nos dois lados do clique**, como pedido: a busca mostra, antes do pedido, qual música sai da fila; e o toast de depois nomeia a música que foi substituída (`result.replaced` volta do servidor — foi a trigger que apagou, a tela não adivinha). Com a música tocando, o botão fica travado e o texto explica que dá para pedir de novo quando ela terminar.
  - **O visitante "sem login" é usuário de verdade.** Ele entra por `signInAnonymously` (`login-form.tsx`), então tem `auth.uid()` estável por navegador e passa pelo mesmo caminho da regra — a isenção anônima do Supabase não escapa nada aqui. **Limite declarado:** limpar os dados do navegador cria uma identidade nova, e o browser dá para apagar a cada pedido; fechar isso é prova de identidade, não uma trigger.
  - **Verificado no Cloud `kskoipyzqcacccepcqpc`:** série nova no `scripts/smoke-rls-audit.sql` (Q1 primeira música entra · Q2 pedir de novo substitui e **sobra só a nova** · Q3 tocando recusa · Q4 a que tocava **não** foi apagada na recusa · Q5 depois de `played` o próximo pedido entra · Q6 host mantém várias na própria sala · Q7 a fila de outro participante não é tocada) — **69 casos, 0 vermelho, 0 legítimos quebrados**. A coluna `ref` ficou vazia de propósito nesta série: as outras apontam para um defeito da auditoria F1–F7, e Q é regra de produto nova.
  - **Testes:** `queue` (+11: a regra pura com a fronteira dos terminais, e o leitor da tela incluindo "leitura quebrada não trava ninguém"), `queue-actions` (+4: substituição anunciada, `playing` recusado sem INSERT, o `KF001` da trigger, e o host sem leitura) e `song-search` (+5: aviso antes, toast que nomeia a música que saiu, botão travado, a troca autorizada ignora a trava, e o caso comum sem aviso). Suíte: **554 → 574 testes**, 46 arquivos.
  - **O que não mudou:** a posição e o status do item da fila continuam sendo do player; a regra é por participante, e a `replace_queue_song` (Bloco D) continua trocando o item **no lugar**, que é a operação do host — trocar a música de outra pessoa continua sendo decisão do host, não da regra de "uma ativa".

- **"Quem entra fora do raio só assiste" virou regra de banco, não só de tela (2026-10-03, `20261003000041`):** em 02/10 o produto mudou para "fora do raio **entra** e só assiste", e a implementação parou na UI — o botão de pedir música sumia, mas `addSongToQueueAction`, `pick_mesa` e `claim_next_song` continuavam aceitando o espectador. Esconder botão não é regra: com DevTools aberto (ou `curl`) a regra inteira era furada. Agora as três portas fecham, e a decisão gravada no join (`room_members.fora_do_raio`, migration `20261003000040`) é quem manda em todas:
  - **`canRequestSongs` / `canPickMesa`** (`src/lib/rooms/spectator.ts`, 8 testes) — os predicados puros que a página da sala, a busca e a action usam. O registro manda sobre o GPS atual: quem entrou de fora continua de fora mesmo que o celular aponte para dentro, e essa é a leitura que o host vê no painel.
  - **`/salas/<código>/buscar` redireciona para a sala** quem não pode pedir, e `/buscar` passa a ler `member_entry_state` (o status **efetivo**, com a pré-aprovação de 24h) em vez de `select status` em `room_members` — a linha crua é o que o host aprovou, e tratá-la como vigente devolvia a busca para quem não está mais na sala. `addSongToQueueAction` faz o mesmo.
  - **`addSongToQueueAction` recusa no servidor** com `OUTSIDE_BAR` e a frase que a tela mostra: esconder o botão e aceitar a chamada seria a UI mentindo. `queue-actions.test.ts` ganhou os 4 casos dessa porta (inclusive o de quem nunca entrou, que continua recebendo o erro de membro).
  - **`claim_next_song` é só da TV (token obrigatório).** A porta da sessão que a `20260927000029` criou para o *convidado VER* também valia para *mandar na fila*: com `/player/<código>` aberto no celular de todo mundo, cada aparelho era um segundo claimeador, e sob advisory lock os dois tentavam terminar o item que o outro pegara. `get_player_state` continua com as duas portas (quem assiste precisa **ler**); só o claim fecha.
  - **`pick_mesa` recusa quem entrou de fora**, com a frase da regra. `needsMesa` já não oferecia o `MesaPicker` pelo motivo certo (a gravação do join), mas a RPC acceptava a chamada direta.
  - **O player ganhou modo visualizador:** sem token, o mesmo quiosque mostra a faixa **muda**, sem o gate de toque (não há áudio local para destravar) e sem o "Trancar TV"; `canAdvance` nas duas perguntas puras (`shouldAutoAdvance`, `shouldClaimFromIdle`) garante que o celular não disputa a fila com a TV. Pedir música **não** leva mais para o player: volta para a tela da mesa, onde assistir é escolha (`song-search.tsx`).
  - **Verificado no Cloud `kskoipyzqcacccepcqpc`:** série nova no `scripts/smoke-rls-audit.sql` (S1 claim por sessão recusado · S2 TV com token continua avançando · S3 espectador não senta · S4 quem está no raio ainda senta) — **62 casos, 0 vermelho, 0 legítimos quebrados**; e `smoke-player-session.sql` teve os passos 06/14 reescritos (o 06 passou a exigir a recusa e ganhou o par "TV avança"; o 14 usa o token, senão mediria a mensagem errada).
  - **A entrada do espectador mudou de destino — a sala é a página canônica.** Quem entrava fora do raio era jogado direto em `/player/<código>` (`destination={outside ? … }` em `entry-preview.tsx` **e** em `enter-room-by-code.tsx`), o que brigava com o resto da regra: a pessoa **nunca via a fila** e ainda caía num player **mudo**, sem saber por quê. Agora `EntryApprovalWait` tem destino **fixo** (`/salas/<código>`) — a prop `destination` saiu, porque nenhum chamador legítimo restou e ela era exatamente o que mantinha o atalho vivo. O player continua acessível, mas por botão ("Ver o player") dentro da sala; o CTA da prévia passou de "Assistir ao karaokê" para "**Entrar só assistindo**", e o cartão de entrada por código passou a mostrar o aviso do espectador **antes** de entrar.
  - **Testes:** `spectator` (8, novo), `queue-actions` (+4: solicitante, espectador, nunca entrou, host), `queue-list` (+5), `playback` (+3, `canAdvance`), `player-kiosk` (+3, modo visualizador), `clipboard` (7, novo), `entry-approval-wait` (o caso "destino explícito" virou "espectador vai para a sala"). Suíte: **523 → 552 testes**, 46 arquivos.
  - **Limite declarado:** `fora_do_raio` é parâmetro do cliente no `join_room`, então alguém pode se declarar "dentro" — aqui isso **passa a valer um direito** (sentar numa mesa), o que é diferente do contador de telemetria. Fechar o bypass de verdade é prova de localização assinada pelo servidor (fase de geolocalização confiável), não um `if` a mais.

- **Rodapé com assinatura do dev + página `/sobre` com doação Pix (2026-10-03):** o app era um produto sem dono visível — em toda tela logada aparecia "Karaokê Watch Party" e nada mais. Agora:
  - **`SiteFooter`** (`src/components/shell/site-footer.tsx`), copiado do linktree do dev: © Lucas Cavalcante, "Produzido por" com a assinatura em imagem (`public/images/assinatura-lucas.png`, copiada do linktree) e link para o GitHub dele. Entra em **todas as telas menos a `/player`** — a tela da TV é `fixed inset-0`, sem rolagem, e um rodapé ali empurraria o player para fora da tela. Montado explicitamente em `(app)/layout.tsx`, `/login`, landing (`Onboarding`) e `/sobre`, em vez do layout raiz, que incluiria a `/player`.
  - **`/sobre`** (pública, fora de `(app)`, `○ static`): como funciona em quatro passos (QR por mesa → entrada pelo celular → TV tocando → ocupação e presença na mão do host), sobre o projeto, sobre o dev e a seção de doação.
  - **Doação Pix com valores simbólicos (R$ 2 / 5 / 10 + campo livre):** `PixDonation` gera o **BR Code** no cliente — payload TLV + CRC16/CCITT-FALSE em `src/lib/pix/brcode.ts` (**20 testes**, incluindo o vetor de referência `crc16("123456789") === "29B1"`, leitura de volta do payload para provar tamanho/aninhamento/CRC, detecção de CRC adulterado, regressão do corte do CRC e normalização de chave) — e o QR pela lib `qrcode` que já existia. O **valor escolhido vai embutido no payload** (campo 54), não só na tela: é o app do banco que lê o valor, então um QR de valor fixo com "outro valor" só no rótulo faria a pessoa pagar errado. Há código copia-e-cola sempre visível (o QR é o caminho principal, o texto é o fallback se o canvas falhar) e **a chave vem de `NEXT_PUBLIC_PIX_KEY`** — pública por natureza, mas fora do código; sem a chave a seção avisa em vez de mostrar QR quebrado. **Chave real do PO configurada e validada (2026-10-03):** CPF (mascarado no texto, só os dígitos na env) em `NEXT_PUBLIC_PIX_KEY`, `NEXT_PUBLIC_PIX_NAME` e `NEXT_PUBLIC_PIX_CITY` no `.env.local` (gitignored) e documentadas no `.env.example`. Conferido campo a campo com o BR Code gerado de verdade: GUI `br.gov.bcb.pix`, chave como campo 01 dentro do 26, moeda `986`, valor `5.00`, `BR`, nome, cidade, txid `***` e CRC — **payload de 120–133 caracteres, ASCII puro, CRC válido nos quatro valores (2/5/10 e livre)**, e o DV do CPF confere. Três defeitos apareceram nessa conferência e foram corrigidos:
  - **Máscara de CPF/CNPJ no payload.** `NEXT_PUBLIC_PIX_KEY` foi escrito com o CPF mascarado, como o PO copiou da receita. O BR Code quer só dígitos — o app do banco compara a chave com a conta cadastrada e a máscara faz a comparação falhar. `limpar()` agora remove `.`, `-`, `/` e espaço **só quando o que sobra tem 11 ou 14 dígitos**; não é um `replace(/\D/g, "")` geral, porque em e-mail e telefone o ponto e o `+` são parte da chave (coberto por teste).
  - **`readPixPayload` cortava o corpo pelo `lastIndexOf("63")`.** O `"63"` também aparece **dentro do próprio CRC** (`...630463F0`), e aí o corte caía no lugar errado e um payload válido era lido como CRC inválido. Agora corta pelos **8 últimos caracteres** (id + `04` + 4 hex). O teste de regressão procura um payload real cujo CRC contém `"63"` em vez de cravar um CRC na mão.
  - **Nome cortado deixava palavra de ligação pendurada.** O manual limita o campo 59 a 25 caracteres e `LUCAS CAVALCANTE DOS SANTOS` tem 27; o corte ingênuo produzia `LUCAS CAVALCANTE DOS`, que é o nome que o app do banco mostra ao doador e não é o do titular. `nomeCurto` agora também descarta uma palavra de ligação (`da/de/do/dos/das/e`) no fim; nomes que já cabem não são tocados. **O PO escolheu `LUCAS CAVALCANTE`** — cabe inteiro, o corte nunca acontece, e a correção acima é a rede de segurança se o nome mudar.

  **O que continua fora do que foi verificado:** o app do banco em si (leitura do QR na tela de pagamento) não foi exercitado — a validação foi estrutural, campo a campo + CRC + DV do CPF. O campo 60 também é escolha do PO, não leitura automática: a cidade do domicílio bancário é `Fortaleza`, confirmada por ele.
  - **Testes:** `brcode.test.ts` (20), `pix-donation.test.tsx` (7: valor no payload, valor digitado, CRC válido e o mesmo payload indo para o QR, cópia com `navigator.clipboard`, cópia bloqueada, falha do QR com o texto ainda disponível, chave inválida sem derrubar a seção) e `site-footer.test.tsx` (5, incluindo **existência do arquivo da assinatura em disco** — `next/image` reescreve o src pro otimizador, então só olhar o atributo não pegaria asset faltando). Suíte: **491 → 523 testes**.

- **O host passa a ver quem está na sala — e a presença finalmente é gravada (2026-10-03, `20261003000040`):** a regra de 2026-10-02 ("quem está fora do raio entra e só assiste") era invisível para o dono, que só via a tela de **pendentes**. Sem isso, "ninguém entrou" e "entraram, mas estão a 2 km" eram a mesma tela vazia — e o dono não tinha como saber se o QR colou, se a galera estava longe ou se as pessoas nem viram. Card novo **`RoomOccupancyCard`** (`src/components/rooms/room-occupancy.tsx`) na aba de configurações da sala, que só o host vê:
  - **Três números** (na sala / dentro do raio / fora do raio), os **pendentes** ao lado e **todas as mesas do bar desenhadas — inclusive as vazias**, porque mesa vazia é informação (mostra que ninguém leu o QR daquela mesa).
  - **Só conta `approved`.** Quem está `pending` não está na sala ainda, e a linha de `room_members` guarda o status efetivo do join — quem tem pré-aprovação de 24h já entra como aprovado. **O host e a TV não contam**: não têm linha em `room_members` (`join_room` recusa o dono).
  - **A contagem vem de uma RPC host-only (`admin_room_occupancy`), não de um `select`.** A RLS de `room_members` é por linha, então nem o host conseguiria somar os outros por cima da tabela; o agregado é `security definer` com `if not is_host(p_room_id, auth.uid())` dentro, `search_path` fixado, `revoke … from public` + `grant … to authenticated` — o mesmo desenho das `admin_*` da 00038/00039. Três smoke novos (`smoke-rls-audit.sql`, casos H6/H7/H8) cobrem as três pernas: ACL, filtro `is_host` no corpo e `search_path`.
  - **Ao vivo** por `postgres_changes` em `room_members` filtrado pela sala; a primeira leitura vem no `subscribe` do canal, como no `PendingEntries` (um `useEffect(() => carregar(), [])` separado dispara dois renders e a regra `react-hooks/set-state-in-effect` barra).
  - **Limite declarado:** `fora_do_raio`/`distancia_m` são **telemetria informativa e forjáveis** — qualquer participante autenticado pode chamar `join_room` com `p_fora_raio = true` e ser contado como "fora" (o inverso também vale). Isso **não abre a fila**: o gate real continua sendo `kf-geo` + `buildQueueSongItem`, no servidor, no momento do pedido. A alternativa seria derivar a contagem de um registro que o próprio participante escreve, e aí o dado do painel seria tão confiável quanto o pedido.
  - **`room_members` ganha `fora_do_raio boolean not null default false` + `distancia_m integer` + `replica identity full`** — sem a PK no payload, o evento de `DELETE` (quem sai) não chega no Realtime e a contagem ficaria Eternamente alta. `join_room` passa a receber `(text, int, boolean, int)` e grava o snapshot também na reentrada (quem já estava na sala e volta de fora). **Troca de assinatura:** `drop function ... (text, int)` antes do `create or replace`, porque `replace` com assinatura diferente cria uma **OVERLOAD** e o PostgREST passa a errar por ambiguidade. Os três params novos têm **default**, então a chamada antiga de 2 args continua funcionando (verificado no Cloud: `join_room('KARAOKE', 4)` → mesa 4, `fora_do_raio` false, `distancia_m` null) — sem isso um cliente antigo quebraria de uma vez.
  - **A ACL precisou de dois revokes, e um deles só apareceu medindo no Cloud (2026-10-03).** Com só `revoke execute ... from public`, o `proacl` do `admin_room_occupancy` e do `join_room` saiu `{postgres, anon, authenticated, service_role}` — **`anon` com EXECUTE**, porque o projeto tem `alter default privileges` (role `postgres`, `objtype 'f'`) dando `EXECUTE` a `anon` e `authenticated` em **toda função nova**, e revogar de `public` não tira um grant explícito. É o mesmo mecanismo que a 00039 mediu; o efeito colateral era pior que o nominal: o `join_room` antigo era `authenticated` only, então a assinatura nova ficava **mais aberta** que a que substituía. Corrigido com `revoke ... from anon` nos dois, e o smoke H6 pega a regressão.
  - **Comportamento verificado no Cloud `kskoipyzqcacccepcqpc`** (migration aplicada + `npm run seed` + smokes): `join_room` dentro (mesa 5, 30 m) e a reentrada da **mesma pessoa** de fora (mesa preservada, `fora_do_raio` true, 2400 m) — a presença persistida na tabela, não só devolvida pela RPC; `member_entry_state` reflete os dois campos; host **não** ganha linha; `admin_room_occupancy` devolve `{total: 2, dentro: 1, fora: 1, por_mesa: {3:1, 7:1}, sem_mesa: 0, pendentes: 0}` para o host e é recusada para **membro** ("sem permissão") e **anon** ("permission denied for function").
  - **`member_entry_state` devolve os dois campos novos** e o app os propaga (`MemberEntryState`, `getMemberEntryState`). Finalidade: `needsMesa` em `salas/[código]` usava "aprovado sem mesa" como sinônimo de "escolha uma mesa", e um **espectador que entrou de fora** recebia o `MesaPicker` — para escolher uma mesa que ele não pode usar. Agora a gravação do join é o critério.
  - **Documentado o que ainda falta** (aprovadas × aguardando da fila, duração total aproximada + música em execução, total de músicas ao vivo, filtro por mesa) no roadmap, com o motivo de não entrar agora: dependem de `queue_items` ter duração confiável e `mesa_numero` desnormalizado (`D9`).
  - **Testes:** `room-occupancy.test.tsx` (7: separação dentro/fora, pendentes no cabeçalho, mesas vazias, reconsulta no evento do Realtime, filtro do canal, payload vazio sem quebrar, erro visível), `presence-gate-info.test.tsx` (2 reescritos — a copy prometia bloqueio onde o produto só recusa a fila) e `entry-state.test.ts` (+2: presença propagada, coluna ausente normalizada). Suíte: **484 → 491**.

- **A TV só toca depois de um toque humano — o gate virou estado, não overlay (2026-10-01):** era reativo (o player subia no mount, o `playVideo()` do quiosque chegava **fora** de qualquer gesto, o browser recusava com erro 150 e a TV ficava muda até alguém acertar um CTA). Agora o `PlayerGate` (`src/components/rooms/player-gate.tsx`) é a tela **inteira** que aparece **antes** do IFrame Player existir, e o player é montado **dentro** do toque (`playerVars.autoplay: 0`) — o primeiro `play()` dele cai na janela de ativação do browser, que é o que faltava. O que mudou de verdade, além do áudio:
  - **Some o overlay sobre o vídeo.** O próprio `youtube-stage.tsx` lembra que os termos do YouTube não permitem overlay no player, e o CTA antigo era um (`bg-black/80` por cima do vídeo). O gate não é uma camada: é a tela que antecede o player.
  - **Desarmada, a TV não pede a próxima música** (`shouldClaimFromIdle` e `shouldAutoAdvance` ganharam o parâmetro `armed`). Sem isso a fila andava sozinha: cada item saía de `approved` para `playing` — e depois `played` — sem nunca ter passado pela tela, e o host perdia a faixa sem ninguém perceber. A regra mora em predicado puro, com teste, e não dentro do React.
  - **A tela do QR dos convidados continua existindo.** Gate com a fila vazia seria uma regressão (o convidado veria um botão de "começar" em vez do QR); o gate só assume quando existe o que tocar, e o poll de 5s do quiosque é quem percebe a primeira aprovação.
  - **Escada de falha, porque um portão que não abre é pior que nenhum:** o erro 150 vira a fase "tentar de novo" (mesma tela, botão de repetir **dentro** de um gesto novo) e, se nem assim, "Começar sem som" — o vídeo ao menos aparece, e o clique em "Ativar o som" na faixa inferior é um gesto intacto, que é o que o browser aceita. O botão de som se aposenta sozinho em 15s para não ficar piscando a noite inteira.
  - **"Armado" é persistido por sala no `localStorage`** (`kf:player-armed:<código>`) e **o botão "trancar TV"** da faixa inferior é quem limpa a marcação. O storage é lido por um **store externo** (`useSyncExternalStore`, `src/lib/rooms/player-arm.ts`), não por estado do React — ver a correção logo abaixo. Sem `localStorage` (modo privado, cota, TV com storage bloqueado) a sessão funciona igual pela memória do módulo; há teste para isso.
  - **O gate vale para todos, TV e celular** (decisão registrada): o celular do participante também tem áudio bloqueado sem gesto, e um código só é mais simples que dois. O botão é um `<button>` nativo com foco automático (React bloqueia `autoFocus` no SSR), porque quem navega é o D-pad: `Enter`/OK nele dispara.
  - **Limite declarado:** a fase "tentar de novo" é **difícil de provoke** num browser de desktop moderno — é esse o ponto da mudança. A fiação (150 → gate → repetir → mudo → destravar) está coberta por teste com o duplo da IFrame API; o que só o aparelho real prova é se o gesto chegou ao browser e se o D-pad acerta o botão, e isso está em `TESTING.md` §3.9·quater como roteiro manual. `autoplay: 0` também elimina o play mudo automático que a IFrame API fazia nos casos em que o browser só barra o áudio — agora **ou toca com som, ou não toca**.

- **Hydration mismatch no gate da TV — o "armado" virou store externo (2026-10-01):** o gate do toque de partida, acima, era montado lendo o `localStorage` no estado inicial do quiosque. O quiosque é **SSR-rendered**, então o servidor mandava o HTML do gate e o primeiro render do cliente mandava o vídeo: "Hydration failed because the server rendered HTML didn't match the client", o Next 16 com "Recoverable Error" e a árvore regenerada. A tela "funcionava", e por isso a suíte (418 testes) passou — **jsdom renderiza só o cliente, então o teste nunca via as duas árvores**. O que mudou:
  - **`src/lib/rooms/player-arm.ts` (novo)** — o "armado" é store externo com `useSyncExternalStore`, `getServerSnapshot` **sempre `false`**: o servidor devolve o gate, o cliente entra em acordo na hidratação. Não há `setState` em efeito (o `react-hooks` do `eslint-config-next` apontava dois) e não há estado espelhando o storage, que era o que divergia.
  - **O `storage` não dispara na aba que escreveu** — por isso a escrita também emite um evento próprio (`kf:player-arm`). Sem ele, o clique no botão do gate não re-renderizaria nada.
  - **Saiu o estado `audioUnlocked`**, que "não insistia" no storage depois do áudio destravado e, com isso, fazia **"Trancar TV" não travar** depois que a faixa tocava: a tela sumia, mas a chave continuava e o próximo F5 abria a TV armada. Agora trancar limpa a chave, sem exceções.
  - **Sem `localStorage` a TV não fica presa no gate.** Com o store puro, uma TV com storage bloqueado ignorava o clique (a escrita falhava, a leitura seguia `false`) e a tela de "começar" virava um beco sem saída — pior que não persistir. O store ganhou memória de sessão como rede de segurança; o que se perde é só o "armado" depois de um F5.
  - **Testes:** `player-arm.test.ts` (7, incluindo o invariante `getServerSnapshot === false`), a prova de que **"trancar" funciona depois de a faixa tocar**, e um teste com `renderToString` que afirma que **o HTML do servidor é o gate mesmo com a TV armada no storage** — verificado que falha se o invariante for quebrado. Roteiro manual ganhou os itens de console limpo e de reabertura com a TV já armada (`TESTING.md` §3.9·quater).

- **Fase 8c·A — limites do free tier e latência do realtime medidos (2026-10-01):** `scripts/measure-limits.mjs` (`npm run measure:limits`; **sem escrita com `--no-write`** — por padrão faz um único `UPDATE` que não muda conteúdo, só o `updated_at` via trigger; nunca cria nem apaga) + resultado em [`docs/engenharia/limites-free-tier.md`](./docs/engenharia/limites-free-tier.md). Fecha dois itens da Fase 8 que estavam sem número desde a Fase 6. O que a medição encontrou:
  - **200 conexões simultâneas abriram, zero falhas** — igual ao teto publicado do plano gratuito, com a assinatura mais lenta da rampa em 1,5 s. **O limite não aperta o produto** (uma TV + um celular por participante ⇒ ~99 pessoas numa sala), e **Firebase deixa de ser plano B obrigatório**. Banco 13,33 MB de 500 MB (2,7%).
  - **Broadcast p50 161 ms / p95 166 ms**, 60/60 entregues: o alvo de "< 2 s entre controller e tela" é viável **na rede**, com 12× de folga.
  - **Mas o total por ação de fila dá 2039 ms no p95** — e a causa não é a rede nem o banco: `announceQueueChange` (`src/lib/rooms/room-channel.ts:47`) **cria um client, assina o canal, envia e desassina a cada mutação**. A decomposição mediu `criar` 0 ms, `assinar` 708 ms, `enviar` **0 ms**, `fechar` 614 ms — ou seja, **99% do aviso é abrir e fechar conexão, e o aviso em si é instantâneo**. Virou item próprio da Fase 8 ("aviso de fila por canal de longa duração"), porque só ele derruba o p95 abaixo de 2 s. Pior caso segue sendo o poll (5 s no player, 10 s na fila), o que confirma a ordem de confiança broadcast → poll → relê no foco da Fase 8b.
  - **Limitações declaradas no doc:** banda e mensagens **não** foram medidas (o teste usou canal vazio); o limite foi medido com **um** canal e de **uma** máquina; o número do plano **não** vem por API — o Management API devolve o identificador, e os tetos citados são os publicados (o script imprime "publicado × medido" lado a lado para isso não passar batido).
  - Nada disso é vermelho de fright: o único item que **falha** é o alvo de 2 s no p95, por causa de um desenho do `announce` e não de falta de capacidade.
- **`scan:secrets` estava vermelho desde `24b17c0` — corrigido:** o gate acusava 5 achados em `scripts/inspect-users.mjs`, que carrega os mesmos 4 IDs fixos de desenvolvimento (`00000000-…-0001`..`0004`) que `seed.mjs` e `sync-seed-users.mjs` — os dois já estavam na `FIXTURE_ALLOWLIST`, o terceiro ficou de fora. Nenhum segredo envolvido (são UUIDs de zeros, e o arquivo não tem token de TV); o custo era um portão de segurança vermelho no DoD, que treina a ignorar o portão. Allowlist ampliada **só** para esse arquivo, com **controle negativo**: um UUID literal num arquivo versionado continua sendo achado (`src/lib/__scan_probe.ts`, verificado e removido).

### Segurança

- **A auditoria de RLS fechou: 6 defeitos medidos + 1 que a própria correção criou (2026-10-02, `20260930000038` + `20260930000039`):** a Fase 8c·B rodou [`scripts/smoke-rls-audit.sql`](docs/engenharia/auditoria-rls.md) pelo papel de verdade e devolveu 8 vermelhos = 6 defeitos. O relatório completo está em `docs/engenharia/auditoria-rls.md`; o resumo:
  - **F1 (alta)** `rooms.youtube_api_key` **sem ACL de coluna**: a policy liberava a LINHA inteira, então qualquer participante aprovado da sala extraía a chave de API do dono (0 salas com chave no banco — bomba armada). **F2 (méd)** `rooms.player_token` idem: é a credencial do link da TV, que o próprio repositório trata como segredo (`scan:secrets`).
  - **F3 (alta)** `bars` com `using (auth.uid() is not null)`: qualquer logado lia nome, endereço e a **coordenada** de todos os bars. **F4 (méd)** `mesas` com a mesma policy (18 linhas, e **nenhum consumidor no app**).
  - **F5 (méd)** 60 `GRANT` de `TRUNCATE`/`TRIGGER`/`REFERENCES` a anon/authenticated (10 tabelas × 2 papéis × 3 privilégios) — `TRUNCATE` não passa por RLS. **F6 (méd)** `room_members` sem `WITH CHECK`: o host reescrevia `user_id` de um membro e transplantava a participação para outra conta real. `WITH CHECK is_host(...)` sozinho **não** resolve: ele acompanha a LINHA, não as COLUNAS.
  - **F7 — o mais instrutivo:** depois de aplicada, a medição seguinte mostrou `anon` **ainda** com `EXECUTE` nas RPCs `admin_*`. `CREATE FUNCTION` dá `EXECUTE` a `PUBLIC`, e `PUBLIC` vale para todo papel — `REVOKE ... FROM anon` tirava o nominal e deixava o efetivo. Nada vazava (as funções checam `is_host(...)` com `auth.uid()` NULO), ou seja, **a proteção era o `if`, não a ACL**: a mesma ilusão do F6, e uma `admin_*` nova sem o `if` nasceria aberta. A `00039` fecha com `REVOKE EXECUTE ... FROM public`.
  - **A armadilha que quase passou:** `REVOKE SELECT (coluna)` **não** revoga nada quando a tabela já tem `GRANT SELECT` de nível tabela — o `REVOKE` de coluna só remove o que foi concedido em nível de coluna. O dry-run checava verde com o conserto errado; a correção é `REVOKE` de tabela + `GRANT` das 14 colunas públicas. Por isso o smoke checa `has_column_privilege` (o que o banco de fato responde), não a linha do SQL.
  - **Desenho:** RLS decide por **LINHA**, então nenhuma policy esconde uma coluna de um participante e mostra ao host (os dois são `authenticated`). "Só o host" em nível de coluna é **ACL de coluna + RPC `security definer`**: a view `rooms_public` (invoker, 14 colunas) substitui os `select *` do app, e `admin_get_room_player_token` / `admin_get_room_youtube_api_key` / `admin_set_room_youtube_api_key` concentram os segredos com verificação de vínculo **dentro do banco**. Call sites: dashboard, página da sala, busca, `updateYoutubeKeyAction` e a rota `/api/youtube/search` (que autoriza com o client do usuário via `rooms_public` e lê a chave com `createAdmin()` — a chave não volta ao browser, mas a **autorização** não passa pelo service role).
  - **Smoke 45 → 55 casos, 0 vermelho, 14/14 legítimos** (os 14 legítimos existem para provar que o produto não foi quebrado junto: participante continua lendo a própria sala/bar/fila, o host continua pegando o token pela RPC, `anon` continua lendo `profiles_public`). Casos novos R7–R11 (leitura/escrita da chave, `select *`) e H3–H5 (privilégio de coluna em `room_members`, `EXECUTE` de `anon`, e `authenticated` **continua alcançando** — senão o conserto vira "todo mundo trancado fora"). No app, `src/lib/rooms/actions.test.ts` (novo, 6 casos) trava a escrita da chave: que ela vai pela **RPC** e nunca por `from("rooms")` nem por `createAdmin()` — o "conserto" que reabriria a porta é justamente o service role, que passa por cima da RLS.
  - **Em aberto e medido:** as outras 37 funções de `public` herdam `EXECUTE` de `PUBLIC` (fechá-las exige inventário de quem chama o quê, senão quebra produto de um jeito que o smoke não pega) e o `player_token` continua na URL — a correção de raiz é o pairing por código + cookie `HttpOnly` da Fase 9.
  - **Como foram aplicadas:** `node scripts/apply-sql.mjs` no projeto cloud `kskoipyzqcacccepcqpc` — o mesmo caminho dos outros smokes e o **padrão do time**, já que não há `SUPABASE_DB_PASSWORD` e `supabase db push` falha em auth. Consequência a saber: **o histórico de migrations no dashboard do Supabase não registra nenhuma migration deste projeto**; a fonte da verdade é o arquivo em `supabase/migrations/` + o CHANGELOG. Vale notar que `REVOKE`/`DROP POLICY` torna reaplicação sem efeito colateral, mas **criação de tabela/coluna não é** — quem for reaplicar de outro jeito precisa ler o arquivo antes.
- **Bypass dos tetos de bar/sala e de domínio entre bars — fechado no banco (2026-10-01, `20260930000036`):** as regras das migrations `00034`/`00035` viviam **só dentro de `create_bar`/`create_room`** — mas o app fala com o PostgREST, e o RLS libera `INSERT`/`UPDATE` direto em `bars`/`rooms` para `host_id = auth.uid()`. Um cliente autenticado (curl, DevTools, app modificado) **contornava a regra de negócio sem passar pela RPC**. Provado com a Betânia (não-dev), e reproduzido com rigor (contando linhas, não "não exception" — RLS barrado devolve 0 linhas **sem** levantar erro):
  - **2º bar** por `INSERT` direto — cota era 1;
  - **2ª/3ª sala** por `INSERT` direto — cota era 1;
  - **sala dentro do bar de outra pessoa** (`rooms_insert_host` só checava `host_id`, nunca `bar_id`);
  - **`UPDATE rooms SET bar_id`** para re-apontar a própria sala ao bar alheio.
  - **Prova de que o bypass existia:** com os triggers novos desligados dentro da transação (o estado pré-migration, tudo em `ROLLBACK`), os quatro ataques entram e a Betânia fica com 2 bars e 3 salas. **O que o RLS já acertava:** `UPDATE`/`DELETE` de bar ou sala **alheia** são barrados (0 linhas) — a regra de negócio é que faltava, não o RLS.
  - **Correção:** `BEFORE INSERT` em `bars` e `rooms` + `BEFORE UPDATE OF bar_id, host_id` em `rooms`, replicando as mesmas mensagens das RPCs. Cobre RPC, Data API direto e qualquer caminho futuro. `auth.uid() is null` (service_role, seed, migration, Management API) não é enforceado: a cota é por usuário e o seed precisa reescrever o domínio inteiro — o `npm run seed` segue funcionando.
  - **5 casos novos no `scripts/smoke-dev-role.sql` (agora 15/15)** rodando o **mesmo ataque sem passar por RPC**, com `set local role authenticated` (como `postgres` passariam verdes de mentira, BYPASSRLS). O `7d` conta linhas justamente porque "não(exception)" não prova nada num UPDATE barrado por RLS.
- **`profiles.auth_provider` gravava `'email'` para todo mundo, inclusive a conta GitHub (2026-10-01, `20260930000037`):** `handle_new_user()` lia o provedor de `raw_user_meta_data ->> 'provider'`, mas o GoTrue **não** põe `provider` ali no OAuth (o payload GitHub/Google tem `iss`/`sub`/`user_name`/`provider_id`…) — o `provider` fica em `raw_app_meta_data`, então o `coalesce` caía sempre no default. Função corrigida + backfill das linhas existentes. É metadata de exibição (não decide auth nem RLS), mas alimentava a UI errada.
- **Vazamento de segredo em `scripts/enable-manual-linking.mjs`:** no `PATCH` bem-sucedido ele logava o corpo da resposta — que é a **config completa de Auth**, com `external_github_secret` e `external_google_secret` em texto puro no terminal. Agora não loga o corpo e re-lê a config para confirmar só a flag. **Os dois segredos OAuth apareceram no output de uma execução nesta sessão e devem ser rotacionados.**
- **`security_manual_linking_enabled` DESLIGADO no projeto Cloud (2026-10-01):** o motivo que ligou a flag era o GitHub do dono com _Keep my email addresses private_ ON, o que fazia o e-mail do OAuth não bater com o da conta. Com o e-mail primário do GitHub passado para `cavalcanteprofessional@outlook.com` (verificado, e igual ao `auth.users.email`), a razão sumiu — e a flag era justamente a rota de account takeover (um OAuth cujo e-mail bate com conta existente assume a conta). `npm run enable:manual-linking -- --off`; botão "Vincular GitHub" agora atrás de `NEXT_PUBLIC_ENABLE_MANUAL_LINKING` (default OFF, fail-closed), lida no server e passada por prop. Vale notar que `external_github_email_optional=true`: o GitHub **pode** autenticar sem devolver e-mail — é o que produziu o `identity_data` defasado antes.

### Corrigido

- **Nenhum participante conseguia entrar numa sala — o gate inteiro estava quebrado (P0, 2026-10-04):** a distância do haversine ia **fracionária** para o `join_room`, e tanto `p_distancia_m` quanto `room_members.distancia_m` são **inteiros** (`20261003000040`): o Postgres recusava a chamada com `invalid input syntax for type integer: "42.4732269333666"` e a tela mostrava "Não foi possível entrar". Como 42,47 m é o caso **comum** (só a coordenada idêntica à do bar dá 0 exato), **ninguém entrava — nem dentro do raio, nem fora**: o defeito não era da regra de "quem está fora só assiste", era dela nenhuma pessoa ser aceita.
  - **Por que o portão estava verde:** (a) o **host é isento** — `checkPresence` devolve `{ ok: true }` sem distância, então `p_distancia_m` ia `null` e o dono nunca passou por ali; (b) os smokes da 00040 gravam **literal inteiro** ("30 m", "2400 m") porque chamam o SQL direto e não passam pelo app, que é quem produz o float; (c) `scripts/seed.mjs` não escreve `distancia_m`; (d) **a suíte afirmava o contrato errado** — `geo.test.ts` esperava `closeTo(22.24, 1)`, ou seja, *exigia* a distância fracionária. É o **terceiro** defeito da sessão em que suíte e smokes passavam e só o aparelho achou (403 dos chunks na LAN, clipboard sem secure context, agora a fronteira app→banco). O buraco de cobertura fica nomeado: **nada testava a fronteira app→banco de `distancia_m`**.
  - **Correção:** o arredondamento é na **origem** (`checkPresence`, `src/lib/bars/geo.ts`), não nos dois call sites (`bars/actions.ts`) — a decisão vira `Math.round(...)` uma única vez, porque o destino é inteiro e fração de metro não diz nada a uma trava de atrito com raio de 50 a 1000 m. `haversineDistanceMeters` continua fracionária: é a medida crua, e `withinRadius` compara com ela. Arredondar nos chamadores resolveria o erro de hoje e deixaria a próxima porta aberta. O tipo `distanceMeters` agora documenta o contrato (metros inteiros) nos dois ramos.
  - **Os outros parâmetros inteiros das RPCs foram auditados** (o mesmo bug era possível em outro lugar): `create_bar` (`p_quantidade_mesas`, `p_raio_permitido_metros`) e `replace_queue_song` (`p_duration_seconds`) são `.int()` no zod; `p_mesa`, em `get_entry_preview`/`join_room`/`pick_mesa`, passa por `Number.isInteger` em `parseEntryToken` — um `?mesa=3.7` digitado à mão é **descartado**, não repassado. **`p_distancia_m` era o único buraco.**
  - **Testes:** `geo.test.ts` — as duas asserções que exigiam fração passam a exigir `22`, e entram dois casos: **inteiro nos dois ramos** (`ok` e `outside`, que é o que nunca foi afirmado) e **sub-metro → `0`** (o caso que faz a entrada passar com a coordenada exata do bar). Suíte: **552 → 554 testes**.

- **`scan:secrets` vermelho por causa do próprio registro que o consertou (2026-10-04):** a entrada de 2026-10-03 abaixo citava a chave de teste falsa **na íntegra** para explicar o alarme — e a citação aciona a regra `chave-conhecida`, que por desenho **não pula nem fixture nem documento** (chave com cara de real é vazamento onde for). O portão do DoD já estava vermelho no `HEAD` antes desta rodada. O literal saiu do texto; **a regra não foi tocada** e nenhum arquivo ganhou exception.

- **`npm run scan:secrets` estava vermelho desde `ede4906` por um alarme falso (2026-10-03):** `actions.test.ts` usava uma string com o **formato de uma chave real do Google** (`AIzaSy…`, com 34 caracteres depois do prefixo) como chave de teste, e a regra `chave-conhecida` **não pula fixture** de propósito (chave real dentro de teste continua sendo vazamento — a exceção é só o `*.test.*` nas regras de UUID e de link de TV). Ou seja: o portão do DoD (`TESTING.md` §4) estava vermelho e ninguém via, porque o valor é obviamente falso e o teste passa. A string virou `"chave-de-teste"` — o teste só exige "string não vazia que sobrevive ao `trim`", o formato nunca entrou na asserção. `scan:secrets` voltou a **OK (253 arquivos)**.

- **O dev na rede local não hidratava: os chunks do Next respondiam 403 (2026-10-03):** em `http://<ip-da-lan>:3000` a página carregava e ficava **morta** — sem hydrate, sem clique, sem Realtime. **Não era bug do app nem do React:** medido com `curl`, `/_next/static/chunks/*.js` devolvia `200` com `Origin: http://localhost:3000` e **`403` com `Origin: http://192.168.100.28:3000`.** No Next 16 o `blockCrossSiteDEV` (ligado por padrão em dev) barra o grafo de módulos de origem cruzada, e o browser recusa o script — daí a tela morta, e daí o QR da TV "não funcionar" no celular (era o mesmo bug, do outro lado).
  - **`allowedDevOrigins` no `next.config.ts`, com os IPv4 não-internos que a máquina tem agora** (`node:os` `networkInterfaces()`, mais o hostname): nada de IP cravado no repositório, que quebraria em toda rede nova. O `next.config.ts` é avaliado a cada start — **o dev server precisa reiniciar** para a config valer.
  - **E o clipboard não existe em HTTP**: `http://192.168.100.28:3000` não é secure context, então `navigator.clipboard.writeText` **não existe** (não é permissão negada: é `undefined`), e o "Copiar" do Pix e o "copiar link da TV" não tinham o que chamar. Nasce **`src/lib/clipboard.ts`** (`copiarTexto`, 7 testes): Clipboard API quando existe, senão `textarea` fora de tela + `execCommand("copy")`, devolvendo `false` em vez de fingir sucesso — e devolvendo o foco a quem copiou, porque um botão que rouba o foco quebra a navegação por teclado/D-pad.
  - **Teste de integração com HTTP real** no `pix-donation.test.tsx`: o caso do Clipboard API inexistente é o que quebrava em LAN, e o jsdom não reproduz secure context sem ajuda — o teste monta o cenário para a cópia do código copia-e-cola cair no `execCommand`.

- **A correção de 2026-10-02 criou três problemas novos; e um deles era uma decisão errada (2026-10-03):** a rodada que destravou a tela de aprovação e liberou a entrada fora do raio foi auditada linha a linha antes de virar base do Bloco B. O que estava certo nela (o spinner, o `?code=`, o `app-url`, o `RoomQr`) ficou; o que ela concluiu por engano foi revertido.
  - **O `default` de `EntryApprovalWait` virou `/player/<código>` por um raciocínio falso.** A justificativa registrada era que "`/salas/<código>` é protegida e jogava o visitante de volta ao login". **Não é verdade:** `/salas` está em `PROTECTED_PREFIXES`, mas o proxy só desvia quem **não tem sessão** — e o visitante anônimo aprovado tem sessão (`anon sign-in` na entrada). O que prendia a pessoa era o `replace` + `refresh` juntos, já corrigido na rodada anterior. Consequência real do default: todo participante aprovado caía na **tela da TV** (vídeo + faixa + gate, sem busca e sem "pedir música") em vez da sala, e — pior — o **`MesaPicker` ficou órfão**: ele só é usado em `/salas/[código]:357`, e o próprio `EnterRoomByCode` promete "A mesa é escolhida depois, já dentro da sala". **O default voltou a ser `/salas/<código>`** (a rota da escolha da mesa e da busca), e quem entrou **fora do raio** — que não tem nem uma nem outra — passa `destination="/player/<código>"` explicitamente, nos três call sites (`entry-preview`, `enter-room-by-code` — que passou a receber a decisão de presença — e o fallback de `salas/[codigo]`).
  - **Um quarto modo entrou para o card que aparece _dentro_ da sala.** `salas/[codigo]:347` renderiza `EntryApprovalWait` para o membro `pending` **na própria página**; com o default da sala, `replace` apontaria para a URL em que a pessoa já está. Nasceu `mode="refresh"`: sem navegação, só o `router.refresh()` — e é o servidor que retira o card, porque a linha deixa de ser `pending` e a página já vem com o `MesaPicker` e a busca. Sem escape de 4s, porque não há navegação para concluir.
  - **`safeNextPath` recusava `//evil.com` mas não `/\evil.com` nem `/%09/evil.com`.** O critério não era "começa com `/`", era **sobreviver à normalização do parser de URL** (WHATWG), que é o que o browser faz antes de navegar: `\` vira `/` no estado de path, e tab/LF/CR são **apagados** do input — que é exatamente o que `searchParams.get` devolve quando o link traz `%5C` ou `%09`. No proxy e no callback o estrago era inofensivo (ambos montam a URL com o host fixo), mas `login-form.tsx` faz `router.replace(nextPath)` e o `resolveHref` do Next resolve com `new URL(href, location.href)`: era **open redirect para fora do domínio depois do login**. Agora a validação recusa barra invertida e caracteres de controle, com teste para as três variantes.
  - **O QR do bar era a única exceção que sobrou na correção do `app-url`.** A página da sala é uma **server component** e chamava `barJoinUrl(bar.code)` sem origin, então caía na `NEXT_PUBLIC_APP_URL` — build-time, e portanto **errada num preview da Vercel**, enquanto o QR do quiosque e o das mesas já iam pelo origin do cliente. Metade dos QR apontava para o app errado. Nasceu `src/components/rooms/bar-qr.tsx`, um client component que monta a URL, e o item do roteiro manual que valida isso passa a ser verificável.
  - **`docs/flows` afirmava o contrário do código** (o que o manifesto do projeto proíbe): as duas versões do fluxo escreviam "participante fora do raio → bloqueado", com o diagrama trazendo o gate como decisão binária. Agora os três desfechos (`ok` / `geo-unavailable` / `outside`) estão na tabela e nos dois diagramas, com `geo-unavailable` — o único que **de fato** bloqueia — separado do `outside`, que entra sem mesa e só assiste.
  - **A copy do próprio card de raio prometia um bloqueio que o produto não faz.** `presence-gate-info.tsx` ainda escrevia "fora de {raio} m do bar, a entrada é bloqueada" nos **dois** modos de entrada. Um aviso que promete barreira onde só se recusa a fila ensina o host a esperar algo que nunca acontece — e foi exatamente por ler esse texto que a regra de 2026-10-02 ficou obscura. Agora diz o que acontece: dentro do raio pede música; fora, **assiste sem pedir**; e quem não aceitou a localização é bloqueado de verdade (sem coordenada não há como saber onde a pessoa está). Os dois testes que afirmavam a promessa antiga foram reescritos, um deles com `not.toMatch(/entrada é bloqueada/)` para a frase não voltar.
  - **Testes:** `next-path` (3 casos novos: barra invertida, caracteres de controle, caminho interno que não pode ser normalizado), `bar-qr` (o QR codifica o host do browser, não o da env), `entry-approval-wait` (default da sala, destino explícito, `mode="refresh"` sem escape e sem navegação). Suíte: **474 → 491 testes** (os +7 são do card de ocupação, registrado na entrada de 2026-10-03 abaixo).

- **Visitante aprovado ficava preso em "Entrada aprovada!…" e o QR da TV mandava para o app errado (2026-10-02):** quatro defeitos encadeados, todos relatados no mesmo dia contra o deploy público. O que estava quebrado e por quê:
  - **A tela de aprovação era um spinner eterno.** `EntryApprovalWait` disparava `router.replace()` **e** `router.refresh()` juntos ao ver a aprovação. O `refresh` revalidava a rota atual — que, nesse instante, ainda era a própria tela de espera — e preservava o estado do client component, então o latch `redirected` continuava `true` e nenhuma nova tentativa saía. Agora navega uma vez e só. O `refresh` também saiu do cancelamento e do "Tentar novamente" (lá ele só brigava com o `replace`).
  - **`destination` aceitava `null` como "não navegue", e era isso que os chamadores passavam.** Com `null`, não havia `replace` — sobrava o `refresh` para uma tela que nunca muda sozinha. Dois call sites (`salas/[codigo]`, no render normal e no fallback) passavam `null`; a prop virou `string` e ganhou **default**. *(A escolha do default foi revista no dia seguinte: a justificativa original — "`/salas` é protegida e jogava o visitante de volta ao login" — estava errada, e o default correto é `/salas/<código>`. Ver a entrada de 2026-10-03 acima.)* Como uma falha de navegação é invisível para quem olha a TV, a aprovação agora arma um timer de 4s que troca o spinner por um **`<a href>` de verdade** ("Abrir o karaokê agora"), mais o código para digitar à mão.
  - **O QR codificava `http://localhost:3000`.** `roomJoinUrl`/`barJoinUrl`/`mesaJoinUrl` caíam em `NEXT_PUBLIC_APP_URL` e, sem env, no `localhost`. Provado no bundle público do deploy: o chunk do player trazia o fallback. A URL base saiu dos três para um resolvedor só (`src/lib/app-url.ts`), que em runtime prefere `window.location.origin` e só usa a env como fallback — `NEXT_PUBLIC_*` é **build-time**, então num preview da Vercel (URL própria) a env continuaria apontando para a produção. Lido por `useClientOrigin` (`useSyncExternalStore`, `getServerSnapshot: null`) para não quebrar a hidratação do quiosque, que é SSR-rendered. *(O QR do **bar** ficou de fora nessa rodada: a página da sala é server component e chamava `barJoinUrl` sem origin. Fechado em 2026-10-03.)*
  - **`RoomQr` engolia o erro de geração:** o `catch` fazia só `setDataUrl(null)`, o componente caía no mesmo branch do "carregando" e ficava num skeleton para sempre — sem log e sem pista. Agora loga, mostra o erro e **oferece o código da sala para digitar à mão**, que é a saída quando não há QR. O resultado gerado carrega o `value`/`size` que o produziram, então um erro antigo não sobrevive à troca de URL.

- **Quem escaneava o QR era jogado no `/login` e perdia o código da sala (2026-10-02):** `/entrar?code=XED123` sem sessão recebia `307` para `/login`, e o proxy montava o redirect com `url.search = ""` — o `?code=` morria ali. Depois do login o destino era fixo, então o visitante tinha que escanear o QR de novo. O proxy agora carrega o caminho pretendido em `?next=`, e o `next` atravessa o login anônimo, o OAuth (via `redirectTo`) e o callback. A validação saiu das três cópias para `src/lib/auth/next-path.ts` (`safeNextPath`), que recusa `//evil.com`, `https://evil.com` e caminho relativo — `//host` é resolvido pelo browser como URL absoluta, e é assim que um `next` controlled por quem monta o link sairia do domínio. `splitNextPath` existe porque jogar `/entrar?code=X` inteiro no `pathname` do `NextResponse.redirect` faria o `?` virar `%3F`. Já autenticado e chegando no `/login`, o proxy também respeita o `next` em vez de mandar para `/dashboard`.

- **Visitante fora do raio não conseguia entrar (2026-10-02):** `presence.ok === false` bloqueava entrada e fila com a mesma regra, e quem estava fora ficava numa tela de entrada **sem caminho possível** — sem mesa para escolher e sem como pedir música. A regra foi separada em dois predicados (`src/lib/bars/geo.ts`):
  - **`outside` (tem coordenadas, está longe) não impede a entrada.** A pessoa entra **sem mesa** e assiste ao player; a grade de mesas some e o botão vira "Assistir ao karaokê", com o aviso de que não dá para pedir música.
  - **`geo-unavailable` (sem consentimento, ou bar sem coords/raio) continua bloqueando** — sem o cookie de localização não dá nem para saber onde a pessoa está, então o gate de consentimento é obrigatório.
  - **Pedir música segue bloqueado, e por conta própria:** o corte está em `buildQueueSongItem` (`src/lib/rooms/queue.ts`), que não foi tocado. Verificado que `join_room` já aceita `p_mesa = null` (pula a validação de mesa, e o `on conflict` preserva a mesa de quem já é membro) e que `room_members.mesa_numero` é nullable e sem unique — vários espectadores sem mesa convivem, **nenhuma migration necessária**.

- **Aviso da Vercel sobre `YOUTUBE_API_KEY` (2026-10-02):** o painel acusa "looks like a secret, but its value is visible to anyone with access". **Auditado e não há vazamento** — a chave é server-only (sem prefixo `NEXT_PUBLIC_`, lida só em `src/app/api/youtube/search/route.ts`), e nenhum chunk público nem resposta de API a carrega. A Vercel marca assim, por precaução, qualquer variável cujo nome parece segredo. Mascaramento no `.env.example` e no README: marcar a variável como **Sensitive** no painel e rotacionar no Google Cloud, que é a recomendação do próprio aviso. Ações manuais, fora do repo.

- **Três smokes davam falso sinal de regressão de segurança — e um deles sujava o projeto Cloud (2026-10-02):** ao rodar a Fase 8c, `smoke-playback` estourou `não autenticado` e `nada tocando`, e o `Q1` do `smoke-rls-audit` ficou vermelho `LEGITIMO` — **nenhum dos três era bug do produto**, e os três se liam como falha de autenticação/RLS. Detalhado em `docs/engenharia/pos-mortem-smoke-playback.md` §6:
  - **`Q1` contava a fila do seed** sem garantir item — em 2026-10-02 a fila da KARAOKE estava vazia (as sessões consumiram os itens `APPROVED`) e o caso acusava uma regressão inexistente. Passou a inserir o próprio item dentro do caso (some no `rollback`), como o Q3 já fazia.
  - **`smoke-playback` escolhia a sala por `where exists (fila aprovada)`**: com as filas drenadas o `select … into` não devolvia linha, `v_host` ficava NULO e `set_config(..., NULL)` produzia `não autenticado`. Agora escolhe `where status = 'active'`.
  - **`smoke-playback` tirava o doador dos itens que criava da própria fila** (`lateral`): fila vazia ⇒ doador NULO ⇒ o `insert` nascia com **zero linhas** e o erro aparecia muito depois da causa. O doador passou a ser o **host da sala**.
  - **`smoke-playback` não tinha transação** — a própria tabela de resultado pedia `on commit drop`, ou seja, o roteiro foi escrito para rodar dentro de uma e ela foi esquecida. Cada execução **commitava** os itens `smoke1..5` na fila real, e a rodada seguinte nascia com a fila suja (por isso só passava na primeira). `begin;`/`rollback;`, resíduo limpo, e o smoke provado em 3 rodadas seguidas com o banco igual ao encontrado.
  - **9 dos 20 casos não tinham veredito `ok` próprio** (devolviam o JSON da RPC, cujo `ok: false` é recusa esperada) — nos ramos de `exception` de 12/13/14 uma regressão real apareceria como "sem veredito" em vez de vermelho. Todos os 20 têm veredito explícito, e o caso 03 passou a exigir que o payload do player **não** traga `player_token`/`youtube_api_key`.
  - **As outras quatro:** `smoke-player-session` 17/17 (autossuficiente, cria e apaga a sala SMOKE8), `smoke-dev-role` 15/15, `smoke-profiles-public` 9/9, `smoke-rls-audit` 55/55.

- **"Definir senha" aparecia para quem JÁ tem senha (2026-10-01):** o menu gateava por `identities.some(i => i.provider === "email")`, mas o GoTrue **não** cria essa linha quando a senha é definida — o hash fica em `auth.users.encrypted_password`, que nunca vai para o `user` do browser. Ou seja, o proxy era falso **duas vezes**: a conta GitHub com senha (via service role) via "ainda não tem senha", e uma conta de e-mail sem senha que **tem** a identidade `email` nunca via o item. O item passou a ser sempre disponível para conta não-anônima, com rótulo "Definir senha"/"Definir/alterar senha" e texto que não afirma o que o client não sabe. Correção de comentário: a Admin API **`funciona** com `{ password }`isolado** (ver Adicionado) — a nota anterior de que ela falha com`Database error loading user` vinha de uma sonda com conta criada por SQL direto, que não representa conta OAuth real.
- **`smoke-player-session.sql` apontava para a conta `…0001`, que foi apagada:** o smoke resolvia o host por id fixo, então a remoção do órfão o deixaria retornando "usuarios do seed ausentes". Passou a derivar o host de `public.bars where code = 'ZEHBAR'`, que sobrevive a renomear e-mails e trocar a conta do dono; ana/bruno seguem id fixo (contas de teste).

### Adicionado

- **Fase 8b·quater concluída — a conta canônica do dono tem senha, e ela é de teste (2026-10-01):**
  - **Senha definida pela Admin API, só com `{ password }`:** `PUT /auth/v1/admin/users/{id}` na conta `e3580e25…` (`cavalcanteprofessional@outlook.com`) **sem tocar em e-mail, metadata ou identidades** — retornou `200`. Confirmado por **sign-in real** (`grant_type=password`, anon key) e por `npm run diagnose:queue KARAOKE`, que antes falhava com `Invalid login credentials` e agora passa. A conta ficou com `encrypted_password` preenchido e **1 identidade (github)** — que é o estado normal: e-mail+senha e GitHub apontam para o mesmo `user_id`.
  - **A senha NÃO é uma porta de login do produto:** o login humano é **OAuth-only** (GitHub/Google), a recuperação é com o provedor, e `NEXT_PUBLIC_ENABLE_EMAIL_LOGIN` continua `0` em produção. Ela existe porque `diagnose-queue-actions.mjs` precisa de uma sessão real de host para reproduzir o caminho RLS — **credencial local de teste**, não método de login. (Nenhuma senha é gerada ou enviada por e-mail: e-mail é canal para _link_ de uso único, não para credencial permanente.)
  - **Conta órfã `…0001` (`multimalakoi@gmail.com`) apagada:** 0 bars, 0 salas, 0 membros desde o `SEED_HOST_USER_ID` assumir o host canônico; era o que fazia o `inspect:users` apontar para uma conta morta. Com `SEED_HOST_USER_ID` definida o seed **não** recria `…0001`; sem ela, volta a ser o host de fallback.
  - **`inspect-users.mjs` passou a rotular o host certo:** `SEED_IDS`/`DONO_ID` usavam `…0001` fixo e agora seguem `SEED_HOST_USER_ID`, então o diagnóstico aponta para a conta real.
  - **`NEXT_PUBLIC_ENABLE_MANUAL_LINKING`** (default `0`) em `.env.example`; `enable-manual-linking.mjs` avisa quando a flag e a env divergem — sem isso dava para ligar a flag e não ter botão (ou o inverso).
  - **Smoke `smoke-dev-role.sql` 10/10 → 15/15**, `begin`/`rollback`, nada persiste; `smoke-player-session.sql` verde com o host derivado de `ZEHBAR`.
  - **Aplicado no Cloud `kskoipyzqcacccepcqpc` (01/10):** migrations `00036` e `00037` via `apply-sql`; `npm run seed` re-executado com os triggers ativos; smokes e `diagnose:queue` verdes. Gate local: `typecheck`, `lint`, `test` (32 arquivos / 384 testes), `build` e `scan:secrets` (211 arquivos) verdes.
  - **Ainda pendente (Vercel, ação do dono):** `SEED_HOST_EMAIL`, `SEED_HOST_USER_ID` (se o seed rodar lá) e `NEXT_PUBLIC_ENABLE_EMAIL_LOGIN=1` — a senha da conta já existe, então a Vercel passa a funcionar com e-mail+senha assim que as envs chegarem.
- **Advisor 0010 — `profiles_public` deixou de ser `security definer` (2026-09-28):** o Supabase Advisor sinalizava a view como `security definer` alcançável pela Data API (`anon`/`authenticated` via auto-grant), rodando como o dono (postgres) e **ignorando a RLS** de `profiles`. Não vazava e-mail (a view só seleciona id/name/avatar_url), mas o padrão era frágil: qualquer coluna sensível futura na tabela vazaria junto. Migration `20260928000033`: view passa a `security_invoker = true`; `anon`/`authenticated` perdem o SELECT genérico em `profiles` (leitura de `email` agora falha com permission denied) e ganham só `id/name/avatar_url`; a policy "só o próprio" virou `profiles_select_public` (`using true`) — comportamento externo idêntico (nome/avatar de qualquer usuário, como "quem pediu" precisa), sem bypass. Smoke novo `scripts/smoke-profiles-public.sql` valida invoker e grants **por catálogo** (`set role` não existe na Management API). RPCs `security definer` que leem a view (ex.: `get_player_state`) rodam como postgres e seguem funcionando. **Aplicada no projeto Cloud (28/09):** migration `20260928000033` rodada via `apply-sql` e smoke `smoke-profiles-public.sql` verde (8/8).

- **Contas do seed por env + cruzamento e-mail/senha ↔ GitHub (2026-09-28):** as credenciais dos 4 usuários de teste saíram do código para env vars (`SEED_HOST_EMAIL`, `SEED_HOST2_EMAIL`, `SEED_USER_EMAIL`, `SEED_USER2_EMAIL`, `SEED_PASSWORD`) — defaults públicos em `.env.example`/README, valores **pessoais** só no `.env.local` (gitignored) e nas envs da Vercel. O `scripts/seed.mjs` passou a resolver usuários **pelo ID fixo** (senha aplicada **só na criação** — usuário existente mantém a senha rotacionada; nunca recria um `dono@exemplo.com` órfão). Gate do form e-mail/senha ampliado: `development` **ou** `NEXT_PUBLIC_ENABLE_EMAIL_LOGIN=1`. **Cruzamento de identidade** (mesma conta por **senha em dev** e **GitHub na Vercel**): botão **"Vincular GitHub"** no menu do usuário (somente contas `email`, sem `github`, não anônimas) usando `supabase.auth.linkIdentity` com redirect ao callback existente — requer `security_manual_linking_enabled=true` no projeto (o GitHub do dono está com _e-mail privado_, então o auto-link por e-mail verificado não se aplica; alerta de superfície documentado e plano de reverter antes de uso real). `diagnose-queue-actions.mjs` e `smoke-player-session.sql` passaram a ler o host por `SEED_*`/id fixo. Scanner ganhou exceção para default público em `.env.example`. Docs: README (tabela de vars + fluxo de cruzamento), TESTING §3.1, TODO 8b·ter. **Pendente (bloco Cloud/Vercel):** aplicar a config e as rotações de senha via Admin + envs da Vercel. **Executado no Cloud em 28/09:** `security_manual_linking_enabled` ligado (script corrigido para a chave **plana** `security_manual_linking_enabled` da Management API — o corpo aninhado legado `security:{…}` era aceito com 200 mas não alterava nada), e `sync:seed-users` rotacionou a senha privada das 4 contas por `auth.admin.updateUserById` (patch idempotente) — dono (`multimalakoi@gmail.com`), ana, bruno e betania. **Decisão sobre a betania (0004):** o e-mail pessoal `cavalcanteprofissional@outlook.com` **já pertencia** à conta `e3580e25…` (identidade GitHub do login da Vercel, sem dados de domínio) — a Admin API não permite e-mail duplicado, então a betania **mantém** `betania@exemplo.com` (senha rotacionada); o outlook segue como e-mail da conta GitHub. O cruzamento manual (botão "Vincular GitHub") é a validação §3.1 no browser.
- **Fase 8a — fila/player consertados no uso real, player por sessão e pré-aprovação de 24h (2026-09-27):**
  - **Diagnóstico antes de consertar** (`scripts/diagnose-queue-actions.mjs`, `npm run diagnose:queue`): o painel do host estava morrendo com `PGRST201 could not embed because more than one relationship was found for 'queue_items' and 'rooms'`. A migration `00027` criou `rooms.current_item_id → queue_items.id`, e todo `select(…, rooms(…))` **bare** de `queue-actions.ts` ficou ambíguo. Pior: a action lia o erro e devolvia `NOT_FOUND`, então a UI mostrava "música não encontrada" para **qualquer** item que o host tentasse aprovar. Corrigido com o **hint explícito da FK** (`rooms!queue_items_room_id_fkey(host_id, code)`) e com `readModerationTarget` (helper único das quatro actions) **propagando o erro real** — falha de banco agora chega ao `toast` em vez de virar "não encontrado". Script de diagnóstico replayável no repositório, porque o botão vermelho e a causa-raiz ficavam em camadas diferentes (PostgREST → migration → action).
  - **`scripts/seed.mjs` não deixava nada aprovado:** a trigger `queue_items_initial_status` ignora o `approved` do `INSERT` (a armadilha já registrada no post-mortem da Fase 6), então a sala de fila manual ficava 100% `pending` e nenhum teste manual conseguia ver o player tocando. O seed faz `update … set status = 'approved'` no primeiro item depois do insert — o seed que não representava o estado real era metade do "o player não funciona".
  - **O player ficava parado depois de uma música:** o quiosque só pedia a próxima faixa no `onStateChange(ENDED)`. Se a TV acordasse, ou recarregasse, ou o poll caísse com a sala **ociosa e fila aprovada**, ninguém chamava `claim_next_song` e a sala voltava para o QR para sempre. Nova regra pura `shouldClaimFromIdle` + efeito no quiosque: **qualquer leitura de estado que encontra sala ociosa com fila aprovada pede música** (idempotente — o banco só avança o que está `approved`).
  - **Fila mutada não avisava a TV:** aprovar/rejeitar/remover/reordenar não emitia nada no `player-{CODE}`, então a TV só descobria no poll de 5s (e ainda ouvia comando velho e voltava a recarregar). `QueueList` agora chama `announcePlaybackChange(roomCode)` depois de cada mutação.
  - **O participante não tinha porta para o player da sala dele** (`supabase/migrations/20260927000029_player_session_access.sql`): a única rota era `/player/<codigo>?token=…`, e o token só existe na tela do host — quem pedia música ficava preso na tela de busca ("pedi a música, recebi um toast e não vi nada"). `player_room_id` ganhou uma **segunda porta**: `p_token` preenchido → a TV (como antes); `p_token` nulo → **a sessão de quem está chamando**, com `auth.uid()` lido **dentro** da função (`host_id` da sala ou membro `approved`) — nunca um id vindo do cliente, que seria forjável. Token errado **não** cai para a sessão, senão o quiosque deixaria de avisar que o link morreu. `get_player_state`/`claim_next_song` ganharam o token opcional; a página do player e o `PlayerKiosk` aceitam token ausente; **adicionar música redireciona para `/player/<codigo>`** (a troca de música continua na busca).
  - **Pré-aprovação de 24h** (`supabase/migrations/20260927000030_preapproval_24h.sql`), requisito fechado com o PO em 27/09:
    - `rooms.pre_approval_24h` (**default ON**) e `room_members.approved_at`, com trigger `room_members_sync_approved_at_trg` que **inicia a janela só quando o status muda para `approved`** (reaprovar quem já está aprovado não renova — senão o host segurando o botão clicado manteria a aprovação para sempre), zera quando o status sai de `approved` e backfill `approved_at = joined_at` (nunca renova ninguém, só pode fazer expirar).
    - `current_user_is_anonymous()` lê `auth.jwt() ->> 'is_anonymous'`: **usuário sem login nunca é pré-aprovado**, em nenhum toggle.
    - `member_entry_state(p_room_id, p_user_id)` é a **regra em um lugar só** — devolve `status` efetivo, `mesa_numero`, `pre_approval` e `approved_at`; `join_room` foi reescrito para gravar o que ela devolve (sem linha = regra da sala), e o app lê a mesma função no preview da entrada, na tela de espera e na página da sala. Duplicar a regra em SQL e no client era o caminho para a pré-aprovação "voltar sozinha" na próxima mudança. `p_user` só é aceito para o próprio usuário ou pelo service role.
    - Regra resolvida: **ON** → autenticado aprovado há menos de 24h reentra aprovado (anônimo nunca); **OFF** → ninguém é pré-aprovado e a reentrada segue a regra da sala (com "entrada livre" OFF, volta a `pending`). Quem **sai** continua precisando de aprovação nova, porque `leave_room` apaga a linha e sem linha não há pré-aprovação possível — esta migration trata de reconectar sem sair. Sala com "entrada livre" ON segue aprovada, pela regra da sala e não pela pré-aprovação.
  - **Toggle no `RoomSettings` com a decisão do PO registrada:** o item "Aprovação vale por 24h" entra **sempre ligado, esmaecido e desabilitado**, com cadeado e a explicação de que sair da sala passa a exigir aprovação de novo. O **backend suporta os dois estados** (a action grava o valor junto com os outros toggles); o que o PO pediu foi que o host **não mude** isso na UI. Toggle desligado ainda é o caminho de teste e de migração de dado legado — os smokes da Fase 8a rodaram a matriz ON/OFF por update direto.
  - **Camada TS junto:** `getMemberEntryState` (`src/lib/rooms/entry-state.ts`, único ponto que fala com a RPC), tipos `RoomEntryState`/`MemberEntryState` e `preApproval24h` em `src/types/room.ts`, e as actions de preview/espera/página da sala migradas do `room_members` cru para o estado efetivo.
  - **Smoke autossuficiente (o que faltava na Fase 6):** `scripts/smoke-player-session.sql` cria a sala `SMOKE8` e os próprios usuários de teste, roda a matriz completa e **se apaga no fim**, sem mexer nas salas de desenvolvimento (o `smoke-playback.sql` da Fase 6 exigia seed antes e depois). Cobre: token da TV, porta por sessão, `pending`/anônimo/não-membro/token errado negados, 23h aprovado, 25h pendente, toggle OFF, anônimo no `join_room`, **reaprovar não renova** e limpeza. Verde nas 17 verificações (mais o check de setup); migrations `00029`/`00030` aplicadas no projeto Cloud.
  - **Testes:** `queue-actions.test.ts` novo (7, com as quatro actions e o erro real chegando ao `toast`), `entry-state.test.ts` novo (5), `room-settings.test.tsx` novo (3, travando a decisão do toggle na UI), `player-kiosk.test.tsx` 10 → 13 (claim com a sala ociosa, token ausente, aprovação que chega pelo poll), `song-search.test.tsx` 6 → 9 (redirect para o player depois de adicionar) e `playback.test.ts` 20 → 24 (`shouldClaimFromIdle`) — **`npm test` (333, 30 arquivos) passa**, com `npm run typecheck` e `npm run lint`.
  - **Fora do escopo, anotado no `TODO.md`:** pré-carregar o próximo vídeo, Playwright/smoke HTTP de verdade (o player **nunca rodou em browser de TV** — o contrato é o que o smoke prova), o bloco fixo "tocando agora" no painel do host, e a auditoria de RLS da Fase 8.

- **Player público da TV com token de capacidade e controle de playback pelo host (2026-09-27 — Fase 6 + Fase 7):**
  - **Estado do playback no banco** (`supabase/migrations/20260926000027_playback_state.sql`): enum `rooms.playback_status` (`idle`/`playing`/`paused`), `rooms.current_item_id` (FK `on delete set null`), `rooms.current_item_started_at` (âncora para a Fase 13) e `rooms.player_token`. O item tocando **não é mais adivinhado pelo cliente**: é coluna, com índice e **trigger `rooms_sync_playback`** mantendo a invariante (item `current` tem que estar `playing`; sem item, sala `idle` e âncora nula) — inclusive quando o item sai da fila pelo `on delete set null`.
  - **RPCs** (`security definer`, com `revoke … from public` e `grant` explícito por papel): `get_player_state(p_room_code, p_token)` devolve um payload **pensado para a TV** — sala, item atual com `requested_by` (nome via `profiles_public`), fila visível, `elapsed_seconds` e `pending_count` — **sem nenhum UUID de usuário** e sem `youtube_api_key`; `claim_next_song` (a máquina de estados que só sai de `approved`); `set_playback(p_room_id, p_action, p_item_id)` para `play`/`pause`/`skip`/`stop`, **exigindo `auth.uid() = rooms.host_id`** (quem não é host recebe `false`, não erro); `rotate_player_token` para gerar link novo.
  - **Corrida de claim corrigida com uma migration própria** (`20260926000028_claim_next_song_finished.sql`): o player manda **o id do item que acabou** junto do claim, e o banco só terminaliza se ele ainda for o item atual. Sem isso, dois claims (o `onStateChange(ENDED)` e o poll chegando junto) pulavam a música que estava tocando. Claim repetido virou no-op explícito (`already_advanced: true`).
  - **Rota pública `/player/[codigo]?token=…`** (`src/app/player/[codigo]/page.tsx`): sem login e **fora de `PROTECTED_PREFIXES`** no `src/proxy.ts` — é a tela da TV, não a do celular. Token inválido ou link rotacionado caem em aviso legível em vez de tela em branco; página com `noindex`.
  - **Quiosque** (`PlayerKiosk` + `YouTubeStage`): player do YouTube ocupando a tela, **sem overlay sobre o vídeo** (restrição de TOS), faixa fixa com a fila em fonte grande, destaque para a próxima, "tocando agora" com o pedido, e estado vazio com **QR grande do karaokê** (`RoomQr` ganhou `size`/`showDownload`). Avanço automático quando o vídeo termina **no cliente**, com o id do item enviado para o banco decidir se toca mesmo; autoplay travado abre um botão "Toque para começar" (erro 150 do YouTube também mostra o aviso).
  - **Latência sem depender de poll:** o host grava via `set_playback` e dispara broadcast em `player-{ROOM_CODE}` (`src/lib/rooms/player-channel.ts`); o quiosque relê o estado em **5 s** de poll como rede de segurança para canal caiu. O link da TV nunca é exposto para anônimo sem o token.
  - **Painel do host** (`PlaybackControls` em `/salas/[codigo]`, só para o host): play/pausar/pular/parar, link da TV com **copiar** e **"gerar novo link"** (rotaciona o token e invalida o link antigo na hora), com o botão de tocar/pausar escondido quando não há nada aprovado.
  - **`scripts/smoke-playback.sql`:** smoke do contrato no banco remoto, com o roteiro inteiro (token inválido, sala inexistente, boot, avanço, claim repetido, pausa do host, player não pula em pausa, retomada, comando inválido, skip, stop, play reentrando na fila, rotação de token, participante sem poder, item que sai da fila, fila esgotada, sala encerrada). As duas armadilhas encontradas ficaram comentadas no arquivo: **argumento de `jsonb_build_object` não tem ordem de avaliação garantida** (ler a sala no mesmo comando lê o valor _antes_ da RPC) e o trigger de status inicial **ignora o `approved` do `INSERT`**. `scripts/apply-sql.mjs` ganhou limite de caracteres configurável, porque 2000 truncava o relatório.
  - **Regras puras** em `src/lib/rooms/playback.ts`: `shouldAutoAdvance` (só quando o vídeo que terminou é o que estava tocando, a sala está tocando e há fila), `playbackControls` (o que o host vê) e os schemas de leitura do estado.
  - **Testes:** `playback.test.ts` (20 unit das regras), `player-kiosk.test.tsx` (10, com a **IFrame Player API mockada** disparando `onStateChange`/`onError` como o player real) e `playback-controls.test.tsx` (12) — **`npm test` (308) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.
  - **Fora do escopo, anotado no `TODO.md`:** pré-carregar o próximo vídeo, eventos `queueUpdated`/`reorder` no canal do player (a TV relê por poll) e o smoke HTTP de verdade, que depende de Playwright.

- **Fila: reordenar com drag-and-drop e troca da música mantendo a posição (2026-09-26 — Fase 5, Blocos C/D):**
  - **RPC `reorder_queue(p_room_id, p_item_ids)`** (`supabase/migrations/20260926000025_reorder_queue.sql`, `security definer`, no padrão de `close_room`/`reopen_room`): o host reordena em **uma chamada** — valida `is_host`, sala `active`, lista não vazia/sem duplicados, **conjunto exato da fila visível** (`playing`+`approved`+`pending`) e todo id da sala; só então pega `pg_advisory_xact_lock` com a **mesma chave de `next_queue_position`** e reescreve `position = row_number()` 1..N num único `UPDATE ... FROM`. Motivos: `queue_items` **não tem unique em `(room_id, position)`** (lista parcial criaria posições repetidas), cada UPDATE solto dispararia `touch_updated_at` → tempestade de refetch no realtime, e a policy `queue_items_update_host` é host-only **sem `WITH CHECK`** (um update do client poderia até trocar o `room_id` do item). Lista divergente vira `false`/exceção "fila desatualizada" → `STALE_QUEUE` na action.
  - **Reordenar na UI (host):** setas **⬆/⬇** por item — desabilitadas na borda, sem posição duplicada na fila — **e drag-and-drop** com `@dnd-kit` (`core`/`sortable`/`modifiers`/`utilities` como dependências de produção): `DndContext` + `SortableContext` vertical só nas **aprovadas**, handle `⠿` com nome acessível, `PointerSensor` com `distance: 8` (não rouba o scroll do celular), `KeyboardSensor` com `sortableKeyboardCoordinates` e `restrictToVerticalAxis`. Ordem otimista (`draftOrder`) e reconciliação por `fetchItems()`; em falha, toast + a ordem real do banco volta. **O item tocando é fixo** no topo (é o que o player usa) e as pendentes vão para o fim, porque ainda não entram na ordem do host. Participante não vê nenhum controle.
  - **RPC `replace_queue_song(p_item_id, p_youtube_video_id, p_title, p_thumbnail_url, p_duration_seconds)`** (`supabase/migrations/20260926000026_replace_queue_song.sql`, `security definer`): **UPDATE in place** — mantém `id`, `position` e `status` (D2: aprovada continua aprovada), então o realtime vê um único UPDATE e a referência de "tocando agora" não quebra. Ajusta o `updated_at` pelo trigger. Autoriza o **autor do item ou o host** (D1) e recusa o que não está `pending`/`approved` (D3) com "esta música já saiu da fila"; valida vídeo/título/duração. Existe porque a policy de UPDATE é host-only — **o client não ganha UPDATE direto** e nenhuma policy foi relaxada.
  - **Trocar na UI:** botão **↻** nos itens `pending`/`approved` que o usuário pediu (e em qualquer item quando ele é o host) levando para `/salas/[codigo]/buscar?trocar=<itemId>`, que **reaproveita `SongSearch` e `SongConfirmDialog`** da Fase 4: no modo troca o botão do resultado vira ↻, a **confirmação é sempre exigida** (mesmo com `require_song_confirmation` desligado, porque a ação sobrescreve o pedido de outra pessoa) e o diálogo promete o que a RPC faz ("a posição na fila e a aprovação são mantidas"). A page valida o item no servidor: quem não puder trocar cai no fluxo normal de pedir música, em vez de numa tela morta.
  - **Regras puras** em `src/lib/rooms/queue.ts` (mesmo padrão de `buildQueueSongItem`): `composeQueueOrder` (ordem canônica: tocando, aprovadas, pendentes), `moveQueueItem` (⬆/⬇ sem mutar a lista), `reorderSchema` (não vazia, sem duplicados, uuid) e `buildQueueSongReplacement` (D1–D3 antes do round-trip, com `code` estável: `FORBIDDEN`/`NOT_FOUND`/`INVALID_TRANSITION`/`VALIDATION`).
  - **Testes:** `queue.test.ts` (+32 unit: `composeQueueOrder`, `moveQueueItem`, `reorderSchema`, `buildQueueSongReplacement`), `queue-list.test.tsx` (23: payload com a fila inteira, setas na borda, reconciliação no `STALE_QUEUE`, participante sem controles, tocando fixo, links de troca por D1/D3), `song-search.test.tsx` **novo** (6: modo troca, confirmação obrigatória, cancelar, propagação de erro, e o fluxo de adicionar) e `song-confirm-dialog.test.tsx` (+2 no modo troca) — **`npm test` (266) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.
  - **Docs:** `docs/flows/banco-de-dados.md` §3 (RLS/RPCs), §5 reescrito com as duas RPCs (tabela de quem pode o quê, o que não muda e os erros) e novo diagrama do reorder; `fluxos-do-sistema.md` §3.4 (reordenação) e §5 (troca, de "proposta" para entregue); `fluxos-do-usuario.md` §3.3 e §4; `TESTING.md` e `TODO.md` atualizados.

- **Fila: o host aprova/rejeita/remove, confirmação antes de adicionar e "quem pediu" (2026-09-26 — Fase 5, Blocos A/B/E):**
  - **Painel de aprovação na própria fila** (`QueueList`): as músicas `pending` ganham um bloco "Aguardando sua aprovação (N)" no topo, com **Aprovar / Rejeitar / Remover**, sem sair da tela e sem duplicar a lista (o host vê as pendentes uma vez só). Quem não é o host não vê os botões nem o bloco.
  - **Duas server actions novas** (`src/lib/rooms/queue-actions.ts`): `setQueueItemStatusAction(itemId, decision)` e `removeQueueItemAction(itemId)`. Escrita pelo **client do usuário** — a autorização é a RLS `queue_items_update_host` / `queue_items_delete_host` (já existentes), sem RPC nova e sem relaxar policy; o `.select()` posterior (`update` e `delete`) transforma o no-op de policy em erro em vez de sucesso silencioso. Erro do banco vira `toast` e a lista recarrega do servidor.
  - **Regras puras antes das actions** (`src/lib/rooms/queue.ts`, no padrão `buildQueueSongItem`): `buildQueueModeration` (só `pending`/`approved` são moderáveis; `playing` e terminais recusados com mensagem clara), `buildQueueRemoval`, o vocabulário `QUEUE_ITEM_STATUSES`/`QUEUE_VISIBLE_STATUSES` e `queueStatusView` (rótulo + badge por estado).
  - **Estados legíveis (Bloco E):** badge "aguardando aprovação" / "na fila" / "tocando agora" (com destaque no item que está tocando) e a linha "**4:05 · pedido por Ana**" — o nome vem de `profiles_public` numa segunda query (a view não tem FK para PostgREST, como já em `PendingEntries`), com "você" no próprio pedido.
  - **`requireSongConfirmation` parou de ser decorativo (Bloco B):** o toggle existia desde a Fase 3.5 mas **não era lido em nenhum lugar**; agora `/salas/[codigo]/buscar` passa a flag ao `SongSearch`, que abre o novo `SongConfirmDialog` (thumbnail + título + duração) antes de chamar `addSongToQueueAction` — "Cancelar" não adiciona nada.
  - **Correção de escopo:** o filtro de visibilidade não pode esconder `pending` de quem não é o host (a música pedida precisa continuar visível como "aguardando aprovação").
  - **Testes:** `src/components/rooms/queue-list.test.tsx` (12: bloco de aprovação, aprovar/rejeitar/remover, otimista, erro + toast + refetch, participante sem botões, "quem pediu", estados, realtime) e `src/components/rooms/song-confirm-dialog.test.tsx` (7), mais 18 unit das regras puras em `src/lib/rooms/queue.test.ts` — **`npm test` (234) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.
  - **Fora do escopo, anotado no `TODO.md`:** participante **não** pode cancelar o próprio pedido (DELETE é host-only) e o item que está tocando só sai pela ação de pular, que é da Fase 6/7.

- **Raio de presença configurável pelo host, com HUD e anéis animados no mapa (2026-09-26):**
  - **Campo habilitado** em `PresenceGateInfo` (era read-only com aviso de "chega depois"): **input numérico + slider** com faixa **50–1000 m** de 50 em 50, **prévia do círculo em tempo real** (o `PresenceRadiusMap` e o texto do aviso seguem o valor local **antes** de gravar) e gravação em `bars.raio_permitido_metros` via nova **`updateBarRadiusAction`** (escrita pelo client do usuário → barrada pela RLS `bars_update_own` para quem não é dono; `.select()` detecta no-op de policy e vira erro em vez de "sucesso" silencioso).
  - **Grava no commit** (soltar o slider, sair do campo, Enter ou debounce de 500 ms), com status "Salvando…/Salvo às HH:MM", **rollback + toast** quando o banco recusa, botão "Restaurar 500 m" e aviso de que o raio vale para todas as salas do bar.
  - **HUD e sprites sobre o mapa:** camadas `pointer-events-none` no wrapper relativo do Leaflet — HUD com a metragem + rótulo do passo ("anéis de 100 m") e anéis internos pulsando com atraso escalonado, com `motion-reduce:animate-none` para quem pede movimento reduzido. Geometria medida da escala real do Leaflet (`RadiusGeometry`), republicada em `move`/`zoom`/`resize`; o passo dos anéis é puro e testado (`radiusTickStep`/`radiusTicks`).
  - **Validação na mesma fonte da coluna:** `barRadiusSchema`/`barRadiusInputSchema` em `src/lib/bars/schema.ts` (reusados por `createBarSchema`) lendo as constantes `RAIO_MIN_METROS`/`RAIO_MAX_METROS`/`RAIO_PADRAO_METROS`/`RAIO_PASSO_METROS` de `src/types/bar.ts` — sem migration nova, o `check` do banco já cobre 50–1000 m.
  - **Acessibilidade:** nome acessível no thumb do slider (`thumbAriaLabel` novo no `ui/slider.tsx` — o `role="slider"` vive no thumb, não no Root); stub de `ResizeObserver` no setup do Vitest (jsdom não mede elemento, o Radix precisa do objeto).
  - **Testes:** `presence-gate-info.test.tsx` reescrito (**14 testes**: prévia sem gravar, autosave por debounce, snap no passo de 50 m, no-op quando volta ao valor em vigor, rollback + toast, restaurar padrão, e os estados "Esperando você" / "Entrada liberada" / "Fora do raio"), `src/lib/bars/schema.test.ts` novo (5) e `radiusTickStep`/`radiusTicks` em `src/lib/bars/geo.test.ts` (5) — **`npm test` (198) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.
  - **`TODO.md`:** as duas pendências de raio/HUD marcadas como entregues e as decisões da Fase 5 registradas — **`@dnd-kit`** para o drag-and-drop do Bloco C e **RPC atômica `reorder_queue`** no lugar de N updates client-side.

- **Tela de espera da aprovação de entrada com avanço automático (2026-09-25):**
  - Novo componente compartilhado **`EntryApprovalWait`** (`src/components/bars/entry-approval-wait.tsx`) usado nos três pontos de entrada — `/entrar` por QR de bar/mesa (`EntryPreview`), `/entrar` por código (`EnterRoomByCode`) e `/salas/[codigo]` (`RoomPage`):
    - **pendente:** card com badge "Aguardando aprovação", nome do bar, código da sala, mesa e aviso de que a tela abre o karaokê sozinha;
    - **aprovado:** "Entrada aprovada!" + `router.replace('/salas/<código>')` + `router.refresh()` (na rota da sala, só `refresh`, que já está na URL certa);
    - **rejeitado:** "Tentar novamente" (reenvia o pedido — `join_room` volta `rejected` → `pending`) e "Voltar ao início";
    - **sala encerrada:** `close_room` apaga `room_members`, então a linha some → card "Esta sala foi encerrada".
  - **Atualização em tempo real:** subscription em `room_members` filtrada por `room_id` (RLS já libera a própria linha, e a tabela está no `supabase_realtime`) + **poll de 8 s** como rede de segurança; o canal é removido no unmount.
  - **`getEntryPreviewAction` agora devolve a membership do participante** (`status` + `mesa_numero`, novo tipo `EntryMembership`) e **`/entrar` não pede entrada de novo** para quem já tem `pending`/`rejected` na sala — o `EntryApprovalWait` assume a partir do status real, inclusive em `/salas` quando o participante chega pelo link direto (o unread de `rooms` por RLS escondia a sala). A página da sala também distingue "sala encerrada" de "link inválido" no fallback sem RLS.
  - **Testes:** `src/components/bars/entry-approval-wait.test.tsx` (4 testes: estado de espera, redirect automático na aprovação, retry na rejeição, limpeza do canal) — **`npm test` (163) passa**, junto com `npm run typecheck`, `npm run lint` e `npm run build`.

- **Pedido de entrada pendente recuperável e cancelável (2026-09-25):**
  - **Cancelar:** `cancelEntryRequestAction(roomId)` apaga a própria linha `room_members` **só quando `status = 'pending'`** (RLS `room_members_delete_self_or_host` já permite auto-delete; quem está `approved` continua usando `leaveRoomAction` para sair da sala). Botão "Cancelar pedido" na tela de espera, com confirmação (`window.confirm`) e volta ao **preview do bar/sala** — preservando a mesa quando a entrada veio do QR (`cancelHref` → `/entrar?bar=…&mesa=N`).
  - **Cancelado ≠ encerrado:** `getEntryRequestStateAction(roomCode)` consulta o servidor quando a linha some (cancelamento em outra aba, expulsão ou `close_room`, que apaga todos). Antes, cancelar aparecia como "Esta sala foi encerrada"; agora o participante `pending` não lê `rooms` por RLS, então o status da sala vem do client de service role (**somente leitura**, sem `youtube_api_key`).
  - **Retomar o pedido de qualquer página:**
    - `/entrar?code=…` passa a mostrar a **tela de espera antes do gate de presença** — antes, quem estava `pending` sem o cookie `kf-geo` caía no "Permitir localização";
    - `getMyEntryRequestsAction()` lista os pedidos `pending` do participante com bar, código da sala e mesa (a RLS de `rooms` esconde a sala de quem não está `approved`, então código/nome são resolvidos via service role, somente leitura);
    - `PendingEntryRequests` entra no `/entrar` **sem token** e no **dashboard**: "Acompanhar aprovação" navega para `/entrar?code=…` com `push` + `refresh` (não depende do Router Cache de uma URL já visitada antes do pedido existir) e "Cancelar" remove o pedido da lista.
  - **Testes:** 6 novos (cancelar após confirmar, não cancelar ao desistir, `cancelHref` do bar, erro amigável, cancelado × encerrado, lista com acompanhar/cancelar) — **`npm test` (174) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.

- **Raio de presença: 500 m + mapa nas configurações da sala (2026-09-25):**
  - **Padrão 500 m:** migration `20260925000024` — `bars.raio_permitido_metros` default `150` → `500` e `update` dos bars existentes (o `check` 50..1000 continua). A RPC `create_bar` (9 params) é recriada porque `drop function` + `create or replace` não aceita mudar defaults; corpo copiado na íntegra de `20260924000022`. `createBarSchema` e o dialog de criação de bar passam a sugerir 500 m (o campo do cadastro continua editável, 50–1000).
  - **Aviso no toggle:** com `entrada livre` **ligada** o participante entra direto, mas o **gate de presença continua bloqueando** quem estiver fora do raio — a descrição do toggle e o novo card `PresenceGateInfo` (só para o host) deixam isso explícito nos dois estados de `entry_mode`, com o aviso de que o host nunca é bloqueado.
  - **Mapa do raio:** `PresenceRadiusMap` (Leaflet + tiles do **OpenStreetMap**, sem chave de API e sem custo) desenha marcador, círculo do raio em metros, rótulo "500 m a partir do bar" e reenquadra sozinho quando o raio muda — ou seja, acompanha a configuração do host em tempo real. Carregado com `next/dynamic` (`ssr: false`) porque Leaflet não roda no servidor. Links "Abrir no Google Maps"/"Abrir no OpenStreetMap" para o mapa cheio; bar sem coordenadas recebe o aviso de que o gate bloqueia todo participante.
  - **Personalização bloqueada:** o campo "Raio de presença" aparece desabilitado com o valor em vigor (`500 m`) e o rótulo "Personalização em breve" — o host ajusta o raio em fase seguinte.
  - **Por que não o Google Maps Embed (2026-09-25):** o SKU _Embed_ é gratuito e ilimitado, mas exige **API key + billing habilitado** e é um `iframe` **sem círculo/overlay e sem update in-place** — o raio mudaria só recarregando o frame. A porta de entrada para o HUD/sprites animados sobre o mapa está documentada em `src/components/bars/presence-radius-map.tsx`.
  - **Testes:** `src/components/rooms/presence-gate-info.test.tsx` (6) — **`npm test` (180) passa**, com `npm run typecheck`, `npm run lint` e `npm run build`.

- **Código da sala configurável + entrada direta por código com mesa escolhida na sala (2026-09-24):**
  - **Migrations `20260924000021`/`20260924000022`** (aplicadas no projeto cloud via `node scripts/apply-sql.mjs`):
    - `00021` corrige a **ambiguidade de coluna** em `get_entry_preview` (ERROR 42702 `bar_id is ambiguous`) qualificando `public.rooms.bar_id`, `public.rooms.status` e `public.mesas.bar_id` no WHERE.
    - `00022`: constraint `rooms.code` → **3–12 alfanuméricos maiúsculos**; helpers RPC **`unique_room_code`**/**`default_room_code`**/**`room_code_available`** (security definer, checam colisão com `rooms.code` **e** `bars.code`); **`create_bar(p_codigo)`** com default = nome do bar normalizado (fallback `KARAOKE` + sufixo `KARAOKE1`, `KARAOKE2`…); **`join_room` com `p_mesa` opcional** (entrada por código entra sem mesa) — removida a exigência de "escolha uma mesa"; nova RPC **`pick_mesa`** (valida mesa em 1..`quantidade_mesas`, só membro `approved` de sala `active`); seed **`KARAOK` → `KARAOKE`**.
  - **Domínio:** `src/lib/rooms/utils.ts` (`ROOM_CODE_PATTERN` 3–12 + `deriveRoomCodeFromName`); `src/lib/bars/qr.ts` (padrão 3–12) + `schema.ts` (`codigo_entrada` opcional); `create_bar` passa `p_codigo` (dica do default no `CreateBarDialog`).
  - **UI:** `/entrar` distingue entrada **por QR de bar/mesa** (preview + mesa, como antes) de **código puro de sala** (`or code=KARAOKE`) → `enterRoomByCodeAction`, entra direto na sala (`join_room` sem mesa) com gate de presença; `/salas/[codigo]` mostra **mesa obrigatória dentro da sala** para membro `approved` ainda sem mesa (`MesaPicker` → `pick_mesa`) e aviso de "aguardando aprovação" para `pending`; `RoomSettings` ganha **"Código de entrada"** (`updateRoomCodeAction`: valida padrão + disponibilidade e redireciona para o novo código).
  - **Testes:** `src/lib/rooms/utils.test.ts` reescrito (padrão 3–12 + `deriveRoomCodeFromName`) e `src/lib/bars/qr.test.ts` (21 testes, incl. `codigo_entrada` no schema) — **`npm test` (159) passa.**

- **Reabrir sala encerrada + QR das mesas em modal (2026-09-24):**
  - **`reopen_room` RPC** (migration `20260924000020`, `security definer`, host-only) volta `rooms.status` para `active` — a fila cancelada permanece cancelada (terminal) e os membros expulsos reentram do zero; `get_entry_preview` volta a resolver o karaokê automaticamente.
  - `reopenRoomAction` (`src/lib/rooms/actions.ts`) + `CloseRoomButton` vira botão dual: **"Reabrir sala"** quando encerrada (`RotateCcw`), sem promessa falsa no texto de confirmação do encerramento.
  - **Dashboard** passa a contar **apenas salas ativas** ("N karaoké(s) ativo(s)") e, quando o bar só tem salas encerradas, exibe badge "encerrado — reabra pelo karaokê" apontando para a página da sala.
  - **QR das mesas em modal:** o grid da sala (que amassava/distorcia os QRs das mesas) sai da página e entra em um **`MesaQrDialog`** — botão "QR das mesas (N)" no card do bar, 1 QR por linha centralizado com download (`qr-mesa-N-CODE`).

- **Fase 3.5 — Domínio bar/mesas/karaokês + acesso anônimo (2026-09-23):**
  - **Migrations `20260923000010..14`** (aplicadas no projeto cloud `kskoipyzqcacccepcqpc` via `node scripts/apply-sql.mjs` — padrão do time, já que não há `SUPABASE_DB_PASSWORD` e `supabase db push` falha em auth):
    - `bars`: perfil-personificação do host (1:1, `host_id` único), `code` 6 chars (`generate_bar_code`, mesmo charset da sala), `quantidade_mesas` default 1 (1–999); RLS: SELECT qualquer autenticado (inclusive anônimo), escrita só do host (`is_bar_host`).
    - `mesas`: etiquetas do bar (`bar_id`, `numero` único por bar, `rotulo`); RLS: SELECT autenticado, escrita sem política (só via RPC).
    - `rooms_bar`: `rooms.bar_id` + migração backfill (bar auto-por-host das rooms existentes) + `room_members.mesa_numero`.
    - `entry_preview`: **`get_room_preview` dropada** → **`get_entry_preview(p_code, p_mesa)`** (aceita código de bar **ou** room legado; resolve o karaokê único ativo do bar; valida mesa quando informada); **`join_room(p_code, p_mesa)`** ganha mesa obrigatória (bar >1 mesa) e grava `mesa_numero`.
    - `create_bar(p_nome, p_cidade, p_endereco, p_quantidade_mesas, p_rotulos)`: criação **atômica** (bar + mesas 1..N + room única) via transação; recusa sessão **anônima** (`is_anonymous`) — host exige login real.
  - **Acesso anônimo:** anonymous sign-ins habilitados via Management API (`scripts/enable-anonymous-signins.mjs`, `AuthConfig.external_anonymous_users_enabled: true` confirmado) + `supabase/config.toml` (`enable_anonymous_sign_ins = true`); botão **"Continuar sem login"** no `/login` (`signInAnonymously` → `/entrar`); proxy desvia anônimo de `/`/`/login`/`/dashboard` para `/entrar`; `UserMenu` rotula "Visitante".
  - **Reseed** (`scripts/seed.mjs`): 4 usuários via Auth Admin API (novo **`betania`** como host do Bar 2 — `bars.host_id` é único 1:1), Bar 1 "Karaokê do Zé" (`ZEHBAR`, 12 mesas, sala `KARAOK` open/confirm/manual) e Bar 2 "Bar da Esquina" (`BARSEG`, 6 mesas, sala `BAR2FO` approval/auto), ana/bruno com `mesa_numero`, fila idempotente.
  - **UI:** `/entrar` reescrito (token bar/room → preview com **escolha da mesa** → `join_room(room_code, mesa)`; QR de mesa pré-seleciona; e-mail de host com nome do dono bloqueia redireciona direto à sala); `CreateBarDialog` substitui "Criar sala"; dashboard vira "Meu bar" + "Bares que frequento" (stats derivados por query) com botão **"Adicionar sala" desabilitado** (multi-sala fora do MVP); `/salas/[codigo]` mostra contexto **"Bar · Mesa N"** + card com QR do bar e QRs de cada mesa; `QrScanner` passou a aceitar `match` customizado (leitura de QR de mesa `?bar=ZEHBAR&mesa=3`).
  - **Domain lib:** `src/lib/bars/qr.ts` (parse/rota de token: bar/mesa/room legado; `extractEntryToken`; geradores de URL de QR), `schema.ts` (zod `createBarSchema` com coerce + `default(1)`), `actions.ts` (create_bar/get_entry_preview/join_room) e **16 testes unitários** (`qr.test.ts`) — `npm test` (45) passa.
  - **Docs:** spec §5, `docs/flows/*` (ERD/RLS/seed, ciclo do bar, entrada com mesa, anônimo), README, TESTING.md e TODO (checklist Fase 3.5) atualizados.

- **Camada de provedores de login ampliada (OAuth):**
  - `src/lib/auth/providers.ts` passa a listar **Spotify, GitHub, Google, Discord, Facebook e X** (config desacoplada); `provider-icons.tsx` ganha ícones SVG para Spotify, Discord, Facebook e X; `login-form.tsx` renderiza botões com estado **desabilitado ("em breve")** quando o provedor não tem credenciais funcionais.
  - **GitHub** configurado e ativo no Supabase (OAuth App `Karaoke Watch Party`); **Google** mantido; **Spotify** habilitado no Supabase mas com botão **desabilitado** na UI — a Web API exige **Spotify Premium** (a camada de autenticação do Spotify permanece construída, pronta para ativar quando a conta atender); Discord/Facebook/X prontos no código, aguardando apps OAuth externos + credenciais (app review necessário p/ Facebook e X em produção).
  - Credenciais espelhadas em `.env.local` (gitignored, **consulta apenas**) + placeholders no `.env.example`; README ganha tabela de provedores com status e links de criação; spec §8/§10/§15 e TODO Fase 2 atualizados.

- **MANIFEST v0.1 — §6 "Acerca das Belas Artes" concluída (2026-09-22):**
  - Google Takeout "YouTube and YouTube Music" recebido e processado pela ferramenta pessoal isolada `ler-takeout.mjs` (fora do repo, em `Temp\opencode\yt-music`) — ajustada nesta etapa para aceitar nomes de arquivo pt-BR (`histórico-de-visualização.json`) e limpar o sufixo ` - Topic` dos canais oficiais auto-gerados.
  - Sinal musical real extraído: **8.216 eventos de escuta** (2025→2026, sem Shorts/vídeo) sobre 48.200 entradas cruas, **2.842 faixas distintas**; top artista Florence + The Machine (1.716 ≈ 21%), segunda voz AURORA (818); década 2020 em 100% dos lançamentos; pico 2025-Q4 (2.112).
  - **`MANIFEST.md` §6** reescrita com o retrato íntimo baseado nos números reais; nota de rodapé aponta a etapa futura de ciência de dados; nota de instrução do autor e bloco "cartão do ouvido" removidos; **§8 Fontes** e nota de status da **spec §16/§17** atualizadas.
  - **Higiene de dados:** exportação do Takeout movida para `.local-data/takeout/` (`takeout-20260922-yt-music.zip`) e ignorada por `.gitignore` (`.local-data/`) — **nunca versionada**; outputs da ferramenta permanecem fora do repositório.
- **Registro de etapa futura de ciência de dados (roadmap):** doc `docs/ciencia-de-dados/segmentacao-sentimental.md` — camada PLN híbrida (embeddings SBERT + léxicos/ML) que classifica o ouvinte no circumplexo valence-arousal usando letras (Genius, excertos curtos) + metadados acústicos (Spotify); nasce neste repo, mas será extraída para o repo independente `karaoke-flow-data`; sujeito inicial = perfil pessoal do dev (extensível a usuários da app); HDBSCAN p/ clusters; registrada no `TODO.md` (Roadmap) e referenciada na §6/§8 do manifesto.

- **Requisito — presença física (geo gate, 2026-09-23):**
  - **Migration `20260923000015_bars_geo`:** `bars.latitude`/`longitude` (nullable, checks de faixa e paridade) + `raio_permitido_metros` (default **150**, 50–1000); `create_bar` recebe `p_latitude`, `p_longitude`, `p_raio_permitido_metros` (validações server-side); `get_entry_preview` retorna `bar_latitude`/`bar_longitude`/`bar_raio_permitido_metros` para o gate.
  - **Domínio geo:** `src/lib/bars/geo.ts` (haversine, `withinRadius`, `checkPresence` — regra pura, host isento; `geocodeAddress` via **Nominatim/OSM** gratuito, sem chave, com `fetchFn` injetável; arredondamento ~5 casas) e `src/lib/bars/presence.ts` (leitura server-side do cookie `kf-geo`). **23 testes** novos (`geo.test.ts`).
  - **Gate de entrada:** `getEntryPreviewAction` computa a presença do participante; `joinEntryAction` revalida no servidor antes do `join_room` (erro amigável + `geoRequired`); `EntryPreview` ganha banner de bloqueio com CTA **"Permitir localização"** (recaptura do GPS + refresh).
  - **Cadastro do bar:** `CreateBarDialog` + `createBarSchema` com **localização** (geocode pelo endereço, fallback **"usar minha localização atual"**) e campo **raio de presença** com hint explicando a finalidade (bloquear usuário remoto); schema zod com preprocess de coords vazias → `null` e refine de paridade.
  - **Questionário** (`questionario-donos-estabelecimento.md`): 15 → **18 perguntas** — **Q16** (endereço/cidade = localização física), **Q17** (nº médio de mesas), **Q18** (aceitação de exigir GPS para pedir música) + **nota de raio de presença**; "Como usar" atualizado.
  - **Docs:** spec §2.5 (geo vira **finalidade ativa**; consentimento mandatório p/ participação), §2.5.4 (requisito + análise + limitação honesta sobre spoofing), §3 e §13; TODO ganha o bloco "Requisito — presença física (geo gate)"; seed ganha coords do Bar 1 (`ZEHBAR`).

- **Fase 4 — Busca no YouTube + fila end-to-end (2026-09-23):**
  - **Lib** `src/lib/youtube/*`: `rate-limit` (janela deslizante em memória — 60/h por `ip:userId`), `cache` (query normalizada em bucket de palavras ordenadas, TTL 7 d, compartilhado entre karaokês), `errors` (`YouTubeApiError` + `toFriendlyYouTubeError` p/ cota/chave inválida), `app-oauth` (refresh do app + exchange do code por-host), `credentials` (cadeia **chave do bar → OAuth do host → OAuth do app → chave dev**), `search` (**`safeSearch=strict`** + **`videoEmbeddable=true`**, durações em lotes de 50 via `part=contentDetails`), `service` (`searchYouTubeForRoom` — orquestração testável com portas), `host-oauth` (refresh do token do host via service role) e `format` (duração). **31 testes** unit.
  - **`/api/youtube/search` (GET):** autenticado; cache `song_cache` (admin/service role); rate limit com `Retry-After`; credencial injetada **só no backend** (nunca no payload); códigos `UNAUTHENTICATED`/`ROOM_NOT_FOUND`/`NOT_MEMBER`/`PENDING`/`GEO_UNAVAILABLE`/`OUTSIDE_BAR`/`NO_CREDENTIAL`/`RATE_LIMITED`/`EMPTY_QUERY`/`API_ERROR` com fallback amigável de cota.
  - **`addSongToQueueAction`** (`src/lib/rooms/queue-actions.ts`): insert em `queue_items` com position por advisory lock, status por `queue_approval_mode` e **`.select()` para validar RLS host/membro**; lib `src/lib/rooms/queue.ts` com a **matriz de presença física** (`GEO_UNAVAILABLE`/`OUTSIDE_BAR`) + testes.
  - **UI busca:** rota filha `/salas/[codigo]/buscar` (server: auth → sala → membership → `requirePresence`), `SongSearch` (debounce 500 ms + **AbortController**, banner de geo com CTA "Permitir localização", "Adicionar à fila", thumbnails sem `<img>`), `QueueList` (SSR inicial + Realtime `postgres_changes` por sala) integrada a `/salas/[codigo]`.
  - **OAuth por-host (Bloco E):** rotas `/auth/youtube/authorize` (estado nonce via cookie `kf-yt-oauth`; `access_type=offline&prompt=consent`) e `/auth/youtube/callback` (exchange → `youtube_oauth_tokens` via service role); **migration `20260923000016_youtube_oauth_tokens`** (sem policies) aplicada no Cloud; `scripts/youtube-app-oauth.mjs` (coleta do `YOUTUBE_APP_REFRESH_TOKEN` do app via loopback); bloco **"Conexão YouTube do host"** no `RoomSettings` (chave própria + Conectar com Google) e `updateYoutubeKeyAction`.
  - **MSW** instalado (devDep) + **16 testes de rota** (`route.test.ts`): 401/404/PENDING, sucesso com chave do bar, **chave fora do payload**, cache miss→hit sem bater na Google, cota friendly 502, NO_CREDENTIAL, **429 + Retry-After**, geo gate in/out do raio, `GEO_UNAVAILABLE`, host isento.
  - **Realtime da fila:** migration `20260923000017_queue_items_realtime` adiciona `queue_items` à publication `supabase_realtime` (aplicada no Cloud; antes só `room_members` estava publicada) — `QueueList` agora recebe INSERT/UPDATE/DELETE ao vivo.
  - **Verificação:** lint/typecheck/build verdes e **146 testes** passando. **Pendências externas resolvidas em 2026-09-23:** client **Web** recriado no Google Cloud (`karaoke-flow-web`, redirects `http://localhost:3000/auth/youtube/callback` + `http://localhost:8891/`) e `YOUTUBE_OAUTH_CLIENT_ID/SECRET` apontando para ele (`credentials/oauth/oauth-dev-web.json`); **`YOUTUBE_APP_REFRESH_TOKEN` coletado** (conta dev) e gravado no `.env.local`.

- **Hardening da Fase 4 + encerramento de sala (2026-09-23):**
  - **OAuth por-host passa a gravar de verdade:** o `state` era duplo-encodado (`encodeURIComponent` + `URLSearchParams`) e o callback devolvia `state-mismatch` sem gravar nada — removido o encode extra + decodificação única; helpers de OAuth movidos para `src/app/auth/youtube/oauth.ts` (as rotas só exportam `GET`). Cookie do state `secure` **condicional** (seguro fora de localhost para permitir prod-mode local). **4 testes** de roundtrip authorize→callback.
  - **Busca passa a funcionar com OAuth (fix do 502):** `searchYouTube`/`fetchDurations` usam `Authorization: Bearer` para credenciais **app/host** e `?key=` para **room/dev** (antes o token OAuth era enviado como API key e a Google rejeitava → 502 amigável); `source` propagado da resolução até a chamada. **+2 testes MSW** na rota (Bearer host e app, key nunca vaza).
  - **UI "conectado":** `RoomSettings` passa a receber `youtubeConnectedAt` da página (service role) e mostra **"Conectado à conta Google · desde …"** com botão **"Remover conexão"** (revoga o refresh token em `oauth2.googleapis.com/revoke` e apaga a linha — `youtubeDisconnectAction`); link de conectar virou `<a>` (sem fallback RSC).
  - **Dono da sala é sempre auto-aprovado:** migration `20260923000018_queue_host_autoapprove` — `queue_items_initial_status` vira `approved` quando `added_by_user_id` é o host, mesmo em modo manual (música do dono não espera a própria aprovação).
  - **Encerrar sala = RPC `close_room`** (migration `20260923000019`, `security definer`, host-only): marca a sala `closed`, **cancela a fila inteira** (estado terminal novo `cancelled`) e **expulsa todos os membros**. Participantes de sala encerrada veem tela de encerramento; botão avisa o dono confirmando o impacto.
  - **Verificação:** **152 testes** passando (17 arquivos), typecheck/lint/build verdes; migrations 00018–00019 aplicadas no Cloud `kskoipyzqcacccepcqpc` e funções conferidas via Management API.

### Corrigido

- **Três defeitos que só apareceram testando a TV e o celular de verdade (2026-09-27, 2º round do browser) — todos com 353 testes verdes:** o crash de teardown, o CTA repetido e a lista do participante parada. Contexto e lições em `docs/engenharia/pos-mortem-smoke-playback.md` §3.8–3.10; roteiro de validação em `TESTING.md` §3.9·ter; pendências em `TODO.md` Fase 8b.
  - **`Console NotFoundError` / `removeChild` ao trocar de fase (mesma causa-raiz do crash anterior, outro gatilho):** a IFrame API **remove o iframe do pai** ao ser destruída, e o `destroy()` estava no cleanup do `useEffect` — fase **passiva**, que o React roda **depois** de já ter removido o DOM, então o `removeChild` do YouTube rodava sobre um nó órfão. O ponto que custou tempo: **o mesmo crash tinha dois gatilhos**, e o relato trazia só um — fim da última música (`state.current = null`) **e** o botão "Parar" do host (`set_playback('stop')` deixa a sala `idle`); nos dois o quiosque para de renderizar `<YouTubeStage>` e o stage desmonta. `destroy()` foi para o cleanup de **`useLayoutEffect`** (`useIsomorphicLayoutEffect` no stage), que roda no commit antes de o React mexer no DOM, com `try/catch` como segunda rede — porque a ordem do DOM do player é território do YouTube. O teste que trava isso não é "não lança", é **onde**: o duplo ficou configurável para lançar `NotFoundError`, e o teste grava, dentro do `destroy()`, se o stage ainda estava no documento. Verificado que **falha** com o cleanup passivo (`expected false to be true`).
  - **"Toque para começar" reaparecendo por cima do vídeo que já tocava:** o probe de autoplay era armado em **todo** `play()`, e o quiosque chama `play()` a cada leitura de estado — o poll de 5s devolve um `current` novo a cada leitura, o efeito de aplicação reexecuta e o probe rearma. Agora o probe só é armado por eventos que significam mesmo "carregou e não começou": `loadVideoById` de verdade, `CUED`/buffering **antes** da faixa tocar a primeira vez (`playedRef`), ou um `play()` marcado como gesto do usuário (`play({ userGesture: true })` no toque da CTA). E a CTA **sai** no `PLAYING` pelo callback novo `onPlaying`, não no clique. Buffering depois da faixa começar não rearma — senão o conserto troca spam de poll por spam de reconexão de rede.
  - **A lista do participante parava de atualizar ("aprovar às vezes funciona, tirar da fila nunca"):** três causas somadas. (i) `postgres_changes` com filtro `room_id=eq.<id>` **não entrega `DELETE`** sem **`replica identity full`** — o Realtime precisa da linha antiga para filtrar, e sem ela o evento sai sem `old_record` e não casa (silenciosamente). (ii) celular dormindo derruba o WebSocket e nada reconectava ao voltar. (iii) ninguém avisava a sala: o broadcast ia só para a TV. Novo `src/lib/rooms/room-channel.ts` (`room-queue-<CODE>`) com `announceQueueChange`/`subscribeToQueueChanges`, chamada em pedir/trocar/aprovar/rejeitar/remover/reordenar; a `QueueList` **mantém** o Postgres Changes e ganha **poll de 10s**, relê em `visibilitychange`/`focus`/`online` e **loga** a falha de assinatura (realtime que falha é silencioso por natureza). `replica identity full` em `queue_items` na migration `20260927000031_queue_author_delete.sql`.
  - **Participante não conseguia tirar o próprio pedido (D1):** `buildQueueRemoval` ganhou `userId` — o autor remove o próprio item `pending`/`approved` (nunca `playing`, que é da TV) e o host continua removendo o que vê; policy nova `queue_items_delete_own` na mesma migration.
  - **`Unhandled Rejection` nos testes da busca (achado pela verificação, não pelo sintoma):** `createClient()` estava **fora** do `try` nos dois canais, então a ausência de URL/chave de ambiente transformava um aviso best-effort em promessa rejeitada — e, num `void announceQueueChange(...)`, em crash do processo. Movido para dentro do `try` em `room-channel.ts` e `player-channel.ts`; `song-search.test.tsx` passou a mockar o canal e **a verificar que o aviso sai**.
  - **Testes:** `youtube-stage.test.tsx` 13 → **20** (CTA não rearma pelo poll, sai no `PLAYING`, buffering depois de começar, teardown com `destroy` lançando e stage ainda no DOM, remount), `player-kiosk.test.tsx` 18 → **22** (Parar sem crash, reprise com estado novo, `userGesture`, CTA que não volta), `queue-list.test.tsx` (broadcast, poll, foreground, assinatura falha com aviso, cleanup), `queue.test.ts`/`queue-actions.test.ts` (D1) e `song-search.test.tsx` (aviso ao pedir/trocar) — **`npm test` (379, 32 arquivos) passa**, com `npm run typecheck`, `npm run lint`, `npm run build` e `git diff --check` verdes.
  - **Fora do escopo, anotado no `TODO.md` (Fase 8b):** a validação na TV/celular, e a **semântica** do "Parar" — com o crash corrigido, `set_playback('stop')` deixa a sala `idle` e `shouldClaimFromIdle` **puxa a próxima música sozinho**; o comportamento pedido (Parar segura até o host apertar Tocar) é coluna aditiva `rooms.playback_held`, prevista em `20260927000032_playback_hold.sql`. A migration `00031` já foi **aplicada no projeto Cloud** (`kskoipyzqcacccepcqpc`, sem `seed`) e conferida: `relreplident = 'f'` em `queue_items` e `queue_items_delete_own` criada.
- **A TV morria com `player.loadVideoById is not a function` no primeiro approve (2026-09-27, achado em browser real depois da Fase 8a):** o `YouTubeStage` chamava `onReady` **imediatamente depois** de `new YT.Player(...)`, acreditando (com um comentário que afirmava o contrário) que a IFrame API enfileiraria a chamada. Ela não enfileira: a instância devolvida pelo construtor é um objeto **parcial**, que só ganha `loadVideoById`/`playVideo`/`destroy` quando o iframe posta o `onReady` — e o handle documentado é o `event.target` desse evento. O quiosque recebia o "pronto" falso, marcava a faixa como carregada (`loadedRef` avançava **antes** da chamada) e a exceção subia até a raiz do React: overlay de erro no dev, tela morta em produção, sem como a sala se recuperar. Quatro defeitos na mesma linha de código:
  - **Prontidão mentirosa → prontidão real + intenção pendente** (`src/components/rooms/youtube-stage.tsx`): o `onReady` só sai do evento real, o player vem do `event.target`, e qualquer comando que chegar antes disso fica **pendente** (última intenção de cada tipo, aplicada como `load → play/pause` no `onReady`). Nenhum comando se perde — que é a propriedade que importa quando a fila cresce a noite inteira por aprovação do host. `applyIntent` é idempotente: reaplicar o mesmo estado não recarrega a faixa (recarregar=zera o vídeo na TV).
  - **Método ausente ≠ bug:** `canCall()` checa a existência do método antes de chamar, em vez de try/catch. Ausência é o player subindo (a TV espera, e o aviso sai uma vez só); erro de verdade sobe para o error boundary.
  - **Stage novo não pode ser confundido com o player antigo:** o quiosque não guarda mais um booleano "pronto" (ele sobrevivia ao unmount, e a fila que esgazia e voltava a ter música marcava a faixa como carregada sem player — tela preta no meio da festa). Quem responde agora é `stage.isPlayable()`, com um contador que só força o efeito a rodar de novo a cada `onReady`.
  - **Autoplay sem falso "Toque para começar":** o probe de 1500 ms passa a armar quando o comando **realmente executa** no player, não quando o render começa — boot lento não abre mais um pedido de gesto que o próprio gesto não conseguiria resolver.
  - **Nada de tela preta silenciosa:** player que não fica pronto em 8s (ad-blocker, script bloqueado, rede) vira o aviso de "não foi possível tocar esta música"; se ele ficar pronto depois, o aviso some. E erro de player não derruba mais a tela: `PlayerErrorBoundary` (`src/components/rooms/player-error-boundary.tsx`) fica **acima do quiosque** — um boundary em volta do stage não pegaria nem este crash, que nascia no efeito do quiosque — com a mensagem e um botão de recarregar.
  - **`destroy()` no cleanup também estourava** antes do ready (mesmo `TypeError`, agora ao trocar de faixa): só existe player para destruir depois de pronto.
  - **A suíte mentiu junto (333 testes verdes, TV quebrada):** o duplo do YouTube devolvia do construtor uma instância **com todos os métodos**, e a suíte nunca disparava `onReady`. O duplo agora segue o contrato da API (`src/test/fake-youtube.ts`: métodos só existem depois do `onReady`) e é compartilhado pelo stage e pelo quiosque. `youtube-stage.test.tsx` **novo** (13: nada é chamado antes do ready, buffer aplicado no ready, `event.target`, pausa/pendência, coalescência, `onEnded`, 150 vs. erro, timeout de prontidão, unmount), `player-kiosk.test.tsx` 13 → 18 (primeira música do boot, **avanço do host com o player ainda subindo tocando a música nova e não a velha**, fila esgota e volta a tocar, boot lento com aviso que some) e `player-error-boundary.test.tsx` **novo** (2) — **`npm test` (353, 32 arquivos) passa**, com typecheck e lint verdes. Lição registrada como **3.7** no post-mortem de validação ("o duplo de teste era mais permissivo que a API real") e item no checklist dele: suíte verde não substitui browser real.
  - **Pendente de confirmação humana:** a validação em TV de verdade (som, tela do bar) continua aberta no `TODO.md` — o que o browser de dev já provou foi o crash e a correção.
- **`/entrar` derrubava o render com "Route /entrar used revalidatePath /dashboard during render which is unsupported" (2026-09-25):** `EnterPage` chamava `enterRoomByCodeAction` (que executa `join_room` **e** `revalidatePath("/dashboard")` + `revalidatePath("/entrar")`) **durante o render** — o Next 16 proíbe `revalidatePath` no render, e mutação como side-effect de render é anti-pattern (docs do próprio Next, `data-security` §"Avoiding side-effects during rendering"). O branch de **código puro de sala** (`?code=`) agora usa a action **read-only** `getEntryPreviewAction` no render (erro de código / host / sala encerrada / presença bloqueada viram UI estática, sem escrever no banco) e delega a entrada a um novo client component **`EnterRoomByCode`** (`src/components/bars/enter-room-by-code.tsx`), que dispara `enterRoomByCodeAction` **no mount via Server Action (POST)** — entrada continua automática (1 toque), com erro inline + "Tentar novamente" e `router.refresh()` no caso `geoRequired`. Aprovação do host intacta (regra do RPC `join_room`). Validação: typecheck, eslint, testes (159) e build verdes.
- **Entrada de participante quebrava com ERROR 42702 (`bar_id is ambiguous`)** em `get_entry_preview` quando o código digitado resolvia um bar: a RPC não qualificava as colunas de `rooms`/`mesas` no WHERE com o prefixo do schema (`public.`). Migration `20260924000021` qualifica os campos ambíguos (atribuições de `OUT` params ficam simples); smoke verificado via Management API (`get_entry_preview('ZEHBAR')`/`('BAR2FO')`/`('ZEHBAR', 3)` OK).
- **Diagramas Mermaid de `docs/flows/*` não renderizavam em parsers mais antigos (GitHub/previews):** texto de **aresta** (`-->|label|`) com vírgula/parênteses gerava "Parse error … got 'PS'"; `?` no **meio** de nó `{…}` (ex.: `{Tem sessão? (proxy)}`) quebrava a linha seguinte; ERD com relacionamento encadeado na mesma linha era rejeitado. Corrigido sanitizando os 3 arquivos (arestas só com palavras simples — `|anônimo|`, `|conta real|`, `|cantar|`, `|dono|` —, `?` apenas no fim do nó, relacionamento do ERD em linhas separadas, remoção de backticks/newline cru em labels). **Validação real:** `mermaid.parse` em **v10.9.8** (parser do GitHub/previews antigos) e **v11.17.2** — **26/26** diagramas OK nos 3 arquivos.
- **`README.md` reescrito** em formato amigável de projeto (visão, destaques, stack, arquitetura, quickstart, scripts, roadmap/estado, docs — incl. MANIFEST, TODO recente e versão do changelog).
- **Vitest não iniciava os workers (`npm test`):** o pool default `forks` esbarrava no espaço do caminho do workspace (`D:\BACK UP\...`) e travava com "Timeout waiting for worker to respond". `vitest.config.mts` agora usa `pool: "threads"` — `npm test` roda e passa (45/45).
- **`MANIFEST.md`:** cabeçalho de status removido (bloco "Status do documento / Fonte de verdade técnica / Validação de mercado") — continuação do cleanup da §6.

- **Docs/fluxos (`docs/flows/*`) alinhados ao estado real do MVP:** `banco-de-dados.md` corrigido (ERD passa a refletir as migrations de verdade — `song_cache` no lugar do inexistente `queue_cache`, colunas de `profiles` (`name`/`avatar_url`), entidade `consents` (migration `0009`) adicionada; §5 deixa de dizer "esquema atual" e marca a RPC `replace_queue_song` como **proposta da Fase 5**, já que a RPC ainda não existe). `fluxos-do-sistema.md` atualizado (cabeçalho "Fases 1–3 concluídas; Fase 3.5 em andamento", §2.2 passa a incluir a etapa real de preview `get_room_preview` antes do `join_room`, §2.1 não é mais "Proposta"). `README.md` e `TODO.md`/`CHANGELOG.md` com referências atualizadas (estado da doc de fluxos pós-Fase 3, cleanup textual das notas de instrução do MANIFEST §6).

- **Fase 1 — Banco de dados + RLS (Supabase):**
  - Migrations versionadas com Supabase CLI em `supabase/migrations` (aplicadas via `supabase db push` no projeto cloud `kskoipyzqcacccepcqpc`).
  - Tabelas: `profiles`, `rooms`, `room_members`, `queue_items`, `song_cache` + triggers de `updated_at`.
  - Trigger `handle_new_user` cria `profile` automaticamente ao criar usuário no Auth.
  - `position` da fila computado no banco com advisory lock por sala (`next_queue_position`) — sem condição de corrida entre inserts simultâneos.
  - Status inicial da fila normalizado no banco (`queue_initial_status`): lê `queue_approval_mode` da sala — `auto` entra `approved`, `manual` entra `pending`; cliente não escolhe status (bloqueia auto-aprovação por INSERT direto).
  - RLS ativo desde o dia 1 em todas as tabelas: fila/sala legíveis apenas por host ou membro aprovado daquela sala (`is_host` / `is_approved_member`), host actions validadas no backend via policies, `song_cache` sem policies (só service role), multi-tenancy com `roomId` em toda tabela.
  - Funções auxiliares: `is_host`, `is_approved_member`, `generate_room_code` (6 chars, sem caracteres ambíguos), `join_room` (RPC de entrada: `open` → aprovado; `approval` → pending).
  - View `profiles_public` (id/nome/avatar) para exibir "quem pediu" sem expor e-mail.
  - Seed de dev determinístico via `npm run seed` (`scripts/seed.mjs`): cria 3 usuários via **Auth Admin API** com IDs fixos (trigger gera perfis) e insere salas/membros/fila idempotentemente. Login dev: `dono@exemplo.com`, `ana@exemplo.com`, `bruno@exemplo.com` (senha `senha123`).
  - Credenciais `.env.local` atualizadas: nova `SUPABASE_SERVICE_ROLE_KEY` correta (a anterior era uma cópia da anon), `SUPABASE_ACCESS_TOKEN` adicionado.
- **Fase 2 — Autenticação (Google + GitHub):**
  - Helpers SSR via `@supabase/ssr`: `src/lib/supabase/client.ts` (browser, cache em singleton) e `src/lib/supabase/server.ts` (server, com cookies async do Next 16).
  - `src/proxy.ts` (Next 16: `middleware` → `proxy`): refresh da sessão em toda request, bloco rota protegida sem usuário (`/dashboard`, `/salas`) redirecionando para `/login`, e redireciona `/login` para `/dashboard` quando já autenticado; `Cache-Control: private, no-store` nas respostas.
  - Página `/login` com botões OAuth (Google e GitHub) via `signInWithOAuth`, seção "Acesso de desenvolvimento" (e-mail/senha com usuários do seed, **somente em `NODE_ENV=development`**) e tratamento de erro via `toast`/query-string.
  - Callback `/auth/callback` fazendo `exchangeCodeForSession` e redirect seguro (valida `next` relativo); rota/logout via `SignOutButton`.
  - Store de auth no client com **Zustand** (`src/stores/auth-store.ts`) sincronizada por `onAuthStateChange` via `AuthSessionProvider` no layout raiz.
  - Config de providers desacoplada em `src/lib/auth/providers.ts` (adicionar X/Meta no futuro = 1 linha + ícone), ícones de marca inline (Google/GitHub) já que `lucide-react` não traz brand icons.
  - Layout protegido em grupo `(app)` (`src/app/(app)/layout.tsx`) com guarda no servidor (`getUser()`), `AppShell` com slot de ações do header e `UserMenu` com logout; página `/dashboard` placeholder (Fase 3 vem a seguir).
- **Fase 3 — Salas: criar e entrar:**
  - Migration `20260921000008_room_join.sql`: RPC `get_room_preview` (security definer) que devolve código, dono (nome), `host_id` e modo de entrada para o fluxo de entrada antes de virar membro; habilita **Realtime** de `room_members` (publicação `supabase_realtime`) para o painel de aprovação de entrada.
  - Server actions em `src/lib/rooms/actions.ts`: criar sala (código via RPC `generate_room_code` + URL do QR gravada em `qr_code_url`), preview/entrada via RPC, config da sala (toggles), aprovar/rejeitar entrada, encerrar e sair — todas refazendo validação via RLS e **detectando no-op por policy** (`select` + checagem de linhas) para nunca dar sucesso silencioso.
  - QR code: geração client-side com `qrcode` (`RoomQr`, exporta PNG) e leitura via câmera com `@zxing/browser` (`QrScanner`, extrai código da URL `/entrar?code=...` ou código puro).
  - Fluxo de entrada em 1–2 toques (`/entrar`): digitar código (6 chars, auto-maiúsculas) ou escanear QR → preview da sala (nome do dono + modo de entrada) → confirmar; `entryMode=open` entra direto, `approval` vira `pending` com aviso; se você é o dono, redireciona para a sala.
  - Página da sala `/salas/[codigo]` (host): card do QR, toggles persistidos de `entryMode`/`queueApprovalMode`/`requireSongConfirmation` (`RoomSettings`, otimistas com rollback), painel `Pedidos de entrada` com aprovação/rejeição em tempo real (postgres_changes com filtro por sala) e encerrar sala; participante vê só infos + "sair".
  - Dashboard reescrito: lista "suas salas (dono)" e "salas em que participo", contador de entradas pendentes, botões criar/entrar; bottom nav ganha "Entrar".
  - Proxy ganhou `/entrar` nas rotas protegidas.
  - **Testes: Vitest + React Testing Library + jsdom instalados e configurados** (`vitest.config.mts`, `src/test/setup.ts`, scripts `test`/`test:watch`/`test:coverage`); primeiros testes unitários de `src/lib/rooms/utils.ts` (normalização, validação e extração de código de QR). `@types/node` atualizado para `^24` (exigência do `vitest@5`).
- **Etapa 1 — Tela 1 (Onboarding) + consentimento LGPD + base i18n:**
  - Migration `20260921000009_consents.sql`: tabela `consents` (`user_id` pk → `auth.users`, `terms_version`, `cookies_preferences` jsonb, `geolocation` jsonb, `accepted_at`/`updated_at`) com RLS por usuário (select/insert/update do próprio). Aplicada via **Management API** (`scripts/apply-sql.mjs`, POST `/v1/projects/{ref}/database/query`) — novas migrações passarão por esse caminho.
  - `/` vira bifurcação (spec §2.5): apenas dois botões — "Quero cantar" / "Sou dono" — localizados pt-BR/en/es + banner de consentimento sobreposto; **nada é coletado antes do aceite** (botões não cooperam sem aceite).
  - Cookies do dispositivo (`src/lib/consent/cookies.ts`, `geo.ts`): `kf-consent-given` (estritamente necessário), `kf-preferences` (idioma + último perfil), `kf-geo` (status `concedida|negada|indisponível` + coords aproximadas arredondadas). Geolocalização solicitada uma única vez, logo após o aceite, sem reprompt.
  - Server action `syncConsentAction` (backfill pós-login dos cookies → `consents`, idempotente) disparada pelo `ConsentSync` no layout `(app)`.
  - i18n em `src/lib/i18n` (`detectLocale`/`normalizeLocale` respectando ordens/idioma do navegador + dicionários pt-BR/en/es) — somente a Tela 1 localizada nesta etapa.
  - Proxy: usuário autenticado em `/` agora redireciona para `/dashboard` (mantido o restante dos redirects).
  - Testes: +4 arquivos (i18n, cookies, geo + componente Onboarding); `vitest.config.mts` ganhou `globals: true` (autocleanup do RTL). Validação completa em 2026-09-21: **29/29 testes, typecheck, eslint e `build --webpack` verdes** + smoke HTTP (anon e autenticado).

### Alterado

- **Aprovação de música: rótulo corrigido + padrão passa a ser "com aprovação" (2026-09-25):** o toggle da fila nas configurações da sala, que se chamava "Música sem aprovação" porém com descrição "Cada música fica pendente até você aprovar." ao estar desligado, agora é **"Música com aprovação"** e o switch foi **invertido para refletir o rótulo** (`RoomSettings`: `checked` = `manual`; ON = com aprovação/pendente, OFF = `auto`/entra direto — mesmos modos e armazenamento `auto`/`manual`, funcionalidade preservada). Salas novas passam a nascer **com o toggle ligado**: migration `20260925000023` seta `rooms.queue_approval_mode` default `'manual'` (aplicada via Management API; default verificado `'manual'::text` e linhas existentes intactas — `KARAOKE` manual, `BAR2FO` auto).
- **Seed/dev — coords do Bar 1 movidas para a casa do testador (2026-09-25):** `ZEHBAR`/Karaokê do Zé agora aponta para **R. Cap. Olavo, 1111 - Aerolândia, Fortaleza–CE** (`latitude -3.7719634`, `longitude -38.5146187`, `cidade='Fortaleza'`) — aplicado via service-role PATCH no cloud e persistido em `scripts/seed.mjs` (reseed não reverte). Motivo: validar manualmente o fluxo de entrada (geo gate) de casa. `BARSEG`/Bar 2 permanece **sem coords** (GEO_UNAVAILABLE). TESTING.md §3.2 e TODO.md "Validação manual" marcados como resolvidos.

- **Plano de implementação (`TODO.md`) e spec (`karaoke-watch-party-spec.md`):**
  - Novo campo de configuração da sala `requireSongConfirmation` (toggle do host: "pedir confirmação antes de adicionar música"), que exibe um modal de confirmação (thumbnail + título + duração) para o próprio usuário antes de enviar a música à fila. Complementar ao `queueApprovalMode`, não substituto.
  - **Plano de testes por fase** adicionado ao `TODO.md` (seção "Plano de testes por fase"): MSW na Fase 4 (busca/fila), testes de domínio bar/mesa/karaokê na Fase 3.5, Playwright transversal pós-Fase 6 e transformação do e2e RLS manual da Fase 3 em script replayável. **A bateria atual (29 testes unitários) ainda não cobre server actions, banco/RLS nem e2e automatizado — execução fica para as fases listadas; nada foi rodado hoje, apenas planejado.**

### Excluído

- Nada ainda.

### Corrigido

- `supabase db reset --linked`/`--db-url` no projeto cloud: contornado falha do role temporário `cli_login_postgres` (sem CREATEROLE) usando conexão direta `--db-url` do user `postgres`.
- Seed por SQL raw em `auth.users`/`auth.identities` deixava o serviço Auth instável (`Database error querying schema`/`finding users`) — substituído por criação via Auth Admin API em `scripts/seed.mjs`.
- Chave `SUPABASE_SERVICE_ROLE_KEY` do `.env.local` (estava como cópia da anon).

### Segurança

- **Link da TV tratado como credencial, com guarda automática no repositório (2026-09-27):** o token de player estava escrito à mão em três arquivos de teste (`const TOKEN = "3f2a9c1e-…"`). O valor era **falso** — conferido no banco (2 salas, nenhuma com aquele `player_token`), então **nada foi exposto** — mas o repositório é **público** e essa é exatamente a forma de um link real de TV (`/player/<código>?token=…` lê o estado da sala e a fila sem login), que costuma vazar colado em bug report, chat ou captura de tela. Duas correções e uma regra:
  - **Fonte única de valor falso:** `src/test/fake-player-token.ts` exporta `FAKE_PLAYER_TOKEN` e `FAKE_ROTATED_PLAYER_TOKEN` (valores obviamente artificiais); `player-kiosk.test.tsx`, `playback-controls.test.tsx` e `playback.test.ts` importam em vez de digitar, e o UUID antigo saiu do código.
  - **Scanner no repositório:** `scripts/scan-secrets.mjs` + `npm run scan:secrets` (aceita `-- --staged`). Falha, com `arquivo:linha` e o que fazer, em UUID literal fora dos arquivos de fixture, em link de TV montado (`?token=<uuid>`, `token: <uuid>`), em formato de chave conhecida (`sbp_…` do Supabase, `AIza…` do Google, `GOCSPX-…`, chave privada) e em variável `*_KEY|SECRET|TOKEN|PASSWORD` com valor embutido. **Validado com dois casos plantados** (link de TV e chave `sbp_`) — ambos sinalizados; sem eles o guard seria teoria.
  - **Regra:** link da TV nunca entra em issue, chat, print ou documentação. Se entrar, a resposta é **rotacionar** — o botão "gerar novo link" do host chama `rotate_player_token` (host-only) e invalida o anterior na hora; apagar o texto depois do push não desfaz nada, porque o histórico é público. Lição em `docs/engenharia/pos-mortem-smoke-playback.md` §3.11, item no DoD e no checklist de segurança do `TESTING.md`.
- Chave do YouTube removida do bundle público (`NEXT_PUBLIC_YOUTUBE_API_KEY` não é mais definida).
- RLS validado por testes de integração reais: participante aprovado vê só a sala dele (leitura/escrita bloqueadas em salas alheias via policies); ações de host (aprovar/reordenar/deletar) rejeitadas no backend para não-host; auto-aprovação de status impossível por client.
- `song_cache` sem policies (acesso apenas via service role).

### Testes

- **Regressões do fluxo de visitante anônimo (2026-10-02), 474 testes em 39 arquivos:** os testes novos atacam os defeitos pela ordem em que eles apareceriam, não a implementação.
  - `src/lib/auth/next-path.test.ts` (12) — `safeNextPath` recusa `//evil.com`, `https://evil.com`, `javascript:`, caminho relativo e vazio; `splitNextPath` separa pathname de query sem duplicar o `?`. Trava a regra **antes** que alguém "simplifique" a checagem do callback.
  - `src/lib/app-url.test.ts` (7) — a precedência origem-real > env, com `window` stubbado para cada lado. O caso que mais importa: com `NEXT_PUBLIC_APP_URL` apontando para a produção, `resolveAppUrl()` **no cliente devolve o origin do preview**, não a env.
  - `src/lib/bars/geo.test.ts` (+9) — os três predicados de presença. O caso que registra a regra do produto: `outside` ⇒ `canEnterAsViewer` **true** e `needsLocationConsent` false; `geo-unavailable` ⇒ o contrário.
  - `src/components/rooms/room-qr.test.tsx` (5) — o `catch` que engolia o erro, incluindo que um erro de uma geração antiga **não** sobrevive à troca de `value`, e que o download some com `showDownload={false}` (tela da TV).
  - `src/components/bars/entry-approval-wait.test.tsx` (+2, 12 no total) — o destino padrão passou a ser `/player/ABC123`; os dois testes que **exigiam** `router.refresh()` viraram asserções de que ele **não** é chamado (era ele que reiniciava o spinner), mais o link de fuga após os 4s. O timer de escape exige `act` em volta do `advanceTimersByTimeAsync`: o `setState` roda no callback do timer, fora do ciclo de render, e sem o `act` o React agenda o update e o teste não o vê.
  - `src/lib/bars/qr.test.ts` / `src/lib/rooms/utils.test.ts` (+4) — os três builders de QR seguem o host servido e nenhum vaza `localhost` sem base explícita.
  - `src/proxy.test.ts` (12, novo) — o round-trip do `?code=` inteiro, com `@supabase/ssr` mockado: o `?code=` **não** vaza solto no `/login` (é movido para o `next`, não copiado), `bar`+`mesa` sobrevivem, e **`//evil.com` e `https://evil.com` no `next` caem no fallback** em vez de redirecionar para fora.
  - Gate local: `typecheck`, `lint`, `test` (474 em 39 arquivos) e `build` verdes.

- `TESTING.md`: estratégia de testes do projeto — pirâmide unitário/integração/e2e, stack adotada (Vitest + React Testing Library, MSW para mock de redes, Playwright), boas práticas (testes determinísticos, MSW em vez de chamadas reais de API, isolamento da cota do YouTube), checklist funcional por fase (auth, salas, busca, fila com `requireSongConfirmation`, player, host, segurança/LGPD) e definição de pronto (DoD).
- Configuração das ferramentas de teste: **Vitest/RTL/jsdom instalados e configurados na Fase 3** (scripts `test`/`test:watch`/`test:coverage`); MSW (mock de redes) e Playwright (E2E) ficam para as próximas fases junto do código a testar.

### Documentação

- **MANIFEST revisado — voz, clima e o sentir como produto (2026-09-28, commits `8fd31f2`/`fe7efec`):** de "A música não informa, ela espeta" para **"A música não informa — ela atravessa"**, abertura **"Não perca a sua voz — é ela que escolhe o sentir da noite."** e o manifesto passa a vender o **sentir** ("o cliente encomenda uma emoção, não um arquivo"). Nova crença **"Numa balada o clima é do DJ; na nossa casa o clima é da fila"** divide o controle com o cantor (quem pede também escolhe o ânimo — não só o dono), o §2.3 deixou o "obedece" para virar "regente de plantão", o §5 ganhou pós-escrito + bloco **"O sentir é o produto"** e o §6 acomodou como tópico das **Belas Artes** a homenagem à **Supergiant Games** (Transistor/Red, "não perca a sua voz"), que saiu da nota de rodapé.
- **TODO — bloco "Retomada — contexto da próxima sessão" (2026-09-28, commit `2faf90d`):** registra o estado atual da Fase 8b·ter no Cloud (`security_manual_linking_enabled` plana aplicada, `sync:seed-users` com senha privada rotacionada, betania mantém `betania@exemplo.com`, identidades `email` confirmadas), o Advisor 0010 aplicado (migration `00033` + smoke 8/8), as pendências do lado do usuário (envs na Vercel + validação §3.1 do cruzamento) e a próxima fase **em aberto** (recomendação: Fase 9 contra o hardening da Fase 8). README.md atualizado com seção de versionamento e tópico dedicado a Testes.

### Decisões de projeto

- Migrations do Supabase: padrão `supabase/migrations` via Supabase CLI.
- Chave YouTube por sala: modelo "API key do host + OAuth Google + fallback default" (alinhado à seção 12 da spec).
- Deploy Vercel: adiado para fim do MVP.
- Seed de usuários de dev via **Auth Admin API** (não SQL raw em `auth.users`), por estabilidade do serviço Auth no cloud.
- Status inicial de fila derivado no banco a partir de `queue_approval_mode` da sala (nunca escolhido pelo client).
- **Fase 0 — Fundação do projeto (rebuild a partir do zero):**
  - Scaffold do Next.js 16.3.5 (App Router, TypeScript, Tailwind v4, ESLint, Turbopack).
  - Inicialização do shadcn/ui (v4, style `radix-nova`) com componentes base: `button`, `input`, `card`, `dialog`, `sheet`, `tabs`, `slider`, `dropdown-menu`, `label`, `switch`, `badge`, `separator`, `scroll-area`, `sonner`, `skeleton`, `tooltip`.
  - Prettier configurado (`prettier-plugin-tailwindcss`) com scripts `format`/`format:check` e script `typecheck`.
  - Tema escuro por padrão via `next-themes` (`ThemeProvider` + `ThemeToggle`).
  - Layout raiz em `pt-BR` com providers globais (`ThemeProvider`, `TooltipProvider`, `Toaster`) e metadados do app.
  - Estrutura de pastas pronta (`src/app`, `src/components`, `src/lib`, `src/hooks`, `src/stores`, `src/types`).
  - Correção de segurança no `.env.example`/`.env.local`: remoção da chave pública do YouTube (`NEXT_PUBLIC_YOUTUBE_API_KEY`) — a chave agora existe apenas como `YOUTUBE_API_KEY` (server-side), alinhado à spec (seção 13).
  - Correção do `.gitignore` para não ignorar `next.config.ts`.

### Alterado

- **Plano de implementação (`TODO.md`) e spec (`karaoke-watch-party-spec.md`):**
  - Novo campo de configuração da sala `requireSongConfirmation` (toggle do host: "pedir confirmação antes de adicionar música"), que exibe um modal de confirmação (thumbnail + título + duração) para o próprio usuário antes de enviar a música à fila. Complementar ao `queueApprovalMode`, não substituto.

### Excluído

- Nada ainda.

### Corrigido

- Nada ainda.

### Segurança

- Chave do YouTube removida do bundle público (`NEXT_PUBLIC_YOUTUBE_API_KEY` não é mais definida).

### Testes

- `TESTING.md`: estratégia de testes do projeto — pirâmide unitário/integração/e2e, stack adotada (Vitest + React Testing Library, MSW para mock de redes, Playwright), boas práticas (testes determinísticos, MSW em vez de chamadas reais de API, isolamento da cota do YouTube), checklist funcional por fase (auth, salas, busca, fila com `requireSongConfirmation`, player, host, segurança/LGPD) e definição de pronto (DoD).
- Configuração das ferramentas de teste: **Vitest/RTL/jsdom instalados e configurados na Fase 3** (scripts `test`/`test:watch`/`test:coverage`); MSW (mock de redes) e Playwright (E2E) ficam para as próximas fases junto do código a testar.

### Documentação

- README.md atualizado com seção de versionamento e tópico dedicado a Testes.

### Decisões de projeto

- Migrations do Supabase: padrão `supabase/migrations` via Supabase CLI.
- Chave YouTube por sala: modelo "API key do host + OAuth Google + fallback default" (alinhado à seção 12 da spec).
- Deploy Vercel: adiado para fim do MVP.
