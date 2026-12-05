<?php

namespace MeuMouse\Flexify_Dashboard\Widgets;

defined( 'ABSPATH' ) || exit;

/**
 * Dashboard widgets described as data.
 *
 * A plugin registers a widget by adding an array to the `flexify_dashboard/widgets` filter: the REST
 * route that answers it, which renderer draws the answer, and where each value is in it. The panel
 * fetches the route and the kit draws the result, so the plugin ships no JavaScript and the widget
 * looks like every other card.
 *
 *     add_filter( 'flexify_dashboard/widgets', function ( array $widgets ) {
 *         $widgets[] = array(
 *             'id'         => 'sellback-recovered',
 *             'title'      => __( 'Recovered revenue', 'sellback' ),
 *             'category'   => 'ecommerce',
 *             'width'      => 4,
 *             'plugin'     => 'sellback/sellback.php',
 *             'capability' => 'manage_sellback',
 *             'source'     => array( 'namespace' => 'sellback/v1', 'route' => 'admin/analytics/summary', 'period' => array( 'from' => 'from', 'to' => 'to' ) ),
 *             'renderer'   => 'kpis',
 *             'fields'     => array( 'items' => array( array( 'label' => __( 'Recovered', 'sellback' ), 'path' => 'recovered_revenue', 'format' => 'money' ) ) ),
 *         );
 *
 *         return $widgets;
 *     } );
 *
 * Only what the current user may see is printed: a widget whose capability they lack, or whose plugin
 * is not active, never reaches the page. See docs/dashboard-card-api.md for the renderers.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Widgets
 */
class Registry {

	/**
	 * Id of the JSON block on the dashboard page.
	 *
	 * @since 2.1.0
	 */
	public const SCRIPT_ID = 'fd-dashboard-widgets';

	/**
	 * Renderers the panel knows how to draw.
	 *
	 * @since 2.1.0
	 */
	public const RENDERERS = array( 'kpis', 'facts', 'list', 'series', 'donut', 'checklist' );

	/**
	 * The widgets the current user may see, validated.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function get_widgets() {
		/**
		 * Dashboard widgets described as data.
		 *
		 * @since 2.1.0
		 * @param array[] $widgets Widget definitions (see the class description).
		 */
		$widgets = apply_filters( 'flexify_dashboard/widgets', Integrations::widgets() );

		if ( ! is_array( $widgets ) ) {
			return array();
		}

		$valid = array();

		foreach ( $widgets as $widget ) {
			$widget = self::normalize( $widget );

			if ( $widget && ! isset( $valid[ $widget['id'] ] ) ) {
				$valid[ $widget['id'] ] = $widget;
			}
		}

		return array_values( $valid );
	}


	/**
	 * Print the widgets as JSON for the dashboard to read on its first paint.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function print_json() {
		printf(
			'<script type="application/json" id="%s">%s</script>',
			esc_attr( self::SCRIPT_ID ),
			// JSON_HEX_TAG keeps a "</script>" inside a label from ending the block.
			wp_json_encode( self::get_widgets(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES )
		);
	}


	/**
	 * Validate one definition, or `null` when it cannot be drawn or is not for this user.
	 *
	 * @since 2.1.0
	 * @param mixed $widget Definition from the filter.
	 * @return array|null
	 */
	public static function normalize( $widget ) {
		if ( ! is_array( $widget ) ) {
			return null;
		}

		$id       = sanitize_key( $widget['id'] ?? '' );
		$renderer = (string) ( $widget['renderer'] ?? '' );
		$source   = is_array( $widget['source'] ?? null ) ? $widget['source'] : array();

		if ( '' === $id || ! in_array( $renderer, self::RENDERERS, true ) || empty( $source['namespace'] ) || empty( $source['route'] ) ) {
			return null;
		}

		$capability = (string) ( $widget['capability'] ?? 'read' );

		if ( ! current_user_can( $capability ) ) {
			return null;
		}

		$plugin = (string) ( $widget['plugin'] ?? '' );

		if ( '' !== $plugin ) {
			if ( ! function_exists( 'is_plugin_active' ) ) {
				require_once ABSPATH . 'wp-admin/includes/plugin.php';
			}

			if ( ! is_plugin_active( $plugin ) ) {
				return null;
			}
		}

		$normalized = array(
			'id'       => $id,
			'title'    => sanitize_text_field( $widget['title'] ?? $id ),
			'category' => sanitize_key( $widget['category'] ?? 'overview' ),
			'width'    => max( 3, min( 12, (int) ( $widget['width'] ?? 4 ) ) ),
			'plugin'   => $plugin,
			'renderer' => $renderer,
			'source'   => array(
				'namespace' => self::route_part( $source['namespace'] ),
				'route'     => self::route_part( $source['route'] ),
				'params'    => array_map( 'sanitize_text_field', is_array( $source['params'] ?? null ) ? $source['params'] : array() ),
			),
			'fields'   => self::clean_fields( is_array( $widget['fields'] ?? null ) ? $widget['fields'] : array() ),
		);

		if ( is_array( $source['period'] ?? null ) && ! empty( $source['period']['from'] ) && ! empty( $source['period']['to'] ) ) {
			$normalized['source']['period'] = array(
				'from' => sanitize_key( $source['period']['from'] ),
				'to'   => sanitize_key( $source['period']['to'] ),
			);
		}

		if ( ! empty( $widget['currency'] ) ) {
			$normalized['currency'] = sanitize_text_field( $widget['currency'] );
		}

		if ( is_array( $widget['link'] ?? null ) && ! empty( $widget['link']['url'] ) ) {
			$normalized['link'] = array(
				'label' => sanitize_text_field( $widget['link']['label'] ?? __( 'Open', 'flexify-dashboard' ) ),
				'url'   => esc_url_raw( $widget['link']['url'] ),
			);
		}

		$actions = self::clean_actions( $widget['actions'] ?? array() );

		if ( $actions ) {
			$normalized['actions'] = $actions;
		}

		return $normalized;
	}


	/**
	 * The buttons under a widget: each is a link (`url`, `new_tab`) or a call to a REST route
	 * (`request`: `namespace`, `route`, `method`), asked first when it declares `confirm`. A button
	 * with neither is left out.
	 *
	 * @since 2.1.0
	 * @param mixed $actions Declared actions.
	 * @return array
	 */
	private static function clean_actions( $actions ) {
		$clean = array();

		foreach ( is_array( $actions ) ? $actions : array() as $index => $action ) {
			if ( ! is_array( $action ) ) {
				continue;
			}

			$label   = sanitize_text_field( $action['label'] ?? '' );
			$url     = esc_url_raw( (string) ( $action['url'] ?? '' ) );
			$request = is_array( $action['request'] ?? null ) ? $action['request'] : array();
			$method  = strtoupper( (string) ( $request['method'] ?? 'POST' ) );
			$request = empty( $request['namespace'] ) || empty( $request['route'] ) ? null : array(
				'namespace' => self::route_part( $request['namespace'] ),
				'route'     => self::route_part( $request['route'] ),
				'method'    => in_array( $method, array( 'POST', 'PUT', 'PATCH', 'DELETE' ), true ) ? $method : 'POST',
			);

			if ( '' === $label || ( '' === $url && ! $request ) ) {
				continue;
			}

			$clean[] = array(
				'id'      => sanitize_key( (string) ( $action['id'] ?? $index ) ),
				'label'   => $label,
				'url'     => $request ? '' : $url,
				'new_tab' => ! empty( $action['new_tab'] ),
				'request' => $request,
				'confirm' => sanitize_text_field( $action['confirm'] ?? '' ),
			);
		}

		return $clean;
	}


	/**
	 * A namespace or route as REST paths are written: letters, digits, `-`, `_`, `/` and `.`.
	 *
	 * @since 2.1.0
	 * @param mixed $value Raw value.
	 * @return string
	 */
	private static function route_part( $value ) {
		return trim( preg_replace( '#[^A-Za-z0-9_\-/.]#', '', (string) $value ), '/' );
	}


	/**
	 * The fields of a renderer: labels and paths are text, limits are numbers, lists stay lists.
	 *
	 * @since 2.1.0
	 * @param array $fields Raw fields.
	 * @return array
	 */
	private static function clean_fields( array $fields ) {
		$clean = array();

		foreach ( $fields as $key => $value ) {
			$key = is_int( $key ) ? $key : sanitize_key( $key );

			if ( is_array( $value ) ) {
				$clean[ $key ] = self::clean_fields( $value );
			} elseif ( is_int( $value ) || is_float( $value ) ) {
				$clean[ $key ] = $value;
			} else {
				$clean[ $key ] = sanitize_text_field( (string) $value );
			}
		}

		return $clean;
	}
}
