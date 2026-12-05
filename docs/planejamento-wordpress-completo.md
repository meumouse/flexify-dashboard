# Plano: gestão completa do WordPress no Flexify Dashboard

> **Situação:** em execução desde 02/12/2026, com as recomendações da seção 6 aprovadas. O andamento de cada fase está na seção 8.
> **Objetivo:** gerir o site inteiro pelo painel Vue — configurações, taxonomias, aparência, usuários, ferramentas, privacidade e atualizações — sem abrir as telas nativas do WordPress para o dia a dia, e sem quebrar os plugins que penduram coisas nelas.
> **Base analisada:** WordPress **7.1.5** (`wp-admin/menu.php`, `wp-admin/*.php`, `wp-includes/rest-api/endpoints`) e a `release/2.1.0` do Flexify.

Este plano segue o [AGENTS.md](../AGENTS.md) e repete o método do [plano do WooCommerce](planejamento-woocommerce-completo.md): API First, nada lido do DOM, controles só do kit, a URL nativa é tomada e `fd_classic=1` sempre devolve a tela original, e2e em três larguras.

---

## 1. O que já existe

| Menu do WordPress | Tela nativa | Situação | Onde | Liga por |
|---|---|---|---|---|
| Painel | `index.php` | ✅ Vue | `modules/dashboard` | `use_custom_dashboard` (ligado) |
| Posts, Páginas, tipos próprios | `edit.php` | ✅ lista, edição rápida e em massa, calendário | `modules/posts` | `use_classic_post_tables` (desligado = moderno) |
| Mídia | `upload.php`, `media-new.php` | ✅ biblioteca, detalhes, editor de imagem, envio | `modules/media` | `use_modern_media_page` (**desligado**) |
| Comentários | `edit-comments.php` | ✅ lista, moderação, resposta | `modules/comments` | `use_modern_comments_page` (**desligado**) |
| Plugins | `plugins.php`, `plugin-install.php` | ✅ cartões, WordPress.org, envio de .zip, atualização | `modules/plugins` | `use_modern_plugin_page` (**desligado**) |
| Usuários | `users.php`, `user-edit.php` | ✅ lista, edição, sessões, criação em modal | `modules/users` | `use_modern_users_page` (**desligado**) |
| — (do plugin) | funções, menu do admin, avisos, atividade, banco, login, configurações do plugin | ✅ | `modules/roles`, `menus`, `notices`, `activity`, `database`, `login`, `settings` | — |

**O que falta, em uma frase:** tudo o que está em *Configurações*, *Aparência*, *Ferramentas* e *Atualizações*, mais as taxonomias, o perfil do próprio usuário, as senhas de aplicativo e a paridade fina das telas que já existem.

Três achados da análise que entram na Fase 0:

- **A base `ModernScreen` mora em `Pages\WooCommerce`** e depende da integração da loja. As telas do núcleo (`CustomUsersPage`, `CustomMediaPage`…) fazem a tomada cada uma do seu jeito, e **`fd_classic=1` só existe nas telas da loja**.
- **O motor de formulário por esquema mora em `modules/woocommerce/settings`** (`SchemaView`, `SettingsField`, `fields/registry.ts`). O WooCommerce é opcional; as configurações do WordPress não podem importar dali.
- **`use_modern_post_editor` existe nos padrões e não é lido por tela nenhuma** (só `Default_Options`, `GlobalOptions`, `Collaboration`). Código morto a confirmar — avisado aqui, não apagado.

---

## 2. Inventário do WordPress 7.1.5

### 2.1 Telas nativas que faltam

| Menu | Tela | Como é feita | Fonte de dados para nós |
|---|---|---|---|
| Posts → Categorias, Tags, taxonomias próprias | `edit-tags.php`, `term.php` | PHP (`WP_Terms_List_Table`) | `wp/v2/{rest_base}` quando a taxonomia tem `show_in_rest`; rota nossa quando não tem |
| Posts → editor | `post.php`, `post-new.php` | Gutenberg (React) ou editor clássico | **fica nativo** (decisão WP2) |
| Posts → revisões | `revision.php` | PHP + Backbone | `wp/v2/{tipo}/{id}/revisions` |
| Aparência → Temas | `themes.php`, `theme-install.php` | PHP + Backbone | `wp/v2/themes` é **só leitura**; ativar, instalar, excluir e atualizar **sem rota** |
| Aparência → Editor, Padrões | `site-editor.php` | Gutenberg | fica nativo (WP3) |
| Aparência → Fontes | `font-library.php` (novo na 7.0) | React do Gutenberg | fica nativo (WP3) |
| Aparência → Personalizar, Cabeçalho, Fundo | `customize.php` | Customizer | fica nativo (WP3) |
| Aparência → Menus | `nav-menus.php` (só temas clássicos) | PHP + jQuery | `wp/v2/menus`, `menu-items`, `menu-locations` — CRUD completo |
| Aparência → Widgets | `widgets.php` (só temas clássicos) | Gutenberg | `wp/v2/sidebars`, `widgets`, `widget-types`; fica nativo (WP3) |
| Aparência / Plugins → Editor de arquivos | `theme-editor.php`, `plugin-editor.php` | PHP + CodeMirror | **sem rota** (WP4) |
| Usuários → Adicionar | `user-new.php` | PHP | `wp/v2/users` (o modal já usa) |
| Usuários → Perfil | `profile.php` | PHP | `wp/v2/users/me`; a tomada está comentada em `CustomUsersPage` |
| Usuários → senhas de aplicativo | seção de `profile.php` / `user-edit.php` | PHP + JS | `wp/v2/users/{id}/application-passwords` |
| Ferramentas → Disponíveis | `tools.php` | PHP | estático + `tool_box` (HTML de plugins) |
| Ferramentas → Importar | `import.php` | PHP; cada importador é uma tela própria | lista de `wp_get_popular_importers()`; **sem rota** |
| Ferramentas → Exportar | `export.php` | PHP (`export_wp()`) | **sem rota**; o download aceita os filtros na URL |
| Ferramentas → Saúde do site | `site-health.php`, aba Informações | PHP + JS | `wp-site-health/v1/tests/*` só para os testes assíncronos; testes diretos e `WP_Debug_Data` **sem rota** |
| Ferramentas → Exportar / Apagar dados pessoais | `export-personal-data.php`, `erase-personal-data.php` | PHP (`WP_Privacy_Requests_Table`) + admin-ajax | pedidos são posts `user_request`; **sem rota**. O processamento por página já é JSON em `admin-ajax` |
| Configurações → Geral, Escrita, Leitura, Discussão, Mídia, Links permanentes, Privacidade | `options-*.php` | PHP escrito à mão, gravado por `options.php` | `wp/v2/settings` cobre **cerca de 20 opções**; o resto **sem rota** (seção 2.2) |
| Configurações → Conectores | `options-connectors.php` (novo na 7.0) | React do núcleo (cliente de IA) | ~~fica nativo (WP3)~~ — substituída em 03/12/2026, a pedido; ver "Conectores" na seção 8 |
| Painel → Atualizações | `update-core.php` | PHP | **sem rota**; plugins e temas têm ações JSON em `admin-ajax` (`update-plugin`, `update-theme`) |
| Links | `link-manager.php` | PHP; desligado por padrão desde a 3.5 | fica nativo (WP8) |
| Rede (multisite) | `network/*`, `my-sites.php` | PHP | fora deste plano (WP6) |
| Sobre, Créditos, Privacidade, Contribua | `about.php`… | estáticas | ficam nativas |

### 2.2 Configurações: o que o núcleo dá e o que não dá

O WooCommerce tinha um adaptador público que transformava qualquer aba em esquema. **O WordPress não tem nada parecido**: cada `options-*.php` é HTML escrito à mão, e `wp/v2/settings` só publica o que foi registrado com `show_in_rest`:

`blogname`, `blogdescription`, `siteurl`, `admin_email`, `timezone_string`, `date_format`, `time_format`, `start_of_week`, `WPLANG`, `use_smilies`, `default_category`, `default_post_format`, `posts_per_page`, `show_on_front`, `page_on_front`, `page_for_posts`, `default_ping_status`, `default_comment_status`, `site_logo`, `site_icon`.

Ficam de fora, entre outras: endereço do site (`home`), cadastro aberto e função padrão, toda a moderação de comentários (aninhamento, paginação, fila, palavras bloqueadas, avatares), tamanhos de imagem e pasta de envios, estrutura de links permanentes e bases de categoria e tag, visibilidade para buscadores, publicação por e-mail, serviços de atualização e página da política de privacidade.

Além disso, várias opções têm **efeito colateral** que um `update_option` simples não cobre:

| Opção | O que a tela nativa faz além de gravar |
|---|---|
| `siteurl`, `home` | bloqueadas quando `WP_SITEURL` / `WP_HOME` estão definidas; valor errado tranca o admin |
| `admin_email` | não troca na hora: grava `new_admin_email` e manda e-mail de confirmação |
| `WPLANG` | baixa o pacote de idioma antes (`wp_download_language_pack`) |
| `permalink_structure` e bases | regrava regras, tenta escrever o `.htaccess` e mostra o trecho quando não consegue |
| `wp_page_for_privacy_policy` | pode criar a página a partir do modelo |
| `default_role`, `users_can_register` | só fazem sentido fora do multisite |

Consequência: o esquema das telas do núcleo é **declarado por nós**, numa classe PHP, e os casos acima têm tratamento próprio (decisão WP1).

### 2.3 O que os plugins penduram nas telas do núcleo

É o equivalente aos "campos HTML de extensões" do plano da loja, e aparece em quatro lugares:

| Gancho | Onde | O que entrega |
|---|---|---|
| `add_settings_field()` / `add_settings_section()` em `general`, `reading`, `media`… | Configurações | callback que **ecoa HTML** |
| `{taxonomia}_add_form_fields`, `{taxonomia}_edit_form_fields` | Taxonomias | HTML |
| `show_user_profile`, `edit_user_profile`, `personal_options` | Perfil | HTML |
| `manage_edit-{taxonomia}_columns`, `manage_users_columns` | Listas | nome da coluna como dado, célula como HTML |
| `tool_box`, `site_status_tests`, `debug_information` | Ferramentas, Saúde | HTML (o primeiro) e dado (os outros dois) |

Regra única, a mesma do plano da loja: **o que chega como dado é desenhado; o que só existe como HTML ecoado vira um aviso "N campos adicionados por plugins são editados na tela clássica"**, com link `fd_classic=1`. A contagem e os títulos vêm de `$wp_settings_fields` e de `has_action()`, impressos em JSON na página — esses registros só existem numa requisição do admin (AGENTS.md, "o que não cabe em rota"). Nunca se perde um campo por falta de componente.

---

## 3. Arquitetura

### 3.1 Como as telas entram

| Entrada nova | Toma | Hash |
|---|---|---|
| `entries/site-settings.ts` | `options-general.php`, `-writing`, `-reading`, `-discussion`, `-media`, `-permalink`, `-privacy` | `#/general`, `#/permalinks`… |
| `entries/taxonomies.ts` | `edit-tags.php`, `term.php` | `#/`, `#/term/12` (a taxonomia vem de `?taxonomy=`) |
| `entries/themes.ts` | `themes.php`, `theme-install.php` | `#/`, `#/theme/slug`, `#/add` |
| `entries/nav-menus.ts` | `nav-menus.php` | `#/menu/3`, `#/locations` |
| `entries/tools.ts` | `tools.php`, `import.php`, `export.php` | `#/`, `#/import`, `#/export` |
| `entries/site-health.ts` | `site-health.php` | `#/status`, `#/info` |
| `entries/privacy.ts` | `export-personal-data.php`, `erase-personal-data.php` | `#/export`, `#/erase` |
| `entries/updates.ts` | `update-core.php` | `#/` |
| `entries/file-editor.ts` (WP4) | `theme-editor.php`, `plugin-editor.php` | `#/theme/slug/arquivo` |
| `entries/users.ts` (existente) | + `profile.php`, `user-new.php` | `#/me`, `#/new` |

A URL com `?page=` (página de plugin dentro de *Configurações* ou *Ferramentas*) **nunca é tomada**: continua sendo o conteúdo nativo dentro da casca.

### 3.2 Motor de configurações do site

```
PHP                                        Vue
───                                        ───
Options\SiteSettingsSchema                 modules/site-settings
  grupos e campos declarados por tela  ─▶    SchemaView + registro de controles (o mesmo da loja,
  + valor atual, travas (constantes),        movido para um lugar neutro na Fase 0)
    escolhas (páginas, funções, fusos)
Rest\SiteSettings  GET/POST {tela}     ◀──   useUnsavedChanges, erros 422 por campo
  sanitize_option() + update_option()
  + tratadores dos casos da seção 2.2
JSON impresso na página                ─▶    aviso de campos de plugins (seção 2.3)
```

- **Leitura e gravação por rota REST nossa** (`flexify-dashboard/v1/site-settings/{tela}`): as opções do núcleo não dependem de `is_admin()`, então aqui a rota responde inteira. Só a lista de campos de plugins vem impressa na página.
- **Gravação sempre por `sanitize_option()`**, a mesma função que `options.php` usa, e só para opções da lista permitida daquela tela (`allowed_options`). Opção fora da lista é recusada.
- **Tipos novos no registro**, por registro e não por `if`: seletor de página, seletor de fuso, formato de data com prévia, estrutura de link permanente com as etiquetas (`%postname%`…), tamanhos de imagem (largura × altura × cortar), lista de avatares.

### 3.3 Onde o código mora

```
app/src/modules/
  settings-schema/   SettingsField e fields/ — saem de woocommerce/settings (Fase 0)
  site-settings/     telas de Configurações
  taxonomies/
  themes/
  nav-menus/
  tools/             disponíveis, importar, exportar
  site-health/
  privacy/
  updates/
  file-editor/       (WP4)
  users/             (existe — recebe perfil, senhas de aplicativo, "adicionar")
  posts/             (existe — recebe revisões e a paridade da Fase 4)
app/src/shared/wp/   regras puras: etiquetas de link permanente, árvore de termos, formatos de data
admin/src/Pages/ModernScreen.php     base genérica; a da loja passa a estendê-la
admin/src/Pages/*Page.php            tomada de cada tela
admin/src/Options/SiteSettingsSchema.php
admin/src/Rest/Site*.php, Themes*.php, Updates.php, Privacy*.php, Terms.php
```

### 3.4 Rotas que precisaremos criar

Todas em `flexify-dashboard/v1`, com `permission_callback` na capacidade que a tela nativa exige, argumentos sanitizados e paginação nos cabeçalhos.

| Rota | Capacidade | Fase |
|---|---|---|
| `site-settings/{tela}` GET, POST | `manage_options` (`manage_privacy_options` na de privacidade) | 1–2 |
| `site-settings/languages` (instalados e disponíveis), `site-settings/permalinks/htaccess` | `manage_options`, `install_languages` | 1–2 |
| `terms/{taxonomia}` — só para taxonomia **sem** `show_in_rest` | `manage_terms` da taxonomia | 3 |
| `themes/{slug}/activate`, `delete`, `update`, `auto-update`; `themes/install`, `themes/install-repo/{slug}`; `themes/repository` | `switch_themes`, `install_themes`, `delete_themes`, `update_themes` | 6 |
| `tools/export` (contagens e filtros), `tools/importers` | `export`, `import` | 8 |
| `site-health/tests` (diretos), `site-health/info` | `view_site_health_checks` | 9 |
| `privacy/requests` GET, POST, DELETE; `…/{id}/resend`, `…/{id}/complete` | `export_others_personal_data`, `erase_others_personal_data` | 10 |
| `updates` GET; `updates/core`, `updates/translations` POST; `updates/auto-core` | `update_core`, `update_plugins`, `update_themes`, `update_languages` | 11 |
| `files/{tipo}/{slug}` GET (árvore, conteúdo), PUT | `edit_themes`, `edit_plugins` | 12 |
| `screen-meta` — abas de ajuda da tela, impressas em JSON na página | a da tela | 0 |

Usadas direto do núcleo, sem rota nossa: `wp/v2/categories`, `tags` e taxonomias com REST; `wp/v2/themes` (leitura); `wp/v2/menus`, `menu-items`, `menu-locations`; `wp/v2/users/me`, `application-passwords`; `wp/v2/{tipo}/{id}/revisions`; `wp-site-health/v1/tests/*`; `wp/v2/pages` (seletores).

---

## 4. Fases

Cada fase fecha com: `npm run check`, e2e nas três larguras com axe e sem rolagem horizontal, `php -l`, autoload regenerado, POT e tradução, e **um commit** (sem linha de coautoria).

### Fase 0 — Fundação e auditoria

1. **`Pages\ModernScreen` genérica**, sem dependência da loja; a de `Pages\WooCommerce` passa a estendê-la. As cinco telas do núcleo que já existem migram para ela e ganham `fd_classic=1`.
2. **Link "Abrir a tela clássica"** no `PageHeader` de toda tela tomada, num só lugar.
3. **Motor de esquema para lugar neutro** (`modules/settings-schema`); a loja passa a importar de lá. Nenhuma mudança de comportamento — os e2e de configurações da loja são o critério.
4. **Ajuda da tela como dado:** as abas de `WP_Screen::get_help_tabs()` impressas em JSON e desenhadas num sheet da casca.
5. **Matriz de cobertura** (`tests/integration/wordpress-coverage.php`): percorre `$menu` e `$submenu` do núcleo e exige que cada tela esteja marcada como *tomada*, *nativa por decisão* ou *pendente*. Tela nova numa versão futura do WordPress (como Conectores e Fontes na 7.0) faz o teste falhar em vez de passar despercebida.
6. **Auditoria de paridade** das cinco telas existentes contra a nativa (ações de linha, ações em massa, filtros, colunas de plugins, opções de tela). O resultado vira a lista da Fase 4 e da Fase 5.
7. `docs/wordpress.md` (o par do `docs/woocommerce.md`) e fixtures do e2e para guardar e devolver as opções do site.

**Verifica:** todos os e2e atuais passam; `fd_classic=1` devolve a tela nativa nas cinco; a matriz lista as pendentes deste plano e nada fora dele.

### Fase 1 — Configurações: motor + Geral, Escrita, Leitura

- `SiteSettingsSchema`, `Rest\SiteSettings`, entrada `site-settings`, navegação em abas como na loja.
- **Geral:** título, descrição, ícone do site (`useMediaPicker`), endereços (travados quando há constante, com o motivo), e-mail do administrador com o estado "aguardando confirmação", cadastro e função padrão, idioma (instala o pacote), fuso, formatos de data e hora com prévia, início da semana.
- **Escrita:** categoria e formato padrão, publicação por e-mail, serviços de atualização.
- **Leitura:** página inicial e de posts (com o aviso de páginas iguais), posts por página, itens do feed, resumo ou texto completo, visibilidade para buscadores.
- Aviso de campos de plugins (seção 2.3).

**Verifica:** e2e grava cada tela e confere o valor por WP-CLI; teste de integração PHP compara as opções do esquema com `allowed_options` de cada tela e falha se o núcleo ganhar ou perder uma.

### Fase 2 — Configurações: Discussão, Mídia, Links permanentes, Privacidade

- **Discussão:** padrões de post, regras de comentário, e-mails, fila de moderação, palavras bloqueadas, avatares (mostrar, classificação, padrão com as imagens).
- **Mídia:** tamanhos de miniatura, médio e grande; pastas por mês e ano.
- **Links permanentes:** estruturas prontas, estrutura própria com as etiquetas clicáveis, bases de categoria e tag; depois de gravar, o estado das regras e, quando o `.htaccess` não é gravável, o trecho para copiar. As seções que o WooCommerce acrescenta aqui (bases de produto) seguem a regra da seção 2.3.
- **Privacidade:** escolher ou criar a página da política; guia de textos sugeridos pelos plugins (`WP_Privacy_Policy_Content`, que é dado).

**Verifica:** e2e troca a estrutura e abre um post na URL nova; devolve a estrutura original no fim.

### Fase 3 — Taxonomias

- Uma tela para **toda** taxonomia com interface (`show_ui`): categorias, tags, taxonomias de tipos próprios e de anexos.
- Lista com busca, ordenação, contagem com link para os posts filtrados; hierárquicas em árvore (`shared/wp/termTree.ts`, puro e testado).
- Criar e editar em painel (nome, slug, mãe, descrição), edição rápida, exclusão em massa com `runInSequence`; a categoria padrão não pode ser excluída e diz por quê.
- Colunas de plugins (`manage_edit-{taxonomia}_columns`) pelo mesmo caminho que `PostsTables` usa nos posts; campos de plugins pela regra da seção 2.3.
- As taxonomias da loja continuam nas telas da loja; esta tela não as toma.

**Verifica:** e2e cria, aninha, renomeia e exclui; uma taxonomia registrada pela fixture **sem** `show_in_rest` funciona pela rota nossa.

### Fase 4 — Conteúdo: o que falta

- O que a auditoria da Fase 0 apontar em posts, mídia e comentários (esperado: ações de linha de plugins, filtros de plugins em `restrict_manage_posts`, edição de comentário completa, fixar post, ordem e página-mãe na lista de páginas).
- **Revisões:** linha do tempo com comparação lado a lado e restaurar (`wp/v2/{tipo}/{id}/revisions`), aberta da lista e ligada a partir do editor.
- O editor de posts fica nativo (WP2); a casca em volta dele já existe.

**Verifica:** e2e restaura uma revisão e confere o conteúdo; os itens da auditoria viram casos de teste um a um.

### Fase 5 — Usuários: perfil, senhas de aplicativo, adicionar

- **Perfil próprio** (`profile.php`) na mesma tela de edição, para qualquer função — hoje a tomada está comentada porque a tela foi pensada para quem lista usuários.
- **Opções pessoais:** idioma do usuário, barra de ferramentas no site; esquema de cores do admin não se aplica dentro do painel e é omitido.
- **Senhas de aplicativo:** listar, criar (a senha aparece uma vez), revogar uma ou todas. `authorize-application.php` fica nativa — é um fluxo de consentimento, não uma tela de gestão.
- **`user-new.php`** abre a criação que já existe; no multisite, fora do escopo (WP6).
- Enviar link de redefinição de senha; campos de plugins no perfil pela regra da seção 2.3.

**Verifica:** e2e com um usuário de função *assinante* edita o próprio perfil; cria e revoga uma senha de aplicativo.

### Fase 6 — Aparência: temas

- Grade de temas instalados reaproveitando as peças de `modules/plugins` (cartão, detalhes, envio de .zip, busca no WordPress.org): captura, ativo, tema-pai, atualização disponível, atualização automática, excluir.
- **Ativar** com confirmação; "Personalizar" e "Editar site" levam às telas nativas.
- `Rest\ThemeManager` no molde de `Rest\PluginManager`.
- Tema quebrado (`wp_get_themes( errors )`) aparece numa seção própria com o motivo.

**Verifica:** e2e ativa o Twenty Twenty-Four e devolve o tema original; instalação pelo WordPress.org respondida por stub, como em `plugins.e2e.ts`.

### Fase 7 — Aparência: menus de navegação

- Só existe quando o tema registra menus (temas clássicos); em tema de blocos o item nem aparece, como no núcleo.
- Árvore com arrastar e teclado reaproveitando `modules/menus/menuEdits.ts`; adicionar páginas, posts, termos, links próprios; campos do item (rótulo, título, classes, abrir em nova aba); localizações do tema; "adicionar páginas novas automaticamente".
- Tudo por `wp/v2/menus`, `menu-items`, `menu-locations` — nenhuma rota nossa.
- Widgets, Personalizar, Editor do site, Padrões e Fontes ficam nativos (WP3).

**Verifica:** e2e (com um tema clássico ativado pela fixture) monta um menu de três níveis, atribui à localização e confere no site.

### Fase 8 — Ferramentas: disponíveis, exportar, importar

- **Exportar:** tudo ou por tipo de conteúdo, com autor, categoria, período e status; mostra a contagem antes; o download usa o próprio `export.php?download` com os filtros, sem rota de arquivo.
- **Importar:** lista de importadores com instalar e executar; a execução de cada importador é uma tela do próprio importador e fica nativa.
- **Disponíveis:** conversor de categorias e tags (link), e as caixas de `tool_box` pela regra da seção 2.3.

**Verifica:** e2e exporta os posts da fixture e confere que o arquivo é um WXR com eles.

### Fase 9 — Saúde do site

- **Status:** testes diretos pela rota nossa, assíncronos pelas rotas do núcleo, com progresso; críticos, recomendados e aprovados; cada item com a descrição e a ação.
- **Informações:** as seções de `WP_Debug_Data`, com busca e "copiar relatório" (o texto que o suporte pede).
- Une-se ao cartão `ServerHealthCard` do dashboard, que passa a abrir aqui; o contador do menu vem do mesmo dado.
- Testes de plugins (`site_status_tests`) são dado e são desenhados.

**Verifica:** e2e confere que o número de problemas da tela é o do contador do menu; relatório copiado bate com o de `wp site-health` quando disponível.

### Fase 10 — Privacidade: pedidos de dados pessoais

- Duas listas (exportar, apagar) com filtro por estado; criar pedido com ou sem e-mail de confirmação; reenviar; marcar como concluído; excluir.
- Gerar o arquivo e apagar os dados usam as ações de `admin-ajax` do núcleo, página por página, com barra de progresso (`core/api/ajax.ts`).

**Verifica:** e2e cria um pedido para o usuário da fixture, gera o arquivo e apaga os dados.

### Fase 11 — Atualizações

- Uma tela com núcleo, plugins, temas e traduções: versão atual e nova, compatibilidade, notas da versão.
- Atualizar selecionados em sequência com progresso por item (`runInSequence`), reaproveitando as rotas de plugins que já existem e as de temas da Fase 6.
- Atualização automática do núcleo (todas, só menores e de segurança).
- **Atualizar o núcleo** conforme WP5. Quando o sistema de arquivos pede credenciais (FTP), a tela não tenta: leva à tela clássica.

**Verifica:** e2e com transients de atualização plantados pela fixture e as operações respondidas por stub — nenhuma atualização de verdade no site local.

### Fase 12 — Editores de arquivos (condicional, WP4)

- Árvore de arquivos, `CodeEditor` (já existe em `settings/custom`, carregado por `import()`), aviso antes da primeira edição.
- Gravação por `wp_edit_theme_plugin_file()`, que faz a checagem de erro fatal e desfaz sozinha; respeita `DISALLOW_FILE_EDIT` (a tela e as rotas não existem com a constante).

**Verifica:** e2e grava um comentário num arquivo do tema de teste; um PHP com erro de sintaxe é recusado e o arquivo fica intacto.

### Fase 13 — Encerramento

- Busca global e paleta de comandos conhecem as telas novas; contadores do menu (atualizações, saúde) vêm das rotas.
- Telas nativas por decisão (Editor do site, Personalizar, Widgets, Fontes, Conectores) conferidas dentro da casca nas três larguras.
- Padrões das opções conforme WP7; matriz de cobertura sem nenhuma *pendente*.
- `docs/wordpress.md`, `componentes.md`, changelog, POT e traduções.

---

## 5. Ordem sugerida e tamanho

| Ordem | Fase | Tamanho | Depende de |
|---|---|---|---|
| 1 | 0 — Fundação | M | — |
| 2 | 1 — Configurações I | G | 0 |
| 3 | 2 — Configurações II | M | 1 |
| 4 | 3 — Taxonomias | M | 0 |
| 5 | 5 — Usuários | M | 0 |
| 6 | 4 — Conteúdo | M | 0 (auditoria) |
| 7 | 6 — Temas | M | 0 |
| 8 | 11 — Atualizações | M | 6 |
| 9 | 9 — Saúde do site | M | 0 |
| 10 | 8 — Ferramentas | P | 0 |
| 11 | 10 — Privacidade | P | 0 |
| 12 | 7 — Menus de navegação | M | 0 |
| 13 | 12 — Editores de arquivos | P | WP4 |
| 14 | 13 — Encerramento | P | todas |

Configurações e taxonomias vêm primeiro porque são as telas mais abertas no dia a dia e as que mais destoam da casca hoje. Menus de navegação ficam para o fim porque só existem em temas clássicos.

---

## 6. Decisões

Aprovadas em 02/12/2026 com as recomendações abaixo.

| # | Tema | Recomendação | Alternativa |
|---|---|---|---|
| WP1 | Como gravar as configurações do site | **Rota nossa com esquema declarado** e `sanitize_option()`: uma via só, com os efeitos colaterais da seção 2.2 tratados | Registrar as opções que faltam em `wp/v2/settings` — mais "do núcleo", mas não cobre e-mail, idioma nem links permanentes, e deixa duas vias |
| WP2 | Editor de posts | **Fica o Gutenberg.** Reescrever um editor de blocos não é gestão, é outro produto; plugins de SEO, campos e construtores dependem dele | Editor próprio para tipos simples. **Revisto em 05/12/2026:** posts do blog sem blocos passam a ser escritos no painel (HTML, `RichText`); o Gutenberg continua para posts com blocos, páginas e demais tipos — ver *Editor de posts do blog* em [wordpress.md](wordpress.md) |
| WP3 | Editor do site, Padrões, Personalizar, Widgets, Fontes, Conectores | **Ficam nativos** dentro da casca. São editores, ou React do próprio núcleo que muda a cada versão | Reescrever Conectores e Fontes, que são telas pequenas |
| WP4 | Editores de arquivos de tema e plugin | **Fazer por último**, respeitando `DISALLOW_FILE_EDIT` | Manter nativos; ou não oferecer |
| WP5 | Atualizar o núcleo do WordPress | **Em Vue quando o sistema de arquivos é direto**, com confirmação; tela clássica quando pede credenciais | Sempre na tela clássica |
| WP6 | Multisite (admin da rede, Meus sites) | **Fora deste plano**; plano próprio se houver cliente em rede | Incluir |
| WP7 | Padrão das telas | Telas **novas ligadas por padrão**, como as da loja. As quatro que hoje vêm desligadas (mídia, comentários, usuários, plugins) passam a vir ligadas **só em instalação nova** | Ligar para todos na atualização; ou manter como está |
| WP8 | Gerenciador de links | **Fica nativo** (desligado no núcleo desde a 3.5) | Fazer |

---

## 7. Riscos

| Risco | Mitigação |
|---|---|
| Plugin acrescenta campo por HTML ecoado em configurações, termos ou perfil | Regra da seção 2.3: contagem e títulos impressos na página, aviso com link para a tela clássica |
| Gravar `siteurl`, `home` ou links permanentes errados tranca o site | Campos travados quando há constante; confirmação com o valor antigo e o novo; o e2e devolve o estado original |
| Instalar ou atualizar pede credenciais de FTP | Detectado antes (`get_filesystem_method`); a ação leva à tela clássica em vez de falhar |
| Atualização longa estoura o tempo da requisição | Um item por requisição, em sequência; nunca em paralelo |
| Rotas de arquivo, exportação e dados pessoais expõem conteúdo sensível | Capacidade da tela nativa em cada rota, caminho validado contra a raiz do tema ou plugin, nenhum arquivo servido por URL pública |
| O núcleo ganha telas a cada versão (duas na 7.0) | Matriz de cobertura da Fase 0 falha quando aparece tela sem classificação |
| Mover o motor de esquema quebra as configurações da loja | Fase 0 só move; os e2e da loja são o critério, antes de qualquer tela nova |
| O e2e mexe em opções reais do site Local | Fixture guarda e devolve as opções; uma execução do Playwright por vez |
| Orçamento de bundle (140 kB por tela) | Editor de código e comparação de revisões por `import()` |

---

## 8. Andamento

### Fase 0 — Fundação ✅

- **`Pages\ModernScreen`** genérica; `Pages\WooCommerce\ModernScreen` passou a estendê-la e ficou só com o que é da loja. Painel, posts, mídia, comentários e usuários migraram para ela (cerca de 400 linhas repetidas a menos) e ganharam `fd_classic=1`. Ids de montagem e de script não mudaram.
- **`#fd-screen`**: toda tela substituída imprime o endereço da tela nativa e as abas de ajuda de `WP_Screen`. A casca lê uma vez e põe **Ajuda desta tela** e **Abrir a tela clássica** no menu do usuário — um lugar só, sem tocar em tela nenhuma. A tela de plugins, que fica ao lado da nativa, imprime o bloco apontando para `plugins.php`.
- **Motor de esquema em lugar neutro:** `SettingsField.vue` e `fields/` foram para `modules/settings-schema`; tipos e regras puras para `shared/settings/schema.ts`, com `shared/woo/settings.ts` reexportando e somando o que é da loja. `SchemaView` ficou na loja porque fala com a store dela; a tela do WordPress terá a sua. `safeHtml` foi para `core/html.ts`.
- **Matriz de cobertura** (`tests/integration/wordpress-coverage.php`): classifica os 95 arquivos de `wp-admin` do 7.1.5 — 9 substituídos, 25 nativos por decisão, 26 pendentes, 35 que não são telas. Preferi os arquivos ao `$menu`: montar o menu fora do admin termina em `wp_die( 403 )` (AGENTS.md, seção 1), e o arquivo é o que de fato aparece quando o núcleo ganha uma tela.
- **Auditoria de paridade** em [wordpress.md](wordpress.md): o que falta em posts, mídia, comentários, usuários e plugins, com a fase que resolve.
- **Achado:** criei a classe-base e migrei as telas antes de regenerar o autoload, e o site Local caiu com erro fatal por alguns minutos, derrubando o e2e de outra sessão. A regra já estava no AGENTS.md; passa a ser cumprida no mesmo comando que cria a classe.
- **Testes:** unidade em `shared/wp/screen.test.ts`; e2e em `screen.e2e.ts`; integração na matriz.

### Fase 1 — Configurações: Geral, Escrita, Leitura ✅

- **PHP:** `Options\SiteSettingsSchema` (esquema das três telas e a gravação), `Rest\SiteSettings` (`site-settings/{tela}`, GET e POST), `Pages\SiteSettingsPage` (a tomada).
- **Vue:** `modules/site-settings` — a store, a tela e os ícones das abas; os controles `image` e `preset` entraram no registro de `modules/settings-schema`, e `SettingsField` ganhou `error`.
- **Mudou em relação ao plano:** as abas são **links de página**, não rotas no hash. Os campos que os plugins acrescentam só são conhecidos na requisição do admin de cada tela, e os links que apontam para `options-reading.php` têm de continuar chegando lá; é o mesmo arranjo das configurações da loja.
- **Achados:**
  - `enum` num argumento de rota registrada à mão não valida nada sem `validate_callback`: `site-settings/qualquer-coisa` respondia 200 com um esquema vazio. O teste de integração pegou.
  - `structuredClone` recusa o proxy reativo dos valores; a store copia por JSON, que é o que os valores são.
  - o `wp-admin/options.php` do 7.1.5 grava `wp_notes_notify` em Discussão, opção nova — entra na Fase 2, e é o tipo de coisa que o teste de integração existe para acusar.
- **Pendências:** a opção `use_modern_site_settings` ainda não tem interruptor na tela de configurações do plugin, e as strings novas não estão traduzidas — `Default_Options.php`, `GlobalOptions.php`, `settings-config.js` e `languages/` estavam com mudanças não commitadas de outra sessão.
- **Testes:** unidade (`schema.test.ts`, `site-settings.test.ts`), integração (`site-settings.php`, 26 verificações), e2e (`site-settings.e2e.ts`).

### Fase 2 — Configurações: Discussão, Mídia, Links permanentes, Privacidade ✅

- **PHP:** uma classe por tela em `Options\SiteScreens` (`Discussion`, `Media`, `Permalinks`, `Privacy`); `SiteSettingsSchema` ficou com o que é comum (campo, opções, gravação) e passou a despachar para elas. Rota nova `site-settings/privacy/page`.
- **Vue:** `PrivacyPanel.vue`; `image_choice` no registro (o `RadioGroup` do kit ganhou `image` na opção); `PresetControl` ganhou as etiquetas em botões.
- **Mudou em relação ao plano:** os tamanhos de imagem são campos numéricos agrupados por tamanho, sem controle próprio — três números não pedem um componente.
- **Achados:**
  - `WP_Rewrite::set_category_base( '/topics' )` guarda `topics`: é o núcleo que tira a barra, e a tela nativa grava igual. A expectativa do teste estava errada, não o código;
  - `flush_rewrite_rules()` só escreve o `.htaccess` se `save_mod_rewrite_rules()` existir, e ela é do admin: numa rota REST as regras do banco mudariam e o arquivo não. Isso foi lido no código do núcleo, não observado: o site Local roda em nginx, que não usa `.htaccess`. A classe carrega `misc.php` e `file.php` antes;
  - o guia da política só está completo numa requisição do admin (os plugins registram os textos em `admin_init`); por isso vem impresso na página e a store o preserva quando a rota responde.
- **Testes:** integração em `site-settings.php` (47 verificações); unidade em `site-settings.test.ts`; e2e em `site-settings-more.e2e.ts`.

### Fase 3 — Taxonomias ✅

- **PHP:** `Pages\TaxonomiesPage` (toma `edit-tags.php`, redireciona `term.php`) e `Rest\Terms` (`terms/{taxonomia}`, só usada pelas taxonomias sem `show_in_rest`).
- **Vue:** `modules/taxonomies` (lista, diálogo do termo, rotas no hash) e as regras da árvore em `shared/wp/termTree.ts`.
- **Mudou em relação ao plano:**
  - criar e editar acontecem num **diálogo que é uma rota** (`#/new`, `#/term/12`), não num painel à parte nem numa edição rápida separada — o diálogo já é a edição rápida, e o endereço do termo pode ser compartilhado;
  - as **colunas de plugins não são desenhadas**. O caminho de `PostsTables` são mil linhas e uma página escondida do admin para montar as células; para termos, onde colunas de plugin são raras, a tela nomeia as colunas e leva à tela clássica. Fica anotado como pendência, não como feito.
- **Achado:** `sanitize_title` como `sanitize_callback` de uma rota recebe a requisição como segundo argumento, que a função usa como título de reserva quando o slug vem vazio. Visto na assinatura da função antes de causar problema, não observado; os argumentos da rota usam closures.
- **Testes:** unidade (`termTree.test.ts`, `taxonomies.test.ts`), integração (`terms.php`, 17 verificações), e2e (`taxonomies.e2e.ts`).

### Fase 4 — Conteúdo: o que faltava ✅

- **Revisões:** tela nova na lista de posts, com comparação linha a linha e restauração por `wp_restore_post_revision()` (`Rest\Revisions`).
- **Edição rápida:** fixar no topo, página-mãe e ordem. **Lixeira:** botão de esvaziar.
- **`Pages\ContentRedirects`:** `revision.php` e `comment.php` chegam na tela certa do painel.
- **A auditoria errou em dois itens:** a mídia já tinha "não usados" (mais amplo que "não anexados"), e a tela do comentário já editava autor, texto e estado — só faltava o link nativo chegar nela. Corrigido em [wordpress.md](wordpress.md).
- **Achados:**
  - `wp_get_post_revision()` recebe o argumento **por referência**: passar uma expressão é erro fatal do PHP 8, e com os erros escondidos a rota simplesmente morria. O teste de integração parou no meio sem dizer nada (código de saída 255); foi isso que denunciou;
  - o WordPress guarda uma revisão do que cada gravação **escreveu**, não do que havia antes da primeira: um post criado e alterado duas vezes tem duas revisões, não três. A primeira versão do teste esperava três.
- **E2E sem risco para o site:** esvaziar a lixeira é testado num tipo de post que só existe durante o teste, para nunca apagar a lixeira de verdade.
- **Testes:** unidade (`textDiff.test.ts`), integração (`revisions.php`, 6 verificações), e2e (`content.e2e.ts`).

### Fase 5 — Usuários: perfil, senhas de aplicativo, adicionar ✅

- **PHP:** `CustomUsersPage` toma `profile.php` e redireciona `user-new.php`; imprime `#fd-users-page-data` (se é o perfil, os idiomas, se há senhas de aplicativo, se plugins põem campos). `Rest\UserAccount` envia o link de redefinição.
- **Vue:** rotas do perfil (`profileRoutes`), `UserAppPasswords.vue`, idioma no formulário, link de redefinição no cartão de segurança; o diálogo "Adicionar usuário" virou rota (`#/new`).
- **Mudou em relação ao plano:** o e2e usa o administrador de teste no próprio perfil; o caso do **assinante** (sem papéis no formulário, sem `roles` no envio, sem lista) está nos testes de unidade e no de integração. O e2e só tem o cookie de login do administrador, e criar um segundo login mexeria em `fixtures.php`, em edição por outra sessão.
- **Testes:** unidade (`profile.test.ts`), integração (`user-account.php`, 6 verificações), e2e (`profile.e2e.ts`).

### Fase 6 — Aparência: temas ✅

- **PHP:** `Rest\ThemeManager` (oito rotas) e `Pages\ThemesPage`.
- **Vue:** `modules/themes` — lista em cartões, detalhes num diálogo, aba "Adicionar tema" (`#/add`) e envio de .zip.
- **Mudou em relação ao plano:** os componentes de `modules/plugins` **não foram reaproveitados**. O cartão e o envio de plugin carregam os tipos e as ações de plugin (links da linha, ativar depois de instalar); adaptar custaria mais props do que as três telas pequenas que temas pedem. O que é comum (`FileUpload`, `Modal`, `Card`, `Progress`) já é do kit.
- **Achado:** `Silent_Upgrader_Skin`, a classe que as rotas de plugin usam para rodar o atualizador, mora dentro de `PluginManager.php` e **não aparece em `autoload_classmap.php`** (suponho que por ser a segunda classe do arquivo; não investiguei): só existe depois que `PluginManager` é carregada. As rotas de temas usam `WP_Ajax_Upgrader_Skin`, do próprio núcleo, feita para isso. A classe dos plugins ficou como está — avisado, não mexido.
- **Não testado de verdade:** instalar, atualizar e excluir um tema. O teste de integração e o e2e não baixam nem apagam nada no site Local; essas três operações passam pelo atualizador do núcleo e só foram conferidas por leitura.
- **Testes:** unidade (`themes.test.ts`), integração (`themes.php`, 12 verificações), e2e (`themes.e2e.ts`).

### Fase 9 — Saúde do site ✅

- **PHP:** `Pages\SiteHealthPage` — toma a tela e imprime os testes (os rápidos já executados) ou as informações.
- **Vue:** `modules/site-health` (Status e Informações) e as regras em `shared/wp/siteHealth.ts`.
- **Mudou em relação ao plano:**
  - **nenhuma rota nossa** (o plano previa `site-health/tests` e `site-health/info`): os testes e as informações de plugins só existem com certeza numa requisição do admin, então vêm impressos na página — a mesma regra do menu. Status e Informações são duas cargas de página;
  - o cartão `ServerHealthCard` do dashboard **ainda não leva a esta tela**; fica para o encerramento (Fase 13), junto com os outros atalhos.
- **Conferido no site:** 32 testes diretos e 6 demorados (um deles do WooCommerce), 11 seções de informação e o relatório em texto, chamando as funções pela linha de comando.
- **Testes:** unidade (`siteHealth.test.ts`, `site-health.test.ts`), e2e (`site-health.e2e.ts`).

### Fase 8 — Ferramentas: disponíveis, exportar, importar ✅

- **PHP:** `Pages\ToolsPage` — toma as três telas e imprime as escolhas da exportação ou os importadores.
- **Vue:** `modules/tools` (três visões) e `shared/wp/exportUrl.ts`.
- **Mudou em relação ao plano:** a tela **não mostra a contagem** do que será exportado antes de baixar. Contar exigiria repetir a consulta de `export_wp()` numa rota nossa, e uma contagem que divergisse do arquivo seria pior do que nenhuma. Sem rota nova nesta fase.
- **Testes:** unidade (`exportUrl.test.ts`, `tools.test.ts`), e2e (`tools.e2e.ts`).

### Fase 10 — Privacidade: pedidos de dados pessoais ✅

- **PHP:** `Rest\PrivacyRequests` (listar, criar, reenviar, concluir, excluir) e `Pages\PrivacyRequestsPage`.
- **Vue:** `modules/privacy` — a tela e `jobs.ts`, que percorre exportadores e apagadores um de cada vez pelas ações do núcleo.
- **Achado:** uma rota com `enum` validado responde 400 a um tipo desconhecido **antes** de olhar a permissão; o teste esperava 403. É o comportamento certo, e a expectativa foi corrigida.
- **E2E sem risco para o site:** os pedidos são para um endereço que ninguém no site tem, então nada de verdade é exportado nem apagado.
- **Testes:** unidade (`jobs.test.ts`, `privacy.test.ts`), integração (`privacy-requests.php`, 16 verificações), e2e (`privacy-requests.e2e.ts`).

### Fase 11 — Atualizações ✅

- **PHP:** `Rest\Updates` e `Pages\UpdatesPage`.
- **Vue:** `modules/updates` — a tela e as regras (`updates.ts`: a fila, o que não pode ser escolhido, a contagem).
- **Mudou em relação ao plano:** as notas de versão e a compatibilidade de cada item não são mostradas. A tela nativa as tira do WordPress.org linha a linha; aqui a lista diz versão atual e nova, e os detalhes de um plugin continuam na tela de plugins.
- **Não testado de verdade — o ponto mais delicado do plano:** **atualizar o WordPress** (`updates/core`) e **as traduções**. O site Local está na última versão e sem traduções pendentes, e eu não ia rebaixar o WordPress para testar. O código segue os passos de `do_core_upgrade()` do núcleo (`find_core_update()`, `Core_Upgrader::upgrade()`), mas só foi conferido por leitura; o e2e simula a resposta. Antes de confiar nisso num site de cliente, vale um teste numa cópia com uma versão anterior.
- **Testes:** unidade (`updates.test.ts`, `updates-screen.test.ts`), integração (`updates.php`, 10 verificações), e2e (`updates.e2e.ts`).

### Fase 7 — Aparência: menus de navegação ✅

- **PHP:** `Pages\NavMenusPage` — só a tomada; nenhuma rota.
- **Vue:** `modules/nav-menus` e as regras da árvore em `shared/wp/navMenu.ts`.
- **Mudou em relação ao plano:**
  - **`menuEdits.ts` não foi reaproveitado.** Ele trata o menu do admin, que tem exatamente dois níveis e outra forma de item; um menu de navegação tem profundidade livre. As regras novas trabalham sobre lista com profundidade;
  - **sem arrastar.** Mover é por quatro botões por linha (subir, descer, entrar, sair). Arrastar com teclado e leitor de tela exigiria uma segunda implementação inteira; os botões servem aos três meios de uma vez. Fica como melhoria possível, não como dívida de acessibilidade.
- **E2E:** o site Local só tem temas de blocos, para os quais essa tela não existe. A fixture escreve um tema clássico mínimo (três arquivos), ativa, e no fim devolve o tema do site e apaga o dela.
- **Testes:** unidade (`navMenu.test.ts`, `nav-menus.test.ts`), e2e (`nav-menus.e2e.ts`).

### Fase 12 — Editores de arquivos ✅

- **PHP:** `Rest\FileEditor` e `Pages\FileEditorPage`.
- **Vue:** `modules/file-editor` — uma tela, com `Textarea` monoespaçado do kit.
- **Mudou em relação ao plano:** sem editor de código com realce. O `CodeEditor` que o plano citava é, na prática, um `Textarea` monoespaçado; um editor de verdade é uma biblioteca pesada, e a tela nativa já é o lugar de quem quer realce (`fd_classic=1`).
- **Achado de segurança, pego pelo teste de integração antes de a tela existir:** `WP_Theme::exists()` é verdadeiro para **qualquer pasta que exista**, não só para temas. `wp_get_theme( '../plugins' )` "existia", e a rota listava os arquivos da pasta de plugins como se fossem de um tema; com `../..` seria a raiz do WordPress, `wp-config.php` incluído, para ler e gravar. O mesmo padrão estava nas **rotas de temas da Fase 6**, já no ar: `DELETE themes/..` chegaria a `delete_theme( '..' )`, que pelo código do núcleo apaga a pasta `themes/../` — isto é, `wp-content` (lido, não executado, por motivos óbvios). As duas classes passaram a procurar o tema **entre os instalados** (`wp_get_themes()`), e os dois testes de integração ganharam os casos. Só um administrador alcançava essas rotas, mas o estrago seria o mesmo.
- **Testes:** unidade (`file-editor.test.ts`), integração (`file-editor.php`, 20 verificações; `themes.php` subiu para 17), e2e (`file-editor.e2e.ts`).

### Fase 13 — Encerramento (parcial)

**Feito:**

- A matriz de cobertura não tem mais nenhuma tela pendente: dos 95 arquivos de `wp-admin` do 7.1.5, 35 são substituídos, 25 ficam nativos por decisão e 35 não são telas.
- O cartão de saúde do servidor, no dashboard, leva à Saúde do site e, quando há algo esperando, às Atualizações.
- Changelog da 2.1.0 e [wordpress.md](wordpress.md) atualizados. As telas novas já aparecem na busca e na paleta de comandos sem trabalho extra: as duas leem o menu do WordPress, e os itens do menu continuam os mesmos.

**Não feito, e por quê:**

- **Interruptores das opções novas** (`use_modern_site_settings`, `_taxonomies`, `_themes`, `_nav_menus`, `_tools`, `_site_health`, `_privacy_requests`, `_updates`, `_file_editor`) na tela de configurações do plugin, e a mudança de padrão das quatro telas antigas para instalações novas (decisão WP7). `Default_Options.php`, `GlobalOptions.php` e `settings-config.js` estiveram com mudanças não commitadas de outra sessão durante todo o trabalho. As opções funcionam, ligadas por padrão, e podem ser desligadas pelo banco; falta a interface.
- **Traduções:** nenhuma string nova foi extraída para o POT nem traduzida, pelo mesmo motivo (`languages/` com mudanças de outra sessão).
- **Conferir as telas nativas por decisão dentro da casca** nas três larguras (Editor do site, Personalizar, Widgets, Fontes, Conectores): depende do e2e.
- **Paridade da tela de plugins:** ações em massa de ativar, desativar e excluir, visões de obrigatórios e drop-ins, e as abas do WordPress.org além de "em destaque".
- **Colunas de plugins nas taxonomias** (Fase 3) e **contagem antes de exportar** (Fase 8), registradas nas fases delas.

### Conectores (depois do plano) ✅

Pedido em 03/12/2026: a decisão WP3 deixava *Configurações → Conectores* nativa; ela passou a ser substituída. Editor do site, Personalizar, Widgets e Fontes continuam nativos.

- **PHP:** `Pages\ConnectorsPage` (toma `options-connectors.php` e tira da página o app React do núcleo) e `Rest\Connectors` (só leitura). Os dados vêm do filtro que o núcleo usa para a tela dele; chave e senha nunca saem do servidor.
- **Vue:** `modules/connectors` e as regras em `shared/wp/connectors.ts`. Credenciais gravadas por `wp/v2/settings`; plugin do provedor instalado e ativado pelas rotas de plugins do painel.
- **Testes:** unidade (`connectors.test.ts` nos dois lugares), integração (`tests/integration/connectors.php`), e2e (`connectors.e2e.ts`).
- **Não verificado de verdade:** instalar o plugin de um provedor e conectar com uma chave real de IA — o site de testes não tem conta em provedor nenhum. Os dois caminhos estão cobertos por testes de unidade com as respostas simuladas.
- A matriz de cobertura passa a 36 telas substituídas e 24 nativas por decisão. A opção `use_modern_connectors` entra na lista das que ainda não têm interruptor na tela de configurações do plugin.

### Estado da verificação

**Commits.** O pedido era um commit por fase. Enquanto o e2e rodava, outra sessão commitou a árvore inteira de uma vez (`77a1a50`, "Manage WordPress core screens from the dashboard", 184 arquivos), com as fases 0 a 13 dentro. Dividir depois exigiria reescrever o histórico de uma branch em que outras sessões trabalham; ficou o commit único, por decisão registrada em 02/12/2026. O que foi corrigido depois dele entrou em commits próprios.

**Passada com WooCommerce** (13 specs, três larguras, 174 testes): 137 passaram de primeira. As falhas eram doze casos, repetidos nas três larguras, e nenhum era ruído:

| O que falhou | Causa | Correção |
|---|---|---|
| Saúde do site, taxonomias, temas, editor de arquivos: erro no console | Os scripts da tela nativa continuavam na página e procuravam o markup que não existe mais (`Template not found: #tmpl-theme`…) | `ModernScreen::get_native_scripts()`: cada tela nomeia os scripts dela, tirados da fila com o que depende deles |
| Configurações Geral e Links permanentes: axe | O seletor do controle `preset` não tinha nome acessível (o `FormField` em grupo não rotula o controle de dentro) | `aria-label` com o rótulo do campo |
| Editor de plugin abria o arquivo errado | Escolhia o primeiro `.php` em ordem alfabética | Abre o arquivo principal do plugin, como o editor nativo |
| Revisões: axe | Texto esmaecido sobre a linha selecionada ficava abaixo de 4,5:1 | Tom de texto normal na linha selecionada |
| Nome repetido em taxonomias, só no celular | **Defeito da casca, não da tela:** ela move `#wpcontent` para a sua moldura depois de as telas montarem, e um elemento movido sai da camada superior. Um `<dialog>` aberto junto com a página (rota `#/new`) continuava com `open`, mas deixava de ser modal: ficava no fluxo da página, e o toque no botão do rodapé caía noutro elemento | A casca avisa (`fd:content-moved`) e `useModalDialog` devolve o diálogo à camada superior. Vale para todo diálogo que abre com a página, da loja inclusive |
| Conteúdo: post da fixture não encontrado | Erro do spec: `content on` de `fixtures.php` apaga todo post "E2E" ao começar | Ordem das fixtures invertida |
| Editor de tema em tela estreita: clique sem efeito | O aviso "Arquivo salvo" fica sobre o botão que ele comenta e não some com o ponteiro em cima | O spec fecha o aviso. **A sobreposição em si continua**: é do componente de avisos, de outra sessão |

Depois das correções, a reexecução dos seis specs afetados deu 90 de 96, com as quatro falhas restantes cobertas pelas duas últimas linhas da tabela e dois testes instáveis (atualização automática de tema no tablet, Discussão no desktop) que passaram na segunda tentativa.

**Não verificado:**

- **Passada sem WooCommerce:** rodou inteira na terceira tentativa, sozinha no site: **171 de 174**. As duas falhas eram o mesmo caso, e erro do spec: "salvar o próprio perfil" digitava sempre o mesmo sobrenome, e as três larguras compartilham o usuário — depois do celular, tablet e desktop digitavam o que já estava gravado, o formulário ficava limpo e o botão desativado (por isso a falha de tablet na primeira passada, que atribuí à carga de outra sessão, era esta). O spec passou a usar um valor por largura, e a reexecução dos specs de perfil e de pedidos de privacidade passou nas três larguras (27 de 27). O teste instável tinha sido o pedido de exportação de dados pessoais no celular (o aviso "Request added" não apareceu na primeira tentativa); não se repetiu na reexecução e a causa não foi investigada.
- A correção de contraste das revisões e a do diálogo foram conferidas isoladamente (a segunda, medindo no navegador: o diálogo volta a ser `:modal` e o POST acontece), não numa passada completa.
- O que já estava listado: atualizar o WordPress e as traduções, e instalar, atualizar ou excluir um tema.

**Lição de processo:** três sessões no mesmo site Local, cada uma com o seu Playwright, não produzem resultado confiável para nenhuma. Filtros como `plugins`, `dashboard` e `settings` casam com o caminho da pasta do plugin e rodam a suíte inteira; os specs se filtram por `nome.e2e`.
