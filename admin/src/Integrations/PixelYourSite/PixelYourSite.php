<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite;

use MeuMouse\Flexify_Dashboard\Rest\PixelYourSite as Routes;

defined('ABSPATH') || exit;

/**
 * Class PixelYourSite
 *
 * Brings PixelYourSite's purchase report into the panel: the dashboard widgets
 * (`Widgets\Integrations`), and the routes they read.
 *
 * The plugin is optional. Every hook here asks `Adapter` first, so a site without PixelYourSite,
 * or with an edition the adapter does not read, gets nothing registered and nothing drawn.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite
 * @author MeuMouse.com
 */
class PixelYourSite {

	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		new Routes();

		add_filter( 'flexify_dashboard/widgets', array( $this, 'add_widgets' ) );
	}


	/**
	 * Add the dashboard widgets: the purchases of the report's window, where they were sent, and
	 * how the tracking is set up.
	 *
	 * The first two stand in for the widget the plugin adds to the WordPress dashboard, so they
	 * follow its switch ("Dashboard widget" in the plugin's WooCommerce settings). The report keeps
	 * a fixed window, which is why none of them takes the dashboard period.
	 *
	 * @since 2.1.0
	 * @param array $widgets Widget definitions.
	 * @return array
	 */
	public function add_widgets( $widgets ) {
		$widgets = is_array( $widgets ) ? $widgets : array();

		if ( ! Adapter::is_available() ) {
			return $widgets;
		}

		$days = Adapter::window_days();
		$source = fn( $route ) => array( 'namespace' => Routes::NAMESPACE, 'route' => 'pixelyoursite/' . $route );

		if ( Adapter::is_surface_on( 'widget' ) ) {
			$widgets[] = array(
				'id' => 'pixelyoursite-purchases',
				/* translators: %d: number of days */
				'title' => sprintf( __( 'Purchase tracking (%d days)', 'flexify-dashboard' ), $days ),
				'category' => 'ecommerce',
				'width' => 8,
				'plugin' => Adapter::PLUGIN,
				'capability' => Adapter::REPORTS_CAPABILITY,
				'source' => $source( 'summary' ),
				'currency' => '@currency',
				'renderer' => 'kpis',
				'fields' => array(
					'items' => array(
						array( 'label' => __( 'Purchases tracked', 'flexify-dashboard' ), 'path' => 'tracked_percent', 'format' => 'percent' ),
						array( 'label' => __( 'Tracked value', 'flexify-dashboard' ), 'path' => 'value_tracked', 'format' => 'money' ),
						array( 'label' => __( 'Not tracked', 'flexify-dashboard' ), 'path' => 'not_tracked', 'format' => 'number' ),
						array( 'label' => __( 'Need attention', 'flexify-dashboard' ), 'path' => 'attention', 'format' => 'number' ),
					),
				),
				'link' => array( 'label' => __( 'Purchase report settings', 'flexify-dashboard' ), 'url' => Adapter::url( 'woo' ) ),
			);

			$widgets[] = array(
				'id' => 'pixelyoursite-platforms',
				/* translators: %d: number of days */
				'title' => sprintf( __( 'Purchases sent by tag (%d days)', 'flexify-dashboard' ), $days ),
				'category' => 'ecommerce',
				'width' => 4,
				'plugin' => Adapter::PLUGIN,
				'capability' => Adapter::REPORTS_CAPABILITY,
				'source' => $source( 'summary' ),
				'renderer' => 'list',
				'fields' => array( 'items' => 'platforms', 'title' => 'label', 'meta' => 'detail', 'value' => 'sent', 'value_format' => 'number', 'limit' => 8 ),
			);
		}

		$widgets[] = array(
			'id' => 'pixelyoursite-audit',
			'title' => __( 'Tracking setup', 'flexify-dashboard' ),
			'category' => 'ecommerce',
			'width' => 4,
			'plugin' => Adapter::PLUGIN,
			'capability' => Adapter::SETTINGS_CAPABILITY,
			'source' => $source( 'audit' ),
			'renderer' => 'checklist',
			'fields' => array( 'items' => 'checks', 'label' => 'label', 'ok' => 'ok', 'hint' => 'hint' ),
			'link' => array( 'label' => __( 'Open PixelYourSite', 'flexify-dashboard' ), 'url' => Adapter::url( 'settings' ) ),
		);

		return $widgets;
	}
}
