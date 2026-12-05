# Advanced Custom Fields

Como o painel edita os campos que o [Advanced Custom Fields](https://www.advancedcustomfields.com/) (ACF) adiciona aos objetos do WordPress. O histórico da integração, fase a fase, está em [planejamento-acf.md](planejamento-acf.md).

## O problema

O ACF desenha os campos com PHP nas telas nativas (meta boxes, `show_user_profile`, `{taxonomia}_edit_form`…) e os grava a partir de `$_POST`. As telas do painel não renderizam nada disso, então sem a integração os campos somem de toda tela que o painel assume.

A integração faz ao ACF as mesmas perguntas que os formulários dele fazem — quais grupos são deste objeto, quais campos têm, o que está gravado — e responde como dados, que o painel desenha com o próprio kit.

## Onde aparece

| Objeto | Tela do painel | Como salva |
| --- | --- | --- |
| Usuário | Perfil (`UserDetails`): um cartão por grupo, editado em diálogo | Cada grupo salva os próprios campos |
| Novo usuário | Diálogo `CreateUserModal` | Com o usuário |
| Termo | `TermModal`, e categorias / marcas / tags de produto | Com o termo |
| Comentário | `CommentDetails`, cartão "Campos personalizados" | Botão da tela |
| Arquivo de mídia | `MediaDetails`, cartão "Campos personalizados" | Botão da tela |
| Post | `PostEditor` (editor em Vue): um cartão por grupo, na posição do grupo | Com o post |
| Produto | `ProductEditor` (editor em Vue) | Com o produto |
| Menu | `NavMenusApp`, no cartão de configurações | "Salvar menu" |
| Item de menu | Linha aberta do item (`NavMenuItemFields`) | Botão próprio "Salvar campos" |

As telas do próprio ACF (construtor de grupos, tipos de post, taxonomias, ferramentas) continuam nativas, dentro da casca. Tipos de post e taxonomias registrados pelo ACF abrem nas telas de lista do painel como quaisquer outros — para um tipo de post, desde que tenha "Mostrar na API REST" ligado e a "URL base" da API preenchida: a lista do painel só assume tipos com `rest_base` declarado, e os demais ficam na lista nativa.

## Tipos de campo

Desenhados: `text`, `textarea`, `number`, `range`, `email`, `url`, `password`, `select`, `checkbox`, `radio`, `button_group`, `true_false`, `date_picker`, `date_time_picker`, `time_picker`, `color_picker`, `wysiwyg`, `oembed`, `link`, `image`, `file`, `post_object`, `page_link`, `relationship`, `taxonomy`, `user`, e os de layout `message`, `tab`, `accordion` e `group`.

Não desenhados: `google_map`, `icon_picker`, os tipos do ACF PRO (`repeater`, `flexible_content`, `gallery`, `clone`) e os registrados por outros plugins. Um campo desses é **nomeado num aviso** com o caminho para a tela clássica e **nunca é gravado** pelo painel. Um `group` que contém um tipo não desenhado é tratado inteiro como não desenhado: meio grupo salvo é um grupo quebrado.

A lista vive em `Fields::DRAWN_TYPES`. Para desenhar um tipo novo: acrescentar ali e em `Fields::SETTINGS`, converter o valor em `to_client()` / `from_client()` e dar um controle a ele em `AcfField.vue`.

## Campos como colunas das listas

Um campo pode virar coluna da lista do que ele pertence — posts de qualquer tipo (produtos incluídos), usuários e termos. O ACF não tem isso: a escolha é uma configuração que a integração acrescenta a cada campo no construtor do próprio ACF, na aba **Apresentação**: "Mostrar como coluna nas listas" (`fd_list_column`). Ela é gravada com o campo, viaja no JSON do grupo, e um grupo registrado em PHP liga do mesmo jeito (`'fd_list_column' => 1`).

- As colunas são registradas nos ganchos das listas nativas (`manage_users_columns`, `manage_{tipo}_posts_columns`, `manage_edit-{taxonomia}_columns`) e em mais nenhum lugar: as listas do painel já desenham o que está nesses ganchos ([mapeamento-hooks.md](mapeamento-hooks.md)), e a lista nativa de um tipo que o painel não assume mostra a mesma coluna.
- Quais listas ganham a coluna sai das regras de localização do grupo, sem uma linha para comparar: um grupo localizado por categoria tem coluna na lista de posts. A célula só é preenchida nas linhas em que o grupo realmente vale.
- Só campos do primeiro nível do grupo; subcampos de um `group` não viram coluna.
- Tipos aceitos: os de `Columns::TYPES`. `password` nunca é mostrado. Escolhas aparecem pelo rótulo, relacionais pelo título, `image` como miniatura, `url` e `link` como link, e uma lista longa nomeia os três primeiros e conta o resto.
- No celular a lista de posts mostra só título, status e data, como para qualquer coluna de plugin.

## Servidor

Tudo em `admin/src/Integrations/ACF` e `admin/src/Rest/ACF.php`.

- **`Adapter`** é o único lugar que chama o ACF, e só funções documentadas. `is_available()` confere cada uma: se uma versão futura tirar alguma, a integração se desliga em vez de falhar no meio de um salvamento.
- **`Fields`** descreve um campo para o painel e converte valores nos dois sentidos.
- **`Choices`** busca o que um campo relacional pode apontar e resolve os títulos do que está gravado.
- **`Columns`** oferece a configuração "coluna nas listas" de cada campo e registra as colunas nos ganchos das listas.
- **`ACF`** liga as rotas e tira os scripts do formulário nativo das telas que o painel assumiu.

### Rotas (`flexify-dashboard/v1`)

| Rota | O que faz |
| --- | --- |
| `GET acf/form` | Grupos do objeto, campos, valores gravados, campos não desenhados (`undrawn`) e os títulos do que os ids apontam (`refs`) |
| `POST acf/validate` | Valida sem gravar |
| `POST acf/values` | Valida e grava; responde o formulário atualizado |
| `GET acf/choices` | Uma página do que um campo relacional pode apontar |

Todas recebem `object` (`user`, `term`, `comment`, `attachment`, `post`, `nav_menu`, `nav_menu_item`), `id` (0 para um objeto sendo criado) e `context` (o que mais decide os grupos: `taxonomy`, `post_type`, e os atributos de um rascunho — `post_status`, `post_terms`…). Valor recusado responde **422** com as mensagens por chave de campo em `data.fields`.

A permissão é a do próprio objeto: quem pode editar o usuário pode editar os campos dele.

### O que a gravação garante

- Passa por `acf_save_post()`, a função do formulário de front-end do ACF: `acf/save_post`, o `update_value` de cada tipo, a meta de referência e os campos bidirecionais rodam como no formulário nativo.
- A validação é a do ACF (`acf_validate_save_post()`), incluindo as regras que o site pendura em `acf/validate_save_post`.
- Só grava campos dos grupos **localizados no objeto**, desenhados e não somente-leitura. Um pedido não escreve um campo que a tela do objeto não mostraria.
- Filtra HTML (`wp_kses_post`) para quem não tem `unfiltered_html`, como o REST do próprio ACF. O `acf_save_post()` sozinho não filtra.
- As opções de um campo relacional usam a consulta do próprio tipo, então os filtros do site (`acf/fields/post_object/query`, `acf/fields/user/query`…) valem no painel.
- O menu e a profundidade de um item de menu vêm do que está gravado, não do pedido.

### Formato dos valores

Os valores viajam num formato neutro, que nem sempre é o que o ACF guarda:

| Tipo | No painel | No ACF |
| --- | --- | --- |
| `true_false` | booleano | `1` / `0` |
| `date_picker` | `Y-m-d` | `Ymd` |
| `date_time_picker` | `Y-m-dTH:i` | `Y-m-d H:i:s` |
| `time_picker` | `H:i` | `H:i:s` |
| `checkbox`, seleção múltipla | lista de textos | lista |
| `group` | objeto por chave de subcampo | idem |
| `link` | `{ title, url, target }` | idem, ou `''` sem endereço |
| `image`, `file`, relacionais | id como texto, ou lista de ids | id(s) inteiros |

## Frontend

Tudo em `app/src/modules/acf`.

- `useAcfSection(alvo)` é o que uma tela com formulário próprio usa. A tela salva o objeto no momento dela e os campos depois, quando o objeto tem id:

  ```ts
  if (!(await acf.validate())) return; // antes de gravar o objeto
  const termo = await salvar();
  await acf.save(termo.id);            // depois, com o id
  ```

  Também responde `groups`, `undrawn`, `draft`, `errors`, `dirty` (para o aviso de alterações não salvas) e `hidden` (o `hide_on_screen` do primeiro grupo).
- `AcfSections` (importar de `modules/acf/lazy`) desenha os grupos e o aviso dos campos não desenhados. É carregado sob demanda: a maioria dos sites não tem grupo na maioria das telas, e o formulário traz um controle do kit por tipo de campo.
- `conditionalLogic.ts` avalia a lógica condicional no cliente. Campo escondido por ela **não é enviado**, como no formulário do ACF: o que está gravado fica, e ele não é validado.
- `layout.ts` monta abas e acordeões a partir da lista plana de campos.
- Num rascunho, a tela manda o status e os termos marcados no `context`; quando mudam, o formulário é pedido de novo e o que já foi digitado nos campos que continuam é mantido.

## Limites conhecidos

- **ACF PRO** (`repeater`, `flexible_content`, `gallery`, `clone`, páginas de opções, blocos): não desenhado. Precisa de uma cópia licenciada para desenvolver e testar.
- **`max` de `relationship`** é barrado no controle; o ACF só valida `min` no servidor.
- **Regras por formato de post e por modelo de página** não se aplicam: o editor em Vue não tem esses controles.
- **`hide_on_screen`** vale no editor de posts; no de produtos não se aplica.
- **Item de menu recém-adicionado** só ganha campos depois de o menu ser salvo.
- **Campo em erro dentro de aba ou acordeão fechado**: a mensagem aparece no campo, mas a aba ou o acordeão não se abre sozinho.

## Testes

- `tests/integration/acf.php` — rotas, validação, gravação e permissões de cada objeto, as colunas das listas, e que salvar o objeto pelo WordPress não apaga os campos:

  ```
  wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/acf.php
  ```

- `app/src/modules/acf/acf.test.ts` — lógica condicional, layout e valores.
- `app/e2e/acf.e2e.ts` — cada tela, com os grupos de `app/e2e/support/acf-groups.php`. O ACF não é instalado pelos specs: sem ele, tudo ali é pulado.
