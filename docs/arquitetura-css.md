# Arquitetura CSS

O frontend (`app/`) usa **Tailwind CSS v4** com o plugin `@tailwindcss/vite` e um plugin PostCSS próprio (`app/build/postcss-scope-layers.js`) que isola o CSS gerado do CSS nativo do WordPress.

## Arquivos

| Arquivo | Função |
|---|---|
| `app/src/assets/css/tailwind.css` | Configuração do Tailwind: tokens (`@theme`), variante `dark`, utilitários personalizados. **Não emite CSS** — pode ser usado com `@reference` em blocos `<style>` dos componentes Vue. |
| `app/src/assets/css/globals.css` | Variáveis globais (`--fd-base-*`, `--fd-accent-*`, tokens semânticos) e regras base. |
| `app/src/apps/css/_base.css` | Base de todos os apps Vue: preflight + utilitários escopados em `.flexify-dashboard-isolation`. |
| `app/src/apps/css/theme.css` | Carregado em todo o wp-admin: estilos das telas nativas. **Sem utilitários do Tailwind** (veja abaixo). |
| `app/src/apps/css/theme/*.css` | Estilos das telas nativas do WordPress/plugins dentro de `@layer fd-theme`. |

## Camadas e escopo

```
@layer wordpress-base   ← CSS do WordPress e de plugins (reescrito pelo PHP em Plugin::layer_wordpress_styles)
@layer fd-theme         ← theme.css (telas nativas)
@layer properties, base
@layer fd-isolation     ← apps Vue (preflight e utilitários prefixados com :where(.flexify-dashboard-isolation))
```

Regras escritas dentro de `@layer fd-isolation-scope` são prefixadas pelo plugin PostCSS e movidas para `fd-isolation`:

- `:where(.space-y-2 > :not(:last-child))` → `:where(:where(.flexify-dashboard-isolation) .space-y-2 > :not(:last-child))`
- `.fd\:hover\:bg-zinc-100:hover` → `:where(.flexify-dashboard-isolation) .fd\:hover\:bg-zinc-100:hover`
- seletores de elemento (preflight) recebem o prefixo no início.

**Utilitários com prefixo `fd:`.** O tema é importado com `prefix(fd)` (`assets/css/tailwind.css`), então toda classe utilitária é `fd:…` e as variáveis de tema que o Tailwind referencia viram `--fd-…` (`--fd-spacing`, `--fd-font-weight-medium`). A camada protege as nossas regras do CSS normal de outro plugin, mas não do `!important` dele: declaração `!important` inverte a ordem das camadas, e a `wordpress-base` é a primeira. Um `.bg-white { … !important }` de terceiros vencia o nosso `dark:bg-gray-900` na sidebar. Com o prefixo, o seletor deles não casa com os nossos elementos. Ao criar um token `--fd-*` novo em `:root`, confira que ele não repete o nome de uma variável de tema do Tailwind com o prefixo (`--fd-spacing`, `--fd-color-*`, `--fd-font-weight-*`, `--fd-leading-*`, `--fd-tracking-*`, `--fd-container-*`, `--fd-ease-*`, `--fd-blur-*`): o utilitário passaria a ler o seu valor.

**Utilitários só dentro do isolamento.** Não existe cópia dos utilitários para a página inteira. Ela já existiu (`#fd-body-holder`, na camada `fd-theme`) e quebrava plugins feitos com Tailwind: a camada `fd-theme` fica acima de `wordpress-base`, onde vai o CSS deles, e camada ganha de especificidade e de media query — o nosso `.flex-col` vencia o `lg:flex-row` do plugin, e o nosso `.transform` zerava o `translate-x-5` do botão liga/desliga. Markup nosso que precisa de utilitário fica dentro de um `.flexify-dashboard-isolation`; tela nativa se estiliza com seletor próprio em `theme/*.css`.

## Tokens em tempo de execução

As cores são variáveis RGB definidas em `:root` e sobrescritas pelas configurações:

- `zinc-*` → `rgb(var(--fd-base-*))`
- `brand-*` e `indigo-*` → `rgb(var(--fd-accent-*))`
- `rounded-sm|md|lg|xl` → derivados de `--radius`
- `font-sans` → `var(--fd-font-sans)`

## Build

```bash
npm run build:app
```
