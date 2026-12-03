<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Rest\InstalledPlugins;
use MeuMouse\Flexify_Dashboard\Utility\Scripts;

defined('ABSPATH') || exit;

/**
 * Class CustomPluginsPage
 *
 * Handles the replacement of the default WordPress plugins page with a custom implementation.
 *
 * @since 2.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class CustomPluginsPage {

    /**
     * Class constructor.
     *
     * Initializes the custom plugins page functionality.
     *
     * @since 2.0.0
     * @return void
     */
    public function __construct() {
        add_action( 'admin_menu', array( $this, 'setup_admin_page' ), 99 );
        // add_action( 'admin_init', array( $this, 'handle_redirects' ) );
    }


    /**
     * Sets up the admin page by removing the default plugins page and adding the custom one.
     *
     * @since 2.0.0
     * @return void
     */
    public function setup_admin_page() {
        if ( ! current_user_can( 'manage_options' ) ) {
            return;
        }

        if ( ! Settings::is_enabled( 'use_modern_plugin_page' ) ) {
            return;
        }

        remove_menu_page( 'plugins.php' );
        remove_submenu_page( 'plugins.php', 'plugin-install.php' );
        remove_submenu_page( 'plugins.php', 'plugins.php' );

        $update_count = count( get_plugin_updates() );
        $menu_title = __( 'Plugins', 'flexify-dashboard' );

        if ( $update_count > 0 ) {
            $menu_title .= sprintf(
                '<span class="update-plugins count-%1$d"><span class="plugin-count">%2$d</span></span>',
                absint( $update_count ),
                absint( $update_count )
            );
        }

        $hook_suffix = add_menu_page(
            __( 'Custom Plugins', 'flexify-dashboard' ),
            $menu_title,
            'manage_options',
            'plugin-manager',
            array( $this, 'render_page' ),
            'dashicons-admin-plugins',
            65
        );

        if ( empty( $hook_suffix ) ) {
            return;
        }

        ScreenContext::own_page( $hook_suffix, array( $this, 'get_screen_context' ) );

        add_action( 'admin_head-' . $hook_suffix, array( $this, 'load_styles' ) );
        add_action( 'admin_head-' . $hook_suffix, array( $this, 'load_scripts' ) );
    }


    /**
     * Loads plugins page styles.
     *
     * @since 2.0.0
     * @return void
     */
    public function load_styles() {
        $base_url = plugins_url( 'flexify-dashboard/' );
        $stylesheet = Scripts::get_stylesheet_path( $this->get_entry() );
        $style_src = $base_url . 'app/dist/' . ( $stylesheet ? $stylesheet : 'assets/styles/plugins.css' );

        wp_enqueue_style(
            'flexify-dashboard-plugins',
            esc_url( $style_src ),
            array(),
            defined( 'FLEXIFY_DASHBOARD_VERSION' ) ? FLEXIFY_DASHBOARD_VERSION : null
        );

        add_filter( 'flexify-dashboard/style-layering/exclude', function( $excluded_patterns ) use ( $style_src ) {
            $excluded_patterns[] = $style_src;
            return $excluded_patterns;
        } );
    }


    /**
     * Get the Vite entry of this screen.
     *
     * @since 4.0.0
     * @return string
     */
    private function get_entry() {
    	return 'entries/plugins.ts';
    }


    /**
     * Loads plugins page scripts.
     *
     * @since 2.0.0
     * @return void
     */
    public function load_scripts() {
        $script_name = Scripts::get_base_script_path( $this->get_entry() );

        if ( empty( $script_name ) ) {
            return;
        }

        $base_url = plugins_url( 'flexify-dashboard/' );

        // Printed here rather than fetched: the links plugins add to their row are only
        // registered inside the admin, and a REST request is not the admin.
        InstalledPlugins::print_script();

        wp_print_script_tag( array(
            'id'      => 'fd-plugins-script',
            'src'     => esc_url_raw( $base_url . 'app/dist/' . $script_name ),
            'type'    => 'module',
        ) );
    }


    /**
     * The screen as data, for the shell to show it without a page load: what
     * {@see self::load_scripts()} and {@see self::render_page()} print.
     *
     * @since 2.1.0
     * @return array
     */
    public function get_screen_context() {
        return array(
            'entry' => $this->get_entry(),
            'mount' => 'fd-plugins-page',
            'json'  => array(
                InstalledPlugins::SCRIPT_ID    => InstalledPlugins::all(),
                ModernScreen::SCREEN_SCRIPT_ID => array(
                    'classic_url' => admin_url( 'plugins.php' ),
                    'help'        => ModernScreen::get_help(),
                    'body_class'  => ScreenContext::get_body_class(),
                ),
            ),
        );
    }


    /**
     * Handles redirects from the original plugins page to the custom page.
     *
     * @since 2.0.0
     * @return void
     */
    public function handle_redirects() {
        global $pagenow;

        if ( 'plugins.php' === $pagenow && ! isset( $_GET['action'] ) ) {
            wp_safe_redirect( admin_url( 'admin.php?page=plugin-manager' ) );
            exit;
        }
    }


    /**
     * Renders the custom plugins page content.
     *
     * @since 2.0.0
     * @return void
     */
    public function render_page() {
        if ( ! current_user_can( 'manage_options' ) ) {
            wp_die( __( 'You do not have sufficient permissions to access this page.', 'flexify-dashboard' ) );
        }

        echo '<div id="fd-plugins-page"></div>';

        // This page sits beside the native one instead of over it, so the way back is its address.
        ModernScreen::print_screen_data( admin_url( 'plugins.php' ) );
    }
}