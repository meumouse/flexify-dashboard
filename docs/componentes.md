# Kit de componentes

Componentes Vue 3 com as receitas do design system (TailAdmin). Ficam em `app/src/ui`, um arquivo por componente, e são importados um a um:

```ts
import Button from '@/ui/Button.vue';
import Table, { type TableColumn } from '@/ui/Table.vue';
```

Cada prop, evento e slot tem TSDoc no próprio arquivo: é a referência que o editor mostra. Esta página é o mapa.

Uma vitrine com todos eles fica em **Flexify Dashboard → Design System** (`admin.php?page=flexify-dashboard-design-system`), disponível só em ambiente de desenvolvimento (`WP_ENVIRONMENT_TYPE` igual a `local` ou `development`) ou pelo filtro `flexify-dashboard/design-system/enabled`. O e2e `design-system.e2e.ts` roda o axe nela nas três larguras.

> Código de tela usa estes componentes, nunca controle HTML cru. A regra e a lista do que é proibido estão em [AGENTS.md](../AGENTS.md).

## Campos

Todo campo vai dentro de um `FormField`, que dá rótulo, dica, erro e obrigatoriedade e passa ao controle o `id` e o `aria-describedby` (`provide`). Fora de um `FormField`, o controle precisa de `ariaLabel`.

| Componente | Valor (`v-model`) | Principais props | Observações |
|---|---|---|---|
| `FormField` | — | `label`, `hint`, `error`, `required`, `group`, `inline` | `group` vira `fieldset` com `legend`, para `RadioGroup` ou vários `Checkbox`. |
| `Input` | `string \| number` | `type`, `icon`, `size`, `placeholder`, `min`/`max`/`step`, `inputmode`, `enterkeyhint`, `autocomplete` | Slot `end` para um botão dentro do campo. |
| `DatePicker` | `string` (`YYYY-MM-DD`; com `time`, `YYYY-MM-DDTHH:MM`) | `min`, `max`, `time`, `size`, `disabled` | Campo digitável na ordem do idioma do painel, com calendário próprio em `popover` (sheet no celular). Substitui `type="date"` e `datetime-local`. |
| `DateRangePicker` | `{ from, to }` (`YYYY-MM-DD`) | `presets` (`{ value, label, from, to }`), `preset`, `min`, `max`, `clearable`, `align` | Atalhos de período ao lado de dois meses. Atalho aplica na hora; dias escolhidos à mão, no botão. Evento `change(range, preset)`. |
| `Calendar` | `month` (`Date`) | `start`, `end`, `preview`, `min`, `max` | O mês que os dois acima desenham; eventos `pick` e `hover`. A aritmética está em `@/shared/dates/calendar`. |
| `PasswordInput` | `string` | `showStrength`, `autocomplete`, `minlength` | Mostrar/ocultar e medidor de força. |
| `PhoneInput` | `string` (E.164, `+5511961234567`) | `defaultCountry`, `mobileOnly`, `size`; `v-model:valid` | Sobre o intl-tel-input, carregado por `import()` com o CSS e os dados de validação. |
| `OtpInput` | `string` | `length`, `size`, `disabled` | Uma caixa por dígito sobre um campo só (`one-time-code`). Emite `complete` com o código. |
| `Textarea` | `string` | `rows`, `maxlength`, `monospace` | |
| `CodeEditor` | `string` | `filename`, `minHeight`, `disabled`, `ariaLabel` | CodeMirror 6, carregado por `import()` com um chunk por linguagem. O editor é escuro nos dois esquemas do painel. A extensão de `filename` escolhe o realce: PHP, CSS, JS, JSX/TSX, TypeScript, Vue e HTML; qualquer outra (e `.txt`) é texto puro no mesmo editor. Enquanto a biblioteca não chega, ou se ela falhar, o conteúdo fica num `Textarea`. |
| `Select` | `string` | `options` (`{ value, label, meta? }`), `placeholder`, `searchable`, `size` | Lista própria em `popover`, não `<select>`. |
| `EntityPicker` | `string[]` | `options`, `placeholder` | Escolher vários de uma lista conhecida. Para buscar no servidor, veja `UserPicker` em `modules/users`. |
| `Checkbox` | `boolean` | `label`, `description`, `disabled` | |
| `RadioGroup` | `string` | `options`, `inline` | |
| `Switch` | `boolean` | `label`, `disabled` | |
| `Segmented` | `string` | `options`, `label`, `size` | Poucas opções lado a lado (período de um relatório). |
| `Slider` | `number` | `min`, `max`, `step`, `format` | |
| `ColorPicker` | `string` | | Seletor do sistema. |
| `FileUpload` | — | `accept`, `maxBytes`, `multiple`, `variant`, `label`, `hint` | Arrastar ou clicar; arquivo fora do `accept` ou do tamanho é recusado com aviso. |
| `RichText` | `string` (HTML) | `placeholder`, `minHeight`, `ariaLabel` | Tiptap, carregado só pelas telas que o usam (o orçamento de bundle confere). A área cresce com o texto e pode ser redimensionada na vertical pelo canto, como um `textarea`; `minHeight` é o piso. |
| `SearchBox` | `string` | `label`, `delay` | Mostra o que se digita na hora e avisa a lista depois da pausa (`delay` 0 para lista filtrada em memória). |

## Ações e navegação

| Componente | Principais props | Observações |
|---|---|---|
| `Button` | `variant`, `size`, `icon`, `iconEnd`, `loading`, `block`, `to` / `href` | `to` vira `RouterLink`, `href` vira `<a>`. |
| `IconButton` | `icon`, `label`, `variant`, `size`, `round`, `tooltip` | `label` é o nome acessível e o tooltip. |
| `Link` | `to` / `href`, `target`, `muted` | |
| `Dropdown` | `items` (`DropdownItem`), `label`, `icon`, `align`, `width`, `sheet` | Menu em `popover` com setas, Home/End. Item com `tone` ganha um ponto da cor do status antes do rótulo. Item com `checked` é de liga/desliga (`menuitemcheckbox` com `aria-checked`), para menus como o de cartões visíveis da assinatura. Slot `trigger` para o próprio botão; `sheet` vira painel de baixo no celular. |
| `BulkActionsMenu` | `actions` (`{ id, label }`), `loading`; evento `select` | O menu *Mais ações* de uma lista: as ações em massa que ela não escreveu, registradas por outros plugins. Não desenha nada quando não há nenhuma. |
| `Popover` | `v-model:open`, `align`, `placement`, `width`, `role`, `label`, `sheet` | Para conteúdo que não é menu. |
| `Tabs` | `v-model`, `tabs`, `variant`, `stretch`, `label` | Navegação por setas. |
| `NavMenu`, `NavItem` | `items`, `activeId`, `orientation`, `variant`, `groups` | Usados pela casca. |
| `Breadcrumb` | `items` | Normalmente vem da casca, pelo `PageHeader`. |
| `Pagination` | `v-model` (página), `totalPages` | |
| `LoadMore` | `shown`, `total`, `loading`, `label`; evento `more` | |
| `CommandPalette` | `v-model:open`, `v-model:query`, `groups`, `loading` | A busca ⌘K da casca. |
| `ActionBar` | | Ações no fim de um formulário (Cancelar, Salvar). No celular gruda no rodapé enquanto o formulário rola, acima da barra inferior. |

## Estrutura e dados

| Componente | Principais props | Observações |
|---|---|---|
| `PageHeader` | `title`, `description`, `back`; slot `actions` | O `h1` da tela. No celular entrega título e "Voltar" à barra do topo. |
| `Section` | `title`, `description`; slot `actions` | `h2`. |
| `Card` | `title`, `description`, `flush`, `tag`; slots `actions`, `footer` | `h3`. |
| `CardColumns` | `columns` (`{ main, side }`), `labels`, `hidden`, `locked`; evento `arrange`; um slot por id de cartão, mais `main-end` e `side-end` | As duas colunas de uma tela de detalhe ou edição (principal com 2/3 a partir de `@5xl`), na ordem que o usuário deu. Cada cartão ganha uma alça no topo: arrastar (de tablet para cima), setas ↑↓ na mesma coluna e ←→ para a outra. A ordem do DOM é a da tela; cada movimento é anunciado. Cartão oculto continua montado (`v-show`); id sem slot ou com slot vazio não desenha nada. Cartão em `locked` não troca de coluna (lá ele montaria de novo). Use com `useScreenLayout`. |
| `CardArranger` | `cards` (`ArrangerCard`); eventos `toggle`, `step`, `reset` | O botão "Organizar cartões" do cabeçalho: painel com os cartões por coluna, um interruptor para mostrar ou esconder (menos nos fixos) e Subir/Descer — o caminho do celular, onde a alça some. "Restaurar a disposição padrão" esquece a escolha. |
| `Table` | `columns` (`TableColumn`), `rows`, `rowKey`, `loading`, `caption`, `error`; slots `cell-<key>`, `empty` | Tabela de verdade a partir de `@3xl` do contêiner; abaixo disso, lista de cartões (`hideOnMobile` tira uma coluna do cartão). `error` diz por que as linhas não vieram, e sem linhas toma o lugar do estado vazio. |
| `ExtensionCell` | `column`, `html`, `loading` | A célula que outro plugin imprimiu numa coluna que ele acrescentou à lista: HTML já reduzido pelo servidor, esqueleto enquanto não chega, travessão quando vazia. |
| `ExtensionFragment` | `name`, `html`, `as` | O que outro plugin imprimiu, para leitura, num gancho da tela nativa: HTML já reduzido pelo servidor. Não rende nada quando vazio. Dentro de `ul` use `as="li"`; nunca dentro de `dl`. |
| `ExtensionFields` | `v-model` (valores), `groups`, `classicUrl`, `columns` | Os campos que outros plugins acrescentam a um objeto, desenhados com o kit dentro de um formulário que grava tudo junto. |
| `ExtensionFieldsCard` | `target` (`{ scope, id, type }` ou `null`), `title`, `classicUrl`, `plain`; evento `saved` | Os mesmos campos como seção que grava sozinha. `plain` tira o cartão, para uso dentro de um diálogo. Não rende nada sem campos. |
| `List` | `items`, `divided`; slot `item` | |
| `DescriptionList` | `items`, `columns` | Pares rótulo/valor de um detalhe. |
| `Timeline` | `items`; slot `item` | |
| `FilterChips` | `chips` (`{ key, label, remove }`); evento `clear` | Os filtros em uso, cada um removível. |
| `MetricCard` | `label`, `value`, `icon`, `trend`, `trendLabel`, `hint`, `sparkline`, `to` | |
| `StatTile`, `TrendBadge` | | Número com rótulo; variação com seta e cor. |
| `Progress` | `value`, `label`, `tone`, `size`, `display` | `role="progressbar"`. |
| `UploadRow` | `name`, `detail`, `icon`, `phase`, `sent`, `status` | A linha de um arquivo num diálogo de upload: a barra enche enquanto ele sobe (`uploading`), uma faixa corre enquanto o servidor trabalha (`processing`) e o resultado fica escrito embaixo. Slot `actions` para remover e tentar de novo. Usada no upload de plugins e de mídia. |
| `NavigationProgress` | `active`, `label`, `delay` | A barra fina no topo da janela enquanto a próxima tela chega. `<progress>` nativo; não mede nada, anda cada vez mais devagar e fecha quando `active` desliga. Abaixo de `delay` (120 ms) não aparece. Quem usa é a casca. |
| `Badge` | `tone`, `icon` | |
| `Avatar`, `UserCard`, `ProfileHeader` | `name`, `src` / `avatar`, `email`, `size` | Iniciais quando não há imagem. |
| `Accordion` | `title`, `description`, `v-model:open` | |
| `CopyValue` | `value`, `label` | Valor com botão de copiar. |
| `DeletingOverlay` | `label` | O que um cartão mostra enquanto o que ele representa é excluído (plugin, tema): faixa no topo e o aviso no meio, anunciado como status. O cartão é `relative` e esmaece o próprio conteúdo, `inert`, por baixo. |
| `Divider`, `Skeleton`, `Spinner`, `EmptyState` | | `Skeleton` aceita `width`/`height` em qualquer unidade CSS; use as alturas de linha da escala (`var(--fd-text-xl-leading)`) para o esqueleto ocupar o mesmo lugar do texto. |

## Sobreposições e avisos

| Componente | Principais props | Observações |
|---|---|---|
| `Modal` | `v-model:open`, `title`, `description`, `size`, `persistent`; slot `footer` | `<dialog>` com `showModal()`. |
| `Drawer` | `v-model:open`, `title`, `side`, `width`; slot `footer` | Painel lateral, também `<dialog>`. |
| `ConfirmDialog` | `v-model:open`, `title`, `message`, `confirmLabel`, `danger`, `loading`; evento `confirm` | Para confirmação no meio de um formulário; no resto, `useConfirm`. |
| `Tooltip` | `text`, `placement`, `describe` | Envolve o elemento. Com `describe` falso não vira descrição acessível (quando repete o nome). |
| `Notice` | `tone`, `title`, `dismissible`, `plain` | Aviso dentro da tela. Com `plain` é desenhado como um toast (cartão neutro, só o ícone leva a cor do tom): para listas de mensagens, como as notificações. |
| `Banner` | `text`, `tone`, `actionLabel`, `actionUrl`, `dismissible` | Faixa no topo. |
| `ToastStack` | — | Pilha no canto inferior direito, no modelo do Sonner: o mais novo na frente, abre em lista sob o ponteiro ou o foco (e pausa a contagem), fecha deslizando no toque. Desenhado pela casca; telas usam `useToasts`. |

## Ícones

`Icon` recebe `icon` (nome do Boxicons, como `cart`, ou uma referência completa), `size` e `label` (sem `label` o ícone é decorativo). Os ícones vêm de um registro estático em `ui/icons/registry.ts`, que só embute os que são usados: ícone novo entra no registro.

## Composables

Comportamentos reaproveitáveis, em `app/src/composables`:

| Composable | Para quê |
|---|---|
| `useConfirm()` | `await confirm({ title, message, confirmLabel, danger })` → `boolean`. Desenhado pela casca. |
| `useToasts()` | `success`, `error`, `info`, `warning` (mensagem, `{ title, timeout, actions }`). Erro fica até ser fechado. `actions` é opcional: `{ label, onClick, primary? }`; o clique roda a ação e fecha o toast. |
| `useMediaPicker()` | Abre a biblioteca de mídia nossa (`wp/v2/media`); opções `title`, `button`, `multiple`, `type`; devolve `{ id, src, url, title, alt }[]`. |
| `useRouteFilters(defaults)` | Filtros de uma lista no endereço (`#/?status=draft&page=2`): `{ filters, setFilters }`. Valor igual ao padrão sai do endereço. |
| `useGoBack()` | Volta para a lista de onde se veio, ou para `fallback` quando a página abriu direto no detalhe. |
| `useUnsavedChanges(dirty, { message, confirmRouteLeave })` | Pergunta antes de perder uma edição: ao sair da página e, por padrão, ao trocar de rota. |
| `useSelection(visible)` | Linhas marcadas para ação em massa, entre as visíveis. |
| `useListExtensions({ list, type }, ids, { rootKey, columns, onDone })` | O que outros plugins acrescentam à lista nativa: `columns`, `cell(id, key)`, `bulkActions`, `run(id, ids)`, `rowActions(id)` e `states(id)`. Desenhe com `ExtensionCell` e `BulkActionsMenu`. Veja [wordpress.md](wordpress.md#o-que-outros-plugins-acrescentam-às-listas). |
| `useFragments({ region, id, tab }, { rootKey, enabled })` | O que outros plugins imprimem nos ganchos de leitura de uma tela: `slot(name)`, `tabs`, `refetch`. Desenhe com `ExtensionFragment`. Veja [wordpress.md](wordpress.md#o-que-outros-plugins-imprimem-nas-telas). |
| `useExtensionFields(target)` | Os campos de terceiros de um objeto: `groups`, `draft`, `dirty`, `busy`, `reset` e `save(id?)`. Desenhe com `ExtensionFields`. |
| `useScreenLayout(screen, cards, { reveal, locked })` | Os cartões de uma tela de detalhe ou edição como o usuário os dispôs: `columns`, `hidden`, `locked`, `labels` e `arrange` para o `CardColumns`; `arranger`, `toggle`, `step` e `reset` para o `CardArranger`. Cada cartão diz a coluna padrão e se é `fixed` (move, mas não some). `reveal` mostra cartões ocultos com erro. Guardado na meta do usuário. Veja [wordpress.md](wordpress.md#cartões-nas-telas-de-detalhe-e-edição-mostrar-esconder-e-reordenar). |
| `useCardVisibility(screen, cards)` | Só mostrar e esconder, para telas que não reordenam (detalhe da assinatura): `shows(id)`, `items` para um `Dropdown` e `toggle(id)`. Mesma meta do `useScreenLayout`. |
| `useSearchDraft(read, write)` | Caixa de busca que escreve no filtro depois da pausa e segue o filtro quando ele muda por fora. |
| `useMediaQuery`, `useModalDialog`, `useAnchoredPopover`, `useTypingFocus` | Peças dos componentes do kit. |

Sem Vue, em `app/src/core/tasks.ts`: `debounce`, `runInSequence` (uma requisição por item, em sequência, contando as falhas) e `dateTimeText`.

## Regras

- **Strings visíveis** usam `__`, `_n` e `sprintf` de `@/core/i18n` (o domínio já é o do plugin).
- **Ids e chaves de injeção** usam o prefixo `fd-` e `useId()`. O teste de padrão recusa sobras do kit do Account Genius (`ag:`, `--ag-*`, `ag-`).
- **Variáveis de cor** do kit são `--fd-ui-*`, declaradas em `ui/styles/components.css`. Variável lida e não declarada é pega por teste: sem valor, ela some em silêncio (foi assim que o hover do botão primário ficou branco).
- **Listas longas** usam a classe `defer-offscreen` com `[--fd-defer-size:<altura do item>]`: do 13º item em diante o navegador só desenha perto da tela.
- **Teste de tela** monta com `mountScreen` de `app/tests/screen.ts` (rotas em memória, Pinia, Pinia Colada) depois de `printBoot()`, e limpa com `cleanScreen()`.
