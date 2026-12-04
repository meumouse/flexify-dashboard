<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use WP_Query;

defined('ABSPATH') || exit;

/**
 * Class CustomMediaPage
 *
 * Handles the replacement of the default WordPress media library page with a custom implementation.
 *
 * @since 2.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class CustomMediaPage extends ModernScreen {

    /**
     * Class constructor.
     *
     * Sets up the necessary hooks for the media page.
     *
     * @since 2.0.0
     * @return void
     */
    public function __construct() {
        add_action( 'admin_menu', array( $this, 'remove_default_media_submenu' ), 99 );
        add_action( 'load-upload.php', array( $this, 'init_media_page' ) );
    }


    /**
     * Removes the default WordPress media submenu when modern media page is enabled.
     *
     * @since 2.0.0
     * @return void
     */
    public function remove_default_media_submenu() {
        if ( ! current_user_can( 'upload_files' ) ) {
            return;
        }

        if ( ! Settings::is_enabled( 'use_modern_media_page' ) ) {
            return;
        }

        remove_submenu_page( 'upload.php', 'media-new.php' );
    }


    /**
     * Initializes the custom media page implementation.
     *
     * @since 2.0.0
     * @return void
     */
    public function init_media_page() {
        if ( self::is_classic_requested() || ! current_user_can( 'upload_files' ) ) {
            return;
        }

        if ( ! Settings::is_enabled( 'use_modern_media_page' ) ) {
            return;
        }

        $screen = get_current_screen();

        if ( ! $screen || 'upload' !== $screen->base ) {
            return;
        }

        remove_action( 'admin_enqueue_scripts', 'wp_enqueue_media' );
        add_filter( 'pre_get_posts', array( $this, 'modify_media_query' ) );

        $this->take_over();
    }


    /**
     * Get the Vite entry of this screen.
     *
     * @since 4.0.0
     * @return string
     */
    protected function get_entry() {
        return 'entries/media.ts';
    }


    /**
     * Stylesheet used when the manifest names none.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_stylesheet() {
        return 'media.css';
    }


    /**
     * Mount element ID.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_mount_id() {
        return 'fd-media-page';
    }


    /**
     * Id of the script tag, which the entry looks for by name.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_script_id() {
        return 'fd-media-script';
    }


    /**
     * What the upload dialog tells the user before a file is sent: the files this user may upload
     * and the largest one the server takes. Both depend on who is asking and on the host, and the
     * core REST API answers neither.
     *
     * @since 2.1.0
     * @return array {
     *     @type array $allowed_types   Mime types by extension pattern, e.g. `jpg|jpeg|jpe` => `image/jpeg`.
     *     @type int   $max_upload_size Largest file accepted, in bytes.
     * }
     */
    protected function get_boot_json() {
        return array(
            'allowed_types'   => get_allowed_mime_types(),
            'max_upload_size' => (int) wp_max_upload_size(),
        );
    }


    /**
     * Modifies the main query to prevent media loading.
     *
     * @since 2.0.0
     * @param WP_Query $query The WordPress query object.
     * @return WP_Query
     */
    public function modify_media_query( $query ) {
        if ( ! $query instanceof WP_Query ) {
            return $query;
        }

        if ( ! is_admin() || ! $query->is_main_query() ) {
            return $query;
        }

        $screen = get_current_screen();

        if ( ! $screen || 'upload' !== $screen->base ) {
            return $query;
        }

        $query->set( 'posts_per_page', 0 );
        $query->set( 'no_found_rows', true );

        return $query;
    }
}
