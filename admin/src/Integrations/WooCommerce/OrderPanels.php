<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class OrderPanels
 *
 * The boxes extensions add to WooCommerce's order screen, drawn in the sidebar of the plugin's
 * order details.
 *
 * A box is markup an extension prints on `add_meta_boxes`, with buttons wired by its own script.
 * Neither reaches the details screen: it reads the order from the REST API, and moving that markup
 * into it is what the project forbids. So an extension describes its box as data, per order, with
 * the `flexify-dashboard/woocommerce/order-panels` filter:
 *
 *     add_filter( 'flexify-dashboard/woocommerce/order-panels', function ( $panels, $order ) {
 *         $panels[] = array(
 *             'id' => 'my-gateway',
 *             'title' => 'My gateway',
 *             'rows' => array(
 *                 array( 'label' => 'Transaction', 'value' => $order->get_transaction_id(), 'copy' => true ),
 *             ),
 *             'actions' => array(
 *                 array(
 *                     'id' => 'capture',
 *                     'label' => 'Capture payment',
 *                     'variant' => 'primary',
 *                     'confirm' => 'Capture this payment?',
 *                     'prompt' => array( 'name' => 'amount', 'label' => 'Amount', 'type' => 'number' ),
 *                     'request' => array( 'namespace' => 'my-gateway/v1', 'route' => 'orders/' . $order->get_id() . '/capture' ),
 *                 ),
 *             ),
 *         );
 *
 *         return $panels;
 *     }, 10, 2 );
 *
 * A panel takes, all optional but `id` and `title`:
 *
 * - `priority` (int, 10): lower comes first.
 * - `description`: a paragraph under the title. `empty`: shown when the panel has nothing else.
 * - `badges`: `{ label, tone }`. `stats`: tiles of `{ label, value }`. `rows`: `{ label, value, url?, copy? }`.
 * - `notices`: `{ type: info|success|warning|error, message, link?: { url, label, new_tab } }`.
 * - `items`: a list of `{ id, title, description?, meta?, url?, actions? }` (tracking codes, addresses).
 * - `actions`: buttons. Each is a link (`url`, `new_tab`) or a REST call (`request`: `namespace`,
 *   `route`, `method` = POST, `body`), with an optional `confirm` question and an optional `prompt`
 *   (`name`, `label`, `type` text|number, `description`, `required`) whose value goes in the body.
 *   `variant`: primary, outline (default) or danger. `icon`: a kit icon name.
 * - `form`: `{ label, fields, submit }`. `label` is the button that opens it, `fields` take the
 *   same shape as the product data panels' fields, and `submit` is a request action whose body
 *   gets the values by field id.
 *
 * Values are plain text: HTML is stripped. A request answering `{ message }` shows that message;
 * after any request the order, its context and its notes are fetched again.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class OrderPanels {

	/**
	 * Tones a badge may take.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const TONES = array( 'neutral', 'info', 'success', 'warning', 'danger' );

	/**
	 * Methods a request may use.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const METHODS = array( 'GET', 'POST', 'PUT', 'PATCH', 'DELETE' );


	/**
	 * The panels extensions describe for an order, checked and in order.
	 *
	 * @since 2.1.0
	 * @param WC_Order $order Order.
	 * @return array
	 */
	public static function get( WC_Order $order ) {
		/**
		 * Filter the panels the order details screen draws in its sidebar.
		 *
		 * @since 2.1.0
		 * @param array    $panels Panels. See the class docs.
		 * @param WC_Order $order Order.
		 */
		$described = (array) apply_filters( 'flexify-dashboard/woocommerce/order-panels', array(), $order );
		$panels = array();

		foreach ( $described as $panel ) {
			$panel = is_array( $panel ) ? self::normalize_panel( $panel ) : null;

			if ( $panel ) {
				$panels[ $panel['id'] ] = $panel;
			}
		}

		$panels = array_values( $panels );

		usort( $panels, fn( $a, $b ) => $a['priority'] <=> $b['priority'] );

		return $panels;
	}


	/**
	 * A panel made whole.
	 *
	 * @since 2.1.0
	 * @param array $panel What the extension declared.
	 * @return array|null Null without an id or a title.
	 */
	private static function normalize_panel( array $panel ) {
		$id = sanitize_key( (string) ( $panel['id'] ?? '' ) );
		$title = self::text( $panel['title'] ?? '' );

		if ( '' === $id || '' === $title ) {
			return null;
		}

		$items = array();

		foreach ( (array) ( $panel['items'] ?? array() ) as $index => $item ) {
			if ( is_array( $item ) && '' !== self::text( $item['title'] ?? '' ) ) {
				$items[] = array(
					'id' => (string) ( $item['id'] ?? $index ),
					'title' => self::text( $item['title'] ),
					'description' => self::text( $item['description'] ?? '' ),
					'meta' => self::text( $item['meta'] ?? '' ),
					'url' => esc_url_raw( (string) ( $item['url'] ?? '' ) ),
					'actions' => self::normalize_actions( $item['actions'] ?? array() ),
				);
			}
		}

		return array(
			'id' => $id,
			'title' => $title,
			'priority' => (int) ( $panel['priority'] ?? 10 ),
			'description' => self::text( $panel['description'] ?? '' ),
			'empty' => self::text( $panel['empty'] ?? '' ),
			'badges' => self::normalize_badges( $panel['badges'] ?? array() ),
			'stats' => self::normalize_pairs( $panel['stats'] ?? array() ),
			'rows' => self::normalize_rows( $panel['rows'] ?? array() ),
			'notices' => ProductDataPanels::normalize_notices( $panel['notices'] ?? array() ),
			'items' => $items,
			'actions' => self::normalize_actions( $panel['actions'] ?? array() ),
			'form' => self::normalize_form( $panel['form'] ?? null ),
		);
	}


	/**
	 * Label and value pairs; one with an empty value is left out, as the boxes do.
	 *
	 * @since 2.1.0
	 * @param mixed $pairs Declared pairs.
	 * @return array
	 */
	private static function normalize_pairs( $pairs ) {
		$list = array();

		foreach ( (array) $pairs as $pair ) {
			if ( is_array( $pair ) && '' !== self::text( $pair['value'] ?? '' ) ) {
				$list[] = array(
					'label' => self::text( $pair['label'] ?? '' ),
					'value' => self::text( $pair['value'] ),
				);
			}
		}

		return $list;
	}


	/**
	 * Rows: pairs that may link somewhere or offer to copy the value.
	 *
	 * @since 2.1.0
	 * @param mixed $rows Declared rows.
	 * @return array
	 */
	private static function normalize_rows( $rows ) {
		$list = array();

		foreach ( (array) $rows as $row ) {
			$pair = self::normalize_pairs( array( $row ) );

			if ( $pair ) {
				$list[] = $pair[0] + array(
					'url' => esc_url_raw( (string) ( $row['url'] ?? '' ) ),
					'copy' => ! empty( $row['copy'] ),
				);
			}
		}

		return $list;
	}


	/**
	 * Badges with a known tone.
	 *
	 * @since 2.1.0
	 * @param mixed $badges Declared badges.
	 * @return array
	 */
	private static function normalize_badges( $badges ) {
		$list = array();

		foreach ( (array) $badges as $badge ) {
			if ( is_array( $badge ) && '' !== self::text( $badge['label'] ?? '' ) ) {
				$list[] = array(
					'label' => self::text( $badge['label'] ),
					'tone' => in_array( $badge['tone'] ?? '', self::TONES, true ) ? $badge['tone'] : 'neutral',
				);
			}
		}

		return $list;
	}


	/**
	 * Actions that lead somewhere: a link or a request. The rest is left out.
	 *
	 * @since 2.1.0
	 * @param mixed $actions Declared actions.
	 * @return array
	 */
	private static function normalize_actions( $actions ) {
		$list = array();

		foreach ( (array) $actions as $index => $action ) {
			$action = is_array( $action ) ? self::normalize_action( $action, (string) $index ) : null;

			if ( $action ) {
				$list[] = $action;
			}
		}

		return $list;
	}


	/**
	 * One action made whole.
	 *
	 * @since 2.1.0
	 * @param array  $action What the extension declared.
	 * @param string $fallback_id Id for an action that declares none.
	 * @return array|null
	 */
	private static function normalize_action( array $action, $fallback_id ) {
		$label = self::text( $action['label'] ?? '' );
		$url = esc_url_raw( (string) ( $action['url'] ?? '' ) );
		$request = self::normalize_request( $action['request'] ?? null );

		if ( '' === $label || ( '' === $url && ! $request ) ) {
			return null;
		}

		$prompt = is_array( $action['prompt'] ?? null ) && '' !== sanitize_key( (string) ( $action['prompt']['name'] ?? '' ) ) ? array(
			'name' => sanitize_key( (string) $action['prompt']['name'] ),
			'label' => self::text( $action['prompt']['label'] ?? $action['prompt']['name'] ),
			'type' => 'number' === ( $action['prompt']['type'] ?? '' ) ? 'number' : 'text',
			'description' => self::text( $action['prompt']['description'] ?? '' ),
			'required' => ! empty( $action['prompt']['required'] ),
		) : null;

		return array(
			'id' => sanitize_key( (string) ( $action['id'] ?? $fallback_id ) ),
			'label' => $label,
			'icon' => sanitize_key( (string) ( $action['icon'] ?? '' ) ),
			'variant' => in_array( $action['variant'] ?? '', array( 'primary', 'danger' ), true ) ? $action['variant'] : 'outline',
			'url' => $request ? '' : $url,
			'new_tab' => ! empty( $action['new_tab'] ),
			'request' => $request,
			'confirm' => self::text( $action['confirm'] ?? '' ),
			'prompt' => $prompt,
		);
	}


	/**
	 * A REST call: a namespace and a route of the site's API, a method and a body.
	 *
	 * @since 2.1.0
	 * @param mixed $request Declared request.
	 * @return array|null
	 */
	private static function normalize_request( $request ) {
		if ( ! is_array( $request ) || empty( $request['namespace'] ) || ! isset( $request['route'] ) ) {
			return null;
		}

		$method = strtoupper( (string) ( $request['method'] ?? 'POST' ) );

		return array(
			'namespace' => trim( (string) $request['namespace'], '/' ),
			'route' => ltrim( (string) $request['route'], '/' ),
			'method' => in_array( $method, self::METHODS, true ) ? $method : 'POST',
			'body' => is_array( $request['body'] ?? null ) ? $request['body'] : array(),
		);
	}


	/**
	 * A form: fields the settings form draws and the request that sends them.
	 *
	 * @since 2.1.0
	 * @param mixed $form Declared form.
	 * @return array|null
	 */
	private static function normalize_form( $form ) {
		if ( ! is_array( $form ) ) {
			return null;
		}

		$submit = is_array( $form['submit'] ?? null ) ? self::normalize_action( $form['submit'], 'submit' ) : null;
		$fields = array();

		foreach ( (array) ( $form['fields'] ?? array() ) as $field ) {
			$field = ProductDataPanels::normalize_field( $field );

			if ( $field ) {
				$fields[ $field['id'] ] = $field;
			}
		}

		if ( ! $submit || ! $submit['request'] || ! $fields ) {
			return null;
		}

		// The settings form's shape is what the product data panels already turn fields into.
		$schema = ProductDataPanels::to_schema(
			array(
				'id' => 'form',
				'title' => '',
				'show' => array(),
				'hide' => array(),
				'notices' => array(),
				'groups' => array(
					array(
						'id' => 'form',
						'title' => '',
						'description' => '',
						'fields' => $fields,
					),
				),
			)
		);

		return array(
			'label' => self::text( $form['label'] ?? $submit['label'] ),
			'fields' => $schema['groups'][0]['fields'],
			'submit' => $submit,
		);
	}


	/**
	 * Plain text of a declared value.
	 *
	 * @since 2.1.0
	 * @param mixed $value Value.
	 * @return string
	 */
	private static function text( $value ) {
		return is_scalar( $value ) ? trim( wp_strip_all_tags( (string) $value ) ) : '';
	}
}
