<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Utility\Scripts;

defined('ABSPATH') || exit;

/**
 * Class ModernScreen
 *
 * Base class that replaces a native wp-admin screen with an app of the panel: the native output is
 * captured and thrown away, and a mount point is printed in its place.
 *
 * The native screen stays one argument away (`fd_classic=1`), so a link a plugin, an e-mail or a
 * notice points at the original keeps working, and nobody is locked out of a field we do not draw.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
abstract class ModernScreen {

	/**
	 * Query argument that asks for the native screen.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const CLASSIC_ARG = 'fd_classic';

	/**
	 * Id of the script tag the screen data is printed into.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	public const SCREEN_SCRIPT_ID = 'fd-screen';

	/**
	 * Whether a screen of the panel replaced this request's page.
	 *
	 * @since 2.1.0
	 * @var bool
	 */
	public static $taken_over = false;

	/**
	 * Vite entry file relative to app/src (e.g. entries/users.ts).
	 *
	 * @since 2.1.0
	 * @return string
	 */
	abstract protected function get_entry();

	/**
	 * CSS file name inside app/dist/assets/styles, used when the manifest names none for the entry.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	abstract protected function get_stylesheet();

	/**
	 * Mount element ID.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	abstract protected function get_mount_id();


	/**
	 * Check whether the classic screen was explicitly requested.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_classic_requested() {
		return isset( $_GET[ self::CLASSIC_ARG ] ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended
	}


	/**
	 * Address of the native screen behind the current request.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	public static function get_classic_url() {
		$request = isset( $_SERVER['REQUEST_URI'] ) ? esc_url_raw( wp_unslash( $_SERVER['REQUEST_URI'] ) ) : '';

		return add_query_arg( self::CLASSIC_ARG, 1, $request );
	}


	/**
	 * Take over the current screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	protected function take_over() {
		self::$taken_over = true;

		add_filter( 'admin_body_class', array( $this, 'add_body_class' ) );

		// The shell asked for the screen's data, not its page (see ScreenContext): the page still
		// runs, all of it into a buffer, and the data is the whole answer.
		if ( ScreenContext::is_requested() ) {
			ScreenContext::begin();
			add_action( 'admin_footer', array( $this, 'send_context' ), 0 );

			return;
		}

		add_action( 'in_admin_header', array( $this, 'start_output_buffer' ), 999 );
		add_action( 'admin_footer', array( $this, 'render_mount' ), 0 );
		add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_assets' ) );

		// After everyone has enqueued, and again before the footer: some screens enqueue from
		// their own output, which still runs (into the discarded buffer).
		add_action( 'admin_enqueue_scripts', array( $this, 'remove_native_scripts' ), PHP_INT_MAX );
		add_action( 'admin_print_footer_scripts', array( $this, 'remove_native_scripts' ), 1 );
	}


	/**
	 * Handles of the scripts that drive the native screen this one replaces.
	 *
	 * With the native markup gone they have nothing to act on, and say so in the console — a
	 * missing template, a field that is not there. A screen names them here and they are taken off
	 * the page, with whatever depends on them.
	 *
	 * @since 2.1.0
	 * @return string[]
	 */
	protected function get_native_scripts() {
		return array();
	}


	/**
	 * Take the native screen's scripts off the page.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function remove_native_scripts() {
		/**
		 * Filters the scripts taken off a screen the panel replaced, with whatever depends on them.
		 *
		 * For an integration whose plugin drives the native screen with scripts of its own: the
		 * markup they look for is gone, and what they did is done by the panel.
		 *
		 * @since 2.1.0
		 * @param string[]     $handles Script handles.
		 * @param ModernScreen $screen The screen.
		 */
		$handles = (array) apply_filters( 'flexify-dashboard/screen/native-scripts', $this->get_native_scripts(), $this ); // phpcs:ignore WordPress.NamingConventions.ValidHookName.UseUnderscores

		if ( $handles ) {
			$this->dequeue_with_dependents( $handles );
		}
	}


	/**
	 * Add body classes used by the admin shell.
	 *
	 * @since 2.1.0
	 * @param string $classes Body classes.
	 * @return string
	 */
	public function add_body_class( $classes ) {
		return $classes . ' flexify-dashboard-custom-page';
	}


	/**
	 * Start capturing the native screen output.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function start_output_buffer() {
		ob_start();
	}


	/**
	 * Discard the native output and print the mount point.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function render_mount() {
		if ( ob_get_level() > 0 ) {
			ob_end_clean();
		}

		printf( '<div id="%s"></div>', esc_attr( $this->get_mount_id() ) );

		self::print_screen_data( self::get_classic_url() );

		$boot = $this->get_boot_json();

		if ( null !== $boot ) {
			self::print_json( $this->get_mount_id() . '-data', $boot );
		}
	}


	/**
	 * Answer with what {@see self::render_mount()} and {@see self::enqueue_assets()} would have put
	 * on the page, as data.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function send_context() {
		$json = array(
			self::SCREEN_SCRIPT_ID => array(
				'classic_url' => self::get_classic_url(),
				'help'        => self::get_help(),
				'body_class'  => ScreenContext::get_body_class(),
			),
		);

		$boot = $this->get_boot_json();

		if ( null !== $boot ) {
			$json[ $this->get_mount_id() . '-data' ] = $boot;
		}

		ScreenContext::send(
			array(
				'entry' => $this->get_entry(),
				'mount' => $this->get_mount_id(),
				'attrs' => $this->get_script_attributes(),
				'json'  => array_merge( $json, $this->get_extra_json() ),
			)
		);
	}


	/**
	 * JSON blocks the screen prints besides its own (see {@see self::before_script()}), by element
	 * id, for the answer that carries the screen as data.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_extra_json() {
		return array();
	}


	/**
	 * Print data as a JSON block the app reads without a request.
	 *
	 * @since 2.1.0
	 * @param string $id Id of the script tag.
	 * @param mixed  $data Data to print.
	 * @return void
	 */
	protected static function print_json( $id, $data ) {
		printf(
			'<script type="application/json" id="%s">%s</script>',
			esc_attr( $id ),
			wp_json_encode( $data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON with tags and ampersands hex-escaped.
		);
	}


	/**
	 * Print what the shell needs to know about the screen that was replaced: where the native one
	 * is and the help WordPress and plugins registered for it.
	 *
	 * Printed and not fetched: help tabs are added while the admin page loads (most of them in the
	 * page file itself), so they only exist inside this request.
	 *
	 * @since 2.1.0
	 * @param string $classic_url Address of the native screen.
	 * @return void
	 */
	public static function print_screen_data( $classic_url ) {
		self::print_json(
			self::SCREEN_SCRIPT_ID,
			array(
				'classic_url' => $classic_url,
				'help'        => self::get_help(),
				'body_class'  => ScreenContext::get_body_class(),
			)
		);
	}


	/**
	 * The contextual help of the current screen, as data.
	 *
	 * @since 2.1.0
	 * @return array {
	 *     @type array[] $tabs Tabs, each with `id`, `title` and `content` (HTML).
	 *     @type string  $sidebar HTML of the "For more information" column.
	 * }
	 */
	public static function get_help() {
		$screen = get_current_screen();
		$tabs = array();

		if ( ! $screen ) {
			return array( 'tabs' => $tabs, 'sidebar' => '' );
		}

		foreach ( $screen->get_help_tabs() as $tab ) {
			$content = isset( $tab['content'] ) ? (string) $tab['content'] : '';

			// A tab may be drawn by a callback that echoes; its output is the content.
			if ( ! empty( $tab['callback'] ) && is_callable( $tab['callback'] ) ) {
				ob_start();
				call_user_func_array( $tab['callback'], array( $screen, $tab ) );
				$content .= ob_get_clean();
			}

			if ( '' === trim( $content ) ) {
				continue;
			}

			$tabs[] = array(
				'id'      => (string) $tab['id'],
				'title'   => wp_strip_all_tags( (string) $tab['title'] ),
				'content' => wp_kses_post( $content ),
			);
		}

		return array(
			'tabs'    => $tabs,
			'sidebar' => $tabs ? wp_kses_post( (string) $screen->get_help_sidebar() ) : '',
		);
	}


	/**
	 * Data the screen starts from, printed as JSON next to the mount point (`{mount id}-data`).
	 *
	 * For data that only exists inside an admin request (AGENTS.md, section 1). Screens that read
	 * everything through REST print nothing.
	 *
	 * @since 2.1.0
	 * @return array|null
	 */
	protected function get_boot_json() {
		return null;
	}


	/**
	 * Id of the screen's script tag, which the entry reads its attributes from.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	protected function get_script_id() {
		return $this->get_mount_id() . '-script';
	}


	/**
	 * Extra attributes of the screen's script tag.
	 *
	 * @since 2.1.0
	 * @return array
	 */
	protected function get_script_attributes() {
		return array();
	}


	/**
	 * Enqueue the app assets.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function enqueue_assets() {
		$base_url = plugins_url( 'flexify-dashboard/' );
		$script_name = Scripts::get_base_script_path( $this->get_entry() );

		// Prefer the stylesheet the manifest attaches to the entry; the declared name is the fallback.
		$stylesheet = Scripts::get_stylesheet_path( $this->get_entry() );

		if ( ! $stylesheet ) {
			$stylesheet = 'assets/styles/' . $this->get_stylesheet();
		}

		$style_path = $base_url . 'app/dist/' . $stylesheet;

		wp_enqueue_style( 'flexify-dashboard-' . sanitize_title( $this->get_mount_id() ), $style_path, array(), FLEXIFY_DASHBOARD_VERSION );

		add_filter(
			'flexify-dashboard/style-layering/exclude',
			function( $excluded_patterns ) use ( $style_path ) {
				$excluded_patterns[] = $style_path;

				return $excluded_patterns;
			}
		);

		if ( ! $script_name ) {
			return;
		}

		$this->before_script();

		wp_print_script_tag(
			array_merge(
				array(
					'id'   => $this->get_script_id(),
					'src'  => $base_url . "app/dist/{$script_name}",
					'type' => 'module',
				),
				$this->get_script_attributes()
			)
		);
	}


	/**
	 * Runs right before the screen's script tag is printed, for what must be on the page by then.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	protected function before_script() {}


	/**
	 * Take scripts off the page, with everything that needs them.
	 *
	 * For scripts that drive the native screen this one replaced: with its markup gone, they fail in
	 * the console. Extensions enqueue their own scripts with them as a dependency, and a dependency
	 * comes back with whoever needs it, so the dependents go too.
	 *
	 * @since 2.1.0
	 * @param string[] $handles Script handles.
	 * @return void
	 */
	protected function dequeue_with_dependents( array $handles ) {
		$scripts = wp_scripts();

		foreach ( $scripts->queue as $handle ) {
			if ( in_array( $handle, $handles, true ) || $this->depends_on( $scripts, $handle, $handles ) ) {
				wp_dequeue_script( $handle );
			}
		}

		foreach ( $handles as $handle ) {
			wp_dequeue_style( $handle );
		}
	}


	/**
	 * Whether a script needs one of the given ones, directly or through its dependencies.
	 *
	 * @since 2.1.0
	 * @param \WP_Scripts $scripts Registered scripts.
	 * @param string      $handle The script to check.
	 * @param string[]    $targets The dependencies looked for.
	 * @param array       $seen Handles already visited (dependency cycles exist in the wild).
	 * @return bool
	 */
	private function depends_on( $scripts, $handle, array $targets, &$seen = array() ) {
		if ( isset( $seen[ $handle ] ) || ! isset( $scripts->registered[ $handle ] ) ) {
			return false;
		}

		$seen[ $handle ] = true;

		foreach ( (array) $scripts->registered[ $handle ]->deps as $dependency ) {
			if ( in_array( $dependency, $targets, true ) || $this->depends_on( $scripts, $dependency, $targets, $seen ) ) {
				return true;
			}
		}

		return false;
	}
}
