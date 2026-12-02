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

Formatos: `number`, `money`, `percent`, `text` (padrão) e `date`.

O PHP (`Widgets\Registry`) valida cada definição: id, renderizador conhecido, rota, capacidade e plugin ativo. Só imprime no `#fd-dashboard-widgets` o que o usuário atual pode ver.
