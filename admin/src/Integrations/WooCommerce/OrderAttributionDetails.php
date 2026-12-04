<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

use Automattic\WooCommerce\Internal\Traits\OrderAttributionMeta;
use Automattic\WooCommerce\Utilities\FeaturesUtil;
use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class OrderAttributionDetails
 *
 * The data of WooCommerce's "Order attribution" box on the order screen.
 *
 * The box is a template fed by the `OrderAttributionMeta` trait, whose methods are private. Using
 * the trait here is what gives the same origin label (with the `wc_order_attribution_origin_*`
 * filters), the same tracking fields (with `wc_order_attribution_tracking_fields`) and the device
 * guessed from the user agent when it was not stored.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class OrderAttributionDetails {

	use OrderAttributionMeta;

	/**
	 * Source types whose orders have nothing to show past the origin, as the native box decides.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const SIMPLE_SOURCES = array( 'typein', 'admin', 'mobile_app', 'pos' );


	/**
	 * Read the tracking fields and prefix, as the native box does.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		$this->set_fields_and_prefix();
	}


	/**
	 * Get the attribution of an order.
	 *
	 * Null with the feature off, where WooCommerce shows no box either.
	 *
	 * @since 2.1.0
	 * @param WC_Order $order Order.
	 * @return array{origin: string, source_type: string, device: string, device_type: string, session_pages: int|null, details: array<int, array{label: string, value: string}>}|null
	 */
	public static function get( WC_Order $order ) {
		if ( ! trait_exists( OrderAttributionMeta::class ) || ! class_exists( FeaturesUtil::class ) || ! FeaturesUtil::feature_is_enabled( 'order_attribution' ) ) {
			return null;
		}

		return ( new self() )->describe( $order );
	}


	/**
	 * Describe the stored attribution of an order.
	 *
	 * @since 2.1.0
	 * @param WC_Order $order Order.
	 * @return array
	 */
	private function describe( WC_Order $order ) {
		$meta = $this->filter_meta_data( $order->get_meta_data() );
		$source_type = (string) ( $meta['source_type'] ?? '' );
		$device_type = strtolower( (string) ( $meta['device_type'] ?? '' ) );
		$devices = array(
			'mobile' => __( 'Mobile', 'woocommerce' ),
			'tablet' => __( 'Tablet', 'woocommerce' ),
			'desktop' => __( 'Desktop', 'woocommerce' ),
		);

		// The native box opens a "Show details" list only past the origin and for a source that has one.
		$has_details = array( 'origin' ) !== array_keys( $meta ) && ! in_array( $source_type, self::SIMPLE_SOURCES, true );
		$details = array();

		if ( $has_details ) {
			foreach ( $this->get_detail_labels() as $key => $label ) {
				$value = isset( $meta[ $key ] ) ? trim( (string) $meta[ $key ] ) : '';

				if ( '' !== $value ) {
					$details[] = array(
						'label' => $label,
						'value' => $value,
					);
				}
			}
		}

		return array(
			'origin' => (string) $meta['origin'],
			'source_type' => $source_type,
			'device' => '' === $device_type ? '' : ( $devices[ $device_type ] ?? __( 'Unknown', 'woocommerce' ) ),
			'device_type' => $device_type,
			'session_pages' => isset( $meta['session_pages'] ) && '' !== (string) $meta['session_pages'] ? absint( $meta['session_pages'] ) : null,
			'details' => $details,
		);
	}


	/**
	 * Labels of the fields behind "Show details", in the order the native box lists them.
	 *
	 * @since 2.1.0
	 * @return array<string, string>
	 */
	private function get_detail_labels() {
		return array(
			'source_type' => __( 'Source type', 'woocommerce' ),
			'utm_campaign' => __( 'Campaign', 'woocommerce' ),
			'utm_source' => __( 'Source', 'woocommerce' ),
			'utm_medium' => __( 'Medium', 'woocommerce' ),
			'utm_source_platform' => __( 'Source platform', 'woocommerce' ),
			'utm_creative_format' => __( 'Creative format', 'woocommerce' ),
			'utm_marketing_tactic' => __( 'Marketing tactic', 'woocommerce' ),
			'utm_content' => __( 'Content', 'woocommerce' ),
			'utm_term' => __( 'Term', 'woocommerce' ),
			'utm_id' => __( 'ID', 'woocommerce' ),
		);
	}
}
