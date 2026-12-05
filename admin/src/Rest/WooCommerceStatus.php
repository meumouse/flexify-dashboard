<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class WooCommerceStatus
 *
 * What WooCommerce → Status and the REST API keys need and WooCommerce's REST API does not give:
 * the log files (written by its file log handler), the scheduled actions (Action Scheduler has no
 * REST routes) and the REST API keys (managed by admin-ajax only).
 *
 * Everything here asks for `manage_woocommerce`, the capability of the screens it replaces.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class WooCommerceStatus {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Lines of a log file returned per page.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const LOG_LINES = 200;

	/**
	 * User meta with when the user last dismissed the fatal errors (Unix time).
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const FATAL_ERRORS_SEEN_META = 'flexify_dashboard_fatal_errors_seen';

	/**
	 * Distinct fatal errors answered at most.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const FATAL_ERRORS_LIMIT = 20;

	/**
	 * Files of the `fatal-errors` log read at most, newest first. WooCommerce writes one a day.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const FATAL_ERROR_FILES = 7;


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( $this, 'register_routes' ) );
	}


	/**
	 * Register the routes, only with WooCommerce active.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		if ( ! WooCommerce::is_active() ) {
			return;
		}

		$can = array( $this, 'can_manage' );

		register_rest_route( self::NAMESPACE, '/woocommerce/logs', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_logs' ),
			'permission_callback' => $can,
			'args' => array(
				'source' => array( 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field' ),
				'page' => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
				'per_page' => array( 'type' => 'integer', 'default' => 20, 'minimum' => 1, 'maximum' => 100 ),
			),
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/logs/sources', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_log_sources' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/logs/(?P<file>[A-Za-z0-9._-]+)', array(
			array(
				'methods' => WP_REST_Server::READABLE,
				'callback' => array( $this, 'get_log' ),
				'permission_callback' => $can,
				'args' => array(
					'page' => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
					'search' => array( 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field' ),
				),
			),
			array(
				'methods' => WP_REST_Server::DELETABLE,
				'callback' => array( $this, 'delete_log' ),
				'permission_callback' => $can,
			),
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/logs/(?P<file>[A-Za-z0-9._-]+)/download', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'download_log' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/fatal-errors', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_fatal_errors' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/fatal-errors/dismiss', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'dismiss_fatal_errors' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/scheduled-actions', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_actions' ),
			'permission_callback' => $can,
			'args' => array(
				'status' => array( 'type' => 'string', 'default' => 'pending', 'enum' => array( 'pending', 'complete', 'failed', 'canceled', 'in-progress', 'past-due' ) ),
				'search' => array( 'type' => 'string', 'sanitize_callback' => 'sanitize_text_field' ),
				'page' => array( 'type' => 'integer', 'default' => 1, 'minimum' => 1 ),
				'per_page' => array( 'type' => 'integer', 'default' => 20, 'minimum' => 1, 'maximum' => 100 ),
			),
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/scheduled-actions/counts', array(
			'methods' => WP_REST_Server::READABLE,
			'callback' => array( $this, 'get_action_counts' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/scheduled-actions/(?P<id>\d+)/(?P<operation>run|cancel)', array(
			'methods' => WP_REST_Server::CREATABLE,
			'callback' => array( $this, 'act_on_action' ),
			'permission_callback' => $can,
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/api-keys', array(
			array(
				'methods' => WP_REST_Server::READABLE,
				'callback' => array( $this, 'get_keys' ),
				'permission_callback' => $can,
			),
			array(
				'methods' => WP_REST_Server::CREATABLE,
				'callback' => array( $this, 'create_key' ),
				'permission_callback' => $can,
				'args' => $this->key_args( true ),
			),
		) );

		register_rest_route( self::NAMESPACE, '/woocommerce/api-keys/(?P<id>\d+)', array(
			array(
				'methods' => WP_REST_Server::EDITABLE,
				'callback' => array( $this, 'update_key' ),
				'permission_callback' => $can,
				'args' => $this->key_args( false ),
			),
			array(
				'methods' => WP_REST_Server::DELETABLE,
				'callback' => array( $this, 'delete_key' ),
				'permission_callback' => $can,
			),
		) );
	}


	/**
	 * Only who manages the store.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public function can_manage() {
		return current_user_can( 'manage_woocommerce' );
	}


	/* Logs ------------------------------------------------------------------------------------------- */

	/**
	 * The file log controller, when the store logs to files (WooCommerce's default).
	 *
	 * @since 2.1.0
	 * @return \Automattic\WooCommerce\Internal\Admin\Logging\FileV2\FileController|WP_Error
	 */
	private function files() {
		$controller = \Automattic\WooCommerce\Internal\Admin\Logging\FileV2\FileController::class;
		$settings = \Automattic\WooCommerce\Internal\Admin\Logging\Settings::class;

		if ( ! class_exists( $controller ) || ! class_exists( $settings ) ) {
			return new WP_Error( 'flexify_dashboard_logs_unavailable', __( 'This version of WooCommerce keeps logs in a way the panel cannot read.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		// The logging settings read their option through WC_Admin_Settings, which a REST request has not loaded.
		include_once WC_ABSPATH . 'includes/admin/class-wc-admin-settings.php';

		$handler = wc_get_container()->get( $settings )->get_default_handler();

		if ( \Automattic\WooCommerce\Internal\Admin\Logging\LogHandlerFileV2::class !== $handler ) {
			return new WP_Error( 'flexify_dashboard_logs_not_files', __( 'The store keeps its logs in the database; they are on the classic screen.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		return wc_get_container()->get( $controller );
	}


	/**
	 * The log files, newest first, with the sources there are.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_logs( WP_REST_Request $request ) {
		$files = $this->files();

		if ( is_wp_error( $files ) ) {
			return $files;
		}

		$per_page = (int) $request['per_page'];
		$args = array(
			'per_page' => $per_page,
			'offset' => ( (int) $request['page'] - 1 ) * $per_page,
			'orderby' => 'modified',
			'order' => 'desc',
		);

		if ( ! empty( $request['source'] ) ) {
			$args['source'] = (string) $request['source'];
			$args['exact_source'] = true;
		}

		$list = $files->get_files( $args );
		$total = $files->get_files( $args, true );

		if ( is_wp_error( $list ) ) {
			return $list;
		}

		$items = array_map(
			function ( $file ) {
				return array(
					'id' => $file->get_file_id(),
					'source' => $file->get_source(),
					'created' => gmdate( 'c', $file->get_created_timestamp() ),
					'modified' => $file->get_modified_timestamp() ? gmdate( 'c', (int) $file->get_modified_timestamp() ) : null,
					'size' => (int) $file->get_file_size(),
				);
			},
			$list
		);

		$response = new WP_REST_Response( $items );
		$response->header( 'X-WP-Total', (int) $total );
		$response->header( 'X-WP-TotalPages', (int) ceil( (int) $total / $per_page ) );

		return $response;
	}


	/**
	 * The sources there are log files of.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_log_sources() {
		$files = $this->files();

		if ( is_wp_error( $files ) ) {
			return $files;
		}

		return new WP_REST_Response( array_values( (array) $files->get_file_sources() ) );
	}


	/**
	 * A page of a log file's lines, newest last as written; optionally only lines with a term.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_log( WP_REST_Request $request ) {
		$files = $this->files();

		if ( is_wp_error( $files ) ) {
			return $files;
		}

		$file = $files->get_file_by_id( (string) $request['file'] );

		if ( is_wp_error( $file ) || ! $file || ! $file->is_readable() ) {
			return new WP_Error( 'flexify_dashboard_log_not_found', __( 'This log file does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$lines = file( $file->get_path(), FILE_IGNORE_NEW_LINES ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- a local log file, read whole.
		$lines = is_array( $lines ) ? $lines : array();
		$search = (string) $request['search'];

		if ( '' !== $search ) {
			$lines = array_values( array_filter( $lines, fn( $line ) => false !== stripos( $line, $search ) ) );
		}

		$total = count( $lines );
		$pages = max( 1, (int) ceil( $total / self::LOG_LINES ) );
		$page = min( (int) $request['page'], $pages );

		$response = new WP_REST_Response(
			array(
				'id' => $file->get_file_id(),
				'source' => $file->get_source(),
				'lines' => array_slice( $lines, ( $page - 1 ) * self::LOG_LINES, self::LOG_LINES ),
			)
		);
		$response->header( 'X-WP-Total', $total );
		$response->header( 'X-WP-TotalPages', $pages );

		return $response;
	}


	/**
	 * A whole log file, to be saved by the browser, under the name WooCommerce's own export gives it.
	 *
	 * Answered as JSON like every other route: a link the browser follows by itself cannot carry
	 * the REST nonce in a header, and the file is plain text the page can hand over as it is.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function download_log( WP_REST_Request $request ) {
		$files = $this->files();

		if ( is_wp_error( $files ) ) {
			return $files;
		}

		$file = $files->get_file_by_id( (string) $request['file'] );

		if ( is_wp_error( $file ) || ! $file || ! $file->is_readable() ) {
			return new WP_Error( 'flexify_dashboard_log_not_found', __( 'This log file does not exist.', 'flexify-dashboard' ), array( 'status' => 404 ) );
		}

		$content = file_get_contents( $file->get_path() ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- a local log file, read whole.

		return new WP_REST_Response(
			array(
				'name' => $file->get_file_id() . '.log',
				'content' => is_string( $content ) ? $content : '',
			)
		);
	}


	/**
	 * Delete a log file.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function delete_log( WP_REST_Request $request ) {
		$files = $this->files();

		if ( is_wp_error( $files ) ) {
			return $files;
		}

		return new WP_REST_Response( array( 'deleted' => $files->delete_files( array( (string) $request['file'] ) ) ) );
	}


	/* Fatal errors ------------------------------------------------------------------------------------- */

	/**
	 * The fatal errors WooCommerce logged that this user has not dismissed, newest first.
	 *
	 * WooCommerce writes every PHP fatal of the site, whichever plugin raised it, to its
	 * `fatal-errors` log at shutdown. The same error on every request would bury the others, so
	 * equal ones (message, file and line) are answered once, with how many times they happened.
	 *
	 * A store that logs to the database answers an empty list rather than an error: this is read
	 * by the notifications of every screen, and a failure there would be noise on all of them.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_fatal_errors() {
		$files = $this->files();
		$list = is_wp_error( $files ) ? array() : $files->get_files(
			array(
				'source' => 'fatal-errors',
				'exact_source' => true,
				'orderby' => 'modified',
				'order' => 'desc',
				'per_page' => self::FATAL_ERROR_FILES,
			)
		);

		$seen = (int) get_user_meta( get_current_user_id(), self::FATAL_ERRORS_SEEN_META, true );
		$errors = array();

		foreach ( is_array( $list ) ? $list : array() as $file ) {
			// A file last written before the dismissal has nothing new: not opening it is what keeps
			// this cheap on the screens where there is nothing to show.
			if ( (int) $file->get_modified_timestamp() <= $seen || ! $file->is_readable() ) {
				continue;
			}

			$lines = file( $file->get_path(), FILE_IGNORE_NEW_LINES ); // phpcs:ignore WordPress.WP.AlternativeFunctions -- a local log file, read whole.

			foreach ( is_array( $lines ) ? $lines : array() as $line ) {
				$entry = self::parse_fatal_error( $line );

				if ( ! $entry || $entry['time'] <= $seen ) {
					continue;
				}

				$id = md5( $entry['message'] . '|' . $entry['file'] . '|' . $entry['line'] );

				if ( isset( $errors[ $id ] ) ) {
					$errors[ $id ]['count']++;
					$errors[ $id ]['time'] = max( $errors[ $id ]['time'], $entry['time'] );
				} else {
					$errors[ $id ] = array( 'id' => $id, 'count' => 1 ) + $entry;
				}
			}
		}

		usort( $errors, fn( $a, $b ) => $b['time'] <=> $a['time'] );

		return new WP_REST_Response(
			array_map(
				function ( $error ) {
					$error['last'] = gmdate( 'c', $error['time'] );
					unset( $error['time'] );

					return $error;
				},
				array_slice( $errors, 0, self::FATAL_ERRORS_LIMIT )
			)
		);
	}


	/**
	 * One line of the `fatal-errors` log, as WooCommerce's file handler writes it:
	 * `2026-12-02T13:09:42+00:00 CRITICAL <message> CONTEXT: {"error":{"type":1,"file":"…","line":157},…}`.
	 *
	 * @since 2.1.0
	 * @param string $line Log line.
	 * @return array|null Time (Unix), message, file (relative to the site) and line; null for a line that is not an entry.
	 */
	private static function parse_fatal_error( $line ) {
		$parts = explode( ' CONTEXT: ', $line, 2 );

		if ( ! preg_match( '/^(\d{4}-\d{2}-\d{2}T\S+) [A-Z]+ (.+)$/s', $parts[0], $matches ) ) {
			return null;
		}

		$context = isset( $parts[1] ) ? json_decode( $parts[1], true ) : null;
		$path = (string) ( $context['error']['file'] ?? '' );
		$number = (int) ( $context['error']['line'] ?? 0 );
		$message = $matches[2];

		// PHP ends an uncaught exception's message with where it was thrown, which is shown on its own.
		if ( '' !== $path ) {
			$message = str_replace( ' in ' . $path . ':' . $number, '', $message );
		}

		return array(
			'time' => (int) strtotime( $matches[1] ),
			'message' => trim( $message ),
			'file' => str_replace( wp_normalize_path( ABSPATH ), '', wp_normalize_path( $path ) ),
			'line' => $number,
		);
	}


	/**
	 * Dismiss the fatal errors logged so far, for this user. The log is left as it is: the errors
	 * stay on the logs screen, and for whoever else manages the store.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function dismiss_fatal_errors() {
		$now = time();

		update_user_meta( get_current_user_id(), self::FATAL_ERRORS_SEEN_META, $now );

		return new WP_REST_Response( array( 'seen' => gmdate( 'c', $now ) ) );
	}


	/* Scheduled actions -------------------------------------------------------------------------------- */

	/**
	 * Scheduled actions by status, newest first.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_actions( WP_REST_Request $request ) {
		if ( ! class_exists( 'ActionScheduler' ) ) {
			return new WP_Error( 'flexify_dashboard_no_scheduler', __( 'Action Scheduler is not loaded.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		$store = \ActionScheduler::store();
		$status = (string) $request['status'];
		$per_page = (int) $request['per_page'];
		$query = array(
			'per_page' => $per_page,
			'offset' => ( (int) $request['page'] - 1 ) * $per_page,
			'orderby' => 'date',
			'order' => 'pending' === $status ? 'ASC' : 'DESC',
		);

		if ( 'past-due' === $status ) {
			$query['status'] = \ActionScheduler_Store::STATUS_PENDING;
			$query['date'] = as_get_datetime_object();
			$query['date_compare'] = '<=';
		} else {
			$query['status'] = $status;
		}

		if ( ! empty( $request['search'] ) ) {
			$query['search'] = (string) $request['search'];
		}

		$ids = $store->query_actions( $query );
		$total = (int) $store->query_actions( $query, 'count' );
		$items = array();

		foreach ( $ids as $id ) {
			$action = $store->fetch_action( $id );
			$date = $action->get_schedule() ? $action->get_schedule()->get_date() : null;

			$items[] = array(
				'id' => (int) $id,
				'hook' => $action->get_hook(),
				'group' => $action->get_group(),
				'args' => $action->get_args(),
				'status' => $store->get_status( $id ),
				'date' => $date ? $date->format( 'c' ) : null,
				'log' => $this->action_log( (int) $id ),
			);
		}

		$response = new WP_REST_Response( $items );
		$response->header( 'X-WP-Total', $total );
		$response->header( 'X-WP-TotalPages', (int) ceil( $total / $per_page ) );

		return $response;
	}


	/**
	 * How many actions there are in each status.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response|WP_Error
	 */
	public function get_action_counts() {
		if ( ! class_exists( 'ActionScheduler' ) ) {
			return new WP_Error( 'flexify_dashboard_no_scheduler', __( 'Action Scheduler is not loaded.', 'flexify-dashboard' ), array( 'status' => 501 ) );
		}

		$store = \ActionScheduler::store();
		$counts = array();

		foreach ( array( 'pending', 'complete', 'failed', 'canceled', 'in-progress' ) as $name ) {
			$counts[ $name ] = (int) $store->query_actions( array( 'status' => $name ), 'count' );
		}

		$counts['past-due'] = (int) $store->query_actions(
			array(
				'status' => \ActionScheduler_Store::STATUS_PENDING,
				'date' => as_get_datetime_object(),
				'date_compare' => '<=',
			),
			'count'
		);

		return new WP_REST_Response( $counts );
	}


	/**
	 * The log lines of an action (when it ran, failed or was canceled), newest last.
	 *
	 * @since 2.1.0
	 * @param int $id Action id.
	 * @return string[]
	 */
	private function action_log( $id ) {
		$entries = array();

		foreach ( \ActionScheduler::logger()->get_logs( $id ) as $entry ) {
			$entries[] = $entry->get_message();
		}

		return array_slice( $entries, -5 );
	}


	/**
	 * Run a pending action now, or cancel it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function act_on_action( WP_REST_Request $request ) {
		$id = (int) $request['id'];

		try {
			if ( 'cancel' === $request['operation'] ) {
				\ActionScheduler::store()->cancel_action( $id );
			} else {
				\ActionScheduler::runner()->process_action( $id, 'Flexify Dashboard' );
			}
		} catch ( \Throwable $error ) {
			return new WP_Error( 'flexify_dashboard_action_failed', $error->getMessage(), array( 'status' => 500 ) );
		}

		return new WP_REST_Response( array( 'id' => $id, 'status' => \ActionScheduler::store()->get_status( $id ) ) );
	}


	/* REST API keys -------------------------------------------------------------------------------------- */

	/**
	 * Arguments of a key, as WooCommerce's form posts them.
	 *
	 * @since 2.1.0
	 * @param bool $creating Whether the key is being created (the user is then required).
	 * @return array
	 */
	private function key_args( $creating ) {
		return array(
			'description' => array( 'type' => 'string', 'required' => $creating, 'sanitize_callback' => 'sanitize_text_field' ),
			'user_id' => array( 'type' => 'integer', 'required' => $creating ),
			'permissions' => array( 'type' => 'string', 'enum' => array( 'read', 'write', 'read_write' ), 'default' => 'read' ),
		);
	}


	/**
	 * The keys, without their secrets.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_keys() {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- WooCommerce's own table, which has no API.
		$rows = $wpdb->get_results( "SELECT key_id, user_id, description, permissions, truncated_key, last_access FROM {$wpdb->prefix}woocommerce_api_keys ORDER BY key_id DESC", ARRAY_A );

		return new WP_REST_Response(
			array_map(
				function ( $row ) {
					$user = get_userdata( (int) $row['user_id'] );

					return array(
						'id' => (int) $row['key_id'],
						'description' => (string) $row['description'],
						'permissions' => (string) $row['permissions'],
						'truncated_key' => '…' . $row['truncated_key'],
						'last_access' => $row['last_access'] ? mysql2date( 'c', $row['last_access'] ) : null,
						'user' => $user ? array( 'id' => $user->ID, 'name' => $user->display_name ) : null,
					);
				},
				(array) $rows
			)
		);
	}


	/**
	 * Create a key. The consumer key and secret are answered here and never again: the key is
	 * stored hashed, as WooCommerce stores it.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response|WP_Error
	 */
	public function create_key( WP_REST_Request $request ) {
		global $wpdb;

		$user_id = (int) $request['user_id'];

		if ( ! get_userdata( $user_id ) || ! user_can( $user_id, 'read' ) ) {
			return new WP_Error( 'flexify_dashboard_invalid_user', __( 'Choose an existing user for the key.', 'flexify-dashboard' ), array( 'status' => 400 ) );
		}

		$consumer_key = 'ck_' . wc_rand_hash();
		$consumer_secret = 'cs_' . wc_rand_hash();

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- WooCommerce's own table, which has no API.
		$wpdb->insert(
			$wpdb->prefix . 'woocommerce_api_keys',
			array(
				'user_id' => $user_id,
				'description' => (string) $request['description'],
				'permissions' => (string) $request['permissions'],
				'consumer_key' => wc_api_hash( $consumer_key ),
				'consumer_secret' => $consumer_secret,
				'truncated_key' => substr( $consumer_key, -7 ),
			),
			array( '%d', '%s', '%s', '%s', '%s', '%s' )
		);

		return new WP_REST_Response(
			array(
				'id' => (int) $wpdb->insert_id,
				'consumer_key' => $consumer_key,
				'consumer_secret' => $consumer_secret,
			),
			201
		);
	}


	/**
	 * Change a key's description or permissions.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function update_key( WP_REST_Request $request ) {
		global $wpdb;

		$data = array( 'permissions' => (string) $request['permissions'] );

		if ( null !== $request['description'] ) {
			$data['description'] = (string) $request['description'];
		}

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- WooCommerce's own table, which has no API.
		$wpdb->update( $wpdb->prefix . 'woocommerce_api_keys', $data, array( 'key_id' => (int) $request['id'] ) );

		return $this->get_keys();
	}


	/**
	 * Revoke a key.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request.
	 * @return WP_REST_Response
	 */
	public function delete_key( WP_REST_Request $request ) {
		global $wpdb;

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery -- WooCommerce's own table, which has no API.
		$deleted = $wpdb->delete( $wpdb->prefix . 'woocommerce_api_keys', array( 'key_id' => (int) $request['id'] ), array( '%d' ) );

		return new WP_REST_Response( array( 'deleted' => (bool) $deleted ) );
	}
}
