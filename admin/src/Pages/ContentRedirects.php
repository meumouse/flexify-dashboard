<?php

namespace MeuMouse\Flexify_Dashboard\Pages;

use MeuMouse\Flexify_Dashboard\Options\Settings;

defined('ABSPATH') || exit;

/**
 * Class ContentRedirects
 *
 * Sends the native single-item screens the panel has a place for to that place: the revisions of a
 * post (`revision.php`), the edit screen of a comment (`comment.php`) and the editor of a blog post
 * (`post-new.php`, `post.php`).
 *
 * Links to both are all over WordPress and plugins — the editor's "Revisions" panel, the comment
 * e-mails — and they should land where the rest of the work happens. `fd_classic=1` keeps the
 * native screen, and so does anything that is not a plain visit (a restore link, a form post).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Pages
 * @author MeuMouse.com
 */
class ContentRedirects {

	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'load-revision.php', array( $this, 'maybe_redirect_revision' ) );
		add_action( 'load-comment.php', array( $this, 'maybe_redirect_comment' ) );
		add_action( 'load-post-new.php', array( $this, 'maybe_redirect_new_post' ) );
		add_action( 'load-post.php', array( $this, 'maybe_redirect_post' ) );
	}


	/**
	 * Whether blog posts are written in the panel's own editor.
	 *
	 * On unless turned off: the editor only takes posts it can keep whole (see
	 * `maybe_redirect_post()`), and the native one stays a link away. It lives inside the posts
	 * list, so a site that keeps the native list keeps the native editor too.
	 *
	 * @since 2.1.0
	 * @return bool
	 */
	public static function is_post_editor_enabled() {
		$enabled = false !== Settings::get_setting( 'use_modern_post_editor', true ) && ! Settings::is_enabled( 'use_classic_post_tables' );

		/**
		 * Filter whether the panel's post editor is enabled.
		 *
		 * @since 2.1.0
		 * @param bool $enabled Whether the editor is enabled.
		 */
		return (bool) apply_filters( 'flexify-dashboard/post-editor-enabled', $enabled );
	}


	/**
	 * Whether the request is a plain visit the panel may answer.
	 *
	 * @since 2.1.0
	 * @param string[] $actions Values of `action` that are only a visit.
	 * @return bool
	 */
	private function is_plain_visit( array $actions ) {
		if ( ModernScreen::is_classic_requested() ) {
			return false;
		}

		if ( isset( $_SERVER['REQUEST_METHOD'] ) && 'GET' !== $_SERVER['REQUEST_METHOD'] ) { // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
			return false;
		}

		$action = isset( $_GET['action'] ) ? sanitize_key( wp_unslash( $_GET['action'] ) ) : ''; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		return in_array( $action, $actions, true );
	}


	/**
	 * Send the revisions screen of a post to the revisions inside the posts list.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_revision() {
		if ( ! $this->is_plain_visit( array( '', 'edit', 'view' ) ) || Settings::is_enabled( 'use_classic_post_tables' ) ) {
			return;
		}

		// `wp_get_post_revision()` takes its argument by reference: a variable, not an expression.
		$revision_id = isset( $_GET['revision'] ) ? absint( $_GET['revision'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$revision = wp_get_post_revision( $revision_id );
		$post = $revision ? get_post( $revision->post_parent ) : null;

		if ( ! $post || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}

		$type = get_post_type_object( $post->post_type );

		// The same post types the posts list replaces: those the REST API knows, and not the store's.
		if ( ! $type || empty( $type->show_in_rest ) || empty( $type->rest_base ) || 'product' === $post->post_type ) {
			return;
		}

		$list = 'post' === $post->post_type ? admin_url( 'edit.php' ) : add_query_arg( 'post_type', $post->post_type, admin_url( 'edit.php' ) );

		wp_safe_redirect( $list . '#/revisions/' . $post->ID . '?revision=' . $revision->ID );
		exit;
	}


	/**
	 * Send the edit screen of a comment to the comment inside the comments screen.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_comment() {
		if ( ! $this->is_plain_visit( array( 'editcomment' ) ) || ! Settings::is_enabled( 'use_modern_comments_page' ) ) {
			return;
		}

		$comment_id = isset( $_GET['c'] ) ? absint( $_GET['c'] ) : 0; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( ! $comment_id || ! get_comment( $comment_id ) || ! current_user_can( 'edit_comment', $comment_id ) ) {
			return;
		}

		wp_safe_redirect( admin_url( 'edit-comments.php' ) . '#/comment/' . $comment_id );
		exit;
	}


	/**
	 * Send "Add post" to the panel's editor.
	 *
	 * It runs before `post-new.php` creates its auto-draft, so a visit that ends in the panel
	 * leaves nothing behind.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_new_post() {
		$post_type = isset( $_GET['post_type'] ) ? sanitize_key( wp_unslash( $_GET['post_type'] ) ) : 'post'; // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( 'post' !== $post_type || ! $this->is_plain_visit( array( '' ) ) || ! self::is_post_editor_enabled() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}

		wp_safe_redirect( admin_url( 'edit.php' ) . '#/new' );
		exit;
	}


	/**
	 * Send the editor of a blog post to the panel's editor, when the post can be edited there.
	 *
	 * A post written with blocks stays in the block editor: the panel's editor writes plain HTML,
	 * and saving would flatten every block into it.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function maybe_redirect_post() {
		if ( ! $this->is_plain_visit( array( 'edit' ) ) || ! self::is_post_editor_enabled() ) {
			return;
		}

		$post = get_post( isset( $_GET['post'] ) ? absint( $_GET['post'] ) : 0 ); // phpcs:ignore WordPress.Security.NonceVerification.Recommended

		if ( ! $post || 'post' !== $post->post_type || 'trash' === $post->post_status || has_blocks( $post ) || ! current_user_can( 'edit_post', $post->ID ) ) {
			return;
		}

		wp_safe_redirect( admin_url( 'edit.php' ) . '#/edit/' . $post->ID );
		exit;
	}
}
