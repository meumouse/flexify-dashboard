# Plano: navegação sem recarregar a página (SPA)

Status: **aprovado em 2026-12-02. Fase 0 concluída** (resultados no fim deste arquivo). Nenhum código de produção foi alterado ainda.

## Objetivo

Trocar de tela dentro do painel sem o navegador carregar outro documento: a sidebar e a barra superior ficam onde estão, só o contêiner principal troca, e uma barra de progresso no topo mostra a espera.

**Critério de aceite.** Clicar no menu entre duas telas nossas não dispara carga de documento (um marcador em `window` sobrevive à troca), a barra de progresso aparece e some, e endereço, título, item ativo do menu, voltar e avançar se comportam como numa carga normal. Recarregar a página em qualquer endereço continua funcionando.

## Como está hoje

- **35 entradas, 35 aplicações.** Cada tela é um app Vue próprio (`app/src/entries/*.ts`), com Pinia, cache do Pinia Colada e router de hash próprios (`mountScreen`, `app/src/core/mount.ts`).
- **A casca é remontada a cada página** (`entries/app.ts`) e move o `#wpcontent` para dentro dela (`AppShell.vue`).
- **O menu é feito de `<a href>` comuns** (`SidebarMenu.vue`).
- **Os dados de início vêm impressos na página**: atributos de `#fd-script`, a tag da tela, e blocos JSON (`#fd-admin-menu`, `#fd-admin-bar`, `#fd-admin-notices`, `#fd-screen`, `#{mount}-data`). `core/boot.ts` lê uma vez e guarda pela vida da página.
- **As telas do núcleo são tomadas por `ModernScreen`**: a página nativa roda inteira dentro de um buffer, a saída é jogada fora e no lugar entra o ponto de montagem.

## Decisões de arquitetura

### 1. Uma casca hospedeira, uma aplicação por tela

A casca passa a ser a hospedeira: ela resolve o endereço, baixa o módulo da tela com `import()` e monta a tela no contêiner, desmontando a anterior. Cada tela **continua sendo um app Vue com o próprio router de hash**.

Um único app com um único router foi descartado. Os endereços do wp-admin distinguem telas pela query (`edit.php?post_type=page`, `admin.php?page=wc-orders`), que o vue-router não usa para casar rota, e as vinte e tantas `routes.ts`, o `useRouteFilters` e o e2e inteiro estão escritos sobre o hash. Reescrever isso não entrega nada que o usuário veja.

O que as telas passam a compartilhar é **o Pinia e o cache do Pinia Colada da casca**. É isso que faz uma lista reaberta desenhar na hora.

### 2. Todo endereço do SPA é um endereço real do wp-admin

A navegação faz `history.pushState` com o mesmo endereço que o link tinha (`users.php`, `edit.php?post_type=page`). Recarregar, abrir em outra aba ou colar o link cai na carga normal de hoje, que não muda. Não existe endereço que só o SPA entende.

### 3. Contexto da tela: o mesmo endereço, respondendo JSON

Boa parte do que as telas leem só existe numa requisição do admin (esquema das configurações do WooCommerce, importadores, `plugin_fields`, `action_links`, abas de ajuda, avisos de outros plugins, o menu). Isso não cabe em rota REST, pela regra da seção 1 do AGENTS.md.

A saída é a que a lista de posts já usa: **o próprio endereço da tela, pedido com um cabeçalho nosso, devolve JSON e nada em volta**. O `ModernScreen` já tem o buffer; em vez de imprimir o ponto de montagem ele responde:

```
{ entry, mount, data, attrs, help, classic_url, title, body_class,
  menu, bar, notices, rest_nonce }
```

- Redirecionamentos de `load-*` (`user-new.php` → `users.php#/new`) respondem `{ redirect }` nesse modo, porque `fetch` perde o hash do `Location`.
- Qualquer resposta que não seja esse JSON (tela desligada nas opções, `wp_die`, endereço com `action`) faz o cliente cair em `location.assign(url)`. **Na dúvida, carga completa.**
- Telas sem dado próprio (mídia, comentários, atualizações, temas, pedidos, clientes, as páginas de menu próprio) montam sem esperar o contexto; ele chega depois e só atualiza a casca.

**Custo honesto:** essa requisição roda a página nativa no servidor, como hoje. O ganho é no navegador (sem novo documento, sem reexecutar o CSS e o JS do admin, sem remontar a casca) e no cache compartilhado. O tempo de servidor das telas que dependem de contexto não cai.

### 4. O que é interceptado

Link para o mesmo site, dentro do wp-admin, sem `target`, sem tecla modificadora, cujo endereço um resolvedor puro (`resolveScreen(url)`, espelho das regras de tomada do PHP, com teste próprio) reconhece como tela nossa, **e** quando a página atual também é nossa. Todo o resto segue como carga completa: telas nativas, de outros plugins, editor de posts, POST, endereços com `action`.

**Decidido na fase 0: clique delegado no documento e `popstate`.** A API de Navegação é Baseline *newly available* desde 2026-01-13, então pediria esse mesmo clique delegado como fallback: seriam dois caminhos para manter em vez de um.

### 5. Barra de progresso

Componente do kit (`NavigationProgress`), fixo no topo da casca. Começa no clique (com atraso de ~100 ms, para não piscar em troca instantânea), anda enquanto o módulo e o contexto estão a caminho e fecha quando as primeiras consultas da tela assentam. Os esqueletos das telas continuam como estão.

### 6. Chave para desligar

Uma opção nas configurações do plugin desliga a navegação sem recarga e devolve o comportamento de hoje. Entra junto com a fase 3.

## O que não entra

- **Telas nativas e de outros plugins** continuam com carga completa. Buscar o HTML e trocar o `#wpcontent` não roda os scripts da tela e é leitura de markup do WordPress, proibida pelo AGENTS.md. Elas ganham a transição visual da fase 8.
- **Manter a tela anterior viva** (`keep-alive`). O cache de dados já cobre o caso.
- **Tela nativa → tela nossa** sem recarga: a página de origem tem scripts nativos rodando que não dá para desligar.

## Riscos conhecidos

| Risco | Onde é tratado |
|---|---|
| Pinia Colada instalado em vários apps sobre o mesmo Pinia | **Provado na fase 0**: funciona |
| `core/boot.ts` guarda o boot pela vida da página; `post_statuses` e `supports_*` de `#fd-script` dependem do `post_type` do endereço | Fase 1: contexto por tela no lugar do cache de módulo |
| Diálogo de confirmação e seletor de mídia hospedados duas vezes com o Pinia compartilhado (achado da fase 0) | Fase 1: um só hospedeiro por documento |
| Nonce REST vence com a página aberta por horas | Fase 4: nonce novo a cada contexto, e nova tentativa em `rest_cookie_invalid_nonce` |
| `useUnsavedChanges` só conhece o router da tela e o `beforeunload` | Fase 3: a hospedeira pergunta à tela antes de trocar |
| 27 arquivos tocam `window.location`; os que navegam para tela nossa precisam passar pela hospedeira | Auditoria na fase 0, troca nas fases de cada tela |
| Efeitos globais que a tela deixa para trás (ouvintes, classes no `body`, `@/core/globals`) | Auditoria na fase 0; desmontagem verificada no e2e de cada tela |
| CSS das telas se acumula no documento | Regras globais só existem em `_base.css`, `theme.css` e na casca; conferir na fase 0 |
| Item ativo do menu é calculado do endereço e guardado em cache (`shared/menu/location.ts`) | Fase 3: endereço atual vira estado reativo da casca |
| Orçamento de bundle (140 kB por tela) | A casca cresce com a hospedeira; medir na fase 3 |

## Fases

Uma fase, um commit (ou um por grupo de telas nas fases 5 a 7). Cada uma termina com `npm run check` e o e2e passando.

| # | Fase | Entrega | Como se verifica |
|---|---|---|---|
| 0 | **Auditoria e provas** | Sem mudança de comportamento. Prova do Pinia compartilhado; lista de usos de `window.location`, de efeitos globais por tela e de dependências de assets do WordPress; guias consultados. Resultado anotado neste arquivo. | Protótipo descartável de duas telas sobre um Pinia; lista revisada |
| 1 | **Telas montáveis** | Cada `entries/x.ts` vira três linhas que chamam `screens/x.ts`, que exporta `mount(container, context)`. `mountScreen` aceita o Pinia de fora. `bootData`/`bootJson` passam a ler de um contexto por tela. | Todo o e2e existente passa sem alteração: nada mudou para quem carrega a página |
| 2 | **Contexto no PHP** | `ScreenContext`: o endereço da tela, com o cabeçalho, responde o JSON da decisão 3, para `ModernScreen` e para as páginas de menu próprio. Redirecionamentos viram `{ redirect }`. | `php -l`; e2e pede cada endereço com o cabeçalho e confere a forma; nada ecoa antes do JSON |
| 3 | **Hospedeira e barra de progresso** | `resolveScreen`, interceptação, `pushState`/`popstate`, troca de app, título, foco, rolagem, item ativo, guarda de alterações, queda para carga completa. `NavigationProgress` no kit. Opção para desligar. Três telas piloto sem dado próprio: usuários, mídia, comentários. | Novo `navigation.e2e.ts` nas três larguras: marcador em `window` sobrevive, barra aparece, voltar/avançar, axe, sem rolagem horizontal |
| 4 | **Casca viva** | Menu (contadores), barra do WordPress, avisos, ajuda da tela, classes do `body` e nonce passam a vir do contexto a cada troca. | e2e: aprovar um comentário e trocar de tela atualiza o contador do menu |
| 5 | **Telas do núcleo** | Posts, taxonomias, configurações do site, ferramentas, saúde do site, privacidade, atualizações, temas, editor de arquivos, menus, painel, plugins. Em grupos de três ou quatro. | e2e de cada tela ganha entrada e saída por navegação |
| 6 | **Páginas próprias** | Configurações, criador de menu, avisos, registro de atividade, banco de dados, funções. | Idem |
| 7 | **WooCommerce** | Pedidos, produtos, clientes, análises, início, configurações, status e a `StoreNav`. Inclui os redirecionamentos do Woo e a dependência de `wp.media`. | e2e com e sem WooCommerce; combinar com a outra sessão que usa o mesmo checkout |
| 8 | **Acabamento** | Pré-carga do módulo e do contexto no hover e no foco. Transição entre telas nossas (`document.startViewTransition`) e, para telas nativas, transição entre documentos com a mesma barra. | `performance.e2e.ts`; deslocamento de layout ≤ 0,1 |
| 9 | **Documentação** | AGENTS.md (nova regra: tela é montável, navegação passa pela hospedeira), `docs/componentes.md`, POT e traduções das strings novas, teste de convenção que barra `location.href =` para tela nossa. | Teste de convenção prova que pega e que a árvore está limpa |

As fases 0 a 3 já entregam a navegação sem recarga em três telas, atrás de uma opção. É o ponto para avaliar se o resultado justifica as fases 4 a 9.

## Fase 0: resultados

### Provas

- **Pinia compartilhado funciona.** Teste descartável com `@pinia/colada` 1.4.9, `pinia` 4.1.0 e `vue` 3.5.46: dois apps sobre o mesmo Pinia, cada um instalando o `PiniaColada`, dividem o cache (uma requisição para os dois), o cache sobrevive à desmontagem de um deles e a três ciclos de montar e desmontar, e `invalidateQueries` pela casca refaz a consulta. O teste foi apagado; a fase 1 traz o teste definitivo junto com o `mountScreen`.

### O que a auditoria mudou no plano

| Achado | Consequência |
|---|---|
| **`ConfirmHost` e `MediaPickerHost` são desenhados pelo `PageShell` de cada tela, e os dois leem stores do Pinia.** Com o Pinia compartilhado, a casca e a tela abririam o mesmo diálogo duas vezes. | Fase 1: dentro da casca, só a casca hospeda os dois; o `PageShell` hospeda quando a tela está sozinha (como já faz com o `ToastStack`). |
| **`wp.media` não é usado.** O `useMediaPicker` é nosso; a única leitura de `window.wp` é o `wp.i18n`, que a casca já carrega em toda página. | O risco sai da lista. O `wp_enqueue_media()` das telas Woo e de Configurações parece sobra: conferir e remover na fase 7, à parte. |
| **O CSS de todas as telas é o mesmo arquivo** (`apps/css/<tela>.css` é uma linha que importa `_base.css`; no `dist` atual são ~150 kB crus por tela, praticamente idênticos). | Não há acúmulo de regras conflitantes. Fase 1: garantir que a troca de tela não baixe a mesma folha de novo com outro nome. |
| **`bootData(seletor)` vale para quem chama primeiro** (comentado em `store-home.ts`). Com a casca lendo antes, a tag da tela nunca seria lida. | Já previsto na fase 1; confirma que o contexto por tela é obrigatório, não opcional. |
| **26 leituras de `bootJson`**, das quais 7 são o `#fd-screen` (`classic_url`) e 3 são da casca (avisos, barra, ajuda). | Fase 1 troca todas por leitura do contexto; fase 4 torna as três da casca reativas. |
| **Estado em nível de módulo na casca**: `useAdminMenu` (`menu`, `loaded`), `useFavorites`, `useColorScheme`, `useToasts`. | É o que se quer: vive com o documento. O menu precisa de um `set()` para a fase 4. |
| **Efeitos globais das telas têm limpeza** (`OrderPrint`, `OrdersList`, `DashboardGrid`, `posts/preferences`, `FontSelector`, `useTypingFocus`, `useAnchoredPopover`): todos removem no `onBeforeUnmount`. | Nada a corrigir; `app.unmount()` basta. O e2e de cada fase confere. |
| **`@/core/globals`** põe `__`, `_n`, `sprintf` em `window` (painel e configurações) e não tira. | Inofensivo: usa `??=` e a casca já define os mesmos globais pelo PHP. |

### Usos de `window.location` e `history`

| Onde | O que faz | Destino |
|---|---|---|
| `ui/CommandPalette.vue:70` | `location.href = item.href` | Fase 3: passa pela hospedeira (o kit emite, a casca navega) |
| `woocommerce/components/StoreNav.vue:20` | `location.assign(url)` | Fase 7: hospedeira |
| `entries/store-analytics.ts`, `store-home.ts`, `store-status.ts` | `replaceState` para escrever o hash inicial a partir do boot | Fase 7: vai para dentro do `mount` da tela |
| `dashboard/DashboardPage.vue:57` | `replaceState` na query | Fica; conferir na fase 5 que não briga com a hospedeira |
| `SiteSettingsApp.vue:66`, `tools/ImportView.vue:33`, `UpdatesApp.vue:109` | `location.reload()` depois de mudar idioma, importar ou atualizar | Fica: aqui a recarga completa é o que se quer |
| `users/UserSecurity.vue:52`, `login/useLoginScreen.ts:136` | Vai para o login | Fica |
| `privacy/PrivacyApp.vue:113`, `products/ExportView.vue:88` | Download de arquivo | Fica |

Os `<a href>` de uma tela para outra não aparecem aqui: a interceptação por clique delegado cobre todos.

### Guias consultados (modern-web-guidance)

- **`progress`**: a barra é um `<progress>` nativo dentro do kit, com `aria-label`, estilizado com `appearance: none` e os pseudo-elementos `-webkit-` e `-moz-` em regras separadas. Não recebe foco. O fim da navegação é anunciado por uma região `role="status"` com o título da tela nova. Movimento reduzido: a animação desacelera, não desliga.
- **`same-document-transitions`**: `document.startViewTransition` é Baseline *newly available* (2025-10-14). O fallback é trocar a tela sem transição, uma linha. Fica na fase 8.
- **`cross-document-transitions`**: `@view-transition { navigation: auto }` atrás de `prefers-reduced-motion: no-preference`; Chrome 126, Safari 18.2, sem Firefox. Melhoria progressiva, para as telas nativas, na fase 8.
- **API de Navegação**: descartada, ver decisão 4.

### Não verificado

- Como o Vite entrega o CSS de um módulo carregado por `import()` neste build (`base: './'`, CSS sem hash). Só dá para ver na fase 1, com o build de verdade.
- O tamanho que a hospedeira acrescenta à casca, contra o orçamento de 140 kB. Medido na fase 3.

## Achado fora do escopo

`CustomCommentsPage` (linha 121), `CustomActivityLogPage` e `RoleEditorPage` imprimem `Settings::get()` inteiro na tag da tela. O caminho de `#fd-script` remove `license_key`, `instance_id`, `google_recaptcha_secret_key` e `google_analytics_service_account`; esses três não removem. A tela de comentários exige só `moderate_comments`, então um editor consegue ler esses valores no HTML. Vale corrigir antes e à parte deste plano.
