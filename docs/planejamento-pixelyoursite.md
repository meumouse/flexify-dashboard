# Integração com o PixelYourSite

Plano para mostrar no painel o que o [PixelYourSite](https://wordpress.org/plugins/pixelyoursite/) sabe sobre as compras da loja: se a compra foi rastreada, por quais tags, de onde veio a visita e se o rastreamento está bem configurado.

- **Base da análise:** PixelYourSite 11.4.7.1 (Free), lido do código instalado no site local em 05/12/2026.
- **Regras:** as do [AGENTS.md](../AGENTS.md). O plugin é opcional: sem ele nada é registrado nem baixado.

---

## 1. O que o plugin pendura no admin

| Superfície do PYS | Como ele faz | No painel, antes deste plano |
|---|---|---|
| Widget "Purchase" no painel do WordPress (30 dias) | `wp_dashboard_setup` | Não aparece: a ação é removida em `CustomDashboardPage` |
| Coluna "PixelYourSite Purchase" na lista de pedidos | filtros de coluna do WooCommerce | Atendida pela `Rest\ListExtensions` (fragmento) |
| Caixa de resumo e filtro por veredito na lista (`?pys_purchase=attention`) | `woocommerce_order_list_table_extra_tablenav` e o filtro da consulta do admin | Não atendido: a lista lê `wc/v3/orders` |
| Caixa do pedido (tags, visita, UTMs, identificadores, lucro) | `add_meta_boxes` | Não atendido |
| Auditoria de rastreamento (pixels, API de conversões, eventos, GTM) | classe da integração MCP do plugin | Não usada |
| E-mail de resumo, UTM Builder, System Report, logs, configurações | páginas e ações próprias | Seguem nativas, no menu |
| Head & Footer por post | metabox no editor | O editor é nativo: nada a fazer |

## 2. O que decide o desenho

1. **O PYS não tem rota REST de leitura.** As rotas `pys/v1` são de entrada de eventos e de exportar/importar perfil. Os dados saem de classes PHP que devolvem arrays (`PurchaseReportAdmin::widgetSummary()`, `orderBoxData()`, `PurchaseReportCache::orderIds()`, `GetTrackingAuditAbility::execute()`). As rotas ficam do nosso lado, em `flexify-dashboard/v1/pixelyoursite/*`.
2. **Essas classes são internas, não API pública.** Um único arquivo, `Integrations\PixelYourSite\Adapter`, toca o PYS: confere que cada classe e método existe, embrulha a chamada em `try`/`catch` e devolve `null` quando algo mudou. O resto do painel só conhece o formato do adaptador.
3. **Só o Free.** O Pro guarda outro formato na mesma tabela e no mesmo transient, e não está instalado para ser lido. Com o Pro ativo a integração se desliga.
4. **O relatório cobre 30 dias.** A tabela `{prefix}pys_purchase_report` tem janela fixa; os widgets dizem "30 dias" e não seguem o seletor de período do painel.
5. **Vale o que o PYS decidiu.** Capacidade `manage_pys_reports` e os três interruptores do próprio plugin (widget, coluna/filtro, caixa do pedido) são respeitados: o que está desligado lá não aparece aqui.
6. **Os textos da auditoria não são reaproveitados.** Foram escritos para um assistente de IA e citam nomes de ferramentas; o painel usa só os status e escreve as próprias dicas.
7. **EDD fica de fora:** o painel não tem telas de EDD.

## 3. Fases

| # | Entrega | Como se verifica |
|---|---|---|
| 0 | **Adaptador e rotas.** `Integrations\PixelYourSite\Adapter` e `Rest\PixelYourSite` (`summary`, `audit`). | `php -l`, resposta das rotas no site local |
| 1 | **Widgets do painel**, declarativos em `Widgets\Integrations`: compras rastreadas, envios por tag e saúde do rastreamento. | e2e do painel nas três larguras |
| 2 | **Lista de pedidos.** Filtros descritos por extensões (`order_filters` no payload da loja), com o veredito do PYS como primeiro uso, aplicado no servidor por `fd_pys_purchase`. | e2e: o link do widget abre a lista filtrada |
| 3 | **Detalhe do pedido.** Painel pelo descritor `flexify-dashboard/woocommerce/order-panels`. | e2e num pedido rastreado e num não rastreado |
| 4 | **Ações e atalhos.** E-mail de resumo de teste e atalhos para as telas do PYS. | e2e do envio |
| 5 | **Origem das vendas.** Receita por origem, campanha e página de entrada, agregada de `pys_enrich_data`. | teste do agregador e e2e |
| 6 | **Fechamento.** Documentação, mapa de ganchos, POT e tradução, `npm run check` e e2e. | — |

## 4. Andamento

| Fase | Situação |
|---|---|
| 0 | Feito. As duas rotas respondem no site local (`summary` e `audit`); sem pixel configurado a auditoria aponta "Tags" e o resumo traz 0% rastreado. |
| 1 | Feito. Três widgets, registrados pelo filtro `flexify_dashboard/widgets`: compras rastreadas, envios por tag e configuração do rastreamento. Rotas conferidas com a fixture ligada. |
| 2 | Feito. `order_filters` no payload da loja (`shared/woo/orderFilters`), desenhado pela lista; o veredito chega em `fd_pys_purchase` e vira `post__in`. Sem contagem ao lado das opções: o resumo do PYS fica uma hora em cache e conta pedidos na lixeira, então o número discordaria da lista. |
| 3 | Feito. `OrderPanel` descreve a caixa do PYS pelo descritor de painéis: veredito, uma linha por tag, primeira e última visita, identificadores (inteiros só para `manage_options`) e a receita líquida do Meta. |
| 4 | Feito. Os widgets declarativos ganharam `actions` (link ou chamada REST); o de configuração traz atalhos para o UTM Builder e o System Report e o envio do e-mail de resumo de teste (`POST pixelyoursite/summary-email`, para quem pediu, como o botão do PYS). Os avisos do PYS na central de avisos não foram conferidos: o site não tem nenhum aberto. |
| 5 | Feito. `Adapter::sources()` soma os pedidos pagos da janela por origem, campanha e página de entrada (a visita do pedido; a primeira quando a última está vazia), em cache por 15 minutos e limitado aos 500 pedidos mais novos. Rota `pixelyoursite/sources` e três widgets de lista. No site local nenhum pedido real tem dados de visita: as listas só se enchem com a fixture. |
| 6 | Feito. Integração e `order_filters` documentados em `woocommerce.md`, `actions` em `dashboard-card-api.md`; 74 strings novas traduzidas para pt_BR. O `mapeamento-hooks.md` ainda não está versionado (é de outro trabalho em curso) e ficou sem a menção. |
