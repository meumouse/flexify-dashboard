# Plugins de SEO

Como o painel edita o que o [Rank Math](https://rankmath.com/), o [Yoast SEO](https://yoast.com/) e o [All in One SEO](https://aioseo.com/) guardam para posts, produtos e termos.

## O problema

Os três desenham os campos de SEO numa caixa do editor nativo, com uma aplicação própria em JavaScript, e cada um grava num lugar e num formato: meta do post com três prefixos diferentes, uma opção que guarda todos os termos do site, uma tabela própria. As telas do painel não renderizam essa caixa, então sem a integração o título de SEO, a descrição e os robots somem de toda tela que o painel assume.

Havia ainda um segundo problema: o editor de post do painel tem três campos de SEO próprios (`fd_meta_title`, `fd_meta_description`, `fd_canonical_url`) e `Rest\PostEditorSEO` imprime as tags deles no `<head>`. Com um plugin de SEO ativo o site saía com dois títulos e duas descrições.

A integração pergunta ao plugin o que ele guarda e responde num formato só, que o painel desenha com o próprio kit. Com um plugin de SEO rodando, os campos dele tomam o lugar dos três do painel e `PostEditorSEO` não imprime nada.

## Onde aparece

| Objeto | Tela do painel | Como salva |
| --- | --- | --- |
| Post | `PostEditor`, cartão "Mecanismos de busca" | Com o post |
| Produto | `ProductEditor`, cartão "Mecanismos de busca" | Com o produto |
| Termo | `TermModal`, e categorias / marcas / tags de produto | Com o termo |
| Conteúdo publicado | Painel, cartão "SEO" (seção Analytics) | Só leitura |

Em todo lugar o desenho é o mesmo (`modules/seo/SeoFields.vue`): a prévia do resultado de busca, as pontuações que o plugin gravou e três abas.

- **Geral**: título de SEO, meta descrição (cada um com contador sobre o texto já resolvido), palavra-chave foco e conteúdo pilar.
- **Avançado**: URL canônica, indexação (padrão do tipo de conteúdo, mostrar, ocultar) e as diretivas `nofollow`, `noarchive`, `nosnippet` e `noimageindex`.
- **Social**: título, descrição e imagem do link compartilhado (Open Graph).

Uma aba só aparece para quem o próprio plugin deixa editar aquela parte (as capacidades `rank_math_onpage_*`, `wpseo_edit_advanced_metadata`, `aioseo_page_*_settings`). O que o usuário não vê nunca é enviado, e o servidor confere de novo.

As telas dos próprios plugins (configurações, redirecionamentos, schema, análise do site) continuam nativas, dentro da casca.

## O que cada plugin tem

| | Rank Math | Yoast SEO | All in One SEO |
| --- | --- | --- | --- |
| Posts e produtos | ✅ | ✅ | ✅ |
| Termos | ✅ | ✅ | Só na versão paga: o painel mostra um aviso e não grava |
| Variáveis nos textos | `%title%` | `%%title%%` | `#post_title` |
| Onde grava | Meta `rank_math_*`, pela rota `rankmath/v1/updateMeta` | `WPSEO_Meta` (posts) e `WPSEO_Taxonomy_Meta` (termos) | Tabela `aioseo_posts`, por `Models\Post::savePost()` |
| "Padrão" dos robots | Vale para todas as diretivas | Só para a indexação; as diretivas são gravadas à parte | Vale para todas as diretivas |
| Diretivas em termos | ✅ | Só indexação | — |
| Pontuação lida | `rank_math_seo_score` | `linkdex` e `content_score` | `seo_score` |

### Decisões

- **Um plugin por vez.** Com mais de um rodando, o painel usa o primeiro na ordem Rank Math, Yoast, All in One SEO — o mesmo critério para ler, gravar e avisar — e mostra um aviso nomeando os outros: dois plugins imprimem dois conjuntos de tags.
- **A pontuação é só leitura.** Nenhum dos três calcula a nota no servidor: ela é o resultado da análise que o editor do plugin rodou no navegador da última vez que o item foi salvo lá. O painel mostra o que está gravado, diz de quando é, e um item que nunca passou pelo editor do plugin aparece como "não analisado".
- **Os `fd_meta_*` não são migrados.** O que já estava nos campos próprios do painel continua no banco; com um plugin de SEO ativo eles deixam de ser editados e impressos, e voltam a valer se o plugin for desativado.
- **Rank Math sem registro não conta.** Enquanto o dono do site não conecta a conta nem pula essa etapa, o Rank Math carrega e para: não imprime tag nem monta as variáveis. O painel o trata como ausente (`Providers::has_started()`) e os campos próprios seguem funcionando.

## Servidor

`admin/src/Integrations/SEO`:

| Classe | Papel |
| --- | --- |
| `Provider` | O contrato: o que o painel pergunta a um plugin de SEO, e o formato dos valores |
| `RankMath`, `Yoast`, `AIOSEO` | Um adaptador por plugin — o **único** lugar que chama o plugin |
| `Providers` | Quais plugins estão rodando e qual o painel usa |
| `Form` | O formulário de um objeto, a gravação, a prévia e a visão geral |
| `SEO` | Liga as rotas e tira os scripts dos plugins das telas assumidas |

Cada adaptador confere em `is_available()` se o plugin ainda tem tudo o que ele chama. Uma versão que tire algo desliga a integração, e as telas mandam para o editor do próprio plugin.

### Rotas (`flexify-dashboard/v1`)

Registradas com um plugin de SEO carregado. Um que carrega e não trabalha (Rank Math sem registro) responde `plugin: null` em `seo/form`, e as telas seguem sem os campos dele.

| Rota | O que faz |
| --- | --- |
| `GET seo/form?object=&id=&type=` | Qual plugin, quais abas o usuário edita, o que está gravado, os modelos do tipo, as pontuações e a prévia |
| `POST seo/values` | Grava os valores enviados e responde o formulário como ficou |
| `POST seo/preview` | Título e descrição que um buscador mostraria para o que a tela tem, com as variáveis resolvidas |
| `GET seo/overview` | Itens publicados por faixa de pontuação e quantos não têm descrição própria |

`object` é `post` ou `term`; `type` (tipo de post ou taxonomia) só é lido para um objeto que ainda não existe (`id=0`). Quem não pode editar o objeto recebe 403.

### Formato dos valores

```
title          string  Como digitado, com as variáveis do plugin. Vazio segue o modelo do tipo.
description    string  Idem.
focus_keyword  string
cornerstone    bool    "Conteúdo pilar" no Rank Math e no All in One SEO.
canonical      string  Vazio é o endereço do próprio objeto.
robots         { index: default | index | noindex, nofollow, noarchive, nosnippet, noimageindex }
social         { title, description, image, image_id }
```

`seo/values` recebe **só as chaves que mudaram**; uma chave ausente mantém o que está gravado. É o que permite a quem só vê a aba Geral salvar sem apagar o canônico.

### A prévia

As variáveis são resolvidas pelo próprio plugin, no servidor, contra um rascunho: o objeto gravado com o título, o resumo e o texto que a tela tem no momento. Um título sendo digitado aparece na prévia antes de ser salvo, e um post que ainda não existe tem prévia. O All in One SEO só resolve variáveis a partir de um id; o adaptador deixa o rascunho no cache de objetos sob um id que nenhum post tem, e o que está gravado nunca é lido nem tocado.

O formulário diz contra o quê a prévia dele foi resolvida (`subject`). Uma tela que já tem outra coisa — um nome digitado enquanto o formulário chegava — pede a prévia de novo.

### Scripts dos plugins

Em telas que o painel assume, os scripts dos plugins de SEO procuram a caixa que não existe mais e param com erro no console. `ModernScreen` passa os scripts que tira da página pelo filtro `flexify-dashboard/screen/native-scripts`, e a integração acrescenta os que vêm das pastas dos três plugins.

### Filtros

| Filtro | Para quê |
| --- | --- |
| `flexify-dashboard/seo/running` | Os plugins de SEO que o painel considera rodando (ids entre `rank-math`, `yoast`, `aioseo`) |
| `flexify-dashboard/screen/native-scripts` | Os scripts tirados de uma tela assumida, com o que depende deles |

## Frontend

`app/src/modules/seo`:

| Arquivo | Papel |
| --- | --- |
| `useSeoSection.ts` | O estado do formulário para uma tela que salva o próprio objeto: `state`, `draft`, `preview`, `dirty`, `save(id)` |
| `SeoFields.vue` | O desenho (carregado sob demanda por `lazy.ts`) |
| `SeoSnippet.vue` | A prévia do resultado de busca |
| `values.ts` | A aritmética: o que mudou, contadores, robots |
| `api.ts` | As chamadas às rotas |

Uma tela nova ganha os campos assim:

```ts
const seo = useSeoSection(
	() => ({ object: 'post', id: id.value, type: 'post' }),
	() => ({ title: form.title, excerpt: form.excerpt, content: form.content.slice(0, 2000) }),
);

// ao salvar, depois que o objeto tem id:
await seo.save(saved.id);
```

```vue
<SeoFields v-if="seo.state.value !== 'none'" :seo="seo" :classic-url="classicUrl" />
```

`state` é `none` sem plugin de SEO (a tela não desenha nada), `loading`, `unsupported` (o plugin não edita aquele objeto, ou guarda todas as abas do usuário: aviso com o caminho para a tela clássica) ou `ready`. `dirty` entra no aviso de alterações não salvas da tela.

O cartão do painel é `modules/dashboard/cards/SeoOverviewCard.vue`, registrado como `seo-overview`.

## Limites conhecidos

- Só o Open Graph é editado na aba Social; os campos próprios do X/Twitter seguem o que o plugin faz por padrão (herdar do Open Graph).
- O All in One SEO não guarda o id da imagem social, só o endereço.
- Palavras-chave adicionais (Yoast Premium, All in One SEO Pro), schema, redirecionamentos e a análise de conteúdo não são editados pelo painel.
- Termos no All in One SEO Pro não são suportados: o adaptador não foi escrito contra a versão paga.
- A visão geral conta os tipos de post públicos que o plugin edita, em uma consulta; não há cache.

## Testes

- `tests/integration/seo.php` — as rotas contra o plugin que estiver ativo (formulário, gravação parcial, limpeza, prévia com rascunho, permissões, termos, visão geral, ausência das tags próprias). Roda dentro de uma transação:

  ```
  wp eval-file wp-content/plugins/flexify-dashboard/tests/integration/seo.php
  ```

  Num site com o Rank Math sem registro, acrescente `--exec="define('RANK_MATH_REGISTRATION_SKIP', true);"`.
- `app/src/modules/seo/seo.test.ts` — a aritmética do formulário.
- `app/e2e/seo.e2e.ts` — os mesmos specs contra cada plugin instalado, um por vez: post, produto, termo e o cartão do painel. `app/e2e/support/seo.php plugin <id>` deixa só aquele plugin de SEO ativo e `plugin off` devolve o site como estava; um plugin que não está instalado faz os specs dele pularem.
