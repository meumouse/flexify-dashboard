<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class ProductTransfer
 *
 * Product CSV import and export for the products screen, on WooCommerce's own machinery.
 *
 * WooCommerce runs both in batches over admin-ajax (`woocommerce_do_ajax_product_export` and
 * `woocommerce_do_ajax_product_import`), and the screen calls those directly with their nonces. What
 * only exists inside WooCommerce's import page — receiving the file and mapping its columns to
 * product fields — is done here, in an admin-ajax action of ours that answers JSON.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\WooCommerce
 * @author MeuMouse.com
 */
class ProductTransfer {

	/**
	 * Nonce action of the prepare request.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const NONCE = 'flexify-dashboard-product-import';


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'wp_ajax_flexify_dashboard_product_import_prepare', array( $this, 'prepare_import' ) );
		add_filter( 'flexify-dashboard/woocommerce/js-data', array( $this, 'add_nonces' ) );
	}


	/**
	 * The nonces the products screen needs to drive WooCommerce's import and export.
	 *
	 * @since 2.1.0
	 * @param array $data Store data.
	 * @return array
	 */
	public function add_nonces( $data ) {
		if ( empty( $data['active'] ) || ! current_user_can( 'edit_products' ) ) {
			return $data;
		}

		$data['transfer'] = array(
			'ajax_url' => admin_url( 'admin-ajax.php' ),
			'export' => wp_create_nonce( 'wc-product-export' ),
			'import' => current_user_can( 'import' ) ? wp_create_nonce( 'wc-product-import' ) : '',
			'prepare' => current_user_can( 'import' ) ? wp_create_nonce( self::NONCE ) : '',
		);

		return $data;
	}


	/**
	 * Receive a CSV file and map its columns (admin-ajax, multipart with the file in `import`).
	 *
	 * Answers the stored file path and the mapping WooCommerce's own importer would propose,
	 * `{ from: [column…], to: [field…] }`, with the columns it could not place left empty.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function prepare_import() {
		if ( ! check_ajax_referer( self::NONCE, '_ajax_nonce', false ) ) {
			wp_send_json_error( array( 'message' => __( 'The page has expired. Reload it and try again.', 'flexify-dashboard' ) ), 403 );
		}

		if ( ! WooCommerce::is_active() || ! current_user_can( 'import' ) || ! current_user_can( 'edit_products' ) ) {
			wp_send_json_error( array( 'message' => __( 'You are not allowed to import products.', 'flexify-dashboard' ) ), 403 );
		}

		include_once WC_ABSPATH . 'includes/admin/importers/class-wc-product-csv-importer-controller.php';
		include_once WC_ABSPATH . 'includes/import/class-wc-product-csv-importer.php';

		try {
			$upload = wc_get_container()->get( \Automattic\WooCommerce\Internal\Admin\ImportExport\CSVUploadHelper::class )->handle_csv_upload(
				'product',
				'import',
				array( 'csv' => 'text/csv', 'txt' => 'text/plain' )
			);
		} catch ( \Throwable $error ) {
			wp_send_json_error( array( 'message' => $error->getMessage() ), 400 );
		}

		$delimiter = isset( $_POST['delimiter'] ) && '' !== $_POST['delimiter'] ? wc_clean( wp_unslash( $_POST['delimiter'] ) ) : ','; // phpcs:ignore WordPress.Security.NonceVerification.Missing -- checked above.
		$importer = \WC_Product_CSV_Importer_Controller::get_importer( $upload['file'], array( 'lines' => 1, 'delimiter' => $delimiter ) );
		$headers = $importer->get_raw_keys();

		if ( empty( $headers ) ) {
			wp_send_json_error( array( 'message' => __( 'The file is empty or is not in UTF-8.', 'flexify-dashboard' ) ), 400 );
		}

		wp_send_json_success(
			array(
				'file' => $upload['file'],
				'delimiter' => $delimiter,
				'mapping' => array(
					'from' => array_values( $headers ),
					'to' => array_values( self::auto_map( $headers ) ),
				),
			)
		);
	}


	/**
	 * WooCommerce's automatic column mapping. It lives in a protected method of the importer page's
	 * controller, with no public equivalent, so it is called by reflection.
	 *
	 * @since 2.1.0
	 * @param string[] $headers Column names of the file.
	 * @return string[] A product field for each column ('' when there is none).
	 */
	private static function auto_map( array $headers ) {
		try {
			$controller = ( new \ReflectionClass( \WC_Product_CSV_Importer_Controller::class ) )->newInstanceWithoutConstructor();
			$method = new \ReflectionMethod( \WC_Product_CSV_Importer_Controller::class, 'auto_map_columns' );
			$method->setAccessible( true );
			$mapped = (array) $method->invoke( $controller, $headers );
		} catch ( \Throwable $error ) {
			$mapped = array();
		}

		$fields = array();

		foreach ( array_keys( $headers ) as $index ) {
			$fields[] = isset( $mapped[ $index ] ) ? (string) $mapped[ $index ] : '';
		}

		return $fields;
	}
}
