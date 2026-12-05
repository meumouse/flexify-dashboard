<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;

defined('ABSPATH') || exit;

/**
 * Class ScreenLayout
 *
 * How each user arranged the cards of the order, subscription, product and post screens: which ones
 * they hid and, where the screen lets them move cards, the order of each column. What "Screen Options"
 * and dragging do for the native metaboxes, for the cards our screens draw instead.
 *
 * The layout is kept in user meta, as WordPress keeps `metaboxhidden_{screen}` and
 * `meta-box-order_{screen}`, so it follows the person to any browser. The page prints it on
 * `#fd-script` (`screen-layout`) for the first paint; this route is how a screen saves a change, and
 * answers the same map to whoever asks outside a page.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class ScreenLayout {

	/**
	 * REST namespace.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_NAMESPACE = 'flexify-dashboard/v1';

	/**
	 * Route base.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const REST_ROUTE = '/screen-layout';

	/**
	 * User meta key: a map of screen => `{ hidden, main, side }`, each a list of card ids.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const META_KEY = 'flexify_dashboard_screen_layout';

	/**
	 * The lists a screen's layout holds: the hidden cards, and the order of each column.
	 *
	 * @since 2.1.0
	 * @var string[]
	 */
	const LISTS = array( 'hidden', 'main', 'side' );

	/**
	 * Screen ids: what the screens use, and nothing that needs escaping anywhere.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const SCREEN_PATTERN = '/^[a-z0-9_-]{1,40}$/';

	/**
	 * Card ids carry a prefix and the id an extension or ACF gave its box (`panel:…`, `acf:group_…`).
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const CARD_PATTERN = '/^[A-Za-z0-9_:.-]{1,120}$/';

	/**
	 * Ceilings on what one user can store, so a misbehaving client cannot grow the meta without end.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const MAX_SCREENS = 40;

	/**
	 * Most ids one list of a screen keeps.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	const MAX_CARDS = 200;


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
	 * Register REST API routes.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function register_routes() {
		$list = array(
			'type' => 'array',
			'items' => array( 'type' => 'string' ),
			'default' => array(),
			'sanitize_callback' => array( __CLASS__, 'sanitize_cards' ),
		);

		register_rest_route( self::REST_NAMESPACE, self::REST_ROUTE, array(
			array(
				'methods' => WP_REST_Server::READABLE,
				'callback' => array( $this, 'get_items' ),
				'permission_callback' => array( RestPermissionChecker::class, 'check_login_only' ),
			),
			array(
				'methods' => WP_REST_Server::EDITABLE,
				'callback' => array( $this, 'update_screen' ),
				'permission_callback' => array( RestPermissionChecker::class, 'check_login_only' ),
				'args' => array(
					'screen' => array(
						'type' => 'string',
						'required' => true,
						'validate_callback' => array( __CLASS__, 'is_valid_screen' ),
					),
					'hidden' => $list,
					'main' => $list,
					'side' => $list,
				),
			),
		) );
	}


	/**
	 * The current user's layouts, by screen.
	 *
	 * @since 2.1.0
	 * @return WP_REST_Response
	 */
	public function get_items() {
		return new WP_REST_Response( (object) self::for_user( get_current_user_id() ) );
	}


	/**
	 * Replace the layout of one screen. The whole layout is sent, so two quick changes cannot
	 * interleave into a state neither of them asked for.
	 *
	 * @since 2.1.0
	 * @param WP_REST_Request $request Request with `screen`, `hidden`, `main` and `side`.
	 * @return WP_REST_Response|WP_Error
	 */
	public function update_screen( WP_REST_Request $request ) {
		$user_id = get_current_user_id();
		$screen = (string) $request->get_param( 'screen' );
		$stored = self::for_user( $user_id );
		$layout = array();

		foreach ( self::LISTS as $list ) {
			$cards = (array) $request->get_param( $list );

			if ( $cards ) {
				$layout[ $list ] = $cards;
			}
		}

		if ( ! $layout ) {
			unset( $stored[ $screen ] );
		} else {
			if ( ! isset( $stored[ $screen ] ) && count( $stored ) >= self::MAX_SCREENS ) {
				return new WP_Error( 'flexify_dashboard_screen_layout_full', __( 'Too many screens remember a card layout.', 'flexify-dashboard' ), array( 'status' => 400 ) );
			}

			$stored[ $screen ] = $layout;
		}

		if ( ! $stored ) {
			delete_user_meta( $user_id, self::META_KEY );
		} else {
			update_user_meta( $user_id, self::META_KEY, $stored );
		}

		return new WP_REST_Response( (object) $stored );
	}


	/**
	 * A user's layouts, by screen, with anything that does not fit the patterns dropped. Empty lists
	 * are left out, and so is a screen with nothing left.
	 *
	 * @since 2.1.0
	 * @param int $user_id User ID.
	 * @return array<string, array<string, string[]>>
	 */
	public static function for_user( $user_id ) {
		$stored = get_user_meta( (int) $user_id, self::META_KEY, true );
		$clean = array();

		if ( ! is_array( $stored ) ) {
			return $clean;
		}

		foreach ( $stored as $screen => $layout ) {
			if ( ! self::is_valid_screen( $screen ) || ! is_array( $layout ) ) {
				continue;
			}

			foreach ( self::LISTS as $list ) {
				$cards = self::sanitize_cards( $layout[ $list ] ?? array() );

				if ( $cards ) {
					$clean[ $screen ][ $list ] = $cards;
				}
			}
		}

		return array_slice( $clean, 0, self::MAX_SCREENS, true );
	}


	/**
	 * Whether a screen id fits the pattern.
	 *
	 * @since 2.1.0
	 * @param mixed $screen Screen id.
	 * @return bool
	 */
	public static function is_valid_screen( $screen ) {
		return is_string( $screen ) && 1 === preg_match( self::SCREEN_PATTERN, $screen );
	}


	/**
	 * Keep the card ids that fit the pattern, once each, up to the ceiling.
	 *
	 * @since 2.1.0
	 * @param mixed $cards Card ids.
	 * @return string[]
	 */
	public static function sanitize_cards( $cards ) {
		$valid = array_filter( (array) $cards, static function ( $card ) {
			return is_string( $card ) && 1 === preg_match( self::CARD_PATTERN, $card );
		} );

		return array_slice( array_values( array_unique( $valid ) ), 0, self::MAX_CARDS );
	}
}
