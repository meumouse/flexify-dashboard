<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

defined('ABSPATH') || exit;

/**
 * Class ScreenContext
 *
 * Answers a screen's own address with JSON instead of a page, for the shell to show that screen
 * without loading a document.
 *
 * What a screen starts from only exists inside an admin request for its address: the help tabs, the
 * notices, the menu, the settings a plugin registers on that page (AGENTS.md, section 1). So the
 * shell asks the same address, with a header saying it wants the data, and gets what the page would
 * have printed — the screen's script attributes and every JSON block, by element id — and nothing
 * around it.
 *
 * The whole page still runs, into a buffer that is thrown away: that is what makes the data right,
 * and it costs the server what the page load cost.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class ScreenContext {

	/**
	 * Request header that asks for the data of the screen instead of its page.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const HEADER = 'X-Flexify-Screen';

	/**
	 * Filter the JSON blocks of the answer go through, keyed by the id of the element the page
	 * would print them into. What the shell prints on every page (menu, toolbar, notices) joins here.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const JSON_FILTER = 'flexify-dashboard/screen-context/json';

	/**
	 * The document title WordPress computed for the screen.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private static $title = '';

	/**
	 * The body classes plugins added for the screen.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private static $body_class = '';

	/**
	 * Whether the page is being captured.
	 *
	 * @since 2.1.0
	 * @var bool
	 */
	private static $capturing = false;


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		// Kept on every admin page, not only on these answers: the page prints its own classes too
		// (ModernScreen::print_screen_data), so the shell knows which to take away on the first swap.
		add_filter( 'admin_body_class', array( __CLASS__, 'keep_body_class' ), PHP_INT_MAX );

		if ( ! self::is_requested() ) {
			return;
		}

		// A redirect is followed by fetch() without its fragment, and ours carry the route in it
		// (`users.php#/new`): the address is answered as data, and the shell goes there itself.
		add_filter( 'wp_redirect', array( __CLASS__, 'answer_redirect' ), PHP_INT_MAX );
	}


	/**
	 * Whether the request asks for the data of the screen.
	 *
	 * Only a GET: anything else is an action on the native page, which is not ours to answer.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_requested() {
		$method = isset( $_SERVER['REQUEST_METHOD'] ) ? strtoupper( sanitize_key( wp_unslash( $_SERVER['REQUEST_METHOD'] ) ) ) : 'GET';

		return 'GET' === $method && isset( $_SERVER[ 'HTTP_' . strtoupper( str_replace( '-', '_', self::HEADER ) ) ] );
	}


	/**
	 * Start capturing the page, from before WordPress prints its head.
	 *
	 * Called from the screen's `load-*` hook, the last moment before the admin header.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function begin() {
		if ( self::$capturing ) {
			return;
		}

		self::$capturing = true;

		ob_start();

		add_filter( 'admin_title', array( __CLASS__, 'keep_title' ), PHP_INT_MAX );
	}


	/**
	 * The body classes plugins added for the screen, each one once.
	 *
	 * WordPress's own classes (the screen id, the locale, the colour scheme) are not in here: they
	 * are written by the admin header itself, outside the filter this is collected from.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	public static function get_body_class() {
		return implode( ' ', array_unique( preg_split( '/[ ]+/', trim( self::$body_class ), -1, PREG_SPLIT_NO_EMPTY ) ) );
	}


	/**
	 * Capture the page of a screen registered as a menu page of its own, and answer with its data.
	 *
	 * @since 2.1.0
	 * @param string|false $hook_suffix What `add_menu_page()` or `add_submenu_page()` returned.
	 * @param array|callable $screen The screen, as {@see self::send()} takes it, or a callable that
	 *                               returns it — for data that only exists once the page has run.
	 * @return void
	 */
	public static function own_page( $hook_suffix, $screen ) {
		if ( empty( $hook_suffix ) || ! self::is_requested() ) {
			return;
		}

		add_action(
			'load-' . $hook_suffix,
			function() use ( $screen ) {
				self::begin();

				add_action(
					'admin_footer',
					function() use ( $screen ) {
						self::send( is_callable( $screen ) ? (array) call_user_func( $screen ) : (array) $screen );
					},
					0
				);
			}
		);
	}


	/**
	 * Keep the document title.
	 *
	 * @since 2.1.0
	 * @param string $title Title of the admin page.
	 * @return string
	 */
	public static function keep_title( $title ) {
		self::$title = (string) $title;

		return $title;
	}


	/**
	 * Keep the body classes.
	 *
	 * @since 2.1.0
	 * @param string $classes Body classes.
	 * @return string
	 */
	public static function keep_body_class( $classes ) {
		self::$body_class = (string) $classes;

		return $classes;
	}


	/**
	 * Answer with the data of the screen and stop.
	 *
	 * @since 2.1.0
	 * @param array $screen {
	 *     @type string $entry Vite entry of the screen, relative to app/src.
	 *     @type string $mount Id of the mount element.
	 *     @type array  $attrs Attributes of the screen's script tag.
	 *     @type array  $json JSON blocks of the screen, by element id.
	 * }
	 * @return void
	 */
	public static function send( array $screen ) {
		$json = isset( $screen['json'] ) ? (array) $screen['json'] : array();

		if ( ! isset( $json[ ModernScreen::SCREEN_SCRIPT_ID ] ) ) {
			$json[ ModernScreen::SCREEN_SCRIPT_ID ] = array(
				'classic_url' => '',
				'help'        => ModernScreen::get_help(),
				'body_class'  => self::get_body_class(),
			);
		}

		/**
		 * Filters the JSON blocks answered for a screen.
		 *
		 * @since 2.1.0
		 * @param array $json Blocks, keyed by the id of the element the page prints them into.
		 */
		$json = (array) apply_filters( self::JSON_FILTER, $json );

		self::discard_output();

		wp_send_json(
			array(
				'entry'      => isset( $screen['entry'] ) ? (string) $screen['entry'] : '',
				'mount'      => isset( $screen['mount'] ) ? (string) $screen['mount'] : '',
				'attrs'      => (object) array_map( 'strval', isset( $screen['attrs'] ) ? (array) $screen['attrs'] : array() ),
				'json'       => (object) $json,
				'title'      => html_entity_decode( self::$title, ENT_QUOTES | ENT_HTML5, 'UTF-8' ),
				'body_class' => self::get_body_class(),
				'rest_nonce' => wp_create_nonce( 'wp_rest' ),
			)
		);
	}


	/**
	 * Answer a redirect as data.
	 *
	 * @since 2.1.0
	 * @param string $location Where WordPress is about to redirect to.
	 * @return string
	 */
	public static function answer_redirect( $location ) {
		if ( ! $location ) {
			return $location;
		}

		self::discard_output();

		wp_send_json( array( 'redirect' => (string) $location ) );

		return $location;
	}


	/**
	 * Throw away everything the page wrote so far: a JSON answer must have nothing in front of it.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	private static function discard_output() {
		while ( ob_get_level() > 0 ) {
			ob_end_clean();
		}
	}
}
