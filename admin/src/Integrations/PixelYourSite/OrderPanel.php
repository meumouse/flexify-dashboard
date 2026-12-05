<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite;

defined('ABSPATH') || exit;

/**
 * Class OrderPanel
 *
 * PixelYourSite's box of the order screen, as a panel of the order details
 * (`Integrations\WooCommerce\OrderPanels`).
 *
 * The plugin prints the box as a meta box, which the details screen does not draw. The same facts,
 * read through `Adapter`, are described here as the panel's badges, items and rows, so the box
 * looks like every other card of the screen.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite
 * @author MeuMouse.com
 */
class OrderPanel {

	/**
	 * Id of the panel.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const ID = 'pixelyoursite-purchase';


	/**
	 * The panel of an order, or null when the plugin has no report for it.
	 *
	 * @since 2.1.0
	 * @param int $order_id Order id.
	 * @return array|null
	 */
	public static function describe( $order_id ) {
		$report = Adapter::order_report( $order_id );

		if ( null === $report ) {
			return null;
		}

		$verdicts = array(
			'tracked' => array( __( 'Tracked', 'flexify-dashboard' ), 'success' ),
			'not_tracked' => array( __( 'Not tracked', 'flexify-dashboard' ), $report['refunded'] ? 'neutral' : 'danger' ),
			'skipped' => array( __( 'Blocked', 'flexify-dashboard' ), 'warning' ),
			'not_purchase' => array( __( 'Not a purchase', 'flexify-dashboard' ), 'neutral' ),
		);
		$verdict = $verdicts[ $report['verdict'] ] ?? array( $report['verdict'], 'neutral' );
		$items = array();

		foreach ( $report['platforms'] as $index => $platform ) {
			$items[] = array(
				'id' => 'tag-' . $index,
				'title' => $platform['label'],
				'description' => self::delivery( $platform ),
				'meta' => implode( ', ', $platform['pixels'] ),
			);
		}

		return array(
			'id' => self::ID,
			'title' => __( 'PixelYourSite purchase', 'flexify-dashboard' ),
			'priority' => 30,
			'description' => $report['sentence'],
			'badges' => array(
				array(
					'label' => $verdict[0],
					'tone' => $verdict[1],
				),
			),
			'items' => $items,
			'notices' => self::notices( $report ),
			'rows' => array_merge( self::visit_rows( $report['visit'] ), self::identifier_rows( $report ) ),
			'actions' => current_user_can( Adapter::SETTINGS_CAPABILITY ) ? array(
				array(
					'id' => 'settings',
					'label' => __( 'Purchase report settings', 'flexify-dashboard' ),
					'url' => Adapter::url( 'woo' ),
				),
			) : array(),
		);
	}


	/**
	 * How the Purchase reached one tag, in a sentence.
	 *
	 * @since 2.1.0
	 * @param array $platform Row of the tag.
	 * @return string
	 */
	private static function delivery( array $platform ) {
		if ( 'sent' === $platform['state'] ) {
			if ( 'tag_api' === $platform['channel'] ) {
				return __( 'Sent by the pixel and by the API', 'flexify-dashboard' );
			}

			return 'api_not_configured' === $platform['note']
				? __( 'Sent by the pixel only: the API is not configured', 'flexify-dashboard' )
				: __( 'Sent by the pixel', 'flexify-dashboard' );
		}

		$reasons = array(
			'no_thank_you_page' => __( 'Not sent: the thank-you page was never loaded', 'flexify-dashboard' ),
			'user_role' => __( "Blocked: tracking is off for the customer's role", 'flexify-dashboard' ),
			'not_purchase' => __( 'Not sent: the order is not a purchase', 'flexify-dashboard' ),
			'refunded' => __( 'Not sent: the order was refunded', 'flexify-dashboard' ),
		);

		return $reasons[ $platform['note'] ] ?? __( 'Not sent', 'flexify-dashboard' );
	}


	/**
	 * What the panel has to say that is not a value: no tag, no visit, shortened identifiers.
	 *
	 * @since 2.1.0
	 * @param array $report Report of the order.
	 * @return array
	 */
	private static function notices( array $report ) {
		$notices = array();

		if ( ! $report['platforms'] ) {
			$notices[] = array(
				'type' => 'warning',
				'message' => __( 'No tag has the Purchase event on.', 'flexify-dashboard' ),
			);
		}

		if ( $report['visit']['renewal'] ) {
			$notices[] = array(
				'type' => 'info',
				'message' => __( 'Subscription renewal: the customer did not visit the store for this payment, so there is no visit to show.', 'flexify-dashboard' ),
			);
		} elseif ( ! $report['visit']['present'] ) {
			$notices[] = array(
				'type' => 'info',
				'message' => __( 'No visit data was stored with this order.', 'flexify-dashboard' ),
			);
		}

		if ( $report['shortened'] && $report['identifiers'] ) {
			$notices[] = array(
				'type' => 'info',
				'message' => __( 'Identifiers are shortened.', 'flexify-dashboard' ),
			);
		}

		return $notices;
	}


	/**
	 * The first visit and the visit of the order.
	 *
	 * @since 2.1.0
	 * @param array $visit Visit data of the report.
	 * @return array
	 */
	private static function visit_rows( array $visit ) {
		if ( ! $visit['present'] || $visit['renewal'] ) {
			return array();
		}

		$labels = array(
			'first' => array(
				'landing' => __( 'First visit: landing page', 'flexify-dashboard' ),
				'source' => __( 'First visit: source', 'flexify-dashboard' ),
				'campaign' => __( 'First visit: campaign', 'flexify-dashboard' ),
			),
			'last' => array(
				'landing' => __( 'Last visit: landing page', 'flexify-dashboard' ),
				'source' => __( 'Last visit: source', 'flexify-dashboard' ),
				'campaign' => __( 'Last visit: campaign', 'flexify-dashboard' ),
			),
		);
		$rows = array();

		foreach ( $labels as $part => $fields ) {
			foreach ( $fields as $field => $label ) {
				$value = $visit[ $part ][ $field ];

				$rows[] = array(
					'label' => $label,
					'value' => $value,
					// A landing page is an address of the store: worth opening.
					'url' => 'landing' === $field && wp_http_validate_url( $value ) ? $value : '',
				);
			}
		}

		$rows[] = array(
			'label' => __( 'Ad click', 'flexify-dashboard' ),
			'value' => implode( ', ', $visit['ad_click'] ),
		);
		$rows[] = array(
			'label' => __( 'Browser time', 'flexify-dashboard' ),
			'value' => $visit['browser_time'],
		);

		return $rows;
	}


	/**
	 * The identifiers sent with the Purchase, and Meta's net revenue when the plugin recorded it.
	 *
	 * @since 2.1.0
	 * @param array $report Report of the order.
	 * @return array
	 */
	private static function identifier_rows( array $report ) {
		$labels = array(
			'fbp' => __( 'Meta browser ID (fbp)', 'flexify-dashboard' ),
			'fbc' => __( 'Meta click ID (fbc)', 'flexify-dashboard' ),
			'ga_client_id' => __( 'GA4 client ID', 'flexify-dashboard' ),
			'external_id' => __( 'External ID', 'flexify-dashboard' ),
			'ip' => __( 'IP address', 'flexify-dashboard' ),
			'user_agent' => __( 'Browser', 'flexify-dashboard' ),
		);
		$rows = array();

		foreach ( $labels as $key => $label ) {
			$rows[] = array(
				'label' => $label,
				'value' => $report['identifiers'][ $key ] ?? '',
				// A shortened value is not the value: nothing to copy.
				'copy' => ! $report['shortened'],
			);
		}

		$rows[] = array(
			'label' => __( 'Meta net revenue', 'flexify-dashboard' ),
			'value' => $report['profit'],
		);

		return $rows;
	}
}
