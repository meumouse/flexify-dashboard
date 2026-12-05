# Gestão WooCommerce

O Flexify Dashboard substitui as telas do WooCommerce (produtos, pedidos, clientes e, conforme o [plano de gestão completa](planejamento-woocommerce-completo.md) avança, configurações, analytics e status) por páginas Vue construídas com o kit do design system. As telas nativas continuam acessíveis a qualquer momento: todo link "tela clássica" / "editor clássico" adiciona `fd_classic=1` à URL, e esse parâmetro sempre desativa a substituição.

## Configurações

Em **Flexify Dashboard → Configurações → WooCommerce**:

| Opção | Padrão | O que faz |
|---|---|---|
| `use_modern_products_page` | ativada | Substitui `edit.php?post_type=product` pela lista moderna, categorias, atributos e cupons. |
| `use_modern_orders_page` | ativada | Substitui a lista e a edição de pedidos (HPOS e armazenamento legado) e a criação manual de pedidos. |
| `use_modern_product_editor` | desativada | Redireciona `post.php` / `post-new.php` de produtos para o editor Vue. Fica desligado por padrão porque muitas extensões adicionam metaboxes ao editor nativo. |
| `use_modern_customers_page` | ativada | Substitui *WooCommerce → Clientes* (`admin.php?page=wc-admin&path=/customers`). |
| `use_modern_store_settings` | ativada | Substitui *WooCommerce → Configurações* (`admin.php?page=wc-settings`). |
| `use_modern_analytics_page` | ativada | Substitui *Analytics* (`admin.php?page=wc-admin&path=/analytics/…`) e os relatórios legados. |
| `use_modern_status_page` | ativada | Substitui *WooCommerce → Status* (`admin.php?page=wc-status`). |
| `use_modern_store_home` | ativada | Substitui o Início (`page=wc-admin`), *Marketing* e *Extensões* (`path=/marketing`, `path=/extensions`, `page=wc-addons`). |

### Telas que o WooCommerce desenha em React

Clientes e Analytics são rotas do app React do próprio WooCommerce: uma URL só (`page=wc-admin`) e a tela escolhida por `path`. A classe `WooAdminScreen` reivindica os `path` de cada tela nossa, descarta a saída da página e tira da fila o `wc-admin-app` **e tudo o que depende dele** (extensões penduram as páginas delas no app). Os demais `path` continuam com o WooCommerce.

## Telas

### Produtos (`entries/products.ts`, montado em `#fd-products-page`)

| Rota | Tela |
|---|---|
| `#/` | Lista com contadores, abas de status, filtros na URL (categoria, tipo, estoque, destaque, tag e faixa de preço), colunas visíveis, variações expansíveis, edição rápida e ações em massa (status, estoque, preço, categorias, destaque, lixeira). |
| `#/new`, `#/product/:id` | Editor de produto: geral, preços (com agendamento e custo, quando ligado), estoque (com GTIN), entrega, arquivos para download, atributos, variações, produtos vinculados (upsell, cross-sell e agrupados), avançado, imagens (biblioteca de mídia do WordPress), categorias, marcas, tags, campos personalizados e as abas de *Dados do produto* que extensões descrevem (veja [Abas de extensões no editor de produto](#abas-de-extensões-no-editor-de-produto)). Avisa sobre alterações não salvas. |
| `#/stock` | Relatório de estoque com a quantidade editável. |

As demais telas do catálogo ficam **no endereço que o WooCommerce registra para cada uma** — o mesmo do item do menu lateral — e são a tela inteira ali (`ProductsPage::show_view()` diz qual; `productRoutes()` monta a rota):

| Endereço | Tela |
|---|---|
| `edit-tags.php?taxonomy=product_cat&post_type=product` | Categorias hierárquicas. |
| `edit-tags.php?taxonomy=product_tag&post_type=product` | Tags de produtos com exclusão em massa. |
| `edit-tags.php?taxonomy=product_brand&post_type=product` | Marcas (mesma tela das categorias, com filtro de marca na lista). |
| `edit.php?post_type=product&page=product_attributes` | Atributos globais e seus valores. |
| `edit.php?post_type=product&page=product-reviews` | Avaliações: moderação, resposta e lixeira. |
| `edit.php?post_type=shop_coupon` | Lista e editor de cupons. |
| `edit.php?post_type=product&page=product_exporter`, `…product_importer` | CSV pelas ações AJAX do WooCommerce; o upload e o mapeamento das colunas pela ação `flexify_dashboard_product_import_prepare`. |

A tela nativa de cada uma continua a um argumento de distância (`&fd_classic=1`), e tudo o que é ação dela (`action`, formulário, `step` do importador, `edit`/`delete` de atributo) segue nativo. As rotas antigas (`edit.php?post_type=product#/categories`, `#/reviews?status=hold`…) levam ao endereço novo, com os filtros.

### Pedidos (`entries/orders.ts`, montado em `#fd-orders-page`)

| Rota | Tela |
|---|---|
| `#/` | Lista com contadores por status, receita líquida do período (7/30/90 dias), filtros (período, método de pagamento, canal, origem e cliente), aviso de novos pedidos, pré-visualização rápida, ações em massa e exportação CSV. |
| `#/order/:id` | Detalhes: itens, totais, reembolsos, linha do tempo de notas, cliente, histórico do cliente, endereços editáveis, pagamento, atribuição do pedido, ações do pedido, painéis de extensões, navegação para o pedido mais recente/antigo. |
| `#/new` | Criação manual: busca de produtos e variações, cliente (ou visitante), entrega, taxas, cupons, endereços, status e pagamento. |
| `#/order/:id/edit` | Edição de itens, entrega, taxas e cupons de pedidos pendentes ou aguardando. O WooCommerce recalcula os totais ao salvar. |

### Clientes (`entries/customers.ts`, montado em `#fd-customers-page`)

| Rota | Tela |
|---|---|
| `#/` | Relatório de clientes do Analytics (registrados e visitantes): busca por nome, usuário ou e-mail, tipo, ordenação, pedidos, gasto total, ticket médio e última atividade. |
| `#/user/:id`, `#/guest/:id` | Cliente: totais, últimos pedidos, downloads; conta e endereços editáveis (registrados). |
| `#/new` | Novo cliente. |

Sem Analytics, a lista mostra as contas da `wc/v3/customers`, sem pedidos e gasto.

### Configurações (`entries/store-settings.ts`, montado em `#fd-store-settings-page`)

Uma seção por página, como no WooCommerce (`admin.php?page=wc-settings&tab=…&section=…`). O PHP imprime em `#fd-store-settings-page-data` as abas, as seções da aba e o esquema da seção que o próprio WooCommerce monta (`LegacySettingsPageAdapter`, público desde a 10.9). As abas ficam numa linha no topo, cada uma com um ícone (`settingsTabIcon()` em `shared/woo/settings.ts`; abas de extensões recebem um ícone genérico), e rolam para o lado em telas estreitas; as seções da aba ficam logo abaixo. O formulário desenha cada campo pelo tipo (`modules/woocommerce/settings/fields/registry.ts`) e salva por admin-ajax, pelo mesmo caminho do formulário nativo — as extensões que escutam `woocommerce_update_options_{aba}` continuam ouvindo.

- Seção sem nenhum campo que o painel saiba desenhar fica na tela do WooCommerce.
- Campo de tipo desconhecido aparece com o nome e um link para a tela clássica; para desenhá-lo, a extensão libera o tipo com o filtro `flexify-dashboard/woocommerce/settings-drawn-types` e registra o controle com `registerSettingsControl()`.
- Ponto de Venda é desenhado pelo esquema. Telas próprias, além do esquema:

| Aba / seção | Tela | Dados |
|---|---|---|
| Visibilidade do site | ao vivo / em breve, só páginas da loja, link privado | opções `woocommerce_coming_soon`, `_store_pages_only`, `_private_link` (admin-ajax) |
| Entrega → Zonas (`#/`, `#/zone/:id`) | zonas em ordem, regiões, CEPs, métodos e as configurações de cada método | `wc/v3/shipping/zones*`, `data/continents`, `data/countries` |
| Entrega → Classes | classes de entrega | `wc/v3/products/shipping_classes` |
| Pagamentos (`#/`, `#/gateway/:id`) | provedores e métodos offline em ordem, cada gateway com as configurações dele, contas do BACS | `wc-admin/settings/payments/providers*`, `wc/v3/payment_gateways`, `flexify-dashboard/v1/woocommerce/payments/bacs-accounts` |
| Impostos → Opções | esquema + classes de imposto | `wc/v3/taxes/classes` |
| Impostos → taxas de uma classe | lista editável, CSV | `wc/v3/taxes`, `taxes/batch` |
| Entrega → Retirada local | ligar, título, custo, imposto e os locais | `wp/v2/settings` (`pickup_location_settings`, `pickup_locations`) |
| E-mails (`#/`, `#/email/:id`) | e-mails por destinatário + opções de remetente e modelo; cada e-mail com configurações, pré-visualização e envio de teste | `wc/v3/settings/email_{id}`, `wc-admin-email/settings/email/send-preview` |

Os links nativos que apontam para dentro dessas telas continuam valendo: `tab=shipping&zone_id=3` abre a zona, `tab=checkout&section=bacs` abre o gateway, `tab=email&section=wc_email_new_order` abre o e-mail.

### Analytics (`entries/store-analytics.ts`, montado em `#fd-analytics-page`)

| Rota | Tela |
|---|---|
| `#/` | Visão geral: indicadores do período contra o comparado e rankings. |
| `#/report/:relatório` | Receita, pedidos, produtos, variações, categorias, cupons, impostos ou downloads, de `shared/woo/reports.ts`: totais, gráfico, tabela e CSV. |
| `#/settings` | Configurações do Analytics (`wc/v3/settings/wc_admin`) e importação do histórico. |

Período e comparação ficam no endereço (`?period=last_month&compare=previous_year`). `page=wc-reports` redireciona para cá.

### Status (`entries/store-status.ts`, montado em `#fd-status-page`)

| Rota | Tela |
|---|---|
| `#/` | Relatório do sistema, com cópia em texto para o suporte. |
| `#/tools` | Ferramentas do WooCommerce. |
| `#/logs` | Arquivos de log por origem, leitura e busca. |
| `#/scheduled-actions` | Ações agendadas: executar e cancelar. |

Chaves da API REST e webhooks estão em *Configurações → Avançado*.

### Início, Marketing e Extensões (`entries/store-home.ts`, montado em `#fd-store-home-page`)

| Rota | Tela |
|---|---|
| `#/` | O que precisa de atenção, números de hoje, caixa de entrada e tarefas de configuração. |
| `#/marketing` | Canais, campanhas, recomendações e atalho para os cupons. |
| `#/extensions` | Catálogo do WooCommerce.com (rota `woocommerce/marketplace/*`, com cache de uma hora). |

### Navegação da loja

As telas da loja não têm barra de subpáginas no topo: as páginas de um grupo do menu (as do WooCommerce e as que extensões penduram ali) ficam só no menu lateral. Página de extensão abre como a extensão a desenhou, sem nada nosso por cima.

Com HPOS, `admin.php?page=wc-orders&action=edit&id=X` redireciona para `#/order/X` e `action=new` para `#/new`. No armazenamento legado, `post.php?post=X&action=edit` e `post-new.php?post_type=shop_order` fazem o mesmo.

## Dados e endpoints

As páginas usam a API `wc/v3` para CRUD e endpoints próprios em `flexify-dashboard/v1/woocommerce`:

| Endpoint | Uso |
|---|---|
| `GET products/summary` | Contagens por status e estoque (cache em transient). |
| `POST products/bulk` | Ações em massa de produtos. |
| `POST products/{id}/duplicate` | Duplica um produto como rascunho. |
| `GET orders/summary` | Contagens por status e receita do período (WooCommerce Analytics, com fallback). |
| `POST orders/bulk` | Status, lixeira, restauração e exclusão em massa. |
| `GET orders/{id}/context` | Dados que a `wc/v3` não expõe: histórico do cliente e atribuição do pedido (os mesmos números e campos dos boxes nativos), painéis de extensões, URL da transação, suporte a reembolso do gateway, origem, ações do pedido, imagens/meta dos itens, quantidades reembolsadas, campos adicionais do checkout em blocos e, com o recurso ligado, custo dos produtos e margem. |
| `POST orders/{id}/action` | Executa ações do pedido (reenviar e-mails, regenerar permissões, ações de extensões). |
| `GET logs`, `GET logs/sources`, `GET`/`DELETE logs/{arquivo}` | Logs em arquivo do WooCommerce. |
| `GET fatal-errors`, `POST fatal-errors/dismiss` | Erros fatais do log `fatal-errors` que o usuário ainda não dispensou, agrupados (mensagem, arquivo e linha) com a contagem. É o que o painel de notificações mostra a quem tem `manage_woocommerce`; dispensar é por usuário e não apaga o log. |
| `GET scheduled-actions`, `GET scheduled-actions/counts`, `POST scheduled-actions/{id}/run\|cancel` | Ações agendadas (Action Scheduler). |
| `GET`/`POST api-keys`, `PUT`/`DELETE api-keys/{id}` | Chaves da API REST (o segredo só na criação). |
| `GET marketplace/categories`, `GET marketplace/search` | Catálogo do WooCommerce.com, lido no servidor e guardado por uma hora. |
| `GET`/`PUT payments/bacs-accounts` | Contas bancárias da transferência bancária (opção `woocommerce_bacs_accounts`, que a `wc/v3` não expõe). |

As configurações da loja (moeda, unidades, status, gateways, métodos de entrega, classes de imposto, permissões, recursos ligados, telas substituídas e URLs) chegam ao Vue pelo atributo `woocommerce-data` do script `#fd-woocommerce-script`. A store `useWooStore()` lê esse dado (`can()` para permissões, `has()` para recursos do WooCommerce como `cost_of_goods_sold` ou `fulfillments`) e `useWooApi()` dá os clientes `wc` (`wc/v3`), `analytics` (`wc-analytics`), `admin` (`wc-admin`) e `fd` (rotas do plugin).

## Testes

- **Unitários (JS):** as funções puras de `app/src/shared/woo` (preço, combinação de variações, quadro, clientes…) e de `app/src/modules/woocommerce` têm testes ao lado (`npm test`).
- **E2E:** `app/e2e/woocommerce-*.e2e.ts`, com os dados de `fixtures.php woo-data` (os pedidos são importados no Analytics na hora, para os relatórios os verem).
- **Integração (WooCommerce real):** `tests/integration/woocommerce-rest.php` exercita produtos, variações, ações em massa, criação e edição de pedidos, filtros, contexto, notas, reembolsos, cupons, atributos e tags pela API; `tests/integration/woocommerce-redirects.php` cobre os redirecionamentos das telas nativas. Rode com `wp eval-file <arquivo>` num site de desenvolvimento com o WooCommerce ativo. Os testes rodam dentro de uma transação revertida no final (tabelas InnoDB) e bloqueiam o envio de e-mails.

## Pontos de extensão

### PHP

| Filtro | Descrição |
|---|---|
| `flexify-dashboard/woocommerce/page-enabled` | `( bool $enabled, string $page )` — liga/desliga a página `products`, `orders`, `customers`, `settings`, `analytics` ou `status`. |
| `flexify-dashboard/woocommerce/settings-native` | `( array $native )` — abas e seções de configuração que ficam na tela do WooCommerce (`aba => [seções]`, `'*'` para a aba inteira). |
| `flexify-dashboard/woocommerce/settings-drawn-types` | `( string[] $types )` — tipos de campo de configuração que o painel desenha. |
| `flexify-dashboard/woocommerce/product-editor-enabled` | `( bool $enabled )` — liga/desliga o editor Vue de produtos. |
| `flexify-dashboard/woocommerce/product-editor-extensions` | `( array $extensions )` — campos de extensões (`id`, `label`, `type`) sobre os quais o editor Vue avisa. Os metaboxes são registrados sempre que o editor clássico é aberto; as abas extras vêm do filtro `woocommerce_product_data_tabs`, menos as que a extensão descreve em `product-data-panels`. |
| `flexify-dashboard/woocommerce/product-data-panels` | `( array $panels )` — abas de *Dados do produto* descritas como dados, que o editor Vue desenha. Veja a seção abaixo. |
| `flexify-dashboard/woocommerce/order-statuses` | Lista de status (`value`, `label`, `color`) usada nos badges. Use para definir cores de status personalizados. |
| `flexify-dashboard/woocommerce/js-data` | Dados da loja enviados ao Vue. A chave `order_filters` descreve filtros de extensões para a lista de pedidos; veja a seção abaixo. |
| `flexify-dashboard/woocommerce/order-context` | `( array $context, WC_Order $order )` — dados extras exibidos no detalhe do pedido. |
| `flexify-dashboard/woocommerce/order-panels` | `( array $panels, WC_Order $order )` — boxes de extensões no pedido descritos como dados, que o detalhe do pedido desenha na lateral. Veja a seção abaixo. |
| `flexify-dashboard/woocommerce/analytics-reports` | `( array $reports )` — totais e colunas que extensões acrescentam a um relatório do Analytics: chave do relatório (`revenue`, `orders`, `products`…) => `metrics` e `columns`, cada item com `key` (caminho do valor na resposta da `wc-analytics`), `label` e `format` (`currency`, `number`, `date`, `text`, `percent`). O valor continua vindo dos filtros do WooCommerce (`woocommerce_rest_prepare_report_*`). |
| `flexify-dashboard/fields/{escopo}` | `( array $groups, $object, array $context )` — campos de extensões em formulários de objetos (`order-billing`, `order-shipping`, `customer`, `variation`, `coupon`, `product-quick-edit`…). Veja [wordpress.md](wordpress.md#os-campos-que-outros-plugins-acrescentam-aos-formulários). |
| `flexify-dashboard/woocommerce/order-custom-fields` | `( array $fields, WC_Order $order )` — campos personalizados (meta sem `_`) exibidos somente leitura no detalhe do pedido. |

#### Filtros de extensões na lista de pedidos

Uma extensão acrescenta um filtro à lista de pedidos descrevendo-o em `order_filters`, no filtro `flexify-dashboard/woocommerce/js-data`. A lista desenha um seletor com as opções, guarda a escolha no endereço (`x_<id>`, o que permite ligar direto para a lista filtrada) e envia o valor a `wc/v3/orders` no parâmetro `param`. Quem aplica o filtro é a extensão, em `woocommerce_rest_orders_prepare_object_query`.

```php
add_filter( 'flexify-dashboard/woocommerce/js-data', function ( $data ) {
	$data['order_filters'][] = array(
		'id'          => 'my_filter',          // vira x_my_filter no endereço
		'param'       => 'my_plugin_state',    // parâmetro enviado a wc/v3/orders
		'label'       => __( 'State in my plugin', 'my-plugin' ),
		'placeholder' => __( 'Any state', 'my-plugin' ),
		'options'     => array(
			array( 'value' => 'synced', 'label' => __( 'Synced', 'my-plugin' ) ),
			array( 'value' => 'failed', 'label' => __( 'Failed', 'my-plugin' ) ),
		),
	);

	return $data;
} );
```

Um filtro sem `id`, sem `param` ou sem opções é ignorado. O primeiro uso é o da integração com o PixelYourSite, abaixo.

#### PixelYourSite

Com o PixelYourSite (edição gratuita) ativo, `Integrations\PixelYourSite` traz o relatório de compras do plugin para o painel, sempre lido por `Adapter`, a única classe que toca o código do PYS: se um método dele mudar, a peça some em vez de quebrar a tela.

- **Dashboard** (categoria e-commerce): compras rastreadas na janela de 30 dias do relatório, envios por tag, vendas por origem, campanha e página de entrada (somadas da visita que o PYS guarda em cada pedido) e a configuração do rastreamento, com atalhos para o UTM Builder e o System Report e o envio do e-mail de resumo de teste.
- **Lista de pedidos**: filtro pelo veredito do PYS (precisa de atenção, rastreado, não rastreado, bloqueado).
- **Detalhe do pedido**: painel com o veredito, o envio por tag, a primeira e a última visita e os identificadores.

Cada peça respeita a capacidade que o PYS pede (`manage_pys_reports`, `manage_pys`) e o interruptor da superfície equivalente nas configurações do PYS (widget do painel, lista de pedidos, página do pedido). As rotas ficam em `flexify-dashboard/v1/pixelyoursite/` (`summary`, `audit`, `sources`, `summary-email`). O desenho e as decisões estão em [planejamento-pixelyoursite.md](planejamento-pixelyoursite.md).

#### Colunas e ações em massa de extensões nas listas

As listas de pedidos, assinaturas e produtos mostram as colunas que outros plugins acrescentam à lista do WooCommerce (o estado no ERP, o código de rastreio) e oferecem as ações em massa que eles registram, sem que a extensão precise fazer nada: valem os ganchos da própria lista. A peça é a mesma das listas do WordPress, e os ganchos de cada lista, o que a célula guarda e o que fica de fora estão em [wordpress.md](wordpress.md#o-que-outros-plugins-acrescentam-às-listas).

- **Colunas que a lista já desenha** não se repetem: as do próprio WooCommerce e, em pedidos, a relação com assinatura (`subscription_relationship`), que é o badge sob o número do pedido.
- Em pedidos e produtos as colunas entram antes da data e podem ser ocultadas em *Colunas visíveis*, junto com as nossas; a escolha fica no navegador.
- As ações em massa aparecem em *Mais ações*, ao lado das nossas.

#### Boxes de extensões no pedido

O que uma extensão põe na tela de edição do pedido é um metabox (`add_meta_boxes`) com botões ligados por um script dela. O detalhe do pedido lê tudo pela API, e levar aquele markup para dentro dele é o que a seção 1 do AGENTS.md proíbe. Por isso a extensão **descreve** o box, pedido a pedido:

```php
add_filter( 'flexify-dashboard/woocommerce/order-panels', function ( $panels, $order ) {
	$panels[] = array(
		'id' => 'meu-gateway',
		'title' => 'Meu gateway',
		'priority' => 10,
		'badges' => array( array( 'label' => 'Autorizado', 'tone' => 'success' ) ),
		'rows' => array( array( 'label' => 'Transação', 'value' => $order->get_transaction_id(), 'copy' => true ) ),
		'actions' => array(
			array(
				'id' => 'capture',
				'label' => 'Capturar',
				'variant' => 'primary',
				'confirm' => 'Capturar este pagamento?',
				'prompt' => array( 'name' => 'amount', 'label' => 'Valor', 'type' => 'number' ),
				'request' => array( 'namespace' => 'meu-gateway/v1', 'route' => 'orders/' . $order->get_id() . '/capture' ),
			),
		),
	);

	return $panels;
}, 10, 2 );
```

- **O que um painel tem:** `badges`, `stats` (blocos de número), `rows` (rótulo e valor, com `url` ou `copy`), `notices` (mesmo formato dos painéis de produto), `items` (lista com ações próprias, como códigos de rastreio), `actions` e `form`. `description` vai sob o título e `empty` aparece quando não há mais nada. Tudo é texto puro: HTML é removido.
- **Ações:** um link (`url`, `new_tab`) ou uma chamada REST à rota da própria extensão (`request`: `namespace`, `route`, `method` = `POST`, `body`), feita pelo navegador com o nonce do usuário. `confirm` pergunta antes; `prompt` pede um valor e o manda no corpo, sob `name`. Se a resposta tiver `message`, ela vira o aviso de sucesso; depois de qualquer chamada o pedido, o contexto e as notas são lidos de novo.
- **Formulário:** `form` = `{ label, fields, submit }`. Os campos têm o mesmo formato dos painéis de produto (inclusive `depends_on`) e `submit` é uma ação com `request`, que recebe os valores no corpo pelo `id` de cada campo (checkbox como `yes`/`no`).
- O filtro roda dentro do `GET orders/{id}/context`, que já confere `edit_shop_order`; a extensão confere as permissões dela e não devolve painel quando o box não se aplica ao pedido.
- Descrevem os boxes deles por aqui: Headpress, HubGo, Inter Empresas, Cielo e Bling ERP (`Integrations\Flexify_Dashboard` em cada um).

#### Abas de extensões no editor de produto

Uma extensão que acrescenta uma aba em *Dados do produto* imprime o painel com `woocommerce_product_data_panels` e grava de `$_POST` em `woocommerce_process_product_meta`. Nada disso chega ao editor Vue, que lê o produto pela API — e levar aquele markup para dentro dele é o que a seção 1 do AGENTS.md proíbe. Por isso a extensão **descreve** o painel, pela chave da própria aba:

```php
add_filter( 'flexify-dashboard/woocommerce/product-data-panels', function ( $panels ) {
	$panels['minha_aba'] = array( // a mesma chave do woocommerce_product_data_tabs
		'notices' => array(
			array( 'type' => 'info', 'message' => 'Texto puro.', 'link' => array( 'url' => '…', 'label' => 'Saiba mais', 'new_tab' => true ) ),
		),
		'groups' => array(
			array(
				'id' => 'principal',
				'title' => 'Opções',
				'fields' => array(
					array( 'id' => 'minha_meta', 'type' => 'checkbox', 'label' => 'Ativar', 'description' => '…' ),
					array( 'id' => 'meu_valor', 'type' => 'number', 'label' => 'Valor', 'min' => '0', 'step' => '0.01', 'depends_on' => array( 'minha_meta' => 'yes' ) ),
					array( 'id' => 'meu_tipo', 'type' => 'select', 'label' => 'Tipo', 'options' => array( 'a' => 'A', 'b' => 'B' ) ),
				),
			),
		),
	);

	return $panels;
} );
```

- **Título e tipos de produto vêm da aba**: o `label` dela e as classes `show_if_*` / `hide_if_*`. Declarados uma vez só. Campos que a extensão imprime dentro de uma aba do núcleo (a *Geral*, por exemplo) não têm aba própria: o painel usa uma chave qualquer que não seja de aba do núcleo e declara `title` e `types` (os tipos de produto em que aparece). Um grupo também aceita `types`, para campos que só parte dos tipos do painel tem, e o painel aceita `columns => 2`, que põe os campos lado a lado quando o cartão tem largura para isso (container query; em cartão estreito continuam empilhados).
- **O `id` do campo é a chave da meta do produto.** Fora isso: `type` (`text`, `email`, `url`, `tel`, `number`, `integer`, `date`, `textarea`, `checkbox`, `radio`, `select`; outro tipo aparece com um link para o editor clássico e nunca é gravado), `label`, `description`, `options` (`valor => rótulo`), `placeholder`, `default`, `min`, `max`, `step`, `disabled` (aparece e nunca é gravado — é como um campo bloqueado se apresenta) e `depends_on` (`campo => valor`, um campo; um checkbox vale `yes` ou `no`).
- **Os valores viajam com o produto**, no campo `flexify_product_data` de `wc/v3/products` (`{ aba: { campo: valor } }`): lidos no mesmo `GET` e gravados no mesmo `POST`/`PUT` que o resto, só para quem pode editar o produto. O editor só envia os campos que mudaram.
- **Gravação**: cada valor é conferido contra o campo — checkbox vira `yes`/`no`, select só aceita uma das opções, número só número ou vazio, texto passa por `sanitize_text_field` — e vai para a meta com o mesmo nome. Uma extensão que precisa gravar do seu jeito passa `save_callback( WC_Product $product, array $values )` no painel. `woocommerce_process_product_meta` **não** é disparado: os handlers das extensões leem `$_POST`, que está vazio numa requisição REST, e apagariam o que não encontram.
- Uma aba descrita sai do aviso "só no editor clássico"; as que não são descritas continuam nele. Campos das variações ficam de fora.
- O [Parcelas Customizadas](https://wordpress.org/plugins/wc-custom-installments/) descreve a aba dele assim (`Integrations\Flexify_Dashboard`, a partir da 6.3.0).

Os filtros extras da lista de pedidos são enviados à `wc/v3/orders` como `fd_payment_method`, `fd_created_via` e `fd_origin` e aplicados pelo filtro `woocommerce_rest_shop_order_object_query` (colunas do HPOS ou meta no armazenamento legado).
| `woocommerce_order_actions` | As ações registradas por extensões aparecem no menu **Ações** do pedido. |

Alterações de status e reembolsos de pedidos são registrados no Activity Log quando ele está ativo.

### JavaScript

Cartões adicionais na lateral do detalhe do pedido podem ser registrados com o sistema de hooks:

```js
window.flexifyDashboard.addFilter('flexify-dashboard/orders/detail/sidebar', (cards, { order }) => [
  ...cards,
  {
    title: 'Nota fiscal',
    // Mesmo formato do ComponentRender: componente Vue, React (metadata.framework: 'react') ou HTML.
    component: MyInvoiceCard,
    metadata: { id: 'my-plugin-invoice' },
  },
]);
```

O componente recebe as props `order` (resposta da `wc/v3`) e `context` (endpoint `orders/{id}/context`).

Um relatório do Analytics aceita totais e colunas também por script, com o mesmo formato do filtro PHP `analytics-reports`:

```js
window.flexifyDashboard.addFilter('flexify-dashboard/analytics/report', (extension, { report }) =>
  report === 'orders' ? { ...extension, columns: [...extension.columns, { key: 'extended_info.my_value', label: 'Meu valor', format: 'text' }] } : extension,
);
```

### Ganchos nativos atendidos no pedido

O detalhe do pedido (e o da assinatura) desenha o que extensões imprimem, para leitura, nos ganchos da tela nativa, sem que a extensão mude: `woocommerce_admin_order_data_header_right`, `…_after_order_details`, `…_after_billing_address`, `…_after_shipping_address`, `…_after_payment_info`, `woocommerce_admin_order_items_after_*`, `woocommerce_admin_order_totals_after_*`, `woocommerce_before_order_itemmeta`, `woocommerce_after_order_itemmeta`, `woocommerce_after_order_fee_item_name` e `woocommerce_order_actions_start` / `…_end`. Campos, botões e scripts são tirados (`Rest\Fragment`); o que edita entra pelos campos descritos. O formulário de endereço desenha e grava os campos de `woocommerce_admin_billing_fields` e `woocommerce_admin_shipping_fields`; o perfil do cliente, os de `woocommerce_customer_meta_fields`. Em *Status*, `woocommerce_system_status_report` aparece sob o relatório e as abas de `woocommerce_admin_status_tabs` viram links para a tela nativa. O mapa completo está em [mapeamento-hooks.md](mapeamento-hooks.md).

## Assinaturas (WooCommerce Subscriptions)

Tudo o que é de assinaturas só existe com o WooCommerce Subscriptions ativo (`Subscriptions::is_active()`); sem ele nada é registrado, nem o cartão do dashboard nem o grupo do Analytics. O plano e o histórico de cada fase estão em [planejamento-assinaturas.md](planejamento-assinaturas.md).

### Tela (`entries/subscriptions.ts`, montado em `#fd-subscriptions-page`)

Toma `admin.php?page=wc-orders--shop_subscription` (HPOS) e `edit.php?post_type=shop_subscription` (posts); `post.php`/`action=edit` e `post-new.php`/`action=new` do plugin abrem o detalhe e o editor. `fd_classic=1` devolve a tela do plugin. Opção: `use_modern_subscriptions_page`.

| Rota (hash) | O quê |
|---|---|
| `#/` | Lista: abas por situação, filtros no endereço (próximo pagamento, método, presente, cliente, produto), ações em massa |
| `#/subscription/:id` | Detalhe: itens, cronograma, pedidos relacionados, pagamento, notas, menu "Ações" do plugin |
| `#/subscription/:id/edit`, `#/new` | Editor e criação |
| `#/plans` | Planos de assinatura da loja toda |

### Rotas (`flexify-dashboard/v1/woocommerce/…`)

| Rota | Por quê a `wc/v3` não basta |
|---|---|
| `GET subscriptions`, `GET subscriptions/summary` | filtros por próximo pagamento, método (inclusive manual), produto, pedido (`order_id`) e presente; ordenação por datas; ações permitidas por linha |
| `POST subscriptions/bulk` | `status` da `wc/v3` grava cru; `transition_status` vira 500 numa transição proibida |
| `GET subscriptions/{id}/context`, `POST …/action` | menu "Ações" do plugin (`woocommerce_order_actions` com `$theorder`), pedidos relacionados com reassinatura, avisos do plugin devolvidos na resposta |
| `POST subscriptions/{id}/schedule`, `POST …/payment` | regras de data da tela do plugin (só as datas liberadas, uma hora à frente, UTC `Y-m-d H:i:s`); troca de método como `save_meta()` do plugin |
| `GET subscriptions/plans`, `GET products/{id}/subscription-plans` | o plugin só tem rotas de escrita dos planos |
| `GET subscriptions/reports/{summary,recurring,upcoming,products}` | o plugin não integra com o Analytics |

O pedido da `wc/v3` ganha `flexify_subscription_relation` e a lista de pedidos aceita `fd_subscription_relation` (`SubscriptionOrders`).

### Configurações

A aba Assinaturas sai do motor de esquema. Duas peculiaridades do plugin tratadas no motor: o nonce dele (`_wcsnonce`) vai no `$_POST` pelo filtro `flexify-dashboard/woocommerce/settings-save-fields`, e o `relative_date_selector` marcado como não salvo é postado mesmo assim. As regras de visibilidade que o plugin aplica por script estão em `shared/woo/subscriptionSettings.ts`.

### Produtos e cupons

Os campos do produto de assinatura entram no editor pela API de painéis (`flexify-dashboard/woocommerce/product-data-panels`), num cartão só ("Assinatura", em duas colunas): preço e cobrança e teste grátis para `subscription`, opções (limite, frete único) também para `variable-subscription`. São salvos por `SubscriptionProducts::save_fields()`. Os tipos de cupom do plugin e o limite de pagamentos (`_wcs_number_payments`) estão no formulário de cupons.

### Testes

`woocommerce-subscriptions.e2e.ts`, com o fixture `support/subscriptions.php` (`wpSubscriptions()`): `data on|off`, `get <id>`, `coupon <code>`, `plans`, `site copy|live`, `plugin on|off`. O produto do fixture não começa com "E2E " de propósito: a limpeza do `fixtures.php` apaga esses.
