<?php

namespace MeuMouse\Flexify_Dashboard\Pages\WooCommerce;

defined('ABSPATH') || exit;

/**
 * Class CustomersPage
 *
 * Replaces WooCommerce → Customers (`admin.php?page=wc-admin&path=/customers`) with the customers
 * screen (Vue).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages\WooCommerce
 * @author MeuMouse.com
 */
class CustomersPage extends WooAdminScreen {

	/**
	 * {@inheritdoc}
	 */
	protected function get_paths() {
		return array( '/customers' );
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_page_key() {
		return 'customers';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_entry() {
		return 'entries/customers.ts';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_stylesheet() {
		return 'customers.css';
	}


	/**
	 * {@inheritdoc}
	 */
	protected function get_mount_id() {
		return 'fd-customers-page';
	}
}
