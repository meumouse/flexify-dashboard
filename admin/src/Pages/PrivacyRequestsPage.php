<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Rest\PrivacyRequests;

defined('ABSPATH') || exit;

/**
 * Class PrivacyRequestsPage
 *
 * Replaces Tools → Export Personal Data and Erase Personal Data. The requests come from the
 * `privacy/requests` routes; the page prints how many exporters and erasers the site has, which
 * plugins register and the screen walks through, one at a time, to build a file or erase the data.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class PrivacyRequestsPage extends ModernScreen {

	/**
	 * Option that turns the screens on.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const OPTION = 'use_modern_privacy_requests';

	/**
	 * The native files: kind of request => file.
	 *
	 * @since 2.1.0
	 * @var array<string, string>
	 */
	private const FILES = array(
		'export' => 'export-personal-data.php',
		'erase'  => 'erase-personal-data.php',
	);

	/**
	 * The kind of request of the current page.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private $type = 'export';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		foreach ( self::FILES as $type => $file ) {
			add_action(
				'load-' . $file,
				function () use ( $type ) {
					$this->maybe_take_over( $type );
				}
			);
		}
	}


	/**
	 * Take over a screen, on a plain visit.
	 *
	 * @since 2.1.0
	 * @param string $type `export` or `erase`.
	 * @return void
	 */
	private function maybe_take_over( $type ) {
		if ( self::is_classic_requested() || false === Settings::get_setting( self::OPTION, true ) || ! current_user_can( PrivacyRequests::TYPES[ $type ]['capability'] ) ) {
			return;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return;
		}

		// A row or bulk action of the native table, which carries its own nonce.
		if ( isset( $_GET['action'] ) ) { // phpcs:ignore WordPress.Security.NonceVerification.Recommended
			return;
		}

		$this->type = $type;
		$this->take_over();
	}


	/**
	 * What the screen needs besides the requests.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_boot_json() {
		$tabs = array();

		foreach ( self::FILES as $type => $file ) {
			if ( current_user_can( PrivacyRequests::TYPES[ $type ]['capability'] ) ) {
				$tabs[] = array(
					'id'  => $type,
					'url' => admin_url( $file ),
				);
			}
		}

		$statuses = array();

		foreach ( _wp_privacy_statuses() as $status => $label ) {
			$statuses[] = array(
				'value' => str_replace( 'request-', '', $status ),
				'label' => $label,
			);
		}

		/** This filter is documented in wp-admin/includes/ajax-actions.php */
		$exporters = (array) apply_filters( 'wp_privacy_personal_data_exporters', array() );
		/** This filter is documented in wp-admin/includes/ajax-actions.php */
		$erasers = (array) apply_filters( 'wp_privacy_personal_data_erasers', array() );

		return array(
			'type'     => $this->type,
			'tabs'     => $tabs,
			'statuses' => $statuses,
			// How many steps a job has: core's actions take the index of one exporter or eraser at a time.
			'steps'    => 'export' === $this->type ? count( $exporters ) : count( $erasers ),
			'ajax_url' => admin_url( 'admin-ajax.php' ),
			// Erasing asks for more than opening the screen does.
			'can_run'  => 'export' === $this->type || current_user_can( 'delete_users' ),
		);
	}


	/**
	 * Vite entry file.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_entry() {
		return 'entries/privacy.ts';
	}


	/**
	 * Stylesheet used when the manifest names none.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_stylesheet() {
		return 'privacy.css';
	}


	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_mount_id() {
		return 'fd-privacy-page';
	}
}
