# Compatibilidade com o Advanced Custom Fields

Plano para que os campos do [Advanced Custom Fields](https://wordpress.org/plugins/advanced-custom-fields/) apareçam, validem e gravem nas telas em Vue do painel, do mesmo jeito que aparecem nas telas nativas que elas substituem.

- **Base da análise:** ACF 6.8.12 (Free), lido do código instalado no site local em 05/12/2026. O plugin está ativo no site e **não há nenhum grupo de campos criado**: tudo o que este plano verifica depende de fixtures.
- **Regras:** as do [AGENTS.md](../AGENTS.md). O plugin é opcional: sem ele nada é registrado nem baixado.
- **Situação:** decisões da seção 4 aprovadas como recomendadas em 05/12/2026; em execução, um commit por fase (seção 6).

---

## 1. O que o ACF pendura no admin

| Superfície do ACF | Como ele faz | No painel, hoje |
|---|---|---|
| Campos no editor de post | `add_meta_boxes`, `edit_form_after_title` (`form-post.php`, `form-gutenberg.php`) | Editor nativo: funciona. **Editor Vue de post** (só tipo `post`, conteúdo sem blocos): ✗ os campos não aparecem |
| Campos no produto | os mesmos, no tipo `product` | Editor nativo: funciona. **Editor Vue de produto** (desligado por padrão): ◐ a caixa é listada como "não exibida", com link para o clássico |
| Campos no perfil do usuário | `show_user_profile`, `edit_user_profile`, `user_new_form` | ◐ aviso "Adicionado por plugins" e link para a tela clássica (`CustomUsersPage`) |
| Campos no termo | `{tax}_add_form_fields`, `{tax}_edit_form` | ◐ o mesmo aviso (`TaxonomiesPage`) |
| Campos no anexo | filtro `attachment_fields_to_edit` | ✗ |
| Campos no comentário | `add_meta_boxes_comment` | ✗ |
| Campos no menu e nos itens de menu | `wp_nav_menu_item_custom_fields` | ✗ |
| Campos em widgets e no editor de blocos | `in_widget_form`, `enqueue_block_editor_assets` | Telas nativas: funcionam |
| Telas do próprio ACF: grupos de campos, tipos de post, taxonomias, ferramentas, configurações | `edit.php?post_type=acf-field-group` e submenus | Nativas dentro da casca. `Pages\PostsList` não as assume, porque os tipos internos do ACF têm `show_in_rest` falso |
| Tipos de post e taxonomias **criados pelo ACF** | `register_post_type` / `register_taxonomy`, com `show_in_rest` verdadeiro por padrão | A lista de posts e a tela de termos em Vue os assumem como qualquer tipo personalizado. Nunca conferido com um criado pelo ACF |
| Campo `acf` nas rotas `wp/v2` | `register_rest_field`, só para grupos com "Mostrar na REST API" ligado | Não usado |
| JSON local, campos bidirecionais, revisões, WPML | ganchos em `acf/update_value` e parentes | Disparam sozinhos, desde que a gravação passe pelas funções do ACF |

O ACF **não** acrescenta colunas, ações em massa nem filtros às listas de conteúdo. Nesse ponto não há paridade a recuperar.

## 2. O que decide o desenho

1. **O ACF já é dado.** É o caso raro da estratégia C do [mapa de ganchos](mapeamento-hooks.md) em que a extensão não precisa mudar: `acf_get_field_groups( $tela )` devolve os grupos que valem para um objeto e `acf_get_fields( $grupo )` devolve os campos como arrays. Um adaptador nosso traduz isso para o descritor que o painel desenha. São funções públicas e documentadas, não classes internas como as do PixelYourSite, mas o contato continua num arquivo só: `Integrations\ACF\Adapter`.

2. **O campo `acf` da REST do ACF não serve.** Ele só existe para grupos em que alguém ligou "Mostrar na REST API" (desligado por padrão), não traz os campos de layout (aba, acordeão, mensagem), nem a configuração do campo (opções, lógica condicional, largura, obrigatoriedade), e devolve o valor formatado para tema, não o valor de edição. As rotas ficam do nosso lado, em `flexify-dashboard/v1/acf/*`.

3. **Três rotas, iguais para todo objeto.** `GET acf/form` devolve grupos, campos e valores de um objeto (`user`, `term`, `comment`, `attachment`, `post`, `nav_menu`, `nav_menu_item`), existente ou novo. `POST acf/validate` confere os valores sem gravar e `POST acf/values` confere e grava; valor inválido responde 422 com a mensagem por chave de campo. A tela valida os campos **antes** de gravar o objeto e grava os campos depois, já com o id — é o que deixa um objeto novo e um existente seguirem o mesmo caminho. A primeira versão deste plano punha os valores num campo `flexify_acf` das rotas `wp/v2`; isso não cobria as telas que gravam por rota própria (termo de taxonomia sem REST, itens de menu) e devolvia o erro de validação no formato genérico do núcleo, sem dizer de qual campo.

4. **Quem grava é o ACF.** O valor é convertido para o formato que o formulário nativo posta (indexado pela chave do campo, `field_…`), validado por `acf_validate_save_post()` e gravado por `acf_save_post()` com o identificador do ACF (`123`, `user_5`, `term_7`, `comment_9`) — as duas funções que o formulário de front-end do próprio ACF usa. Assim `acf/validate_value`, `acf/validate_save_post`, `acf/save_post`, `acf/update_value`, a referência `_nome`, os campos bidirecionais e as revisões funcionam sem que o painel saiba deles. A rota só aceita chaves de campos de grupos que valem para aquele objeto, que é a mesma restrição que o ACF 6.8.11 passou a aplicar aos formulários dele (`acf/form/{contexto}/allowed_field_keys`).

5. **Os ganchos nativos de gravação não são disparados.** É a regra 2 da seção 6 do mapa de ganchos: `save_post`, `profile_update` e `edit_term` já rodam na requisição REST, e os manipuladores do ACF saem cedo porque `$_POST['acf']` está vazio. A fase 0 confirma isso com teste, para cada objeto, antes de qualquer tela.

6. **As regras de localização dependem do rascunho.** Um grupo pode valer só para uma categoria, um modelo de página, um formato, uma função de usuário. Na tela nativa o ACF reavalia por AJAX (`check_screen`) quando esses atributos mudam. Aqui, `acf/form` aceita os atributos do rascunho como parâmetros e a tela pede o formulário de novo quando um deles muda.

7. **A personalização do site é respeitada.** O adaptador passa cada campo por `acf_prepare_field()`: o que `acf/prepare_field` esconde ou altera (opções dinâmicas, somente leitura) chega igual ao painel. Buscas de campos relacionais usam a consulta do próprio tipo de campo, para que `acf/fields/post_object/query` e parentes continuem valendo.

8. **Tipo que o painel não desenha nunca é escrito.** Mesma regra do `DRAWN_TYPES` dos painéis de produto: tipo desconhecido (de terceiros, registrado por `acf_register_field_type`, ou do PRO) é listado com o caminho para a tela clássica e fica fora da gravação. O aviso "Adicionado por plugins" some só quando **tudo** o que está pendurado na tela é desenhado.

9. **Um contrato, um desenhista.** O adaptador entrega "seções de campos de um objeto" num formato neutro, e um único componente (`modules/acf/AcfForm.vue`) o desenha em todas as telas. O formato nasce para o ACF e não é generalizado agora; ele é o candidato natural à peça 5 do mapa de ganchos ("descritor de campos único"), que fica para quando houver um segundo fornecedor.

10. **Nada é baixado sem necessidade.** O PHP fica atrás de `class_exists( 'ACF' )`. No front, `modules/acf` chega por `import()` e só quando o objeto tem grupos. O JavaScript e o CSS de entrada do ACF (`acf-input`, select2, datepicker do jQuery UI) não são usados pelas nossas telas; a fase 0 confere se o ACF ainda os enfileira nelas.

### Tipos de campo

O Free registra 33 tipos. Como cada um é atendido:

| Tipo do ACF | Componente do kit | Fase |
|---|---|---|
| `text`, `email`, `url`, `number`, `password` | `Input`, `PasswordInput` | 1 |
| `textarea` | `Textarea` | 1 |
| `range` | `Slider` | 1 |
| `select` (um ou vários), `radio`, `button_group`, `checkbox` | `Select`, `EntityPicker`, `RadioGroup`, `Segmented`, `Checkbox` em `FormField group` | 1 |
| `true_false` | `Switch` | 1 |
| `date_picker`, `date_time_picker` | `DatePicker` (com `time`) | 1 |
| `time_picker` | peça nova no kit, só hora | 1 |
| `color_picker` | `ColorPicker` (conferir alfa e retorno RGBA) | 1 |
| `message`, `tab`, `accordion`, `group` | `Notice`/texto, `Tabs`, `Accordion`, `fieldset` aninhado | 1 |
| `wysiwyg` | `RichText` | 3 |
| `image`, `file` | `useMediaPicker` | 3 |
| `link` | campo composto: endereço, título, nova aba | 3 |
| `oembed` | `Input` e pré-visualização pela rota `oembed/1.0/proxy` do núcleo | 3 |
| `post_object`, `page_link`, `relationship` | `EntityPicker` alimentado por `acf/choices` | 3 |
| `taxonomy` | `EntityPicker` ou lista de marcação, respeitando "gravar termos" | 3 |
| `user` | `UserPicker` | 3 |
| `icon_picker` | seletor de ícones do criador de menus, mais mídia e URL | 3 |
| `google_map` | Não desenhado na primeira passada: exige chave e script do Google. Cai na regra 8 | — |
| `repeater`, `flexible_content`, `gallery`, `clone` (PRO) | Fase 9, com a licença | 9 |

Do campo e do grupo, o que o desenhista honra: rótulo, instruções e a posição delas, obrigatório, valor padrão, placeholder, prefixo e sufixo, limites (`min`, `max`, `step`, `maxlength`), opções, permitir vazio, largura do `wrapper` (vira coluna da grade), **lógica condicional** (módulo puro `conditionalLogic.ts`, com teste para cada operador), título, ordem, posição e estilo do grupo.

## 3. Fases

Cada fase é um commit, com `php -l`, Vitest e e2e nas três larguras da tela que mudou.

| # | Entrega | Como se verifica |
|---|---|---|
| 0 | **Fixtures, auditoria e adaptador.** `app/e2e/support/acf.php` registra por `acf_add_local_field_group()` um grupo por objeto, cobrindo todos os tipos, mais um tipo de post e uma taxonomia como o ACF os cria. `Integrations\ACF\ACF` (guarda e registro), `Adapter` (grupos de um objeto, descritor, valores) e `Rest\ACF` com `GET acf/form`. Auditoria: telas do ACF dentro da casca (tipografia, modo escuro, três larguras), tipo de post e taxonomia do ACF nas listas em Vue, scripts do ACF enfileirados nas nossas telas, e o item 5 da seção 2. | `tests/integration/acf.php` para o adaptador e a rota; e2e das telas do ACF e do tipo criado por ele; o que a auditoria achar entra nesta tabela antes de seguir |
| 1 | **Desenhista e tipos simples, no perfil do usuário.** `modules/acf` (`AcfForm`, `AcfField`, `conditionalLogic.ts`), os tipos marcados com fase 1, `TimePicker` no kit, a validação antes da escrita do objeto e os erros voltando a cada campo. Primeira tela: editar usuário e o próprio perfil, com as regras `user_form`, `user_role` e `current_user`. | Vitest da lógica condicional e do mapa de tipos; e2e: preencher, errar um obrigatório, gravar, recarregar; axe; o aviso "Adicionado por plugins" some |
| 2 | **Termos e novo usuário.** `TermModal` (criar e editar) e `CreateUserModal`. | e2e nos dois; termo de taxonomia de produto incluído |
| 3 | **Tipos relacionais e de mídia.** Os tipos marcados com fase 3 e a rota `acf/choices` (busca paginada pela consulta do próprio campo). | Teste da rota com um filtro `acf/fields/post_object/query` na fixture; e2e de cada tipo |
| 4 | **Mídia e comentários.** `MediaDetails` / `MediaEditScreen` e `CommentDetails`. | e2e nos dois |
| 5 | **Editor de post em Vue.** Grupos nas posições do ACF (depois do título, normal, lateral), `hide_on_screen` para as partes que o editor tem, e o formulário pedido de novo quando categoria, formato ou situação mudam. | e2e: um grupo que só vale para uma categoria aparece e some ao marcá-la |
| 6 | **Editor de produto em Vue.** Os grupos viram cartões do editor e saem da lista de caixas não exibidas de `ProductsPage::remember_extension_meta_boxes`. | e2e com um grupo por tipo de produto |
| 7 | **Menus.** Campos do menu e de cada item em `NavMenusApp`. | e2e: gravar um campo num item e reabrir |
| 8 | **Fechamento do Free.** `docs/acf.md`, atualização de `mapeamento-hooks.md` e `wordpress.md`, POT e tradução, `npm run check`, e2e completo com e sem o ACF ativo. | — |
| 9 | **PRO** (depende da decisão A1 e de uma licença instalada para ler o código): `repeater`, `flexible_content`, `gallery`, `clone`, páginas de opções e a regra de localização de pedidos (`woo_order`) no detalhe do pedido. | A definir quando o código estiver disponível |
| 10 | **Opcional, além da paridade** (decisão A4): campos do ACF como colunas escolhíveis nas listas de posts, usuários e termos. | e2e da coluna |

## 4. Decisões que preciso de você

| # | Pergunta | Recomendação |
|---|---|---|
| A1 | **PRO entra agora?** Só o Free está instalado. Os tipos do PRO têm esquema no Free, mas não o código. | Planejar o Free (fases 0 a 8) e deixar o PRO como fase 9, quando houver uma cópia licenciada no site local. Até lá, campo do PRO segue a regra 8: listado, com link para a tela clássica |
| A2 | **As telas do próprio ACF** (construtor de grupos, tipos de post, taxonomias, ferramentas, configurações) **ficam nativas?** | Sim. São telas de desenvolvedor, pesadas em jQuery, e refazê-las seria manter um segundo construtor. A fase 0 só garante que ficam corretas dentro da casca |
| A3 | **Ordem das telas:** usuário e termo primeiro, depois mídia e comentário, depois os editores e os menus. | Sim: usuário e termo já mostram hoje o aviso de "campos de plugin", e os editores em Vue são opcionais e desligados por padrão |
| A4 | **Colunas de campos do ACF nas listas** (fase 10) é recurso novo, que o ACF não tem. Entra? | Deixar para depois da fase 8 e decidir com o resto pronto |
| A5 | **`google_map`** fica fora da primeira passada? | Sim. Volta se algum cliente usar |

## 5. Riscos

- **O site local não tem dados do ACF.** Tudo é provado com fixtures; nenhum grupo real, com as esquisitices de um site de cliente, foi visto.
- **A API de gravação mudou há pouco.** O 6.8.7 e o 6.8.11 endureceram quais chaves um formulário pode gravar. O adaptador usa só as funções públicas (a lista está em `Adapter::REQUIRED_FUNCTIONS`), confere que cada uma existe e desliga a integração, com o aviso clássico de volta, quando alguma faltar.
- **O formato do valor é por tipo de campo.** `acf_update_value()` espera o que o formulário nativo manda (id do anexo, array de ids, `Ymd` para data). Um tipo mapeado errado grava lixo em silêncio; por isso cada tipo tem um e2e que grava, recarrega e compara com o que a tela nativa mostra.
- **Orçamento de bundle.** O desenhista com todos os tipos é grande. Chega por `import()`, e os tipos pesados (`wysiwyg`, relacionais) em pedaços próprios; `budget.test.ts` cobra.
- **Checkout compartilhado.** Outras sessões editam esta árvore e rodam Playwright no mesmo site: commits por caminho, e uma execução de e2e por vez.

## 6. Andamento

| Fase | Situação |
|---|---|
| 0 | Feito. `Integrations\ACF\{ACF, Adapter, Fields}` e `Rest\ACF` (`acf/form`, `acf/validate`, `acf/values`); `tests/integration/acf.php` passa (45 verificações: formulário, validação, gravação, permissões, e que `wp_update_user` / `wp_update_term` não apagam os campos). Auditoria: os tipos internos do ACF não são assumidos pela lista em Vue; o ACF enfileirava os scripts do formulário nativo em `edit-tags.php`, que é tela nossa, e deixou de fazê-lo nas telas assumidas (`ACF::keep_form_assets_off_panel_screens`). O spec `acf.e2e.ts` (telas do ACF na casca, tipo de post e taxonomia criados por ele) está escrito e **não foi rodado**: outra sessão ocupava o Playwright. |
| 1 | Feito. `modules/acf`: `conditionalLogic.ts`, `layout.ts` (abas e acordeões a partir da lista plana), `values.ts`, `api.ts` e os componentes `AcfFields` / `AcfFieldRun` / `AcfField`. No perfil, cada grupo é um cartão lido e editado em diálogo (`UserAcfGroup`), como as outras partes do perfil. O aviso "Adicionado por plugins" deixou de contar os ganchos do próprio ACF (`ACF::has_foreign_callbacks`), e um campo de tipo não desenhado é nomeado num aviso próprio. `time_picker` usa o `Input` de hora do kit: não foi preciso peça nova. Vitest: 22 testes do módulo e 1 de montagem do cartão; `vue-tsc` e as convenções passam. E2E do perfil escrito em `acf.e2e.ts` e **não rodado** (Playwright ocupado por outra sessão; sem build o site não serve a tela nova). |
| 2 | Feito. `useAcfSection` e `AcfSections` são a peça que toda tela com formulário próprio usa: valida antes de gravar o objeto, grava depois com o id. Ligados ao diálogo de termo (`TermModal`), ao de novo usuário (`CreateUserModal`) e aos painéis de categoria, marca e tag de produto (`CategoriesView`, `TagsView`). Em termos não foi preciso mexer no aviso de "campos de plugin": o gancho do ACF no formulário nativo só é registrado junto dos scripts que a fase 0 já tirou das telas assumidas. Vitest e `vue-tsc` passam; specs de termo e de novo usuário escritos e **não rodados** (mesmo motivo da fase 1). |
| 3 | Feito. Tipos novos desenhados: `wysiwyg` (`RichText`, carregado sob demanda para não pesar nas telas), `oembed`, `link` (`AcfLink`), `image` / `file` (`AcfMedia`, com o seletor de mídia do painel) e `post_object`, `page_link`, `relationship`, `taxonomy`, `user` (`AcfChoicePicker`). As opções vêm da rota nova `GET acf/choices` (`Integrations\ACF\Choices`), que usa a consulta do próprio tipo e os filtros do site (`acf/fields/post_object/query` e afins); `acf/form` passou a responder `refs`, os títulos do que os ids guardados apontam. O salvamento passou a filtrar HTML para quem não tem `unfiltered_html`, como o REST do próprio ACF (o `acf_save_post` não filtra). `max` de `relationship` é barrado no controle: o ACF só valida `min` no servidor. **`icon_picker` ficou de fora** (continua na tela clássica): o seletor de ícones do painel usa outro conjunto. Integração: 64 verificações passam; Vitest e `vue-tsc` passam. Spec dos tipos novos (termo da taxonomia do fixture) escrito e **não rodado** (Playwright ainda ocupado por outra sessão). |
| 4 | Feito. O cartão "Campos personalizados" entrou na tela do comentário (`CommentDetails`) e na do arquivo (`MediaDetails`), salvo pelo mesmo botão da tela: valida os campos, grava o objeto se mudou, grava os campos se mudaram (`useAcfSection` ganhou `dirty`, que também entra no aviso de alterações não salvas). `MediaEditScreen` é o editor de imagem e não tem formulário: nada a ligar. O formulário do ACF passou a ser carregado sob demanda (`modules/acf/lazy.ts`), para não pesar em telas sem grupo. Integração: 74 verificações passam (comentário por tipo de post, arquivo por tipo MIME, e que `wp_update_comment` / `wp_update_post` não apagam os campos). Specs de comentário e de arquivo escritos e **não rodados** (Playwright ainda ocupado). |
| 5 | Feito. O editor de posts em Vue (`PostEditor`) desenha os grupos por posição (`acf_after_title` e `normal` na coluna principal, `side` na lateral), um cartão por grupo, e respeita `hide_on_screen` do primeiro grupo (conteúdo, resumo, autor, slug, discussão, imagem destacada, categorias, tags). As regras de localização olham o rascunho: o editor manda status e categorias marcadas, e o formulário é pedido de novo quando mudam — sem perder o que já foi digitado nos campos que continuam (`useAcfSection` mescla em vez de recomeçar). Valida antes de gravar o post, grava os campos depois com o id (post novo incluído). Regras por formato e por modelo de página não se aplicam: o editor não tem esses controles. Integração: 82 verificações passam (grupo por categoria do rascunho, campo de grupo não localizado não é gravado, salvar pelo REST não apaga os campos). Spec do editor escrito e **não rodado** (Playwright ainda ocupado). |
| 6 | Feito. O editor de produtos em Vue (`ProductEditor`) desenha os grupos do produto (posição `side` na lateral, as demais na coluna principal, depois dos painéis de dados), com a mesma sequência do editor de posts: valida, grava o produto pelo `wc/v3`, grava os campos com o id. As regras olham o rascunho (status e categorias de produto marcadas). `ProductsPage::remember_extension_meta_boxes` deixou de contar as caixas `acf-group_*` como extensão sem suporte quando a integração está ativa; os campos de tipo não desenhado continuam nomeados no aviso próprio. `hide_on_screen` não se aplica aqui: as partes que ele esconde são as do editor de posts. Integração: 86 verificações passam (com o WooCommerce ativo: grupo por categoria de produto e `WC_Product::save()` não apaga os campos). Spec do editor de produtos escrito e **não rodado** (Playwright ainda ocupado). |
| 7 | Feito. Em Aparência → Menus (`NavMenusApp`), o grupo do próprio menu fica no cartão de configurações e é salvo por "Salvar menu" (se só os campos mudaram, as linhas não são reenviadas). Os campos de um item ficam na linha aberta do item (`NavMenuItemFields`), com botão próprio "Salvar campos": o menu é gravado linha a linha e uma linha fechada não tem formulário para ler; item recém-adicionado só ganha campos depois de o menu ser salvo. No servidor, o menu e a profundidade de um item vêm do que está gravado, não do pedido, e o menu vai para o ACF por `nav_menu_id` como no formulário nativo (com ele na tela, o grupo do menu aparecia em cada item). Integração: 95 verificações passam. Spec de menus escrito e **não rodado** (Playwright ainda ocupado). |
| 8 | Parcial. Feito: [acf.md](acf.md) (como funciona, rotas, tipos, garantias da gravação, limites), 16 textos novos traduzidos em `pt_BR.po`, POT regenerado e `.mo` / `.json` compilados; `vue-tsc` e Vitest passam (749 testes, menos o de orçamento de bundle da tela de usuários, que lê um build anterior ao carregamento sob demanda do formulário). **Não feito:** `npm run check` (precisa de build) e o `acf.e2e.ts` inteiro, com e sem o ACF — o Playwright esteve ocupado por outra sessão durante todo o trabalho, e o site compartilhado só aceita uma execução por vez. `mapeamento-hooks.md`, `wordpress.md` e `AGENTS.md` não foram tocados: têm alterações não commitadas de outra sessão. Pelo mesmo motivo, de `languages/` só o `.po` entrou no commit (as linhas desta integração); POT, `.mo` e `.json` regenerados ficaram na árvore. |
| 8 (e2e) | Feito depois, quando o Playwright ficou livre. Build novo e `acf.e2e.ts` (13 testes) passando nas três larguras com o WooCommerce ativo, e na passada sem ele (o teste de produto é pulado). O e2e achou dois defeitos reais, corrigidos: (1) o diálogo de novo usuário podia criar o usuário antes de o formulário do ACF chegar, pulando a validação — `useAcfSection` agora espera o formulário em `validate()` e `save()`; (2) desmarcar a última categoria de um rascunho mantinha o grupo, porque uma lista vazia não viajava na consulta — `targetQuery` passou a mandá-la. O resto foi ajuste do spec e da fixture (menu lateral escondido no celular, acordeão fechado com campo obrigatório, navegação só de hash, tema sem menus, tipo de post sem `rest_base`). Integração: 96 verificações. As menções a specs “não rodados” nas linhas acima são o estado de quando cada fase foi commitada. Fica para depois: um acordeão ou aba com campo em erro não se abre sozinho. |
| 9 | Não iniciado: bloqueado. Os tipos do ACF PRO precisam de uma cópia licenciada instalada no site para desenvolver e testar; o site só tem a edição gratuita. |
| 10 | Feito. A escolha é uma configuração de cada campo no construtor do ACF (aba Apresentação, `fd_list_column`), e `Integrations\ACF\Columns` registra as colunas nos ganchos das listas nativas — o mecanismo de colunas de plugins (`Rest\ListExtensions`, `Rest\PostsTables`) já as leva às listas do painel, então não houve código novo no frontend. Vale para posts de qualquer tipo, produtos, usuários e termos; a célula só é preenchida onde o grupo vale, e `password` nunca aparece. Integração: 114 verificações; e2e da coluna em usuários, categorias e posts. |
