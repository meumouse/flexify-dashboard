# Gestão do WordPress

O Flexify Dashboard substitui telas do wp-admin por páginas Vue construídas com o kit do design system, conforme o [plano de gestão completa](planejamento-wordpress-completo.md) avança. As telas nativas continuam a um parâmetro de distância: `fd_classic=1` na URL sempre desativa a substituição.

## Como uma tela é substituída

Toda tela substituída estende `Pages\ModernScreen` (`admin/src/Pages/ModernScreen.php`). A classe:

- descarta a saída da tela nativa (buffer entre `in_admin_header` e `admin_footer`) e imprime o ponto de montagem;
- carrega a entrada do Vite e a folha de estilo dela, pelo manifesto;
- imprime, quando a tela precisa, os dados que só existem numa requisição do admin (`get_boot_json()`, em `#{id de montagem}-data`);
- imprime em `#fd-screen` o que a casca mostra para **qualquer** tela substituída: o endereço da tela nativa e as abas de ajuda.

Uma tela nova declara três coisas — `get_entry()`, `get_stylesheet()`, `get_mount_id()` — e chama `take_over()` no `load-{página}.php`, depois de conferir `is_classic_requested()`, a opção e a capacidade. As telas da loja estendem `Pages\WooCommerce\ModernScreen`, que acrescenta o que é só do WooCommerce.

**Classe nova exige `composer dump-autoload --classmap-authoritative` no mesmo passo.** Sem isso o site inteiro cai com erro fatal (AGENTS.md, seção 8).

### Tela clássica e ajuda

Ficam no menu do usuário, na barra superior, e aparecem sozinhas em toda tela substituída:

- **Abrir a tela clássica** — o endereço atual com `fd_classic=1`.
- **Ajuda desta tela** — as abas que o WordPress e os plugins registraram com `WP_Screen::add_help_tab()`, lidas no PHP e desenhadas num painel lateral (`shell/ScreenHelp.vue`). O HTML passa por `wp_kses_post` no servidor e por `safeHtml` no navegador.

A tela de plugins fica ao lado da nativa, não por cima dela (`admin.php?page=plugin-manager`); por isso imprime `#fd-screen` por conta própria, apontando para `plugins.php`.

### O que outros plugins acrescentam às listas

As listas do painel mostram as **colunas** e as **ações em massa** que outros plugins acrescentam à lista nativa correspondente, sem que o plugin precise fazer nada novo: valem os ganchos do WordPress e do WooCommerce.

| Lista | Colunas e células | Ações em massa |
|---|---|---|
| Pedidos | `manage_woocommerce_page_wc-orders_columns` / `_custom_column`, `woocommerce_shop_order_list_table_columns` / `_custom_column` (HPOS); `manage_edit-shop_order_columns`, `manage_shop_order_posts_custom_column` (posts) | `bulk_actions-{tela}` e `handle_bulk_actions-{tela}`, com a tela do armazenamento em uso |
| Assinaturas | Os mesmos, com `shop_subscription` | Idem |
| Produtos | `manage_posts_columns`, `manage_product_posts_columns`, `manage_edit-product_columns`; `manage_posts_custom_column`, `manage_product_posts_custom_column` | `bulk_actions-edit-product`, `handle_bulk_actions-edit-product` |
| Posts e tipos personalizados | Vêm com as linhas, de `Rest\PostsTables` | `bulk_actions-edit-{tipo}`, `handle_bulk_actions-edit-{tipo}` |
| Usuários | `manage_users_columns`, `manage_users_custom_column` | `bulk_actions-users`, `handle_bulk_actions-users` |
| Comentários | `manage_edit-comments_columns`, `manage_comments_custom_column` | `bulk_actions-edit-comments`, `handle_bulk_actions-edit-comments` |
| Termos | `manage_edit-{taxonomia}_columns`, `manage_{taxonomia}_custom_column` | `bulk_actions-edit-{taxonomia}`, `handle_bulk_actions-edit-{taxonomia}` |
| Mídia | — (a biblioteca é uma grade) | `bulk_actions-upload`, `handle_bulk_actions-upload` |

- **Não é rota REST**, pelo motivo da seção 1 do AGENTS.md: os plugins registram esses ganchos em classes que só carregam com `is_admin()`. Quem responde é uma página do admin que devolve só JSON (`Rest\ListExtensions`, `admin.php?page=flexify-dashboard-list-extensions&list=…`): `GET` com os ids das linhas na tela devolve `columns`, `cells` e `bulk_actions`; `POST` com `{ action, ids }` executa uma ação em massa.
- **O que a célula guarda:** o que o plugin imprimiu, reduzido no servidor (`wp_kses`) a formatação, links e imagens — `style` fica, porque é com ele que os plugins desenham os badges. Script, botão e campo saem: o script que os ligaria não está na tela.
- **O que não se repete:** as colunas e as ações da própria lista nativa, que o painel já desenha a seu modo, inclusive `mark_{status}` de qualquer status de pedido (o menu *Alterar status* já os tem) e as colunas de taxonomia.
- **Ações em massa:** aparecem no menu *Mais ações*, com as linhas selecionadas. Só é executada uma ação que um plugin registrou para aquela lista, nas linhas que o usuário pode editar; depois a lista é lida de novo.
- **No cliente:** `useListExtensions( { list, type }, ids )` (`@/composables`) dá as colunas, a célula de cada linha, as ações e quem as executa; `ExtensionCell` e `BulkActionsMenu` (`@/ui`) desenham.

O que **não** é atendido, e por quê:

- **O aviso que o plugin mostraria depois da ação.** Na lista nativa ele vem dos argumentos do redirecionamento, lidos na página seguinte; aqui não há página seguinte. O painel diz em quantos itens a ação foi aplicada, e avisos gravados pelo plugin aparecem no painel de notificações na próxima tela.
- **Ação em massa tratada fora do filtro.** Um plugin que lê a requisição em `load-edit.php`, em vez de usar `handle_bulk_actions-{tela}`, não é chamado.
- **Avaliações, mídia e a lista de plugins** não têm colunas de terceiros (não são tabelas), e a lista de plugins não tem ações em massa (não tem seleção).

**Links de linha e selos.** A mesma resposta traz `row_actions` (os links que plugins acrescentam ao menu de cada linha por `user_row_actions`, `comment_row_actions`, `{taxonomia}_row_actions`, `post_row_actions`, `woocommerce_admin_order_actions` e `woocommerce_subscription_list_table_actions`) e `states` (os selos de `display_post_states`). Só entram links com endereço, e os do próprio núcleo ficam de fora, porque o menu do painel já os tem. No cliente: `extensions.rowActions( id )` devolve itens de `Dropdown` e `extensions.states( id )` os rótulos.

### O que outros plugins imprimem nas telas

Um gancho que só **mostra** algo (uma linha sob o plugin, um bloco em *Ferramentas*) é disparado no servidor dentro de `ob_start()`, reduzido a formatação, links, imagens e tabelas (`Rest\Fragment`), e desenhado no lugar que a tela do painel reserva para ele. Campo, botão, formulário e script saem: nada os ligaria.

| Região | Ganchos | Onde aparece |
|---|---|---|
| `plugins` | `after_plugin_row`, `after_plugin_row_{arquivo}`, `in_plugin_update_message-{arquivo}` | No cartão do plugin |
| `tools` | `tool_box` | Cartão *Dos plugins* em *Ferramentas* |
| `updates` | `core_upgrade_preamble` | Cartão acima das atualizações |
| `site-health` | `site_health_navigation_tabs` | Abas de terceiros, como links para a tela nativa |
| `dashboard` | `wp_dashboard_setup` + `wp_add_dashboard_widget()` | Um cartão por widget clássico, na categoria *Visão geral* |
| `order`, `woo-status` | Veja [woocommerce.md](woocommerce.md#pontos-de-extensão) | Detalhe do pedido e da assinatura, *Status* |

Quem responde é `Rest\ScreenFragments` (`admin.php?page=flexify-dashboard-fragments&region=…`), página do admin que devolve JSON pelo mesmo motivo das listas. No cliente: `useFragments( { region, id } )` dá `slot( nome )` e `tabs`; `ExtensionFragment` desenha, e não rende nada quando o gancho não imprimiu nada.

### Os campos que outros plugins acrescentam aos formulários

Um gancho que **edita** ecoa campos e outro gancho os grava de `$_POST`; nenhum dos dois alcança um formulário que grava por REST. `Rest\ObjectFields` (`admin.php?page=flexify-dashboard-object-fields&scope=…&id=…`) entrega esses campos como dados, que o formulário do painel desenha com o kit e grava.

- **Sem mudar o plugin**, onde o gancho nativo já é dado: `user_contactmethods` (escopo `user`), `attachment_fields_to_edit` de tipo `text` e `textarea` (`attachment`), `woocommerce_customer_meta_fields` (`customer`) e `woocommerce_admin_billing_fields` / `…_shipping_fields` (`order-billing`, `order-shipping`).
- **Pelo descritor**, onde o plugin só sabe ecoar:

```php
add_filter( 'flexify-dashboard/fields/term', function ( $groups, $term, $context ) {
    if ( 'product_cat' === $context['type'] ) {
        $groups[] = array(
            'id'     => 'meu-plugin',
            'title'  => 'Meu plugin',
            'fields' => array(
                array( 'id' => 'meu_meta', 'type' => 'text', 'label' => 'Código' ),
            ),
            // Opcional: sem ele cada valor vai para a meta com o id do campo.
            'save_callback' => function ( $term, $values ) { /* … */ },
        );
    }

    return $groups;
}, 10, 3 );
```

Os escopos são `term`, `user`, `customer`, `attachment`, `nav-menu-item`, `order-billing`, `order-shipping`, `variation`, `coupon` e `product-quick-edit`. Um campo é declarado como em `flexify-dashboard/woocommerce/product-data-panels` (tipos `text`, `email`, `url`, `tel`, `number`, `integer`, `date`, `textarea`, `checkbox`, `radio`, `select`); outro tipo é listado com um link para a tela clássica. No cliente: `ExtensionFieldsCard` é a seção que grava sozinha (detalhe do usuário, da mídia, item de menu, edição rápida, variação, cupom) e `ExtensionFields` + `useExtensionFields` entram num formulário que grava tudo de uma vez (termo, endereço do pedido).

## Formulário de configurações por esquema

O formulário que desenha uma seção de configurações a partir de dados mora em lugar neutro, porque o WooCommerce é opcional e as configurações do WordPress não são:

| Peça | Lugar |
|---|---|
| Tipos e regras puras (valores iniciais, o que mudou, o que é enviado, visibilidade) | `app/src/shared/settings/schema.ts` |
| Um campo: controle do registro dentro de um `FormField` | `app/src/modules/settings-schema/SettingsField.vue` |
| Registro `tipo → controle` e os controles | `app/src/modules/settings-schema/fields/` |

`shared/woo/settings.ts` reexporta as regras e soma o que é só da loja (visibilidade dos campos do núcleo do WooCommerce, esquema das configurações de `wc/v3`, ícones das abas). Um tipo novo entra por `registerSettingsControl()`, não por `if`.

## Configurações do site

`Pages\SiteSettingsPage` toma as sete telas de *Configurações* — Geral, Escrita, Leitura, Discussão, Mídia, Links permanentes e Privacidade — e o guia da política (`privacy-policy-guide.php`), que aqui é uma parte da tela de Privacidade (entrada `entries/site-settings.ts`, montada em `#fd-site-settings-page`). Cada arquivo continua sendo uma carga de página, como no WordPress: as abas no topo são links, e o que um plugin ou aviso aponta para `options-reading.php` continua chegando no lugar certo. Uma página de plugin dentro de *Configurações* (`?page=`) nunca é tomada.

- **Esquema:** o WordPress não descreve essas telas como dado, então elas são declaradas em `Options\SiteSettingsSchema`, com os rótulos do próprio núcleo (domínio de texto padrão, já traduzidos). O PHP imprime o esquema em `#fd-site-settings-page-data`; a rota `flexify-dashboard/v1/site-settings/{tela}` responde o mesmo (GET) e grava (POST).
- **Gravação:** `update_option()`, que passa por `sanitize_option()` como o `options.php` nativo, e só para os campos do esquema daquela tela. Um valor recusado não derruba a requisição: o resto é gravado e o campo recusado volta em `errors`, mostrado embaixo dele.
- **Casos com efeito colateral**, tratados um a um em `SiteSettingsSchema::save()`:

| Campo | O que acontece |
|---|---|
| Endereços (`siteurl`, `home`) | Travados, com o motivo, quando `WP_SITEURL` / `WP_HOME` estão definidas. Fora isso, pedem confirmação antes de gravar (`confirm` no campo). |
| E-mail de administração | Não troca na hora: grava o pedido e o WordPress manda o link de confirmação. Digitar o e-mail atual cancela o pedido. |
| Idioma | Instala o pacote antes, se faltar; depois de gravar, a página recarrega. |
| Fuso | Cidade vai para `timezone_string`; deslocamento manual (`UTC-3`) vai para `gmt_offset`. |
| Visibilidade para buscadores | O campo pergunta o contrário do que `blog_public` guarda. |

- **Telas com classe própria** (`Options\SiteScreens\*`): Discussão, Mídia, Links permanentes e Privacidade. Uma classe dessas declara `groups()` e, quando gravar a tela é mais do que gravar opções, `save()`.
- **Links permanentes** não passam pelo `options.php` nem no núcleo: a gravação chama `WP_Rewrite::set_permalink_structure()` e as bases, e regrava as regras (`flush_rewrite_rules()`, com as funções de `wp-admin/includes/misc.php` carregadas — sem elas o `.htaccess` não é escrito numa requisição REST). Mudar a estrutura pede confirmação. No Apache, quando o WordPress não consegue escrever o `.htaccess`, as regras aparecem num campo só de leitura para copiar.
- **Privacidade:** o campo escolhe a página; o painel ao lado leva a editar e ver a página e cria uma a partir do modelo do WordPress (`POST site-settings/privacy/page`, rascunho). O guia lista os textos que o WordPress e os plugins sugerem — os plugins registram os deles em `admin_init`, então a lista vem impressa na página.
- **Campos de plugins:** o que um plugin acrescenta com `add_settings_field()` é desenhado por um callback que ecoa HTML. A tela lista os títulos (lidos de `$wp_settings_fields` na própria requisição do admin) e leva à tela clássica.
- **Tipos novos no registro:** `image` (um anexo da biblioteca), `preset` (escolher um valor pronto ou digitar o próprio — formatos de data e hora, estrutura de link permanente, esta com as etiquetas em botões) e `image_choice` (uma escolha com figura — o avatar padrão). Uma caixa de seleção sobre opção de duas palavras (`open` / `closed`) declara `states`.
- **Opção:** `use_modern_site_settings`, ligada por padrão. Ainda não aparece em *Flexify Dashboard → Configurações*: os três arquivos que declaram as opções estavam em edição por outra sessão quando esta fase foi escrita.

## Conectores

`Pages\ConnectorsPage` toma `options-connectors.php` (*Configurações → Conectores*, do WordPress 7.0): os provedores de IA e os outros serviços externos que os plugins registraram, cada um com o seu plugin e as suas credenciais (entrada `entries/connectors.ts`, montada em `#fd-connectors-page`). No plano era uma tela nativa por decisão (WP3); passou a ser substituída em dezembro de 2026, a pedido.

- **Leitura** (`Rest\Connectors`, `flexify-dashboard/v1/connectors`, `manage_options`): a lista com o estado de cada conector — plugin instalado e ativo, de onde vem a credencial (`env`, `constant`, `database`), se está conectado. Os dados são os que o núcleo entrega à tela dele (filtro `script_module_data_options-connectors-wp-admin`), não uma segunda implementação das regras. A mesma resposta vem impressa em `#fd-connectors-page-data` para a primeira pintura.
- **Nenhum segredo sai do servidor:** de uma chave gravada vão só os quatro últimos caracteres; de uma senha de aplicativo, só o nome de usuário; de uma credencial definida por constante ou variável de ambiente, nada.
- **Gravação é a do núcleo, sem rota nossa:** a chave vai por `wp/v2/settings`, que confere a chave de um provedor de IA com o próprio provedor antes de guardar e nunca responde o segredo. **Chave recusada responde 200** com o valor vazio — a tela lê isso e mostra o erro embaixo do campo. Desconectar grava vazio, depois de confirmar.
- **Plugin do provedor:** instalar e ativar usam as rotas de plugins do painel (`plugin/install-repo`, `plugin/activate`). Quem não pode instalar vê quais plugins pedir a um administrador; com `DISALLOW_FILE_MODS`, a tela diz que eles entram pelo deploy.
- **Plugin de IA** (`ai`): a faixa no topo dos provedores oferece instalar ou ativar e, ativo, leva às funções dele.
- **Credencial fora do banco** (constante no `wp-config.php` ou variável de ambiente) é mostrada como tal e não pode ser alterada aqui.
- **Logo** (`ConnectorLogo.vue`): a que o plugin registrou (`logo_url`); sem ela, para os serviços que o próprio WordPress registra (Anthropic, Google, OpenAI, Akismet), o desenho que o núcleo usa na tela dele, copiado como está — o plugin do provedor pode nem estar instalado ainda; para qualquer outro, um ícone genérico. É decorativa: o nome vem escrito ao lado.
- **Akismet** só aparece depois de instalado, como na tela nativa.
- **O que fica com a tela nativa:** um plugin pode dar ao seu conector uma interface própria em JavaScript (`registerConnector()` com `render`), que esta tela não hospeda. O conector aparece aqui com o que o registro diz dele; o resto está em `?fd_classic=1`.
- **Opção:** `use_modern_connectors`, ligada por padrão. Em WordPress anterior ao 7.0 a tela não existe e nada é tomado.

## Taxonomias

`Pages\TaxonomiesPage` toma `edit-tags.php` de toda taxonomia com interface (`show_ui`) — categorias, tags, as de tipos próprios e as de anexos — e manda `term.php?tag_ID=12` para `#/term/12` dentro dela (entrada `entries/taxonomies.ts`, montada em `#fd-taxonomies-page`). As taxonomias só de produtos ficam com a tela nativa: o WooCommerce desenha campos próprios nela, e a loja tem as suas telas.

| Rota | Tela |
|---|---|
| `#/` | Lista com busca, ordenação, contagem com link para os posts filtrados, seleção e exclusão em massa. |
| `#/new` | A lista, com o diálogo de novo termo aberto. |
| `#/term/:id` | A lista, com o diálogo de edição do termo aberto. |

- **De onde vêm os termos:** `wp/v2/{rest_base}` quando a taxonomia tem `show_in_rest`; `flexify-dashboard/v1/terms/{taxonomia}` (`Rest\Terms`) quando não tem. As duas respondem um termo do mesmo jeito, e a tela não sabe com qual está falando — o PHP diz qual é em `#fd-taxonomies-page-data`.
- **Árvore:** uma taxonomia com níveis é lida inteira (100 por requisição, até 3.000 termos) e paginada no navegador, porque uma árvore não se desenha a partir de uma página dela. Uma sem níveis é paginada pelo servidor: tags chegam aos milhares. As regras da árvore (ordem, descendentes, quem pode ser pai de quem) estão em `shared/wp/termTree.ts`.
- **Termo padrão:** a categoria padrão (e o `default_term_{taxonomia}` das outras) aparece marcada, sem caixa de seleção e com "Excluir" desligado, e a tela diz onde trocar o padrão.
- **O que os plugins acrescentam:** as colunas (`manage_edit-{taxonomia}_columns`) e as ações em massa entram na lista (veja [O que outros plugins acrescentam às listas](#o-que-outros-plugins-acrescentam-às-listas)). Campos ecoados no formulário (`{taxonomia}_edit_form_fields`) não são desenhados; a tela diz que existem e leva à tela clássica.
- **Opção:** `use_modern_taxonomies`, ligada por padrão (sem interruptor ainda, pelo mesmo motivo de `use_modern_site_settings`).

## Conteúdo: revisões, lixeira e links nativos

- **Revisões** (`#/revisions/:id` na lista de posts, `modules/posts/PostRevisions.vue`): as versões que o WordPress guardou, quem salvou e quando, o que cada uma mudou em relação à anterior (título, conteúdo e resumo, linha a linha — `shared/wp/textDiff.ts`) e **restaurar**. A lista vem de `wp/v2/{tipo}/{id}/revisions`; restaurar é `POST flexify-dashboard/v1/posts/{id}/revisions/{revisão}/restore` (`Rest\Revisions`), que chama `wp_restore_post_revision()` — copiar título e conteúdo pela rota de posts deixaria de fora o que a função também restaura.
- **Edição rápida:** fixar no topo (posts), página-mãe e ordem (tipos com níveis). Os campos só aparecem quando a REST do tipo os tem.
- **Esvaziar a lixeira:** botão na visão *Lixeira*. A REST não tem essa operação: a lixeira é lida de cem em cem e cada item excluído, até uma leitura voltar vazia.
- **Links nativos** (`Pages\ContentRedirects`): `revision.php?revision=N` vai para as revisões do post, e `comment.php?action=editcomment&c=N` para o comentário na tela de comentários (quando ela está ligada). Só visitas simples são redirecionadas — um link de restaurar ou um envio de formulário continua na tela nativa.

## Editor de posts do blog

`#/new` e `#/edit/:id` na lista de posts (`modules/posts/editor/PostEditor.vue`): título, texto formatado (o `RichText` do kit), resumo, status, data de publicação, autor, slug, fixar, comentários, imagem destacada, categorias (com criação), tags por nome (a que não existe é criada ao salvar) e os três campos de SEO que `Rest\PostEditorMeta` registra — ou, com um plugin de SEO rodando, os campos dele ([seo.md](seo.md)). Tudo pelas rotas do núcleo (`wp/v2/posts`, `categories`, `tags`, `media`).

- **O editor grava HTML, não blocos.** No editor de blocos o post abre como um bloco Clássico, que pode ser convertido. Por isso **um post escrito com blocos não abre aqui**: salvar achataria os blocos. O `post.php` dele não é redirecionado, e `#/edit/:id` aberto pelo endereço mostra o aviso com o link para o editor do WordPress.
- **Só o tipo `post`.** Páginas e tipos de outros plugins continuam no editor nativo.
- **Links nativos** (`Pages\ContentRedirects`): `post-new.php` vai para `#/new` — antes de o WordPress criar o rascunho automático — e `post.php?post=N&action=edit` para `#/edit/N`, quando o post não tem blocos. `fd_classic=1` mantém o editor nativo, e o menu *Mais ações* do editor leva a ele.
- **Parágrafos de posts antigos:** o editor clássico grava o texto sem `<p>` (linha em branco é parágrafo) e `content.raw` é esse texto. O post leva um campo a mais no contexto de edição, `flexify_editor_content` (`Rest\PostEditorContent`), com `wpautop()` aplicado e mais nada — `content.rendered` não serve, vem com os shortcodes executados.
- **O que o editor não guarda** (tabela, `iframe`, `<!--more-->`…): a tela avisa antes de salvar, com os nomes do que seria perdido (`unsupportedMarkup`, em `editor/postForm.ts`).
- **Data:** vazia, o post leva a hora em que for publicado; uma data à frente agenda. A data só é enviada quando muda, para um rascunho não ganhar data fixa por ser salvo.
- **Quem não pode publicar** (`publish_posts`) envia para revisão.
- **Opção:** `use_modern_post_editor`, ligada por padrão; vale só com a lista moderna de posts (`use_classic_post_tables` desligada). Filtro: `flexify-dashboard/post-editor-enabled`. A chave existia desde a 2.0.0 como `false`, sem tela e sem interruptor, então todo site que já salvou as configurações guarda um `false` que ninguém escolheu: `GlobalOptions::enable_post_editor_once()` liga a opção uma única vez nesses sites (marca em `flexify_dashboard_post_editor_default_applied`); um `false` gravado depois é escolha e fica.
- **Fica de fora:** trava de edição e salvamento automático do WordPress, senha do post, formatos de post e metaboxes de outros plugins — para isso, o editor do WordPress.

## Cartões nas telas de detalhe e edição: mostrar, esconder e reordenar

O equivalente às *Opções de tela* e ao arrastar dos metaboxes nativos, para os cartões que as nossas telas desenham. Cada pessoa dispõe os cartões só para si.

| Tela | Chave | Reordena | O que sempre aparece (move, mas não some) |
|---|---|---|---|
| Detalhe do pedido | `order` | sim | Itens e totais |
| Editor de produto | `product` | sim | Geral (nome e descrições) e Publicar |
| Editor de post | `post` | sim | Título e conteúdo, e Publicar |
| Detalhe da assinatura | `subscription` | não | Itens e totais |

- **Como se usa.** De tablet para cima, cada cartão tem uma alça no topo: arrastar leva o cartão para outro lugar, inclusive para a outra coluna; com a alça em foco, ↑↓ movem na coluna e ←→ trocam de coluna, e cada movimento é anunciado. Esc desfaz o arrasto em curso. O botão *Organizar cartões* (ícone `layout`, no cabeçalho) abre um painel com os cartões por coluna, um interruptor para mostrar ou esconder e Subir/Descer — é o caminho do celular, onde a tela é uma coluna só e a alça some — e *Restaurar a disposição padrão*. A assinatura, que não reordena, mantém o menu *Cartões visíveis*.
- **Onde fica:** na meta do usuário `flexify_dashboard_screen_layout`, um mapa tela → `{ hidden, main, side }` — a ideia do `metaboxhidden_{tela}` e do `meta-box-order_{tela}` do WordPress, então a disposição acompanha a pessoa em qualquer navegador. A página imprime o mapa no `#fd-script` (`screen-layout`); a gravação é `PUT flexify-dashboard/v1/screen-layout` com `{ screen, hidden, main, side }`, as listas inteiras da tela (`Rest\ScreenLayout`, que também responde `GET` com o mapa). Listas vazias saem do mapa, e a tela sem nada sai junto. Ids que não casam com o padrão são descartados ao ler e ao gravar, e há teto de telas e de ids por tela.
- **Ids:** os cartões nossos têm nome fixo (`items`, `payment`, `general`, `seo`…); os de fora levam prefixo e o id que a extensão deu: `panel:<id>` (boxes de pedido e painéis de produto), `extension:<metadata.id>` (cartões do filtro JS do pedido — sem `id`, o cartão não guarda lugar: fica no fim da lateral e sempre aparece) e `acf:<chave do grupo>` (começa na lateral quando o grupo tem posição `side`).
- **A ordem guardada vence, mas não apaga.** Um cartão que não se aplica agora (a nota do cliente num pedido sem nota, o estoque num produto agrupado) continua na lista e volta ao mesmo lugar quando se aplicar. Um cartão novo, que a pessoa nunca posicionou, entra depois do vizinho que vinha antes dele na ordem padrão (`arrange` em `shared/wp/screenLayout.ts`).
- **No front:** `useScreenLayout(tela, cartões, { reveal, locked })` (`composables/`) alimenta o `CardColumns` (as duas colunas, um slot por cartão) e o `CardArranger` (o painel). Por baixo, a store `screen-layout`, que a casca mantém entre telas (`KEPT_STORES`): o atributo não é impresso de novo numa troca sem recarga, e uma store recriada voltaria ao que a página dizia antes da mudança. As gravações vão em fila; se uma falhar, um aviso diz que a mudança vale até recarregar.
- **Esconder não apaga.** O cartão sai com `v-show`: os campos continuam no formulário e são salvos, como num metabox nativo oculto. Cartão com erro de validação aparece mesmo oculto (`reveal`) — o salvamento falhou num campo dele.
- **Trocar de coluna monta o cartão de novo**, e o que ele guarda só em si se perderia. Por isso as variações do produto, com edição não salva, não trocam de coluna (`locked`): o arrasto não as solta na outra coluna e o painel avisa para salvar antes. Na mesma coluna o cartão só muda de lugar, sem montar de novo.

## Usuários: perfil próprio, senhas de aplicativo e "Adicionar"

- **`profile.php`** é tomada pela mesma tela de usuário, para qualquer função: quem não pode listar usuários ainda tem um perfil. A página diz em `#fd-users-page-data` que é o perfil (`profile`), e a entrada monta rotas que só levam ao próprio usuário — sem lista por trás. No próprio perfil somem os papéis e a zona de perigo, e o salvamento não envia `roles` (a REST recusa o campo de quem não pode promover, mesmo sem mudança). Atividade e comércio são abas de quem gerencia usuários.
- **Idioma do usuário** no formulário do perfil (`locale` de `wp/v2/users`), com os idiomas instalados no site.
- **Senhas de aplicativo** (`UserAppPasswords.vue`, sobre `wp/v2/users/{id}/application-passwords`): criar com um nome, ver a senha **uma vez**, revogar uma ou todas. O cartão só aparece onde o WordPress as permite (HTTPS). `authorize-application.php` continua nativa: é um fluxo de consentimento.
- **Link de redefinição de senha**: `POST flexify-dashboard/v1/users/{id}/password-reset` (`Rest\UserAccount`), com a capacidade `edit_user` — a tela nativa faz o mesmo por um admin-ajax preso a um nonce dela.
- **`user-new.php`** vai para `users.php#/new`, que é a lista com o diálogo "Adicionar usuário" aberto (o diálogo virou rota).
- **`user-edit.php?user_id=12`** vai para `users.php#/user/12`: cada usuário tem um endereço só, com a lista por trás para o "Voltar". Sem `user_id`, em POST ou com `fd_classic` a tela nativa responde.
- **Layout do perfil**: a aba Detalhes segue o padrão de perfil do TailAdmin: cada parte (informações pessoais, informações adicionais, endereços) é um cartão de leitura (`ProfileSection.vue`, uma `DescriptionList`) com um botão "Editar" que abre o formulário num diálogo. Os campos que a tela não conhece de antemão (campos de perfil e campos de endereço) são desenhados por `DynamicField.vue`, sempre com componentes do kit.
- **Telefone**: campo nativo do perfil, em formato internacional (E.164), digitado no `PhoneInput` (intl-tel-input, abrindo no país do site) e gravado no meta `user_phone`, o mesmo do Account Genius (com ele ativo, a leitura e a gravação passam por `Phone::get`/`Phone::set`). Vai e volta como o campo `phone` de `wp/v2/users/{id}?context=edit`, junto com o resto das informações pessoais. Sem o meta, mostra o `billing_phone`.
- **Endereços** (`Rest\WooCommerceAddresses`, só com o WooCommerce): cobrança e, onde a loja entrega, entrega. Rotas `GET flexify-dashboard/v1/users/{id}/addresses`, `GET users/{id}/addresses/{billing|shipping}?country=XX` (os campos de outro país) e `POST` na mesma rota (`billing_city => valor`), com `manage_woocommerce` e `edit_user`. Os campos vêm de `WC_Countries::get_address_fields()`, então o que outros plugins adicionam ao checkout (CPF, CNPJ, número e bairro do Brazilian Market on WooCommerce) aparece e é editável; campos sem setter em `WC_Customer` são gravados como meta. A equipe pode salvar um endereço com lacunas: obrigatório não bloqueia, mas o que foi preenchido é validado (CEP, telefone, e-mail, estado, país), com 422 e `data.fields`.
- **Campos de perfil** (`Users\ProfileFields`): campos que o site adiciona ao perfil dos usuários, gerenciados em `users.php#/fields` por quem tem `manage_options`. As definições ficam na opção `flexify_dashboard_user_fields` (chave, rótulo, tipo, obrigatório, dica, texto de exemplo, opções, "o usuário preenche") e cada valor é um meta de usuário **com a própria chave do campo**, então um campo pode apontar para um meta que outro plugin já grava (`billing_cpf`). Tipos: texto, texto longo, número, e-mail, telefone, endereço web, data, lista e liga/desliga. Rotas: `GET`/`PUT flexify-dashboard/v1/user-fields` (definições) e `GET`/`POST flexify-dashboard/v1/users/{id}/fields` (valores, com `edit_user`; o corpo do `POST` é `chave => valor` e a recusa é um 422 com `data.fields`). Quem só edita a si mesmo vê e grava apenas os campos marcados como "o usuário preenche". Remover um campo não apaga os valores já gravados.
- **Conclusão do perfil**: o anel no cabeçalho do usuário (`ProfileCompletion.vue`), calculado em `ProfileFields::completion()` e devolvido junto com os campos. **A regra é a mesma do painel do cliente do Account Genius**, que a calcula no navegador (`AccountView.vue`): nome e sobrenome, telefone, endereço de cobrança (com o WooCommerce) e foto (com o módulo Avatar do Account Genius), todos com o mesmo peso. São duas cópias da regra: mudar uma exige mudar a outra. Os campos de perfil não entram na conta, para os dois números baterem.
- **Account Genius** (`Integrations\AccountGenius`): com ele ativo, os campos marcados como "o usuário preenche" aparecem na conta do cliente, num cartão abaixo das informações pessoais (filtro `Account_Genius/Ui/View/account`, formulário `Ui::form`), gravando pela mesma rota `users/{id}/fields`. Sem o Account Genius nada disso roda e a tela de usuário funciona igual.
- **Campos de plugins** no perfil (`show_user_profile`, `edit_user_profile`, `personal_options`): a tela avisa que existem e leva à tela clássica.
- O esquema de cores do admin, da tela nativa, não se aplica dentro do painel e não é oferecido.

## Login com WhatsApp (Joinotify)

Na tela de login do plugin (`style_login`), o usuário pode entrar com um código enviado ao WhatsApp, sem senha — o mesmo fluxo do Account Genius: número, código, entrou. O formulário de senha continua a um clique.

- **Quem envia e quem decide.** O Joinotify é dono da entrega e do código (`Otp_Login\Otp_Code` e `Channel_Manager`: canal, remetente, modelo AUTHENTICATION, expiração e tentativas). `Security\WhatsappLogin` é dono do resto: achar a conta pelo número, quem pode entrar por código, os limites e o login. Nenhuma classe do Joinotify é tocada antes de `is_ready()`; sem o Joinotify ativo e configurado o botão não aparece.
- **Opções** (Configurações → Login): `enable_whatsapp_login` liga o recurso e `whatsapp_login_allow_admins` deixa quem tem `manage_options` entrar por código. Desligada, que é o padrão, administradores continuam com a senha e com qualquer segundo fator. O filtro `flexify_dashboard_whatsapp_login_allow_user` decide caso a caso.
- **O número** fica em `joinotify_user_phone`, a meta que o Joinotify já lê, e é editado no cartão Segurança do usuário (`users/{id}/whatsapp`, por quem pode editar aquele usuário). A conta também é encontrada por `billing_phone` (WooCommerce) e `user_phone` (Account Genius); o filtro `flexify_dashboard_whatsapp_login_phone_meta_keys` muda a lista. Um número sem código do país é lido como número do país do site e de nenhum outro. Número em duas contas não entra em nenhuma.
- **Rotas**, para quem não está logado: `login/whatsapp/request-code` e `login/whatsapp/verify-code`. As duas exigem o nonce da tela de login; a primeira, que é a que dispara mensagem, exige também o reCAPTCHA quando ele está ligado.
- **Limites** (`Security\RateLimiter`, janela fixa, por hash com sal): 10 pedidos de código por hora por endereço, 5 por hora por número, um código por minuto por número e 10 conferências a cada 15 minutos por número. Um 429 leva `retry_after`, e o botão "Reenviar código" espera o mesmo tempo.
- **A recusa é uma só.** Número sem conta, em duas contas ou de conta que não pode entrar por código respondem a mesma frase: a resposta não diz de quem é o número.

## Temas

`Pages\ThemesPage` toma `themes.php` e manda `theme-install.php` para `#/add` (entrada `entries/themes.ts`, montada em `#fd-themes-page`). Um link de ativar ou excluir da tela nativa (com `action` e nonce) continua nela.

- **Rotas** (`Rest\ThemeManager`, `flexify-dashboard/v1/themes…`): listar, ativar, excluir, atualizar, atualização automática, buscar no WordPress.org, instalar de lá e instalar de um .zip. `wp/v2/themes` só lê, e não diz quais temas têm atualização ou estão quebrados. Cada rota pede a capacidade da tela nativa (`switch_themes`, `install_themes`, `update_themes`, `delete_themes`), e toda escrita responde **a lista como ficou**, que vai direto para o cache — a tela não pergunta de novo.
- **Sistema de arquivos:** instalar, atualizar e excluir são recusados de saída (409) quando o WordPress pediria credenciais de FTP: uma requisição REST não tem como pedi-las, e é melhor mandar para a tela clássica do que falhar no meio.
- **Instalar do WordPress.org** usa o endereço do pacote que o WordPress.org responde para o slug, nunca um endereço vindo da requisição.
- **Tela:** os temas em cartões, o ativo primeiro e destacado; tema-pai em uso marcado (não pode ser excluído); tema quebrado com o motivo e sem "Ativar". "Personalizar" / "Editar site" levam aos editores nativos, que continuam nativos. "Adicionar tema" é um menu com os dois caminhos, como o "Adicionar plugin": enviar um .zip ou buscar no WordPress.org. Excluir segue o padrão dos plugins: confirmação e, enquanto os arquivos saem, o cartão avisa e não aceita outra ação (`DeletingOverlay`); se a exclusão falha, o cartão volta. Os detalhes de um tema abrem num painel lateral (folha de baixo no celular), no mesmo padrão dos detalhes de um plugin: autor, captura, versão, descrição, tags e a atualização automática, com excluir, personalizar e ativar no rodapé.
- **Opção:** `use_modern_themes`, ligada por padrão.

## Saúde do site

`Pages\SiteHealthPage` toma `site-health.php` (Status) e `site-health.php?tab=debug` (Informações) — duas cargas de página, como no WordPress, com as abas como links (entrada `entries/site-health.ts`, montada em `#fd-site-health-page`). Uma aba que um plugin acrescenta à tela nativa (`site_health_navigation_tabs`) fica com a tela nativa.

- **Por que não há rota nossa:** os plugins acrescentam testes (`site_status_tests`) e informações (`debug_information`), e muitos só o fazem dentro do wp-admin. Uma rota REST responderia a lista sem eles, e um relatório de saúde que deixa de fora, calado, um teste que falha é pior que nenhum. Tudo vem impresso em `#fd-site-health-page-data`.
- **Status:** os testes rápidos já vêm executados com a página; os demorados (falar com o WordPress.org, chamar a si mesmo) são rodados pelo navegador, **um de cada vez**, pelas rotas que o núcleo tem para eles (`wp-site-health/v1/tests/…`), e entram na lista conforme respondem. Um teste que não responde conta como algo a olhar, nunca como aprovado. Teste demorado de plugin sem rota REST não é executável aqui: a tela diz quantos são e leva à tela clássica.
- **Veredito e contador:** a nota usa a mesma aritmética da tela nativa (`shared/wp/siteHealth.ts`: crítico pesa 1,5, recomendação 0,5; "Bom" de 80 para cima e sem crítico). Ao terminar, os totais são gravados pela mesma ação do núcleo (`health-check-site-status-result`), então o número no menu é o da tela.
- **Informações:** as seções de `WP_Debug_Data`, com busca por rótulo e valor, e **copiar o relatório** — o texto que o suporte pede, já sem o que é privado. Os tamanhos das pastas demoram a somar e chegam depois, por `wp-site-health/v1/directory-sizes`.
- **Opção:** `use_modern_site_health`, ligada por padrão.

## Ferramentas: disponíveis, importar e exportar

`Pages\ToolsPage` toma `tools.php`, `import.php` e `export.php` — três cargas de página com as abas como links (entrada `entries/tools.ts`, montada em `#fd-tools-page`). Uma página de plugin dentro de *Ferramentas* (`?page=`) nunca é tomada.

- **Exportar:** a tela escolhe o conteúdo e os filtros que o núcleo tem para cada tipo (categoria, autor, período, estado) e **monta o endereço** de `export.php?download=true&…`; o arquivo (WXR) é o do próprio WordPress. As regras do endereço — cada tipo tem os seus nomes de parâmetro, e o núcleo lê todos sem conferir se existem — estão em `shared/wp/exportUrl.ts`.
- **Importar:** os importadores que os plugins registraram (só existem dentro do wp-admin, por isso vêm impressos na página) e os populares ainda não instalados. Instalar e ativar usam as rotas de plugins que já existem; **executar** um importador é a tela dele (`admin.php?import=…`), que é do plugin e continua nativa.
- **Disponíveis:** atalhos para as ferramentas que o usuário pode abrir. As caixas que plugins imprimem em `tool_box` não são desenhadas: a tela avisa e leva à clássica.
- **Opção:** `use_modern_tools`, ligada por padrão.

## Pedidos de dados pessoais

`Pages\PrivacyRequestsPage` toma `export-personal-data.php` e `erase-personal-data.php` — duas cargas de página (entrada `entries/privacy.ts`, montada em `#fd-privacy-page`).

- **Os pedidos** são posts de um tipo sem rota REST; `Rest\PrivacyRequests` (`flexify-dashboard/v1/privacy/requests/{export|erase}`) lista, cria (por e-mail ou nome de usuário, com ou sem e-mail de confirmação), reenvia a confirmação, marca como concluído e exclui, com as funções do núcleo (`wp_create_user_request()`, `wp_send_user_request()`, `_wp_privacy_completed_request()`).
- **O trabalho** — montar o arquivo, apagar os dados — continua nas ações de admin-ajax que o núcleo já tem (`wp-privacy-export-personal-data`, `wp-privacy-erase-personal-data`), que respondem JSON. O site tem uma lista de exportadores (ou apagadores), cada um percorrido página a página; a tela faz **uma requisição por vez, em ordem** (`modules/privacy/jobs.ts`), e a última de uma exportação é a que grava o arquivo. Cada pedido listado traz o nonce da ação dele.
- **Quantos passos** um trabalho tem vem impresso na página: os exportadores e apagadores são registrados por plugins, e a contagem tem de ser a de uma requisição do admin.
- Apagar pede uma confirmação e a capacidade `delete_users`, como no núcleo; sem ela a tela lista os pedidos e não oferece o botão.
- **Opção:** `use_modern_privacy_requests`, ligada por padrão.

## Atualizações

`Pages\UpdatesPage` toma `update-core.php` (entrada `entries/updates.ts`, montada em `#fd-updates-page`); um link da tela nativa que executa uma atualização (com `action` e nonce) continua nela. Em multisite a tela não é tomada.

- **Rotas** (`Rest\Updates`): `updates` (o que espera: WordPress, plugins, temas, quantas traduções; quando foi a última checagem; se o WordPress escreve arquivos direto), `updates/check`, `updates/translations`, `updates/core` e `updates/core/auto`. Plugin e tema são atualizados pelas rotas que já tinham (`plugin/update/{slug}`, `themes/{tema}/update`).
- **Em sequência:** plugins, temas e traduções escolhidos rodam **um de cada vez** — cada um troca arquivos no site — e cada linha diz como foi: atualizado, ou o motivo da falha. Uma falha não para as outras.
- **Sem pacote:** extensão vendida em outro lugar anuncia atualização que o WordPress não consegue baixar sem licença. Ela aparece na lista, com o motivo, e não pode ser escolhida.
- **WordPress:** atualizado só depois de uma confirmação que pede backup, e só quando o WordPress escreve os próprios arquivos sem pedir credenciais de FTP. Onde ele pede, nenhuma atualização é oferecida aqui: a tela explica e leva à clássica. Depois de atualizar, a página recarrega — o que está aberto é da versão antiga.
- **Atualização automática do núcleo:** o interruptor de versões maiores (`auto_update_core_major`), travado, com o motivo, quando uma constante do `wp-config.php` decide.
- **Opção:** `use_modern_updates`, ligada por padrão.

## Menus de navegação

`Pages\NavMenusPage` toma `nav-menus.php` (entrada `entries/nav-menus.ts`, montada em `#fd-nav-menus-page`) — só onde o WordPress tem essa tela: tema que registra menus ou widgets. Num tema de blocos a navegação é do editor do site, e a tela não existe nem aqui nem lá.

- **Nenhuma rota nossa:** menus, itens e localizações são `wp/v2/menus`, `wp/v2/menu-items` e `wp/v2/menu-locations`; o que se acrescenta ao menu é buscado em `wp/v2/search`.
- **A árvore** é uma lista na ordem em que aparece, cada linha com a sua profundidade; o pai de uma linha é a mais próxima acima que está um nível antes. Mover para cima e para baixo (levando o que está embaixo junto), entrar um nível e sair um nível são contas sobre essa lista, em `shared/wp/navMenu.ts`.
- **Mover é por botão**, não por arrasto: os quatro botões de cada linha funcionam igual com mouse, teclado e dedo, e dizem em voz alta o que fazem.
- **Salvar** grava as configurações do menu e depois **cada linha, de cima para baixo, uma requisição por vez** — um pai precisa existir antes que o filho possa apontar para ele — e por fim exclui o que saiu. Nada é gravado antes de "Salvar menu".
- **Opção:** `use_modern_nav_menus`, ligada por padrão.

## Editores de arquivos

`Pages\FileEditorPage` toma `theme-editor.php` e `plugin-editor.php` (entrada `entries/file-editor.ts`, montada em `#fd-file-editor-page`): escolher o tema ou plugin, escolher o arquivo, alterar, gravar.

- **Rotas** (`Rest\FileEditor`, `flexify-dashboard/v1/files/{theme|plugin}`): GET lista os arquivos editáveis e, com `file`, devolve o conteúdo de um; POST grava.
- **Gravação** é `wp_edit_theme_plugin_file()`, a função dos editores nativos: para um arquivo PHP ela carrega o site uma vez com o conteúdo novo e **devolve o antigo** se isso terminar em erro fatal. O que ela diz — com a linha — aparece ao lado do editor, e o que foi digitado continua lá.
- **`DISALLOW_FILE_EDIT`:** as capacidades são as do núcleo (`edit_themes`, `edit_plugins`), que ninguém tem com a constante definida. As rotas respondem 403 e a tela nunca é alcançada.
- **Só o que os editores nativos listariam** pode ser lido ou gravado. O caminho pedido é **comparado com a lista**, nunca juntado a uma pasta como veio; e o tema é procurado entre os instalados, nunca montado a partir do nome — ver o achado da Fase 12 no plano.
- A tela avisa sempre que editar arquivos pode derrubar o site e que uma atualização sobrescreve a mudança, e diz quando o tema ou plugin está em uso.
- **Opção:** `use_modern_file_editor`, ligada por padrão.

## Matriz de cobertura

`tests/integration/wordpress-coverage.php` classifica cada arquivo da raiz de `wp-admin`: substituído, nativo por decisão, pendente (com a fase do plano) ou "não é tela". Um arquivo sem classificação faz o teste falhar — é assim que uma tela nova de uma versão futura do WordPress aparece.

```
wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/wordpress-coverage.php
```

Ao substituir uma tela, mova o arquivo dela de `$pending` para `$taken`.

## Auditoria de paridade (dezembro de 2026)

O que a tela nativa faz e a nossa ainda não. Levantado por busca nos módulos; cada item é confirmado na fase que o resolve.

| Tela | Falta | Fase |
|---|---|---|
| Posts | ~~fixar post; esvaziar a lixeira; ordem e página-mãe; revisões~~ — feito na Fase 4 | 4 |
| Mídia | ~~filtro "não anexados"~~ — a biblioteca já tem "não usados", que é mais amplo; nada a fazer | — |
| Comentários | ~~tela de edição (`comment.php`)~~ — a tela do comentário já editava; faltava o link nativo chegar nela, feito na Fase 4 | 4 |
| Usuários | ~~perfil próprio; idioma do usuário; senhas de aplicativo; link de redefinição de senha~~ — feito na Fase 5 | 5 |
| Plugins | atualização em massa — feita na Fase 11, na tela de Atualizações. **Continuam faltando:** ativar, desativar e excluir em massa; visões "obrigatórios" e "drop-ins"; abas Populares, Recomendados e Favoritos do WordPress.org | pendente |

## Opções

| Opção | Padrão | O que faz |
|---|---|---|
| `use_custom_dashboard` | ativada | Substitui `index.php`. |
| `use_classic_post_tables` | desativada | Ligada, **devolve** a lista nativa de posts; desligada, vale a moderna. |
| `use_modern_post_editor` | ativada | Cria e edita posts do blog no painel (`#/new`, `#/edit/:id`); posts com blocos ficam no editor do WordPress. |
| `use_modern_media_page` | desativada | Substitui `upload.php`. |
| `use_modern_comments_page` | desativada | Substitui `edit-comments.php`. |
| `use_modern_users_page` | desativada | Substitui `users.php` e `user-edit.php`. |
| `use_modern_plugin_page` | desativada | Troca o item de menu Plugins por `admin.php?page=plugin-manager`. |
| `use_modern_site_settings` | ativada | Substitui as sete telas de *Configurações* do WordPress. |
| `use_modern_connectors` | ativada | Substitui *Configurações → Conectores* (WordPress 7.0 em diante). |
| `use_modern_site_health` | ativada | Substitui *Ferramentas → Saúde do site* (Status e Informações). |
| `use_modern_tools` | ativada | Substitui *Ferramentas → Disponíveis, Importar, Exportar*. |
| `use_modern_privacy_requests` | ativada | Substitui *Ferramentas → Exportar / Apagar dados pessoais*. |
| `use_modern_updates` | ativada | Substitui *Painel → Atualizações*. |
| `use_modern_nav_menus` | ativada | Substitui *Aparência → Menus*, em temas que têm essa tela. |
| `use_modern_file_editor` | ativada | Substitui os editores de arquivos de tema e de plugin. |
| `use_modern_themes` | ativada | Substitui `themes.php` e `theme-install.php`. |
| `use_modern_taxonomies` | ativada | Substitui `edit-tags.php` e `term.php`, menos nas taxonomias só de produtos. |

## Testes

- **Unidade:** `shared/wp/screen.test.ts` (o bloco `#fd-screen`), `shared/settings/schema.test.ts` e `shared/woo/settings.test.ts` (regras do esquema), `modules/site-settings/site-settings.test.ts`, `shared/wp/termTree.test.ts`, `modules/taxonomies/taxonomies.test.ts`, `shared/wp/textDiff.test.ts`, `modules/users/profile.test.ts`, `modules/themes/themes.test.ts`, `shared/wp/connectors.test.ts`, `modules/connectors/connectors.test.ts`, `shared/wp/siteHealth.test.ts`, `modules/site-health/site-health.test.ts`, `shared/wp/exportUrl.test.ts`, `modules/tools/tools.test.ts`, `modules/privacy/jobs.test.ts`, `modules/privacy/privacy.test.ts`, `modules/updates/updates.test.ts`, `modules/updates/updates-screen.test.ts`, `shared/wp/navMenu.test.ts`, `modules/nav-menus/nav-menus.test.ts`, `modules/file-editor/file-editor.test.ts`, `modules/posts/editor/postForm.test.ts`.
- **E2E:** `screen.e2e.ts` — o link da tela clássica, `fd_classic=1` no painel, nos posts e nos comentários, e a ajuda da tela, nas três larguras, com axe; `site-settings.e2e.ts` e `site-settings-more.e2e.ts` — as sete telas, gravação conferida por WP-CLI, campo recusado, aviso de campos de plugins, estrutura de link permanente montada pelas etiquetas (e o post aberto no endereço novo), página de privacidade criada; `connectors.e2e.ts` — os provedores de IA e três serviços registrados por um mu-plugin de teste: uma chave gravada, mostrada só pelo fim e removida, uma senha de aplicativo, e uma chave definida por constante; `taxonomies.e2e.ts` — a árvore de categorias, criar sob um pai, editar pelo link do `term.php`, excluir, nome repetido, e uma taxonomia sem REST; `content.e2e.ts` — comparar e restaurar uma revisão, fixar um post, esvaziar a lixeira de um tipo de teste, e os links de `revision.php` e `comment.php`; `profile.e2e.ts` — o próprio perfil, uma senha de aplicativo do começo ao fim, e `user-new.php`; `themes.e2e.ts` — a lista, ativar um tema (e devolver o original), atualização automática, e a busca do WordPress.org respondida por stub; `site-health.e2e.ts` — os testes de status até o último demorado, os totais gravados para o menu, e as informações com busca; `tools.e2e.ts` — os atalhos, o arquivo de exportação baixado e conferido (é um WXR), e a lista de importadores; `privacy-requests.e2e.ts` — um pedido de exportação até o arquivo baixado, e um de apagar até concluído, para um endereço que ninguém no site tem; `updates.e2e.ts` — a tela com o que o site tem e, com as rotas simuladas, a fila de atualizações (uma dá certo, uma falha) e a confirmação antes de atualizar o WordPress; `nav-menus.e2e.ts` — num tema clássico escrito pela fixture: reordenar em níveis, acrescentar um link, dar a localização (e conferir no site), renomear e remover; `file-editor.e2e.ts` — um comentário posto e tirado da folha de estilo de um tema que não está em uso, conferido no disco; `post-editor.e2e.ts` — `post-new.php` chegando no editor, um post escrito, salvo como rascunho e publicado (conferido por WP-CLI), o link nativo de um post sem blocos, e um post com blocos que fica no editor do WordPress.
- **Integração:** a matriz de cobertura acima; `tests/integration/site-settings.php` compara o esquema com a lista de opções que o `wp-admin/options.php` grava em cada tela (o núcleo ganhar ou perder uma opção faz o teste falhar) e exercita a gravação e a rota; `tests/integration/terms.php` exercita a rota de termos numa taxonomia sem REST (criar, renomear, paginar, excluir, permissões); `tests/integration/revisions.php` restaura uma revisão e recusa a de outro post; `tests/integration/user-account.php` envia o link de redefinição (sem e-mail sair do site) e confere quem pode; `tests/integration/themes.php` lista, ativa outro tema, liga e desliga a atualização automática e confere as recusas, sem instalar nem excluir nada; `tests/integration/privacy-requests.php` abre, lista, reenvia, conclui e exclui pedidos, sem e-mail sair do site; `tests/integration/updates.php` planta atualizações nos transients, confere a lista e as recusas, sem atualizar nada; `tests/integration/file-editor.php` lista, lê, tenta sair da pasta de quatro jeitos (todos recusados) e regrava um arquivo com o conteúdo que já tinha.
