<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

defined('ABSPATH') || exit;

/**
 * Class InstalledPlugins
 *
 * One record per installed plugin, with what the legacy plugins table shows for it: the
 * links the plugin adds to its row, the links it adds under its description, its icon and
 * whether there is a "View details" for it.
 *
 * The plugins page prints this into itself and the REST route answers with it, so both
 * describe a plugin the same way. They do not always see the same links: most plugins only
 * register `plugin_action_links` inside the admin, and a REST request is not the admin.
 *
 * @since 4.2.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class InstalledPlugins {

	/**
	 * ID of the JSON script the plugins page prints.
	 *
	 * @since 4.2.0
	 * @var string
	 */
	public const SCRIPT_ID = 'fd-plugins-data';

	/**
	 * Every installed plugin, keyed by plugin file.
	 *
	 * @since 4.2.0
	 * @return array
	 */
	public static function all() {
		if ( ! function_exists( 'get_plugins' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		if ( ! function_exists( 'get_plugin_updates' ) ) {
			require_once ABSPATH . 'wp-admin/includes/update.php';
		}

		$updates = get_plugin_updates();
		$auto_updates = (array) get_site_option( 'auto_update_plugins', array() );
		$catalog = self::get_update_catalog();
		$can_install = current_user_can( 'install_plugins' );
		$plugins = array();

		foreach ( get_plugins() as $plugin_file => $plugin_data ) {
			$listing = isset( $catalog[ $plugin_file ] ) ? $catalog[ $plugin_file ] : null;
			$has_update = isset( $updates[ $plugin_file ] );
			$row_meta = self::normalize_links( apply_filters( 'plugin_row_meta', array(), $plugin_file, $plugin_data, 'all' ) );
			$details_slug = self::find_details_slug( $listing, $row_meta );

			// Core links to the plugin's directory card only for people who could install from it.
			if ( ! $can_install ) {
				$details_slug = null;
			}

			$plugins[ $plugin_file ] = array(
				'Name' => $plugin_data['Name'],
				'PluginURI' => $plugin_data['PluginURI'],
				'Version' => $plugin_data['Version'],
				'Description' => $plugin_data['Description'],
				'Author' => $plugin_data['Author'],
				'AuthorURI' => $plugin_data['AuthorURI'],
				'TextDomain' => $plugin_data['TextDomain'],
				'DomainPath' => $plugin_data['DomainPath'],
				'Network' => $plugin_data['Network'],
				'RequiresWP' => isset( $plugin_data['RequiresWP'] ) ? $plugin_data['RequiresWP'] : '',
				'RequiresPHP' => isset( $plugin_data['RequiresPHP'] ) ? $plugin_data['RequiresPHP'] : '',
				'active' => is_plugin_active( $plugin_file ),
				'slug' => $plugin_file,
				'splitSlug' => self::get_folder( $plugin_file ),
				'has_update' => $has_update,
				'new_version' => $has_update && isset( $updates[ $plugin_file ]->update->new_version ) ? sanitize_text_field( $updates[ $plugin_file ]->update->new_version ) : '',
				'deleted' => false,
				'auto_update_enabled' => in_array( $plugin_file, $auto_updates, true ),
				'icon' => self::pick_icon( $listing, $plugin_file ),
				'icon_dark' => self::pick_dark_icon( $listing, $plugin_file ),
				'details_slug' => $details_slug,
				'requires_plugins' => self::get_required_plugins( $plugin_file ),
				'action_links' => self::get_action_links( $plugin_file, $plugin_data ),
				// The details link becomes our own button, so it is not listed twice.
				'row_meta' => array_values( array_filter( $row_meta, function( $link ) {
					return ! self::is_details_url( $link['url'] );
				} ) ),
			);
		}

		return $plugins;
	}


	/**
	 * Print the plugins into the page as JSON.
	 *
	 * @since 4.2.0
	 * @return void
	 */
	public static function print_script() {
		printf(
			'<script type="application/json" id="%s">%s</script>',
			esc_attr( self::SCRIPT_ID ),
			wp_json_encode( self::all() ) // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON inside a non-executed script tag.
		);
	}


	/**
	 * The plugins a plugin names in its "Requires Plugins" header, and how each stands on this site.
	 *
	 * Core holds the name of a required plugin that is not installed only after its own plugins
	 * screen asked WordPress.org for it; that answer is read when it is there, and nothing is asked
	 * from here. Without it the slug is all there is to show.
	 *
	 * @since 4.2.0
	 * @param string $plugin_file Plugin file.
	 * @return array
	 */
	private static function get_required_plugins( $plugin_file ) {
		// Plugin dependencies came with WordPress 6.5.
		if ( ! class_exists( 'WP_Plugin_Dependencies' ) ) {
			return array();
		}

		\WP_Plugin_Dependencies::initialize();

		$directory = (array) get_site_transient( 'wp_plugin_dependencies_plugin_data' );
		$required = array();

		foreach ( \WP_Plugin_Dependencies::get_dependency_names( $plugin_file ) as $slug => $name ) {
			$file = \WP_Plugin_Dependencies::get_dependency_filepath( $slug );

			if ( false === $file && ! empty( $directory[ $slug ]['name'] ) ) {
				$name = $directory[ $slug ]['name'];
			}

			$required[] = array(
				'slug' => $slug,
				'name' => wp_strip_all_tags( (string) $name ),
				'installed' => false !== $file,
				'active' => false !== $file && is_plugin_active( $file ),
			);
		}

		return $required;
	}


	/**
	 * The links a plugin adds next to "Deactivate", as the legacy table asks for them.
	 *
	 * Core starts the array with its own activate, deactivate and delete links. They are
	 * left out here because the screen draws those itself.
	 *
	 * @since 4.2.0
	 * @param string $plugin_file Plugin file.
	 * @param array  $plugin_data Plugin header data.
	 * @return array
	 */
	private static function get_action_links( $plugin_file, $plugin_data ) {
		$links = apply_filters( 'plugin_action_links', array(), $plugin_file, $plugin_data, 'all' );
		$links = apply_filters( "plugin_action_links_{$plugin_file}", $links, $plugin_file, $plugin_data, 'all' );

		return self::normalize_links( (array) $links );
	}


	/**
	 * What the update check knows about each plugin, keyed by plugin file.
	 *
	 * This is where core reads a plugin's icon and directory slug. It covers WordPress.org
	 * plugins and every plugin whose own updater fills it in.
	 *
	 * @since 4.2.0
	 * @return array
	 */
	private static function get_update_catalog() {
		$transient = get_site_transient( 'update_plugins' );

		if ( ! is_object( $transient ) ) {
			return array();
		}

		$no_update = isset( $transient->no_update ) ? (array) $transient->no_update : array();
		$response = isset( $transient->response ) ? (array) $transient->response : array();

		return array_merge( $no_update, $response );
	}


	/**
	 * The sharpest icon the listing offers.
	 *
	 * This plugin is not on WordPress.org and its updater stays off until it has keys, so the
	 * listing often has nothing for it. It ships its own icon for that case.
	 *
	 * @since 4.2.0
	 * @param object|array|null $listing Update listing of the plugin.
	 * @param string            $plugin_file Plugin file.
	 * @return string
	 */
	private static function pick_icon( $listing, $plugin_file ) {
		$listing = (array) $listing;
		$icons = isset( $listing['icons'] ) ? (array) $listing['icons'] : array();

		foreach ( array( 'svg', '2x', '1x', 'default' ) as $size ) {
			if ( ! empty( $icons[ $size ] ) && is_string( $icons[ $size ] ) ) {
				return esc_url_raw( $icons[ $size ] );
			}
		}

		$own_file = FLEXIFY_DASHBOARD_PLUGIN_PATH . 'flexify-dashboard.php';

		if ( plugin_basename( $own_file ) === $plugin_file ) {
			return esc_url_raw( plugins_url( 'assets/icons/flexify-dashboard-icon.svg', $own_file ) );
		}

		return '';
	}


	/**
	 * The icon to draw on a dark interface, when it differs from the light one.
	 *
	 * Only this plugin's own icon has a dark counterpart; an icon from the listing is drawn as it is.
	 *
	 * @since 4.2.0
	 * @param object|array|null $listing Update listing of the plugin.
	 * @param string            $plugin_file Plugin file.
	 * @return string
	 */
	private static function pick_dark_icon( $listing, $plugin_file ) {
		$own_file = FLEXIFY_DASHBOARD_PLUGIN_PATH . 'flexify-dashboard.php';
		$own_icon = esc_url_raw( plugins_url( 'assets/icons/flexify-dashboard-icon.svg', $own_file ) );

		if ( self::pick_icon( $listing, $plugin_file ) !== $own_icon ) {
			return '';
		}

		return esc_url_raw( plugins_url( 'assets/icons/flexify-dashboard-icon-dark.svg', $own_file ) );
	}


	/**
	 * The slug "View details" opens, if the plugin has one.
	 *
	 * Core shows the link when the update listing has a slug. Plugins with their own updater
	 * often add it themselves under the description instead, pointing at the same screen.
	 *
	 * @since 4.2.0
	 * @param object|array|null $listing Update listing of the plugin.
	 * @param array             $row_meta Normalized row meta links.
	 * @return string|null
	 */
	private static function find_details_slug( $listing, $row_meta ) {
		$listing = (array) $listing;

		if ( ! empty( $listing['slug'] ) && is_string( $listing['slug'] ) ) {
			return sanitize_key( $listing['slug'] );
		}

		foreach ( $row_meta as $link ) {
			if ( self::is_details_url( $link['url'] ) ) {
				$query = array();
				wp_parse_str( (string) wp_parse_url( $link['url'], PHP_URL_QUERY ), $query );

				if ( ! empty( $query['plugin'] ) ) {
					return sanitize_key( $query['plugin'] );
				}
			}
		}

		return null;
	}


	/**
	 * Whether a URL opens the plugin information screen.
	 *
	 * @since 4.2.0
	 * @param string $url Link URL.
	 * @return bool
	 */
	private static function is_details_url( $url ) {
		return false !== strpos( $url, 'plugin-install.php' ) && false !== strpos( $url, 'tab=plugin-information' );
	}


	/**
	 * Turn the anchors plugins hand to the table into label, URL and target.
	 *
	 * Plugins return these as HTML, so this is the one place the anchor is read. Entries
	 * that are not a link (plain text, a version number) have nothing to click and are left out.
	 *
	 * @since 4.2.0
	 * @param array $links Links as HTML.
	 * @return array
	 */
	private static function normalize_links( $links ) {
		$normalized = array();

		foreach ( $links as $link ) {
			if ( ! is_string( $link ) || ! preg_match( '/<a\s([^>]*)>(.*?)<\/a>/is', $link, $anchor ) ) {
				continue;
			}

			if ( ! preg_match( '/href=["\']([^"\']*)["\']/i', $anchor[1], $href ) ) {
				continue;
			}

			$label = trim( wp_strip_all_tags( $anchor[2] ) );
			$url = esc_url_raw( html_entity_decode( $href[1], ENT_QUOTES ) );

			if ( '' === $label || '' === $url ) {
				continue;
			}

			$normalized[] = array(
				'label' => $label,
				'url' => $url,
				'external' => preg_match( '/target=["\']_blank["\']/i', $anchor[1] ) || self::leaves_site( $url ),
			);
		}

		return $normalized;
	}


	/**
	 * Whether a link goes somewhere other than this site.
	 *
	 * Plugins rarely mark their Docs or Support links to open apart, and followed in place
	 * they take the person out of the admin. A relative link, like Settings, stays here.
	 *
	 * @since 4.2.0
	 * @param string $url Link URL.
	 * @return bool
	 */
	private static function leaves_site( $url ) {
		$host = wp_parse_url( $url, PHP_URL_HOST );

		return ! empty( $host ) && strtolower( $host ) !== strtolower( (string) wp_parse_url( admin_url(), PHP_URL_HOST ) );
	}


	/**
	 * The plugin's folder, which is what the directory calls its slug.
	 *
	 * @since 4.2.0
	 * @param string $plugin_file Plugin file.
	 * @return string
	 */
	private static function get_folder( $plugin_file ) {
		$parts = explode( '/', $plugin_file );

		return isset( $parts[0] ) ? $parts[0] : '';
	}
}
