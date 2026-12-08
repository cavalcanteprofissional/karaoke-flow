# Karaokê Watch Party

<p align="center">
  <img src="./docs/design/evidencias-visual-2026-10-15/home-1440-novo.png" alt="Tela inicial do Karaokê Watch Party" width="100%" />
  <br />
  <sub>Prévia da interface · captura de 15/10/2026</sub>
</p>

<p align="center">
  <img alt="Next.js 16.3.5" src="https://img.shields.io/badge/Next.js-16.3.5-000000?logo=nextdotjs&logoColor=white&style=flat-square" />
  <img alt="React 19.2" src="https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=black&style=flat-square" />
  <img alt="TypeScript 5" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white&style=flat-square" />
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white&style=flat-square" />
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres_Auth_Realtime-3FCF8E?logo=supabase&logoColor=white&style=flat-square" />
  <img alt="YouTube Data API v3" src="https://img.shields.io/badge/YouTube-Data_API_v3-FF0000?logo=youtube&logoColor=white&style=flat-square" />
  <img alt="Vitest 5" src="https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white&style=flat-square" />
  <img alt="Node.js 24+" src="https://img.shields.io/badge/Node.js-%3E%3D24-339933?logo=nodedotjs&logoColor=white&style=flat-square" />
</p>

<p align="center">
  <img alt="Versão 0.1.0" src="https://img.shields.io/badge/vers%C3%A3o-0.1.0-blue?style=flat-square" />
  <a href="https://github.com/cavalcanteprofissional/karaoke-flow/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/cavalcanteprofissional/karaoke-flow/actions/workflows/ci.yml/badge.svg?branch=main" /></a>
  <img alt="Licença MIT" src="https://img.shields.io/badge/licen%C3%A7a-MIT-green?style=flat-square" />
</p>

> **Versão `0.1.0` em desenvolvimento.** O núcleo do MVP está entregue, incluindo a TV por código (`/tv`) e a versão Lite para TVs antigas (`/tv/lite`). A validação em aparelho real ainda está pendente e não há release/tag publicada.

## Sumário

- [Visão geral](#visão-geral)
- [Screenshots](#screenshots)
- [Funcionalidades](#funcionalidades)
- [Stack](#stack)
- [Arquitetura](#arquitetura)
- [Começando](#começando)
- [Testes](#testes)
- [Status e roadmap](#status-e-roadmap)
- [Documentação](#documentação)
- [Contribuindo](#contribuindo)
- [Versionamento](#versionamento)
- [Segurança](#segurança)
- [Licença](#licença)

## Visão geral

O **Karaokê Watch Party** digitaliza a noite de karaokê em bares e restaurantes: o público pede música pelo próprio celular, o host controla a fila e o playback, e a TV da casa exibe a fila e o vídeo em modo quiosque.

- **Sem instalar app:** o convidado entra pelo QR do bar ou da mesa e escolhe a música.
- **Controle na mão do host:** aprovação de entradas, moderação da fila, play/pause, avanço e troca de música pelo celular.
- **TV simples de conectar:** a tela abre `/tv`, mostra um código de 6 dígitos e o host confirma no painel. O vínculo fica em um cookie `HttpOnly` do aparelho.
- **Privacidade desde o início:** consentimento antes da coleta e conta anônima para quem só quer cantar.

## Screenshots

| Mobile | TV / kiosk |
| :---: | :---: |
| <img src="./docs/design/evidencias-visual-2026-10-15/01-home-375.png" alt="Tela inicial no celular" width="240" /> | <img src="./docs/design/evidencias-visual-2026-10-15/13-player-live-1920.png" alt="Player ao vivo na TV" width="680" /> |

<sub>Capturas de referência do design system (15/10/2026). A interface continua evoluindo.</sub>

## Funcionalidades

**Para o público**

- Entrada por QR do bar/mesa, código ou link, sem instalar nada.
- Acesso anônimo para pedir música; login real só é exigido para criar bar.
- Busca no YouTube com ranking karaokê-first, paginação explícita, colar link,
  cache, rate limit e credencial por bar.
- Fila em tempo real com aprovação, reordenação e modo **no-stop** por rodadas.
- Fila com thumbnail, ações rápidas (menu no desktop, bottom sheet e swipe no
  mobile) e desfazer remoção.
- Limite de músicas ativas por participante, com o host isento.
- Pré-aprovação de 24h para quem já foi aprovado e está autenticado.
- Pulseira de uso único com QR, validade e preço congelado no resgate.

**Para o host**

- Criação de bar com 1 a 10 mesas, QR do bar e QR individual por mesa.
- Dashboard, tela ao vivo da sala e quatro telas de configuração.
- Aprovação/rejeição de entradas e moderação completa da fila.
- Troca da música de um participante mantendo posição e aprovação.
- Controle do playback da TV e encerramento atômico da sala.
- Conexão da conta do YouTube e painel de ocupação em tempo real.

**Para a TV**

- Pareamento por código em `/tv`, sem token na URL.
- Modelo **uma TV principal + N secundárias** por sala.
- TV principal avança/tranca a fila; secundárias espelham o vídeo com áudio local.
- Player com fila, QR, gate humano de partida e avanço automático.
- `/tv/lite` para TVs LG/webOS antigas (Chromium ≤ 110), em HTML/CSS/JS ES5.
- Fallback legado por `?token=` preservado para links existentes.

**Plataforma e segurança**

- Next.js 16 com App Router, React Server Components e Server Actions.
- Supabase/Postgres com RLS, RPCs `security definer` e triggers de invariantes.
- Três portas de autorização: `proxy.ts`, layout protegido e banco.
- Segredos do host nunca vão ao cliente em claro.
- CI com guarda de segredos, lint, tipos, testes, cobertura e build.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | **Next.js 16.3.5**, **React 19.2**, **TypeScript 5**, **Tailwind CSS 4** |
| UI | **shadcn/ui** (Radix), `lucide-react`, `sonner`, `next-themes`, dnd-kit |
| Estado e validação | **Zustand** para sessão, **Zod** para contratos de entrada |
| Backend | **Supabase** (Postgres, Auth, Realtime, RLS) |
| Vídeo | **YouTube Data API v3** para busca + **IFrame Player API** para playback |
| QR | `qrcode` para geração e `@zxing/browser` para leitura |
| Mapas | Leaflet + React Leaflet |
| Testes | **Vitest 5**, React Testing Library, jsdom e **MSW** |
| Qualidade | ESLint, Prettier, Husky, lint-staged e GitHub Actions |
| Deploy | Vercel (produção manual) |

## Arquitetura

O projeto é **server-first**: a regra de negócio mora no banco e nas Server Actions, não no cliente.

```mermaid
flowchart LR
    subgraph Clients["Clientes"]
        Mobile["Host e participantes<br/>web mobile"]
        TV["TV / kiosk<br/>/tv e /tv/lite"]
    end

    subgraph Next["Next.js 16"]
        Proxy["proxy.ts<br/>sessão e guarda de rotas"]
        RSC["RSC + Server Actions"]
        Routes["Route Handlers<br/>/api/youtube e /api/tv"]
    end

    DB[("Supabase<br/>Postgres + RLS + RPCs")]
    YT["YouTube<br/>Data API + IFrame"]

    Mobile --> Proxy
    TV --> Proxy
    TV --> Routes
    Proxy --> RSC
    RSC --> DB
    Routes --> DB
    RSC --> YT
```

**As três portas de autorização**

1. **`src/proxy.ts`** — lê a sessão e protege os prefixos internos. Apenas `GET`/`HEAD` são redirecionados; `POST` de Server Action segue para a action.
2. **Layout do grupo `(app)`** — confirma `auth.getUser()` e redireciona para `/login` quando necessário.
3. **Banco** — RLS em todas as tabelas, RPCs `security definer` para operações privilegiadas e triggers que fecham caminhos de `INSERT`/`UPDATE` direto.

**Estrutura de pastas**

```
src/
├─ app/                 # rotas, RSC e route handlers (/tv, /api/tv, /api/youtube)
├─ components/          # UI por feature + shadcn/ui
├─ lib/                 # domínio, Server Actions, Supabase, YouTube e i18n
├─ stores/              # Zustand (sessão)
└─ test/                # setup do Vitest e duplos
supabase/migrations/    # SQL versionado (fonte da verdade do backend)
scripts/                # seed, apply-sql, smokes e scan-secrets
docs/                   # produto, engenharia, design, ADRs e fluxos
```

Para o mapa completo — rotas, realtime, RLS e “onde mexer em quê” — leia [`docs/engenharia/arquitetura.md`](./docs/engenharia/arquitetura.md). A TV por código está detalhada em [`docs/engenharia/tv-pairing-por-codigo.md`](./docs/engenharia/tv-pairing-por-codigo.md) e no [ADR-004](./docs/decisions/ADR-004-tv-pairing-por-codigo.md).

## Começando

### Pré-requisitos

- **Node.js 24+** e npm 10+
- Conta Supabase (Cloud ou `supabase start` local)

### Setup local

```bash
git clone https://github.com/cavalcanteprofissional/karaoke-flow.git
cd karaoke-flow
npm ci
cp .env.example .env.local    # Windows: copy .env.example .env.local
```

Preencha pelo menos `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. As credenciais de YouTube/OAuth são opcionais para navegar pelo app; veja todas as variáveis em [`.env.example`](./.env.example).

> `NEXT_PUBLIC_APP_URL` é **build-time** e define a base dos QRs. Em produção, use o domínio final, sem barra no fim.

Opcionalmente, crie os dados de desenvolvimento:

```bash
npm run seed    # 4 usuários + Bar 1 (KARAOKEDOZE) + Bar 2 (BARDAESQUINA)
```

> O seed **apaga e recria** as salas de dev. Não rode contra dados reais.

Suba o app:

```bash
npm run dev
```

Abra <http://localhost:3000>.

### Scripts principais

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento Next.js |
| `npm run build` | Build de produção |
| `npm run start` | Sobe o build de produção |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Testes unitários/integração com Vitest |
| `npm run test:coverage` | Cobertura com ratchet de regressão |
| `npm run format:check` | Confere formatação com Prettier |
| `npm run scan:secrets` | Falha se encontrar segredo ou link de TV com token |
| `npm run seed` | Recria os dados de desenvolvimento |

Migrations e smokes SQL são aplicados manualmente com `node scripts/apply-sql.mjs <arquivo>`. O fluxo completo, convenções de commit e regras de banco estão em [`CONTRIBUTING.md`](./CONTRIBUTING.md).

## Testes

A suíte atual tem **946 testes em 80 arquivos**, cobrindo domínio, Server Actions, componentes, rotas e helpers da TV.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

- **Unitário/integração:** Vitest + React Testing Library + jsdom.
- **Rede externa:** MSW; serviços externos não são chamados nos testes.
- **Banco/RLS:** smokes SQL em `scripts/smoke-*.sql`, aplicados contra o projeto Supabase.
- **E2E:** Playwright previsto para o pós-MVP.
- **CI:** GitHub Actions roda guarda de segredos, lint, tipos, testes, cobertura, build e formatação.

Estratégia, checklist por fase e roteiro manual da TV estão em [`TESTING.md`](./TESTING.md).

## Status e roadmap

| Frente | Estado |
| --- | --- |
| Núcleo do MVP — auth, bares, mesas, fila, playback | Entregue |
| TV por código (`/tv`) + TV Lite (`/tv/lite`) | Implementado; falta validar em TV real |
| Qualidade — CI, testes e smokes SQL | Verde (946 testes) |
| Versão | `0.1.0` em desenvolvimento, sem tag de release |
| Próximas frentes | Relatório/monetização do dono, app do cantor e não-funcionais |

O plano detalhado e as decisões em aberto estão em [`TODO.md`](./TODO.md). O roadmap de experiência está em [`docs/produto/roadmap-experiencia.md`](./docs/produto/roadmap-experiencia.md).

## Documentação

**Produto e visão**

- [`MANIFEST.md`](./MANIFEST.md) — visão, princípios e camada social do produto.
- [`docs/produto/karaoke-watch-party-spec.md`](./docs/produto/karaoke-watch-party-spec.md) — especificação técnica e funcional.
- [`docs/produto/estado-da-arte.md`](./docs/produto/estado-da-arte.md) — posicionamento e comparação com alternativas.
- [`docs/produto/analise-concorrente-karaokebrasil.md`](./docs/produto/analise-concorrente-karaokebrasil.md) — dossiê do concorrente direto.
- [`docs/produto/roadmap-experiencia.md`](./docs/produto/roadmap-experiencia.md) — próximas fases de experiência.

**Engenharia e operação**

- [`docs/engenharia/arquitetura.md`](./docs/engenharia/arquitetura.md) — arquitetura real, camadas, rotas e mapa de decisão.
- [`docs/engenharia/tv-pairing-por-codigo.md`](./docs/engenharia/tv-pairing-por-codigo.md) — spec e implementação do pareamento por código.
- [`docs/engenharia/auditoria-rls.md`](./docs/engenharia/auditoria-rls.md) — auditoria de RLS e fechamento dos defeitos.
- [`docs/engenharia/pos-mortem-smoke-playback.md`](./docs/engenharia/pos-mortem-smoke-playback.md) — lições de validação do playback.
- [`docs/engenharia/melhorias.md`](./docs/engenharia/melhorias.md) — débitos técnicos e backlog de produção.

**Design e qualidade**

- [`docs/design/design-system.md`](./docs/design/design-system.md) — tokens, componentes e direção visual.
- [`TESTING.md`](./TESTING.md) — estratégia de testes e checklist funcional.
- [`CONTRIBUTING.md`](./CONTRIBUTING.md) — setup, gates, migrations e fluxo de PR.
- [`SECURITY.md`](./SECURITY.md) — como reportar vulnerabilidades e escopo de segurança.
- [`docs/decisions/README.md`](./docs/decisions/README.md) — índice dos ADRs.

## Contribuindo

Contribuições são bem-vindas. Antes de abrir um PR:

1. Leia [`CONTRIBUTING.md`](./CONTRIBUTING.md) e [`docs/engenharia/arquitetura.md`](./docs/engenharia/arquitetura.md).
2. Rode os gates locais: `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`.
3. Se mexer em banco, inclua a migration e o smoke SQL correspondente.
4. Descreva o problema, a solução e como você verificou.

O projeto é escrito em **português**; termos técnicos consagrados permanecem em inglês.

## Versionamento

O projeto segue [Versionamento Semântico](https://semver.org/lang/pt-BR/) (`MAJOR.MINOR.PATCH`).

- **Versão atual:** `0.1.0`, em desenvolvimento.
- **Histórico:** [`CHANGELOG.md`](./CHANGELOG.md), no formato Keep a Changelog.
- **Releases:** recebem tag `v<versão>` quando publicadas; ainda não há tag de release.
- **Mudanças não lançadas:** ficam na seção `Unreleased` do changelog.

## Segurança

- Nunca commite `.env.local`, chaves ou tokens. O repositório é público e o histórico é permanente.
- O link legado da TV (`/player/<código>?token=…`) é uma **credencial**: não cole em issue, print ou documentação. Prefira o pareamento por código em `/tv`.
- `npm run scan:secrets` roda no CI e pode ser executado com `-- --staged` antes do commit.
- Para reportar uma vulnerabilidade, siga [`SECURITY.md`](./SECURITY.md).

## Licença

MIT — veja o campo `license` em [`package.json`](./package.json). O produto é pessoal e está em desenvolvimento; o manifesto de visão está em [`MANIFEST.md`](./MANIFEST.md).
