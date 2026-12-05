# Plano: gestão de assinaturas (Woo Subscriptions) no Flexify Dashboard

> **Situação:** em execução desde 03/12/2026, com as recomendações da seção 6 aprovadas. O andamento de cada fase está na seção 8.
> **Objetivo:** gerir as assinaturas da loja pelo painel Vue — lista, detalhe, edição, ações de renovação, produtos e planos, configurações, relatórios — sem abrir as telas do Woo Subscriptions no dia a dia, e sem quebrar o que o plugin pendura em pedidos, produtos e e-mails.
> **Base analisada:** WooCommerce Subscriptions **9.4.2** (`wp-content/plugins/woocommerce-subscriptions`), WooCommerce 11.3.1, HPOS ligado, e a `release/2.1.0` do Flexify.

Este plano segue o [AGENTS.md](../AGENTS.md) e continua o [plano do WooCommerce](planejamento-woocommerce-completo.md): API First, nada lido do DOM, controles só do kit, e2e em três larguras. O Subscriptions é **opcional dentro de um opcional**: tudo mora em `modules/woocommerce/subscriptions` e, no PHP, atrás de `class_exists( 'WC_Subscriptions' )`. Sem ele, nada é registrado nem baixado.

---

## 1. O que já existe

| Área | Situação hoje | Por quê |
|---|---|---|
| Configurações → Assinaturas | **Quase toda desenhada** pelo motor de esquema | A aba é um `WC_Settings_Page` de verdade desde a 9.2; o `LegacySettingsPageAdapter` lê 15 dos 16 grupos. Só `wcs_external_trigger_url` cai no fallback. Falta conferir visibilidade e gravação (Fase 1) |
| E-mails do Subscriptions | Aparecem na view de e-mails | São `WC_Email` comuns (19, mais 4 de presente) |
| Ações do pedido | `wcs_retry_renewal_payment` provavelmente já aparece | Nossa rota lê o filtro `woocommerce_order_actions` e dispara `woocommerce_order_action_*` — **a conferir** |
| Navegação da loja | O item "Assinaturas" já aparece no `StoreNav` | O WooCommerce desenha o item do tipo de pedido no menu |
| Status | O bloco `subscriptions` vem na `wc/v3/system_status`; as ferramentas de cache vêm na `system_status/tools` | Depende de o `StatusView` desenhar seções desconhecidas — **a conferir** |
| Lista, detalhe, edição, produtos, relatórios | **Nada** | — |

**Bug atual, achado na análise:** `AnalyticsPage::redirect_legacy_reports()` manda todo `page=wc-reports` para o Analytics — inclusive `&tab=subscriptions`, que é onde estão **todos** os relatórios do Subscriptions (ele não integra com o Analytics). Hoje eles só abrem com `fd_classic=1`. Corrigido na Fase 0.

---

## 2. Inventário do Subscriptions 9.4.2

### 2.1 Telas nativas

| Tela | URL (HPOS) | URL (posts) | Como é feita |
|---|---|---|---|
| Lista | `admin.php?page=wc-orders--shop_subscription` | `edit.php?post_type=shop_subscription` | `WCS_Admin_Post_Types` sobre a lista de pedidos do Woo |
| Nova / editar | `…&action=new` / `…&action=edit&id={id}` | `post-new.php?post_type=…` / `post.php?post={id}&action=edit` | Meta boxes (`includes/core/admin/meta-boxes`) |
| Configurações | `admin.php?page=wc-settings&tab=subscriptions` | — | `WC_Settings_Page` (`src/Internal/Admin/Settings/Settings_Page.php`) |
| Relatórios | `admin.php?page=wc-reports&tab=subscriptions&report=…` | — | Relatórios legados (`includes/admin/reports`) |
| Verificação de saúde | `admin.php?page=wc-status&tab=wcs-health-check` | — | Aba própria, AJAX |
| Produto | editor de produto | — | Tipos `subscription` / `variable-subscription` e aba "Planos de assinatura" (React do próprio plugin) |
| Pedido | editor de pedido | — | Coluna e filtro de relação, meta box de pedidos relacionados e de novas tentativas |

### 2.2 Modelo de dados

- `WC_Subscription extends WC_Order`, tipo `shop_subscription`. HPOS com data store próprio; `wc_get_order( $id )` devolve a assinatura.
- **Situações:** `pending`, `active`, `on-hold`, `pending-cancel`, `cancelled`, `expired`, `switched` (+ `trash`). Transições validadas por `can_be_updated_to()`, que depende do que o gateway suporta (`subscription_suspension`, `_reactivation`, `_cancellation`, `_date_changes`…). Pagamento manual suporta tudo.
- **Datas:** `start`, `trial_end`, `next_payment`, `last_payment` (só leitura), `cancelled`, `end`, `payment_retry`. Regras em `prepare_dates_for_update()`: teste e próximo pagamento depois do início; próximo pagamento, fim e cancelamento depois do teste; fim depois do próximo pagamento e do último pedido. `can_date_be_updated()` diz o que é editável (início só em `pending`; o resto só se não encerrada e o gateway aceitar mudar data). A tela nativa ainda exige, **só no JS**, data futura com pelo menos 1 h.
- **Pedidos relacionados:** pai (`parent_id`), `renewal`, `switch`, `resubscribe`, guardados como meta no pedido (`_subscription_renewal` etc.), lidos por `WCS_Related_Order_Store`.
- **Agendamento:** Action Scheduler, grupo `wc_subscription_scheduled_event` (`woocommerce_scheduled_subscription_payment`, `_trial_end`, `_expiration`, `_end_of_prepaid_term`, `_payment_retry`).
- **Site duplicado:** `WCS_Staging` compara a URL com a guardada; numa cópia, todas as assinaturas viram manuais e os e-mails param. O site Local está nesse caso ou não conforme a URL gravada.

### 2.3 APIs disponíveis

| Rota | Serve para | Limite |
|---|---|---|
| `wc/v3/subscriptions` (CRUD, `batch`) | Ler e gravar assinatura: endereços, itens, período, datas, método de pagamento, `requires_manual_renewal`, `meta_data` | Filtros só os de pedido (`status`, `customer`, `product`, `search`, datas de criação). **Sem** filtro por próximo pagamento, método de pagamento ou presente; **sem** ordenar por próximo pagamento |
| `wc/v3/subscriptions/statuses` | Nomes das situações | — |
| `wc/v3/subscriptions/{id}/orders` | Pedidos pai, renovação e troca, com `order_type` | **Não traz reassinaturas**; sem paginação |
| `wc/v3/orders/{id}/subscriptions` | Assinaturas de um pedido (GET) e criar assinaturas a partir dele (POST) | — |
| `wc/v3/subscriptions/{id}/notes` | Notas | — |
| `wc/v3/settings/subscriptions` | Opções | Campos derivados e de tipo próprio ficam de fora |
| `wc/v3/subscriptions/storewide-plans`, `wc/v3/products/{id}/subscription-plans` | Criar, alterar, reordenar e apagar planos | **Sem GET** |

**Armadilhas da `wc/v3` que o plano contorna:**

1. `status` grava **cru** (sem validar a transição e sem os efeitos: datas de cancelamento, fim do período pago, reagendamento). `transition_status` faz certo, mas uma transição proibida lança `Exception` comum, que o controlador do Woo não captura: vira **500**, não 400.
2. Datas só são aceitas em UTC `Y-m-d H:i:s` ou timestamp. O formato ISO com `T` — o mesmo que a própria API devolve — dá 400.
3. A `wc/v3` não aplica `can_date_be_updated()`.
4. Fora de `is_admin()` (toda requisição REST), uma assinatura com produto indisponível não pode ser reativada.

### 2.4 O que não tem rota (precisaremos criar)

| Precisa de | Hoje é | Rota nova (`flexify-dashboard/v1/woocommerce/subscriptions/…`) |
|---|---|---|
| Lista com filtros, ordenação e contadores | list table + SQL próprio | `GET /` e `GET /summary` |
| Transições e datas permitidas por assinatura | lógica no PHP da meta box | `GET /{id}/context` |
| Mudar situação com erro limpo | `update_status()` | `POST /{id}/status` e `POST /bulk` |
| Processar renovação, criar renovação pendente, criar pedido pai, reenviar avisos ao cliente | `woocommerce_order_action_wcs_*` | `POST /{id}/action` |
| Datas com as regras da tela nativa | meta box + JS | `POST /{id}/schedule` |
| Pedidos relacionados com reassinaturas e rótulo | meta box | dentro do `context` |
| Ler planos de assinatura | meta do produto / opção | `GET /plans`, `GET products/{id}/plans` |
| Relatórios e números do painel | relatórios legados, sem REST | `GET /reports/{relatório}` |
| Novas tentativas de pagamento | tabela `wcs_payment_retries`, sem REST | dentro do `context` e do contexto do pedido |

### 2.5 Módulos do plugin e o que cada um pede do painel

| Módulo | Ligado por | O que o painel mostra/edita |
|---|---|---|
| Troca de plano (switching) | `allow_switching`, `apportion_*` | Configurações; pedidos de troca no detalhe; situação `switched` |
| Novas tentativas (payment retry) | `enable_retry` | Tentativas do último pedido de renovação, situação e data da próxima; regras são só código (`wcs_default_retry_rules`) |
| Presente (gifting) | `gifting_enable_gifting` | Destinatário no detalhe e na edição (`_recipient_user`); filtro "presente" na lista; reenviar e-mail do destinatário |
| Renovação antecipada | `enable_early_renewal` | Só configuração (é coisa do cliente) |
| Downloads vinculados | `enable_downloadable_file_linking` | Campo no editor de produto (tabela própria) |
| Planos de assinatura (ex-APFS) | sempre, desde a 9.0 | Planos por produto e planos da loja toda |
| Sincronização de cobrança | sempre | Dia de cobrança no produto; configurações de proporcionalidade |
| Cupons de assinatura | sempre | Tipos `sign_up_fee`, `sign_up_fee_percent`, `recurring_fee`, `recurring_percent`; limite de pagamentos (`_wcs_number_payments`) |
| Verificação de saúde | sempre (varredura noturna opcional) | Aba própria em Status, AJAX |
| Fila dedicada / gatilho externo | opções | URL com token, regenerar token |

**Tipos de produto:** desde a 9.0, `subscription` e `variable-subscription` são **opcionais** (`enable_simple_subscription` / `enable_variable_subscription`, desligados por padrão). O caminho que o Subscriptions recomenda agora são **planos de assinatura** em produtos simples e variáveis.

---

## 3. Arquitetura

### 3.1 Como as telas entram

Igual a pedidos: a URL nativa é tomada por uma `ModernScreen`, as rotas internas vão no hash e `fd_classic=1` devolve a tela do Subscriptions.

| Peça | Toma | Hash |
|---|---|---|
| `Pages/WooCommerce/SubscriptionsPage.php` + `screens/subscriptions.ts` + `entries/subscriptions.ts` | `load-woocommerce_page_wc-orders--shop_subscription` (HPOS) e `edit.php?post_type=shop_subscription` (posts); `post.php` / `post-new.php` da assinatura redirecionam | `#/`, `#/subscription/:id`, `#/subscription/:id/edit`, `#/new`, `#/reports/*` |

- Opção `use_modern_subscriptions_page` em `WooCommerce::PAGE_OPTIONS`, ligada por padrão, só existe com o Subscriptions ativo.
- Navegação sem recarregar: regra em `shared/navigation/screens.ts` (`page: 'wc-orders--shop_subscription'`) e carregador em `shell/navigation/loaders.ts`.
- Ações nativas por formulário (`action=…` na lista) continuam indo para a tela do Subscriptions, como em pedidos.

### 3.2 Dado e rotas

- `woocommerce-data` ganha `subscriptions`: versão, situações e nomes, períodos e intervalos (`wcs_get_subscription_period_strings()`, `…_interval_strings()`, `wcs_get_subscription_ranges()`), módulos ligados (retry, presente, troca, tipos de produto), modo do site (ao vivo / cópia, com a URL ao vivo) e, por gateway, o que ele suporta. As telas leem isso; não testam rota por tentativa.
- `Rest/WooCommerceSubscriptions.php` com as rotas da seção 2.4, todas com `edit_shop_orders` (o tipo usa `capability_type => shop_order`), `manage_woocommerce` para relatórios e ações de cobrança.
- Gravações simples (endereços, itens, nota, meta) vão pela `wc/v3/subscriptions`. **Situação, datas e ações vão pelas nossas rotas**, que validam antes (`can_be_updated_to()`, `can_date_be_updated()`) e chamam os mesmos métodos que a tela nativa (`update_status()`, `maybe_cancel()`, `update_dates()`, os `*_action_request` públicos de `WCS_Admin_Meta_Boxes`), devolvendo 400 com a mensagem do Subscriptions.
- Regras puras em `shared/woo/subscriptions.ts` (testadas): texto do período ("R$ 49,90 a cada 2 meses"), ordem e validação das datas (espelho de `prepare_dates_for_update()` + a regra de 1 h), conversão de data local para UTC `Y-m-d H:i:s`, normalização para receita mensal.

### 3.3 Onde o código mora

```
app/src/modules/woocommerce/subscriptions/
  SubscriptionsPage.vue  SubscriptionsList.vue  SubscriptionDetails.vue  SubscriptionEditor.vue
  ScheduleCard.vue  RelatedOrdersCard.vue  PaymentMethodCard.vue  reports/
  routes.ts  queries.ts
app/src/modules/woocommerce/products/editor/   (recebe tipos e planos de assinatura)
app/src/modules/woocommerce/orders/            (recebe relação e cartão de assinaturas)
app/src/shared/woo/subscriptions.ts            regras puras
admin/src/Rest/WooCommerceSubscriptions.php
admin/src/Pages/WooCommerce/SubscriptionsPage.php
admin/src/Integrations/WooCommerce/Subscriptions.php   detecção, boot, relatórios
```

Reaproveitado de pedidos: `AddressFields`/`AddressModal`, `OrderNotes` (apontando para `subscriptions/{id}/notes`), linhas de item (`orderLines.ts`), `ExtensionCard` (filtro `flexify-dashboard/subscriptions/detail/sidebar`), `StatStrip`, `ListPanel`, `useRouteFilters`, `useSelection`, `runInSequence`.

---

## 4. Fases

Cada fase fecha como as do plano do WooCommerce: `npm run check`, e2e filtrado (`e2e/woocommerce-subscriptions`) nas três larguras com axe e sem rolagem horizontal, `php -l`, `composer dump-autoload --classmap-authoritative` quando houver classe nova, POT regenerado e **um commit por fase**.

### Fase 0 — Fundação

- `Integrations/WooCommerce/Subscriptions.php`: detecção e o bloco `subscriptions` do `woocommerce-data`.
- `SubscriptionsPage.php` tomando as duas URLs, com a tela vazia montada (prova de conceito), opção e filtro `page-enabled`.
- Regra de navegação e carregador.
- **Correção:** `redirect_legacy_reports()` só redireciona as abas do núcleo (`orders`, `customers`, `stock`, `taxes`); abas de extensões ficam onde estão até a Fase 7.
- **Fixture** `app/e2e/support/subscriptions.php` (à parte do `fixtures.php`, que outras sessões editam): liga os tipos de produto, cria um produto de assinatura e um simples com plano, um cliente e três assinaturas com pagamento manual e datas conhecidas (ativa, suspensa, cancelamento pendente) e um pedido de renovação; no fim, apaga tudo e devolve as opções. Nada de `wp wc-subs generate`: ele cria dados aleatórios.
- **Verifica:** e2e abre `wc-orders--shop_subscription` e vê o ponto de montagem; `fd_classic=1` devolve a lista do Subscriptions; `wc-reports&tab=subscriptions` não redireciona mais; com o Subscriptions desligado, nada aparece e o WooCommerce segue igual.

### Fase 1 — Configurações

O motor já desenha a aba; esta fase é fazer ficar certa.

- **Gravação de ida e volta:** os campos derivados (`is_option => false`) — troca de plano, suspensões, proporcionalidade, adicionar à assinatura — são "empacotados" pelo Subscriptions em `woocommerce_update_options_subscriptions` lendo o `$_POST`. Conferir que o nosso caminho de gravação (que já popula o `$_POST`) produz as opções reais (`allow_switching`, `apportion_recurring_price`, `apportion_length`, `max_customer_suspensions`…).
- **Visibilidade:** regras que o Subscriptions aplica por script (modal só com renovação antecipada, limite e período só com suspensões ligadas, tipos virtual/físico conforme o comportamento escolhido, texto do presente só com presente ligado) entram como as `CORE_VISIBILITY`, num registro próprio do módulo.
- Campos `info` que são mensagens de erro do script (`*_error`) saem do esquema; a validação equivalente ("escolha ao menos um tipo") vira erro de campo.
- `wcs_external_trigger_url`: controle próprio — URL só leitura, copiar, regenerar token (ação de admin-ajax nossa sobre a mesma função do `wcs_regenerate_external_trigger_token`).
- Grupos que não vieram no esquema (planos da loja toda, "adicionar à assinatura") ficam para a Fase 5; até lá, aviso com link para a tela clássica.
- **Verifica:** unidade das regras de visibilidade; e2e liga suspensões com limite 2, salva, confere `max_customer_suspensions = 2` no WordPress e o valor de volta na tela clássica; troca de plano com "variável" grava `allow_switching = variable`.

### Fase 2 — Lista

- Rotas `GET subscriptions` e `GET subscriptions/summary` sobre `WC_Order_Query` com o tipo `shop_subscription`: filtros situação, busca, produto, cliente, método de pagamento (incluindo manual), presente, próximo pagamento entre datas; ordenação por início, próximo pagamento, fim e total; linha enxuta (número, situação, cliente, resumo dos itens, total recorrente e período, datas, número de pedidos, método, manual, ações permitidas).
- Tela: abas por situação com contadores (`StatStrip`), colunas como as nativas, "atrasado" no próximo pagamento, filtros no endereço, colunas ocultáveis, cartão no celular.
- Ações por linha e em massa (reativar, suspender, cancelar agora, cancelar ao fim do período, lixeira, restaurar, excluir): só as que `can_be_updated_to()` permite para aquela linha; em massa pela rota `bulk`, que devolve erro por item.
- **Verifica:** unidade do texto de período; e2e filtra por situação e por produto, ordena por próximo pagamento, suspende e reativa a assinatura do fixture, confere no WordPress.

### Fase 3 — Detalhe

- Rota `GET subscriptions/{id}/context`: transições permitidas, datas editáveis, ações disponíveis, métodos de pagamento válidos para troca pelo admin com os campos de cada um (`woocommerce_subscription_payment_meta`), pedidos relacionados com tipo (inclusive reassinatura), contagem de pagamentos e falhas, novas tentativas do último pedido de renovação, destinatário do presente, se o site é uma cópia.
- Tela `#/subscription/:id`: resumo (situação, total recorrente, período), cronograma, cliente e endereços, itens, pagamento, pedidos relacionados (levam ao pedido na tela de pedidos), notas, cartões de extensões.
- Ações: mudar situação (com "cancelar agora" e "cancelar ao fim do período pago" explicados), processar renovação, criar renovação pendente, criar pedido pai, enviar aviso ao cliente. **Processar renovação cobra o cliente** quando o gateway é automático: confirmação com o valor e o método.
- Atalho "ver ações agendadas desta assinatura" para a tela de status filtrada.
- **Verifica:** e2e abre a assinatura do fixture, vê os pedidos relacionados, cria uma renovação pendente (manual, sem cobrança) e confere o pedido novo; tenta uma transição proibida pela rota e recebe 400, não 500.

### Fase 4 — Edição e criação

- Cronograma: período, intervalo e datas pela rota `schedule`, com validação no cliente (regras puras) e no servidor (`update_dates()`), datas locais convertidas para UTC.
- Cliente, endereços, nota, método de pagamento e seus campos, renovação manual, destinatário do presente, vincular pedido pai.
- Itens: adicionar, remover, quantidade, pela `wc/v3` (`quantity: 0` remove). **A conferir:** se a `wc/v3` recalcula os totais da assinatura ao mudar itens; se não, a rota chama `calculate_totals()`.
- Nova assinatura (`#/new`): cliente, período, itens, datas, pagamento manual. E "criar assinaturas a partir deste pedido" no detalhe do pedido (`POST orders/{id}/subscriptions`).
- **Verifica:** unidade da validação de datas (cada regra) e da conversão UTC; e2e muda o próximo pagamento e o intervalo e confere no WordPress e no Action Scheduler; cria uma assinatura nova e a vê na lista.

### Fase 5 — Produtos e planos

- **Planos de assinatura** em produtos simples e variáveis: seção no editor, lida pela nossa rota (não há GET) e gravada pelas rotas do Subscriptions (`products/{id}/subscription-plans`). Planos da loja toda numa view da aba de configurações (`storewide-plans`) e a seção "adicionar à assinatura".
- **Tipos `subscription` e `variable-subscription`**, oferecidos quando a opção está ligada ou o produto já é desse tipo: preço, período, intervalo, duração, taxa de adesão, teste, dia de cobrança, limite, frete único, presente; o mesmo nas variações. Gravados por uma rota nossa que faz o que `save_subscription_meta()` faz — a `meta_data` da `wc/v3` não sincroniza `_regular_price`/`_price` nem limita a duração ao intervalo válido.
- Variação com assinaturas ativas não pode ser apagada (mesma regra de `wcs_validate_variation_deletion`).
- Lista de produtos: preço com período ("R$ 49,90 / mês") e filtro por tipo de assinatura.
- Cupons: os quatro tipos de desconto de assinatura no `Select` e o "número de pagamentos" (`_wcs_number_payments`).
- Downloads vinculados (se o módulo estiver ligado): campo no editor.
- **Verifica:** unidade do formulário (períodos, faixas); e2e cria um produto de assinatura mensal com teste de 7 dias e confere a meta e o preço; adiciona um plano a um produto simples; cupom de taxa recorrente com limite de 3 pagamentos.

### Fase 6 — Pedidos, clientes e e-mails

- Lista de pedidos: selo da relação (inicial, renovação, troca, reassinatura) e filtro por relação, pela consulta da `wc/v3/orders` (`woocommerce_rest_orders_prepare_object_query`).
- Detalhe do pedido: cartão "Assinaturas" (`orders/{id}/subscriptions`), novas tentativas do pedido de renovação, e conferir que "Tentar pagamento novamente" já sai pela nossa rota de ações.
- Detalhe do cliente: assinaturas do cliente, com situação e próximo pagamento.
- E-mails: conferir agrupamento (loja/cliente) e prévia dos 23 e-mails do Subscriptions.
- **Verifica:** e2e filtra pedidos de renovação e vê o do fixture; o pedido mostra a assinatura; o cliente do fixture lista as três.

### Fase 7 — Relatórios e dashboard

O Subscriptions não integra com o Analytics; tudo está nos relatórios legados, com SQL que já cobre HPOS e posts.

- Rotas `reports/{summary|events|upcoming|retention|products|customers|retries}` sobre as classes `WCS_Report_*` (carregando `WC_Admin_Report` antes) ou o SQL delas, com o cache que elas já usam.
- Telas no Analytics, num grupo "Assinaturas" da navegação dele: eventos por data (adesões, renovações, trocas, cancelamentos, saldo), receita recorrente prevista, retenção, por produto, por cliente, novas tentativas. Período e comparação no endereço (`usePeriod()`), CSV.
- `wc-reports&tab=subscriptions` passa a redirecionar para lá.
- Cartões do dashboard (seção e-Commerce): receita recorrente mensal e assinaturas ativas; renovações dos próximos 7 dias; adesões e cancelamentos do mês; pagamentos com falha.
- **Verifica:** unidade da normalização mensal; e2e abre os relatórios com o fixture e confere os totais; o cartão mostra a receita das assinaturas ativas.

### Fase 8 — Status, saúde e site duplicado

- Status: o bloco `subscriptions` do relatório do sistema e as ferramentas de cache do Subscriptions aparecem (conferir); ações agendadas filtráveis pelo grupo `wc_subscription_scheduled_event`.
- Site duplicado: aviso próprio no topo da tela de assinaturas, com as duas ações do Subscriptions (manter manual / tornar este o site ao vivo) — e conferir como o aviso nativo e o selo do menu chegam na casca.
- Verificação de saúde: ver decisão A6.
- **Verifica:** e2e com a URL gravada diferente (cópia) mostra o aviso; com a igual, não.

### Fase 9 — Encerramento

- `docs/woocommerce.md` ganha a seção de assinaturas; POT e `pt_BR`.
- e2e completo do módulo com e sem o Subscriptions; teste de que sem ele nenhum chunk de assinaturas é baixado (orçamento de bundle).

---

## 5. Ordem sugerida e tamanho

| Bloco | Fases | Por quê |
|---|---|---|
| **1º — Operação** | 0, 2, 3 | Lista e detalhe são o dia a dia de quem vende assinatura; a Fase 1 é pequena e pode entrar junto |
| **2º — Edição** | 4, 1 | Corrigir data e método de pagamento é o pedido de suporte mais comum |
| **3º — Catálogo** | 5 | Maior risco técnico (dois jeitos de vender assinatura, React próprio do plugin) |
| **4º — Visão** | 6, 7 | Relatórios exigem rotas novas e são a maior fase depois da 5 |
| **5º — Suporte** | 8, 9 | Raro no dia a dia |

---

## 6. Decisões em aberto

| # | Decisão | Recomendação | Alternativas |
|---|---|---|---|
| A1 | Tomar as URLs nativas das assinaturas | **Tomar**, com `fd_classic=1`, como pedidos — links de e-mails, notas e extensões continuam funcionando | Página própria do Flexify |
| A2 | Tela própria ou dentro da tela de pedidos | **Tela própria** (`subscriptions`), reaproveitando os componentes de pedidos — é outro item de menu e outra URL | Aba `#/subscriptions` na tela de pedidos |
| A3 | Lista e mudanças de situação/data | **Rotas nossas** para lista, situação, datas e ações; `wc/v3` só para gravações simples — por causa das armadilhas da seção 2.3 | Só `wc/v3`, aceitando sem filtro por próximo pagamento e 500 em transição proibida |
| A4 | Produtos | **Planos de assinatura primeiro** (o caminho atual do Subscriptions); tipos `subscription`/`variable-subscription` quando a opção está ligada ou o produto já é do tipo | Só os tipos clássicos; ou só planos |
| A5 | Relatórios | **No Analytics**, grupo "Assinaturas", com rotas sobre os relatórios legados. Receita mensal só das **ativas** (cancelamento pendente não renova) | Tela de relatórios dentro da tela de assinaturas; manter os legados |
| A6 | Verificação de saúde, gatilho externo, regras de nova tentativa | **Verificação de saúde fica nativa** (com o `StoreNav` por cima); regras de nova tentativa só leitura (são código) | Reescrever a verificação de saúde sobre as ações AJAX dela |
| A7 | Processar renovação no painel | **Sim**, com confirmação mostrando valor e método — é a mesma ação da tela nativa | Deixar só na tela clássica |

---

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Processar renovação ou trocar método de pagamento cobra um cliente de verdade | Confirmação com valor e gateway; e2e só com pagamento manual |
| Transição proibida pela `wc/v3` vira 500 | Nossa rota checa `can_be_updated_to()` antes e devolve 400 |
| Datas em ISO recusadas; fuso | Uma função (`toSubscriptionDate()`, testada) converte local → UTC `Y-m-d H:i:s`; o servidor revalida com `update_dates()` |
| O site Local ser visto como cópia (pagamentos automáticos desligados) | O fixture não mexe na trava de URL; a Fase 8 testa os dois estados restaurando a opção |
| Campos derivados das configurações mudam entre versões do Subscriptions | e2e de ida e volta comparando com as opções reais |
| Planos de assinatura são desenhados por React do próprio plugin, sem GET | Rota de leitura nossa sobre a meta (`_wcsatt_schemes`) pelas classes `WCS_ATT_*`, nunca o JSON cru |
| Relatórios legados só carregam na tela deles | A rota carrega `WC_Admin_Report` antes; resultado com o cache do próprio Subscriptions |
| Reativar assinatura com produto indisponível falha fora de `is_admin()` | A rota devolve a mensagem certa e oferece a tela clássica |
| Subscriptions é pago e atualiza com frequência | Toda dependência de classe interna passa por `Integrations/WooCommerce/Subscriptions.php`, com `method_exists`/`class_exists` e queda para a tela clássica |
| Telas novas nunca rodaram num WP ativo | e2e de cada fase no site Local real, com e sem o Subscriptions |

---

## 8. Andamento

### Fase 0 — Fundação ✅

- `Integrations/WooCommerce/Subscriptions.php`: detecção (`is_active()`) e o bloco `subscriptions` do `woocommerce-data` (situações sem o `wc-`, períodos e intervalos, módulos ligados, site duplicado, o que cada gateway ligado suporta), por filtro — o `WooCommerce::get_js_data()` não precisou mudar. Também derruba a página `subscriptions` do `page-enabled` quando o plugin não está ativo.
- `Pages/WooCommerce/SubscriptionsPage.php` toma `wc-orders--shop_subscription` (HPOS) e `edit.php?post_type=shop_subscription` (posts), só na lista: adicionar e editar continuam no plugin até as Fases 3 e 4. Só toma a tela se o build tiver a entrada — sem ela a página ficaria vazia.
- Opção `use_modern_subscriptions_page` (ligada), regra de navegação e carregador da casca, entrada `subscriptions`.
- **Correção:** `AnalyticsPage::redirect_legacy_reports()` só leva ao Analytics as abas do núcleo (`orders`, `customers`, `stock`, `taxes`).
- Fixture `app/e2e/support/subscriptions.php` (`wpSubscriptions()` no `wp.ts`): produto de assinatura, assinante e três assinaturas manuais (ativa com pedido de renovação, suspensa, cancelamento pendente).
- **Achado:** a limpeza do `fixtures.php` apaga todo produto cujo nome começa com "E2E ". O produto do fixture se chama "Assinatura Mensal E2E".
- **Verificado:** `vue-tsc`, Vitest, `php -l`; o fixture cria e apaga tudo, inclusive as ações agendadas. O e2e (`woocommerce-subscriptions.e2e.ts`) e o build ficaram para quando o site compartilhado liberar — outra sessão estava com o Playwright rodando.

### Fase 2 — Lista ✅

- `Rest/WooCommerceSubscriptions.php`: `GET woocommerce/subscriptions` sobre `wc_get_orders()` com o tipo `shop_subscription` — situação, busca (a do próprio plugin, `wcs_subscription_search()`), produto (`wcs_get_subscriptions_for_product()`), cliente, método de pagamento (`manual` = `_requires_manual_renewal`), presente (`_recipient_user`), próximo pagamento entre datas; ordena por criação, número, início, próximo pagamento e fim (cláusula nomeada de `meta_query`). A linha traz o total recorrente na frase do plugin ("R$ 49,90 / month"), as datas em UTC, se está atrasada, quantos pedidos tem e **as ações que o plugin permite agora** (`can_be_updated_to()`).
- `GET …/summary` (contagem por situação do data store) e `POST …/bulk` (reativar, suspender, cancelar ao fim do período — o `maybe_cancel()` do plugin —, cancelar agora, lixeira, restaurar, excluir), uma por vez, com erro por item; o que a assinatura não permite volta como erro, não como 500.
- Tela: abas por situação com contadores, busca, filtros no endereço (próximo pagamento, método, presente, cliente, produto), ordenação, seleção com as ações que ao menos uma linha selecionada permite, menu por linha; cancelar e excluir pedem confirmação. O número leva à tela do plugin até a Fase 3.
- `shared/woo/subscriptions.ts` (testado): tipos, tom de cada situação, resumo dos itens, ações destrutivas.
- **Verificado:** a rota contra o fixture (filtros, ordenação, contadores; "Cancelar" de uma ativa vira cancelamento pendente; transição proibida volta como erro do item), `vue-tsc`, Vitest. O e2e da lista está escrito e roda junto com o da Fase 0 quando o site liberar.

### Fase 3 — Detalhe ✅

- `GET woocommerce/subscriptions/{id}/context`: a linha da lista (com as ações permitidas), o menu "Ações" da tela do plugin — montado pelo mesmo filtro `woocommerce_order_actions`, com `$theorder` apontando para a assinatura, então entram as ações do plugin (processar renovação, criar renovação ou pedido pai pendente, avisos ao cliente) e as de outras extensões —, os pedidos relacionados com o tipo (inclusive reassinatura, que a `wc/v3` deixa de fora), as datas que o plugin deixa mudar, pagamentos e falhas, suspensões, novas tentativas do último pedido de renovação e o destinatário do presente.
- `POST …/{id}/action` roda a ação pelo mesmo `woocommerce_order_action_*` da tela nativa e responde com os avisos que o plugin deixaria para a próxima página do admin (tirados da fila dele) e os pedidos criados.
- Tela `#/subscription/:id`: itens e total recorrente, pedidos relacionados (abrem na tela de pedidos), notas (o `OrderNotes` ganhou a prop `resource`), cronograma com "atrasado", pagamento e tentativas, cliente, destinatário, endereços. Processar renovação pede confirmação com o valor e o método — ou diz que cria um pedido a pagar, quando é manual; avisos ao cliente também. Aviso quando o site é uma cópia do site ao vivo.
- As mudanças de situação saíram da lista para `useSubscriptionActions.ts`, usado pela lista e pelo detalhe. O endereço de edição do plugin (HPOS e posts) abre o detalhe.
- **Verificado:** contexto e ações contra o fixture (criar renovação pendente devolve o pedido novo e não deixa aviso na fila; ação desconhecida volta 400), `vue-tsc`, Vitest. O e2e do detalhe está escrito.

### Fase 4 — Edição e criação ✅

- `POST woocommerce/subscriptions/{id}/schedule`: período, intervalo e datas (UTC, `Y-m-d H:i:s`; vazio apaga), só as que `can_date_be_updated()` libera e, menos o início, ao menos uma hora à frente, como a tela do plugin exige; a ordem das datas é conferida por `update_dates()`, cuja mensagem volta como 400.
- `POST …/{id}/payment`: troca do método pelo mesmo caminho do `WCS_Change_Payment_Method_Admin::save_meta()` — só métodos que o gateway libera para o admin, os campos que ele declara (`woocommerce_subscription_payment_meta`), o gateway antigo avisado, renovação automática religada ao sair do manual. O contexto ganhou `payment_methods`.
- Editor (`#/subscription/:id/edit`) e criação (`#/new`): cronograma com erro ao lado do campo (`scheduleErrors()`, `toSubscriptionDate()` e `toLocalInput()` em `shared/woo/subscriptions.ts`, testados), itens pela busca de produtos (variações inclusive) e as linhas puras dos pedidos (`orderLines.ts`), cliente, endereços (`AddressFields`), método de pagamento e seus campos, nota. A criação vai pela `wc/v3` com `transition_status: active`, que agenda as renovações; criada aqui, a assinatura é manual. Os endereços "nova assinatura" do plugin (HPOS e posts) abrem o editor.
- **Correção da Fase 3:** a rota do detalhe saiu com `\d` em vez de `\d` e não casava com número nenhum; o `routes.test.ts` agora cobre as rotas de assinaturas.
- **Verificado:** as duas rotas contra o fixture (período e próxima data gravados; data a menos de uma hora, fim antes do próximo pagamento e formato ISO recusados com mensagem; gateway que não libera troca recusado), `vue-tsc`, Vitest. e2e da edição e da criação escritos; o fixture também apaga as assinaturas que os specs criam para o assinante.

### Fase 1 — Configurações ✅

- **Achado (grave):** a aba salvava "com sucesso" e não gravava nada. O Subscriptions só grava quando o formulário traz o nonce que a página dele imprime (`_wcsnonce`, conferido em `update_subscription_settings()`). `StoreSettings::save()` ganhou o filtro `flexify-dashboard/woocommerce/settings-save-fields`, para uma integração completar o `$_POST` como o formulário nativo faria, e o `Subscriptions` põe ali o nonce dele — a rota do painel já conferiu o próprio nonce e a permissão.
- **Achado:** no esquema "moderno", o prazo do aviso ao cliente (`relative_date_selector`) vem com `adapter: none`, porque o controle de data relativa do WooCommerce posta o par `{número, unidade}` por conta própria; sem postar, a gravação nativa guardava o número vazio. O servidor (`StoreSettings::save()`) e o cliente (`isSavedField()`, em `shared/settings/schema.ts`) passam a tratar esse caso como o controle do WooCommerce.
- Os campos derivados (troca de plano, suspensões, proporcionalidade) gravam as opções reais pelo empacotamento do próprio plugin: três controles na tela, `max_customer_suspensions = 2` no banco.
- Visibilidade: o plugin tira os atributos `data-show-if-*` do esquema e mostra/esconde pelo JS dele. As regras dele (as funções do `settings-ui.js`) estão em `shared/woo/subscriptionSettings.ts`, testadas, e o `isFieldVisible()` da loja as consulta.
- Os campos informativos do plugin trazem o texto no rótulo; o `InfoControl` mostra o rótulo quando não há descrição. A URL do gatilho externo ganhou controle próprio (`CopyUrlControl`: copiar e gerar outra), registrado como campo só de exibição (`display`), que o formulário desenha sem gravar.
- Planos da loja toda e "adicionar à assinatura" não vêm no esquema; ficam para a Fase 5.
- **Verificado:** gravação de ida e volta no PHP (suspensões, troca de plano, texto do botão, prazo do aviso), `vue-tsc`, Vitest. e2e escrito: suspensões aparecem como no plugin e gravam a opção empacotada.

### Fase 5 — Produtos e planos ✅

- **Editor de produto:** os campos do produto de assinatura entram pela API de painéis do editor (`ProductDataPanels`, da sessão "abas de extensões no editor de produto"), com painel sem aba própria (`types`): "Assinatura", um cartão em duas colunas com três grupos: preço e cobrança e teste grátis (preço, taxa de adesão, intervalo, período, duração, teste) para `subscription`, e opções (limite, frete único) também para `variable-subscription`. A gravação (`SubscriptionProducts::save_fields()`, que chama `save_pricing()` no produto simples) faz o que `save_subscription_meta()` faz: o preço regular acompanha o da assinatura e a duração e o teste ficam dentro das faixas do período. O editor do painel continua opcional (`use_modern_product_editor`); o clássico tem os campos do próprio plugin.
- **Lista de produtos:** o preço já sai com o período ("R$ 49,90 / mês"), porque o plugin filtra o `price_html` que a lista desenha.
- **Cupons:** os quatro tipos de desconto do plugin (adesão e recorrente, fixo e %), do `wc_get_coupon_types()`, no `Select`; percentual reconhecido também nos `*_percent`; "ativo por quantos pagamentos" (`_wcs_number_payments`) nos recorrentes, limpo quando o tipo muda (`couponForm.ts`, testado).
- **Planos da loja toda** (`#/plans` na tela de assinaturas): lidos por `GET woocommerce/subscriptions/plans` (o plugin não tem rota de leitura), criados, alterados, reordenados e apagados pelas rotas do próprio plugin (`wc/v3/subscriptions/storewide-plans`). `describePlan()` resume o plano nas palavras do plugin. `GET woocommerce/products/{id}/subscription-plans` lê os planos de um produto.
- **Fica para depois:** editar os planos de um produto dentro do editor (a lista repetível não cabe nos tipos de campo da API de painéis; o editor clássico os edita), os campos de assinatura das variações (a API de painéis deixa variações de fora), a trava de apagar variação com assinatura ativa e os downloads vinculados (módulo desligado neste site).
- **Verificado:** no PHP, os painéis aparecem com os tipos certos, a gravação sincroniza o preço e limita o teste (400 dias → 90), o `price_html` traz o período, os tipos de cupom vêm do plugin; `vue-tsc`, Vitest. e2e escritos: plano adicionado e listado; cupom recorrente com 3 pagamentos.

### Fase 6 — Pedidos, clientes e e-mails ✅

- `Integrations/WooCommerce/SubscriptionOrders.php`: campo `flexify_subscription_relation` no pedido da `wc/v3` (início de assinatura, renovação, troca, reassinatura — as mesmas funções `wcs_order_contains_*` da coluna do plugin) e o filtro `fd_subscription_relation` da lista (meta `_subscription_renewal`/`_switch`/`_resubscribe`; o pedido inicial não tem marca, é o pai de uma assinatura, então vem por id).
- Lista de pedidos: selo da relação abaixo do número e filtro "Assinatura" (só com o Subscriptions ativo), no endereço e nos chips.
- **Achado:** as ações de extensões no detalhe do pedido leem o pedido em `$theorder`, como na tela nativa; a rota de ações não o definia, então "Tentar pagamento da renovação novamente" nunca aparecia. `WooCommerceOrders::get_order_actions()` passa a defini-lo (vale para qualquer extensão).
- Cartão "Assinaturas" (`SubscriptionsCard.vue`, carregado só com o plugin ativo) no detalhe do pedido — as assinaturas que ele criou ou renovou — e no cliente registrado. A rota da lista ganhou o filtro `order_id` (`wcs_get_subscriptions_for_order()`).
- E-mails: os do plugin já aparecem na aba de e-mails (são `WC_Email` comuns).
- **Verificado:** no PHP, o pedido de renovação do fixture vem marcado e é o único no filtro de renovação; o filtro por pedido devolve a assinatura dele; os e-mails do plugin estão no mailer. `vue-tsc`. e2e escritos: filtro e selo na lista, cartão no pedido e no cliente, e-mails.

### Fase 7 — Relatórios e dashboard ✅

- `Rest/WooCommerceSubscriptionReports.php` (`view_woocommerce_reports`): `reports/summary` (adesões, receita de adesão, renovações, receita de renovação e cancelamentos do período, pelo `WCS_Report_Dashboard` do próprio plugin e o cache dele), `reports/recurring` (assinaturas ativas e com cancelamento pendente por período e intervalo de cobrança, com o total recorrente), `reports/upcoming` (renovações das ativas nos próximos N dias, por dia) e `reports/products` (o relatório "por produto" do plugin, que é uma `WP_List_Table` e precisa da classe-mãe carregada). As duas consultas agrupadas têm versão HPOS e posts.
- Receita recorrente mensal em `monthlyRecurring()` (`shared/woo/subscriptions.ts`, testada): cada total recorrente espalhado pelos dias do ciclo; cancelamento pendente fica de fora (não renova).
- **Analytics:** item "Assinaturas" na navegação (só com o plugin ativo), `#/subscriptions`: indicadores do período contra o comparado (com o mesmo período do endereço), receita recorrente mensal e assinantes, renovações dos próximos 30 dias e assinaturas por produto, com links para a lista filtrada. `wc-reports&tab=subscriptions` passa a levar para lá (com o Analytics ligado).
- **Dashboard:** cartão "Assinaturas" na seção e-Commerce (exige o plugin e `view_woocommerce_reports`): receita recorrente mensal, assinaturas ativas, renovações em 7 dias e adesões/cancelamentos do mês.
- **Fica para depois:** retenção, assinaturas por cliente e novas tentativas de pagamento como relatórios (a tela clássica do plugin continua em `fd_classic=1`).
- **Verificado:** as quatro rotas contra o fixture (renovação e cancelamento do período, os grupos ativa/cancelamento pendente, a renovação em 5 dias, o produto), `vue-tsc`, Vitest. e2e escritos: relatórios no Analytics e o cartão do dashboard.

### Fase 8 — Status, saúde e site duplicado ✅

- **Relatório do sistema:** seção "WooCommerce Subscriptions" com o bloco que o plugin acrescenta à `wc/v3/system_status` (modo ao vivo ou cópia, endereço ao vivo, depuração, cache dos relatórios e falhas dele, contagem por situação). As ferramentas do plugin (caches de assinaturas e de pedidos relacionados, avisos) já vinham na lista de ferramentas.
- **Ações agendadas:** a tela de ações agendadas aceita a busca no endereço (`#/scheduled-actions?search=…`), e o menu "Ações" da assinatura leva às dela (renovação, fim do teste, expiração), que levam o id nos argumentos.
- **Site duplicado:** o `woocommerce-data` traz as duas escolhas do aviso do plugin (manter as renovações manuais; tornar este o site ao vivo) como links com o nonce dele — montados com `add_query_arg()`, porque `wp_nonce_url()` escapa o `&` para HTML. A lista mostra o aviso com elas; o detalhe já avisava desde a Fase 3.
- **Verificação de saúde:** continua na aba do plugin em Status (decisão A6), com a navegação da loja por cima.
- **Verificado:** no PHP, a troca da URL gravada liga e desliga o modo cópia e os links saem sem escape; o fixture devolve a URL original. `vue-tsc`. e2e escritos: aviso na lista com os links do plugin; seção no relatório do sistema.

### Fase 9 — Encerramento ✅

- `docs/woocommerce.md` ganhou a seção "Assinaturas": tela, rotas e por que cada uma existe, configurações, produtos e cupons, testes.
- POT regenerado (estava atrasado em relação a trabalhos anteriores) e as strings desta frente traduzidas para pt_BR à mão; `.mo` e JSON compilados. O passo de tradução automática do projeto (serviço externo) não foi usado.
- `npm run check` passa: `vue-tsc`, build e 635 testes, inclusive o orçamento de cada tela com a entrada `subscriptions`.
- **e2e** (`e2e/woocommerce-subscriptions`, três larguras): 62 passaram com WooCommerce e o teste sem WooCommerce passou; a criação manual, mais lenta, passou na segunda tentativa no desktop e agora é marcada `test.slow()`.
- **O que o e2e achou e foi corrigido:**
  - o cupom recorrente nunca era salvo: o campo numérico devolve número e o formulário chamava `.trim()` nele;
  - o aviso de uma ação no detalhe dizia "Order ##123 created" (o número já vinha com `#`);
  - o tour de boas-vindas dos planos de assinatura (do próprio plugin) abre por cima da lista e do Analytics até ser dispensado: o fixture o dispensa para o usuário do e2e — numa loja de verdade ele aparece uma vez por pessoa;
  - testes: axe medido com a lista em repouso (uma recarga esmaece a tabela), o `path` do Analytics chega codificado, o selo da relação no celular é procurado entre os elementos visíveis.
- **Achado de ambiente:** duas execuções do Playwright de sessões diferentes se sobrepuseram uma vez; a rodada que valeu rodou sozinha.

### Pendências conhecidas

- Editar os planos de um produto e os campos de assinatura das variações dentro do editor do painel (o editor clássico faz os dois).
- Relatórios de retenção, por cliente e de novas tentativas.
- Downloads vinculados e a trava de apagar variação com assinatura ativa.
- Os painéis de produto de assinatura dependem da API de painéis da sessão "abas de extensões no editor de produto", ainda não commitada.
