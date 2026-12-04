# Flexify Dashboard

Aprimore sua experiencia administrativa no WordPress com uma interface elegante e de alto desempenho. O Flexify Dashboard oferece um tema administrativo moderno e intuitivo que combina beleza e funcionalidade.

### Índice

- [Instalação](#instalação)
  - [Instalação via painel administrativo](#instalação-via-painel-administrativo)
  - [Instalação via FTP](#instalação-via-ftp)
- [Desenvolvimento](#desenvolvimento)
- [Compatibilidade](#compatibilidade)
- [Build de distribuição](#build-de-distribuição)
  - [Gerar o arquivo ZIP de distribuição](#gerar-o-arquivo-zip-de-distribuição)

### Instalação

#### Instalação via painel administrativo

Voce pode instalar o plugin pelo painel do WordPress:

* Acesse o painel de administração do site
* Siga para `Plugins > Adicionar novo`
* Envie o arquivo ZIP do plugin
* Clique em `Instalar agora`
* Depois clique em `Ativar plugin`

#### Instalação via FTP

Voce tambem pode instalar manualmente:

* Descompacte o arquivo ZIP em seu computador
* Conecte-se ao servidor via FTP
* Navegue ate `wp-content/plugins/`
* Envie a pasta `flexify-dashboard`
* Ative o plugin no painel do WordPress em `Plugins`

### Desenvolvimento

Para trabalhar no plugin a partir de um clone, veja [docs/desenvolvimento.md](docs/desenvolvimento.md).

As diretrizes e os padrões do projeto — arquitetura, componentes, visual, responsividade — estão em [AGENTS.md](AGENTS.md).

### Compatibilidade

Compativel com WordPress 6.0+ e PHP 7.4+.

### Build de distribuição

Para rodar a versão compilada do plugin, use o pacote gerado em `release/flexify-dashboard-<versão>.zip`.

#### Gerar o arquivo ZIP de distribuição

Na raiz do plugin, execute:

```bash
npm run build
```

Esse comando (`scripts/build.mjs`):

* Confere que a versão é a mesma no cabeçalho do plugin, em `FLEXIFY_DASHBOARD_VERSION`, no `package.json` e no `app/package.json` — se não for, para antes de gerar qualquer coisa
* Instala as dependências (`npm ci` na raiz) e recompila o frontend em `app/dist`
* Instala as dependências PHP de produção em `admin/vendor` (`composer install --no-dev`)
* Regenera o `.pot` e compila as traduções
* Monta o pacote em `release/flexify-dashboard/` somente com os arquivos de execução e gera `release/flexify-dashboard-<versão>.zip`

Cada etapa pode ser pulada: `--skip-app`, `--skip-composer`, `--skip-translations`, `--no-install` e `--no-zip`. Para só remontar o pacote com o que já está compilado:

```bash
npm run build:fast
```

Importante:

* O arquivo ZIP de distribuição exclui arquivos de desenvolvimento como `node_modules`, `app/src`, os mapas de código (`.map`), `docs`, `examples` e scripts auxiliares
* Para a versão compilada funcionar corretamente, instale o plugin a partir desse pacote final ou da pasta extraida dele