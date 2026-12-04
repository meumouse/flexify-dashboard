# Planejamento — Flexify Dashboard 2.1.0 em Vue

> **Situação:** em execução desde 01/12/2026, na branch `release/2.1.0`. As decisões da seção 9 seguem a coluna "Recomendação". O andamento de cada fase está na seção 11.
> **Objetivo:** um painel administrativo rápido, com cara de aplicativo no celular e o visual do [TailAdmin](https://demo.tailadmin.com/), feito para gerir principalmente lojas WooCommerce, mas que também funcione sem o WooCommerce.
> **Stack:** Vue 3.5 · Pinia · TypeScript 6 · Tailwind CSS v4 · Vite · WordPress REST (API First) · Vitest · Playwright.
> **Base analisada (01/12/2026):**
> - esta branch (`99008b6`), a `main` / tag `v2.0.0` (`220bd59`) e o último Vue desta branch (`d02428b`);
> - o Account Genius 3.0.2;
> - os plugins irmãos Flexify Checkout 5 e 6, Flexify Checkout Pro, Sellback, HubGo, Joinotify, Bling ERP, Headpress, Inter Empresas e Account Genius;
> - [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance), consultado pelo CLI `modern-web-guidance`.

---

## 1. Ponto de partida

### 1.1 O que foi publicado

A versão pública é a **2.0.0**: tag `v2.0.0`, que é a própria `main`, em Vue com Tailwind v3. Os números "3.0.0" e "4.x" que aparecem nos commits desta branch **nunca foram publicados**. O cabeçalho do plugin já está em 2.1.0 (alteração ainda não commitada).

Duas consequências:

- A 2.1.0 **não precisa manter nada da fase React**.
- A 2.1.0 **precisa manter** a API pública de cartões da 2.0.0 (`framework: 'vue' | 'html'`, filtros `flexify-dashboard/dashboard/*/register`).

### 1.2 Quatro fontes de código e o que cada uma dá

| Fonte | Vale reaproveitar | Não vale |
|---|---|---|
| **Account Genius** (`app/src/shared`, `customer/`) | **Toda a fundação.** Stack idêntica à pedida (Vue 3.5, Pinia 4, vue-router 5, TS ~6.0.3 + `vue-tsc`, Tailwind 4.3, Vite 8). Kit de 73 componentes já no estilo TailAdmin, cliente REST tipado, composables, casca com sidebar recolhível, **barra inferior, sheet "Mais", safe areas, `dvh`, `theme-color`, view transitions**, gráficos em SVG, e Playwright + WP-CLI + axe | Componentes específicos de cliente Woo (OrderCard, CreditCard…), o prefixo `ag:` e as variáveis `--ag-*` geradas por PHP |
| **`d02428b`** (último Vue puro desta branch) | **Lógica de negócio** das telas já escritas em Vue: editor de produto (variações, arquivos, vinculados), editor de pedido, cupons, atributos, tags, registro de cartões do dashboard, configurações | O kit `Fd*` (o do Account Genius é mais completo e já em TS), e cerca de 93 pontos que leem o HTML do WordPress |
| **`HEAD`** (React) | **Especificação** do que foi feito em outubro e novembro: menu, barra e avisos como dado, modal de mídia próprio, quadro de pedidos, calendário de posts, sessões de usuário, configurações agrupadas, modo manutenção, esqueletos. Também os módulos puros de `app/src/shared` e `react/lib` | O código de componente React |
| **`HEAD`** (PHP e CSS) | **Tudo**: rotas API First (`AdminMenu`, `AdminBar`, `WpNotices`, `UserSessions`, `InstalledPlugins`, `MaintenanceMode`, extensões Woo), arquitetura de camadas CSS (`wordpress-base`, `fd-isolation-scope`), escala tipográfica, ícones | — |

### 1.3 Decisão de base

O frontend novo nasce **da fundação do Account Genius**. As telas são montadas com a **lógica de `d02428b`** e o **comportamento descrito pelo React do `HEAD`**. O backend é o **PHP do `HEAD`**.

A `main` não entra como base: ela é anterior a todo o trabalho de TailAdmin.

---

## 2. Economia de tokens de LLM

O plano é desenhado para que a LLM escreva o mínimo possível.

1. **Copiar, não redigitar.** Código que já existe entra por `git checkout <commit> -- <path>` ou `cp`, nunca reescrito pela LLM. Isso vale para o kit do Account Genius, a lógica de `d02428b` e os módulos puros do `HEAD`.
2. **Codemods em script.** Transformações mecânicas viram scripts Node em `scripts/codemods/`, rodados e versionados, e não edições arquivo a arquivo:
   - tirar o prefixo `ag:` das classes;
   - trocar `--ag-*` por `--fd-*`;
   - renomear `Fd*` para os nomes do kit;
   - trocar os caminhos `react/main/*.tsx` no PHP.
3. **Tokens por extração.** Os valores padrão das variáveis `--ag-*` vêm da execução do `Component_Schema` / `Preset_Registry` do Account Genius via WP-CLI, despejados num arquivo CSS estático. Ninguém transcreve 164 variáveis à mão.
4. **Especificação curta por tela.** Antes de portar uma tela, gerar uma lista de comportamentos (10 a 30 linhas) a partir do React, e não reler o componente inteiro a cada passo. A lista vira o roteiro do teste e2e daquela tela.
5. **Uma tela por sessão e por commit**, com o contexto limitado aos arquivos dela.
6. **Testes de padrão por texto** (já existem em `HEAD`) para segurar as regras sem revisão manual.

---

## 3. Stack e decisões de arquitetura

| # | Tema | Decisão |
|---|---|---|
| A1 | Framework | Vue 3.5, SFC `<script setup lang="ts">` |
| A2 | Tipos | **TypeScript 6** + `vue-tsc` (combinação já validada no Account Genius). O `HEAD` usa TS 7, que fica até a remoção do React em projeto separado ou é rebaixado para 6 na Fase 0 |
| A3 | Build | Vite 8 + `@vitejs/plugin-vue`; uma entrada por tela do wp-admin + `manifest.json` lido pelo PHP (mesmo contrato do `HEAD`) |
| A4 | Estado | **Pinia** para estado de aplicação: sessão, preferências, sidebar, tema, layout do dashboard |
| A5 | Dados do servidor | Pinia + camada de cache (ver D1): deduplicação, *stale-while-revalidate*, invalidação após mutação, paginação com `X-WP-Total` |
| A6 | Primeira pintura | O PHP imprime o *boot payload* em `<script type="application/json">` (menu, avisos, barra, usuário, permissões, módulos ativos), como no `HEAD` e no Account Genius. A tela inicial não faz request |
| A7 | Rotas | `vue-router` com histórico em hash dentro de cada tela (`#/order/123`), mantendo os redirecionamentos do PHP |
| A8 | Primitivos de sobreposição | **Plataforma nativa**, sem biblioteca headless: `<dialog>` + `showModal()` com `closedby`, `popover`, CSS anchor positioning (com fallback), `inert`. Ver seção 5 |
| A9 | Estilo | Tailwind v4 **sem prefixo**, dentro da arquitetura de camadas do `HEAD` ([arquitetura-css.md](arquitetura-css.md)). Tokens em `@theme` + `:root` com `--fd-*`. TailAdmin como referência de cada componente |
| A10 | Ícones | Ver D3 |
| A11 | Gráficos | Ver D2 |
| A12 | i18n | `wp.i18n` (`__`, `_n`, `sprintf`), extraído para POT; o extrator passa a ler `.vue` e `.ts` |
| A13 | WooCommerce opcional | Módulo `woocommerce` carregado só com `class_exists('WooCommerce')`: rotas, entradas, itens de menu, widgets e categoria "E-commerce" do dashboard. Sem o Woo, nada disso é registrado nem baixado |
| A14 | Testes | Vitest + `@vue/test-utils` + happy-dom (unidade e componente); **Playwright + axe** (e2e, seção 7) |
| A15 | Suporte a navegador | *Baseline widely available* sem fallback; *newly available* com o fallback que o guia indicar. Política escrita no AGENTS.md |

---

## 4. Estrutura de pastas

```
app/
  src/
    core/            # api client, boot payload, i18n, router helpers, errors (ex-Account Genius shared/api, i18n)
    stores/          # Pinia: session, preferences, shell, dashboard-layout
    composables/     # useResource/useQuery, useMediaQuery, useColorScheme, useViewTransition, useToasts…
    ui/              # kit — único lugar com controle HTML nativo
    charts/
    shell/           # desktop: Sidebar, Topbar, CommandPalette, Notifications, WpToolbar
                     # mobile:  TabBar, MoreSheet, NavigationDrawer, PageBar
    widgets/         # plataforma de widgets: registry, renderers declarativos, compat 2.0.0
    modules/
      dashboard/  posts/  media/  comments/  users/  roles/  plugins/  menus/
      settings/  database/  activity/  notices/  login/  frontend/  design-system/
      woocommerce/   # products, orders, coupons, attributes, tags — só com Woo ativo
    entries/         # uma entrada por tela do wp-admin
    styles/
    shared/          # puro, sem framework (vem do HEAD)
  e2e/               # Playwright: specs, fixtures WP-CLI, page objects
admin/src/
  Rest/              # rotas (HEAD) + novas
  Widgets/           # contrato PHP de widgets + integrações com plugins irmãos
```

---

## 5. Experiência: mobile como aplicativo, desktop denso

Diretrizes vindas do `modern-web-guidance`; cada guia é lido de novo na fase que o usa.

| Tema | Guia | Aplicação |
|---|---|---|
| Barra inferior e navegação | `navbar`, `content-first-noise-reduction` | `TabBar` do Account Genius: até 4 destinos + "Mais", com contadores. Some com o teclado aberto |
| Menu lateral no celular | `navigation-drawer` | `<dialog>` com `showModal()` quando é só gaveta; `popover="manual"` + `role="dialog"` quando também é sidebar no desktop |
| Lista → detalhe no celular | `stack-drill-down`, `directional-navigation-transitions` | Pedido, produto e usuário abrem como pilha com voltar por gesto. Uma entrada de histórico por nível, `document.title` atualizado, `inert` nas camadas escondidas |
| Modal e sheet | `dialog`, `platform-controls-dismiss-dialog`, `light-dismiss-a-dialog` | `showModal()`; sem `role="dialog"`/`aria-modal`/focus trap manuais; `closedby="any"` onde clicar fora fecha, `"none"` com confirmação em formulário com alteração pendente; foco no botão seguro em confirmação destrutiva; não travar a rolagem com `overflow:hidden` no `body` |
| Menus e filtros | `viewport-aware-dropdowns`, `menu`, `position-aware-tooltips` | `popover` + anchor positioning com `position-try-fallbacks`; respeitar as restrições do polyfill |
| Áreas seguras e viewport | `form-factor-adaptation`, `responsive-design` | `env(safe-area-inset-*)`, `dvh`, alvos de toque ≥ 44 px, `min-block-size` em vez de altura fixa, nada de `overflow-x:hidden` no `body` |
| Componentes que se adaptam | `size-aware-styling`, `css-layout` | **Container queries** nos cartões e widgets: o mesmo widget serve a coluna larga e a estreita |
| Tabelas | `responsive-table`, `sortable-table` | `<table>` semântico, cabeçalho fixo, empilhamento por `@container` com rótulo por célula |
| Transições | `same-document-transitions`, `motion` | `startViewTransition` entre rotas e lista → detalhe; nomes só no elemento acompanhado; foco gerenciado; `prefers-reduced-motion: no-preference` para ligar movimento |
| Tema | `dark-mode`, `dark-mode-toggle`, `color` | `color-scheme` em `:root`, tokens claro/escuro, `accent-color`, `scrollbar-color`, `theme-color` sincronizado |
| Desempenho | `performance`, `identify-inp-causes`, `break-up-long-tasks`, `defer-rendering-heavy-content`, `interactions-in-complex-layouts` | Boot payload contra LCP; `scheduler.yield()` em tarefas de 50–250 ms e Worker acima disso (CSV, editor de imagem); `content-visibility:auto` + `contain-intrinsic-size` **só abaixo da dobra**; gráficos carregados sob demanda |
| Formulários | `forms`, `validate-input-after-interaction` | Erros só depois da interação; `autocomplete` correto; 422 do REST mapeado por campo |

**Desktop (1024–1440 px e acima):** sidebar TailAdmin de 290 px recolhível para 90 px com expansão no hover, barra superior com busca ⌘K, grade densa de widgets, painéis laterais (`Sheet`) em vez de troca de página para edições rápidas.

**PWA (opcional, ver D4):** `manifest` com `scope` em `/wp-admin/` para instalar na tela inicial. Sem *service worker* de cache offline nesta versão.

---

## 6. Widgets do dashboard

### 6.1 Contrato

Três formas de registrar, todas resolvidas pelo mesmo `widgets/registry`:

1. **Declarativo em PHP (novo, recomendado para os plugins irmãos).**
   - Filtro `flexify_dashboard/widgets` com `id`, `title`, `category`, `capability`, `plugin` (slug), `source` (rota REST + parâmetros), `renderer` e `size`.
   - Renderers prontos do kit: `kpi`, `kpi-group`, `series`, `donut`, `list`, `table`, `checklist`, `status`.
   - O plugin irmão **não envia JavaScript**: o widget é dado, desenhado pelo kit do Flexify. Esse é o padrão `shared/nodes` + `cards` do Account Genius.
2. **Componente Vue** (`framework: 'vue'`), pela API JS `window.flexifyDashboard.dashboard.registerCard`, compatível com a 2.0.0.
3. **HTML** (`framework: 'html'`), compatível com a 2.0.0.

Regras comuns:

- O widget só aparece se o plugin estiver ativo **e** o usuário tiver a capacidade exigida.
- Os dados carregam sob demanda, com cache e esqueleto do tamanho final, sem CLS.
- Rota lenta (por exemplo `GET /admin/webhooks` do Inter, que chama o banco) **não** pode ser fonte de widget.

### 6.2 Widgets propostos

Legenda da fonte: ✅ rota existente · 🆕 rota nova no plugin irmão.

| Plugin | Widget | Fonte |
|---|---|---|
| **Flexify Checkout 6** | Funil do checkout (sessões por etapa, convertidas, abandonadas) | ✅ `flexify-checkout/v1/admin/logs/stats` |
| | Saúde do checkout (erros, avisos, pagamentos recusados, top erros) | ✅ mesma rota |
| | Pagamentos recusados por método e cupons recusados | ✅ mesma rota |
| **Flexify Checkout Pro** | Licença e ofertas ativas | ✅ `/pro/license`, `/admin/offers` |
| | Conversão de ofertas | 🆕 exige gravar a oferta aceita no pedido + `/admin/offers/stats` |
| **Flexify Checkout 5** (legado) | Aviso "migre para o 6" | só `is_plugin_active` |
| **Sellback** | Receita recuperada, taxa de recuperação, valor abandonado | ✅ `sellback/v1/admin/analytics/summary` |
| | Abandonados vs recuperados no tempo | ✅ `/admin/analytics/timeseries` |
| | Últimos carrinhos abandonados | ✅ `/admin/carts?status=abandoned&per_page=5` |
| | Desempenho por canal/fluxo | ✅ `/admin/analytics/breakdown` |
| **Joinotify** | Mensagens WhatsApp por status | ✅ `joinotify/v1/admin/history/bootstrap` |
| | Tendência de envio 7/30 dias | 🆕 `/admin/stats?days=` |
| | Falhas recentes com reenviar | ✅ `/admin/history?status=failed`, `/admin/history/resend` |
| | Fila (devidos vs agendados) | ✅ `/admin/queue/bootstrap` |
| **Bling ERP** | Conexão e sincronização por entidade | ✅ `wc-bling-erp/v1/admin/dashboard/bootstrap` |
| | Fila e erros de hoje | ✅ mesma rota |
| | NF-e/NFS-e por status | ✅ mesma rota |
| | Saúde dos webhooks com retentar | ✅ mesma rota + `/admin/webhook-events/retry` |
| **Headpress** | Webhooks de revalidação | ✅ `headpress/v1/admin/webhooks/stats` |
| | Saúde do headless | ✅ `/admin/health` |
| | Busca da loja (termos, sem resultado, tendência) | ✅ `/admin/search/overview`, `/admin/search/phrases` |
| **Inter Empresas** | Pix/boleto pendentes, pagos, expirados (7/30 dias) | 🆕 `wc-inter/v1/admin/stats` |
| | Vencendo em breve | 🆕 mesma rota |
| | Saúde da integração (conexão, certificado, webhook) | 🆕 `/admin/health`, lendo só a option de estado |
| **HubGo** | Envios em trânsito | 🆕 `hubgo/v1/stats` (ou WC REST por status `shipped-order`) |
| | Entregas atrasadas | 🆕 `hubgo/v1/stats/deliveries` |
| | Integrações (Melhor Envio, Frenet, Joinotify) | ✅ `hubgo/v1/integrations` |
| **Account Genius** | Módulos e licença do painel do cliente | ✅ `account-genius/v1/admin/modules`, `/admin/license` |
| | Checagem de configuração | ✅ `/admin/tools/status` |
| | Adoção de login Google/WhatsApp | 🆕 `/admin/stats` |

**Nativos do Flexify** (vêm de `d02428b`/`HEAD`):

- **Visão geral:** visitas, páginas mais vistas, países, referências, usuários, posts recentes e agendados, saúde do servidor.
- **E-commerce, só com Woo:** receita, pedidos, ticket médio, comparação de período, canais, produtos mais vendidos, estoque baixo, pedidos aguardando ação.

---

## 7. Testes

| Camada | Ferramenta | O que cobre |
|---|---|---|
| Puro | Vitest | `shared/` (preço, variações, datas, CSV, editor de imagem), registro de widgets, normalização da API 2.0.0 |
| Componente | Vitest + `@vue/test-utils` + happy-dom | kit, stores, composables |
| Padrão | Vitest lendo o código como texto (`HEAD`) | ícone sem arquivo, raio e fonte fora da escala, controle nativo fora de `ui/`, prefixo `ag:` esquecido, leitura de markup do WordPress (`DOMParser`, `#adminmenu`, `#wpadminbar`) |
| Orçamento | Vitest sobre o `manifest` (do Account Genius) | tamanho por entrada, CSS sem vazamento de escopo |
| **E2E** | **Playwright + axe**, contra o site Local via **WP-CLI** (fixtures PHP criam os dados, definem o cookie de login e fazem backup/restore das options; nenhuma senha digitada) | fluxos de cada tela |

Detalhes do e2e:

- **Projetos:** 375 px (celular), 768 px (tablet), 1440 px (desktop), as três larguras do AGENTS.md.
- **Matriz:** **com WooCommerce** e **sem WooCommerce** (desativado por WP-CLI no *setup*). A segunda garante que nada quebra nem aparece sem o Woo.
- **Plugins irmãos:** um spec por integração, com o plugin ativo e com ele inativo.
- **Toda spec** roda `axe` na tela e confere que não há rolagem horizontal.
- **Desempenho:** um spec mede LCP/INP/CLS no dashboard e na lista de pedidos via `PerformanceObserver` e falha acima do orçamento.
- **CI:** Vitest + `vue-tsc` + build em todo push. E2E local, como no Account Genius; e2e em CI fica para a decisão D5.

---

## 8. Fases

Cada fase fecha com `vue-tsc --noEmit && vitest run && vite build && playwright test` (os specs daquela fase), as telas conferidas nas três larguras e nos dois temas, e um commit sem linha de coautoria.

### Fase 0 — Fundação
- Branch `release/2.1.0` a partir do `HEAD`.
- Trazer do Account Genius `package.json` (deps), `vite.config.ts`, `tsconfig`, `playwright.config.ts`, `e2e/support/*`, testes de orçamento; ajustar nomes.
- TS 6 + `vue-tsc`; React continua compilando até a Fase 9 (por entrada, como na migração anterior).
- `languages/generate-pot-cli.js` lê `.vue`. `tests/source-tree.ts` lê `.vue`, e cada teste de padrão é **provado com uma violação inserida**.
- AGENTS.md: stack Vue, política de navegador (A15), regras de documentação (TSDoc em toda API pública: kit, stores, composables, contrato de widgets).
- **Verifica:** build com uma entrada Vue vazia; um e2e "abre o wp-admin e vê o ponto de montagem" nas três larguras, com e sem Woo.

### Fase 1 — Tokens e kit
- Copiar `shared/ui`, `shared/icons`, `shared/charts`, `shared/composables` e `shared/nodes` do Account Genius. Codemod: sem `ag:`, `--ag-*` → `--fd-*`.
- Extrair por WP-CLI os valores padrão das variáveis e fundir com os tokens TailAdmin do `HEAD` (`#008aff` continua a cor de destaque).
- Revisar cada sobreposição contra a seção 5 (dialog, popover, anchor, sheet).
- Remover os componentes de cliente Woo que não servem ao admin.
- Página **design system** como vitrine de todos os componentes, com *snapshot* visual no Playwright.
- **Verifica:** testes de componente + axe na vitrine nas três larguras.

### Fase 2 — Núcleo de dados
- `core/api` (cliente do Account Genius), boot payload, Pinia (`session`, `preferences`, `shell`), camada de cache (D1), i18n, erros, toasts, confirmação.
- **Verifica:** testes de unidade do cliente (nonce, 422 por campo, paginação, abort); e2e lendo o boot payload sem request inicial.

### Fase 3 — Casca
- **Desktop:** Sidebar (290/90, hover, favoritos, redimensionar opcional), Topbar, ⌘K, notificações, barra do WordPress vinda de `AdminBar`, menu de `AdminMenu`, avisos de `WpNotices`.
- **Celular:** TabBar, MoreSheet, gaveta, PageBar com voltar, safe areas, `theme-color`, view transitions.
- **Verifica:** e2e de navegação nos três tamanhos; e2e "voltar" por histórico no celular; padrão "sem leitura de markup" verde.

### Fase 4 — Dashboard e plataforma de widgets
- `widgets/registry`, filtro PHP `flexify_dashboard/widgets`, renderers declarativos, compatibilidade com a API 2.0.0 (`vue`/`html`, aliases de categoria).
- Grade com container queries, personalização do layout salva no servidor, widgets nativos de Visão geral.
- Atualizar [dashboard-card-api.md](dashboard-card-api.md).
- **Verifica:** e2e registrando um widget de cada forma; widget some sem a capacidade; orçamento de LCP/CLS.

### Fase 5 — WooCommerce (módulo opcional)
- Lógica de `d02428b` (produtos, editor com variações, pedidos, editor de pedido, cupons, atributos, tags) sobre o kit novo.
- Comportamentos do `HEAD`: quadro de pedidos, pedido em "folha", filtros, lista em cartões, pilha no celular.
- Widgets de e-commerce.
- **Verifica:** e2e de criar/editar produto variável, mudar status de pedido, filtrar; matriz sem Woo confirma que nada disso aparece.

### Fase 6 — Conteúdo
Posts (lista + calendário), mídia (biblioteca, modal próprio, editor de imagem com Worker), comentários.

### Fase 7 — Administração
Usuários (sessões), funções, plugins, construtor de menu, configurações (agrupadas, Salvar fixo), banco, registro de atividade, avisos, login (imagem, modo manutenção), barra do frontend.

### Fase 8 — Widgets dos plugins irmãos
- Integrações em `admin/src/Widgets/Integrations/<Plugin>` (ver D6), declarativas, cada uma protegida por `is_plugin_active` + versão mínima + capacidade.
- Primeiro as que usam rota existente (Flexify Checkout 6, Sellback, Bling, Headpress, Joinotify, Account Genius). Depois as que pedem rota nova, abertas como tarefa no repositório de cada plugin (Inter, HubGo, Joinotify `stats`, Account Genius `stats`, Checkout Pro ofertas).
- **Verifica:** um e2e por integração, ativo e inativo.

### Fase 9 — Desempenho, limpeza e release
- Auditoria de INP/LCP/CLS com os guias de desempenho; `content-visibility` nas listas longas; gráficos sob demanda; orçamento por entrada.
- PWA (se D4).
- Remover `app/src/react` e todas as dependências React; voltar a um único TypeScript.
- Regenerar POT/PO/MO.
- Atualizar AGENTS.md, [componentes.md](componentes.md), [design-system.md](design-system.md), [arquitetura-css.md](arquitetura-css.md), [desenvolvimento.md](desenvolvimento.md). Marcar [planejamento-frontend-react.md](planejamento-frontend-react.md) como substituído.
- Changelog e release **2.1.0**.

---

## 9. Decisões em aberto

| # | Tema | Recomendação | Alternativa |
|---|---|---|---|
| D1 | Cache de dados do servidor | **Pinia Colada** (camada oficial de *data fetching* do Pinia: cache, deduplicação, SWR, invalidação), mantendo "Pinia" como única família | `@tanstack/vue-query`; ou só o `useResource` do Account Genius, sem cache |
| D2 | Gráficos | **SVG do Account Genius** para sparkline, barra, área e donut (leve); **ApexCharts carregado sob demanda** só nos gráficos grandes do dashboard e do Woo, como no TailAdmin | Só SVG próprio; ou só ApexCharts |
| D3 | Ícones | **Boxicons 3** (`@boxicons/vue`), com registro estático como no Account Genius: mesmo conjunto dos produtos irmãos | Manter os SVGs de `assets/icons` com máscara CSS |
| D4 | PWA | Só `manifest` instalável nesta versão | Nenhum; ou com *service worker* |
| D5 | E2E em CI | Local nesta versão (como no Account Genius); CI com `wp-env` numa versão seguinte | `wp-env` já na 2.1.0 |
| D6 | Onde mora a integração com plugins irmãos | **No Flexify** para a 2.1.0 (`Widgets/Integrations/*`, protegido por versão), migrando para cada plugin depois | Cada plugin registra o próprio widget pelo filtro desde já (exige releases dos nove) |

---

## 10. Riscos

| Risco | Mitigação |
|---|---|
| Kit do Account Genius foi feito para viver dentro da página de outro (prefixo, sem preflight, tokens vindos do PHP) | Codemod + extração de tokens na Fase 1; arquitetura de camadas do `HEAD` no lugar do prefixo |
| Reintroduzir leitura de markup do WordPress ao trazer código de `d02428b` | Teste de padrão na Fase 0; casca refeita sobre as rotas na Fase 3 |
| Regressão do que o React fez depois de setembro | Lista de comportamentos por tela, tirada do React, vira o roteiro do e2e |
| Plugins irmãos mudam o formato da rota | Integração com versão mínima; renderer tolera campo ausente; e2e por integração |
| API pública 2.0.0 de cartões quebrar | Testes de normalização (`language` → `framework`, `isGroup` → `container`, aliases de categoria) |
| Recursos *newly available* sem suporte em navegador antigo | Política A15 e o fallback de cada guia |
| PHP das rotas novas nunca rodou num WP ativo | O e2e da Fase 0 em diante roda no site Local de verdade |

---

## 11. Andamento

### Fase 0 — Fundação ✅

- **Uma app, dois frameworks.** O React continua em `app/`. O build é um só (Vite 8, com `@vitejs/plugin-vue` e `@vitejs/plugin-react`), porque o PHP lê `app/dist/` em 42 lugares; separar em duas pastas obrigaria a mexer em todos.
  - O mapa `app/build/entries.ts` diz de qual framework é cada entrada.
  - Migrar uma tela é trocar o caminho nesse mapa e no `get_*_script_path` da classe PHP da tela.
- **TypeScript 6** nos dois lados.
  - `tsconfig.json` (Vue, `vue-tsc`) e `tsconfig.react.json` (legado, `tsc`). `npm run typecheck` roda os dois.
  - Ao descer do TS 7 para o 6, quatro opções de gráfico ApexCharts do React deixaram de tipar (`tooltip.theme` e um `legend.markers.radius` que a lib não tem mais) e foram corrigidas.
- **Vitest 5** com dois projetos: `react` (jsdom, testes antigos) e `vue` (happy-dom, testes novos, de padrão e de build).
  - O `jest-dom` não tipa mais no Vitest 5 pela interface que ele aumenta. Ficou um `Matchers` próprio em `src/react/types/jest-dom-vitest.d.ts`.
- **Testes de padrão** em `app/tests/conventions`: controles crus, estilo de controle nativo, raio, tipo, sobras do Account Genius e leitura de markup do WordPress. Cada regra roda sobre violações escritas no teste (prova permanente) e sobre a árvore real.
- **E2E**
  - Playwright + axe sobre o site Local via WP-CLI (`FLEXIFY_DASHBOARD_WP_CLI` no `.env`), em três projetos (375, 768 e 1440 px).
  - `npm run test:e2e` roda tudo duas vezes, com e sem WooCommerce.
  - `fixtures.php` cria um administrador de teste com cookies, guarda as options `flexify_dashboard*` e o estado do WooCommerce, e devolve tudo no teardown.
  - Smoke: o wp-admin abre com a casca, e o menu impresso pelo PHP tem ou não o WooCommerce conforme a rodada.
- **Outros:** extrator de POT lendo `.vue`, CI no GitHub Actions (PHP lint, typecheck, Vitest, build), AGENTS.md atualizado (stack, camadas, sobreposições nativas, navegadores, TSDoc, e2e obrigatório).

### Fase 1 — Tokens e kit ✅

- **Kit por codemod.** `scripts/codemods/import-account-genius-kit.mjs` copiou 78 arquivos do Account Genius para `app/src/{ui,charts,composables,core}`. No caminho, o script:
  - tirou o prefixo `ag:`;
  - trocou `--ag-*` por `--fd-ui-*`;
  - renomeou as cores semânticas do kit para `ui-*` (`bg-ui-primary`, `text-ui-muted`), porque `primary`/`muted` já existem no tema com outro sentido;
  - passou raios e tamanhos de fonte para a escala;
  - reescreveu os imports;
  - gerou `ui/styles/components.css` a partir do `Component_Schema`.
  Ficaram de fora as peças de cliente (pedido, endereço, cartão, telefone, OTP, avaliação, carrossel).
- **Tokens:**
  - `ui/styles/theme.css` liga os tokens globais do kit à paleta do Flexify (`--fd-accent-*`, `--fd-base-*`), com claro e escuro (`body.dark`).
  - As variáveis de componente são declaradas em `:root, .dark`. Só em `:root`, elas resolviam com as cores claras e o modo escuro não chegava aos componentes; o e2e pegou.
  - `ui/styles/overrides.css` guarda os poucos casos em que o valor gerado serve a um esquema e não ao outro (botões no escuro).
- **Contraste AA:**
  - A cor primária de preenchimento e texto é o passo 600 do acento. `#008aff` com texto branco dá 3,5:1.
  - Os tons de status são os passos 700 do TailAdmin.
  - Achado pelo axe.
- **Sobreposições nativas:**
  - `useModalDialog`: `<dialog>` + `showModal()` + `closedby`, com fallback de clique fora para o Safari. Usado em Modal, Drawer, CommandPalette e na versão sheet do Popover.
  - `useAnchoredPopover`: `popover="auto"` + CSS anchor positioning, com fallback por coordenadas. Usado no Popover e, por extensão, no Dropdown.
  - Select e Tooltip continuam posicionados por JS, mas agora em `popover="manual"` no top layer, o que faz o Select funcionar dentro de um modal.
  - Focus trap manual e `role="dialog"` saíram.
- **Componentes:** `Slider` novo. `Card` passou a `h3` e `Section` a `h2`, para a ordem dos títulos acompanhar o aninhamento. `Input` repassa `autofocus`.
- **Primeira tela Vue:**
  - O design system (`entries/design-system.ts`, `modules/design-system/DesignSystemPage.vue`) é a vitrine do kit.
  - Ela monta por `core/mount.ts` dentro de `shell/PageShell.vue`.
  - O React dessa tela foi removido.
- **Testes:** 48 de unidade do kit (`overlays.test.ts` novo). E2E `design-system.e2e.ts` nas três larguras: renderiza sem erro, axe limpo no claro e no escuro, sem rolagem horizontal, modal nativo com Escape e foco devolvido, select dentro do modal, menu (sheet no celular) e gaveta com clique no fundo.
- **Ficou para quando a primeira tela precisar:** `RichText` (Tiptap), `DateRangePicker`, `EntityPicker`. Os badges no modo escuro ainda usam fundos claros, a revisar na Fase 3.
- **Observação:** numa rodada o site Local deu instabilidade no meio do e2e e várias specs falharam juntas; a repetição passou inteira. Se voltar a acontecer, vale medir antes de pôr retry.

### Fase 2 — Núcleo de dados ✅

- **Boot.** `core/boot.ts` lê o que o PHP imprime:
  - `bootData()`: atributos de `#fd-script`, pelo leitor que passou de `react/lib` para `shared/wp/script-data.ts`, compartilhado com o React até ele sair;
  - `bootJson(id)`: blocos `<script type="application/json">`.
  Lido uma vez por página.
- **Sessão.** `stores/session.ts` (Pinia) tem usuário, URLs, raiz REST e nonce, configurações e `can(capability)`, tudo dos dados de boot, sem request.
- **API.** `core/api/index.ts`: `useApi()` (`wp/v2` e `flexify-dashboard/v1`) e `useNamespace(ns)` para outros (`wc/v3`, plugins irmãos), sobre o cliente do Account Genius (nonce, 422 por campo, `X-WP-Total`, abort).
- **Cache.** Pinia Colada instalada em `core/mount.ts` (`staleTime` 30 s, `gcTime` 5 min).
- **Confirmação e erros:**
  - `useConfirm()` devolve uma promessa, desenhada por `shell/ConfirmHost.vue`; o foco vai para a ação segura quando é destrutiva.
  - `core/errors.ts` (`errorMessage`) e `core/html.ts` (`htmlToText`, num `<template>` inerte).
  - `PageShell` passa a incluir toasts e confirmação para toda tela.
- **Bug achado e corrigido no PHP.**
  - `wp_print_script_tag()` escapa os atributos, e o plugin os escapava antes com `esc_attr()`/`esc_url()`. No WordPress 7.1 isso dobrava o escape.
  - Todos os atributos JSON de `#fd-script` (usuário, papéis, configurações, tipos de post, plugins) e das páginas chegavam como `&quot;…`, e o leitor caía no valor padrão sem aviso. O React vinha rodando sem configurações, e o mesmo código já estava na 2.0.0.
  - 34 valores em 12 arquivos agora vão crus; URLs por `esc_url_raw`.
  - O e2e `the JSON attributes of the boot script tag parse` prende isso: ele falha com o código antigo (seis atributos quebrados) e passa com o novo.
- **O `CurrentUser` estava errado.** O tipo compartilhado descrevia `name`/`email`/`id`, que nunca chegam; o PHP imprime `display_name`/`user_email`/`ID`. O tipo agora tem os campos reais (os antigos ficam marcados como obsoletos para o React).
- **Testes:** `core/core.test.ts` (boot, sessão, clientes, confirmação, erros, HTML). E2E `data-layer.e2e.ts`: sessão vinda da página, posts buscados só quando pedidos (um request), confirmação destrutiva com foco no Cancelar, Escape responde "não", confirmar mostra o toast.

### Fase 3 — Casca ✅

- **A entrada `app` agora é Vue** (`entries/app.ts` → `shell/AppShell.vue`), montada como antes num nó próprio no topo do `<body>`, sem isolar o contêiner (`mountScreen(..., { isolate: false })`). Ela recebe o `#wpcontent` das telas nativas, que o preflight escopado não pode atingir; cada parte da casca é isolada por conta própria. `react/main/app.tsx` saiu.
- **Desktop (≥ 1024 px):**
  - sidebar TailAdmin (`AppSidebar`), recolhível para o rail de 90 px que se expande no hover (só com mouse), com favoritos, filtro opcional do menu e borda redimensionável (`role="separator"` com setas);
  - barra superior (`AppTopbar`): busca, barra do WordPress desenhada do JSON do `AdminBar`, notificações, esquema de cor e menu do usuário.
- **Tablet (640–1023 px):** a sidebar abre como gaveta (`Drawer`, `<dialog>` modal).
- **Celular (< 640 px):**
  - barra inferior (`AppTabBar`) com até 4 destinos escolhidos do menu do usuário pela tela que abrem, não pelo rótulo (`shared/menu/tabs.ts`): com WooCommerce, Painel, Pedidos, Produtos e Posts; sem ele, Painel, Posts e Mídia;
  - "Mais" abre o menu inteiro numa folha modal;
  - alvos de 44 px ou mais, safe areas, a barra some com o teclado aberto, e `theme-color` acompanha a barra superior.
- **Transições entre páginas:** `@view-transition { navigation: auto }` com sidebar, barra superior e barra inferior nomeadas, então só o conteúdo troca. Só com `prefers-reduced-motion: no-preference`.
- **Compartilhado com o React** (que continua usando na barra do frontend e no construtor de menu): os módulos puros de menu foram para `shared/menu/`:
  - `types`, `read`, `active`, `location`, `filterMenu`, `iconStyles` e `commands`;
  - novos: `customMenu` (escolha, cache e reconciliação do menu personalizado), `sidebarWidth`, `bar` e `tabs`.
- **Ícones gravados pelo usuário** (menu personalizado, favoritos) continuam no conjunto do plugin (`assets/icons`), via `ui/icons/AssetIcon.vue`; a interface usa Boxicons.
- **Achados no caminho:**
  - o WordPress 7 tem a própria paleta de comandos no Ctrl+K; ela abria por cima da nossa e a deixava inerte. A casca captura o atalho em `capture` e para a propagação;
  - com dois apps Vue na página (casca e tela), os toasts saíam em dobro; o `PageShell` deixa os toasts para a casca quando está dentro dela;
  - um botão dentro de link nas linhas do menu (interação aninhada) virou link e botões lado a lado;
  - nomes acessíveis que não continham o texto visível foram corrigidos.
- **Testes:**
  - unidade em `shell/shell.test.ts`: destinos da barra inferior, barra do WP, avisos, esquema de cor, favoritos, linhas do menu;
  - e2e em `shell.e2e.ts`, nas três larguras: renderiza sem erro com axe e sem rolagem horizontal; sidebar navega e o rail é lembrado; ⌘K leva a um item do menu; notificações em painel modal; esquema de cor lembrado entre páginas; gaveta no tablet; barra inferior com destinos que mudam com e sem WooCommerce e "Mais" modal.

### Fase 4 — Dashboard e widgets ✅

- **Dashboard em Vue** (`entries/dashboard.ts`, `modules/dashboard/`). O React dele saiu.
  - Os 22 cartões nativos foram portados (conteúdo, site, analytics, loja, mapa, Rank Math), registrados pela mesma API pública que as extensões usam (`window.flexifyDashboard.dashboard`).
  - Cada cartão é um `@container`, então o conteúdo se adapta ao tamanho do cartão (`@lg:`, `@5xl:`), não ao da janela.
  - Os cartões depois da sexta posição usam `content-visibility: auto` com tamanho reservado.
- **Layout:**
  - Ordem, largura e cartões ocultos ficam no navegador, nas chaves da 2.0.0, e as regras estão em `shared/dashboard/layout.ts`.
  - Reordenar arrastando ou com setas na alça; largura arrastando a borda ou com setas (`role="separator"`).
  - Período (7/30/90 dias ou personalizado) e seção ficam no endereço.
  - Só aparecem as abas de seções com algum cartão visível: sem WooCommerce, a aba "e-Commerce" vazia some.
- **Gráficos (D2):**
  - SVG do kit nos pequenos (barras de usuários, donut de canais, sparklines);
  - `charts/ApexChart.vue`, que carrega o ApexCharts sob demanda e se redesenha quando o esquema de cor muda, nos grandes com várias séries (receita, visualizações).
- **Widgets declarativos:**
  - Filtro PHP `flexify_dashboard/widgets` (`Widgets\Registry`), que valida, checa capacidade e plugin ativo e imprime `#fd-dashboard-widgets`.
  - `widgets/DeclarativeWidget.vue` desenha com seis renderizadores: `kpis`, `facts`, `list`, `series`, `donut` e `checklist`.
  - Valores são lidos por caminho (`widgets/paths.ts`).
  - O registro JS passou a aceitar `framework: 'declarative'`.
  - Documentado em [dashboard-card-api.md](dashboard-card-api.md).
- **Compatibilidade 2.0.0:** `vue` e `html` continuam; o `window.__` que o registro usa ao carregar é instalado por `core/globals.ts`.
- **Achados:**
  - A lista de plugins ativos que o dashboard React usava (`page.plugins`) não era impressa na página, então a checagem de plugin exigido nunca rodava. Agora vem de `active-plugins` do `#fd-script`, por `session.isPluginActive()`.
  - `aria-label` num `div` sem papel no estado de carregamento virou `role="status"` com texto para leitor de tela.
- **Testes:**
  - unidade em `widgets/widgets.test.ts`: caminhos, formatos, moeda, layout salvo, largura na grade;
  - e2e em `dashboard.e2e.ts`: renderiza com axe e sem rolagem horizontal; aba da loja só com WooCommerce; período no endereço; cartão oculto continua oculto após recarregar; cartão move com o teclado; widget declarativo de um mu-plugin aparece e o de plugin inativo não; cartão HTML registrado em tempo de execução pela API 2.0.0 aparece.

### Fase 5 — WooCommerce ✅

- **Produtos e pedidos em Vue** (`entries/products.ts`, `entries/orders.ts`, `modules/woocommerce/`). As páginas PHP (`Pages/WooCommerce/*`) apontam para as entradas novas; sem WooCommerce, nada disso é registrado.
- **Produtos:**
  - catálogo com abas de status no endereço, colunas ocultáveis, edição rápida e edição em massa (preço, categoria);
  - variações listadas a partir do catálogo;
  - editor de produto com atributos, variações (combinações geradas por `shared/woo/variationCombos.ts`), imagens pelo seletor de mídia e descrição em `ui/RichText.vue` (Tiptap, com as mesmas extensões da 2.0.0, então o HTML gravado antes continua igual);
  - categorias, tags, atributos e cupons.
- **Pedidos:**
  - lista e quadro por status (`shared/woo/board.ts`), com mover pedido entre colunas;
  - pedido em painel lateral sobre a lista, com notas, reembolso, endereços, impressão e cartões de extensões;
  - editor de pedido; prévia rápida sobre a lista.
- **Núcleo que entrou junto:**
  - `composables/useMediaPicker` com `shell/MediaPickerHost.vue`, a biblioteca de mídia num `<dialog>`;
  - o cliente REST envia `FormData` como multipart (upload);
  - `core/queries.ts` (`refreshQueries`): invalida sem deixar promessa rejeitada. O `invalidateQueries` do Pinia Colada rejeita quando um refetch falha ou é cancelado (registro recém-apagado, tela que mudou); sem ninguém esperando, virava erro não tratado na página.
- **Achado:** as rotas `/order/:id(\d+)` e `/product/:id(\d+)` estavam numa string comum, onde `\d` vira só `d`: nenhum id numérico casava e a rota curinga mandava de volta para a lista, sem os filtros. A barra é dobrada (`\\d+`), e `routes.test.ts` resolve caminhos reais.
- **Achado:** o pedido, a folha de impressão e o editor de produto diziam "não encontrado" para qualquer falha, até um 502 do servidor, e mandavam o usuário embora de algo que existe. Agora só dizem isso quando a API responde 404 ou 403 (`isNotFound` em `core/errors.ts`); nas outras falhas mostram o erro com "Tentar de novo".
- **Achado:** o WooCommerce embute o próprio cabeçalho (título e painel de atividade) nas telas que considera "conectadas", impresso antes de o `ModernScreen` começar a capturar a saída: a tela de pedidos tinha duas barras de título e dois `<h1>`. O `ModernScreen` desconecta a página (`woocommerce_navigation_is_connected_page`).
- **Testes:**
  - unidade em `shared/woo/*.test.ts`, `modules/woocommerce/*.test.ts`;
  - e2e em `woocommerce-products.e2e.ts` e `woocommerce-orders.e2e.ts`, com dados próprios (`fixtures.php woo-data`): catálogo e lista com axe e sem rolagem horizontal; abas no endereço; edição rápida de preço; variações; editor abre pelo endereço e salva; quadro move pedido; pedido muda de status, recebe nota e volta para a lista; prévia rápida. Na passada sem WooCommerce, as duas telas não existem.

### Fase 6 — Conteúdo ✅

- **Posts** (`modules/posts/`): lista com abas de visão, busca e filtros no endereço, edição rápida e em massa, prévia, menu de status e calendário dos agendados.
- **Mídia** (`modules/media/`): biblioteca com busca, detalhes do arquivo (texto alternativo), upload múltiplo (`FileUpload` ganhou `multiple`) e editor de imagem.
- **Comentários** (`modules/comments/`): lista, aprovar/desaprovar na linha, responder no detalhe.
- **Achados:**
  - a página de dados dos posts (`PostsTables`) respondia o JSON dentro do callback da página, depois de o WordPress já ter impresso o cabeçalho do admin: a resposta chegava como HTML e a lista nunca carregava (o React tinha o mesmo defeito). Agora responde no `load-{$hook}`, antes do cabeçalho;
  - o autor da linha vem com `avatar_url`, para a tela desenhar o avatar sem ler HTML;
  - as telas roteiam no hash (`upload.php#/`), e a sidebar comparava o endereço inteiro com os links do menu, que não têm hash: na mídia, nenhum item ficava marcado como atual. `shared/menu/location.ts` compara também o endereço sem o hash.
- **Testes:** e2e em `posts.e2e.ts`, `media.e2e.ts`, `comments.e2e.ts`, com conteúdo próprio (`fixtures.php content`), que liga as telas opcionais só durante a execução e devolve os ajustes do site depois.

### Fase 7 — Administração ✅

- **Telas em Vue:** usuários (com sessões), funções, plugins, banco de dados, registro de atividade, avisos, configurações, construtor de menu, login e barra do frontend. `react/shell` e as telas React correspondentes saíram.
- **CSS por entrada:** cada entrada importa o seu `apps/css/<entrada>.css`, e o PHP pede a folha ao manifesto (`Scripts::get_stylesheet_path`). O Vite junta CSS idêntico num arquivo só, com nome de outra entrada; o nome fixo dava 404 no design system e na barra do frontend.
- **Achados:**
  - `user-roles` responde `{ value, label }`, mas a lista de funções lia `slug`/`name`: as caixas de público de avisos e menus saíam sem rótulo. `useRoles` aceita os dois formatos e os testes de unidade usam o formato do servidor;
  - a lista do editor de funções esperava `user_count` e `capability_count` de uma rota que não os tinha (a 2.0.0 fazia uma requisição de usuários por função). Agora `user-roles` traz também `slug`, `name`, `user_count` (de um único `count_users()`), `capability_count` e `is_default`, sem tirar `value`/`label`;
  - as rotas `plugin/*` recebem o slug do plugin (pasta, ou arquivo sem `.php`), não o arquivo: ativar e desativar davam "rota não encontrada" (o React também enviava o arquivo);
  - o gancho dos avisos usava `admin_head_` em vez de `admin_head-`;
  - o construtor de menu registrava a meta num subtipo errado; agora usa a constante `POST_TYPE`. A meta também não declarava o tipo fora do esquema REST, então era registrada como texto e o núcleo convertia o array salvo em string ao comparar ("Array to string conversion"). Com o tipo declarado, `menu_items` passou a precisar de esquema para os itens (`items`), sem o qual o WordPress não a registra para REST;
  - só a lista de posts mostrava falha ao carregar; nas outras, um erro do servidor aparecia como "nada aqui" e contadores zerados. A `Table` do kit ganhou `error`: diz o motivo acima da tabela e, sem linhas, toma o lugar do estado vazio. Comentários, usuários, funções, menus, avisos, atividade, banco, pedidos, produtos, categorias, tags, atributos e cupons passam o erro da consulta; a lista de plugins e as colunas do quadro de pedidos fazem o mesmo à parte;
  - a tabela selecionada no banco de dados (só no desktop, onde a lista fica ao lado) tinha texto primário e cinza sobre o fundo tingido, abaixo de 4,5:1; agora usa o tom mais forte do primário;
  - no celular, um elemento rolado até a vista ou focado pelo teclado podia ficar debaixo da barra inferior fixa, e o toque ia para a barra. O `html` ganha `scroll-padding-bottom` da altura da barra enquanto ela está na tela;
  - os gráficos ApexCharts tinham `role="img"` em volta, e o próprio ApexCharts põe a legenda e os pontos como controles de teclado: controles aninhados numa imagem. O rótulo agora vai para `chart.accessibility.description` e o invólucro não tem papel.
- **Barra do frontend:** construída e testada, mas `App\Frontend`, a classe que a carrega, nunca foi instanciada (nem na 2.0.0). Ligar troca a barra do WordPress para todo visitante logado; fica como decisão de produto, e `frontend.e2e.ts` fica pulado até lá.
- **Testes:** e2e em `users`, `roles`, `plugins`, `database`, `activity`, `notices`, `settings`, `menus` e `login`, nas três larguras, cada um com axe e sem rolagem horizontal.

### Fase 8 — Widgets dos plugins irmãos ✅

- **21 widgets declarativos** em `Widgets\Integrations`, entregues pelo filtro `flexify_dashboard/widgets`: Flexify Checkout (saúde, funil, erros) e Pro (licença), Sellback (resumo, série, carrinhos, canais), Joinotify (mensagens, falhas, fila), Bling ERP (sincronização, fila, NF-e, erros), Headpress (revalidação, saúde, busca), HubGo (integrações) e Account Genius (módulos, configuração). Cada um exige o plugin ativo e a capacidade dele; só usam rotas que já existem.
- **Renderizadores:** caminhos com curinga (`items.*.total`), formatos `money-cents` e `ratio`, e `isOk` para as listas de verificação.
- **Testes:**
  - unidade em `widgets/widgets.test.ts`;
  - e2e em `integrations.e2e.ts` com um mu-plugin de teste (`fixtures.php integrations`) que dá os plugins como ativos, concede as capacidades e responde às rotas sem dados: as 21 definições passam pelo registro e são desenhadas sem erro, com axe e sem rolagem horizontal, nas abas Visão geral e e-Commerce; sem o mu-plugin, nenhuma aparece.
- **Rotas que faltam** (a pedir no repositório de cada plugin): estatísticas do Inter, do HubGo, do Joinotify e do Account Genius, e ofertas do Checkout Pro.

### Plugins e MDS ✅

- **Tela de plugins em cartões**, no padrão de "integrações" do TailAdmin: ícone, site de origem no canto, nome, descrição e, no rodapé, "Gerenciar" (os links do próprio plugin, detalhes, atualização, atualização automática, exclusão) e o interruptor que liga e desliga.
  - "Adicionar plugin" abre duas opções: enviar um .zip (num `<dialog>` com a área de soltar) e buscar no WordPress.org.
  - O WordPress.org abre nos plugins em destaque (`browse=featured`), como a tela "Adicionar plugins" do núcleo; a busca começa em duas letras.
  - A aba **MeuMouse.com** lista as extensões do catálogo público do MDS (`Rest\Extensions`, `GET flexify-dashboard/v1/extensions`): pedido só quando a aba abre, guardado por seis horas, com a última cópia boa guardada à parte para quando o MDS não responde. Cada uma diz se está instalada e ativa; as gratuitas com pacote público instalam daqui (o endereço do pacote vem do catálogo que o servidor buscou, nunca da requisição); as licenciadas levam à página de compra. Entram na mesma lista os plugins que o autor `meumouse` publica no WordPress.org (`plugins_api`, `query_plugins` por autor), como gratuitos que instalam do pacote do diretório; se o plugin está nos dois, vale o produto do MDS, e o diretório só preenche o que o MDS deixou vazio. O diretório fora do ar não marca o catálogo como desatualizado: os plugins dele vêm da última cópia.
- **Licença e atualizações pelo MDS** (`Distribution\Mds`, SDK `meumouse/mds-php-sdk` 1.4): substitui o cliente de licença e o atualizador da 2.0 (`License\LicenseService` e `Update\Updater`, removidos). O produto é registrado em `mds_sdk_loaded`, depois de o SDK eleger a cópia mais nova entre os plugins MeuMouse; fica inerte sem chaves ou sem a extensão sodium. Host e chaves são os públicos que o Parcelas Customizadas já distribui (`cloud.meumouse.com`), e o wp-config.php pode trocá-los.
  - As rotas `license/*` continuam, agora respondidas pelo SDK e todas com o mesmo estado (`LicenseManager::state`); a chave nunca volta inteira.
  - A chave guardada pela 2.0 é oferecida no campo para ser ativada no MDS pela pessoa, nunca por trás dela; o resto do estado antigo é apagado uma vez.
  - O que depende de licença nas configurações passa a seguir o estado do MDS.
- **mds-api** (branch `feature/public-catalog-summary`): o catálogo público responde `summary`, `category` e `purchase_url`, publicados em `metadata.public` de cada produto. A `description` continua interna, como os testes da API já exigiam.
- **Achados:**
  - o hover do botão primário não tinha cor no esquema claro: a variável só existia no escuro, e o botão ficava branco sobre o cartão branco. O secundário, o contornado e o fantasma nem tinham variável de hover. Um teste de convenção agora exige que toda variável `--fd-ui-*` lida seja declarada, e achou mais onze (links, navegação, tabela, menu, breadcrumb, métrica, foco do campo);
  - três cores ainda liam `--ag-color-primary`, sobra do Account Genius: o fundo do item ativo da navegação, o painel do login e o cartão de crédito. Outro teste de convenção proíbe `var(--ag-`.
- **Testes:** unidade em `plugins.test.ts` (cartões, "Gerenciar", menu de adicionar, catálogo e seus três estados), `settings/licence.test.ts` e `tests/conventions/css-variables.test.ts`; e2e em `plugins.e2e.ts` com o WordPress.org e o catálogo respondidos por stubs.

### Fase 9 — Desempenho, limpeza e release ✅
- **React removido.** `app/src/react` (75 arquivos), `tsconfig.react.json`, o plugin React do Vite e o projeto `react` do Vitest saíram; build, type check e Vitest têm uma configuração só. Saíram também as dependências sem uso no Vue: Radix, React Query, React Router, `clsx`, `tailwind-merge`, `tw-animate-css`, a extensão de sublinhado do Tiptap (o StarterKit já traz), jsdom e Testing Library.
- **Peças compartilhadas.** Filtros no endereço, volta do detalhe, guarda de edição, seleção e busca com pausa existiam em três cópias (usuários, posts, loja). Agora moram em `composables/` (`useRouteFilters`, `useUnsavedChanges`, `useSelection`, `useSearchDraft`) e `core/tasks.ts` (`debounce`, `runInSequence`, `dateTimeText`). `SearchBox` e `FilterChips` foram para o kit; os dois seletores de usuário viraram `UserSelect` (um) e `UserPicker` (vários), em `modules/users`. Os testes de tela usam um harness só (`tests/screen.ts`). Os dois arquivos de `modules/woocommerce/shared` só reencaminham, enquanto a sessão do WooCommerce termina o trabalho dela nas telas que os importam.
- **Sobras.** Ids e chaves de injeção `ag-` viraram `fd-`, e o teste de sobras do Account Genius passou a pegá-los. Saíram `shared/recipes.js` (só o kit React usava), `composables/useResource.ts` (substituído pelo Pinia Colada) e duas folhas que nada importava.
- **Orçamento de bundle** (`app/build/budget.test.ts`, sobre o manifesto do Vite): primeira carga de cada tela até 140 kB de JS e 32 kB de CSS em gzip (hoje de 73 a 127 kB e cerca de 19 kB), e ApexCharts, Mapbox e o editor só por `import()`. `npm run check` passou a construir antes de testar.
- **Web Vitals no e2e** (`performance.e2e.ts`, dashboard e lista de pedidos): maior pintura até 2 s depois do primeiro byte, deslocamento até 0,1, troca de aba até 200 ms.
- **Achados pelo e2e de desempenho:**
  - a página inteira subia 50 px depois de carregar: a classe do `<html>` que tira o espaço da barra do WordPress só entrava na montagem da casca. Agora o PHP a põe junto do `fd-temporary-body-hider`, antes da primeira pintura.
  - os contadores da lista de pedidos escondiam a dica enquanto carregavam, e a linha "Selecionar todos" só aparecia com as linhas: as duas coisas empurravam a lista. O esqueleto agora tem a altura de linha da escala, e a linha fica no lugar desde o início. O deslocamento caiu de 0,16 para perto de zero.
- **Listas longas:** `defer-offscreen` (`content-visibility: auto` do 13º item em diante, com `contain-intrinsic-size`) nos cartões de plugins, na mídia e na lista do `Table` no celular.
- **Documentação:** `componentes.md` reescrito para o kit Vue, `design-system.md`, `desenvolvimento.md` e AGENTS.md atualizados (seção de desempenho nova), `planejamento-frontend-react.md` marcado como substituído, changelog da 2.1.0.
- **Achados pelo e2e de fechamento:**
  - o nome do sino era "Notifications (1)", e o axe descarta o que está entre parênteses ao comparar o nome com o texto visível: toda tela com uma notificação falhava o WCAG 2.5.3. Agora é "Notifications: 1" (ou "9+", como o selo), com teste em `AppTopbar.test.ts`;
  - comentários, mídia e usuários pediam uma folha de estilo com o nome da tela que o build nunca escreve (404), porque o Vite pendura o CSS no pedaço que elas compartilham. `Scripts` agora procura a folha nos imports estáticos quando a entrada não tem a sua;
  - no desktop, uma barra do WordPress comprida (os tempos do Query Monitor) cobria o sino e o botão do modo escuro e tomava o clique. A faixa da barra agora é recortada em toda largura.
- **e2e:** os specs da fase (casca, comentários, plugins, desempenho e os da loja), com e sem WooCommerce, passam, exceto o diálogo de enviar plugin, que não fecha com Esc, e um link sem nome no relatório de estoque. São de outras frentes e ficaram com elas.
- **Ficou de fora:** o manifesto PWA (D4) não foi feito.
