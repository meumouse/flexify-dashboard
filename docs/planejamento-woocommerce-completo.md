# Plano: gestão completa do WooCommerce no Flexify Dashboard

> **Situação:** em execução desde 02/12/2026, com as recomendações da seção 6 aprovadas. O andamento de cada fase está na seção 8.
> **Objetivo:** gerir a loja inteira pelo painel Vue — configurações, catálogo, pedidos, clientes, relatórios, estoque e ferramentas — sem abrir as telas nativas do WooCommerce para o dia a dia, e sem quebrar as extensões que penduram coisas nelas.
> **Base analisada:** WooCommerce **11.3.1** (`wp-content/plugins/woocommerce`) e a `release/2.1.0` do Flexify.

Este plano segue o [AGENTS.md](../AGENTS.md): API First, nada lido do DOM, controles só do kit, WooCommerce opcional (`modules/woocommerce` e `class_exists( 'WooCommerce' )`), e2e em três larguras com e sem WooCommerce.

---

## 1. O que já existe

Feito na Fase 5 do [plano da 2.1.0](planejamento-frontend-vue.md):

| Área | Coberto | Onde |
|---|---|---|
| Produtos | Lista com abas, filtros, colunas, variações, edição rápida, ações em massa; editor (geral, preços, estoque, entrega, downloads, atributos, variações, vinculados, imagens, categorias, tags); duplicar | `modules/woocommerce/products`, `Rest/WooCommerceProducts.php` |
| Taxonomias | Categorias, tags, atributos globais e termos | idem |
| Cupons | Lista e editor | `products/CouponsView.vue` |
| Pedidos | Lista, quadro por status, prévia, detalhe, notas, reembolso, ações do pedido, edição, criação manual, impressão, exportação CSV | `modules/woocommerce/orders`, `Rest/WooCommerceOrders.php` |
| Dashboard | Receita, métricas, canais, meta, pedidos recentes, mais vendidos | `modules/dashboard/cards/Store*` |

**O que falta, em uma frase:** tudo o que está em *WooCommerce → Configurações, Clientes, Relatórios/Analytics, Status, Marketing* e algumas peças do catálogo e do pedido que vieram nas versões 9.x–11.x (marcas, custo dos produtos, GTIN, avaliações, alertas de estoque, envios parciais).

> Dívida encontrada na análise: [docs/woocommerce.md](woocommerce.md) ainda descreve as telas como React (`react/main/products.tsx`) e lista os filtros `react-products` / `react-orders`. Atualizar na Fase 0.

---

## 2. Inventário do WooCommerce 11.3.1

### 2.1 Telas nativas

| Menu | URL | Como é feita | Fonte de dados para nós |
|---|---|---|---|
| Início | `admin.php?page=wc-admin` | React (wc-admin) | `wc-admin/onboarding/tasks`, `wc-analytics/admin/notes` |
| Pedidos | `page=wc-orders` / `edit.php?post_type=shop_order` | PHP | **já feito** |
| Clientes | `page=wc-admin&path=/customers` | React | `wc-analytics/reports/customers`, `wc/v3/customers` |
| Relatórios | `page=wc-reports` (legado) | PHP | `wc/v3/reports/*` (legado) |
| Analytics | `page=wc-admin&path=/analytics/*` | React | `wc-analytics/reports/*` |
| Marketing | `page=wc-admin&path=/marketing` | React | `wc-admin/marketing/*` |
| Configurações | `page=wc-settings&tab=…&section=…` | PHP (`WC_Settings_Page`) + trechos React (Pagamentos, E-mails) | ver 2.3 |
| Status | `page=wc-status&tab=status\|tools\|logs\|action-scheduler` | PHP | `wc/v3/system_status`, `system_status/tools`; logs e ações agendadas **sem rota** |
| Extensões | `page=wc-addons` | React (marketplace) | fica nativo |
| Produtos | `edit.php?post_type=product`, `product_attributes`, marcas, avaliações | PHP | parcialmente feito |

### 2.2 APIs disponíveis

| Namespace | Situação | Usar para |
|---|---|---|
| `wc/v3` | Estável, documentada | CRUD de produtos, variações, pedidos, notas, reembolsos, clientes, cupons, taxonomias, marcas, avaliações, classes de entrega, zonas e métodos de entrega, impostos e classes, gateways (com `settings`), configurações (`settings/{group}`), webhooks, `data/countries\|currencies\|continents`, `system_status` e ferramentas |
| `wc-analytics` | Estável, usada pelo próprio Woo | Relatórios com intervalo, comparação e segmentos (`reports/revenue/stats`, `orders`, `products`, `variations`, `categories`, `coupons`, `taxes`, `downloads`, `stock`, `customers`, `performance-indicators`), `leaderboards`, exportação e importação de histórico |
| `wc-admin` | Interna do Woo | `settings/payments` (ordem e provedores), `options`, `features`, `marketing/*`, `onboarding/*` |
| `wc-admin-email` | Interna | `settings/email/send-preview`, `preview-subject` |
| `wc/v4` | **Atrás da feature `rest-api-v4`, desligada por padrão** | Não usar como base. Só `fulfillments` não tem equivalente na v3 (ver Fase 7) |
| `wc/store/v1` | Loja (front) | Não se aplica ao admin |

### 2.3 Configurações: a peça que muda o plano

Desde a **10.9**, o WooCommerce tem uma API **pública** que transforma qualquer aba de configuração legada num esquema canônico:

- `Automattic\WooCommerce\Admin\Settings\LegacySettingsPageAdapter` — recebe um `WC_Settings_Page` e devolve `get_schema( $section )`.
- `Automattic\WooCommerce\Admin\Settings\SettingsUISchema::from_legacy_settings()` — o conversor: grupos (a partir dos marcadores `title`/`sectionend`), campos com `id`, `label`, `type`, `description`, `value`, `options`, `customAttributes` (min/max/step), `visibility` (regras de mostrar/esconder) e o adaptador de gravação de cada campo.
- `SettingsSectionRegistry` — seções registradas pelo jeito novo.

Tipos normalizados: `text`, `email`, `url`, `tel`, `password`, `number`, `integer`, `textarea`, `checkbox`, `radio`, `select`, `array` (multiselect e países), `date`, `time`, `datetime-local`, `info`. Tipos que o Woo não conhece (`color`, `image_width`, `relative_date_selector`, `wc_bacs_accounts` e os de extensões) **passam com o tipo cru** — é aí que entra o fallback (seção 3.2).

Consequência: **não vamos escrever uma tela por aba.** Escrevemos um renderizador de esquema e ele desenha Geral, Produtos, Contas, Avançado, Integração e as abas de extensões de terceiros de graça. Telas sob medida só onde o dado não é uma lista de campos: zonas de entrega, gateways, tabelas de impostos, e-mails.

### 2.4 Recursos novos (9.x–11.x) e onde vivem

| Recurso | Feature flag | Dado | Prioridade |
|---|---|---|---|
| Marcas (`product_brand`) | sempre | `wc/v3/products/brands` | alta |
| Custo dos produtos (COGS) | `cost_of_goods_sold` | campos `cost_of_goods_sold` no produto/variação/pedido (`CogsAwareRestControllerTrait`) | média |
| GTIN/UPC/EAN | sempre | `global_unique_id` no produto/variação | alta |
| Avaliações | sempre | `wc/v3/products/reviews` | alta |
| Alertas de "voltou ao estoque" | `StockNotifications` | **sem rota REST**; tabela própria + `NotificationQuery` | média |
| Envios parciais (fulfillments) | `fulfillments` (beta) | só `wc/v4/fulfillments` | baixa, condicional |
| Atribuição de origem | `order_attribution` | meta do pedido (já lida em `orders/{id}/context`) | feito |
| Direito de arrependimento (UE) | `order_withdrawal` | meta/notas do pedido | baixa |
| Editor de e-mail em blocos | `block_email_editor` | Gutenberg | **fica nativo** |
| Ponto de venda | `point_of_sale` | app móvel | fica nativo |
| Visibilidade do site (em breve) | sempre | `wc/v3/settings/site-visibility` | alta (simples) |

---

## 3. Arquitetura

### 3.1 Como as telas entram

O mesmo padrão de produtos e pedidos: **a URL nativa é tomada** por uma página `ModernScreen` que monta uma entrada Vue com rotas no hash, e `fd_classic=1` sempre devolve a tela nativa. Assim os links que extensões, e-mails e avisos apontam para `wc-settings&tab=shipping` continuam funcionando.

| Entrada nova | Toma | Hash |
|---|---|---|
| `entries/store-settings.ts` | `page=wc-settings` (todas as abas) | `#/general`, `#/shipping/zones/3`, `#/checkout/bacs`, … espelhando `tab`/`section` |
| `entries/customers.ts` | `page=wc-admin&path=/customers` | `#/`, `#/customer/12` |
| `entries/analytics.ts` | `page=wc-admin&path=/analytics/*` e `page=wc-reports` | `#/revenue`, `#/products`, … |
| `entries/store-status.ts` | `page=wc-status` | `#/status`, `#/tools`, `#/logs`, `#/scheduled-actions` |

`wc-admin` é uma SPA React do Woo: tomar `path=/customers` exige impedir o app deles de montar naquela rota (desenfileirar `wc-admin-app` só quando o `path` é nosso). É o primeiro risco técnico (seção 7).

Novas opções em **Configurações → WooCommerce**, como as que existem: `use_modern_store_settings`, `use_modern_customers`, `use_modern_analytics`, `use_modern_status`. Ligadas por padrão quando a fase fechar; o filtro `flexify-dashboard/woocommerce/page-enabled` passa a aceitar as novas páginas.

### 3.2 Motor de configurações

```
PHP (admin)                              Vue
───────────                              ───
LegacySettingsPageAdapter::get_schema ─▶ SettingsSchemaForm (modules/woocommerce/settings)
  + nossos acréscimos (tipos crus,          ├─ grupo → Section
    navegação de abas e seções)             ├─ campo → controle do kit por tipo (registro, não if)
                                            ├─ visibility → regras puras em shared/woo/settingsVisibility.ts
WC_Admin_Settings::save_fields  ◀──────    └─ dirty tracking (useUnsavedChanges, já existe)
  + do_action woocommerce_update_options_{tab}[_{section}]
```

- **Leitura:** a página de configurações é uma requisição do admin, então o PHP **imprime o esquema em JSON** (`<script type="application/json">`), como menu e avisos. É a regra "o que não cabe em rota" do AGENTS.md: várias extensões só registram a aba de configuração quando `is_admin()`, e uma rota REST devolveria a lista sem elas — resposta parcial em silêncio.
- **Gravação:** endpoint em `admin-ajax.php` (onde `is_admin()` é verdadeiro e as abas de extensões existem), com nonce e `manage_woocommerce`. Ele monta a aba, chama `WC_Admin_Settings::save_fields()` com os campos da seção, dispara os mesmos `woocommerce_update_options_*` que o formulário nativo dispara e **devolve o esquema novo em JSON** — nada de HTML em volta. Erros de validação voltam por campo.
- **Tipos:** registro `type → componente` (`text`→`Input`, `select`→`Select`, `array`→`EntityPicker`, `checkbox`→`Switch`/`Checkbox`, `radio`→`RadioGroup`, `color`→`ColorPicker`, `textarea`→`Textarea`, `info`→texto, `single_select_page`→busca de páginas). Extensões podem registrar renderizador para o tipo delas pelo sistema de hooks JS.
- **Fallback:** campo de tipo desconhecido, ou seção que imprime HTML próprio (`woocommerce_admin_field_{type}` sem esquema), vira um aviso "Esta configuração é editada na tela clássica" com link `fd_classic=1` para aquela seção. Nunca se perde configuração por falta de componente.
- Os campos `wc/v3/settings/{group}` ficam para quem precisar fora do admin (widgets, app); a tela não depende deles.

### 3.3 Onde o código mora

```
app/src/modules/woocommerce/
  settings/       motor de esquema + telas sob medida (shipping, payments, tax, emails)
  customers/
  analytics/
  status/
  products/       (já existe — recebe marcas, avaliações, importação)
  orders/         (já existe — recebe envios parciais)
app/src/shared/woo/   regras puras: visibilidade, períodos de relatório, CSV, taxas
admin/src/Rest/WooCommerce*.php        rotas novas (logs, ações agendadas, chaves de API, alertas de estoque, importação)
admin/src/Pages/WooCommerce/*Page.php  tomada das telas
admin/src/Ajax/WooCommerceSettings.php gravação das configurações (admin-ajax)
```

### 3.4 Rotas que precisaremos criar

| Rota (`flexify-dashboard/v1/woocommerce/…`) | Por quê |
|---|---|
| `settings/save` (admin-ajax) | seção 3.2 |
| `logs`, `logs/{file}`, `logs/{file}/delete` | não há REST para o `LogHandlerFileV2`; leitura paginada por linhas |
| `scheduled-actions`, `scheduled-actions/{id}/run\|cancel` | Action Scheduler não tem REST |
| `api-keys` (CRUD) | o Woo só tem `wp_ajax_woocommerce_update_api_key`; segredo mostrado **uma vez** |
| `stock-notifications` | tabela própria, sem REST |
| `products/import` (lotes) e `products/export` | o importador CSV roda por AJAX em lotes no admin; a rota faz o mesmo com upload pela biblioteca de mídia |
| `customers/{id}/summary` | estatísticas do cliente num lugar só (já existe parecido em `orders/{id}/context`) |

---

## 4. Fases

Cada fase fecha como as da 2.1.0: `npm run check`, `npm run test:e2e` (com e sem WooCommerce, três larguras, axe, sem rolagem horizontal), `php -l`, `composer dump-autoload --classmap-authoritative` quando houver classe nova, POT regenerado e **um commit por tela**.

### Fase 0 — Fundação do módulo de loja

- `ModernScreen` aceita tomar páginas `wc-admin&path=…` (prova de conceito em `/customers` com tela vazia).
- Detecção de recursos impressa no `woocommerce-data`: HPOS, Analytics ligado, features (`cost_of_goods_sold`, `fulfillments`, `order_attribution`, `point_of_sale`…), versões. As telas leem isso, não testam rota por tentativa.
- Mapa de capacidades por tela (`manage_woocommerce`, `view_woocommerce_reports`, `edit_shop_orders`, `manage_product_terms`).
- Itens de menu e destinos da barra inferior para as telas novas.
- Atualizar `docs/woocommerce.md` (React → Vue).
- **Verifica:** e2e abre `wc-admin&path=/customers` e vê o ponto de montagem; com `fd_classic=1` vê o app do Woo; sem Woo, a URL não existe.

### Fase 1 — Motor de configurações + abas simples

- Esquema impresso, renderizador por registro, visibilidade, rascunho não salvo, gravação via admin-ajax, fallback.
- Abas que saem só com o motor: **Geral, Produtos (todas as seções), Contas e privacidade, Visibilidade do site, Avançado** (configuração de páginas, recursos, REST legado), **Integração**, e as abas de extensões instaladas.
- **Verifica:** unidade das regras de visibilidade e da conversão de valores; e2e muda moeda e posição do símbolo, salva, recarrega e confere; muda uma opção na tela nativa e vê no Vue (ida e volta); aba de um mu-plugin de teste com tipo desconhecido mostra o fallback.

### Fase 2 — Entrega

- Zonas: lista ordenável, regiões (países, estados, CEPs com curingas e faixas) por `wc/v3/data/countries`, métodos por zona com ativar/desativar e configurações da instância (o `settings` da `wc/v3/shipping/zones/{id}/methods` traz os campos — reaproveita o renderizador da Fase 1).
- Classes de entrega (`products/shipping_classes`) e as opções da aba.
- **Verifica:** e2e cria zona com estado + faixa de CEP, adiciona frete fixo com custo por classe, reordena, apaga.

### Fase 3 — Pagamentos

- Lista de provedores na ordem do checkout (`wc-admin/settings/payments` para ordem e provedores, `wc/v3/payment_gateways` para ligar/desligar e configurar), métodos offline (transferência com contas bancárias — tipo `wc_bacs_accounts`, componente próprio —, cheque, na entrega).
- Onboarding do WooPayments e sugestões de provedores: **ficam no Woo**, com link.
- **Verifica:** e2e liga BACS, adiciona conta, reordena gateways, confere na `wc/v3`.

### Fase 4 — Impostos

- Opções (motor), classes de imposto, tabela de taxas por classe com edição em grade, ordenação, importação e exportação CSV (`shared/woo/taxCsv.ts` puro e testado).
- **Verifica:** unidade do CSV; e2e importa um CSV com duas taxas, edita uma, exporta e compara.

### Fase 5 — E-mails

- Lista de e-mails (destinatário, status, tipo), configurações de cada um e do remetente/modelo (motor, grupos `email_{id}`), pré-visualização (`wc-admin-email/settings/email/preview-subject` e a prévia do Woo) e envio de teste (`send-preview`).
- Com `block_email_editor` ligado, o botão "Editar conteúdo" leva ao editor de blocos nativo.
- **Verifica:** e2e desliga "Novo pedido", muda assunto, envia prévia (e-mail interceptado no fixture).

### Fase 6 — Catálogo completo

- Editor de produto: **marcas, GTIN (`global_unique_id`), custo (COGS, se ligado), datas agendadas de promoção, campos personalizados** (`wc/v3/products/custom-fields` para nomes, `meta_data` para valores).
- Tela de **marcas** (taxonomia com imagem) e de **classes de entrega** (se não ficou na Fase 2).
- **Avaliações:** lista, filtros por nota e status, aprovar/spam/lixeira, responder, verificadas.
- **Importar/exportar CSV** de produtos, com mapeamento de colunas.
- **Estoque:** relatório de estoque baixo/esgotado (`wc-analytics/reports/stock`) com edição em linha; alertas de "voltou ao estoque" (se o recurso estiver ativo).
- **Verifica:** e2e por tela; importação de um CSV de três produtos (simples, variável, variação).

### Fase 7 — Pedidos: o que falta

- Envios parciais (`fulfillments`), **só quando a feature e a `wc/v4` estiverem ligadas** — senão, nada aparece.
- Campos adicionais do checkout em blocos (Additional Checkout Fields) no detalhe e na edição.
- Custo e margem por pedido (COGS).
- Pedido de arrependimento (UE), se ligado.
- **Verifica:** e2e com a feature ligada e desligada.

### Fase 8 — Clientes

- Lista com busca, filtros (país, gasto, nº de pedidos, último pedido) e colunas da `wc-analytics/reports/customers` (inclui visitantes); fallback para `wc/v3/customers` quando o Analytics estiver desligado.
- Detalhe: dados, endereços editáveis, pedidos, downloads, gasto total, ticket médio, notas; criar cliente; ações (redefinir senha, abrir no editor de usuário).
- **Verifica:** e2e cria cliente, edita endereço, abre pedido a partir dele.

### Fase 9 — Analytics

- Uma tela por relatório (Receita, Pedidos, Produtos, Variações, Categorias, Cupons, Impostos, Downloads, Estoque, Clientes) com o mesmo esqueleto: período + comparação no endereço, indicadores (`performance-indicators`), gráfico por intervalo, tabela paginada, segmentos, exportação (síncrona até o limite, por e-mail acima — como o Woo).
- Visão geral com os indicadores e `leaderboards` escolhidos pelo usuário.
- Configurações do Analytics: status excluídos e acionáveis, período padrão, **importação do histórico** (`reports/import` com progresso).
- Gráficos: os SVG do kit; ApexCharts sob demanda só se um gráfico precisar (decisão D2 da 2.1.0).
- **Verifica:** unidade de períodos e comparação (`shared/woo/reportPeriods.ts`); e2e troca período, compara, segmenta e exporta CSV.

### Fase 10 — Status e ferramentas

- Relatório do sistema (`wc/v3/system_status`) com "copiar para suporte".
- Ferramentas (`system_status/tools` — limpar transients, regenerar lookups, etc.) com confirmação.
- **Logs** (rota nova): arquivos por origem, leitura paginada, busca, apagar.
- **Ações agendadas** (rota nova): fila por status, executar, cancelar, ver log.
- **Webhooks** (`wc/v3/webhooks`) e **chaves da REST API** (rota nova).
- **Verifica:** e2e roda uma ferramenta, cria e revoga chave (segredo visível só na criação), executa uma ação pendente.

### Fase 11 — Início, Marketing e encerramento

- Notas da caixa de entrada do Woo (`wc-analytics/admin/notes`) entram no painel de notificações da casca, com as ações delas.
- Tarefas de configuração da loja (`onboarding/tasks`) como cartão do dashboard enquanto houver pendência.
- Marketing: cupons já existem; canais e campanhas ficam no Woo, com link.
- Desempenho (cada entrada sob demanda), documentação em `docs/woocommerce.md`, teste da matriz completa.

### Fase 12 — Subpáginas nativas restantes

Pedido em 02/12/2026, revendo a decisão W6: trazer para o painel o que tinha ficado no WooCommerce.

- **Início** (`page=wc-admin`, sem `path`): tarefas de configuração, caixa de entrada, números do dia e o que precisa de ação (pedidos a processar, estoque baixo, avaliações pendentes).
- **Marketing** (`path=/marketing`): canais instalados e o estado deles, campanhas, recomendações e cupons (`wc-admin/marketing/*`).
- **Extensões** (`path=/extensions` e `page=wc-addons`): o catálogo do WooCommerce.com (busca e categorias, pela mesma API pública que a tela do WooCommerce usa no navegador), com o que já está instalado marcado; compra e assinatura continuam no WooCommerce.com.
- **Ponto de Venda**: a aba de configuração sai da lista nativa — é uma seção comum de campos.
- **Retirada local**: view própria sobre as opções que o WooCommerce registra na REST (`woocommerce_pickup_location_settings` e `pickup_location_pickup_locations`): ligar, título, imposto, custo e os locais.
- Continuam nativos: Blueprint (exporta e importa a configuração do site) e a conexão com o WooCommerce.com.
- **Verifica:** e2e de cada tela, com o link nativo abrindo a tela do painel.

### Fase 13 — Páginas de extensões

As páginas que outros plugins penduram nos menus do WooCommerce não têm dados para o painel redesenhar; elas continuam sendo delas, mas passam a fazer parte da navegação da loja.

- **Navegação da loja** em todas as telas do WooCommerce: os itens dos menus do WooCommerce (os nossos e os das extensões), lidos do menu que o PHP já imprime na página — no celular, a mesma lista num seletor.
- As páginas de extensões abrem dentro da casca com essa navegação por cima, como as nossas.
- **Verifica:** um mu-plugin no fixture registra uma página sob o WooCommerce; ela aparece na navegação da loja e abre dentro da casca, sem rolagem horizontal.

---

## 5. Ordem sugerida e tamanho

| Bloco | Fases | Por quê |
|---|---|---|
| **1º — Configurações** | 0, 1, 2, 3 | Maior ganho por esforço: o motor desenha a maior parte das abas de uma vez, e entrega + pagamentos são o que lojista mexe ao montar a loja |
| **2º — Operação diária** | 6, 8, 7 | Catálogo e clientes completam o dia a dia que produtos e pedidos já começaram |
| **3º — Visão** | 9, 4, 5 | Analytics é a fase maior; impostos e e-mails mudam pouco depois de configurados |
| **4º — Suporte** | 10, 11 | Usado com menos frequência; logs e ações agendadas exigem rotas novas |

---

## 6. Decisões em aberto

| # | Decisão | Recomendação | Alternativas |
|---|---|---|---|
| W1 | Tomar as URLs nativas (`wc-settings`, `wc-admin&path=…`) ou criar páginas próprias do Flexify | **Tomar**, com `fd_classic=1` — mantém links de extensões e e-mails | Páginas `flexify-dashboard-store-*` e links nativos intactos |
| W2 | Configurações: renderizador de esquema genérico ou telas sob medida por aba | **Genérico** sobre o `LegacySettingsPageAdapter` do Woo, sob medida só onde não é lista de campos | Tela por aba (mais bonita, muito mais código, quebra com extensões) |
| W3 | Analytics desligado no Woo | Telas que dependem dele mostram o estado e o botão de ligar; Clientes cai para `wc/v3` | Exigir Analytics |
| W4 | Recursos beta (fulfillments, `wc/v4`) | Só aparecem quando a feature está ligada; não ligar por nós | Ignorar até sair do beta |
| W5 | Relatórios legados (`wc-reports`) | Redirecionar para Analytics | Manter a tela legada |
| W6 | Marketplace, onboarding do WooPayments, editor de e-mail em blocos, POS | **Ficam nativos**, com link | Reescrever |

---

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Tomar `page=wc-admin&path=…` sem que o app React do Woo monte por cima | Prova de conceito na Fase 0 antes de qualquer tela |
| `SettingsUISchema` é recente (10.9) e pode mudar | Tudo passa por uma classe nossa que adapta; teste de integração PHP que gera o esquema de todas as abas e falha se o formato mudar |
| Extensões que salvam configuração em `woocommerce_update_options_*` lendo `$_POST` cru | O endpoint de gravação popula `$_POST` com os campos da seção antes de disparar os hooks, como o formulário nativo faria |
| Campos HTML próprios de extensões | Fallback por seção para a tela clássica (3.2) |
| Volume do Analytics em lojas grandes | Paginação no servidor, nada de "carregar tudo"; o cache do próprio `wc-analytics` |
| Chaves de API e logs expõem dados sensíveis | `manage_woocommerce`, segredo exibido uma vez, logs com escape e sem download direto por URL pública |
| Telas novas nunca rodaram num WP ativo (lição da Fase 5) | O e2e de cada fase roda no site Local real, com e sem WooCommerce |

---

## 8. Andamento

### Fase 0 — Fundação ✅

- `Pages/WooCommerce/WooAdminScreen.php`: base das telas que o WooCommerce desenha com o app React (`page=wc-admin&path=…`). Cada tela reivindica os `path` dela; o resto continua com o WooCommerce. O `wc-admin-app` sai da fila junto com tudo que depende dele, direta ou indiretamente — extensões registram as páginas delas com o app como dependência, e uma dependência volta com quem precisa dela.
- `WooCommerce::PAGE_OPTIONS` liga cada tela substituída a uma opção (`use_modern_customers_page`, `use_modern_store_settings`, `use_modern_analytics_page`, `use_modern_status_page`, ligadas por padrão) e o filtro `page-enabled` passa a valer para todas.
- O `woocommerce-data` ganhou `features` (recursos do WooCommerce que mudam uma tela), `pages` (telas substituídas ligadas), capacidades de relatórios, termos e usuários, e as URLs novas. No Vue, `useWooStore().has()` e os clientes `analytics` / `admin` em `useWooApi()`.
- **Clientes** como prova de conceito do `wc-admin`: lista do relatório de clientes (`shared/woo/customers.ts`, testado), com busca, tipo e ordenação no endereço.
- O fixture importa os pedidos de teste no Analytics na hora (`OrdersScheduler::import`) e apaga o visitante do relatório no fim.
- `docs/woocommerce.md` atualizado (as telas eram descritas como React).
- **Verificado:** `woocommerce-customers.e2e.ts` — a tela monta, o `#root` do WooCommerce não existe, axe e sem rolagem horizontal; busca e tipo no endereço; `fd_classic=1` devolve o app do WooCommerce; sem WooCommerce, nada.

### Fase 1 — Motor de configurações ✅

- `Integrations/WooCommerce/StoreSettings.php`: abas e seções (`woocommerce_settings_tabs_array`, `get_sections()`), o esquema de cada seção pelo `LegacySettingsPageAdapter` do WooCommerce, com cada campo marcado `drawn` (tipo que o painel sabe desenhar, filtro `settings-drawn-types`), e a gravação pelo caminho do formulário nativo: os valores vão para `$_POST` com os nomes do formulário e roda `WC_Admin_Settings::save()`, que dispara `woocommerce_settings_save_{tab}` e os `woocommerce_update_options_*` que as extensões escutam. Erros e mensagens do WooCommerce voltam lidos por reflexão (são estáticos privados, sem getter).
- `Pages/WooCommerce/SettingsPage.php`: toma `page=wc-settings` só em GET e só quando a seção é desenhável (`get_view()`: esquema com ao menos um campo desenhado, ou uma view própria). O resto fica com o WooCommerce — entrega, pagamentos, impostos, e-mails e PDV até as fases deles (filtro `settings-native`), chaves de API, webhooks, WooCommerce.com, Blueprint e seções sem campos (listas de extensões). Grava por admin-ajax (`flexify_dashboard_wc_settings_save`), que devolve a seção como ficou guardada.
- `ModernScreen` ganhou `get_boot_json()` (JSON ao lado do ponto de montagem) e `dequeue_with_dependents()`. O `settings.js` do WooCommerce procura o `#mainform` e quebrava: ele é enfileirado pela própria saída da página (que ainda roda, para o buffer descartado), então sai também em `admin_print_footer_scripts`.
- Vue (`modules/woocommerce/settings`): navegação por abas (lateral; select no celular) e seções (pílulas) como links de página, como no WooCommerce; `SchemaView` com um card por grupo; controles por registro (`fields/registry.ts`, um componente por família de tipo, `registerSettingsControl()` para extensões); visibilidade pelo metadado do WooCommerce e pelas regras que ele aplica por script (`CORE_VISIBILITY`, em `shared/woo/settings.ts`, testado); aviso de alterações não salvas. Campo de tipo desconhecido mostra o nome e o link para a tela clássica.
- Kit: `EntityPicker` (escolher vários: chips + `Select` com busca), `Input` aceita `time` e `datetime-local`; `core/api/ajax.ts` para as ações de admin-ajax, com o mesmo `ApiError` do cliente REST.
- **Visibilidade do site** tem view própria (o WooCommerce desenha essa aba com um slot React, sem campos): ao vivo / em breve, só páginas da loja, link privado.
- **Verificado:** `woocommerce-settings.e2e.ts` — aba Geral pelo esquema, sem o formulário nativo, axe e sem rolagem; campo some quando o checkbox que o controla desliga; salvar estoque grava no WooCommerce e a tela clássica mostra o mesmo valor; aba de uma extensão (mu-plugin do fixture) é desenhada, o campo de tipo desconhecido leva à tela clássica e o hook de gravação da extensão lê o `$_POST`; visibilidade do site salva; chaves de API ficam no WooCommerce; sem WooCommerce, nada.

### Fase 2 — Entrega ✅

- Seções da aba Entrega: zonas (`shipping-zones`) e classes (`shipping-classes`) têm views próprias; "Configurações de entrega" sai do motor de esquema; "Retirada local" fica no WooCommerce (é um app de blocos). `CUSTOM_VIEWS` passou a aceitar `aba/seção`.
- **Zonas** em ordem de correspondência, com regiões e métodos resumidos por zona (lidos por zona: a lista da `wc/v3` só traz nomes), mover para cima e para baixo, apagar; "Em qualquer outro lugar" (zona 0) sempre por último. O link nativo `zone_id=…` abre a zona aqui.
- **Zona**: nome, regiões (`EntityPicker` com continentes, países e estados), CEPs com curingas e faixas, e métodos ligados/desligados, configurados num painel lateral com o mesmo formulário das configurações, adicionados e apagados. Os campos de cada método vêm de `settings` da `wc/v3` e passam por `apiSettingsSchema()` / `apiValuesToSave()` (em `shared/woo/settings.ts`, testados), que os pagamentos também usam.
- **Achado:** `data/continents` mescla os dados de localidade sobre cada país e o `name` da localidade (a moeda, "Brazilian real") sobrescreve o do país. Os nomes vêm de `data/countries` (`regionOptions()`).
- **Classes de entrega**: lista, criar, editar e apagar.
- **Verificado:** `woocommerce-shipping.e2e.ts` — lista com axe e sem rolagem; `zone_id=new` abre a zona nova; zona com estado e faixa de CEP recebe uma taxa fixa com custo (conferido no WooCommerce); método desligado pela zona; classe criada e apagada; opções pelo esquema.

### Fase 3 — Pagamentos ✅

- A aba Pagamentos (`checkout`) inteira é a view `payments`. A lista segue o modelo do WooCommerce 11: provedores numa ordem só (`wc-admin/settings/payments/providers`), com os gateways de plugins e os métodos offline (transferência, cheque, na entrega) em grupo. Ligar e desligar pela `wc/v3`; mover dentro do grupo grava o mapa de ordem inteiro (`providers/order`), como a tela do WooCommerce faz (`moveProvider()`, testado). As sugestões de extensões ficam de fora.
- **Gateway**: título, descrição e ligado/desligado no topo; as demais configurações pelo formulário (sem repetir o título, que a `wc/v3` também põe em `settings`). Gateway que ainda precisa de configuração avisa e leva à tela dele. O link nativo `section=bacs` (ou pelo nome da classe) abre o gateway aqui (`StoreSettings::get_gateway_id()`).
- **Contas bancárias** do BACS: rota própria `woocommerce/payments/bacs-accounts` (`Rest/WooCommercePayments.php`) — o WooCommerce as guarda numa opção à parte e a `wc/v3` não as expõe.
- **Verificado:** `woocommerce-payments.e2e.ts` — lista com axe e sem rolagem; método offline descido dentro do grupo; `section=bacs` abre o gateway, que salva título e uma conta bancária (conferidos no WooCommerce).

### Fase 4 — Impostos ✅

- "Opções de imposto" pelo esquema, com as **classes de imposto** num cartão ao lado (o campo de classes do esquema não é salvo com a seção — o `SchemaView` agora não desenha campos que a gravação ignora). Cada classe tem a seção de **taxas** (`tax-rates`): lista editável, mover, remover, e uma gravação só por `taxes/batch` com o que foi criado, mudado, movido e removido (`rateChanges()`).
- **CSV** no formato do WooCommerce (mesmas colunas, `*` para "qualquer"), importado e exportado (`shared/woo/taxRates.ts`, testado; `core/download.ts` para entregar o arquivo).
- **Achado:** a aba Impostos só existe com os impostos ligados; o fixture liga e devolve como estava.
- **Verificado:** `woocommerce-taxes.e2e.ts` — opções e classes juntas, com axe e sem rolagem; classe criada; taxa adicionada à mão e outra importada de CSV, gravadas juntas (conferidas na tabela do WooCommerce).

### Fase 5 — E-mails ✅

- A aba E-mails é a view `emails`: os e-mails separados entre os que vão para a loja e os que vão para os clientes (com destinatário e ligado/desligado, impressos na página pelo `StoreSettings`), e abaixo as opções de remetente e de modelo pelo esquema — `SCHEMA_VIEWS` passa a valer para ela também.
- Tipos próprios das opções de e-mail: `email_image_url` e `email_font_family` são desenhados como URL e seleção (`TYPE_ALIASES`); botões e prévias que são parte da página do WooCommerce e não guardam nada (`email_color_palette`, `previewing_new_templates`, `email_improvements_button`, `slotfill_placeholder`) saem do esquema (`PAGE_ONLY_TYPES`).
- **E-mail** (`#/email/:id`; o link nativo `section=wc_email_new_order` abre aqui): as configurações dele pela `wc/v3/settings/email_{id}` (o mesmo `apiSettingsSchema()`), gravadas por `batch`; pré-visualização com dados de exemplo no iframe do próprio WooCommerce; envio de teste pela rota `wc-admin-email/settings/email/send-preview`, com o nonce que ela confere. Com o editor de e-mail em blocos ligado, o conteúdo continua no editor do WooCommerce.
- **Verificado:** `woocommerce-emails.e2e.ts` — lista e opções de remetente com axe e sem rolagem; o link nativo abre o e-mail de novo pedido, o assunto é salvo (conferido no WooCommerce), a pré-visualização aponta para o tipo certo e o teste é enviado.

### Fase 6 — Catálogo completo ✅

- **Editor de produto**: GTIN/UPC/EAN/ISBN (`global_unique_id`), marcas (`EntityPicker`), custo do produto quando o recurso está ligado (`cost_of_goods_sold`), e campos personalizados (meta sem `_` e de valor texto; os removidos vão com `value: null`, que é como o WooCommerce apaga uma meta — `customFieldsPayload()`).
- **Achado:** o WooCommerce só grava marcas pela REST quando a lista não está vazia, então tirar a última marca não tinha efeito. `WooCommerceProducts::clear_brands()` cobre esse caso.
- **Marcas**: a tela de categorias virou a de uma taxonomia em árvore (`taxonomy="categories" | "brands"`), com filtro por marca na lista de produtos.
- **Avaliações** (`#/reviews`): por situação, busca, aprovar, desaprovar, spam, lixeira, restaurar, apagar de vez, e resposta como comentário filho da avaliação (`wp/v2/comments`). *Produtos → Avaliações* do WooCommerce redireciona para cá (as ações da tela clássica continuam lá).
- **Estoque** (`#/stock`): relatório de estoque do Analytics por situação, com contadores, e quantidade alterada na linha (produto ou variação).
- **Exportar e importar CSV** (`#/export`, `#/import`) sobre as ações AJAX do próprio WooCommerce (`woocommerce_do_ajax_product_export` / `_import`), em lotes, com os nonces delas no `woocommerce-data`. O que só existe na página de importação dele — receber o arquivo e mapear as colunas — é a ação `flexify_dashboard_product_import_prepare` (`Integrations/WooCommerce/ProductTransfer.php`), que chama o mapeamento automático do WooCommerce. Colunas que ele não reconhece são listadas e ficam para o importador clássico.
- `core/api/ajax.ts` ganhou `postAdminAjaxForm()` (campos como formulário, `nome[]` e `nome[chave]`) e `uploadAdminAjax()`.
- **Fica para depois:** a lista de alertas "voltou ao estoque" — o recurso está atrás de uma flag experimental do WooCommerce e não tem rota REST; a rota própria entra quando ele sair do experimental.
- **Verificado:** `woocommerce-catalog.e2e.ts` — marca criada; editor grava GTIN, marca e campo personalizado (conferidos no produto); o link clássico de avaliações chega aqui, a avaliação pendente do fixture é aprovada e respondida; quantidade alterada no relatório de estoque; exportação baixa um CSV e um arquivo com cinco colunas é importado.

### Fase 7 — Pedidos: o que faltava ✅

- O contexto do pedido (`orders/{id}/context`) ganhou `checkout_fields` — os campos adicionais do checkout em blocos que o cliente preencheu (contato, pedido, cobrança e entrega), formatados pelo próprio `CheckoutFields` — e `cogs` — custo dos produtos e margem sobre as vendas dos itens depois dos descontos, só com o recurso ligado.
- **Achado:** o container do WooCommerce Blocks só reconhece a classe pelo nome sem a barra inicial; a string `'\Automattic\…\CheckoutFields'` falhava em silêncio. Usar `::class`.
- Detalhe do pedido: cartão "Campos do checkout", e custo e margem abaixo dos totais.
- **Envios parciais** (`FulfillmentsCard`): só com os recursos `fulfillments` e `rest-api-v4` ligados (os dois beta, desligados por padrão); lista os envios do pedido pela `wc/v4/fulfillments`, com situação e rastreio. Criar e editar envios continua na tela do WooCommerce enquanto o recurso é beta.
- **Fica para depois:** o pedido de arrependimento (UE, `order_withdrawal`) — experimental, sem rota.
- **Verificado:** `woocommerce-order-extras.e2e.ts` — com um campo de checkout registrado por um mu-plugin (como uma extensão faria) e o custo ligado, o pedido mostra o campo preenchido, o custo (R$ 40,00) e a margem (R$ 79,80), com axe e sem rolagem.

### Fase 8 — Clientes ✅

- **Detalhe** (`#/user/:id` para registrados, `#/guest/:id` para visitantes, pelo id do relatório): totais do relatório de clientes (pedidos, gasto, ticket médio, último pedido), últimos pedidos, downloads; para registrados, conta e endereços editáveis (o `AddressFields` dos pedidos) e o perfil do WordPress a um clique. Visitante não tem conta para editar.
- **Novo cliente** (`#/new`).
- **Achado:** a `wc/v3/customers` valida o e-mail de cobrança como e-mail mesmo vazio, e recusava o formulário. `customerPayload()` (testado) dá a ele o e-mail da conta quando está vazio.
- **Sem Analytics** a lista cai para `wc/v3/customers` (`customerFromAccount()`), só com contas registradas e sem pedidos ou gasto — o que só o relatório sabe fica com "—".
- **Verificado:** `woocommerce-customers.e2e.ts` — a lista leva ao visitante do fixture, com os pedidos dele; cliente criado e editado.

### Fase 9 — Analytics ✅

- `Pages/WooCommerce/AnalyticsPage.php` toma `page=wc-admin&path=/analytics*` e manda os relatórios legados (`page=wc-reports`) para a visão geral (W5). O `path` vai na página e o app abre o relatório certo (`routeOfPath()`, testado): `/analytics/revenue` → `#/report/revenue`.
- Relatórios **declarativos** (`shared/woo/reports.ts`, testado): cada um diz a rota da `wc-analytics`, os totais e as colunas. Um único `ReportView` desenha qualquer um — receita, pedidos, produtos, variações, categorias, cupons, impostos e downloads; estoque e clientes levam às telas próprias.
- Período e comparação no endereço (`usePeriod()`, sobre `shared/woo/reportPeriods.ts`, testado): os mesmos atalhos do WooCommerce, personalizado, período anterior ou ano anterior; o intervalo do gráfico acompanha o tamanho do período.
- Totais com a variação contra o período comparado (`TrendBadge`, invertida para devoluções e descontos); o total escolhido vira o gráfico (ApexChart, as duas séries); tabela ordenável e paginada pela rota; CSV de todas as linhas (`reportCsv()`).
- Visão geral com os indicadores (`reports/performance-indicators`) e os rankings (`leaderboards`).
- Configurações (`#/settings`) pelo grupo `wc_admin` da `wc/v3/settings` — o mesmo que a tela do WooCommerce grava — e importação do histórico com progresso (`reports/import`).
- **Verificado:** `woocommerce-analytics.e2e.ts` — visão geral sem o app do WooCommerce, com axe e sem rolagem; o link de receita abre o relatório, o período vai para o endereço e o CSV baixa; o relatório de produtos mostra a venda do fixture; configurações e importação; `wc-reports` chega aqui.

### Fase 10 — Status e ferramentas ✅

- `Pages/WooCommerce/StatusPage.php` toma `page=wc-status` nas abas status, ferramentas, logs e ações agendadas (as abas de extensões e as ações nativas por link continuam lá).
- **Relatório do sistema** (`wc/v3/system_status`) por seção, com "Copiar para o suporte" (`statusReportText()`, testado). **Ferramentas** (`system_status/tools`), cada uma com confirmação.
- Rotas novas em `Rest/WooCommerceStatus.php`, todas com `manage_woocommerce`: **logs** (arquivos do `LogHandlerFileV2` por origem, leitura paginada com busca, exclusão — com o log em banco, o painel avisa e leva à tela clássica), **ações agendadas** (Action Scheduler por situação, com contadores, busca, executar e cancelar) e **chaves da API REST** (listar, criar — o segredo aparece uma vez, a chave é guardada com hash como o WooCommerce faz —, alterar e revogar).
- **Webhooks** e **chaves da API** ganharam views nas seções de *Configurações → Avançado* (`api-keys`, `webhooks`), que deixaram de ser nativas.
- **Achado no teste:** o primeiro "Cancelar" clicado antes de a busca filtrar a lista cancelou outra ação pendente do site. Os botões agora levam o hook no nome acessível ("Cancelar flexify_e2e_action") e o teste mira só a ação dele; a ação cancelada por engano (`woocommerce_delete_legacy_report_transients`) foi reagendada.
- **Verificado:** `woocommerce-status.e2e.ts` — relatório com axe e sem rolagem; ferramenta executada; log do fixture lido; ação agendada do fixture cancelada; chave gerada (segredo mostrado uma vez) e revogada; webhook criado e apagado.

### Fase 11 — Início e encerramento ✅

- Dois cartões do dashboard na seção e-Commerce, para quem gerencia a loja: **Configuração da loja** (a lista de tarefas do WooCommerce, `wc-admin/onboarding/tasks`, com o progresso e as tarefas abertas) e **Caixa de entrada da loja** (as notas do WooCommerce e das extensões, `wc-analytics/admin/notes`, com as ações delas e dispensar).
- Marketing (canais e campanhas) fica no WooCommerce (W6).
- **Verificado:** `woocommerce-dashboard.e2e.ts` — os dois cartões aparecem na seção da loja, sem erro e com axe.

### Fase 12 — Subpáginas nativas restantes ✅

- `Pages/WooCommerce/HomePage.php` toma o **Início** (`page=wc-admin` sem `path`, menos os links de tarefa `&task=…`, que abrem dentro do app do WooCommerce), **Marketing** (`path=/marketing*`) e **Extensões** (`path=/extensions*`; `page=wc-addons` redireciona para lá). Opção `use_modern_store_home`.
- **Início**: o que precisa de atenção (`wc-analytics/activity-panel/counts`: pedidos a atender, avaliações a moderar, estoque baixo, cada um levando à tela filtrada), os números de hoje, a caixa de entrada e as tarefas de configuração (os mesmos cartões do dashboard; tarefa sem link próprio leva à tarefa no WooCommerce).
- **Marketing**: canais (`wc-admin/marketing/channels`) com o estado da configuração, campanhas, recomendações e atalho para os cupons.
- **Extensões**: o catálogo do WooCommerce.com por busca e categoria, pela rota `woocommerce/marketplace/*` (`Rest/WooCommerceMarketplace.php`), que lê no servidor a mesma API pública que a tela do WooCommerce chama do navegador e guarda por uma hora — a tela fala só com `core/api`. O que já está instalado aparece marcado; comprar e assinar continuam no WooCommerce.com.
- **Ponto de Venda**: saiu da lista nativa; a seção é desenhada pelo esquema.
- **Retirada local**: view própria sobre as opções que o WooCommerce registra na REST (`wp/v2/settings`: `pickup_location_settings`, `pickup_locations`).
- Continuam no WooCommerce: Blueprint e a conexão com o WooCommerce.com.

### Fase 13 — Páginas de extensões ✅

- **Navegação da loja** (`StoreNav`, sobre `shared/woo/storeNav.ts`, testado): as páginas do grupo do menu em que a página está — WooCommerce, Produtos… —, com as das extensões, lidas do menu que o PHP já imprime. A página atual é a que casa mais argumentos do endereço. Pílulas na largura cheia, seletor no celular. Fica no topo de produtos, pedidos, clientes, configurações, status e início (o Analytics já tem a navegação dele).
- **Páginas de extensões** e páginas nativas que continuam clássicas: `Pages/WooCommerce/StoreNavigation.php` põe a mesma navegação no topo, por uma entrada mínima (`entries/store-nav.ts`), em toda página sob um menu do WooCommerce que nenhuma tela do painel tomou (`ModernScreen::$taken_over`).

### Pendências conhecidas

- Alertas "voltou ao estoque" e pedido de arrependimento (UE): recursos experimentais do WooCommerce, sem rota REST; entram quando saírem do experimental.
- Blueprint e a conexão com o WooCommerce.com continuam nas telas do WooCommerce.
- Envios parciais: só leitura enquanto o recurso é beta.
- O teste antigo do editor de produto (`woocommerce-products`, "abre um produto pelo endereço e salva") oscila no celular e no tablet: passa na nova tentativa.
- Duas sessões rodando o Playwright ao mesmo tempo se atropelam (estado de login e pasta de resultados compartilhados): rodar uma por vez.
