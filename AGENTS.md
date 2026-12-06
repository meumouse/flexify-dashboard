# AGENTS.md — diretrizes e padrões do Flexify Dashboard

Este arquivo é a fonte única das regras do projeto. Vale para pessoas e para agentes.
Quando uma regra aqui conflitar com o que o código faz hoje, **a regra ganha** e o código está em dívida.

---

## 1. Arquitetura

**API First.** O frontend nunca lê a tela; lê a API.

- **Frontend:** Vue 3 + TypeScript 6, Pinia (com Pinia Colada para dados do servidor), Tailwind CSS v4, Vite. Fica em `app/src`. Referência visual: [TailAdmin](https://demo.tailadmin.com/). O plano que levou a ele está em [docs/planejamento-frontend-vue.md](docs/planejamento-frontend-vue.md).
- **Backend:** PHP expondo rotas REST. Fica em `admin/src/Rest`, namespace `MeuMouse\Flexify_Dashboard\Rest`.
- **Namespace REST:** `flexify-dashboard/v1`. Rotas do núcleo (`wp/v2/…`) e do WooCommerce (`wc/v3/…`) são usadas direto quando dão conta.
- **Quando o WordPress não fornece a rota que a tela precisa, ela é construída** em `admin/src/Rest`, com `permission_callback`, sanitização dos argumentos e paginação nos cabeçalhos `X-WP-Total` / `X-WP-TotalPages`.

**É proibido ler dados do DOM.** Nada de `DOMParser`, nada de `querySelector` em markup do WordPress para extrair informação, nada de raspar página escondida, nada de mover markup do WordPress para dentro da nossa interface. Se o dado não tem rota, a rota é criada.

Isso vale para tudo, sem exceção — inclusive a barra `#wpadminbar`, que é lida do `WP_Admin_Bar` e desenhada por componente nosso como qualquer outra coisa.

**O que não é leitura de DOM**, para não confundir: usar um elemento como ponto de montagem, mover `#wpcontent` para dentro da casca (é o que a casca faz), ou limpar HTML que veio da API antes de renderizar. O que se proíbe é tirar *informação* de markup.

**De onde o dado vem.** Quando a tela já está no admin e o dado é daquela tela, o PHP **imprime JSON na página** num `<script type="application/json">` — menu, avisos e barra fazem assim. Custa o mesmo que o markup custava e desenha na primeira pintura, sem request. A rota REST existe em paralelo, para quem precisa do mesmo dado fora de uma página do admin. Ler esse `<script>` nosso não é ler o DOM do WordPress: é o mesmo que `wp_localize_script`, com outra forma.

**O que não cabe em rota.** Um dado que só existe dentro de uma requisição do admin não vira rota REST, porque `is_admin()` é falso ali e metade dos plugins não registra nada. É o caso da lista de posts: as colunas vêm de `WP_List_Table`, e o WooCommerce carrega a classe que adiciona as dele atrás de `if ( $this->is_request( 'admin' ) )`. Nesses casos o endpoint fica onde está e devolve **JSON e nada em volta** — o que se corrige é o cliente parar de abrir um documento para achar o dado.

É o caso do menu também: construí-lo fora do admin exige `require wp-admin/menu.php`, que termina numa checagem de permissão com `wp_die( 403 )` sobre globais que a requisição REST não tem — e, passando disso, devolveria um menu sem o WooCommerce e sem o próprio plugin. **Resposta parcial em silêncio é pior que resposta nenhuma:** a rota não existe, e o motivo está escrito na classe. A barra, que não depende de nada disso, tem rota e responde.

**Endpoint que devolve JSON não pode ter nada ecoando antes.** `print_column_headers()` existe pelo que ele registra, não pelo que escreve; o markup ia para o HTML da página escondida, onde ninguém olhava, e colado na frente de um `wp_send_json` quebra o `JSON.parse`. Em dúvida, `ob_start()` em volta da chamada.

Referências: [WordPress REST API](https://developer.wordpress.org/rest-api/reference/) · [WooCommerce REST API](https://developer.woocommerce.com/docs/apis/rest-api/)

---

## 2. Componentes

**Todo controle de interface é componente Vue do kit. Nunca se usa componente HTML legado** — nem controle nativo do navegador com estilo padrão, nem markup/classe de formulário do WordPress (`.button`, `.regular-text`, `.form-table`, `.wp-list-table`, `.check-column`…). Se o kit não tem o componente, ele é criado em `app/src/ui`; não se cai no HTML nativo "só desta vez". Código de tela não escreve controle HTML cru.

Proibido fora de `app/src/ui`:

```
<select>   <input type="checkbox">   <input type="radio">
<input type="range">   <input type="color">   <input type="file">
```

Data também não vem do navegador: `type="date"`, `datetime-local`, `month` e `week` são proibidos fora do kit, direto ou pelo `Input`. O calendário nativo tem outro desenho, fala o idioma do navegador e não o do painel, e não conhece período.

Classe que estiliza controle nativo (`accent-brand-500`) também não, pela mesma razão: ela só existe porque alguém usou o controle cru.

O lugar de um controle nativo é dentro do kit, em `app/src/ui`, embrulhado num componente. É lá que `<input>` e `<button>` nativos podem aparecer.

| Precisa de | Use |
|---|---|
| Escolher um de vários | `Select` |
| Escolher vários | `EntityPicker` ou `Checkbox` |
| Ligar/desligar | `Switch` |
| Valor numa faixa | `Slider` |
| Cor | `ColorPicker` |
| Texto, número, senha | `Input` |
| Um dia (e a hora) | `DatePicker` |
| Um período | `DateRangePicker` |
| Texto longo | `Textarea` |
| Texto formatado | `RichText` |
| Arquivo do disco | `FileUpload` |

**O `Checkbox` tem um desenho só:** quadrado `size-5` com `rounded-lg`; desmarcado, borda e fundo de campo; marcado, preenchido com a cor primária (`ui-primary`) e um tique branco de traço grosso e pontas arredondadas, centralizado. Seleção de linha em tabela, consentimento e lista de opções usam o mesmo componente — não existe segunda versão de checkbox.

**Sobreposições usam a plataforma.** Modal e sheet são `<dialog>` aberto com `showModal()`; menu, filtro e tooltip são `popover` posicionados por CSS anchor positioning. Nada de biblioteca headless, focus trap manual, `role="dialog"` em `<dialog>` ou trava de rolagem com `overflow: hidden` no `body`. Os detalhes de cada padrão estão nos guias do [modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance) (`dialog`, `navigation-drawer`, `viewport-aware-dropdowns`), consultados antes de escrever o componente.

**Rótulo:** todo campo vai dentro de um `FormField`, que dá a ele rótulo, dica, erro e obrigatoriedade. O `FormField` passa um contexto (`provide`) que o controle lê: o `id` que o `<label>` aponta e o `aria-describedby` da dica e do erro. Controle fora de `FormField` precisa de `ariaLabel`. Para um grupo (`RadioGroup`, vários `Checkbox`), use `FormField group`, que vira `fieldset` com `legend`.

**Estruturas legadas do WordPress** dentro das nossas páginas: a seção é ocultada e refeita com componentes. Se faltar rota para alimentar o componente, ela é criada (seção 1).

---

## 3. Como o código é escrito

**Código-fonte em inglês.** Nome de variável, função, classe, arquivo, e **todo comentário**. Vale para TypeScript, Vue, PHP e CSS. A documentação em `docs/` e este arquivo ficam em português; o código, não.

**Toda API pública tem TSDoc.** Componente do kit (cada prop e evento), store, composable, função de `core/` e o contrato de widgets dizem o que recebem, o que devolvem e o caso que não é óbvio. É a documentação que o editor mostra a quem vai usar a peça, e a que não envelhece longe do código.

**Comentário diz por quê, não o quê.** O código já diz o que faz. O comentário existe para o que não está escrito: a razão da escolha, o caso que obrigou aquela linha, a consequência de mudar.

```ts
// Bad: repeats the code.
// Loop over the posts and add them up.

// Good: says what the code cannot.
// The REST API has no batch route, so a bulk action is one request per post. They run in
// sequence: a hundred parallel writes is what takes a shared host down.
```

**Nada de menção a coprodução** — nem no código, nem em comentário, nem em mensagem de commit.

**Legível por gente.** Nome que se lê, função que cabe na cabeça, aninhamento raso. Se precisa de um comentário para explicar *o que* o trecho faz, o trecho está errado, não falta comentário.

---

## 4. SOLID e modularidade

Cada peça tem uma razão para existir e um motivo para mudar.

- **Responsabilidade única.** Um componente desenha; um hook busca dado; um módulo puro calcula. Quando os três estão no mesmo arquivo, a parte que dá para testar fica refém da que não dá. É por isso que a aritmética mora separada — `imageEdits.ts`, `menuEdits.ts`, `variationCombos.ts` — e tem teste próprio.
- **Aberto para extensão.** Variação nova entra por prop ou por registro, não por `if` novo no meio do componente.
- **Substituição.** Componente do kit aceita as props do elemento que ele embrulha, para poder ser usado onde o elemento seria.
- **Interface enxuta.** Props que ninguém usa não existem. Hook não devolve o que a tela não pede.
- **Inversão de dependência.** Tela fala com o cliente de `core/api`, não com `fetch`. Tela fala com `useConfirm()`, não com `window.confirm`.

**Reaproveite antes de escrever.** Antes de criar componente, composable ou método: procure. O kit (`@/ui`) tem os componentes, `@/composables` os comportamentos, `@/shared` o que não é de framework nenhum. Terceira repetição de um trecho é sinal de que ele vira peça — a segunda, não necessariamente.

Toda lista usa as mesmas peças: filtros no endereço com `useRouteFilters`, volta do detalhe com `useGoBack`, edição protegida com `useUnsavedChanges`, seleção com `useSelection`, busca com `SearchBox` ou `useSearchDraft`, ação em massa com `runInSequence` (`@/core/tasks`). A lista está em [docs/componentes.md](docs/componentes.md).

**Onde cada coisa mora**

| Camada | Lugar | O que pode |
|---|---|---|
| Kit de UI | `app/src/ui` | HTML nativo, nenhuma regra de negócio, nenhuma chamada de rede |
| Gráficos | `app/src/charts` | Desenhar séries; nenhuma chamada de rede |
| Núcleo | `app/src/core` | Cliente REST, dados que o PHP imprime, i18n, erros |
| Estado | `app/src/stores` | Pinia: sessão, preferências, casca, layout do dashboard |
| Comportamentos | `app/src/composables` | Lógica reaproveitável de Vue, sem desenho |
| Casca | `app/src/shell` | Sidebar, barra superior, busca, avisos, barra inferior e gaveta do celular |
| Widgets | `app/src/widgets` | Registro e renderizadores de widgets do dashboard |
| Telas | `app/src/modules/<tela>` | Compõe kit, stores e composables; não desenha controle cru |
| Telas montáveis | `app/src/screens` | Uma por tela: exporta `mount(options)`, que lê o boot e monta. Quem chama é a entrada (a página carregou a tela) ou a casca (trocou de tela sem recarregar) |
| Entradas | `app/src/entries` | Uma por tela do wp-admin; só chama o `mount` da tela |
| Sem framework | `app/src/shared` | Cálculo puro, reaproveitado por qualquer lado |
| Rotas REST | `admin/src/Rest` | Permissão, sanitização, resposta |

**WooCommerce é opcional.** Tudo o que depende dele mora em `modules/woocommerce` (e no PHP, atrás de `class_exists( 'WooCommerce' )`): rotas, entradas, itens de menu e widgets. Sem o WooCommerce nada disso é registrado nem baixado, e o resto do painel funciona igual.

### Navegação entre telas

Ir de uma tela nossa para outra **não carrega um documento**: a casca troca a tela dentro de `#wpcontent` e mostra uma barra de progresso no topo (`shell/navigation/host.ts`). O plano está em [docs/planejamento-spa.md](docs/planejamento-spa.md). O que isso exige de quem escreve uma tela:

- **A tela é montável.** `app/src/screens/<tela>.ts` exporta `mount(options)`; a entrada só o chama. Tudo o que a tela lê para começar (`bootData`, `bootJson`, o endereço) é lido **dentro do `mount` ou de um componente**, nunca no escopo do módulo: o módulo é avaliado uma vez por documento, e a tela é montada a cada visita.
- **Nada de estado em nível de módulo** numa tela. Store do Pinia sim: a casca descarta as stores da tela quando ela sai e mantém o cache do Pinia Colada, que é o que faz uma lista reaberta desenhar na hora.
- **Todo endereço continua sendo um endereço real do wp-admin.** Recarregar, abrir em outra aba ou colar o link tem que funcionar; a rota de dentro da tela vai no hash.
- **O que a tela precisa do PHP viaja com ela.** O que a página imprime (atributos da tag da tela, blocos JSON) é o mesmo que o endereço responde quando a casca pede com o cabeçalho `X-Flexify-Screen` (`Pages\ScreenContext`). Bloco novo entra por `get_boot_json()` ou `get_extra_json()`, nunca por `echo` solto: o que só é ecoado não chega na troca sem recarga.
- **Quem muda o menu ou a barra avisa a casca.** Os dois são da requisição que imprimiu a página; uma tela que muda o que eles mostram sem sair dela (ligar ou desligar um plugin) chama `markShellDataStale()` (`core/shellData`), e a casca pede os dois de novo ao endereço da página, sem remontar a tela.
- **Tela nova entra em dois lugares:** uma regra em `shared/navigation/screens.ts` (o endereço) e um carregador em `shell/navigation/loaders.ts` (o código). Sem isso ela funciona, com carga de página.
- **Navegar por código** para outra tela: um `<a href>` basta, a casca intercepta o clique. `location.assign` fica para o que é mesmo sair do documento: login, download, recarga proposital.
- **Na dúvida, carga completa.** Tela nativa, de outro plugin, endereço com `action`, resposta inesperada do servidor: a casca manda o navegador para o endereço, como era antes. Não se busca o HTML de outra página para trocar o conteúdo — é leitura de markup (seção 1).

---

## 5. Visual

### Prefixo `fd:`

**Toda classe utilitária do Tailwind leva o prefixo `fd:`**, antes de qualquer variante: `fd:flex`, `fd:rounded-lg`, `fd:dark:hover:bg-white/5`, `fd:group` com `fd:group-hover:…`. Vale em template, em string de script e em `@apply`. O prefixo é ligado num lugar só (`prefix(fd)` em `app/src/assets/css/tailwind.css`) e o build **só gera classe prefixada**: uma classe escrita sem ele não desenha nada, e não avisa.

O motivo é o CSS dos outros. Um plugin que carrega utilitários sem escopo e com `!important` (Tailwind com `important: true`, os utilitários do Bootstrap) ganha de qualquer regra nossa, em qualquer ordem de camada: com `!important` a ordem das camadas se inverte, e a `wordpress-base`, que é a mais baixa, passa a ser a mais forte. Foi assim que o `.bg-white` de um plugin deixou a sidebar branca no modo escuro. Contra isso não há camada que resolva; o que resolve é o seletor deles não casar com o nosso elemento, e `.bg-white` não casa com `fd:bg-white`.

O que **não** leva prefixo: nome de classe nosso que não é utilitário (`fd-topbar`, `flexify-dashboard-isolation`, `active`), a classe `dark` do esquema de cor e classe de terceiros (`dashicons`, `ab-icon`).

Neste documento os nomes aparecem sem o prefixo, para caberem nas tabelas: onde se lê `rounded-lg`, escreve-se `fd:rounded-lg`.

### Raios

Quatro valores. Mais que isso é ruído.

| Classe | Onde |
|---|---|
| `rounded-sm` | badges e pills pequenos |
| `rounded-lg` | controles: botões, campos, itens de menu |
| `rounded-xl` | blocos dentro de um card |
| `rounded-2xl` | o card |
| `rounded-full` | só avatar e indicador circular |

Fora da escala não se usa: nada de `rounded`, `rounded-md`, `rounded-3xl` ou valor arbitrário.

Variar o lado **de um valor da escala** é permitido quando a forma pede — `rounded-t-2xl` no topo de um card com imagem, `rounded-s-2xl` num painel encostado na borda. O que é fixo é a escala, não o lado.

### Tipografia

**Um tamanho por tag**, em `app/src/assets/css/typography.css`. Vale no wp-admin inteiro:

| Tag | Tamanho | Classe | Variável |
|---|---|---|---|
| `h1` | 24px | `text-title-xs` | `--fd-title-xs` |
| `h2` | 20px | `text-theme-xl` | `--fd-text-xl` |
| `h3` | 16px | `text-theme-md` | `--fd-text-md` |
| `h4` | 14px | `text-theme-sm` | `--fd-text-sm` |
| `h5`, `h6` | 12px | `text-theme-xs` | `--fd-text-xs` |
| `p` | 14px | `text-theme-sm` | `--fd-text-sm` |
| `small` | 12px | `text-theme-xs` | `--fd-text-xs` |

A escada está ancorada no kit: `PageHeader` usa `h1` (o título da tela, como no wp-admin), `Section` usa `h2` e `Card` usa `h3`, então a ordem dos títulos acompanha o aninhamento — página, seção, cartão.

**Contraste.** As cores do kit passam no AA do WCAG (4,5:1 para texto normal). Por isso a cor primária usada em preenchimento e texto é o passo 600 do acento, não o 500 que dá nome a ele (`#008aff` com texto branco fica em 3,5:1), e os tons de status são os passos 700 do TailAdmin. O axe do e2e cobra isso nos dois esquemas de cor.

O arquivo é importado **duas vezes**, porque uma camada só não cobre os dois lados do admin: `layer(base)` em `globals.css` para as telas nativas, e `layer(fd-isolation-scope)` em `_base.css`, **depois do preflight**, para as nossas. O preflight do Tailwind achata todo heading em `font-size: inherit` numa camada acima de `base`; sem a segunda importação a escada morre justamente onde a interface vive.

**Isso sobrepõe CSS de terceiros, de propósito.** `Plugin::layer_wordpress_styles()` joga todo `<link rel=stylesheet>` da página na camada `wordpress-base`, que fica **abaixo** de `base` — então a regra por tag ganha do núcleo do WordPress e dos outros plugins. Quem precisa do próprio tamanho ainda consegue, por `<style>` inline (que não é colocado em camada) ou `!important`. Não escreva "baixa especificidade" aqui: a camada manda mais que a especificidade.

Dentro de componentes, use a escala de classes do design system (`text-theme-2xs`, `text-theme-xs`, `text-theme-sm`, `text-theme-md`, `text-theme-lg`, `text-theme-xl`, `text-title-*`). **Não** use a escala crua do Tailwind (`text-sm`, `text-base`, `text-2xl`…) — ela existe no Tailwind mas não é a escala deste projeto.

**Em CSS nosso, use a variável `--fd-*`, nunca `--text-*`.** O bloco do Tailwind é `@theme inline reference`: ele embute o valor nas classes e **não publica** `--text-theme-sm` em lugar nenhum, então `font-size: var(--text-theme-sm)` não resolve nada. A escala de verdade mora em `:root`, em `globals.css`, como `--fd-text-sm` e `--fd-text-sm-leading` — mesmo arranjo da paleta (`--fd-base-*`). `rem` solto também não.

---

## 6. Responsividade

Toda tela trabalhada é verificada em **três larguras**: 375px (celular), 768px (tablet), 1440px (desktop).

O que se espera em cada uma:

- **375px:** sem rolagem horizontal. Tabela vira lista — o `Table` já faz isso sozinho, pelo tamanho do contêiner, e `hideOnMobile` tira uma coluna do cartão. Filtros empilham. Ações viram menu. Modal ocupa a tela.

Duas armadilhas que já custaram caro aqui:

- **`flex-1` tem base 0**, então um irmão que não encolhe nunca força a quebra de linha: o outro lado é espremido até sumir em vez de descer. Em tela estreita, use `w-full sm:w-auto` em vez de confiar no `flex-wrap`.
- **Largura mínima de coluna** (`min-w-64`) serve à tabela e atrapalha o cartão. Prefixe com o breakpoint: `sm:min-w-64`.
- **768px:** duas colunas onde fazia sentido ter duas.
- **1440px:** o layout cheio.

"Funciona no meu monitor" não é verificação. Abrir nas três é — e o e2e abre: os três projetos do Playwright são essas três larguras.

**No celular, o painel é um aplicativo.** Barra inferior com os destinos principais, sheet para o resto, lista → detalhe em pilha com voltar por gesto, áreas seguras (`env(safe-area-inset-*)`), `dvh` e alvos de toque de 44 px ou mais. Componentes se adaptam ao próprio espaço com **container queries**; `@media` fica para o que é de fato da janela (a casca).

### Navegadores

Recurso **Baseline widely available** é usado sem fallback. Recurso **Baseline newly available** é usado com o fallback que o guia do modern-web-guidance indicar para ele, e só se esse fallback não passar de umas 20 linhas e não trouxer dependência; se passar, a solução é outra. Antes de usar um recurso de plataforma novo, consulte o guia dele:

```bash
npx -y modern-web-guidance@latest search "<o que vai construir>"
npx -y modern-web-guidance@latest retrieve "<id>"
```

### Desempenho

- **Biblioteca pesada chega por `import()`**, quando a tela precisa dela: gráfico grande, mapa, editor de texto. O orçamento (`app/build/budget.test.ts`, 140 kB de JS e 32 kB de CSS em gzip por tela) falha se uma delas entrar na primeira carga.
- **O esqueleto ocupa o lugar do que vem.** Mesma altura de linha (`var(--fd-text-*-leading)`), e o que vai aparecer com o dado (uma dica, a linha de "selecionar tudo") já tem o espaço guardado. Esqueleto de outro tamanho empurra a tela quando o dado chega; o e2e `performance.e2e.ts` cobra deslocamento de no máximo 0,1.
- **Lista longa usa `defer-offscreen`**, que deixa o navegador desenhar do 13º item em diante só perto da tela. Nunca no que aparece na primeira tela.

---

## 7. Como trabalhar

Destilado de [karpathy-guidelines](https://x.com/karpathy/status/2015883857489522876) (MIT).

### Pense antes de codar
- Declare suas premissas. Se não souber, pergunte.
- Se houver mais de uma leitura do pedido, apresente — não escolha calado.
- Se existe um caminho mais simples, diga. Discorde quando for o caso.

### Simplicidade primeiro
- Nada além do que foi pedido. Sem abstração para uso único, sem "flexibilidade" não solicitada, sem tratar erro impossível.
- Se escreveu 200 linhas e dava em 50, reescreva.

### Mudanças cirúrgicas
- Toque só no que precisa. Não "melhore" código vizinho, comentário ou formatação de passagem.
- Siga o estilo que está lá, mesmo discordando dele.
- Achou código morto não relacionado? **Avise, não apague.**
- Limpe o que a *sua* mudança deixou órfão — import, variável, função.
- O teste: toda linha alterada tem que remeter ao pedido.

### Critério verificável
Transforme a tarefa num alvo que se possa conferir:

- "Adicionar validação" → "escrever teste para entrada inválida e fazer passar"
- "Corrigir o bug" → "escrever teste que reproduz e fazer passar"

Para tarefa de vários passos, diga o plano antes: passo → como verifica.

---

## 8. Antes de commitar

```bash
npm run check      # vue-tsc, build, Vitest (com o orçamento de bundle)
npm run test:e2e   # Playwright no site local, com e sem WooCommerce
```

**Uma execução do Playwright por vez** — o estado de login e o setup do site são compartilhados, e duas execuções se apagam.

**Toda mudança de tela vem com e2e.** O spec abre a tela no WordPress de verdade, nas três larguras, faz o fluxo que mudou, roda o axe na parte que desenhamos e confere que não há rolagem horizontal. O e2e precisa de `FLEXIFY_DASHBOARD_WP_CLI` no `.env` da raiz (veja `.env.example`); ele cria um administrador de teste, liga ou desliga o WooCommerce e, no fim, devolve o site como encontrou.

PHP alterado: `php -l` em cada arquivo.

**Classe PHP nova: regenerar o autoload.**

```bash
cd admin && composer dump-autoload --classmap-authoritative
```

O autoload é `classmap-authoritative`: classe que não está no mapa **não é carregada**, mesmo com o PSR-4 configurado certinho. Esquecer isso não dá erro no `php -l` nem nos testes do front — dá fatal em toda carga de página. Já aconteceu.

String nova visível ao usuário: regenerar o POT e traduzir (`languages/`, veja [docs/desenvolvimento.md](docs/desenvolvimento.md)).

**Mensagem de commit sem linha de coautoria.**

---

## 9. Testes que seguram padrão

Alguns padrões aqui são verificados por teste, porque comentário não segura nada. Ficam em `app/tests/conventions`, leem o código como texto (`.vue`, `.ts`, `.js` de `app/src`) e falham dizendo o que usar no lugar:

- controle HTML cru, ou classe que estiliza controle nativo, fora de `app/src/ui`;
- campo de data do navegador (`type="date"` e parentes), direto ou pelo `Input`;
- raio fora da escala, ou tamanho de fonte da escala crua do Tailwind;
- classe utilitária sem o prefixo `fd:` — o teste pergunta ao próprio Tailwind se o nome é um utilitário, então pega template e script;
- `sr-only` direto num `<table>`: tabela ignora `height` e `overflow`, fica com a altura inteira fora do fluxo e o documento rola além do fim da página. A classe vai num `div` em volta;
- contêiner de rolagem (`overflow-auto`, `overflow-y-auto`, `overflow-x-scroll`…, em qualquer breakpoint) sem posição: um descendente `absolute` — todo rótulo `sr-only` é um — é posicionado contra um ancestral de fora, não rola junto e estica o documento até onde o conteúdo sem rolagem chegaria. `relative` vai no mesmo elemento; popover e `<dialog>` modal, que o navegador já deixa `fixed`, dizem `fixed`;
- atributo SVG camelCase escrito em kebab-case (`path-length`, `view-box`…): o Vue repassa o nome como está e o navegador o ignora sem aviso;
- sobra do kit do Account Genius (prefixo `ag:`, variáveis `--ag-*`, ids `ag-`);
- variável `--fd-ui-*` lida e não declarada (`css-variables.test.ts`);
- leitura de markup do WordPress (`DOMParser`, `#adminmenu`, `#wpadminbar`, `.notice`…);
- tela montada pela própria entrada (`mountScreen` ou `createApp` em `app/src/entries`), que a casca não consegue trocar sem recarregar.

Cada regra é uma função pura que roda duas vezes: sobre violações escritas no próprio teste, para **provar que pega alguma coisa**, e sobre a árvore real, onde não pode achar nada. Regra nova segue o mesmo formato. Um teste que varre a árvore errada passa sem olhar nada — por isso há também um teste que confere que o leitor achou arquivos.

---

## 10. Documentação

| Assunto | Arquivo |
|---|---|
| Design system e tokens | [docs/design-system.md](docs/design-system.md) |
| Componentes do kit | [docs/componentes.md](docs/componentes.md) |
| Arquitetura de CSS | [docs/arquitetura-css.md](docs/arquitetura-css.md) |
| Ambiente, build, traduções | [docs/desenvolvimento.md](docs/desenvolvimento.md) |
| API de cartões do painel | [docs/dashboard-card-api.md](docs/dashboard-card-api.md) |
| WooCommerce | [docs/woocommerce.md](docs/woocommerce.md) |
| WordPress (telas do núcleo) | [docs/wordpress.md](docs/wordpress.md) |
| Plugins de SEO (Rank Math, Yoast, All in One SEO) | [docs/seo.md](docs/seo.md) |
| Ganchos do WordPress e do WooCommerce nas telas | [docs/mapeamento-hooks.md](docs/mapeamento-hooks.md) |
| Plano de padronização | [docs/planejamento-padronizacao-ui-api.md](docs/planejamento-padronizacao-ui-api.md) |
| Navegação sem recarregar (concluído) | [docs/planejamento-spa.md](docs/planejamento-spa.md) |
| Plano da 2.1.0 em Vue (concluído) | [docs/planejamento-frontend-vue.md](docs/planejamento-frontend-vue.md) |
