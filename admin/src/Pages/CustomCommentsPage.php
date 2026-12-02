<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class CustomCommentsPage
 *
 * Handles the replacement of the default WordPress comments page with a custom implementation.
 *
 * @since 2.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class CustomCommentsPage extends ModernScreen {

    /**
     * Class constructor.
     *
     * Sets up the necessary hooks for the comments page.
     *
     * @since 2.0.0
     * @return void
     */
    public function __construct() {
        add_action( 'load-edit-comments.php', array( $this, 'init_comments_page' ) );
    }


    /**
     * Initializes the custom comments page implementation.
     *
     * @since 2.0.0
     * @return void
     */
    public function init_comments_page() {
        if ( self::is_classic_requested() || ! current_user_can( 'moderate_comments' ) ) {
            return;
        }

        if ( ! Settings::is_enabled( 'use_modern_comments_page' ) ) {
            return;
        }

        $screen = get_current_screen();

        if ( ! $screen || 'edit-comments' !== $screen->base ) {
            return;
        }

        $this->take_over();
    }


    /**
     * Get the Vite entry of this screen.
     *
     * @since 4.0.0
     * @return string
     */
    protected function get_entry() {
        return 'entries/comments.ts';
    }


    /**
     * Stylesheet used when the manifest names none.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_stylesheet() {
        return 'comments.css';
    }


    /**
     * Mount element ID.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_mount_id() {
        return 'fd-comments-page';
    }


    /**
     * Id of the script tag, which the entry looks for by name.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_script_id() {
        return 'fd-comments-script';
    }


    /**
     * Site and user data the comments screen reads from its own tag.
     *
     * @since 2.1.0
     * @return array
     */
    protected function get_script_attributes() {
        $current_user = wp_get_current_user();

        return array(
            'plugin-base'                => esc_url_raw( plugins_url( 'flexify-dashboard/' ) ),
            'rest-base'                  => esc_url_raw( rest_url() ),
            'rest-nonce'                 => wp_create_nonce( 'wp_rest' ),
            'admin-url'                  => esc_url_raw( admin_url() ),
            'site-url'                   => esc_url_raw( site_url() ),
            'user-id'                    => absint( $current_user->ID ),
            'user-name'                  => $current_user->display_name,
            'user-email'                 => $current_user->user_email,
            'front-page'                 => is_front_page() ? 'true' : 'false',
        );
    }
}
