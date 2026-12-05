<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use MeuMouse\Flexify_Dashboard\Integrations\WooCommerce\WooCommerce;

use WC_Order;

defined('ABSPATH') || exit;

/**
 * Class ListExtensions
 *
 * What other plugins add to a list of wp-admin, for the plugin's own list of the same things: the
 * columns (an ERP's sync state on an order, a field on a user) with their cells for the rows on
 * screen, and the bulk actions, which it also runs.
 *
 * This is not a REST route, and cannot be one, for the reason `PostsTables` gives: plugins register
 * `manage_{screen}_columns`, `bulk_actions-{screen}` and `handle_bulk_actions-{screen}` from classes
 * they only load behind `is_admin()`, which is false while REST answers. A route would return
 * nothing and say nothing about it. So this is an admin page that answers JSON and nothing else:
 *
 * - `GET admin.php?page=flexify-dashboard-list-extensions&list=orders&ids=1,2,3&_wpnonce=<wp_rest nonce>`
 *   answers `columns` (`key`, `label`, in the order the plugins placed them, without the ones the
 *   native list draws itself), `cells` (row id → column key → HTML, cut down to inline formatting,
 *   links and images), `bulk_actions` (`id`, `label`), `row_actions` (row id → list of `id`,
 *   `label`, `url`: the links plugins add to a row) and `states` (row id → the labels plugins put
 *   next to its title).
 * - `POST` to the same address with `{ "action": "…", "ids": [ … ] }` runs a bulk action through
 *   `handle_bulk_actions-{screen}` and answers `done`, the number of rows handed to it.
 *
 * `list` is one of `orders`, `subscriptions`, `products`, `coupons`, `posts`, `users`, `comments`,
 * `terms` and `media`; `type` is the post type of `posts` and the taxonomy of `terms`.
 *
 * A plugin needs nothing new to show up here: the hooks are the ones of the native list.
 *
 * What stays out, on purpose: a bulk action a plugin handles by reading the request on
 * `load-edit.php` instead of the filter, and the notice it would print on the next page from the
 * arguments of the redirect — there is no next page.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ListExtensions {

	/**
	 * Hidden page slug.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const PAGE_SLUG = 'flexify-dashboard-list-extensions';

	/**
	 * Most rows answered or acted on at once: the largest page a list offers.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const LIMIT = 100;

	/**
	 * Bulk actions of WooCommerce's orders list, which the plugin's list has its own controls for.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const ORDER_ACTIONS = array( 'edit', 'trash', 'untrash', 'delete', 'mark_processing', 'mark_on-hold', 'mark_completed', 'mark_cancelled', 'remove_personal_data' );


	/**
	 * Constructor.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'admin_menu', array( $this, 'register_hidden_page' ) );
	}


	/**
	 * Register the hidden admin page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_hidden_page() {
		// Each list checks its own capability: the page itself is for anyone signed in.
		$hook = add_submenu_page( '', 'List extensions', 'List extensions', 'read', self::PAGE_SLUG, '__return_null' );

		// `load-{$hook}` fires before admin-header.php prints anything: answering there sends JSON alone.
		if ( $hook ) {
			add_action( "load-{$hook}", array( $this, 'send' ) );
		}
	}


	/**
	 * Answer with what plugins add to the requested list, or run one of their bulk actions.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function send() {
		$nonce = isset( $_GET['_wpnonce'] ) ? sanitize_text_field( wp_unslash( $_GET['_wpnonce'] ) ) : '';

		if ( ! wp_verify_nonce( $nonce, 'wp_rest' ) ) {
			wp_send_json_error( null, 403 );
		}

		$list = $this->describe(
			isset( $_GET['list'] ) ? sanitize_key( wp_unslash( $_GET['list'] ) ) : '',
			isset( $_GET['type'] ) ? sanitize_key( wp_unslash( $_GET['type'] ) ) : ''
		);

		if ( ! $list || ! current_user_can( $list['capability'] ) ) {
			wp_send_json_error( null, 403 );
		}

		// Whatever a callback prints outside a cell would arrive glued to the front of the JSON.
		ob_start();

		// Plugins that look at the screen before adding a column or an action expect the native list,
		// and WooCommerce loads its own list classes when the screen is set.
		set_current_screen( $list['screen'] );

		$answer = 'POST' === ( $_SERVER['REQUEST_METHOD'] ?? '' ) ? $this->run( $list ) : $this->read( $list );

		ob_end_clean();

		if ( null === $answer ) {
			wp_send_json_error( null, 400 );
		}

		wp_send_json( $answer );
	}


	/**
	 * The columns, their cells for the requested rows, and the bulk actions.
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @return array
	 */
	private function read( array $list ) {
		$ids = array_slice( wp_parse_id_list( isset( $_GET['ids'] ) ? sanitize_text_field( wp_unslash( $_GET['ids'] ) ) : '' ), 0, self::LIMIT );
		$columns = $this->get_columns( $list );
		$cells = array();
		$row_actions = array();
		$states = array();

		foreach ( $ids as $id ) {
			if ( ! call_user_func( $list['can'], $id ) ) {
				continue;
			}

			foreach ( $columns as $column ) {
				$cells[ $id ][ $column['key'] ] = $this->render_cell( $list, $column['key'], $id );
			}

			$actions = empty( $list['row_actions'] ) ? array() : $this->get_row_actions( $list, $id );
			$labels = empty( $list['states'] ) ? array() : $this->get_states( $list, $id );

			if ( $actions ) {
				$row_actions[ $id ] = $actions;
			}

			if ( $labels ) {
				$states[ $id ] = $labels;
			}
		}

		return array(
			'columns' => $columns,
			// An object even when empty: an empty PHP array would be a JSON list.
			'cells' => (object) $cells,
			'bulk_actions' => $this->get_bulk_actions( $list ),
			'row_actions' => (object) $row_actions,
			'states' => (object) $states,
		);
	}


	/**
	 * The links plugins add to a row.
	 *
	 * A filter of row actions answers each one as the HTML of a link, or (the orders list) as an
	 * array with `url` and `name`. Either way only the address and the text are kept: the menu of
	 * the row draws them.
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @param int   $id Row id.
	 * @return array List of `id`, `label`, `url`.
	 */
	private function get_row_actions( array $list, $id ) {
		ob_start();

		try {
			$all = (array) call_user_func( $list['row_actions'], $id );
		} catch ( \Throwable $error ) {
			$all = array();
		}

		ob_end_clean();

		$actions = array();

		foreach ( $all as $key => $action ) {
			if ( in_array( (string) $key, $list['core_row_actions'] ?? array(), true ) ) {
				continue;
			}

			if ( is_array( $action ) ) {
				$url = (string) ( $action['url'] ?? '' );
				$label = (string) ( $action['name'] ?? '' );
			} else {
				$url = preg_match( '#<a\b[^>]*\bhref=(["\'])(.*?)\1#is', (string) $action, $match ) ? html_entity_decode( $match[2], ENT_QUOTES ) : '';
				$label = (string) $action;
			}

			$url = esc_url_raw( $url );
			$label = trim( wp_strip_all_tags( $label ) );

			// A link that goes nowhere is a control a script of the native list would answer: not here.
			if ( '' === $label || '' === $url || '#' === $url[0] ) {
				continue;
			}

			$actions[] = array(
				'id' => (string) $key,
				'label' => $label,
				'url' => $url,
			);
		}

		return $actions;
	}


	/**
	 * The labels plugins put next to the title of a row ("Elementor", "Front page" of a builder).
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @param int   $id Row id.
	 * @return string[]
	 */
	private function get_states( array $list, $id ) {
		ob_start();

		try {
			$all = (array) call_user_func( $list['states'], $id );
		} catch ( \Throwable $error ) {
			$all = array();
		}

		ob_end_clean();

		return array_values( array_filter( array_map( fn( $label ) => trim( wp_strip_all_tags( (string) $label ) ), $all ), 'strlen' ) );
	}


	/**
	 * Run a bulk action a plugin registered, on the rows the user may act on.
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @return array|null `done`, the number of rows handed to the plugin; null for a request that names no such action.
	 */
	private function run( array $list ) {
		$body = json_decode( (string) file_get_contents( 'php://input' ), true );
		$action = is_array( $body ) && isset( $body['action'] ) ? sanitize_text_field( (string) $body['action'] ) : '';
		$ids = is_array( $body ) && isset( $body['ids'] ) ? array_slice( wp_parse_id_list( $body['ids'] ), 0, self::LIMIT ) : array();
		$ids = array_values( array_filter( $ids, $list['can'] ) );

		// Only what a plugin added: the native actions have their own routes, with their own checks.
		if ( ! $ids || ! in_array( $action, array_column( $this->get_bulk_actions( $list ), 'id' ), true ) ) {
			return null;
		}

		/** This filter is documented in wp-admin/edit.php */
		apply_filters( "handle_bulk_actions-{$list['screen']}", $list['url'], $action, $ids ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores

		return array( 'done' => count( $ids ) );
	}


	/**
	 * The columns plugins added to the list.
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @return array List of `key`, `label`.
	 */
	private function get_columns( array $list ) {
		if ( empty( $list['columns'] ) ) {
			return array();
		}

		// Plugins place their column next to one of the native ones, so the filters start from those.
		$core = array_fill_keys( $list['core_columns'], '' );
		$columns = array();

		foreach ( array_diff_key( (array) call_user_func( $list['columns'], $core ), $core ) as $key => $label ) {
			// A taxonomy column is drawn by the list table itself, not by a hook: its cell would be empty.
			if ( 0 === strpos( (string) $key, 'taxonomy-' ) ) {
				continue;
			}

			$label = trim( wp_strip_all_tags( (string) $label ) );

			$columns[] = array(
				'key' => (string) $key,
				// A header that is only an icon has no text to show.
				'label' => '' === $label ? (string) $key : $label,
			);
		}

		return $columns;
	}


	/**
	 * What the plugins print in a column for a row.
	 *
	 * @since 2.1.0
	 * @param array  $list The list, as `describe()` returns it.
	 * @param string $key Column key.
	 * @param int    $id Row id.
	 * @return string
	 */
	private function render_cell( array $list, $key, $id ) {
		// An action echoes its cell and a filter returns it; `cell` may do either.
		return Fragment::capture( fn() => call_user_func( $list['cell'], $key, $id ), false );
	}


	/**
	 * The bulk actions plugins added to the list.
	 *
	 * @since 2.1.0
	 * @param array $list The list, as `describe()` returns it.
	 * @return array List of `id`, `label`.
	 */
	private function get_bulk_actions( array $list ) {
		$core = array_fill_keys( $list['core_actions'], '' );

		/** This filter is documented in wp-admin/includes/class-wp-list-table.php */
		$all = (array) apply_filters( "bulk_actions-{$list['screen']}", $core ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
		$actions = array();

		foreach ( array_diff_key( $all, $core ) as $key => $label ) {
			// A group of actions (WordPress 5.6): the group's title is not an action.
			foreach ( is_array( $label ) ? $label : array( $key => $label ) as $id => $text ) {
				$text = trim( wp_strip_all_tags( (string) $text ) );

				if ( '' !== $text && ! in_array( (string) $id, $list['core_actions'], true ) ) {
					$actions[] = array(
						'id' => (string) $id,
						'label' => $text,
					);
				}
			}
		}

		return $actions;
	}


	/**
	 * How a list is extended: its native screen, who may see it, which hooks hold its columns and
	 * cells, and what the native list has that the plugin's own list already draws.
	 *
	 * @since 2.1.0
	 * @param string $name List name.
	 * @param string $type Post type or taxonomy, for the lists that have one.
	 * @return array|null {
	 *     @type string        $screen Id of the native screen; names the bulk action hooks.
	 *     @type string        $capability Capability to see the list.
	 *     @type string        $url Address of the native list, which bulk handlers build their redirect from.
	 *     @type string[]      $core_columns Columns of the native list.
	 *     @type callable|null $columns Receives the native columns, returns them with the plugins'. Null when the list has no columns to add to.
	 *     @type callable      $cell Receives a column key and a row id; echoes or returns the cell.
	 *     @type callable      $can Whether the user may see and act on a row id.
	 *     @type string[]      $core_actions Bulk actions of the native list.
	 *     @type callable      $row_actions Optional. Receives a row id; returns what plugins add to the actions of the row.
	 *     @type string[]      $core_row_actions Optional. Row actions the plugin's list has its own controls for.
	 *     @type callable      $states Optional. Receives a row id; returns the labels plugins put next to its title.
	 * }
	 */
	private function describe( $name, $type ) {
		switch ( $name ) {
			case 'orders':
				return WooCommerce::is_active() ? $this->describe_orders( 'shop_order' ) : null;

			case 'subscriptions':
				return WooCommerce::is_active() && function_exists( 'wcs_get_subscription' ) ? $this->describe_orders( 'shop_subscription' ) : null;

			case 'products':
				return WooCommerce::is_active() ? $this->describe_posts( 'product', true ) : null;

			case 'coupons':
				return WooCommerce::is_active() ? $this->describe_posts( 'shop_coupon', true ) : null;

			case 'posts':
				// The columns of a posts list come with its rows, from `PostsTables`.
				return $this->describe_posts( $type, false );

			case 'users':
				return array(
					'screen' => 'users',
					'capability' => 'list_users',
					'url' => admin_url( 'users.php' ),
					'core_columns' => array( 'cb', 'username', 'name', 'email', 'role', 'posts' ),
					/** This filter is documented in wp-admin/includes/class-wp-screen.php */
					'columns' => fn( $core ) => apply_filters( 'manage_users_columns', $core ),
					/** This filter is documented in wp-admin/includes/class-wp-users-list-table.php */
					'cell' => fn( $key, $id ) => apply_filters( 'manage_users_custom_column', '', $key, $id ),
					'can' => fn( $id ) => get_userdata( $id ) && current_user_can( 'edit_user', $id ),
					'core_actions' => array( 'delete', 'remove', 'resetpassword' ),
					/** This filter is documented in wp-admin/includes/class-wp-users-list-table.php */
					'row_actions' => fn( $id ) => apply_filters( 'user_row_actions', array(), get_userdata( $id ) ),
				);

			case 'comments':
				return array(
					'screen' => 'edit-comments',
					'capability' => 'moderate_comments',
					'url' => admin_url( 'edit-comments.php' ),
					'core_columns' => array( 'cb', 'author', 'comment', 'response', 'date' ),
					/** This filter is documented in wp-admin/includes/class-wp-screen.php */
					'columns' => fn( $core ) => apply_filters( 'manage_edit-comments_columns', $core ), // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
					'cell' => function ( $key, $id ) {
						// Callbacks read the row from the global, as inside the native list.
						$GLOBALS['comment'] = get_comment( $id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

						/** This action is documented in wp-admin/includes/class-wp-comments-list-table.php */
						do_action( 'manage_comments_custom_column', $key, $id );
					},
					'can' => fn( $id ) => current_user_can( 'edit_comment', $id ),
					'core_actions' => array( 'unapprove', 'approve', 'spam', 'unspam', 'trash', 'untrash', 'delete' ),
					/** This filter is documented in wp-admin/includes/class-wp-comments-list-table.php */
					'row_actions' => fn( $id ) => apply_filters( 'comment_row_actions', array(), get_comment( $id ) ),
				);

			case 'terms':
				$taxonomy = get_taxonomy( $type );

				if ( ! $taxonomy ) {
					return null;
				}

				return array(
					'screen' => "edit-{$type}",
					'capability' => $taxonomy->cap->manage_terms,
					'url' => admin_url( 'edit-tags.php?taxonomy=' . $type ),
					// `handle` is the grip WooCommerce sorts its terms by; the list has its own order.
					'core_columns' => array( 'cb', 'name', 'description', 'slug', 'posts', 'links', 'handle' ),
					/** This filter is documented in wp-admin/includes/class-wp-screen.php */
					'columns' => fn( $core ) => apply_filters( "manage_edit-{$type}_columns", $core ), // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
					/** This filter is documented in wp-admin/includes/class-wp-terms-list-table.php */
					'cell' => fn( $key, $id ) => apply_filters( "manage_{$type}_custom_column", '', $key, $id ),
					'can' => fn( $id ) => (bool) term_exists( $id, $type ),
					'core_actions' => array( 'delete' ),
					'row_actions' => function ( $id ) use ( $type ) {
						$term = get_term( $id, $type );

						/** This filter is documented in wp-admin/includes/class-wp-terms-list-table.php */
						$actions = apply_filters( 'tag_row_actions', array(), $term );

						/** This filter is documented in wp-admin/includes/class-wp-terms-list-table.php */
						return apply_filters( "{$type}_row_actions", $actions, $term ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.DynamicHooknameFound
					},
				);

			case 'media':
				return array(
					'screen' => 'upload',
					'capability' => 'upload_files',
					'url' => admin_url( 'upload.php' ),
					'core_columns' => array(),
					// The library is a grid: there is no column to add to.
					'columns' => null,
					'cell' => '__return_empty_string',
					'can' => fn( $id ) => 'attachment' === get_post_type( $id ) && current_user_can( 'edit_post', $id ),
					'core_actions' => array( 'delete', 'trash', 'untrash', 'attach', 'detach' ),
					/** This filter is documented in wp-admin/includes/class-wp-media-list-table.php */
					'row_actions' => fn( $id ) => apply_filters( 'media_row_actions', array(), get_post( $id ), false ),
					/** This filter is documented in wp-admin/includes/template.php */
					'states' => fn( $id ) => apply_filters( 'display_media_states', array(), get_post( $id ) ),
				);
		}

		return null;
	}


	/**
	 * A list of posts of one type.
	 *
	 * @since 2.1.0
	 * @param string $type Post type.
	 * @param bool   $with_columns Whether the columns are asked for here.
	 * @return array|null
	 */
	private function describe_posts( $type, $with_columns ) {
		$object = get_post_type_object( $type );

		if ( ! $object ) {
			return null;
		}

		$row_hook = is_post_type_hierarchical( $type ) ? 'manage_pages_custom_column' : 'manage_posts_custom_column';

		return array(
			'screen' => "edit-{$type}",
			'capability' => $object->cap->edit_posts,
			'url' => admin_url( 'edit.php?post_type=' . $type ),
			// WordPress's columns, and the ones WooCommerce gives its products and coupons through the same filters.
			'core_columns' => array( 'cb', 'title', 'author', 'categories', 'tags', 'comments', 'date', 'thumb', 'name', 'sku', 'global_unique_id', 'is_in_stock', 'price', 'cogs_value', 'product_cat', 'product_tag', 'featured', 'coupon_code', 'type', 'amount', 'description', 'products', 'usage', 'expiry_date' ),
			'columns' => ! $with_columns ? null : function ( $core ) use ( $type ) {
				/** This filter is documented in wp-admin/includes/class-wp-posts-list-table.php */
				$columns = apply_filters( 'manage_posts_columns', $core, $type );

				/** This filter is documented in wp-admin/includes/class-wp-posts-list-table.php */
				$columns = apply_filters( "manage_{$type}_posts_columns", $columns );

				/** This filter is documented in wp-admin/includes/class-wp-screen.php */
				return apply_filters( "manage_edit-{$type}_columns", $columns ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
			},
			'cell' => function ( $key, $id ) use ( $type, $row_hook ) {
				// Callbacks read the row from the global, as inside WordPress's loop.
				$GLOBALS['post'] = get_post( $id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited

				/** This action is documented in wp-admin/includes/class-wp-posts-list-table.php */
				do_action( $row_hook, $key, $id );

				/** This action is documented in wp-admin/includes/class-wp-posts-list-table.php */
				do_action( "manage_{$type}_posts_custom_column", $key, $id );
			},
			'can' => fn( $id ) => get_post_type( $id ) === $type && current_user_can( 'edit_post', $id ),
			'core_actions' => array( 'edit', 'trash', 'untrash', 'delete' ),
			// The posts list has the actions of its rows from `PostsTables`; the products list asks here.
			'row_actions' => ! $with_columns ? null : function ( $id ) use ( $type ) {
				$post = get_post( $id );

				/** This filter is documented in wp-admin/includes/class-wp-posts-list-table.php */
				return apply_filters( is_post_type_hierarchical( $type ) ? 'page_row_actions' : 'post_row_actions', array(), $post );
			},
			// `id` is the number WooCommerce prints first in the row of a product, and `duplicate` its own action.
			'core_row_actions' => array( 'id', 'edit', 'inline hide-if-no-js', 'trash', 'untrash', 'delete', 'view', 'duplicate' ),
			/** This filter is documented in wp-admin/includes/template.php */
			'states' => fn( $id ) => apply_filters( 'display_post_states', array(), get_post( $id ) ),
		);
	}


	/**
	 * WooCommerce's list of orders, or of an order type that shares it (subscriptions).
	 *
	 * The hooks have three generations of names: by post type without HPOS, and by screen and by
	 * order type with it. Extensions register whichever they knew, so all that apply are fired.
	 *
	 * @since 2.1.0
	 * @param string $order_type `shop_order` or `shop_subscription`.
	 * @return array
	 */
	private function describe_orders( $order_type ) {
		$hpos = WooCommerce::is_hpos_enabled();
		$is_order = 'shop_order' === $order_type;
		$screen = ! $hpos ? "edit-{$order_type}" : ( $is_order ? 'woocommerce_page_wc-orders' : "woocommerce_page_wc-orders--{$order_type}" );

		// A status has its own control in the plugin's list, whoever registered it.
		$status_actions = array_map( fn( $status ) => 'mark_' . preg_replace( '/^wc-/', '', $status ), array_keys( wc_get_order_statuses() ) );

		return array(
			'screen' => $screen,
			'capability' => 'edit_shop_orders',
			'url' => $hpos ? admin_url( 'admin.php?page=' . ( $is_order ? 'wc-orders' : "wc-orders--{$order_type}" ) ) : admin_url( 'edit.php?post_type=' . $order_type ),
			'core_columns' => $is_order
				// `subscription_relationship` is a badge under the order number (`SubscriptionOrders`).
				? array( 'cb', 'order_number', 'order_date', 'order_status', 'billing_address', 'shipping_address', 'order_total', 'wc_actions', 'subscription_relationship' )
				: array( 'cb', 'status', 'order_title', 'order_items', 'recurring_total', 'start_date', 'trial_end_date', 'next_payment_date', 'last_payment_date', 'end_date', 'orders' ),
			'columns' => function ( $core ) use ( $hpos, $order_type, $screen ) {
				if ( ! $hpos ) {
					/** This filter is documented in wp-admin/includes/class-wp-screen.php */
					return apply_filters( "manage_edit-{$order_type}_columns", $core ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
				}

				/** This filter is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
				$columns = apply_filters( "woocommerce_{$order_type}_list_table_columns", $core );

				/** This filter is documented in wp-admin/includes/class-wp-screen.php */
				return apply_filters( "manage_{$screen}_columns", $columns ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores
			},
			'cell' => function ( $key, $id ) use ( $hpos, $order_type, $screen ) {
				$order = wc_get_order( $id );

				if ( $hpos ) {
					/** This action is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
					do_action( "woocommerce_{$order_type}_list_table_custom_column", $key, $order );

					/** This action is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
					do_action( "manage_{$screen}_custom_column", $key, $order ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores

					return;
				}

				// Callbacks of the posts list read the row from these, as inside WordPress's loop.
				$GLOBALS['post'] = get_post( $id ); // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
				$GLOBALS['the_order'] = $order;

				/** This action is documented in wp-admin/includes/class-wp-posts-list-table.php */
				do_action( "manage_{$order_type}_posts_custom_column", $key, $id );
			},
			'can' => function ( $id ) use ( $order_type ) {
				$order = wc_get_order( $id );

				return $order instanceof WC_Order && $order->get_type() === $order_type && current_user_can( 'edit_shop_order', $id );
			},
			'core_actions' => array_merge(
				self::ORDER_ACTIONS,
				$status_actions,
				// Subscriptions has its own names for the same actions, and prints its list from this filter.
				$is_order ? array() : array( 'active', 'on-hold', 'cancelled', 'trash_subscriptions', 'untrash_subscriptions', 'delete_subscriptions' ),
				$is_order ? array() : array_keys( (array) apply_filters( 'woocommerce_subscription_bulk_actions', array() ) )
			),
			'row_actions' => function ( $id ) use ( $is_order ) {
				$order = wc_get_order( $id );

				return $is_order
					/** This filter is documented in woocommerce/src/Internal/Admin/Orders/ListTable.php */
					? apply_filters( 'woocommerce_admin_order_actions', array(), $order )
					/** This filter is documented in woocommerce-subscriptions/includes/core/admin/class-wcs-admin-post-types.php */
					: apply_filters( 'woocommerce_subscription_list_table_actions', array(), $order );
			},
			'core_row_actions' => array( 'processing', 'complete', 'view', 'active', 'on-hold', 'cancelled', 'trash', 'untrash', 'delete' ),
		);
	}

}
