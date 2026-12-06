# Análise competitiva — Karaokê Brasil (`karaokebrasil.net.br`)

> **Status:** dossiê inicial (Fase A da frente competitiva, 2026-12-01).
> **Escopo:** retrato do concorrente direto, matriz de paridade/gaps, estratégia de
> diferenciação (modelo híbrido/self-host), auditoria de UX/UI da landing e alvo
> de engenharia reversa para o pareamento de TV por código.
> **Relação com outros docs:** complementa
> [`estado-da-arte.md`](./estado-da-arte.md) (referências OSS/internacionais) e o
> [`MANIFEST.md`](../../MANIFEST.md) (por que o produto existe). O pareamento de TV
> terá especificação própria em `docs/engenharia/tv-pairing-por-codigo.md` (Fase D).

## 1. Objetivo, método e limitações

**Objetivo:** entender a proposta do **Karaokê Brasil** — hoje o concorrente
brasileiro mais próximo do Karaokê Watch Party — e transformar a leitura em
decisões de produto: o que copiar (comportamento/UX), o que **não** copiar, onde
nos diferenciar e o que priorizar.

**Método (somente fontes públicas, sem login, sem dados privados):**

- Navegação com browser real (Playwright MCP) na landing e leitura da árvore de
  acessibilidade.
- Leitura do HTML público de páginas-chave: `app.html` (expõe a maior parte dos
  modais do sistema), `tv`, `como-funciona`, `planos`, `perfil-de-cantor`,
  `robots.txt` e `sitemap.xml`.
- Cruzamento com o estado real deste repositório (migrations, actions,
  componentes e docs).

**Limitações declaradas:**

- **Não há inspeção visual de pixel** nesta rodada (o agente não lê imagens);
  conclusões de layout vêm de texto, estrutura e snapshot de acessibilidade.
  A auditoria visual fina fica registrada como pendência na §9.
- O `app.html` é renderizado no cliente e mistura telas; o material extraído é
  tratado como **sinal**, não como contrato. Itens incertos estão marcados
  como *(inferido)*.
- **Não há engenharia reversa de código de terceiros**: registramos apenas
  comportamento observável e vocabulário de produto. Nada de marca, texto,
  imagem ou código é reaproveitado.

## 2. Sumário executivo

1. **O núcleo do produto é o mesmo.** O Karaokê Brasil é um SaaS de karaokê para
   bares/eventos com o mesmo loop do nosso MVP: navegador sem instalar, TV/telão,
   celular do apresentador, fila por rodadas, busca karaokê-first e um app de
   cantor/plateia. A diferença está no **grau de maturidade comercial**, não na
   categoria.
2. **O moat deles é de rede e de negócio**, não de stack: base única de cantores
   entre casas, mapa de karaokês ao vivo, conquistas, app da plateia, planos de
   assinatura, backoffice ("Central"), SEO programático e anúncios.
3. **O nosso moat é de engenharia e de contexto físico** — QR por bar+mesa, raio
   de presença, pulseira de uso único com preço congelado, kiosk isolado por
   token, RLS auditado (58 casos), design system/AA, i18n e MIT/self-host. Isso é
   defensável, mas hoje **não aparece na landing nem no produto** de forma
   vendável.
4. **Risco principal:** correr para copiar o app do cantor inteiro nos coloca no
   jogo de rede deles, com desvantagem. A aposta mais coerente com o modelo
   híbrido é aprofundar **operação por mesa/presença + controle de acesso no
   local + privacidade/self-host**, e só depois fechar paridade no que gera
   retenção.
5. **O alvo de engenharia reversa escolhido é o pareamento de TV por código de 6
   dígitos** — hoje a nossa TV depende de um link com token; o concorrente
   conecta a TV digitando um código no painel. É a evolução natural do kiosk e
   é essencial para self-host em TV box caseiro (§8).

## 3. Retrato do concorrente

### 3.1 Proposta e personas

- **Posicionamento:** "sistema de karaokê profissional para restaurantes, bares e
  eventos" — "o seu karaokê no controle". Não vende só tela/fila: vende
  **operação de evento** com relatório para o dono.
- **Personas atendidas:**
  - **Quem comanda o karaokê** (apresentador / empresa de karaokê / dono da casa).
  - **Cantor** (conta grátis, perfil único).
  - **Plateia** (conta grátis, aplausos e recados).
  - **Gestor do estabelecimento** (relatórios).
  - **Anunciante** (mídia kit, banners).
- **Promessa central:** "menos papel, menos confusão, mais show redondo" — mesma
  dor descrita na nossa visão.

### 3.2 Mapa de produto

**Palco / operação**

- Fila **por rodadas** com arrastar para reordenar, "conferir rodada" antes de
  começar, encerrar rodada, trocar a música até ser chamado, o cantor pula/sai
  sozinho pelo app.
- **Dois papéis operacionais:** apresentador (acesso completo) e **cadastrador**
  (só a tela de cadastro de cantores).
- **TV (smart TV / TV box):** conexão por **código de 6 números**, tela "A vez
  de", **música de espera** (upload de MP3, volume, fade, ordem aleatória),
  **tela final de agradecimento** (imagem + música) e **QR da fila** na TV.
- **Busca:** "só versões karaokê" por padrão (com opção de ver todas), busca sem
  acento/fora de ordem, populares primeiro, colar link do YouTube; bloqueio de
  canais que não tocaram na TV *(inferido a partir da Central)*.
- **Relatório do evento:** cantores, músicas, quem cantou mais; no Profissional/
  Premium, movimento por horário, retorno do público, planilha e ranking dos mais
  aplaudidos.

**App do cantor / plateia (o "grande diferencial" deles)**

- Conta grátis com **@apelido**, **Meu QR** de identidade (o operador lê e
  cadastra com nome + favoritas).
- **Favoritas** (até 10), **histórico** "onde já cantei", posição na fila e tempo
  estimado, **notificação** quando é o próximo, troca de música pelo celular.
- **Plateia:** lê o QR da TV, acompanha a fila, manda **emojis** (somados na TV) e
  **recados de até 140 caracteres** — só no celular do cantor, com bloqueio/
  denúncia e conversa de até 72h.
- **Duetos** pelo app, **foto de perfil** na TV (com aprovação), **aniversário**,
  **conquistas/temporadas** (discos) e resumo "seu show de hoje".
- **Mapa "Karaokês na cidade"**: casas com karaokê ao vivo agora, contato e
  "como chegar".
- **Privacidade:** WhatsApp escondido por padrão, e-mail ocultável, avisos por
  casa, exclusão de conta; mídia apagada em 48h.

**Gestão / backoffice ("Central")**

- Assinantes, financeiro/Pix, suporte, funil de vendas, automações, marketing,
  blog/conteúdo, depoimentos, backup semanal no Google Drive, canais bloqueados,
  usuários e senhas da equipe.
- **Relatórios de inteligência** agregados entre casas (sem dados pessoais).

**Aquisição / ecossistema**

- **Landing de vendas** completa: hero, diferenciais, 4 passos, planos, mapa de
  decisão, FAQ, depoimentos, blog, contato/WhatsApp.
- **SEO programático:** páginas por cidade (`/karaoke/<cidade>/`), blog com dezenas
  de artigos, categorias e tags, mídia kit e página de anúncios.

### 3.3 Planos e monetização

| Plano | Preço | Limites principais |
|---|---|---|
| Teste grátis | R$ 0 / 15 dias | 3 eventos, até 20 cantores, sem cartão |
| Evento Avulso | R$ 29,90/evento (ou R$ 69,90 por 3) | 1 evento de 12h, até 20 cantores, sem fotos/moldura |
| Casa | R$ 49/mês | 1 local, 4 eventos/mês, até 20 cantores, fotos/moldura, 1 câmera |
| Profissional | R$ 97/mês | 2 locais, 8 eventos/mês, até 30 cantores, equipe sem limite, 2 câmeras |
| Premium | R$ 197/mês | 4 locais, 24 eventos/mês, até 50 cantores, 3 câmeras, ranking completo |

- **Anual:** paga 10 meses, usa 12. **Sem fidelidade.**
- **Receita secundária:** anúncios (banner no app do cantor + blog, mídia kit).
- **ECAD:** explicitamente **fora do escopo** — a licença de execução pública é da
  casa; o sistema só organiza fila/música/tela.

### 3.4 Sinais técnicos e operacionais

- App servido em páginas HTML com forte renderização no cliente (`app.html`
  concentra muitos modais). **PWA-like / "instale direto do navegador"**, sem
  loja (há menção a app Android na Play Store na Central *(inferido)*).
- **TV por código** em `/tv` (e `/tv2` citado no painel), com estado "TV já
  conectada" e "conectar outra conta".
- **Backups semanais** no Google Drive do operador; "Canais bloqueados" indica
  tratamento de vídeos do YouTube que falham na TV.
- Cookies do **Google Analytics** (com consentimento), medição própria de visitas.
- Mensagem de **resiliência offline** ("sem conexão, mostrando a última
  informação") no app/TV.

### 3.5 SEO e aquisição

- `robots.txt` bloqueia `/api/` e `/backups/`, mas **mantém as telas do app
  legíveis** de propósito (para aplicar `noindex`), e aponta o `sitemap.xml`.
- `sitemap.xml` evidencia estratégia **programática**:
  - ~15 páginas de cidade em `/karaoke/<cidade>/` com `changefreq=daily`;
  - blog com dezenas de artigos (categorias: equipamentos, gestão/faturamento,
    restaurantes, festas, músicas/dicas, karaokê na cidade);
  - páginas de conversão (`como-funciona`, `planos`, `teste-gratis`,
    `perfil-de-cantor`, verticais por segmento) e `anuncie/` + `midia-kit/`;
  - imagens OG por página (rich results).
- **Conclusão:** eles compram atenção com conteúdo e SEO, não só com o produto.
  Isso é ativo de médio prazo — e a nossa maior lacuna de aquisição.

### 3.6 Compliance e confiança

- LGPD explícito: consentimento, e-mail de confirmação, controles de privacidade
  por casa, exclusão de conta, retenção de mídia (48h).
- Idade mínima (18+) no cadastro do cantor.
- **ECAD** tratado como responsabilidade da casa (inclusive artigo no blog).
- Suporte humano por WhatsApp e chamado no painel.

## 4. Retrato do nosso projeto (estado atual)

Fontes: `README.md`, `MANIFEST.md`, `docs/engenharia/arquitetura.md`,
`docs/engenharia/auditoria-rls.md` e o código em `src/`.

- **Stack:** Next.js 16 (App Router) + Supabase (Postgres/RLS/Realtime/Auth) +
  YouTube-first; TypeScript, Tailwind + shadcn/ui, Zustand, zod, Vitest/MSW.
- **Domínio:** bar → mesas → karaokê; host cria o bar e os QRs; participante entra
  por `?bar=&mesa=` sem instalar nada; acesso **anônimo** por padrão.
- **Entrada:** preview do bar, escolha de mesa, `join_room`, modo `open`/`approval`,
  pré-aprovação de 24h só para autenticado, **pulseira de uso único** com preço
  congelado (`20261008000002`), **raio de presença** (fora do raio assiste, não
  pede — `20261003000041`).
- **Fila:** aprovar/rejeitar/reordenar (drag-and-drop), trocar música mantendo
  posição, regra de **uma música ativa** (`20261004000042`) e **no-stop/rodízio**
  com teto `max_active_songs` e item fixado (`20261014000001`).
- **Player/TV:** `/player/[codigo]?token=…` público, **kiosk isolado por token de
  capacidade** (`src/lib/rooms/playback-actions.ts:38`), gate humano obrigatório,
  avanço automático, poll de 5s como rede de segurança, player por sessão sem
  token (`20260927000029`), rotação de token pelo host
  (`rotatePlayerTokenAction`, `playback-actions.ts:280`).
- **Busca YouTube:** cadeia de credencial (chave do bar → OAuth do host → pool →
  app → dev), cache, rate limit, gate `is_dev`, diagnóstico só-`dev`.
- **Segurança:** RLS como parede primária + RPCs `security definer` + triggers
  bypass-proof; smoke de auditoria de RLS com **58 casos**
  (`scripts/smoke-rls-audit.sql`).
- **Outros:** i18n, design system com contraste AA automatizado
  (`src/lib/theme/contrast.ts`), PIX (brcode), `loading.tsx`/skeletons, `EmptyState`.
- **Licença:** MIT (self-host permitido).

**Leitura:** o **loop operacional** do MVP está fechado e a **engenharia é mais
rigorosa** que a média do mercado. O que falta é o que gera **retenção**
(app do cantor) e **receita** (cobrança/relatório) — exatamente onde o
concorrente é forte.

## 5. Matriz comparativa (feature-by-feature)

Legenda: **Sim** = implementado; **Parcial** = existe em parte; **Não** = ausente;
**?** = não observável (proprietário).

| Capacidade | Karaokê Flow (este repo) | Karaokê Brasil | Leitura |
|---|---|---|---|
| Sem instalar, roda no navegador | Sim | Sim | Paridade |
| TV/telão com vídeo + fila | Sim (kiosk por token) | Sim (TV por código) | Paridade funcional; **entrada da TV diferente** |
| Celular do apresentador controla o palco | Sim | Sim | Paridade |
| Fila por rodadas | Sim (no-stop) | Sim | Paridade |
| Reordenar (drag-and-drop) | Sim | Sim | Paridade |
| Trocar música mantendo posição | Sim | Sim (até ser chamado) | Paridade |
| Busca só de versões karaokê | Parcial (busca YouTube; filtro karaokê não é o foco) | Sim (padrão) | **Gap** |
| Busca tolerante (acento/ordem) + populares | Parcial | Sim | Gap |
| Colar link do YouTube | Parcial/em avaliação | Sim | Gap (checar) |
| Aprovação/moderação de pedidos | Sim | Sim (com auto-aprovação em planos) | Paridade |
| **1 bar → mesas** | Sim (QR por mesa) | Não observado (foco casa/evento) | **Diferencial nosso** |
| **Raio de presença (dentro/fora)** | Sim | Não observado | **Diferencial nosso** |
| **Pulseira de uso único + preço congelado** | Sim | Não observado | **Diferencial nosso** |
| Pré-aprovação de 24h | Sim | Não observado | Diferencial nosso |
| Encerrar sala / expulsar | Sim | Encerrar evento | Paridade |
| **Kiosk isolado por token de capacidade** | Sim | TV por código (equivalente) | **Diferencial de segurança** |
| **Pareamento de TV por código de 6 dígitos** | Não (link com token) | Sim | **Gap prioritário (Fase D)** |
| Música de espera (MP3) | Não | Sim | Gap |
| Tela final personalizada | Não | Sim | Gap |
| QR da fila na TV | Parcial (QR de entrada) | Sim | Gap |
| Múltiplos operadores (apresentador + cadastrador) | Não (host + dev) | Sim | Gap |
| **Conta do cantor (@ + Meu QR)** | Não (anônimo + sessão) | Sim | **Gap de retenção** |
| Favoritas / histórico do cantor | Não | Sim | Gap de retenção |
| Posição + tempo de espera no celular | Parcial (fila em tempo real) | Sim (com notificação) | Gap |
| Notificação "é sua vez" | Não observado | Sim | Gap |
| Reações (emojis) na TV | Não | Sim | Gap |
| Recados (140 chars) | Não | Sim | Gap |
| Duetos | Não | Sim | Gap |
| Fotos/vídeos com moldura | Não | Sim | Gap |
| Câmera do palco (celular no tripé) | Não | Sim | Gap |
| Conquistas/temporadas | Não | Sim | Gap |
| Aniversariantes | Não | Sim | Gap |
| Mapa público "karaokês na cidade" | Parcial (mapa interno de presença) | Sim | Gap de aquisição |
| Relatório do evento para o dono | Não | Sim | **Gap comercial** |
| Planos/assinatura/avulso | Não (só PIX de doação) | Sim | **Gap comercial** |
| Central/backoffice | Parcial (dashboard) | Sim (completo) | Gap (se virar SaaS) |
| Landing de vendas + SEO + blog | Não (Tela 1 é entrada do app) | Sim | **Gap de aquisição** |
| Anúncios/mídia kit | Não | Sim | Fora de foco |
| LGPD/consentimento/exclusão | Sim (consent, i18n) | Sim | Paridade |
| ECAD (orientação) | Disclaimers no doc | Sim (blog) | Oportunidade de conteúdo |
| **Open-source / self-host** | **Sim (MIT)** | Não | **Diferencial nosso** |
| **RLS auditado / banco-como-parede** | **Sim (58 casos)** | ? | **Diferencial de engenharia** |
| **Design system + AA + i18n** | Sim | ? | Diferencial de qualidade |
| **YouTube-first com cota por host** | Sim | Sim (equivalente) | Paridade |

## 6. Gaps priorizados

Priorização por **impacto em receita/retenção × esforço** e alinhamento ao modelo
híbrido (self-host + camada comercial).

### P0 — destravam receita / são base de tudo

1. **Pareamento de TV por código (`/tv`)** — reduz atrito do kiosk e habilita o
   self-host no TV box; pré-requisito para "chegou na casa, ligou a TV".
   *Esforço médio. Spec na Fase D.*
2. **Monetização** — assinatura/avulso (além do PIX de doação); sem isso o modelo
   híbrido não se sustenta. *Esforço alto (billing + planos + gate).*
3. **Relatório do dono** — cantores, músicas, pico, retorno; é o argumento de
   renovação/contrato que o concorrente usa. *Esforço médio.*
4. **Busca karaokê-first explícita + busca tolerante** — paridade de descoberta e
   menos "música errada na TV". *Esforço baixo/médio.*

### P1 — retenção (app do cantor mínimo)

5. **Conta do cantor**: `@`, favoritas (10), histórico, posição/tempo na fila e
   notificação de "é sua vez". *Esforço alto; maior efeito de rede.*
6. **Multi-operador** (apresentador + cadastrador). *Esforço médio.*
7. **QR da fila na TV + música de espera + tela final.** *Esforço médio.*
8. **Reações/recados** (engajamento da plateia). *Esforço médio.*

### P2 — aquisição e ecossistema

9. **Landing de vendas separada** (sem quebrar a Tela 1 como entrada do app) +
   SEO/blog/cidades. *Esforço alto; ativo de médio prazo.*
10. **Fotos/vídeos com moldura + câmera de palco.** *Esforço alto.*
11. **Conquistas/aniversariantes/mapa público.** *Esforço médio/alto.*
12. **Central/backoffice completo.** Só faz sentido quando houver base de clientes.

## 7. Estratégia de diferenciação (híbrido / self-host)

### 7.1 Onde brigamos de frente (paridade necessária)

Fila/rodízio, TV/telão, busca karaokê-first, app do cantor mínimo, relatório do
dono e monetização. Sem isso não há conversa — é o "custo de entrada" que o
concorrente já provou.

### 7.2 Onde **não** brigamos (evitar entrar no jogo deles)

- **Rede de cantores entre casas + mapa público + conquistas + anúncios**: é
  efeito de rede e operação de mídia; caro de replicar e de baixo retorno para o
  nosso estágio.
- **Central/backoffice completo**: só depois de tração comercial.
- **Catálogo licenciado**: manter YouTube-first reversível (ADR-001).

### 7.3 Três apostas defensáveis

1. **Operação por mesa/presença + controle de acesso no local.** QR por mesa,
   raio de presença e **pulseira de uso único com preço congelado** são um
   "controle de ingresso da noite" que o concorrente não modela. Vender como
   **operação da casa** (quem pode pedir, quanto custa, qual mesa) — não só fila.
2. **Privacidade e robustez como selo.** RLS auditado, anonimato arquitetural,
   LGPD-first e kiosk isolado podem virar **argumento comercial** ("seus dados e
   seu link de TV não vazam") e material de conteúdo, algo que o concorrente não
   demonstra publicamente.
3. **Self-host / TV box + MIT.** Para o nicho de apresentadores técnicos e casas
   com infraestrutura própria, "roda no meu servidor" é diferencial real — e é o
   seu caso de uso. O pareamento por código é a peça de UX que torna isso
   plug-and-play.

### 7.4 Posicionamento em uma frase

> "O karaokê da casa com controle de verdade: a fila no celular, a TV ligando por
> código, e a operação por mesa/presença — aberto para rodar no seu próprio
> servidor, com privacidade por padrão."

## 8. Alvo de engenharia reversa: pareamento de TV por código

**O que o concorrente faz (observado):** a TV abre `karaokebrasil.net.br/tv`,
mostra **6 números**; o painel do apresentador tem "Conectar TV" e digita esses
números para parear (sem login e sem link na TV). Há estado de "TV já conectada"
e troca de conta.

**Por que importa para nós:** hoje a TV depende de um **link com token**
(`/player/[codigo]?token=…`, ver `playback-controls.tsx:82`). O link funciona,
mas é ruim para o self-host em TV box (digitar URL longa na TV) e expõe um
credencial na barra de endereço. O pareamento resolve os dois: a TV só mostra um
código curto e o painel autoriza.

**Decisão já tomada com o dono do produto (2026-12-01):**

- Página da TV em **rota nova `/tv`** (coerente com o concorrente e com o kiosk).
- **Coexistência** com o link por token atual (`?token=` continua funcionando).
- A TV pareada autentica por **`device_token` em cookie httpOnly** (nunca token
  de capacidade na URL).

**Próximo passo (Fase D):** especificação em
`docs/engenharia/tv-pairing-por-codigo.md` com tabela `tv_pairings`, RPCs
`tv_create_pairing`/`tv_pairing_status`/`tv_claim_pairing`/`tv_revoke_pairing`,
overload de `player_room_id`/`get_player_state`/`claim_next_song`/
`release_current_item` com `p_device_token`, rate-limit, TTL curto, uso único,
revogação e smoke SQL. Não implementar nada antes da spec.

**Relação com decisões existentes (não contradizer sem revisão):**

- A [auditoria de RLS](../engenharia/auditoria-rls.md) §7 já registra que o
  `player_token` na URL é a credencial que o F2 expunha e que o **pareamento por
  código de 6 dígitos + cookie `HttpOnly` é a correção de raiz** (previsto como
  "Fase 9"). O README (linha do Roadmap) repete isso.
- O [ADR-002](../decisions/ADR-002-player-isolated-by-token-and-kiosk-only.md)
  está `Accepted` com o modelo **B (token de capacidade na URL) + E (gate
  humano)** e rejeitou, na época, a **alternativa C ("sessão dedicada / login
  temporário p/ TV via código curto")** por complexidade e UX (parear a cada troca
  de dispositivo). **Diferença importante:** o que propomos aqui **não é login**
  (sem conta/sessão de usuário): é um **credencial de dispositivo** (cookie
  `HttpOnly`), revogável, com TTL curto e uso único — mais próximo de um
  "token de capacidade Sem estado no browser visível" do que de uma sessão.
- **Portanto:** a Fase D deve vir acompanhada de um **novo ADR (ou emenda ao
  ADR-002)** registrando que o pareamento por código **substitui o token em URL
  como caminho principal** (mantendo `?token=` só como compatibilidade/legado).
  Não implementar a Fase D sem esse registro.

## 9. Auditoria UX/UI da landing (competidor × nossa Tela 1)

> Baseada em estrutura/texto (não em pixel — ver limitação §1).

### 9.1 O que o concorrente faz bem

- **Hierarquia de vendas:** hero com promessa clara, prova visual do produto
  (mock da TV/fila), CTA duplo ("Testar grátis" + "Ver como funciona") e microcopy
  de redução de risco ("sem instalar", "sem cartão").
- **Prova de mecanismo:** "4 passos", "por dentro" (telas reais), relatório do
  gestor e FAQ longo — responde objeção antes do contato.
- **Cobertura de intenção de busca:** planos, segmentos (bares/eventos/festa/casa)
  e cidades; tudo interligado por CTA e rodapé.
- **Conversão de baixa fricção:** WhatsApp flutuante, formulário curto, teste sem
  cartão, mapa de decisão de plano.

### 9.2 Nossa Tela 1 hoje

- `src/components/onboarding/onboarding.tsx` é uma **bifurcação de entrada** ("Quero
  cantar" central; "Sou dono" no canto), com banner de consentimento LGPD. Isso é
  **correto para o app** (spec §2.5.1 proíbe marketing na Tela 1), mas **não é uma
  landing de aquisição**.
- Consequência: quem chega de fora não entende a proposta em 5 s nem tem caminho
  de "testar/contratar" — o concorrente tem.

### 9.3 Recomendação

- **Manter `/` como entrada do app** (spec) e criar uma **landing de vendas em
  rota própria** (ex.: `/inicio` ou reaproveitar `/sobre`) com: hero, diferenças
  (mesa/presença/pulseira/self-host/privacidade), 4 passos, provas de tela, planos,
  FAQ e CTA — sem tocar na Tela 1.
- Reaproveitar tokens do design system (`docs/design/design-system.md`), manter AA
  e `prefers-reduced-motion`, e não introduzir cor crua (skill `ux-ui-review`).
- **Pendência de evidência:** screenshots em 375/768/1440 e axe (WCAG 2.2 AA) da
  landing nova ficam para quando ela existir; a Tela 1 atual já foi auditada em
  2026-10-15 (ver `TODO.md` §"Correções UX/UI").

## 10. Recomendações e sequência

1. **Agora:** fechar este dossiê (Fase A) e a spec do pareamento de TV (Fase D),
   com o pareamento como primeira entrega de produto.
2. **Em seguida:** monetização + relatório do dono (P0 comercial) e busca
   karaokê-first (P0 barato).
3. **Depois:** app do cantor mínimo (P1) e multi-operador.
4. **Por último:** landing/SEO e engajamento da plateia (P2), quando houver base.
5. **Sempre:** manter o selo de engenharia (RLS/AA/self-host) **visível** na
   comunicação — é o que nos diferencia.

## 11. Fontes consultadas

- Landing: `https://karaokebrasil.net.br/`
- App (HTML público): `https://karaokebrasil.net.br/app.html`
- TV: `https://karaokebrasil.net.br/tv`
- Como funciona: `https://karaokebrasil.net.br/como-funciona.html`
- Planos: `https://karaokebrasil.net.br/planos.html`
- Perfil de cantor: `https://karaokebrasil.net.br/perfil-de-cantor.html`
- `https://karaokebrasil.net.br/robots.txt` e `https://karaokebrasil.net.br/sitemap.xml`

## 12. Apêndice — inventário de evidências

| Evidência | Onde foi observada | Uso no dossiê |
|---|---|---|
| Código de 6 números na TV + "Conectar TV" no painel | `/tv`, `app.html`, landing | §3.2 e §8 |
| Planos/preços e limites | `planos.html` e landing | §3.3 |
| App do cantor/plateia (favoritas, recados, duetos, conquistas) | `perfil-de-cantor.html`, landing, `app.html` | §3.2 |
| Papéis apresentador × cadastrador | `app.html` | §3.2 |
| Música de espera/tela final/QR da fila | `app.html` | §3.2 |
| SEO programático (cidades, blog, mídia kit) | `sitemap.xml`, `robots.txt` | §3.5 |
| ECAD fora do escopo / 18+ / retenção 48h | `planos.html`, `perfil-de-cantor.html` | §3.6 |
| Nosso kiosk por token | `src/lib/rooms/playback-actions.ts:38`, `playback-controls.tsx:82` | §4 e §8 |
| Nosso RLS auditado | `docs/engenharia/auditoria-rls.md`, `scripts/smoke-rls-audit.sql` | §4 e §7 |

---

> **Nota legal/ética:** esta análise usa apenas conteúdo público, para fins de
> estudo competitivo e decisão de produto. Não replica marca, textos, imagens ou
> código de terceiros; comportamentos observados são reimplementados do zero, com
> design e engenharia próprios.
