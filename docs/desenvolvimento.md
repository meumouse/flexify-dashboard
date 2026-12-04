# Desenvolvimento

Passos para trabalhar no plugin a partir de um clone.

## Dependências

```bash
composer install --working-dir=admin
npm install
```

O npm é gerido **só na raiz**: `app/` e `languages/` são workspaces do `package.json` da raiz, com um
`node_modules` e um `package-lock.json` só, os dois na raiz. Não rode `npm install` dentro de
`app/` ou `languages/` — isso cria uma segunda árvore e um segundo lockfile que ninguém atualiza.
Dependência nova entra pelo workspace dela: `npm install <pacote> -w app`.

`admin/vendor/` **não é versionado** — o `composer.lock` fixa as versões, e o diretório é recriado
pelo comando acima.

O autoload usa `classmap-authoritative`: **toda classe nova exige `composer dump-autoload -o`**
dentro de `admin/`, senão ela não é encontrada.

## Build

```bash
npm run build:app   # só o frontend (app/dist)
npm run dev         # Vite em modo de desenvolvimento
npm run build       # pacote de release completo (scripts/build.mjs)
```

O `build` confere a versão (cabeçalho do plugin, `FLEXIFY_DASHBOARD_VERSION`, `package.json` e
`app/package.json` precisam concordar), roda `npm ci`, compila o app, instala o `admin/vendor` de
produção, regenera o `.pot`, compila as traduções e gera `release/flexify-dashboard-<versão>.zip`.
Cada etapa pode ser pulada com `--skip-app`, `--skip-composer`, `--skip-translations`,
`--no-install` ou `--no-zip` (`npm run build -- --skip-app`); `npm run build:fast` pula todas e só
remonta o pacote.

## Testes

```bash
npm run check      # vue-tsc, build e Vitest, nessa ordem
npm run test:e2e   # Playwright no site Local, com e sem WooCommerce
```

O `check` constrói antes de testar porque o Vitest também lê o build: `app/build/budget.test.ts`
soma, pelo manifesto do Vite, o JavaScript e o CSS que cada tela baixa antes de desenhar (gzip)
e falha acima de 140 kB e 32 kB. O mesmo teste confere que ApexCharts, Mapbox e o editor de texto
só chegam por `import()`. Sem build, ele é pulado.

O e2e `performance.e2e.ts` mede no navegador, no dashboard e na lista de pedidos: o tempo entre o
primeiro byte e a maior pintura (até 2 s), o deslocamento de layout (até 0,1) e a resposta a uma
troca de aba (até 200 ms).

Só uma execução do Playwright por vez: o estado de login (`%TEMP%/flexify-dashboard-e2e-state.json`),
a pasta `app/e2e/.results` e o setup/teardown do `fixtures.php` são compartilhados, e uma
execução apaga o estado da outra.

Os testes de integração com o WooCommerce rodam num site de desenvolvimento com o WooCommerce
ativo, dentro de uma transação revertida no final:

```bash
wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/woocommerce-rest.php
```

O do login com WhatsApp (`whatsapp-login.php`) roda num site **sem** o Joinotify: carrega um
substituto das duas classes que o login usa (`tests/integration/stubs/joinotify-otp.php`), que guarda
o código numa opção em vez de enviar. Com o Joinotify de verdade ativo o teste para, porque enviaria
códigos reais. O e2e do login usa o mesmo substituto, por um must-use plugin que a fixture escreve e
remove.

## Dados de demonstração

Para ter o que ver em todas as telas, o site de desenvolvimento pode ser preenchido com uma loja
de mentira (usa o mesmo `FLEXIFY_DASHBOARD_WP_CLI` do e2e):

```bash
npm run seed          # cria; se já existir, apaga e cria de novo
npm run seed -- off   # apaga
```

O que entra: usuários de cada papel, categorias, tags, mídia, posts e páginas em todos os estados,
comentários, menus, pedidos de privacidade e avisos; e, com o WooCommerce ativo, categorias, marcas,
atributos, 28 produtos de todos os tipos, avaliações, cupons, clientes, zonas de frete, alíquotas,
webhooks e um ano de pedidos em todos os status, já importados para o Analytics. A criação leva
alguns minutos, quase todos nos pedidos.

Tudo o que o seed cria leva a meta `_fd_seed` (ou fica anotado na opção `flexify_dashboard_seed`),
e é só isso que o `off` apaga. A única configuração alterada é `woocommerce_calc_taxes`, ligada
porque as telas de imposto só existem com ela, e devolvida pelo `off`. Nenhum e-mail é enviado.
As escolhas vêm de uma semente fixa: duas execuções montam a mesma loja, com datas relativas a hoje.

Não rode junto com o Playwright: os dois escrevem no mesmo site.

## Traduções

Na raiz:

```bash
npm run pot
npm run i18n:compile
npm run translate                  # regenera o .pot e traduz o que falta
npm run translate:lang -- pt_BR    # só um idioma
```

`pot` extrai as strings de `.php`, `.js`, `.ts` e `.vue`; `i18n:compile` gera o `.mo` e os JSON
que o `wp_set_script_translations()` carrega. Os scripts moram no workspace `languages/`; os da
raiz só os chamam.
