<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Integrations\ACF\ACF;
use MeuMouse\Flexify_Dashboard\Options\Settings;
use MeuMouse\Flexify_Dashboard\Security\WhatsappLogin;

defined('ABSPATH') || exit;

/**
 * Class CustomUsersPage
 *
 * Handles the replacement of the default WordPress users page with a custom implementation.
 *
 * @since 2.0.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class CustomUsersPage extends ModernScreen {

    /**
     * Whether this request is the current user's own profile (`profile.php`).
     *
     * @since 2.1.0
     * @var bool
     */
    private $profile = false;

    /**
     * Class constructor.
     *
     * Sets up the necessary hooks for the users page.
     *
     * @since 2.0.0
     * @return void
     */
    public function __construct() {
        add_action( 'load-users.php', array( $this, 'init_users_page' ) );
        add_action( 'load-user-edit.php', array( $this, 'maybe_redirect_user_edit' ) );
        add_action( 'load-profile.php', array( $this, 'init_profile_page' ) );
        add_action( 'load-user-new.php', array( $this, 'maybe_redirect_new_user' ) );
    }


    /**
     * Initializes the custom users page implementation.
     *
     * @since 2.0.0
     * @return void
     */
    public function init_users_page() {
        if ( self::is_classic_requested() || ! current_user_can( 'list_users' ) ) {
            return;
        }

        if ( ! Settings::is_enabled( 'use_modern_users_page' ) ) {
            return;
        }

        $screen = get_current_screen();

        if ( ! $screen || ! in_array( $screen->base, array( 'users', 'user-edit', 'profile' ), true ) ) {
            return;
        }

        $this->take_over();
    }


    /**
     * Take over the profile screen: everyone has one, whether or not they may list users.
     *
     * @since 2.1.0
     * @return void
     */
    public function init_profile_page() {
        if ( self::is_classic_requested() || ! Settings::is_enabled( 'use_modern_users_page' ) ) {
            return;
        }

        // The native form posts to this same file; let WordPress handle it.
        if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
            return;
        }

        $this->profile = true;
        $this->take_over();
    }


    /**
     * Send "Add user" to the dialog that adds one, inside the users list.
     *
     * @since 2.1.0
     * @return void
     */
    public function maybe_redirect_new_user() {
        if ( self::is_classic_requested() || is_multisite() || ! Settings::is_enabled( 'use_modern_users_page' ) || ! current_user_can( 'create_users' ) || ! current_user_can( 'list_users' ) ) {
            return;
        }

        if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
            return;
        }

        wp_safe_redirect( admin_url( 'users.php' ) . '#/new' );
        exit;
    }


    /**
     * Send WordPress's own "Edit user" address to that user's page inside the users screen.
     *
     * One user has one address (`users.php#/user/12`), with the list behind it: served from
     * `user-edit.php` itself, the screen would open on the list and "Back" would have nowhere to go.
     *
     * @since 2.1.0
     * @return void
     */
    public function maybe_redirect_user_edit() {
        if ( self::is_classic_requested() || is_network_admin() || ! Settings::is_enabled( 'use_modern_users_page' ) || ! current_user_can( 'list_users' ) ) {
            return;
        }

        // The native form posts to this same file; let WordPress handle it.
        if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
            return;
        }

        $user_id = isset( $_GET['user_id'] ) ? absint( wp_unslash( $_GET['user_id'] ) ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

        // Without a user WordPress says so itself.
        if ( ! $user_id ) {
            return;
        }

        wp_safe_redirect( admin_url( 'users.php' ) . '#/user/' . $user_id );
        exit;
    }


    /**
     * What the screen cannot ask a REST route: whose profile this page is, the languages on the
     * site, and what plugins echo into the native profile form.
     *
     * @since 2.1.0
     * @return array
     */
    protected function get_boot_json() {
        require_once ABSPATH . 'wp-admin/includes/translation-install.php';

        $available = wp_get_available_translations();
        $locales = array(
            array( 'value' => '', 'label' => __( 'Site default', 'flexify-dashboard' ) ),
            array( 'value' => 'en_US', 'label' => 'English (United States)' ),
        );

        foreach ( get_available_languages() as $locale ) {
            $locales[] = array(
                'value' => $locale,
                'label' => isset( $available[ $locale ] ) ? $available[ $locale ]['native_name'] : $locale,
            );
        }

        return array(
            'profile'       => $this->profile,
            'me'            => get_current_user_id(),
            'locales'       => $locales,
            'app_passwords' => wp_is_application_passwords_available(),
            // Country the phone field opens on.
            'default_country' => WhatsappLogin::default_country(),
            // Fields a plugin echoes into the profile form (WooCommerce's addresses, for one).
            // ACF's own form is on these hooks on every site; its fields are drawn by the profile.
            'plugin_fields' => ACF::has_foreign_callbacks( 'show_user_profile' ) || ACF::has_foreign_callbacks( 'edit_user_profile' ) || ACF::has_foreign_callbacks( 'personal_options' ),
        );
    }


    /**
     * Get the Vite entry of this screen.
     *
     * @since 4.0.0
     * @return string
     */
    protected function get_entry() {
        return 'entries/users.ts';
    }


    /**
     * Stylesheet used when the manifest names none.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_stylesheet() {
        return 'users.css';
    }


    /**
     * Mount element ID.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_mount_id() {
        return 'fd-users-page';
    }


    /**
     * Id of the script tag, which the entry looks for by name.
     *
     * @since 2.1.0
     * @return string
     */
    protected function get_script_id() {
        return 'fd-users-script';
    }
}
