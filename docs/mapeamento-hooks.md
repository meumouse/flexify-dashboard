# Mapeamento de ganchos visuais do WordPress e do WooCommerce

O que os outros plugins penduram nas telas nativas do wp-admin, tela por tela, e o que acontece com isso nas telas em Vue. É o levantamento que antecede a camada de compatibilidade: diz **o que existe**, **o que já é atendido** e **como cada gancho pode ser atendido** sem quebrar as regras do [AGENTS.md](../AGENTS.md).

- **Base do levantamento:** WordPress 7.1.5, WooCommerce 11.3.1 e WooCommerce Subscriptions, lidos do código instalado no site local. São 848 chamadas de gancho em `wp-admin/`, 699 no admin do WooCommerce e 1.183 no Subscriptions; aqui ficam as que **desenham ou alimentam tela**. Gancho de ciclo de vida (`activated_plugin`, `deleted_user`, `woocommerce_analytics_update_*`) fica de fora: ele não insere nada na tela e continua disparando como sempre.
- **Coluna "Hoje":** conferida no código de `admin/src` em 05/12/2026. Um gancho marcado como não atendido é um gancho que o PHP do painel não dispara nem consulta.
- **O que já saiu daqui:** as peças 1 e 2 da seção 8 — ações em massa e colunas de terceiros nas listas (`Rest\ListExtensions`, descrita em [wordpress.md](wordpress.md#o-que-outros-plugins-acrescentam-às-listas)). O resto continua levantamento; a seção 8 propõe a ordem.

---

## 1. O problema, em uma frase

Os ganchos visuais do WordPress e do WooCommerce são, quase todos, **`do_action` no meio de um template PHP**: o plugin dá `echo` de HTML naquele ponto e, quando há formulário, lê `$_POST` na gravação. As telas em Vue não renderizam esse template e gravam pela API REST, onde `$_POST` está vazio. Por isso o gancho "não aparece" — e não basta dispará-lo: é preciso decidir, gancho a gancho, o que fazer com o que ele imprime.

Três restrições do projeto decidem o desenho:

1. **Não se lê dado do DOM nem se move markup do WordPress para dentro da interface** (AGENTS.md, seção 1). Limpar HTML que veio de uma resposta JSON antes de desenhá-lo é permitido — é o que as colunas de pedidos fazem.
2. **Muitos ganchos só são registrados com `is_admin()`**, então não cabem em rota REST: quem responde é uma página do admin que devolve JSON e nada em volta.
3. **Na troca de tela sem recarga** a página de destino roda no servidor dentro de um buffer descartado (`Pages\ScreenContext`). Os JSON chegam; o que o plugin enfileirou em `admin_enqueue_scripts` ou imprimiu em `admin_head` / `admin_footer` **para aquela tela** não chega ao navegador.

---

## 2. As cinco formas de atender um gancho

Todo gancho do mapa cai numa destas. As quatro primeiras já existem no código; a tabela diz onde.

| | Estratégia | Quando serve | O plugin precisa mudar? | Já usada em |
|---|---|---|---|---|
| **D** | **Dado.** O filtro devolve um array (colunas, ações, abas, opções). Aplica-se no servidor e manda-se o resultado em JSON; o kit desenha. | Filtros de dados | Não | `plugin_action_links`, `post_row_actions`, `woocommerce_order_actions`, `woocommerce_settings_tabs_array`, `site_status_tests` |
| **F** | **Fragmento.** O gancho ecoa HTML **de leitura** (uma célula, um bloco de informação). Dispara-se dentro de `ob_start()` numa requisição do admin, reduz-se com `wp_kses` a formatação, links e imagens, e o resultado viaja em JSON para um espaço reservado da tela. | Actions que só mostram | Não | Colunas da lista de posts (`Rest\PostsTables`) e de pedidos (`Rest\ListExtensions`), abas de ajuda |
| **C** | **Campos descritos.** O gancho ecoa **campos de formulário** e outro gancho grava de `$_POST`. O markup não é aproveitável (o script que o liga não está na tela). A extensão descreve os campos como dados e o painel desenha e grava. | Actions que editam | Sim, um filtro | `flexify-dashboard/woocommerce/product-data-panels`, `…/order-panels` |
| **N** | **Tela nativa.** Detecta-se que há algo pendurado (`has_action`, globais do Settings API) e avisa-se, com um link para a tela clássica (`&fd_classic=1`). | Último recurso, ou enquanto C não existe | Não | Perfil do usuário, termos, *Ferramentas*, *Configurações* do site, metaboxes do produto |
| **P** | **Passa direto.** O gancho é da requisição do admin e continua disparando sozinho, porque toda tela nossa ainda é um endereço real do wp-admin. | Ciclo da página | Não | `admin_menu`, `admin_init`, `current_screen`, `load-*`, `admin_enqueue_scripts` |

Há uma sexta família que **nenhuma** das cinco cobre: os pontos de extensão em JavaScript do app React do WooCommerce (`@wordpress/hooks` e SlotFill). Estão na seção 5.

**Legenda da coluna "Hoje":** ✅ atendido · ◐ só detectado, com link para a tela nativa · ✗ não atendido · ↷ passa direto.

---

## 3. WordPress

### 3.1 Moldura de todas as telas

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `admin_menu`, `_admin_menu`, `menu_order`, `custom_menu_order`, `add_menu_classes`, `parent_file`, `submenu_file` | action/filtro | Itens e ordem do menu | ✅ lido de `$menu`/`$submenu` | D |
| `admin_bar_menu`, `wp_before_admin_bar_render` | action | Nós da barra superior | ✅ `Rest\AdminBar` | D |
| `admin_notices`, `all_admin_notices`, `network_admin_notices`, `user_admin_notices` | action | Avisos | ✅ `Rest\WpNotices` | F |
| `WP_Screen::add_help_tab()`, `set_help_sidebar()` | registro | Abas de ajuda | ✅ `ModernScreen` | F |
| `admin_init`, `current_screen`, `load-{página}`, `admin_action_{ação}`, `admin_post_{ação}`, `wp_ajax_{ação}` | action | Preparo e ações da página | ↷ | P |
| `admin_enqueue_scripts`, `admin_print_styles(-{tela})`, `admin_print_scripts(-{tela})`, `admin_head(-{tela})`, `admin_footer(-{tela})`, `admin_print_footer_scripts(-{tela})` | action | CSS, JS e markup solto (modais, templates) | ↷ na carga de página · ✗ na troca sem recarga | P; ver risco 3 da seção 6 |
| `admin_body_class`, `admin_title` | filtro | Classes do `body`, título do documento | ✅ `ScreenContext` | D |
| `in_admin_header` | action | Faixa acima do conteúdo (o WooCommerce põe o cabeçalho dele ali) | ✗ descartado no buffer | F, se algum plugin de fato precisar |
| `in_admin_footer`, `admin_footer_text`, `update_footer` | action/filtro | Rodapé | ✗ descartado no buffer | D para os dois filtros |
| `screen_settings`, `screen_options_show_screen`, `screen_layout_columns`, `add_screen_option()`, `set-screen-option`, `set_screen_option_{opção}` | filtro/registro | *Opções de tela* | ✗ (cada lista tem o próprio seletor de colunas) | D para itens por página; o resto não se aplica |
| `default_hidden_columns`, `hidden_columns`, `manage_{tela}_columns`, `manage_{tela}_sortable_columns`, `list_table_primary_column` | filtro | Colunas de qualquer lista | varia por tela, abaixo | D |
| `views_{tela}`, `bulk_actions-{tela}`, `handle_bulk_actions-{tela}` | filtro | Abas de situação e ações em massa de qualquer lista | varia por tela, abaixo | D + execução no servidor |
| `heartbeat_received`, `heartbeat_send`, `heartbeat_tick`, `wp_refresh_nonces` | filtro | Dados periódicos (trava de edição, nonces) | ↷ quando o `heartbeat` está na página | P |

### 3.2 Lista de posts, páginas e tipos personalizados (`edit.php` → `modules/posts`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_posts_columns`, `manage_pages_columns`, `manage_{tipo}_posts_columns`, `manage_edit-{tipo}_columns`, `manage_taxonomies_for_{tipo}_columns` | filtro | Colunas | ✅ | D |
| `manage_posts_custom_column`, `manage_pages_custom_column`, `manage_{tipo}_posts_custom_column` | action | Conteúdo da célula | ✅ | F |
| `manage_{tipo}_posts_column_classes`, `…_column_cell_classes` | filtro | Classes de coluna | ✅ `Tables\ColumnClassesListTable` | D |
| `post_row_actions`, `page_row_actions`, `{tipo}_row_actions` | filtro | Ações da linha | ✅ | D |
| `views_edit-{tipo}` | filtro | Abas de situação | ✅ | D |
| `bulk_actions-edit-{tipo}` | filtro | Ações em massa extras | ✅ | D |
| `handle_bulk_actions-edit-{tipo}` | filtro | Execução da ação em massa | ✅ `Rest\ListExtensions`, sem a mensagem do plugin | Rota que dispara o filtro com os ids e devolve a mensagem |
| `bulk_post_updated_messages`, `post_updated_messages` | filtro | Texto do aviso depois da ação | ✗ | D |
| `restrict_manage_posts`, `manage_posts_extra_tablenav` | action | Filtros extras acima da tabela (`<select>` com script) | ✗ | C: descrever o filtro (`id`, rótulo, opções); o valor vai na query como o plugin já espera |
| `disable_months_dropdown`, `months_dropdown_results`, `disable_categories_dropdown`, `disable_formats_dropdown` | filtro | Filtros nativos | ✗ | D |
| `display_post_states`, `post_states_html` | filtro | Selos ao lado do título ("Página inicial", "Elementor") | ✅ `display_post_states` (posts e produtos) · ✗ `post_states_html` | D |
| `post_date_column_status`, `post_date_column_time` | filtro | Texto da coluna de data | ✗ | D |
| `quick_edit_custom_box`, `bulk_edit_custom_box`, `quick_edit_show_taxonomy`, `quick_edit_enabled_for_post_type`, `quick_edit_statuses`, `add_inline_data` | action/filtro | Campos da edição rápida e em massa | ✗ | C para os campos; D para os filtros |
| `edit_posts_per_page`, `edit_{tipo}_per_page` | filtro | Itens por página | ✗ | D |
| `wp_list_table_show_post_checkbox` | filtro | Linha selecionável | ✗ | D |

### 3.3 Editor de post (`post.php`, `post-new.php`)

**Continua nativo** (editor de blocos ou clássico), exceto produto com o editor Vue ligado (seção 4.2). Tudo abaixo funciona como sempre e está listado só para constar: `add_meta_boxes`, `add_meta_boxes_{tipo}`, `do_meta_boxes`, `edit_form_top`, `edit_form_after_title`, `edit_form_after_editor`, `edit_form_advanced`, `edit_page_form`, `dbx_post_advanced`, `dbx_post_sidebar`, `post_submitbox_start`, `post_submitbox_misc_actions`, `post_submitbox_minor_actions`, `page_attributes_misc_attributes`, `page_attributes_meta_box_template`, `post_edit_form_tag`, `enter_title_here`, `admin_post_thumbnail_html`, `media_buttons`, `replace_editor`, `enqueue_block_editor_assets`, `block_editor_meta_box_hidden_fields`, `filter_block_editor_meta_boxes`, `postbox_classes_{tela}_{box}`, `default_hidden_meta_boxes`, `hidden_meta_boxes`.

Se um dia o editor for refeito, é o maior bloco de compatibilidade do admin: **metabox é estratégia C ou N, nunca F**.

### 3.4 Taxonomias (`edit-tags.php`, `term.php` → `modules/taxonomies`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_edit-{tax}_columns`, `manage_edit-{tax}_sortable_columns` | filtro | Colunas | ✅ colunas · ✗ ordenação | D |
| `manage_{tax}_custom_column` | filtro (devolve string) | Conteúdo da célula | ✅ | F — é filtro, nem precisa de buffer |
| `{tax}_row_actions`, `tag_row_actions` | filtro | Ações da linha | ✅ os links | D |
| `{tax}_add_form_fields`, `add_tag_form_fields`, `{tax}_add_form`, `add_tag_form`, `{tax}_pre_add_form`, `{tax}_term_new_form_tag` | action | Campos do formulário de novo termo | ◐ | C |
| `{tax}_edit_form_fields`, `edit_tag_form_fields`, `edit_category_form_fields`, `{tax}_edit_form`, `{tax}_term_edit_form_top`, `{tax}_pre_edit_form`, `{tax}_term_edit_form_tag` | action | Campos do formulário de edição | ✅ pelo descritor `flexify-dashboard/fields/term` · ◐ sem descritor | C |
| `created_{tax}`, `edited_{tax}`, `create_term`, `edit_term` | action | Gravação dos campos (leem `$_POST`) | ↷ dispara, mas com `$_POST` vazio | Vem junto do C: a rota grava a meta; ou `register_term_meta( show_in_rest )` |
| `after-{tax}-table` | action | Bloco abaixo da tabela | ✗ | F |
| `taxonomy_parent_dropdown_args`, `term_updated_messages`, `editable_slug` | filtro | Lista de pais, mensagens | ✗ | D |
| `views_edit-{tax}`, `bulk_actions-edit-{tax}`, `handle_bulk_actions-edit-{tax}` | filtro | Abas e ações em massa | ✅ ações em massa · ✗ abas | D |

O WooCommerce usa exatamente estes ganchos para miniatura e tipo de exibição da categoria de produto, e os plugins de marca/atributo também.

### 3.5 Usuários (`users.php`, `user-edit.php`, `profile.php`, `user-new.php` → `modules/users`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_users_columns`, `manage_users_sortable_columns` | filtro | Colunas da lista | ✅ colunas · ✗ ordenação | D |
| `manage_users_custom_column` | filtro (devolve string) | Conteúdo da célula | ✅ | F |
| `user_row_actions` | filtro | Ações da linha | ✅ os links | D |
| `views_users`, `bulk_actions-users`, `handle_bulk_actions-users` | filtro | Abas por função, ações em massa | ✅ ações em massa · ✗ abas | D |
| `restrict_manage_users`, `manage_users_extra_tablenav` | action | Filtros extras | ✗ | C |
| `users_list_table_query_args` | filtro | Consulta da lista | ✗ (a lista usa `wp/v2/users`) | Aplicar o filtro na rota própria, ou aceitar a diferença |
| `get_role_list`, `editable_roles` | filtro | Funções mostradas e atribuíveis | ✅ `editable_roles` | D |
| `user_contactmethods` | filtro | Campos de contato extras | ✅ | D → campo de texto por método |
| `show_user_profile`, `edit_user_profile` | action | Seções de campos no perfil | ◐ | C |
| `personal_options`, `profile_personal_options` | action | Campos em *Opções pessoais* | ◐ | C |
| `personal_options_update`, `edit_user_profile_update`, `user_profile_update_errors` | action | Gravação e validação (leem `$_POST`) | ✗ não disparados pela rota | Vêm junto do C |
| `user_new_form`, `user_new_form_tag` | action | Campos no *Adicionar usuário* | ✗ | C |
| `admin_color_scheme_picker`, `additional_capabilities_display`, `show_password_fields`, `user_{campo}_label`, `user_profile_picture_description`, `wp_create_application_password_form` | action/filtro | Partes do formulário nativo | ✗ | D para os filtros; os demais não se aplicam ao desenho novo |
| `delete_user_form`, `users_have_additional_content`, `post_types_to_delete_with_user` | action/filtro | Diálogo de exclusão | ✗ | D |
| `woocommerce_customer_meta_fields` | filtro | Seções de endereço do cliente no perfil | ✅ os campos além dos de endereço | D — é um array de seções e campos |

`woocommerce_customer_meta_fields` merece atenção: é **dado puro**, é o que o *Brazilian Market on WooCommerce* usa para CPF/CNPJ no perfil, e o cartão de endereços já desenha campos a partir de um esquema.

### 3.6 Mídia (`upload.php` → `modules/media`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_media_columns`, `manage_upload_sortable_columns`, `manage_taxonomies_for_attachment_columns` | filtro | Colunas | ✗ | D |
| `manage_media_custom_column` | action | Conteúdo da célula | ✗ | F |
| `media_row_actions` | filtro | Ações do item | ✗ — a tela é uma grade sem menu de linha; o servidor já responde (`list=media`) | D |
| `views_upload`, `bulk_actions-upload`, `handle_bulk_actions-upload` | filtro | Abas e ações em massa | ✅ ações em massa · ✗ abas | D |
| `restrict_manage_posts` (com `attachment`) | action | Filtros extras | ✗ | C |
| `attachment_fields_to_edit` | filtro | Campos extras no detalhe (array com `label`, `input`, `html`, `helps`) | ✅ `text` e `textarea` · ✗ `html` | D quando `input` é `text`/`textarea`; N quando é `html` |
| `attachment_fields_to_save` | filtro | Gravação desses campos | ✗ | Vem junto do anterior |
| `wp_prepare_attachment_for_js`, `rest_prepare_attachment` | filtro | Dados do anexo | ✅ o segundo, pela `wp/v2/media` | D |
| `media_meta`, `display_media_states`, `media_submitbox_misc_sections`, `attachment_submitbox_misc_actions` | filtro/action | Linhas de metadados, selos | ✗ | D / F |
| `upload_mimes`, `wp_handle_upload_prefilter`, `upload_post_params`, `plupload_init` | filtro | Regras de envio | ↷ os dois primeiros valem na rota | P |
| `pre-upload-ui`, `post-upload-ui`, `pre-plupload-upload-ui`, `post-plupload-upload-ui` | action | Markup em volta do envio nativo | ✗ | Não se aplica |

### 3.7 Comentários (`edit-comments.php` → `modules/comments`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_edit-comments_columns`, `manage_edit-comments_sortable_columns` | filtro | Colunas | ✅ colunas · ✗ ordenação | D |
| `manage_comments_custom_column` | action | Conteúdo da célula | ✅ | F |
| `comment_row_actions` | filtro | Ações da linha | ✅ os links | D |
| `views_edit-comments`, `bulk_actions-edit-comments`, `handle_bulk_actions-edit-comments` | filtro | Abas e ações em massa | ✅ ações em massa · ✗ abas | D |
| `restrict_manage_comments`, `manage_comments_nav` | action | Filtros extras | ✗ | C |
| `comments_list_table_query_args`, `comments_per_page` | filtro | Consulta | ✗ | D |
| `add_meta_boxes_comment`, `edit_comment_misc_actions` | action/filtro | Boxes na edição do comentário | ✗ | C / N |

As avaliações de produto do WooCommerce penduram nota e produto nestes ganchos.

### 3.8 Painel (`index.php` → `modules/dashboard`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `wp_dashboard_setup` + `wp_add_dashboard_widget()`, `wp_dashboard_widgets` | action/registro | Widgets clássicos de outros plugins | ✅ como cartão de leitura na categoria *Visão geral* · ✗ o formulário de configuração do widget | F com ressalva: listar os widgets registrados e desenhar cada um como cartão `html`, sem o formulário de configuração |
| `dashboard_glance_items`, `rightnow_end`, `activity_box_end` | filtro/action | Linhas no *Agora* e em *Atividade* | ✗ | D para o filtro; F para as actions |
| `welcome_panel` | action | Painel de boas-vindas | ✗ | Não se aplica |
| `woocommerce_after_dashboard_status_widget`, `woocommerce_dashboard_status_widget_reports` | action/filtro | Linhas no widget de status da loja | ✗ | D |
| `flexify_dashboard/widgets`, `flexify-dashboard/dashboard/cards/register` (JS) | filtro | Widgets do painel novo | ✅ [dashboard-card-api.md](dashboard-card-api.md) | — |

### 3.9 Plugins, temas e atualizações

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `plugin_action_links`, `plugin_action_links_{arquivo}`, `network_admin_plugin_action_links` | filtro | Links do plugin ("Configurações") | ✅ | D |
| `plugin_row_meta` | filtro | Links da segunda linha ("Docs", "Suporte") | ✅ | D |
| `all_plugins`, `plugins_api`, `plugins_api_result` | filtro | Lista e catálogo | ✅ `plugins_api` | D |
| `after_plugin_row`, `after_plugin_row_{arquivo}`, `after_plugin_row_meta` | action | Linha extra sob o plugin (licença vencida, aviso de atualização) | ✅ `after_plugin_row` e `after_plugin_row_{arquivo}` · ✗ `after_plugin_row_meta` | F |
| `in_plugin_update_message-{arquivo}`, `in_theme_update_message-{tema}` | action | Texto dentro do aviso de atualização | ✅ plugins · ✗ temas | F |
| `manage_plugins_columns`, `manage_plugins_custom_column`, `plugin_auto_update_setting_html` | filtro/action | Colunas | ✗ | D + F |
| `views_plugins`, `bulk_actions-plugins`, `handle_bulk_actions-plugins`, `plugins_list`, `show_advanced_plugins` | filtro | Abas, ações em massa, grupos | ✗ | D |
| `install_plugins_tabs`, `install_plugins_{aba}`, `plugin_install_description`, `install_plugin_complete_actions` | filtro/action | Abas e blocos do instalador | ✗ | D / N |
| `wp_prepare_themes_for_js`, `theme_action_links`, `theme_install_actions`, `theme_auto_update_setting_template`, `install_themes_tabs` | filtro | Dados e ações dos temas | ✗ | D |
| `core_upgrade_preamble`, `after_core_auto_updates_settings`, `update-core-custom_{ação}` | action | Blocos na tela de atualizações | ✅ `core_upgrade_preamble` · ✗ os demais | F |
| `update_bulk_plugins_complete_actions`, `update_bulk_theme_complete_actions` | filtro | Links depois de atualizar | ✗ | D |

### 3.10 Configurações do site (`options-*.php` → `modules/site-settings`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `add_settings_section()`, `add_settings_field()`, `register_setting()` | registro | Seções e campos de outros plugins nas páginas do núcleo | ◐ títulos listados, link para a tela nativa (`SiteSettingsPage::get_plugin_fields`) | C. O callback ecoa o controle; só `register_setting` com `show_in_rest` e tipo conhecido dá para desenhar sem o plugin mudar |
| `allowed_options`, `option_page_capability_{página}` | filtro | Opções graváveis e permissão | ↷ | P |
| `date_formats`, `time_formats`, `default_role_dropdown_excluded_roles`, `avatar_defaults`, `default_avatar_select`, `thread_comments_depth_max`, `enable_post_by_email_configuration`, `enable_update_services_configuration` | filtro | Opções dos campos do núcleo | ✅ os quatro últimos · ✗ os demais | D |
| `blog_privacy_selector` | action | Opções extras de visibilidade | ✗ | F |
| `wp_add_privacy_policy_content()` | registro | Texto sugerido da política | a conferir no guia de privacidade | D |

### 3.11 Ferramentas, importar, exportar, saúde e privacidade

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `tool_box` | action | Cartões em *Ferramentas* | ✅ o texto · ◐ o que tem formulário | F para o texto; ação com formulário é N |
| `register_importer()` | registro | Importadores | ✅ | D |
| `import_filters`, `export_filters`, `export_args`, `export_wp` | action/filtro | Opções extras de importação/exportação | ✗ | C |
| `site_status_tests`, `site_status_test_result`, `debug_information` | filtro | Testes e informações de saúde | ✅ | D |
| `site_health_navigation_tabs`, `site_health_tab_content` | filtro/action | Aba própria na saúde do site | ✅ as abas, como links para a tela nativa | D + F |
| `wp_privacy_personal_data_exporters`, `wp_privacy_personal_data_erasers` | filtro | Exportadores e apagadores | ✅ | D |
| `manage_{tela}_custom_column` das listas de pedidos de privacidade | action | Células | ✗ | F |

### 3.12 Menus (`nav-menus.php` → `modules/nav-menus`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `add_meta_box()` na tela `nav-menus`, `nav_menu_meta_box_object` | registro/filtro | Fontes de itens (o WooCommerce põe os *endpoints* da conta) | ✗ | D: `woocommerce_custom_nav_menu_items` é dado; as demais, C |
| `wp_nav_menu_item_custom_fields`, `wp_edit_nav_menu_walker` | action/filtro | Campos extras em cada item (ícone, visibilidade por função) | ✅ pelo descritor `flexify-dashboard/fields/nav-menu-item` · ✗ sem descritor | C |
| `wp_update_nav_menu_item`, `wp_update_nav_menu` | action | Gravação desses campos (leem `$_POST`) | ↷ com `$_POST` vazio | Vem junto do C |
| `after_menu_locations_table`, `wp_nav_locations_listed_per_menu` | action/filtro | Aba de localizações | ✗ | F / D |

---

## 4. WooCommerce

### 4.1 Lista de produtos (`edit.php?post_type=product` → `modules/woocommerce/products`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `manage_edit-product_columns`, `manage_product_posts_columns`, `manage_edit-product_sortable_columns` | filtro | Colunas | ✅ colunas · ✗ ordenação | D — o mesmo que a lista de pedidos já faz |
| `manage_product_posts_custom_column` | action | Conteúdo da célula | ✅ | F |
| `post_row_actions` (produto) | filtro | Ações da linha ("Duplicar" vem daqui) | ✅ os links que não são do núcleo | D |
| `views_edit-product`, `bulk_actions-edit-product`, `handle_bulk_actions-edit-product` | filtro | Abas e ações em massa | ✅ ações em massa · ✗ abas | D |
| `woocommerce_product_filters`, `woocommerce_products_admin_list_table_filters`, `restrict_manage_posts` | filtro/action | Filtros acima da tabela | ✗ | D para o segundo (array de filtros); C para os outros |
| `woocommerce_admin_stock_html`, `woocommerce_admin_product_term_list` | filtro | Texto de estoque e de categorias | ✗ | D |
| `woocommerce_product_quick_edit_start`, `…_quick_edit_end`, `woocommerce_product_bulk_edit_start`, `…_bulk_edit_end`, `woocommerce_product_bulk_and_quick_edit` | action | Campos na edição rápida e em massa | ✅ na edição rápida, pelo descritor `flexify-dashboard/fields/product-quick-edit` · ✗ em massa e sem descritor | C |
| `woocommerce_product_quick_edit_save`, `woocommerce_product_bulk_edit_save` | action | Gravação (leem `$_REQUEST`) | ✗ de propósito: o descritor grava | Vem junto do C |
| `woocommerce_product_export_row`, `woocommerce_product_export_column_names`, `woocommerce_product_export_product_column_{coluna}`, `woocommerce_csv_product_import_mapping_options`, `woocommerce_csv_product_import_mapped_columns` | action/filtro | Colunas do exportador e do importador | ↷ as telas de importar/exportar seguem nativas nas ações | P |

### 4.2 Editor de produto (`modules/woocommerce/products/editor`, desligado por padrão)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `product_type_selector`, `product_type_options` | filtro | Tipos de produto e caixas *Virtual* / *Baixável* | ✅ tipos via `wc_get_product_types()` · ✗ `product_type_options` | D |
| `woocommerce_product_data_tabs` | filtro | Abas de *Dados do produto* | ✅ | D |
| `woocommerce_product_data_panels`, `woocommerce_product_write_panel_tabs` | action | Conteúdo da aba | ✅ pelo descritor `flexify-dashboard/woocommerce/product-data-panels` | C |
| `woocommerce_product_options_general_product_data`, `…_pricing`, `…_external`, `…_downloads`, `…_tax` | action | Campos dentro da aba *Geral* | ◐ painel sem aba própria no mesmo descritor | C |
| `woocommerce_product_options_sku`, `…_global_unique_id`, `…_stock`, `…_stock_fields`, `…_stock_status`, `…_sold_individually`, `…_inventory_product_data` | action | Campos em *Inventário* | ◐ idem | C |
| `woocommerce_product_options_dimensions`, `…_shipping`, `…_shipping_product_data` | action | Campos em *Entrega* | ◐ idem | C |
| `woocommerce_product_options_related`, `…_attributes`, `…_advanced`, `…_reviews` | action | Campos em *Vinculados*, *Atributos*, *Avançado* | ◐ idem | C |
| `woocommerce_variation_options`, `…_options_pricing`, `…_options_inventory`, `…_options_dimensions`, `…_options_tax`, `…_options_download`, `woocommerce_product_after_variable_attributes`, `woocommerce_variation_header`, `woocommerce_variation_after_upload_image` | action | Campos por variação | ✅ pelo descritor `flexify-dashboard/fields/variation` · ✗ sem descritor | C, com o escopo "variação" no descritor |
| `woocommerce_variable_product_before_variations`, `woocommerce_variable_product_bulk_edit_actions` | action | Bloco e ações em massa das variações | ✗ | F / D |
| `woocommerce_after_product_attribute_settings`, `woocommerce_product_option_terms`, `woocommerce_admin_after_product_gallery_item` | action | Extras em atributo e galeria | ✗ | C |
| `woocommerce_process_product_meta`, `woocommerce_process_product_meta_{tipo}`, `woocommerce_save_product_variation`, `woocommerce_admin_process_product_object`, `woocommerce_admin_process_variation_object` | action | Gravação (leem `$_POST`) | ✗ de propósito — com `$_POST` vazio apagariam o que não encontram | `save_callback` do descritor |
| `add_meta_boxes` no tipo `product` | registro | Metaboxes na lateral e abaixo | ◐ `ProductsPage::remember_extension_meta_boxes` avisa | C / N |
| `woocommerce_product_stock_status_options`, `woocommerce_product_visibility_options`, `woocommerce_product_short_description_editor_settings` | filtro | Opções dos campos do núcleo | a conferir no editor | D |
| `woocommerce_rest_prepare_product_object`, `woocommerce_rest_pre_insert_product_object`, `woocommerce_rest_insert_product_object` | filtro/action | Leitura e gravação pela `wc/v3` | ↷ | P — o caminho que a extensão deve preferir |

### 4.3 Cupons, atributos, categorias, avaliações

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_coupon_data_tabs`, `woocommerce_coupon_discount_types` | filtro | Abas e tipos de cupom | ✅ tipos via `wc_get_coupon_types()` | D |
| `woocommerce_coupon_options`, `…_usage_restriction`, `…_usage_limit`, `woocommerce_coupon_data_panels`, `woocommerce_coupon_options_save` | action | Campos do cupom e gravação | ✅ pelo descritor `flexify-dashboard/fields/coupon` · ✗ sem descritor | C |
| `manage_edit-shop_coupon_columns`, `manage_shop_coupon_posts_custom_column` | filtro/action | Colunas de cupons | ✗ | D + F |
| `woocommerce_before_add_attribute_fields`, `woocommerce_after_add_attribute_fields`, `…_edit_attribute_fields`, `woocommerce_admin_attribute_types`, `woocommerce_attribute_taxonomy_row_actions` | action/filtro | Campos e tipos de atributo | ✗ | D para os filtros; C para os campos |
| `product_cat_add_form_fields`, `product_cat_edit_form_fields`, `manage_edit-product_cat_columns`, `manage_product_cat_custom_column` (e os de `product_tag`, `product_brand`, `pa_*`) | action/filtro | Campos e colunas dos termos | ✅ colunas · ✅ campos pelo descritor `flexify-dashboard/fields/term` · ◐ sem descritor | Igual à seção 3.4 |
| `woocommerce_product_reviews_table_columns`, `woocommerce_product_reviews_table_column_{coluna}`, `comment_row_actions` | filtro/action | Colunas e ações das avaliações | ✗ | D + F |

### 4.4 Lista de pedidos (`page=wc-orders` → `modules/woocommerce/orders`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_shop_order_list_table_columns`, `manage_woocommerce_page_wc-orders_columns`, `manage_edit-shop_order_columns` | filtro | Colunas | ✅ | D |
| `woocommerce_shop_order_list_table_custom_column`, `manage_woocommerce_page_wc-orders_custom_column`, `manage_shop_order_posts_custom_column` | action | Conteúdo da célula | ✅ `Rest\ListExtensions` | F |
| `woocommerce_shop_order_list_table_sortable_columns`, `manage_woocommerce_page_wc-orders_sortable_columns` | filtro | Colunas ordenáveis | ✗ | D |
| `wc_order_statuses`, `woocommerce_register_shop_order_post_statuses` | filtro | Status personalizados | ✅ | D |
| `bulk_actions-woocommerce_page_wc-orders`, `bulk_actions-edit-shop_order` | filtro | Ações em massa extras | ✅ | D |
| `handle_bulk_actions-woocommerce_page_wc-orders`, `handle_bulk_actions-edit-shop_order`, `woocommerce_bulk_action_ids` | filtro | Execução | ✅ sem a mensagem do plugin | Rota que dispara o filtro e devolve a mensagem |
| `woocommerce_admin_order_actions`, `woocommerce_admin_order_actions_start`, `…_end` | filtro/action | Botões de ação na linha | ✅ o filtro, no menu da linha · ✗ as actions | D para o filtro (`url`, `name`, `action`) |
| `woocommerce_order_list_table_restrict_manage_orders`, `woocommerce_order_list_table_extra_tablenav`, `restrict_manage_posts` | action | Filtros extras | ✗ | C |
| `woocommerce_shop_order_list_table_prepare_items_query_args`, `woocommerce_order_list_table_prepare_items_query_args`, `woocommerce_shop_order_list_table_request`, `woocommerce_hpos_admin_search_filters`, `woocommerce_shop_order_search_fields`, `woocommerce_order_table_search_query_meta_keys` | filtro | Consulta e campos de busca | ✗ (a lista usa `wc/v3/orders`) | Receber o valor do filtro descrito e repassar; `woocommerce_rest_shop_order_object_query` já é respeitado |
| `woocommerce_before_shop_order_list_table_view_links`, `views_woocommerce_page_wc-orders` | filtro | Abas de status | ✗ | D |
| `woocommerce_admin_order_buyer_name`, `woocommerce_admin_order_date_format` | filtro | Nome do comprador, formato de data | ✗ | D |
| `woocommerce_admin_order_preview_get_order_details`, `woocommerce_admin_order_preview_line_items`, `woocommerce_admin_order_preview_actions`, `woocommerce_admin_order_preview_start`, `…_end` | filtro/action | Pré-visualização rápida | ✗ | D; F para as duas actions |

### 4.5 Detalhe do pedido (`#/order/:id`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_order_actions`, `woocommerce_order_action_{ação}` | filtro/action | Menu *Ações do pedido* | ✅ | D |
| `add_meta_boxes` na tela do pedido | registro | Boxes de extensões (nota fiscal, rastreio) | ✅ pelo descritor `flexify-dashboard/woocommerce/order-panels` · ✗ sem descritor | C; F como reserva para box só de leitura |
| `woocommerce_admin_order_data_after_order_details` | action | Bloco sob os dados gerais | ✅ | F |
| `woocommerce_admin_order_data_after_billing_address`, `…_after_shipping_address` | action | Bloco sob cada endereço (CPF, número, bairro) | ✅ | F |
| `woocommerce_admin_order_data_after_payment_info`, `woocommerce_admin_order_data_header_right` | action | Linha de pagamento, canto do cabeçalho | ✅ | F |
| `woocommerce_admin_billing_fields`, `woocommerce_admin_shipping_fields` | filtro | Campos editáveis de endereço no pedido | ✅ | D — array de campos, cai direto no formulário de endereço |
| `woocommerce_admin_order_item_headers`, `woocommerce_admin_order_item_values` | action | Coluna extra na tabela de itens | ✗ | F |
| `woocommerce_before_order_itemmeta`, `woocommerce_after_order_itemmeta`, `woocommerce_after_order_fee_item_name`, `woocommerce_after_order_refund_item_name` | action | Bloco junto de cada item | ✅ item, frete e taxa · ✗ o do reembolso | F |
| `woocommerce_order_item_get_formatted_meta_data`, `woocommerce_hidden_order_itemmeta`, `woocommerce_order_item_display_meta_key`, `…_display_meta_value` | filtro | Meta visível do item | ✅ via `get_formatted_meta_data()` | D |
| `woocommerce_admin_order_item_thumbnail`, `woocommerce_order_item_name`, `woocommerce_admin_html_order_item_class` | filtro | Miniatura e nome do item | ✗ | D |
| `woocommerce_admin_order_items_after_line_items`, `…_after_fees`, `…_after_shipping`, `…_after_refunds` | action | Linhas entre os grupos de itens | ✅ | F |
| `woocommerce_admin_order_totals_after_discount`, `…_after_shipping`, `…_after_tax`, `…_after_total`, `…_after_refunded` | action | Linhas nos totais (juros de parcelamento, por exemplo) | ✅ | F |
| `woocommerce_order_item_add_action_buttons`, `woocommerce_order_item_add_line_buttons` | action | Botões sob os itens | ✗ | C — botão é ação, não leitura |
| `woocommerce_order_actions_start`, `woocommerce_order_actions_end` | action | Extras no box de ações | ✅ | F |
| `woocommerce_process_shop_order_meta`, `woocommerce_before_save_order_items`, `woocommerce_saved_order_items` | action | Gravação pela tela nativa (leem `$_POST`) | ✗ de propósito | Vem junto do C |
| `woocommerce_order_note_class`, `woocommerce_admin_download_permissions_title`, `wc_order_payment_card_info`, `woocommerce_found_customer_details` | filtro | Notas, downloads, cartão, dados do cliente buscado | ✗ | D |
| `woocommerce_rest_prepare_shop_order_object`, `woocommerce_rest_pre_insert_shop_order_object` | filtro | Leitura e gravação pela `wc/v3` | ↷ | P |
| `flexify-dashboard/woocommerce/order-context`, `…/order-custom-fields`, `flexify-dashboard/orders/detail/sidebar` (JS) | filtro | Pontos de extensão próprios | ✅ | — |

### 4.6 Configurações da loja (`page=wc-settings` → `modules/woocommerce/settings`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_get_settings_pages`, `woocommerce_settings_tabs_array` | filtro | Abas | ✅ | D |
| `woocommerce_get_sections_{aba}`, `woocommerce_get_settings_{aba}`, `woocommerce_{aba}_settings` e os filtros por seção (`woocommerce_general_settings`, `woocommerce_inventory_settings`…) | filtro | Seções e campos | ✅ pelo `LegacySettingsPageAdapter` | D |
| `woocommerce_admin_field_{tipo}` | action | Campo de tipo próprio, desenhado pelo plugin | ◐ nome do campo e link para a tela clássica; `registerSettingsControl()` para desenhar | C |
| `woocommerce_settings_{aba}`, `woocommerce_sections_{aba}`, `woocommerce_settings_tabs_{aba}`, `woocommerce_before_settings_{aba}`, `woocommerce_after_settings_{aba}`, `woocommerce_settings_{id-da-seção}` (`_before`, `_end`, `_after`) | action | Aba ou bloco desenhado à mão | ◐ `flexify-dashboard/woocommerce/settings-native` | F para bloco informativo; N para aba inteira |
| `woocommerce_update_options_{aba}`, `woocommerce_update_options`, `woocommerce_settings_save_{aba}`, `woocommerce_update_option`, `woocommerce_admin_settings_sanitize_option(_{nome})` | action/filtro | Gravação | ✅ salva pelo mesmo caminho do formulário nativo | P |
| `woocommerce_payment_gateways`, `woocommerce_settings_api_form_fields_{id}`, `woocommerce_update_options_payment_gateways_{id}` | filtro/action | Gateways e os campos de cada um | ✅ via `WC()->payment_gateways` | D |
| `woocommerce_shipping_methods`, `woocommerce_shipping_instance_form_fields_{id}`, `woocommerce_shipping_zone_before_methods_table`, `…_after_methods_table`, `woocommerce_shipping_classes_column_{coluna}` | filtro/action | Métodos de entrega, campos da instância, extras nas zonas | ✅ os métodos · ✗ as actions | D + F |
| `woocommerce_email_classes`, `woocommerce_email_settings`, `woocommerce_email_setting_column_{coluna}` | filtro/action | E-mails e colunas da lista de e-mails | ✅ os dois primeiros | D + F |
| `WC_Settings_API::generate_{tipo}_html()` | método | Campo de tipo próprio num gateway ou método de entrega | a conferir caso a caso | C |
| `woocommerce_settings_features`, `woocommerce_register_feature_definitions` | filtro/action | Recursos em *Avançado → Recursos* | ✅ vêm no esquema | D |
| `woocommerce_admin_key_fields`, `woocommerce_webhook_options` | action | Campos em chave de API e webhook | ✗ | C |

### 4.7 Status, início, clientes e relatórios

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_admin_status_tabs`, `woocommerce_admin_status_content_{aba}` | filtro/action | Abas extras em *Status* | ✅ as abas, como links para a tela nativa | D + F |
| `woocommerce_system_status_report`, `woocommerce_system_status_environment_rows`, `woocommerce_rest_prepare_system_status` | action/filtro | Seções do relatório do sistema | ✅ a action · ↷ o último, pela `wc/v3/system_status` · ✗ `…_environment_rows` | F |
| `woocommerce_debug_tools` | filtro | Ferramentas | ↷ pela `wc/v3/system_status/tools` | P |
| `woocommerce_admin_reports`, `woocommerce_reports_charts`, `wc_reports_tabs` | filtro/action | Relatórios legados | ✗ — `wc-reports` responde com o Analytics | N |
| `woocommerce_analytics_report_menu_items`, `woocommerce_marketing_menu_items`, `woocommerce_navigation_*` | filtro | Itens de menu do Analytics e Marketing | ✅ pelo menu | D |
| `woocommerce_analytics_{relatório}_query_args`, `…_select_query`, `woocommerce_analytics_clauses_{tipo}_{contexto}`, `woocommerce_rest_prepare_report_{relatório}`, `woocommerce_rest_reports_column_types` | filtro | Dados dos relatórios | ↷ valem na `wc-analytics`, de onde a tela lê | P |
| `woocommerce_admin_shared_settings`, `woocommerce_admin_preload_settings`, `woocommerce_admin_preload_options`, `woocommerce_component_settings_preload_endpoints` | filtro | Dados que o app React recebe na página | ✗ — o app sai da fila nas telas nossas | D, se alguma tela precisar |
| `woocommerce_admin_get_user_data_fields` | filtro | Preferências por usuário | ✗ | D |

### 4.8 Assinaturas (`modules/woocommerce/subscriptions`)

| Gancho | Tipo | O que insere | Hoje | Como atender |
|---|---|---|---|---|
| `woocommerce_order_actions` (assinatura), `woocommerce_subscription_payment_meta`, `wcs_gateway_status_payment_changed`, `woocommerce_admin_changed_subscription_to_{status}` | filtro/action | Ações, meta de pagamento, troca de status | ✅ | D |
| `manage_edit-shop_subscription_columns`, `woocommerce_shop_subscription_list_table_columns`, `…_custom_column`, `woocommerce_subscription_list_table_column_content` | filtro/action | Colunas da lista | ✅ | D + F — a mesma peça da lista de pedidos |
| `bulk_actions-woocommerce_page_wc-orders--shop_subscription`, `woocommerce_subscription_bulk_actions`, `handle_bulk_actions-…` | filtro | Ações em massa | ✅ | D |
| `woocommerce_subscription_list_table_actions`, `views_woocommerce_page_wc-orders--shop_subscription` | filtro | Ações da linha, abas | ✅ as ações da linha · ✗ as abas | D |
| `wcs_related_orders_meta_box_rows`, `wcs_admin_subscription_related_orders_to_display` | action/filtro | Pedidos relacionados | a conferir | D |
| `woocommerce_subscriptions_admin_recurring_payment_information`, `woocommerce_admin_order_data_after_*` na assinatura | action | Blocos no detalhe | ✅ os `woocommerce_admin_order_data_after_*` e os de itens e totais · ✗ o primeiro | F |
| `woocommerce_subscription_settings` e os `woocommerce_admin_field_*` do plugin | filtro/action | Aba de configurações | ✅ motor de esquema, com as exceções em [woocommerce.md](woocommerce.md) | D |

---

## 5. Pontos de extensão em JavaScript do WooCommerce

O app React do WooCommerce (`wc-admin-app`) **sai da fila** nas telas que o painel assume (`WooAdminScreen`), junto com tudo o que depende dele. O que as extensões registram nele por `@wordpress/hooks` não tem onde rodar:

| Filtro ou slot | O que insere |
|---|---|
| `woocommerce_admin_reports_list`, `woocommerce_admin_report_table`, `woocommerce_admin_report_currency`, `woocommerce_admin_persisted_queries` | Relatórios novos, colunas e linhas das tabelas |
| `woocommerce_admin_{relatório}_report_charts`, `…_report_filters`, `…_report_advanced_filters` (orders, revenue, products, categories, coupons, taxes, downloads, stock, customers, variations) | Gráficos e filtros de cada relatório |
| `woocommerce_admin_dashboard_charts_filter`, `woocommerce_admin_dashboard_filters`, `woocommerce_admin_homepage_default_stats`, `woocommerce_admin_homescreen_quicklinks` | Início e visão geral |
| `woocommerce_admin_analytics_settings` | Configurações do Analytics |
| `woocommerce_admin_onboarding_task_list`, slots `woocommerce_onboarding_task_*` | Lista de tarefas |
| Slots `woocommerce_payment_gateway_setup_*`, `woocommerce_payment_gateway_configure_*` | Assistente de gateways |
| Slot `__EXPERIMENTAL__WcAdminOrderAttributionSlots` | Atribuição do pedido |
| `woocommerce_navigation_menu_items`, `woocommerce_admin_embedded_layout_components` | Navegação e cabeçalho |

Componente React não é reaproveitável num app Vue. O caminho compatível é **o lado do dado**: os filtros PHP da `wc-analytics` (`woocommerce_analytics_*`, seção 4.7) continuam valendo, e uma extensão que queira coluna ou filtro num relatório nosso usa um filtro próprio do painel. As páginas que a extensão registra com `wc_admin_register_page()` não são tocadas: abrem com o app do WooCommerce, como a extensão as desenhou.

---

## 6. Riscos que valem para qualquer implementação

1. **HTML capturado não traz comportamento.** Um fragmento com botão, campo ou `onclick` chega sem o script que o liga. É por isso que F só serve para leitura e reduz o markup com `wp_kses`; o que edita é C.
2. **Disparar o gancho de gravação é pior que não disparar.** `woocommerce_process_product_meta`, `personal_options_update`, `edited_{tax}` e parentes leem `$_POST`; numa requisição REST ele está vazio e o handler grava vazio por cima do valor. A rota grava pelo descritor (ou `save_callback`) e **não** dispara o gancho nativo.
3. **Troca de tela sem recarga não entrega os assets da página.** CSS e JS que um plugin enfileira só para uma tela não chegam quando se entra nela pela casca. Qualquer estratégia que dependa do script do plugin (inclusive cartão `html` de widget clássico) precisa de carga completa, ou de a resposta do `ScreenContext` passar a listar os assets enfileirados.
4. **Ganchos por linha custam por linha.** Coluna, ação e selo são disparados para cada item; a lista de pedidos resolve pedindo as células depois que a lista chega, com os ids da página. O mesmo desenho vale para as demais.
5. **Saída inesperada quebra o JSON.** Plugin que ecoa aviso ou `var_dump` no meio de um filtro: `ob_start()` em volta de toda chamada de gancho de terceiro (AGENTS.md, seção 1).
6. **Nomes que mudam com o armazenamento.** Pedidos têm três gerações de nomes (posts, HPOS por tela, HPOS por tipo). Os três são disparados hoje nas colunas; o mesmo cuidado vale para ações em massa e filtros.

---

## 7. O que os plugins instalados no site usam

Leitura dos `add_action` / `add_filter` dos plugins ativos no site local. Serve para priorizar pelo uso real, não pela lista.

| Plugin | Ganchos visuais que registra | Situação |
|---|---|---|
| Bling ERP | Colunas de pedidos (os quatro nomes) ✅ · `bulk_actions-*` e `handle_bulk_actions-*` de pedidos ✅ · aba e painel de produto ✅ (descritor) · `woocommerce_product_after_variable_attributes` ✗ (✅ pelo descritor `fields/variation`) · `add_meta_boxes` ✗/✅ | O campo por variação pede o descritor |
| Brazilian Market on WooCommerce | `woocommerce_admin_billing_fields`, `woocommerce_admin_shipping_fields` ✅ · `woocommerce_admin_order_data_after_billing_address` ✅ · `woocommerce_customer_meta_fields` ✅ | Atendido sem mudar o plugin |
| Custom Order Status | `wc_order_statuses` ✅ · `bulk_actions-*` de pedidos ✅ · `woocommerce_admin_order_actions` ✅ · `woocommerce_admin_order_totals_after_total` ✅ · `show_user_profile` ◐ · `wp_nav_menu_item_custom_fields` ✗ (✅ pelo descritor) · `admin_footer_text` ✗ | Falta o que edita sem descritor |
| Custom Installments (e Pro) | Aba e painel de produto ✅ · `manage_product_posts_custom_column` ✅ · `woocommerce_product_quick_edit_end`, `…_bulk_edit_end` e os `_save` ✗ · `woocommerce_product_after_variable_attributes` ✗ (os dois ✅ pelos descritores `fields/product-quick-edit` e `fields/variation`) | Edição rápida e variação pedem o descritor |
| WooCommerce Subscriptions | `woocommerce_order_list_table_restrict_manage_orders` ✗ · `woocommerce_admin_order_data_after_order_details`, `…_after_billing_address` ✅ · `woocommerce_order_item_add_action_buttons` ✗ · `manage_users_columns` ✅ · `woocommerce_admin_status_tabs` ✅ (link) · `woocommerce_system_status_report` ✅ · `woocommerce_coupon_options` ✗ · `product_type_selector`, `woocommerce_product_options_*` (tratados à mão em `Integrations\WooCommerce\Subscription*`) | O que é de assinatura já tem tela; o resto são os mesmos buracos dos demais |
| Query Monitor, Safe SVG | `admin_bar_menu`, `admin_notices`, `upload_mimes`, `plugin_row_meta` | ✅ |

---

## 8. Proposta de ordem de trabalho

Do que mais aparece nos plugins reais para o que menos aparece. Cada item é uma peça reaproveitada por várias telas, não uma correção por gancho.

| # | Peça | Cobre | Estratégia |
|---|---|---|---|
| 1 ✅ | **Ações em massa de terceiros** (feito, menos a lista de plugins, que é uma grade sem seleção): listar por `bulk_actions-{tela}` e executar por `handle_bulk_actions-{tela}` numa página do admin que devolve JSON | Pedidos, assinaturas, produtos, posts, usuários, comentários, mídia, termos, plugins | D |
| 2 ✅ | **Colunas de terceiros em toda lista** (feito, menos avaliações e mídia, que não são tabelas): `Rest\ListExtensions` (colunas + células por ids, `wp_kses`, colunas ocultáveis) | Produtos, cupons, assinaturas, usuários, mídia, comentários, termos, avaliações | D + F |
| 3 ✅ | **Espaços de fragmento no detalhe do pedido** (`Rest\ScreenFragments`, `useFragments`, `ExtensionFragment`): um ponto por gancho `woocommerce_admin_order_data_after_*`, `…_totals_after_*`, `…_items_after_*` e itemmeta | Pedido e assinatura | F |
| 4 ✅ | **Filtros de dado baratos** (campos em `Rest\ObjectFields`; links de linha e selos em `Rest\ListExtensions`): `woocommerce_admin_billing_fields` / `…_shipping_fields`, `woocommerce_customer_meta_fields`, `woocommerce_admin_order_actions`, `display_post_states`, `user_contactmethods`, `{tax}_row_actions`, `user_row_actions`, `comment_row_actions`, `media_row_actions` | Pedido, usuário, listas | D |
| 5 ✅ | **Descritor de campos único** (`flexify-dashboard/fields/{escopo}`; feito, menos o filtro de lista `restrict_manage_*` e a edição em massa): o formato de `product-data-panels` levado a variação, edição rápida, cupom, termo, usuário, item de menu e filtro de lista (`restrict_manage_*`) | Tudo o que é C | C |
| 6 ✅ | **Linhas e blocos soltos** (as abas de terceiros viram links para a tela nativa): `after_plugin_row`, `in_plugin_update_message`, `tool_box`, `core_upgrade_preamble`, `woocommerce_system_status_report`, abas de *Status* e de *Saúde do site* | Plugins, ferramentas, atualizações, status | F |
| 7 ✅ | **Widgets clássicos do painel** como cartões de leitura | Dashboard | F, com a ressalva do risco 3 |
| 8 ✅ | **Pontos de extensão próprios para relatórios** (`flexify-dashboard/woocommerce/analytics-reports` em PHP, `flexify-dashboard/analytics/report` em JS) | Analytics | Filtro novo, PHP e JS |

**Regra para os nomes novos.** Ponto de extensão do painel segue o que já existe: filtro PHP `flexify-dashboard/<área>/<região>` e, no navegador, `window.flexifyDashboard.addFilter( 'flexify-dashboard/<tela>/<região>' )`. Onde há gancho nativo que resolve (estratégias D e F), **não se cria nome novo**: a extensão continua usando o do WordPress ou do WooCommerce, que é o objetivo.

**Como provar que funciona.** Um plugin de teste, carregado só no e2e, que pendura um valor reconhecível em cada gancho marcado como atendido; o spec abre a tela nas três larguras e procura o valor. Sem isso o mapa volta a ser uma lista que ninguém confere. É o mu-plugin que `fixtures.php order-extras on` escreve, conferido por `e2e/woocommerce-order-extras.e2e.ts`.

**O que ficou de fora, de propósito.** Filtros de lista de terceiros (`restrict_manage_*`), além do descritor `order_filters` dos pedidos; colunas das avaliações e da mídia e ações em massa dos plugins (telas sem tabela ou sem seleção); o aviso que o plugin mostra depois da ação em massa; abas (`views_*`) de terceiros; campos na edição em massa de produtos; o formulário de configuração dos widgets clássicos. Cada um continua alcançável pela tela clássica (`&fd_classic=1`).
