# Desenvolvimento

Passos para trabalhar no plugin a partir de um clone.

## Dependências

```bash
composer install --working-dir=admin
npm install --prefix app
```

`admin/vendor/` **não é versionado** — o `composer.lock` fixa as versões, e o diretório é recriado
pelo comando acima. Ele precisa existir antes de gerar o ZIP de release, porque o script copia a
pasta `admin` inteira do diretório de trabalho.

O autoload usa `classmap-authoritative`: **toda classe nova exige `composer dump-autoload -o`**
dentro de `admin/`, senão ela não é encontrada.

## Build

```bash
npm run build --prefix app
```

## Testes

```bash
npm run check --prefix app     # vue-tsc, build e Vitest, nessa ordem
npm run test:e2e --prefix app  # Playwright no site Local, com e sem WooCommerce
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

## Traduções

Dentro de `languages/`:

```bash
npm run pot
npm run compile
```

`pot` extrai as strings de `.php`, `.js`, `.ts` e `.vue`; `compile` gera o `.mo` e os JSON
que o `wp_set_script_translations()` carrega.
