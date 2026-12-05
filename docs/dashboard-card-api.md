# Dashboard Card API

Plugins externos podem registrar cards do dashboard via `window.flexifyDashboard.dashboard`.

## Regras de carregamento

- Enfileire seu bundle apenas na tela `dashboard`.
- Declare dependência de `flexify-dashboard-app-js`.
- A API nova não depende do evento legado `flexify-dashboard/dashboard/ready`.

## API pública

```js
const dashboard = window.flexifyDashboard?.dashboard;

dashboard.registerCategory({
  id: 'custom-category',
  label: 'Custom Category',
  order: 100,
});

dashboard.registerCard({
  id: 'custom-overview-card',
  type: 'card',
  category: 'overview',
  title: 'Custom Overview Card',
  framework: 'html',
  component: '<div>Card content</div>',
  width: 4,
  mobileWidth: 12,
});

dashboard.registerContainer({
  id: 'custom-ecommerce-container',
  type: 'container',
  category: 'ecommerce',
  title: 'Custom Commerce Group',
  width: 12,
  mobileWidth: 12,
  columns: 2,
  children: [
    {
      id: 'custom-ecommerce-child',
      title: 'Child Card',
      framework: 'html',
      component: '<div>Child content</div>',
      width: 6,
      mobileWidth: 12,
    },
  ],
});
```

## Categorias canônicas

- `overview`
- `analytics`
- `ecommerce`

Aliases legados aceitos:

- `site` => `overview`
- `e-commerce` => `ecommerce`

## Compatibilidade legada

Os filtros JS antigos continuam suportados:

- `flexify-dashboard/dashboard/categories/register`
- `flexify-dashboard/dashboard/cards/register`

O dashboard também mantém compatibilidade com:

- `metadata.language` => `framework`
- `isGroup: true` => `type: 'container'`

## Frameworks aceitos (2.1.0)

| `framework` | O que é `component` | Desenho |
|---|---|---|
| `vue` (padrão) | Um componente Vue | Recebe `dateRange: [Date, Date]` |
| `html` | Uma string de markup | Inserida como está |
| `declarative` | Uma definição de widget (abaixo) | Desenhada pelo kit; reservado ao registro PHP |

Cartões `react` das versões 4.x de teste são ignorados: não há React no painel a partir da 2.1.0.

## Widgets declarativos (PHP, sem JavaScript)

Um plugin descreve o widget como dado no filtro `flexify_dashboard/widgets`. O painel busca a rota REST indicada e desenha a resposta com um renderizador do kit, então o plugin não envia JavaScript e o widget fica igual aos demais cartões.

```php
add_filter( 'flexify_dashboard/widgets', function ( array $widgets ) {
	$widgets[] = array(
		'id'         => 'sellback-recovered',
		'title'      => __( 'Recovered revenue', 'sellback' ),
		'category'   => 'ecommerce',            // overview | analytics | ecommerce | outra
		'width'      => 4,                      // colunas de 12
		'plugin'     => 'sellback/sellback.php', // some se o plugin estiver inativo
		'capability' => 'manage_sellback',       // some para quem não tem
		'source'     => array(
			'namespace' => 'sellback/v1',
			'route'     => 'admin/analytics/summary',
			'params'    => array( 'fresh' => '0' ),
			'period'    => array( 'from' => 'from', 'to' => 'to' ), // recebe o período do dashboard
		),
		'currency'   => '@currency',               // ISO fixo, ou @caminho na resposta
		'renderer'   => 'kpis',
		'fields'     => array(
			'items' => array(
				array( 'label' => __( 'Recovered', 'sellback' ), 'path' => 'recovered_revenue', 'format' => 'money' ),
				array( 'label' => __( 'Recovery rate', 'sellback' ), 'path' => 'recovery_rate', 'format' => 'percent' ),
			),
		),
		'link'       => array( 'label' => __( 'Open Sellback', 'sellback' ), 'url' => admin_url( 'admin.php?page=sellback' ) ),
	);

	return $widgets;
} );
```

Os valores são lidos da resposta por caminho com ponto (`totals.revenue`, `items.0.name`). Um caminho que não existe mostra um traço, sem quebrar o painel.

| `renderer` | `fields` |
|---|---|
| `kpis` | `items`: `[{ label, path, format?, trend_path? }]`, desenhados como os números do topo dos cartões |
| `facts` | `items`: `[{ label, path, format? }]`, uma lista rótulo → valor |
| `list` | `items` (caminho da lista), `title`, `meta?`, `value?`, `value_format?`, `url?`, `limit?` (padrão 5) |
| `series` | `labels` (caminho), `series`: `[{ name, path }]`, `chart?` (`area`/`bar`), `format?` |
| `donut` | `items`, `label`, `value`, `format?` |
| `checklist` | `items`, `label`, `ok` (booleano), `hint?` |

Formatos: `number`, `money`, `money-cents` (valor em centavos: 4990 → R$ 49,90), `percent` (já em 0–100), `ratio` (fração 0–1 escrita como porcentagem), `text` (padrão) e `date`.

Além de `link`, um widget pode declarar `actions`: botões desenhados sob o conteúdo. Cada um é um link (`url`, `new_tab?`) ou uma chamada a uma rota REST (`request`: `namespace`, `route`, `method?`, `POST` por padrão), com `confirm?` perguntado antes. A rota pode responder `{ message }`, que vira o aviso de sucesso; depois da chamada o widget é lido de novo.

```php
'actions' => array(
	array( 'id' => 'docs', 'label' => __( 'Documentation', 'my-plugin' ), 'url' => 'https://example.com/docs', 'new_tab' => true ),
	array( 'id' => 'sync', 'label' => __( 'Sync now', 'my-plugin' ), 'request' => array( 'namespace' => 'my-plugin/v1', 'route' => 'sync' ), 'confirm' => __( 'Sync everything now?', 'my-plugin' ) ),
),
```

No caminho, `*` percorre uma lista: `days.*.date` é a data de cada dia, o que os rótulos e as séries de um gráfico pedem. Em `checklist`, `ok` aceita booleano ou palavra de status (`ok`, `success`, `active`, `connected`, `enabled`, `done` passam; qualquer outra é marcada como atenção).

## Widgets dos plugins MeuMouse

`Widgets\Integrations` já registra widgets para Flexify Checkout 6 e Pro, Sellback, Joinotify, Bling ERP, Headpress, HubGo e Account Genius, sobre rotas que esses plugins já têm. Eles entram como valor inicial do filtro, então cada plugin pode remover ou substituir o seu pelo `id` quando passar a registrar o próprio. Sem o plugin ativo, ou sem a capacidade da rota, o widget não aparece.

O PHP (`Widgets\Registry`) valida cada definição: id, renderizador conhecido, rota, capacidade e plugin ativo. Só imprime no `#fd-dashboard-widgets` o que o usuário atual pode ver.
