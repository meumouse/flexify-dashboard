# Design System

O Flexify Dashboard segue o design system do [TailAdmin](https://github.com/TailAdmin/vue-tailwind-admin-dashboard) (edição gratuita, MIT), adaptado para cores personalizáveis. Os tokens ficam em `app/src/assets/css/tailwind.css` (utilitários) e `app/src/assets/css/globals.css` (valores padrão). A arquitetura de build está em [arquitetura-css.md](arquitetura-css.md).

## Cores

### Personalizáveis (Configurações → Tema)

| Utilitário | Variável | Padrão |
|---|---|---|
| `brand-25 … brand-950` | `--fd-accent-*` | escala de `#008aff` |
| `gray-0 … gray-950` | `--fd-base-*` | cinza do TailAdmin (`#101828` no 900) |

As variáveis guardam canais RGB (`--fd-accent-500: 0 138 255`) e são impressas pelo PHP em todo carregamento (`Utility\ThemeTokens`). Use sempre os utilitários (`bg-brand-500`, `text-gray-700`, `bg-brand-500/10`).

> **Aliases legados:** `zinc-*` → `gray-*` e `indigo-*` → `brand-*`. Não use em código novo.

### Semânticas (fixas)

| Uso | Escala | Principal |
|---|---|---|
| Sucesso | `success-25 … 950` | `success-500 #12b76a` |
| Erro | `error-25 … 950` | `error-500 #f04438` |
| Alerta | `warning-25 … 950` | `warning-500 #f79009` |
| Informação | `blue-light-25 … 950` | `blue-light-500 #0ba5ec` |
| Laranja | `orange-25 … 950` | `orange-500 #fb6514` |
| Outras | `gray-dark #1a2231`, `theme-pink-500`, `theme-purple-500` | |

## Tipografia

- Fonte padrão: **Outfit** (auto-hospedada). A fonte pode ser trocada nas configurações (`--fd-font-sans`).
- Escala: `text-title-2xl` (72/90), `text-title-xl` (60/72), `text-title-lg` (48/60), `text-title-md` (36/44), `text-title-sm` (30/38), `text-title-xs` (24/32), `text-theme-xl` (20/30), `text-theme-lg` (18/28), `text-theme-md` (16/24), `text-theme-sm` (14/20), `text-theme-xs` (12/18), `text-theme-2xs` (10/14).
- **É a única escala.** A crua do Tailwind (`text-sm`, `text-base`, `text-2xl`…) não se usa, e o teste de padrão em `app/tests/conventions` falha se ela aparecer. Tamanho por tag (`h1`–`h6`, `p`, `small`) em [AGENTS.md](../AGENTS.md).

| Elemento | Classes |
|---|---|
| Título de página | `text-theme-xl font-semibold text-gray-800 dark:text-white/90` |
| Título de card | `text-theme-md font-semibold text-gray-800 dark:text-white/90` |
| Valor de métrica | `text-title-sm font-bold text-gray-800 dark:text-white/90` |
| Texto secundário | `text-theme-sm text-gray-500 dark:text-gray-400` |
| Label de formulário | `mb-1.5 block text-theme-sm font-medium text-gray-700 dark:text-gray-400` |

## Sombras, raios e breakpoints

- Sombras: `shadow-theme-xs|sm|md|lg|xl`, `shadow-focus-ring` (anel de foco com a cor de destaque), `shadow-tooltip`.
- Raios (`--radius: 0.5rem`), quatro valores: badges pequenos `rounded-sm`, botões/inputs `rounded-lg`, blocos dentro de card `rounded-xl`, cards e modais `rounded-2xl`, e `rounded-full` só para avatar e indicador circular. Variar o lado de um valor da escala (`rounded-t-2xl`) é permitido; outro valor, não.
- Breakpoints extras: `2xsm` (375px), `xsm` (425px), `3xl` (2000px).

## Modo escuro

A classe `.dark` no `<html>` ativa as variantes `dark:`.

| Superfície | Claro | Escuro |
|---|---|---|
| Fundo da página | `bg-gray-50` | `dark:bg-gray-900` |
| Card | `bg-white border-gray-200` | `dark:bg-white/[0.03] dark:border-gray-800` |
| Sidebar/header/modal | `bg-white` | `dark:bg-gray-900` |
| Dropdown/popover | `bg-white` | `dark:bg-gray-dark` |
| Texto principal | `text-gray-800` | `dark:text-white/90` |
| Divisórias | `border-gray-100` | `dark:border-gray-800` |

## Gráficos

- **ApexCharts** fica em `app/src/charts/ApexChart.vue` e é importado com `import()` na montagem, porque é a dependência mais pesada do painel; o orçamento de bundle (`app/build/budget.test.ts`) falha se ele entrar na primeira carga de uma tela. O gráfico é redesenhado quando o esquema de cor muda, já que o Apex não lê variáveis CSS.
- **Cores:** a cor de destaque e a de sucesso do TailAdmin por padrão; a prop `colors` troca as séries.
- **Gráficos pequenos** (sparkline, barra, área, rosca) são SVG nossos: `Sparkline.vue`, `ChartBar.vue`, `ChartArea.vue`, `ChartDonut.vue`, com a geometria em `charts/scale.ts` e teste. Carregar o Apex para uma linha ou um arco custaria mais que o cartão.
- **Grade:** `#F2F4F7` no claro e `#1D2939` no escuro, tracejada; o eixo X sem borda e sem marcas.

## Extensões

As variáveis `--fd-accent-*`, `--fd-base-*` e `--fd-font-sans` são públicas e podem ser usadas por cards e componentes de terceiros: `color: rgb(var(--fd-accent-500))`. O filtro PHP `flexify-dashboard/theme/tokens` permite ajustar as declarações.

## Layout

| Área | Implementação | Regras |
|---|---|---|
| Sidebar | `shell/AppSidebar.vue`, `shell/SidebarMenu.vue` | 290 px expandida / 90 px recolhida; recolhida expande ao passar o mouse (sobrepõe o conteúdo). Abaixo de `lg` vira gaveta. A borda arrasta, a menos que `sidebar_resizable` esteja desligada (ligada por padrão); com `enable_admin_menu_search`, um filtro no topo. Separador com nome vira título de grupo. O menu vem do JSON que o PHP imprime (`shell/useAdminMenu.ts`). |
| Header | `shell/AppTopbar.vue`, `shell/WpToolbar.vue` | Botão para recolher a sidebar, busca (`Ctrl/⌘ K`), barra do WP desenhada a partir de `WP_Admin_Bar`, notificações, alternância claro/escuro e menu do usuário. |
| Barra inferior | `shell/AppTabBar.vue` | No celular: os destinos principais e "Mais", acima da área segura. |
| Barra de anúncio | `shell/AnnouncementBar.vue` | Abaixo do header, o aviso do plugin marcado como barra (`display: bar`), um por vez. |
| Conteúdo | `shell/AppShell.vue`, `shell/PageShell.vue` | Fundo `bg-gray-50 dark:bg-gray-900`. `PageShell` monta em cada tela os hosts da confirmação, da biblioteca de mídia e dos toasts. |

## Movimento

Popovers, menus e tooltips entram com um `fade-in` curto (`animate-fd-fade-in`). Com `prefers-reduced-motion: reduce`, toda animação e transição vai a zero, menos o spinner (`globals.css`). Enquanto os dados chegam, a tela mostra `Skeleton` no lugar e no tamanho do que vai aparecer, não um spinner no meio: esqueleto de outro tamanho empurra a tela quando o dado chega (o e2e `performance.e2e.ts` mede esse deslocamento).

> Classes utilitárias **não se aplicam ao próprio elemento** `.flexify-dashboard-isolation` (o escopo vale para descendentes). Use uma regra CSS dedicada, como `.fd-sidebar-container`.

## Telas nativas do WordPress

`app/src/apps/css/theme.css` é carregado em todo o wp-admin e estiliza as telas que não são do plugin:

- `theme/wp-admin-legacy.css` — regras herdadas (dashboard, site health, metaboxes, integrações de plugins).
- `theme/tailadmin-wp.css` — receitas do TailAdmin para títulos, botões (`.button`, `.button-primary`, `.page-title-action`), campos, avisos (`.notice`), abas (`.nav-tab`), tabelas (`.wp-list-table`), metaboxes (`.postbox`) e WooCommerce (`mark.instock`, `mark.order-status`, abas de dados do produto).

Todas as regras ficam na camada `fd-theme` e usam `:not(:where(.flexify-dashboard-isolation *))` para não afetar as telas do plugin. A ordem das camadas é `wordpress-base < base < fd-theme < theme < components < utilities < fd-isolation`, declarada em `globals.css` e em `Plugin::layer_wordpress_styles()`.
