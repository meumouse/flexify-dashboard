<?php

/**
 * Demo data for a development site, so every screen of the panel has something to show:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/scripts/seed.php on
 *   wp eval-file wp-content/plugins/flexify-dashboard/scripts/seed.php off
 *
 * `on` deletes what an earlier run created and creates it again, so it can be repeated; `off` only
 * deletes. Everything created carries the `_fd_seed` meta (posts, orders, users, terms, comments);
 * what has no meta (shipping zones, tax rates, attributes, webhooks) is listed in one option. Nothing
 * that was on the site before is touched, except `woocommerce_calc_taxes`, turned on because the tax
 * screens only exist with it, and put back by `off`.
 *
 * The random choices come from a fixed seed: two runs build the same store, with dates relative to
 * today. No e-mail leaves the site while this runs.
 *
 * Never run it on a production site.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Tests
 */

defined( 'ABSPATH' ) || exit;

require_once ABSPATH . 'wp-admin/includes/user.php';
require_once ABSPATH . 'wp-admin/includes/image.php';

const FLEXIFY_DASHBOARD_SEED_META     = '_fd_seed';
const FLEXIFY_DASHBOARD_SEED_REGISTRY = 'flexify_dashboard_seed';
const FLEXIFY_DASHBOARD_SEED_DOMAIN   = 'seed.example.test';
const FLEXIFY_DASHBOARD_SEED_LOG      = 'flexify-seed';

/** People who buy, write and comment: first name, last name. */
const FLEXIFY_DASHBOARD_SEED_PEOPLE = array(
	array( 'Ana', 'Souza' ), array( 'Bruno', 'Oliveira' ), array( 'Carla', 'Mendes' ), array( 'Diego', 'Ferreira' ),
	array( 'Elisa', 'Rocha' ), array( 'Fábio', 'Almeida' ), array( 'Gabriela', 'Lima' ), array( 'Henrique', 'Costa' ),
	array( 'Isabela', 'Martins' ), array( 'João', 'Pereira' ), array( 'Karina', 'Barbosa' ), array( 'Lucas', 'Ribeiro' ),
	array( 'Mariana', 'Carvalho' ), array( 'Nicolas', 'Gomes' ), array( 'Olívia', 'Araújo' ), array( 'Paulo', 'Cardoso' ),
	array( 'Rafaela', 'Teixeira' ), array( 'Samuel', 'Correia' ), array( 'Tatiane', 'Moreira' ), array( 'Vinícius', 'Nunes' ),
	array( 'Yasmin', 'Batista' ), array( 'Zeca', 'Monteiro' ),
);

/** Addresses: street, city, state, postcode. */
const FLEXIFY_DASHBOARD_SEED_PLACES = array(
	array( 'Rua XV de Novembro, 1200', 'Curitiba', 'PR', '80020-310' ),
	array( 'Av. Paulista, 1578', 'São Paulo', 'SP', '01310-200' ),
	array( 'Rua das Laranjeiras, 45', 'Rio de Janeiro', 'RJ', '22240-000' ),
	array( 'Rua Felipe Schmidt, 390', 'Florianópolis', 'SC', '88010-001' ),
	array( 'Av. Afonso Pena, 867', 'Belo Horizonte', 'MG', '30130-002' ),
	array( 'Av. Sete de Setembro, 2040', 'Salvador', 'BA', '40080-001' ),
	array( 'Rua dos Andradas, 1001', 'Porto Alegre', 'RS', '90020-015' ),
	array( 'Av. Brasil, 310', 'Londrina', 'PR', '86010-000' ),
	array( 'Rua Barão de Jaguara, 988', 'Campinas', 'SP', '13015-001' ),
	array( 'Av. Boa Viagem, 5000', 'Recife', 'PE', '51021-000' ),
);

/** Sentences the texts are assembled from. */
const FLEXIFY_DASHBOARD_SEED_SENTENCES = array(
	'A loja começou numa garagem, com três camisetas e uma planilha.',
	'Cada pedido é conferido por uma pessoa antes de sair para a entrega.',
	'O algodão vem de produtores certificados do interior do Paraná.',
	'Testamos cada peça por pelo menos trinta lavagens antes de colocar à venda.',
	'O frete é calculado no carrinho e o código de rastreio chega por e-mail.',
	'Trocas podem ser pedidas em até trinta dias, sem precisar justificar.',
	'A coleção nova foi desenhada junto com quem compra aqui desde o começo.',
	'Embalagens são de papel reciclado e não levam plástico.',
	'O atendimento responde de segunda a sexta, das nove às dezoito.',
	'Quem assina a newsletter fica sabendo das promoções um dia antes.',
	'Os tamanhos seguem a tabela de medidas que está na página de cada produto.',
	'Parte do valor de cada venda vai para um projeto de reflorestamento.',
);

/**
 * One of the items of a list, by the seeded generator.
 *
 * @param array $items List.
 * @return mixed
 */
function flexify_dashboard_seed_pick( array $items ) {
	$items = array_values( $items );

	return $items[ mt_rand( 0, count( $items ) - 1 ) ];
}

/**
 * Whether something that happens `$percent` times in a hundred happens now.
 *
 * @param int $percent Chance, 0 to 100.
 * @return bool
 */
function flexify_dashboard_seed_chance( int $percent ): bool {
	return mt_rand( 1, 100 ) <= $percent;
}

/**
 * Remember something that cannot carry the seed meta, so `off` finds it.
 *
 * @param string $group Kind of thing: `zones`, `tax_rates`, `attributes`, `webhooks`.
 * @param mixed  $value Its id.
 * @return void
 */
function flexify_dashboard_seed_remember( string $group, $value ): void {
	$registry             = (array) get_option( FLEXIFY_DASHBOARD_SEED_REGISTRY, array() );
	$registry[ $group ]   = (array) ( $registry[ $group ] ?? array() );
	$registry[ $group ][] = $value;

	update_option( FLEXIFY_DASHBOARD_SEED_REGISTRY, $registry, false );
}

/**
 * E-mail of a seeded person. The domain is what finds the guests in the customers report.
 *
 * @param array $person First and last name.
 * @return string
 */
function flexify_dashboard_seed_email( array $person ): string {
	return strtolower( remove_accents( $person[0] . '.' . $person[1] ) ) . '@' . FLEXIFY_DASHBOARD_SEED_DOMAIN;
}

/**
 * A few paragraphs of block markup.
 *
 * @param int $paragraphs How many paragraphs.
 * @return string
 */
function flexify_dashboard_seed_text( int $paragraphs = 3 ): string {
	$blocks = array();

	for ( $index = 0; $index < $paragraphs; $index++ ) {
		$sentences = array();

		for ( $count = mt_rand( 2, 4 ); $count > 0; $count-- ) {
			$sentences[] = flexify_dashboard_seed_pick( FLEXIFY_DASHBOARD_SEED_SENTENCES );
		}

		$blocks[] = "<!-- wp:paragraph -->\n<p>" . implode( ' ', $sentences ) . "</p>\n<!-- /wp:paragraph -->";

		if ( 0 === $index && $paragraphs > 2 ) {
			$blocks[] = "<!-- wp:heading -->\n<h2 class=\"wp-block-heading\">Como funciona</h2>\n<!-- /wp:heading -->";
		}
	}

	return implode( "\n\n", $blocks );
}

/**
 * Draw an image and add it to the media library: a gradient of one colour, a lighter disc and the
 * label. Drawn here so the seed needs no binary file in the repository.
 *
 * @param string $label  Title of the attachment, written on the image.
 * @param int[]  $rgb    Base colour.
 * @param int    $width  Width in pixels.
 * @param int    $height Height in pixels.
 * @param int    $parent Post the image is attached to.
 * @return int Attachment id, 0 when the site cannot draw or store it.
 */
function flexify_dashboard_seed_image( string $label, array $rgb, int $width = 800, int $height = 800, int $parent = 0 ): int {
	if ( ! function_exists( 'imagecreatetruecolor' ) ) {
		return 0;
	}

	$image = imagecreatetruecolor( $width, $height );

	for ( $row = 0; $row < $height; $row++ ) {
		$shade = 1 - 0.45 * ( $row / $height );

		imageline( $image, 0, $row, $width, $row, imagecolorallocate( $image, (int) ( $rgb[0] * $shade ), (int) ( $rgb[1] * $shade ), (int) ( $rgb[2] * $shade ) ) );
	}

	$disc = (int) ( min( $width, $height ) * 0.55 );

	imagefilledellipse( $image, (int) ( $width / 2 ), (int) ( $height * 0.42 ), $disc, $disc, imagecolorallocatealpha( $image, 255, 255, 255, 95 ) );

	// The built-in font is tiny and knows no accents: the label is written small and scaled up.
	$text  = remove_accents( $label );
	$small = imagecreatetruecolor( max( 1, strlen( $text ) * 9 ), 15 );

	imagealphablending( $small, false );
	imagefilledrectangle( $small, 0, 0, imagesx( $small ), 15, imagecolorallocatealpha( $small, 0, 0, 0, 127 ) );
	imagestring( $small, 5, 0, 0, $text, imagecolorallocate( $small, 255, 255, 255 ) );

	$scale       = min( 4, ( $width * 0.9 ) / imagesx( $small ) );
	$text_width  = (int) ( imagesx( $small ) * $scale );
	$text_height = (int) ( 15 * $scale );

	imagecopyresampled( $image, $small, (int) ( ( $width - $text_width ) / 2 ), (int) ( $height * 0.82 ), 0, 0, $text_width, $text_height, imagesx( $small ), 15 );

	ob_start();
	imagejpeg( $image, null, 82 );
	$bytes = (string) ob_get_clean();

	$upload = wp_upload_bits( 'seed-' . sanitize_title( $label ) . '.jpg', null, $bytes );

	if ( ! empty( $upload['error'] ) ) {
		return 0;
	}

	$attachment = wp_insert_attachment(
		array(
			'post_title'     => $label,
			'post_excerpt'   => $label,
			'post_mime_type' => 'image/jpeg',
			'post_status'    => 'inherit',
			'post_parent'    => $parent,
			'meta_input'     => array(
				FLEXIFY_DASHBOARD_SEED_META => '1',
				'_wp_attachment_image_alt'  => $label,
			),
		),
		$upload['file'],
		$parent
	);

	wp_update_attachment_metadata( $attachment, wp_generate_attachment_metadata( $attachment, $upload['file'] ) );

	return (int) $attachment;
}

/**
 * A term, created when the site does not have it. One that was already there is used as it is and
 * left alone by `off`.
 *
 * @param string $name     Name.
 * @param string $taxonomy Taxonomy.
 * @param int    $parent   Parent term.
 * @param string $about    Description.
 * @return int Term id.
 */
function flexify_dashboard_seed_term( string $name, string $taxonomy, int $parent = 0, string $about = '' ): int {
	$existing = term_exists( $name, $taxonomy, $parent );

	if ( $existing ) {
		return (int) $existing['term_id'];
	}

	$created = wp_insert_term( $name, $taxonomy, array( 'parent' => $parent, 'description' => $about ) );

	if ( is_wp_error( $created ) ) {
		return 0;
	}

	add_term_meta( (int) $created['term_id'], FLEXIFY_DASHBOARD_SEED_META, '1', true );

	return (int) $created['term_id'];
}

/**
 * A user of the site.
 *
 * @param array  $person   First and last name.
 * @param string $role     Role.
 * @param int    $days_ago How long ago the account was created.
 * @return int User id, 0 when it could not be created.
 */
function flexify_dashboard_seed_user( array $person, string $role, int $days_ago ): int {
	$login = 'seed_' . strtolower( remove_accents( $person[0] . '_' . $person[1] ) );
	$user  = wp_insert_user(
		array(
			'user_login'      => $login,
			// Nobody signs in as these users: the password is thrown away.
			'user_pass'       => wp_generate_password( 32 ),
			'user_email'      => flexify_dashboard_seed_email( $person ),
			'first_name'      => $person[0],
			'last_name'       => $person[1],
			'display_name'    => $person[0] . ' ' . $person[1],
			'role'            => $role,
			'user_registered' => gmdate( 'Y-m-d H:i:s', time() - $days_ago * DAY_IN_SECONDS ),
			'description'     => flexify_dashboard_seed_pick( FLEXIFY_DASHBOARD_SEED_SENTENCES ),
		)
	);

	if ( is_wp_error( $user ) ) {
		return 0;
	}

	update_user_meta( $user, FLEXIFY_DASHBOARD_SEED_META, '1' );

	return (int) $user;
}

/**
 * Ids of the seeded orders. With HPOS they are not posts, so the query of the posts does not see them.
 *
 * @return int[]
 */
function flexify_dashboard_seed_order_ids(): array {
	global $wpdb;

	$hpos = class_exists( '\Automattic\WooCommerce\Utilities\OrderUtil' ) && \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();

	if ( ! $hpos ) {
		return array();
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- development tool, WooCommerce's own table.
	return array_map( 'intval', $wpdb->get_col( $wpdb->prepare( "SELECT order_id FROM {$wpdb->prefix}wc_orders_meta WHERE meta_key = %s", FLEXIFY_DASHBOARD_SEED_META ) ) );
}

/**
 * Delete everything an earlier `on` created.
 *
 * @return void
 */
function flexify_dashboard_seed_delete(): void {
	global $wpdb;

	$woo      = class_exists( 'WooCommerce' );
	$registry = (array) get_option( FLEXIFY_DASHBOARD_SEED_REGISTRY, array() );

	if ( $woo ) {
		foreach ( flexify_dashboard_seed_order_ids() as $order_id ) {
			$order = wc_get_order( $order_id );

			if ( $order ) {
				// `true` skips the trash; the refunds go with the order.
				$order->delete( true );
			}
		}
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- development tool: post types that are not public would be left out of get_posts().
	$posts = $wpdb->get_results( $wpdb->prepare( "SELECT p.ID, p.post_type FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} m ON m.post_id = p.ID WHERE m.meta_key = %s", FLEXIFY_DASHBOARD_SEED_META ) );

	foreach ( $posts as $post ) {
		$post_id = (int) $post->ID;

		if ( 'attachment' === $post->post_type ) {
			// WP-CLI is given the site path with forward slashes, which `path_is_absolute()` does not take
			// for a Windows path: WordPress then deletes the image and leaves every size of it behind.
			$folder = dirname( (string) get_attached_file( $post_id ) );
			$sizes  = array_column( (array) ( wp_get_attachment_metadata( $post_id )['sizes'] ?? array() ), 'file' );

			wp_delete_attachment( $post_id, true );

			foreach ( $sizes as $size ) {
				wp_delete_file( $folder . '/' . $size );
			}
		} elseif ( $woo && 'product' === $post->post_type && wc_get_product( $post_id ) ) {
			// A variable product takes its variations with it.
			wc_get_product( $post_id )->delete( true );
		} elseif ( $woo && 'shop_order' === $post->post_type && wc_get_order( $post_id ) ) {
			wc_get_order( $post_id )->delete( true );
		} else {
			wp_delete_post( $post_id, true );
		}
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- development tool.
	foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT comment_id FROM {$wpdb->commentmeta} WHERE meta_key = %s", FLEXIFY_DASHBOARD_SEED_META ) ) as $comment_id ) {
		wp_delete_comment( (int) $comment_id, true );
	}

	// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- development tool.
	$terms = $wpdb->get_results( $wpdb->prepare( "SELECT t.term_id, t.taxonomy FROM {$wpdb->term_taxonomy} t INNER JOIN {$wpdb->termmeta} m ON m.term_id = t.term_id WHERE m.meta_key = %s ORDER BY t.parent DESC", FLEXIFY_DASHBOARD_SEED_META ) );

	foreach ( $terms as $term ) {
		if ( ! taxonomy_exists( $term->taxonomy ) ) {
			continue;
		}

		if ( 'nav_menu' === $term->taxonomy ) {
			wp_delete_nav_menu( (int) $term->term_id );
		} else {
			wp_delete_term( (int) $term->term_id, $term->taxonomy );
		}
	}

	foreach ( get_users( array( 'meta_key' => FLEXIFY_DASHBOARD_SEED_META, 'fields' => 'ID' ) ) as $user_id ) { // phpcs:ignore WordPress.DB.SlowDBQuery -- development tool.
		wp_delete_user( (int) $user_id );
	}

	if ( $woo ) {
		foreach ( (array) ( $registry['attributes'] ?? array() ) as $attribute_id ) {
			wc_delete_attribute( (int) $attribute_id );
		}

		foreach ( (array) ( $registry['zones'] ?? array() ) as $zone_id ) {
			$zone = WC_Shipping_Zones::get_zone( (int) $zone_id );

			if ( ! $zone ) {
				continue;
			}

			// Deleting the zone alone would leave the settings of each method in the options table.
			foreach ( $zone->get_shipping_methods() as $method ) {
				$zone->delete_shipping_method( $method->get_instance_id() );
			}

			WC_Shipping_Zones::delete_zone( (int) $zone_id );
		}

		foreach ( (array) ( $registry['tax_rates'] ?? array() ) as $rate_id ) {
			WC_Tax::_delete_tax_rate( (int) $rate_id );
		}

		foreach ( (array) ( $registry['webhooks'] ?? array() ) as $webhook_id ) {
			$webhook = wc_get_webhook( (int) $webhook_id );

			if ( $webhook ) {
				$webhook->delete( true );
			}
		}

		foreach ( wc_get_container()->get( \Automattic\WooCommerce\Internal\Admin\Logging\FileV2\FileController::class )->get_files( array( 'source' => FLEXIFY_DASHBOARD_SEED_LOG, 'exact_source' => true ) ) as $file ) {
			$file->delete();
		}

		// The customers report keeps a guest after the orders are gone.
		$customers = '\Automattic\WooCommerce\Admin\API\Reports\Customers\DataStore';

		if ( class_exists( $customers ) ) {
			// phpcs:ignore WordPress.DB.DirectDatabaseQuery, WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- development tool, WooCommerce's own table.
			foreach ( $wpdb->get_col( $wpdb->prepare( "SELECT customer_id FROM {$wpdb->prefix}wc_customer_lookup WHERE email LIKE %s", '%@' . $wpdb->esc_like( FLEXIFY_DASHBOARD_SEED_DOMAIN ) ) ) as $customer_id ) {
				$customers::delete_customer( (int) $customer_id );
			}
		}

		if ( array_key_exists( 'calc_taxes', $registry ) ) {
			update_option( 'woocommerce_calc_taxes', $registry['calc_taxes'] );
		}
	}

	delete_option( FLEXIFY_DASHBOARD_SEED_REGISTRY );
}

/**
 * Users, categories, tags, media, posts, pages, comments, menus, privacy requests and notices.
 *
 * @param int $admin_id The administrator who owns what has no other author.
 * @return array What was created, and what the store needs from it.
 */
function flexify_dashboard_seed_wordpress( int $admin_id ): array {
	$people = FLEXIFY_DASHBOARD_SEED_PEOPLE;
	$roles  = array( 'editor', 'editor', 'author', 'author', 'contributor', 'subscriber', 'subscriber', 'subscriber' );
	$staff  = array();

	foreach ( $roles as $index => $role ) {
		$staff[ $role ][] = flexify_dashboard_seed_user( $people[ $index ], $role, 400 - $index * 30 );
	}

	$writers = array_filter( array_merge( array( $admin_id ), $staff['editor'], $staff['author'] ) );

	$categories = array();
	$tree       = array(
		'Notícias'   => array(),
		'Tutoriais'  => array( 'WordPress', 'WooCommerce', 'Fotografia de produto' ),
		'Novidades'  => array( 'Lançamentos' ),
		'Bastidores' => array(),
	);

	foreach ( $tree as $name => $children ) {
		$parent       = flexify_dashboard_seed_term( $name, 'category', 0, 'Textos sobre ' . strtolower( $name ) . '.' );
		$categories[] = $parent;

		foreach ( $children as $child ) {
			$categories[] = flexify_dashboard_seed_term( $child, 'category', $parent );
		}
	}

	$tags = array();

	foreach ( array( 'dicas', 'promoção', 'sustentabilidade', 'frete', 'coleção de verão', 'atendimento', 'bastidores', 'guia' ) as $name ) {
		$tags[] = flexify_dashboard_seed_term( $name, 'post_tag' );
	}

	$covers  = array();
	$palette = array( array( 0, 138, 255 ), array( 18, 183, 106 ), array( 247, 144, 9 ), array( 240, 68, 56 ), array( 122, 90, 248 ), array( 21, 183, 158 ) );

	foreach ( array( 'Capa coleção de verão', 'Capa bastidores', 'Capa guia de medidas', 'Capa frete grátis', 'Capa nova embalagem', 'Capa aniversário da loja' ) as $index => $label ) {
		$covers[] = flexify_dashboard_seed_image( $label, $palette[ $index ], 1200, 675 );
	}

	// Images in the library that no post uses, for the "unattached" filter.
	foreach ( array( 'Banner da página inicial', 'Logotipo alternativo', 'Foto da equipe' ) as $index => $label ) {
		flexify_dashboard_seed_image( $label, $palette[ 5 - $index ], 1600, 600 );
	}

	$titles = array(
		'Chegou a coleção de verão', 'Como escolher o tamanho certo', 'Frete grátis para o Sul e o Sudeste', 'Por dentro do nosso estoque',
		'Cinco formas de usar a mesma camiseta', 'O que mudou na política de trocas', 'Conheça quem embala o seu pedido', 'Guia de cuidados com o algodão',
		'Novas formas de pagamento', 'Um ano de loja: o que aprendemos', 'Como fotografamos os produtos', 'Embalagem nova, sem plástico',
		'Perguntas que mais recebemos', 'Tênis de corrida: como escolher', 'Semana do cliente começa segunda', 'O caminho de um pedido',
		'Presentes até cem reais', 'Mochila urbana: o teste de um mês', 'Calendário de lançamentos', 'Por que demoramos a responder ontem',
	);

	$posts   = array();
	$created = array( 'posts' => 0, 'pages' => 0, 'comments' => 0 );

	foreach ( $titles as $index => $title ) {
		$stamp = time() - ( $index * 17 + mt_rand( 1, 9 ) ) * DAY_IN_SECONDS;
		$date  = wp_date( 'Y-m-d H:i:s', $stamp );

		$post_id = wp_insert_post(
			array(
				'post_title'    => $title,
				'post_content'  => flexify_dashboard_seed_text( mt_rand( 3, 6 ) ),
				'post_excerpt'  => flexify_dashboard_seed_pick( FLEXIFY_DASHBOARD_SEED_SENTENCES ),
				'post_status'   => 'publish',
				'post_author'   => flexify_dashboard_seed_pick( $writers ),
				'post_date'     => $date,
				'post_date_gmt' => get_gmt_from_date( $date ),
				'post_category' => array( flexify_dashboard_seed_pick( $categories ) ),
				'tags_input'    => array_map( 'intval', array( flexify_dashboard_seed_pick( $tags ), flexify_dashboard_seed_pick( $tags ) ) ),
				'meta_input'    => array( FLEXIFY_DASHBOARD_SEED_META => '1' ),
			)
		);

		if ( $index < 12 && $covers[ $index % count( $covers ) ] ) {
			set_post_thumbnail( $post_id, $covers[ $index % count( $covers ) ] );
		}

		$posts[ $post_id ] = $stamp;
		++$created['posts'];
	}

	$published = array_keys( $posts );

	stick_post( $published[0] );

	// Two edits, so the revisions screen has something to compare.
	wp_update_post( array( 'ID' => $published[1], 'post_content' => flexify_dashboard_seed_text( 4 ) ) );
	wp_update_post( array( 'ID' => $published[1], 'post_title' => 'Como escolher o tamanho certo (atualizado)', 'post_content' => flexify_dashboard_seed_text( 5 ) ) );

	$scheduled = wp_date( 'Y-m-d H:i:s', time() + 3 * DAY_IN_SECONDS );
	$others    = array(
		array( 'Rascunho: coleção de inverno', array( 'post_status' => 'draft' ) ),
		array( 'Rascunho sem conteúdo', array( 'post_status' => 'draft', 'post_content' => '' ) ),
		array( 'Aguardando revisão: parceria com artistas locais', array( 'post_status' => 'pending', 'post_author' => $staff['contributor'][0] ?: $admin_id ) ),
		array( 'Agendado: liquidação de fim de ano', array( 'post_status' => 'future', 'post_date' => $scheduled, 'post_date_gmt' => get_gmt_from_date( $scheduled ) ) ),
		array( 'Privado: metas do trimestre', array( 'post_status' => 'private' ) ),
		array( 'Protegido por senha: pré-venda', array( 'post_status' => 'publish', 'post_password' => 'demo' ) ),
		array( 'Na lixeira: texto antigo', array( 'post_status' => 'publish' ) ),
	);

	foreach ( $others as $other ) {
		$post_id = wp_insert_post(
			array_merge(
				array(
					'post_title'    => $other[0],
					'post_content'  => flexify_dashboard_seed_text( 2 ),
					'post_author'   => flexify_dashboard_seed_pick( $writers ),
					'post_category' => array( flexify_dashboard_seed_pick( $categories ) ),
					'meta_input'    => array( FLEXIFY_DASHBOARD_SEED_META => '1' ),
				),
				$other[1]
			)
		);

		if ( 0 === strpos( $other[0], 'Na lixeira' ) ) {
			wp_trash_post( $post_id );
		}

		++$created['posts'];
	}

	$pages = array(
		'Sobre a loja'       => array( 'Nossa história', 'Equipe', 'Sustentabilidade' ),
		'Contato'            => array(),
		'Perguntas frequentes' => array(),
		'Trocas e devoluções' => array(),
		'Guia de medidas'    => array(),
	);
	$page_ids = array();

	foreach ( $pages as $title => $children ) {
		$parent = wp_insert_post( array( 'post_type' => 'page', 'post_title' => $title, 'post_content' => flexify_dashboard_seed_text( 4 ), 'post_status' => 'publish', 'post_author' => $admin_id, 'meta_input' => array( FLEXIFY_DASHBOARD_SEED_META => '1' ) ) );

		$page_ids[ $title ] = $parent;
		++$created['pages'];

		foreach ( $children as $order => $child ) {
			wp_insert_post( array( 'post_type' => 'page', 'post_title' => $child, 'post_content' => flexify_dashboard_seed_text( 3 ), 'post_status' => 'publish', 'post_parent' => $parent, 'menu_order' => $order, 'post_author' => $admin_id, 'meta_input' => array( FLEXIFY_DASHBOARD_SEED_META => '1' ) ) );
			++$created['pages'];
		}
	}

	foreach ( array( 'Página em rascunho: trabalhe conosco' => 'draft', 'Página privada: manual interno' => 'private' ) as $title => $status ) {
		wp_insert_post( array( 'post_type' => 'page', 'post_title' => $title, 'post_content' => flexify_dashboard_seed_text( 2 ), 'post_status' => $status, 'post_author' => $admin_id, 'meta_input' => array( FLEXIFY_DASHBOARD_SEED_META => '1' ) ) );
		++$created['pages'];
	}

	$remarks = array(
		'Chegou antes do prazo, obrigado!', 'Vocês entregam em Manaus?', 'Adorei o texto, ajudou a escolher o tamanho.', 'Quando volta o estoque da jogger?',
		'Comprei e recomendo.', 'O link do guia de medidas está quebrado.', 'Tem previsão de novas cores?', 'Atendimento muito rápido, parabéns.',
		'Não concordo com a nova política de trocas.', 'Ganhe dinheiro em casa, clique aqui!!!', 'Faltou falar do frete para o Nordeste.', 'Excelente iniciativa a da embalagem.',
	);

	foreach ( array_slice( $published, 0, 14 ) as $post_id ) {
		for ( $count = mt_rand( 1, 5 ); $count > 0; $count-- ) {
			$person = flexify_dashboard_seed_pick( $people );
			$remark = flexify_dashboard_seed_pick( $remarks );
			$roll   = mt_rand( 1, 100 );
			$status = $roll <= 68 ? '1' : ( $roll <= 84 ? '0' : ( $roll <= 94 ? 'spam' : 'trash' ) );
			$stamp  = min( time() - HOUR_IN_SECONDS, $posts[ $post_id ] + mt_rand( 1, 20 ) * DAY_IN_SECONDS );

			if ( false !== strpos( $remark, 'clique aqui' ) ) {
				$status = 'spam';
			}

			$comment_id = wp_insert_comment(
				array(
					'comment_post_ID'      => $post_id,
					'comment_author'       => $person[0] . ' ' . $person[1],
					'comment_author_email' => flexify_dashboard_seed_email( $person ),
					'comment_author_IP'    => '192.0.2.' . mt_rand( 1, 250 ),
					'comment_content'      => $remark,
					'comment_approved'     => $status,
					'comment_date'         => wp_date( 'Y-m-d H:i:s', $stamp ),
					'comment_date_gmt'     => gmdate( 'Y-m-d H:i:s', $stamp ),
					'comment_meta'         => array( FLEXIFY_DASHBOARD_SEED_META => '1' ),
				)
			);

			++$created['comments'];

			if ( '1' === $status && flexify_dashboard_seed_chance( 35 ) ) {
				$author = get_userdata( (int) get_post_field( 'post_author', $post_id ) );
				$reply  = min( time(), $stamp + mt_rand( 1, 48 ) * HOUR_IN_SECONDS );

				wp_insert_comment(
					array(
						'comment_post_ID'      => $post_id,
						'comment_parent'       => $comment_id,
						'user_id'              => $author ? $author->ID : $admin_id,
						'comment_author'       => $author ? $author->display_name : 'Equipe',
						'comment_author_email' => $author ? $author->user_email : '',
						'comment_content'      => 'Obrigado pelo comentário! ' . flexify_dashboard_seed_pick( FLEXIFY_DASHBOARD_SEED_SENTENCES ),
						'comment_approved'     => '1',
						'comment_date'         => wp_date( 'Y-m-d H:i:s', $reply ),
						'comment_date_gmt'     => gmdate( 'Y-m-d H:i:s', $reply ),
						'comment_meta'         => array( FLEXIFY_DASHBOARD_SEED_META => '1' ),
					)
				);

				++$created['comments'];
			}
		}
	}

	$menu = wp_create_nav_menu( 'Menu principal (seed)' );

	if ( ! is_wp_error( $menu ) ) {
		add_term_meta( $menu, FLEXIFY_DASHBOARD_SEED_META, '1', true );

		$about = wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'Sobre', 'menu-item-object' => 'page', 'menu-item-object-id' => $page_ids['Sobre a loja'], 'menu-item-type' => 'post_type', 'menu-item-status' => 'publish' ) );

		wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'Contato', 'menu-item-object' => 'page', 'menu-item-object-id' => $page_ids['Contato'], 'menu-item-type' => 'post_type', 'menu-item-status' => 'publish', 'menu-item-parent-id' => $about ) );
		wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'Notícias', 'menu-item-object' => 'category', 'menu-item-object-id' => $categories[0], 'menu-item-type' => 'taxonomy', 'menu-item-status' => 'publish' ) );
		wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'Ajuda', 'menu-item-url' => home_url( '/perguntas-frequentes/' ), 'menu-item-type' => 'custom', 'menu-item-status' => 'publish' ) );
	}

	$footer = wp_create_nav_menu( 'Rodapé (seed)' );

	if ( ! is_wp_error( $footer ) ) {
		add_term_meta( $footer, FLEXIFY_DASHBOARD_SEED_META, '1', true );

		foreach ( array( 'Trocas e devoluções', 'Guia de medidas', 'Perguntas frequentes' ) as $title ) {
			wp_update_nav_menu_item( $footer, 0, array( 'menu-item-title' => $title, 'menu-item-object' => 'page', 'menu-item-object-id' => $page_ids[ $title ], 'menu-item-type' => 'post_type', 'menu-item-status' => 'publish' ) );
		}
	}

	// Privacy requests in each state the screen draws.
	$requests = array(
		array( 8, 'export_personal_data', 'pending', '' ),
		array( 9, 'export_personal_data', 'confirmed', '' ),
		array( 10, 'remove_personal_data', 'pending', '' ),
		array( 11, 'remove_personal_data', 'confirmed', 'request-completed' ),
		array( 12, 'export_personal_data', 'confirmed', 'request-failed' ),
	);

	foreach ( $requests as $request ) {
		$request_id = wp_create_user_request( flexify_dashboard_seed_email( $people[ $request[0] ] ), $request[1], array(), $request[2] );

		if ( is_wp_error( $request_id ) ) {
			continue;
		}

		add_post_meta( $request_id, FLEXIFY_DASHBOARD_SEED_META, '1', true );

		if ( $request[3] ) {
			wp_update_post( array( 'ID' => $request_id, 'post_status' => $request[3] ) );
			update_post_meta( $request_id, '_wp_user_request_completed_timestamp', time() - DAY_IN_SECONDS );
		}
	}

	if ( post_type_exists( 'flexify_dash_notice' ) ) {
		$notices = array(
			array( 'Manutenção programada', 'O painel ficará indisponível no sábado, das 2h às 4h.', 'warning', 'publish' ),
			array( 'Meta do mês batida', 'As vendas de novembro passaram a meta em 12%.', 'success', 'publish' ),
			array( 'Nova tela de pedidos', 'A lista de pedidos ganhou filtros por data e por forma de pagamento.', 'info', 'publish' ),
			array( 'Falha na integração de frete', 'A transportadora não respondeu às últimas consultas de prazo.', 'error', 'publish' ),
			array( 'Aviso em rascunho', 'Texto ainda não publicado.', 'info', 'draft' ),
		);

		foreach ( $notices as $notice ) {
			wp_insert_post(
				array(
					'post_type'    => 'flexify_dash_notice',
					'post_title'   => $notice[0],
					'post_content' => $notice[1],
					'post_status'  => $notice[3],
					'post_author'  => $admin_id,
					'meta_input'   => array( FLEXIFY_DASHBOARD_SEED_META => '1', 'notice_type' => $notice[2], 'dismissible' => true, 'display' => 'panel' ),
				)
			);
		}
	}

	return array(
		'created' => $created + array( 'users' => count( $roles ), 'menus' => 2, 'privacy_requests' => count( $requests ) ),
		'writers' => $writers,
	);
}

/**
 * Categories, brands, attributes, shipping, taxes, products, reviews, coupons, customers and a year
 * of orders.
 *
 * @param int $admin_id The administrator who owns the webhooks and the order notes.
 * @return array What was created.
 */
function flexify_dashboard_seed_store( int $admin_id ): array {
	$people = FLEXIFY_DASHBOARD_SEED_PEOPLE;
	$places = FLEXIFY_DASHBOARD_SEED_PLACES;

	// Taxes: the tax tab, the tax columns of an order and the tax report only exist with them on.
	$registry               = (array) get_option( FLEXIFY_DASHBOARD_SEED_REGISTRY, array() );
	$registry['calc_taxes'] = get_option( 'woocommerce_calc_taxes', 'no' );

	update_option( FLEXIFY_DASHBOARD_SEED_REGISTRY, $registry, false );
	update_option( 'woocommerce_calc_taxes', 'yes' );

	// The rates of a state come before the one of the country: of the same priority, the first that matches wins.
	$rates = array(
		array( 'SP', '18.0000', 'ICMS SP', '' ),
		array( 'PR', '19.5000', 'ICMS PR', '' ),
		array( 'RJ', '20.0000', 'ICMS RJ', '' ),
		array( '', '17.0000', 'ICMS', '' ),
		array( '', '7.0000', 'ICMS reduzido', 'reduced-rate' ),
	);

	foreach ( $rates as $order => $rate ) {
		flexify_dashboard_seed_remember(
			'tax_rates',
			WC_Tax::_insert_tax_rate(
				array(
					'tax_rate_country'  => 'BR',
					'tax_rate_state'    => $rate[0],
					'tax_rate'          => $rate[1],
					'tax_rate_name'     => $rate[2],
					'tax_rate_priority' => 1,
					'tax_rate_compound' => 0,
					'tax_rate_shipping' => 1,
					'tax_rate_order'    => $order,
					'tax_rate_class'    => $rate[3],
				)
			)
		);
	}

	// Shipping zones. `$shipping` maps a state to the methods an order of that state may use.
	$zones = array(
		array( 'Sul', array( 'PR', 'SC', 'RS' ), array( array( 'flat_rate', 'PAC', '19.90' ), array( 'flat_rate', 'SEDEX', '34.90' ), array( 'local_pickup', 'Retirada na loja', '0' ) ) ),
		array( 'Sudeste', array( 'SP', 'RJ', 'MG', 'ES' ), array( array( 'flat_rate', 'Transportadora', '24.90' ), array( 'free_shipping', 'Frete grátis', '0' ) ) ),
		array( 'Restante do Brasil', array(), array( array( 'flat_rate', 'PAC', '39.90' ) ) ),
	);
	$shipping = array();

	foreach ( $zones as $data ) {
		$zone = new WC_Shipping_Zone();
		$zone->set_zone_name( $data[0] );

		foreach ( $data[1] as $state ) {
			$zone->add_location( 'BR:' . $state, 'state' );
		}

		if ( ! $data[1] ) {
			$zone->add_location( 'BR', 'country' );
		}

		$zone->save();
		flexify_dashboard_seed_remember( 'zones', $zone->get_id() );

		foreach ( $data[2] as $method ) {
			$instance = $zone->add_shipping_method( $method[0] );
			$settings = array( 'title' => $method[1], 'tax_status' => 'taxable', 'cost' => $method[2] );

			if ( 'free_shipping' === $method[0] ) {
				$settings = array( 'title' => $method[1], 'requires' => 'min_amount', 'min_amount' => '300' );
			}

			update_option( "woocommerce_{$method[0]}_{$instance}_settings", $settings );

			foreach ( $data[1] ?: array( '*' ) as $state ) {
				$shipping[ $state ][] = array( 'id' => $method[0], 'instance' => $instance, 'title' => $method[1], 'cost' => (float) $method[2] );
			}
		}
	}

	$classes = array();

	foreach ( array( 'Leve', 'Volumoso', 'Frágil' ) as $name ) {
		$classes[ $name ] = flexify_dashboard_seed_term( $name, 'product_shipping_class' );
	}

	// Global attributes. The taxonomy of one created now is only registered on the next request.
	$attributes = array();

	foreach ( array( 'Cor' => array( 'Preto', 'Branco', 'Azul', 'Vermelho', 'Verde' ), 'Tamanho' => array( 'P', 'M', 'G', 'GG' ) ) as $label => $options ) {
		$slug = sanitize_title( $label );
		$id   = wc_attribute_taxonomy_id_by_name( $slug );

		if ( ! $id ) {
			$id = wc_create_attribute( array( 'name' => $label, 'slug' => $slug, 'type' => 'select', 'order_by' => 'menu_order', 'has_archives' => false ) );

			if ( is_wp_error( $id ) ) {
				continue;
			}

			flexify_dashboard_seed_remember( 'attributes', $id );
		}

		$taxonomy = wc_attribute_taxonomy_name( $slug );

		if ( ! taxonomy_exists( $taxonomy ) ) {
			register_taxonomy( $taxonomy, array( 'product' ), array( 'hierarchical' => false, 'show_ui' => false, 'query_var' => true, 'rewrite' => false ) );
		}

		$attributes[ $label ] = array( 'id' => (int) $id, 'taxonomy' => $taxonomy, 'terms' => array() );

		foreach ( $options as $option ) {
			$attributes[ $label ]['terms'][ $option ] = flexify_dashboard_seed_term( $option, $taxonomy );
		}
	}

	$colours = array(
		'Roupas'      => array( 0, 138, 255 ),
		'Calçados'    => array( 240, 68, 56 ),
		'Acessórios'  => array( 122, 90, 248 ),
		'Eletrônicos' => array( 52, 64, 84 ),
		'Casa'        => array( 247, 144, 9 ),
		'Digitais'    => array( 21, 183, 158 ),
	);
	$tree = array(
		'Roupas'      => array( 'Camisetas', 'Moletons', 'Calças' ),
		'Calçados'    => array( 'Tênis', 'Sandálias' ),
		'Acessórios'  => array( 'Bonés', 'Mochilas', 'Relógios' ),
		'Eletrônicos' => array( 'Fones', 'Carregadores' ),
		'Casa'        => array( 'Canecas', 'Decoração' ),
		'Digitais'    => array(),
	);
	$categories = array();
	$family     = array();

	foreach ( $tree as $name => $children ) {
		$parent              = flexify_dashboard_seed_term( $name, 'product_cat', 0, 'Tudo de ' . strtolower( $name ) . '.' );
		$categories[ $name ] = $parent;
		$family[ $name ]     = $name;

		update_term_meta( $parent, 'thumbnail_id', flexify_dashboard_seed_image( 'Categoria ' . $name, $colours[ $name ], 600, 600 ) );

		foreach ( $children as $child ) {
			$categories[ $child ] = flexify_dashboard_seed_term( $child, 'product_cat', $parent );
			$family[ $child ]     = $name;
		}
	}

	$brands = array();

	if ( taxonomy_exists( 'product_brand' ) ) {
		foreach ( array( 'Aurora', 'Vértice', 'Nômade', 'Litoral', 'Pixel' ) as $name ) {
			$brands[ $name ] = flexify_dashboard_seed_term( $name, 'product_brand', 0, 'Marca ' . $name . '.' );
		}
	}

	$tags = array();

	foreach ( array( 'novidade', 'promoção', 'verão', 'inverno', 'algodão', 'presente', 'edição limitada', 'básico' ) as $name ) {
		$tags[] = flexify_dashboard_seed_term( $name, 'product_tag' );
	}

	$number = 0;

	/**
	 * Fill in what every product type has and save it.
	 *
	 * @param WC_Product $product Product of any type.
	 * @param array      $data    `name`, `cat` and whatever else the product has that is not the default.
	 * @return WC_Product
	 */
	$save = function ( WC_Product $product, array $data ) use ( &$number, $categories, $family, $colours, $brands, $tags, $classes ) {
		++$number;

		$product->set_name( $data['name'] );
		$product->set_status( $data['status'] ?? 'publish' );
		$product->set_sku( $data['sku'] ?? sprintf( 'SEED-%03d', $number ) );
		$product->set_short_description( flexify_dashboard_seed_pick( FLEXIFY_DASHBOARD_SEED_SENTENCES ) );
		$product->set_description( flexify_dashboard_seed_text( 2 ) );
		$product->set_category_ids( array( $categories[ $data['cat'] ] ) );
		$product->set_tag_ids( array( flexify_dashboard_seed_pick( $tags ), flexify_dashboard_seed_pick( $tags ) ) );
		$product->set_date_created( time() - mt_rand( 20, 380 ) * DAY_IN_SECONDS );
		$product->set_featured( ! empty( $data['featured'] ) );
		$product->set_catalog_visibility( $data['visibility'] ?? 'visible' );
		$product->set_sold_individually( ! empty( $data['alone'] ) );
		$product->set_tax_class( $data['tax_class'] ?? '' );
		$product->set_tax_status( $data['tax_status'] ?? 'taxable' );
		$product->update_meta_data( FLEXIFY_DASHBOARD_SEED_META, '1' );

		if ( isset( $data['price'] ) ) {
			$product->set_regular_price( $data['price'] );
		}

		if ( isset( $data['sale'] ) ) {
			$product->set_sale_price( $data['sale'] );
		}

		if ( isset( $data['sale_from'] ) ) {
			$product->set_date_on_sale_from( time() + $data['sale_from'] * DAY_IN_SECONDS );
			$product->set_date_on_sale_to( time() + ( $data['sale_from'] + 15 ) * DAY_IN_SECONDS );
		}

		if ( ! empty( $data['virtual'] ) ) {
			$product->set_virtual( true );
		} elseif ( ! $product->is_type( array( 'grouped', 'external' ) ) ) {
			$product->set_weight( (string) ( mt_rand( 1, 30 ) / 10 ) );
			$product->set_length( (string) mt_rand( 10, 60 ) );
			$product->set_width( (string) mt_rand( 10, 40 ) );
			$product->set_height( (string) mt_rand( 2, 30 ) );
			$product->set_shipping_class_id( $classes[ $data['class'] ?? 'Leve' ] );
		}

		if ( array_key_exists( 'stock', $data ) ) {
			$product->set_manage_stock( true );
			$product->set_stock_quantity( $data['stock'] );
			$product->set_backorders( $data['backorders'] ?? 'no' );
			$product->set_low_stock_amount( 5 );
		}

		// A product without image is one of the cases the lists have to draw.
		if ( empty( $data['no_image'] ) ) {
			$colour = $colours[ $family[ $data['cat'] ] ];

			$product->set_image_id( flexify_dashboard_seed_image( $data['name'], $colour ) );

			if ( ! empty( $data['featured'] ) ) {
				$product->set_gallery_image_ids( array( flexify_dashboard_seed_image( $data['name'] . ' detalhe', $colour ), flexify_dashboard_seed_image( $data['name'] . ' costas', $colour ) ) );
			}
		}

		$product->save();

		if ( isset( $data['brand'], $brands[ $data['brand'] ] ) ) {
			wp_set_object_terms( $product->get_id(), array( $brands[ $data['brand'] ] ), 'product_brand' );
		}

		return $product;
	};

	$simple = array(
		array( 'name' => 'Camiseta Básica Algodão', 'price' => '59.90', 'cat' => 'Camisetas', 'brand' => 'Aurora', 'stock' => 120 ),
		array( 'name' => 'Camiseta Estampada Verão', 'price' => '79.90', 'sale' => '59.90', 'cat' => 'Camisetas', 'brand' => 'Litoral', 'stock' => 64, 'featured' => true ),
		array( 'name' => 'Moletom Canguru', 'price' => '189.90', 'cat' => 'Moletons', 'brand' => 'Aurora', 'stock' => 3 ),
		array( 'name' => 'Calça Jogger', 'price' => '149.90', 'cat' => 'Calças', 'brand' => 'Nômade', 'stock' => 0 ),
		array( 'name' => 'Sandália Litoral', 'price' => '99.90', 'sale' => '79.90', 'sale_from' => 5, 'cat' => 'Sandálias', 'brand' => 'Litoral', 'stock' => 38 ),
		array( 'name' => 'Boné Aba Curva', 'price' => '69.90', 'cat' => 'Bonés', 'brand' => 'Nômade', 'stock' => 0, 'backorders' => 'notify' ),
		array( 'name' => 'Mochila Urbana 25L', 'price' => '249.90', 'cat' => 'Mochilas', 'brand' => 'Nômade', 'stock' => 22, 'featured' => true, 'class' => 'Volumoso' ),
		array( 'name' => 'Relógio Analógico Clássico', 'price' => '399.00', 'sale' => '349.00', 'cat' => 'Relógios', 'brand' => 'Vértice', 'stock' => 9, 'alone' => true ),
		array( 'name' => 'Fone Bluetooth Pixel Air', 'price' => '299.90', 'cat' => 'Fones', 'brand' => 'Pixel', 'stock' => 45, 'featured' => true ),
		array( 'name' => 'Carregador Turbo 30W', 'price' => '89.90', 'cat' => 'Carregadores', 'brand' => 'Pixel', 'stock' => 80 ),
		array( 'name' => 'Caneca Cerâmica 350ml', 'price' => '39.90', 'cat' => 'Canecas', 'stock' => 150, 'class' => 'Frágil', 'tax_class' => 'reduced-rate' ),
		array( 'name' => 'Kit 4 Canecas', 'price' => '139.90', 'cat' => 'Canecas', 'stock' => 18, 'class' => 'Frágil', 'tax_class' => 'reduced-rate' ),
		array( 'name' => 'Quadro Decorativo 40x60', 'price' => '119.90', 'cat' => 'Decoração', 'class' => 'Frágil' ),
		array( 'name' => 'Garrafa Térmica 500ml', 'price' => '89.90', 'sale' => '74.90', 'cat' => 'Casa', 'stock' => 4 ),
		array( 'name' => 'Meia Cano Alto (par)', 'price' => '19.90', 'cat' => 'Roupas', 'brand' => 'Aurora', 'stock' => 300 ),
		array( 'name' => 'Cinto de Couro', 'price' => '129.90', 'cat' => 'Acessórios', 'brand' => 'Vértice', 'stock' => 27, 'no_image' => true ),
		array( 'name' => 'Curso Online de Fotografia', 'price' => '199.00', 'cat' => 'Digitais', 'virtual' => true ),
		array( 'name' => 'Cartão Presente R$ 100', 'price' => '100.00', 'cat' => 'Digitais', 'virtual' => true, 'tax_status' => 'none' ),
		array( 'name' => 'Luminária de Mesa', 'price' => '159.90', 'cat' => 'Decoração', 'stock' => 12, 'status' => 'draft' ),
		array( 'name' => 'Almofada Nômade', 'price' => '79.90', 'cat' => 'Decoração', 'brand' => 'Nômade', 'stock' => 40, 'status' => 'pending' ),
		array( 'name' => 'Amostra Interna de Tecido', 'price' => '1.00', 'cat' => 'Roupas', 'status' => 'private', 'visibility' => 'hidden', 'no_image' => true ),
	);

	$sellable = array();
	$listed   = array();
	$count    = 0;

	foreach ( $simple as $data ) {
		$product = $save( new WC_Product_Simple(), $data );
		++$count;

		if ( 'publish' === $product->get_status() ) {
			$listed[ $data['name'] ] = $product->get_id();

			if ( $product->is_in_stock() ) {
				$sellable[] = $product->get_id();
			}
		}
	}

	// A file to download, kept in the media library like the images.
	$ebook  = new WC_Product_Simple();
	$upload = wp_upload_bits( 'seed-guia-de-estilo.txt', null, "Guia de estilo\n\nArquivo de demonstração.\n" );

	$ebook->set_downloadable( true );

	if ( empty( $upload['error'] ) ) {
		$file_id = wp_insert_attachment( array( 'post_title' => 'Guia de estilo (arquivo)', 'post_mime_type' => 'text/plain', 'post_status' => 'inherit', 'meta_input' => array( FLEXIFY_DASHBOARD_SEED_META => '1' ) ), $upload['file'] );

		try {
			$download = new WC_Product_Download();
			$download->set_id( wp_generate_uuid4() );
			$download->set_name( 'Guia de estilo' );
			$download->set_file( wp_get_attachment_url( $file_id ) );
			$ebook->set_downloads( array( $download ) );
			$ebook->set_download_limit( 3 );
			$ebook->set_download_expiry( 30 );
		} catch ( Throwable $error ) {
			// A store that refuses the folder still gets the product, without the file.
			WP_CLI::warning( 'Download not attached: ' . $error->getMessage() );
		}
	}

	$ebook      = $save( $ebook, array( 'name' => 'E-book Guia de Estilo', 'price' => '29.90', 'cat' => 'Digitais', 'virtual' => true ) );
	$sellable[] = $ebook->get_id();
	++$count;

	/**
	 * An attribute of a variable product.
	 *
	 * @param string   $label   `Cor` or `Tamanho` (global), or the name of an attribute of this product only.
	 * @param string[] $options Options.
	 * @return WC_Product_Attribute
	 */
	$attribute = function ( string $label, array $options ) use ( $attributes ) {
		$object = new WC_Product_Attribute();

		if ( isset( $attributes[ $label ] ) ) {
			$object->set_id( $attributes[ $label ]['id'] );
			$object->set_name( $attributes[ $label ]['taxonomy'] );
			$object->set_options( array_values( array_intersect_key( $attributes[ $label ]['terms'], array_flip( $options ) ) ) );
		} else {
			$object->set_name( $label );
			$object->set_options( $options );
		}

		$object->set_visible( true );
		$object->set_variation( true );

		return $object;
	};

	$variable = array(
		array( 'name' => 'Camiseta Premium', 'price' => '99.90', 'cat' => 'Camisetas', 'brand' => 'Aurora', 'featured' => true, 'axes' => array( 'Cor' => array( 'Preto', 'Branco', 'Azul' ), 'Tamanho' => array( 'P', 'M', 'G', 'GG' ) ) ),
		array( 'name' => 'Tênis Corrida Vértice', 'price' => '349.90', 'cat' => 'Tênis', 'brand' => 'Vértice', 'axes' => array( 'Cor' => array( 'Preto', 'Vermelho' ), 'Numeração' => array( '38', '39', '40', '41', '42' ) ) ),
		array( 'name' => 'Moletom Zíper', 'price' => '219.90', 'cat' => 'Moletons', 'brand' => 'Nômade', 'axes' => array( 'Tamanho' => array( 'P', 'M', 'G' ) ) ),
	);

	foreach ( $variable as $data ) {
		$product = new WC_Product_Variable();
		$product->set_attributes( array_map( $attribute, array_keys( $data['axes'] ), $data['axes'] ) );

		$product = $save( $product, $data );
		$combos  = array( array() );
		++$count;

		foreach ( $data['axes'] as $label => $options ) {
			$next = array();

			foreach ( $combos as $combo ) {
				foreach ( $options as $option ) {
					$next[] = $combo + array( $label => $option );
				}
			}

			$combos = $next;
		}

		foreach ( $combos as $index => $combo ) {
			$chosen = array();

			foreach ( $combo as $label => $option ) {
				// A global attribute is stored by the slug of the term; one of the product, by the text.
				$key            = isset( $attributes[ $label ] ) ? $attributes[ $label ]['taxonomy'] : sanitize_title( $label );
				$chosen[ $key ] = isset( $attributes[ $label ] ) ? sanitize_title( $option ) : $option;
			}

			$stock     = 4 === $index ? 0 : mt_rand( 2, 30 );
			$variation = new WC_Product_Variation();
			$variation->set_parent_id( $product->get_id() );
			$variation->set_attributes( $chosen );
			$variation->set_sku( $product->get_sku() . '-' . ( $index + 1 ) );
			$variation->set_regular_price( in_array( 'GG', $combo, true ) ? (string) ( (float) $data['price'] + 10 ) : $data['price'] );
			$variation->set_manage_stock( true );
			$variation->set_stock_quantity( $stock );

			if ( in_array( 'Vermelho', $combo, true ) ) {
				$variation->set_sale_price( (string) ( (float) $data['price'] - 50 ) );
			}

			$variation->save();

			if ( $stock > 0 ) {
				$sellable[] = $variation->get_id();
			}
		}

		WC_Product_Variable::sync( $product->get_id() );

		$listed[ $data['name'] ] = $product->get_id();
	}

	$grouped = new WC_Product_Grouped();
	$grouped->set_children( array( $listed['Caneca Cerâmica 350ml'], $listed['Garrafa Térmica 500ml'], $listed['Quadro Decorativo 40x60'] ) );
	$save( $grouped, array( 'name' => 'Kit Escritório', 'cat' => 'Casa' ) );

	$external = new WC_Product_External();
	$external->set_product_url( 'https://example.com/smartwatch' );
	$external->set_button_text( 'Comprar no parceiro' );
	$save( $external, array( 'name' => 'Smartwatch Parceiro', 'price' => '899.00', 'cat' => 'Eletrônicos', 'brand' => 'Pixel' ) );

	$count += 2;

	// A product type that comes from an extension, when WooCommerce Subscriptions is active.
	if ( class_exists( 'WC_Product_Subscription' ) ) {
		$subscription = new WC_Product_Subscription();
		$subscription->update_meta_data( '_subscription_price', '49.90' );
		$subscription->update_meta_data( '_subscription_period', 'month' );
		$subscription->update_meta_data( '_subscription_period_interval', '1' );
		$subscription->update_meta_data( '_subscription_length', '0' );
		$save( $subscription, array( 'name' => 'Clube de Camisetas (mensal)', 'price' => '49.90', 'cat' => 'Camisetas', 'brand' => 'Aurora' ) );
		++$count;
	}

	$premium = wc_get_product( $listed['Camiseta Premium'] );
	$premium->set_upsell_ids( array( $listed['Moletom Zíper'], $listed['Moletom Canguru'] ) );
	$premium->set_cross_sell_ids( array( $listed['Meia Cano Alto (par)'], $listed['Boné Aba Curva'] ) );
	$premium->save();

	// Reviews.
	$opinions = array(
		5 => array( 'Perfeito, veste muito bem.', 'Melhor compra do ano.', 'Chegou rápido e bem embalado.' ),
		4 => array( 'Muito bom, só achei o tamanho um pouco grande.', 'Gostei, recomendo.', 'Boa qualidade pelo preço.' ),
		3 => array( 'É bom, mas esperava mais.', 'Cumpre o que promete.' ),
		2 => array( 'A cor é diferente da foto.', 'Demorou para chegar.' ),
		1 => array( 'Veio com defeito, pedi a troca.' ),
	);
	$reviews = 0;

	foreach ( $listed as $product_id ) {
		for ( $left = mt_rand( 0, 4 ); $left > 0; $left-- ) {
			$person = flexify_dashboard_seed_pick( $people );
			$rating = flexify_dashboard_seed_pick( array( 5, 5, 5, 4, 4, 4, 3, 2, 1 ) );
			$roll   = mt_rand( 1, 100 );
			$stamp  = time() - mt_rand( 1, 200 ) * DAY_IN_SECONDS;

			wp_insert_comment(
				array(
					'comment_post_ID'      => $product_id,
					'comment_author'       => $person[0] . ' ' . $person[1],
					'comment_author_email' => flexify_dashboard_seed_email( $person ),
					'comment_content'      => flexify_dashboard_seed_pick( $opinions[ $rating ] ),
					'comment_type'         => 'review',
					'comment_approved'     => $roll <= 78 ? '1' : ( $roll <= 93 ? '0' : 'spam' ),
					'comment_date'         => wp_date( 'Y-m-d H:i:s', $stamp ),
					'comment_date_gmt'     => gmdate( 'Y-m-d H:i:s', $stamp ),
					'comment_meta'         => array( FLEXIFY_DASHBOARD_SEED_META => '1', 'rating' => $rating, 'verified' => (int) flexify_dashboard_seed_chance( 60 ) ),
				)
			);

			++$reviews;
		}

		// The average of a product is cached; the reviews were written past the hook that refreshes it.
		WC_Comments::clear_transients( $product_id );
	}

	// Coupons.
	$coupons = array(
		array( 'BEMVINDO10', 'percent', '10', array( 'description' => 'Dez por cento na primeira compra.' ) ),
		array( 'MENOS20', 'fixed_cart', '20', array( 'minimum_amount' => '150', 'description' => 'Vinte reais em compras acima de R$ 150.' ) ),
		array( 'CAMISETA15', 'fixed_product', '15', array( 'product_categories' => array( $categories['Camisetas'] ), 'description' => 'Quinze reais por camiseta.' ) ),
		array( 'FRETEGRATIS', 'fixed_cart', '0', array( 'free_shipping' => true, 'minimum_amount' => '200' ) ),
		array( 'VERAO25', 'percent', '25', array( 'date_expires' => time() - 30 * DAY_IN_SECONDS, 'description' => 'Campanha de verão, vencida.' ) ),
		array( 'VIP50', 'fixed_cart', '50', array( 'usage_limit' => 5, 'usage_limit_per_user' => 1, 'email_restrictions' => array( '*@' . FLEXIFY_DASHBOARD_SEED_DOMAIN ), 'individual_use' => true ) ),
		array( 'ESGOTADO5', 'percent', '5', array( 'usage_limit' => 1, 'usage_count' => 1, 'description' => 'Limite de uso atingido.' ) ),
		array( 'BLACKFRIDAY', 'percent', '30', array( 'status' => 'draft', 'exclude_sale_items' => true, 'date_expires' => time() + 60 * DAY_IN_SECONDS ) ),
	);

	foreach ( $coupons as $data ) {
		$coupon = new WC_Coupon();
		$coupon->set_code( $data[0] );
		$coupon->set_discount_type( $data[1] );
		$coupon->set_amount( $data[2] );
		$coupon->set_props( $data[3] );
		$coupon->update_meta_data( FLEXIFY_DASHBOARD_SEED_META, '1' );
		$coupon->save();
	}

	// Customers with an account. The others of the list buy as guests.
	$buyers = array();

	foreach ( $people as $index => $person ) {
		$place   = $places[ $index % count( $places ) ];
		$address = array(
			'first_name' => $person[0],
			'last_name'  => $person[1],
			'address_1'  => $place[0],
			'city'       => $place[1],
			'state'      => $place[2],
			'postcode'   => $place[3],
			'country'    => 'BR',
			'phone'      => sprintf( '(41) 9%04d-%04d', mt_rand( 0, 9999 ), mt_rand( 0, 9999 ) ),
			'email'      => flexify_dashboard_seed_email( $person ),
		);
		$user_id = 0;

		// The first eight are the site's staff, created with the WordPress content.
		if ( $index >= 8 && $index < 18 ) {
			$user_id  = flexify_dashboard_seed_user( $person, 'customer', mt_rand( 30, 360 ) );
			$customer = new WC_Customer( $user_id );

			foreach ( $address as $key => $value ) {
				$customer->{"set_billing_$key"}( $value );

				if ( ! in_array( $key, array( 'email' ), true ) ) {
					$customer->{"set_shipping_$key"}( $value );
				}
			}

			$customer->save();
		}

		if ( $index >= 8 ) {
			$buyers[] = array( 'user' => $user_id, 'address' => $address );
		}
	}

	// Orders: a year of them, more of them lately, and the first ones fixed so every status exists.
	$fixed = array(
		array( 0, 'processing' ), array( 0, 'pending' ), array( 0, 'on-hold' ), array( 1, 'processing' ), array( 1, 'failed' ),
		array( 1, 'completed' ), array( 2, 'cancelled' ), array( 2, 'processing' ), array( 3, 'refunded' ), array( 0, 'checkout-draft' ),
	);
	$payments = array( array( 'pix', 'Pix' ), array( 'pix', 'Pix' ), array( 'credit_card', 'Cartão de crédito' ), array( 'credit_card', 'Cartão de crédito' ), array( 'bacs', 'Transferência bancária' ), array( 'cod', 'Pagamento na entrega' ) );
	$importer = '\Automattic\WooCommerce\Internal\Admin\Schedulers\OrdersScheduler';
	$sold     = array();
	$orders   = 0;

	/**
	 * What `wc_create_refund()` needs to refund these items in full.
	 *
	 * @param WC_Order_Item[] $items Items of the order.
	 * @return array
	 */
	$refund_lines = function ( array $items ): array {
		$lines = array();

		foreach ( $items as $item_id => $item ) {
			$taxes             = $item->get_taxes();
			$lines[ $item_id ] = array(
				'qty'          => $item->is_type( 'line_item' ) ? $item->get_quantity() : 0,
				'refund_total' => (float) $item->get_total(),
				'refund_tax'   => array_map( 'floatval', (array) ( $taxes['total'] ?? array() ) ),
			);
		}

		return $lines;
	};

	for ( $index = 0; $index < 150; $index++ ) {
		if ( isset( $fixed[ $index ] ) ) {
			list( $days, $status ) = $fixed[ $index ];
		} else {
			$days = (int) floor( 365 * pow( mt_rand( 0, 1000 ) / 1000, 1.8 ) );
			$roll = mt_rand( 1, 100 );

			if ( $days < 5 ) {
				$status = $roll <= 50 ? 'processing' : ( $roll <= 65 ? 'on-hold' : ( $roll <= 80 ? 'pending' : 'completed' ) );
			} else {
				$status = $roll <= 78 ? 'completed' : ( $roll <= 83 ? 'refunded' : ( $roll <= 91 ? 'cancelled' : ( $roll <= 95 ? 'failed' : ( $roll <= 97 ? 'on-hold' : 'processing' ) ) ) );
			}
		}

		$created = time() - $days * DAY_IN_SECONDS - mt_rand( 0, 10 ) * HOUR_IN_SECONDS;
		// A few customers buy much more than the rest, as in any store.
		$buyer   = flexify_dashboard_seed_chance( 45 ) ? $buyers[ mt_rand( 0, 3 ) ] : flexify_dashboard_seed_pick( $buyers );
		$order   = wc_create_order( array( 'customer_id' => $buyer['user'], 'created_via' => flexify_dashboard_seed_chance( 90 ) ? 'checkout' : 'admin' ) );
		$ships   = false;

		foreach ( (array) array_rand( array_flip( $sellable ), mt_rand( 1, 4 ) ) as $product_id ) {
			$product  = wc_get_product( $product_id );
			$quantity = $product->is_sold_individually() ? 1 : mt_rand( 1, 3 );
			$ships    = $ships || $product->needs_shipping();

			$order->add_product( $product, $quantity );

			$parent          = $product->get_parent_id() ?: $product->get_id();
			$sold[ $parent ] = ( $sold[ $parent ] ?? 0 ) + ( in_array( $status, array( 'processing', 'completed', 'on-hold' ), true ) ? $quantity : 0 );
		}

		$order->set_address( $buyer['address'], 'billing' );
		$order->set_address( array_diff_key( $buyer['address'], array( 'email' => '' ) ), 'shipping' );
		$order->update_meta_data( FLEXIFY_DASHBOARD_SEED_META, '1' );
		$order->set_customer_ip_address( '198.51.100.' . mt_rand( 1, 250 ) );
		$order->set_customer_user_agent( 'Mozilla/5.0 (seed)' );

		if ( $ships ) {
			$method = flexify_dashboard_seed_pick( array_filter( $shipping[ $buyer['address']['state'] ] ?? $shipping['*'], fn( $option ) => 'free_shipping' !== $option['id'] || $order->get_subtotal() >= 300 ) );
			$line   = new WC_Order_Item_Shipping();

			$line->set_method_title( $method['title'] );
			$line->set_method_id( $method['id'] );
			$line->set_instance_id( $method['instance'] );
			$line->set_total( $method['cost'] );
			$order->add_item( $line );
		}

		if ( flexify_dashboard_seed_chance( 6 ) ) {
			$fee = new WC_Order_Item_Fee();

			$fee->set_name( 'Embalagem para presente' );
			$fee->set_amount( '9.90' );
			$fee->set_total( '9.90' );
			$order->add_item( $fee );
		}

		$order->calculate_totals();

		if ( flexify_dashboard_seed_chance( 18 ) ) {
			// A coupon the order does not qualify for is refused, and the order goes without it.
			$order->apply_coupon( flexify_dashboard_seed_pick( array( 'BEMVINDO10', 'MENOS20', 'CAMISETA15' ) ) );
		}

		if ( 'checkout-draft' !== $status ) {
			$payment = flexify_dashboard_seed_pick( $payments );

			$order->set_payment_method( $payment[0] );
			$order->set_payment_method_title( $payment[1] );
		}

		if ( flexify_dashboard_seed_chance( 10 ) ) {
			$order->set_customer_note( flexify_dashboard_seed_pick( array( 'Entregar na portaria.', 'É presente, não enviar nota fiscal na caixa.', 'Ligar antes de entregar.' ) ) );
		}

		$paid = in_array( $status, array( 'processing', 'completed', 'refunded' ), true );

		// A refunded order is first a paid one: the refund below is what changes its status.
		$order->set_status( 'refunded' === $status ? 'completed' : $status );
		// After the status, which stamps "now" on the dates it sets by itself.
		$order->set_date_created( $created );

		if ( $paid ) {
			$order->set_date_paid( $created + mt_rand( 1, 30 ) * MINUTE_IN_SECONDS );
			$order->set_transaction_id( strtoupper( substr( md5( (string) $created ), 0, 12 ) ) );
		}

		if ( in_array( $status, array( 'completed', 'refunded' ), true ) ) {
			$order->set_date_completed( min( time(), $created + mt_rand( 2, 6 ) * DAY_IN_SECONDS ) );
		}

		$order->save();

		if ( 'completed' === $status && $ships ) {
			$order->add_order_note( 'Pedido enviado. Código de rastreio: BR' . mt_rand( 100000000, 999999999 ) . 'BR', 1, true );
		}

		if ( flexify_dashboard_seed_chance( 12 ) ) {
			$order->add_order_note( flexify_dashboard_seed_pick( array( 'Cliente pediu para trocar o endereço por telefone.', 'Conferido e embalado.', 'Aguardando reposição de um item.' ) ), 0, true );
		}

		$order_id = $order->get_id();
		$refund   = null;

		if ( 'refunded' === $status ) {
			$refund = wc_create_refund( array( 'order_id' => $order_id, 'amount' => $order->get_total(), 'reason' => 'Cliente desistiu da compra', 'line_items' => $refund_lines( $order->get_items( array( 'line_item', 'shipping', 'fee' ) ) ) ) );
		} elseif ( 'completed' === $status && $days > 5 && flexify_dashboard_seed_chance( 7 ) ) {
			$first  = array_slice( $order->get_items(), 0, 1, true );
			$lines  = $refund_lines( $first );
			$amount = array_sum( array_map( fn( $line ) => $line['refund_total'] + array_sum( $line['refund_tax'] ), $lines ) );

			if ( $amount > 0 && $amount < (float) $order->get_total() ) {
				$refund = wc_create_refund( array( 'order_id' => $order_id, 'amount' => $amount, 'reason' => 'Item com defeito', 'line_items' => $lines ) );
			}
		}

		if ( $refund && ! is_wp_error( $refund ) ) {
			$refund->set_date_created( min( time(), $created + mt_rand( 3, 9 ) * DAY_IN_SECONDS ) );
			$refund->save();
		}

		// Analytics imports orders in the background; done here, the reports are right at once.
		if ( class_exists( $importer ) ) {
			$importer::import( $order_id );

			if ( $refund && ! is_wp_error( $refund ) ) {
				$importer::import( $refund->get_id() );
			}
		}

		++$orders;
	}

	// Stock was left alone while the orders were written, so "popularity" has to be told what sold.
	foreach ( $sold as $product_id => $quantity ) {
		$product = wc_get_product( $product_id );

		if ( $product ) {
			$product->set_total_sales( $quantity );
			$product->save();
		}
	}

	foreach ( array( array( 'Pedidos para o ERP', 'order.created', 'paused' ), array( 'Estoque para o marketplace', 'product.updated', 'disabled' ) ) as $data ) {
		$webhook = new WC_Webhook();
		$webhook->set_name( $data[0] );
		$webhook->set_topic( $data[1] );
		// Never active: an active webhook would call the address on every order.
		$webhook->set_status( $data[2] );
		$webhook->set_delivery_url( 'https://example.test/webhooks/' . sanitize_title( $data[0] ) );
		$webhook->set_secret( wp_generate_password( 24, false ) );
		$webhook->set_user_id( $admin_id );
		$webhook->save();

		flexify_dashboard_seed_remember( 'webhooks', $webhook->get_id() );
	}

	$logger = wc_get_logger();

	$logger->info( 'Sincronização de estoque concluída: 34 produtos.', array( 'source' => FLEXIFY_DASHBOARD_SEED_LOG ) );
	$logger->warning( 'A transportadora demorou 8 s para responder.', array( 'source' => FLEXIFY_DASHBOARD_SEED_LOG ) );
	$logger->error( 'Falha ao consultar o prazo de entrega: tempo esgotado.', array( 'source' => FLEXIFY_DASHBOARD_SEED_LOG ) );

	return array(
		'products'  => $count,
		'reviews'   => $reviews,
		'coupons'   => count( $coupons ),
		'customers' => count( array_filter( array_column( $buyers, 'user' ) ) ),
		'orders'    => $orders,
		'zones'     => count( $zones ),
		'tax_rates' => count( $rates ),
	);
}

$flexify_dashboard_seed_command = $args[0] ?? '';

if ( ! in_array( $flexify_dashboard_seed_command, array( 'on', 'off' ), true ) ) {
	WP_CLI::error( 'Use "on" to create the demo data or "off" to delete it.' );
}

if ( 'production' === wp_get_environment_type() && ! in_array( wp_parse_url( home_url(), PHP_URL_HOST ), array( 'localhost', '127.0.0.1' ), true ) && ! preg_match( '/\.(local|test|localhost)$/', (string) wp_parse_url( home_url(), PHP_URL_HOST ) ) ) {
	WP_CLI::error( 'This looks like a production site (' . home_url() . '). The demo data is for development sites only.' );
}

set_time_limit( 0 );

// Hundreds of orders changing status would send hundreds of e-mails.
add_filter( 'pre_wp_mail', '__return_true' );
// The stock of each product is part of the demo: orders must not eat it.
add_filter( 'woocommerce_can_reduce_order_stock', '__return_false' );

$flexify_dashboard_seed_admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'orderby' => 'ID', 'fields' => 'ID' ) );
$flexify_dashboard_seed_admin  = (int) ( $flexify_dashboard_seed_admins[0] ?? 0 );

// WooCommerce checks the current user before it accepts the folder of a downloadable file.
wp_set_current_user( $flexify_dashboard_seed_admin );

WP_CLI::log( 'Deleting the demo data of an earlier run…' );
flexify_dashboard_seed_delete();

if ( 'off' === $flexify_dashboard_seed_command ) {
	WP_CLI::success( 'Demo data deleted.' );

	return;
}

mt_srand( 2110 );

WP_CLI::log( 'Creating the WordPress content…' );
$flexify_dashboard_seed_site = flexify_dashboard_seed_wordpress( $flexify_dashboard_seed_admin );
$flexify_dashboard_seed_done = $flexify_dashboard_seed_site['created'];

if ( class_exists( 'WooCommerce' ) ) {
	WP_CLI::log( 'Creating the store (products, coupons, customers, orders)…' );
	$flexify_dashboard_seed_done += flexify_dashboard_seed_store( $flexify_dashboard_seed_admin );
}

foreach ( $flexify_dashboard_seed_done as $flexify_dashboard_seed_name => $flexify_dashboard_seed_count ) {
	WP_CLI::log( sprintf( '  %-18s %d', $flexify_dashboard_seed_name, $flexify_dashboard_seed_count ) );
}

WP_CLI::success( 'Demo data created.' );
