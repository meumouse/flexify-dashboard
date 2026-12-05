<?php
/**
 * End-to-end fixtures of the Advanced Custom Fields integration, run through WP-CLI:
 *
 *   wp eval-file wp-content/plugins/flexify-dashboard/app/e2e/support/acf.php <command> [args]
 *
 * Commands:
 *   data on    import the field groups, the post type and the taxonomy of `acf-groups.php`, and
 *              create the users, the term and the post the specs edit
 *   data off   delete all of that
 *   check      print whether the integration reads this site's ACF
 *   value <object> <id> <field name>   print what ACF answers for a field (`get_field()`)
 *   find user <login> | find term <taxonomy> <name>   print the id of what a spec created
 *
 * ACF is not installed by the specs: without it `data on` answers `available: false` and the specs
 * skip. Every command prints one JSON line.
 */

use MeuMouse\Flexify_Dashboard\Integrations\ACF\Adapter;

defined( 'ABSPATH' ) || exit;

const FLEXIFY_DASHBOARD_E2E_ACF_MARK = '_flexify_dashboard_e2e_acf';

/**
 * Print the answer as the last line, where the test helper looks for it.
 *
 * @param array $data Answer.
 */
function flexify_dashboard_e2e_acf_out( array $data ): void {
	echo "\n" . wp_json_encode( $data ) . "\n";
}

/**
 * Does the integration read the ACF of this site?
 *
 * @return bool
 */
function flexify_dashboard_e2e_acf_available(): bool {
	return class_exists( Adapter::class ) && Adapter::is_available();
}

/**
 * Delete what `data on` created.
 */
function flexify_dashboard_e2e_acf_off(): void {
	$fixture = require __DIR__ . '/acf-groups.php';

	require_once ABSPATH . 'wp-admin/includes/user.php';

	// The users `data on` created, and the ones the specs added through the screen.
	foreach ( get_users( array( 'search' => 'fd_e2e_acf_*', 'search_columns' => array( 'user_login' ), 'fields' => 'ID' ) ) as $user_id ) {
		wp_delete_user( (int) $user_id );
	}

	$posts = get_posts(
		array(
			'post_type'   => 'any',
			'post_status' => 'any',
			'numberposts' => -1,
			'meta_key'    => FLEXIFY_DASHBOARD_E2E_ACF_MARK, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- test fixture.
			'fields'      => 'ids',
		)
	);

	foreach ( $posts as $post_id ) {
		wp_delete_post( $post_id, true );
	}

	$terms = get_terms(
		array(
			'hide_empty' => false,
			'meta_key'   => FLEXIFY_DASHBOARD_E2E_ACF_MARK, // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_meta_key -- test fixture.
		)
	);

	// And the terms the specs added through the screen.
	$added = get_terms( array( 'hide_empty' => false, 'name__like' => 'E2E ACF ' ) );

	foreach ( array_merge( is_array( $terms ) ? $terms : array(), is_array( $added ) ? $added : array() ) as $term ) {
		wp_delete_term( $term->term_id, $term->taxonomy );
	}

	$menu = wp_get_nav_menu_object( 'ACF E2E menu' );

	if ( $menu ) {
		wp_delete_nav_menu( $menu->term_id );
	}

	foreach ( array_merge( $fixture['field_groups'], $fixture['menu_groups']( 0 ) ) as $group ) {
		if ( acf_get_field_group_post( $group['key'] ) ) {
			acf_delete_field_group( $group['key'] );
		}
	}

	foreach ( $fixture['post_types'] as $post_type ) {
		acf_delete_post_type( $post_type['key'] );
	}

	foreach ( $fixture['taxonomies'] as $taxonomy ) {
		acf_delete_taxonomy( $taxonomy['key'] );
	}
}

/**
 * Create a user of the specs.
 *
 * @param string $login Login.
 * @param string $role  Role.
 * @return int
 */
function flexify_dashboard_e2e_acf_user( string $login, string $role ): int {
	$user_id = wp_insert_user(
		array(
			'user_login'   => $login,
			'user_email'   => $login . '@example.test',
			'user_pass'    => wp_generate_password(),
			'display_name' => 'ACF ' . ucfirst( $role ),
			'role'         => $role,
		)
	);

	update_user_meta( $user_id, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

	return (int) $user_id;
}

$args = isset( $args ) && is_array( $args ) ? $args : array();

switch ( $args[0] ?? '' ) {
	case 'data':
		if ( ! flexify_dashboard_e2e_acf_available() ) {
			flexify_dashboard_e2e_acf_out( array( 'available' => false ) );
			break;
		}

		flexify_dashboard_e2e_acf_off();

		if ( 'on' !== ( $args[1] ?? '' ) ) {
			flexify_dashboard_e2e_acf_out( array( 'available' => true, 'data' => false ) );
			break;
		}

		$fixture = require __DIR__ . '/acf-groups.php';

		foreach ( $fixture['field_groups'] as $group ) {
			acf_import_field_group( $group );
		}

		foreach ( $fixture['post_types'] as $post_type ) {
			acf_import_post_type( $post_type );
		}

		foreach ( $fixture['taxonomies'] as $taxonomy ) {
			acf_import_taxonomy( $taxonomy );
		}

		$member = flexify_dashboard_e2e_acf_user( 'fd_e2e_acf_member', 'subscriber' );
		$editor = flexify_dashboard_e2e_acf_user( 'fd_e2e_acf_editor', 'editor' );

		$category = wp_insert_term( 'E2E ACF category', 'category' );
		$category = is_wp_error( $category ) ? 0 : (int) $category['term_id'];
		update_term_meta( $category, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

		// What the fields that point at a post are pointed at.
		$lead = (int) wp_insert_post( array( 'post_title' => 'E2E ACF lead post', 'post_status' => 'publish', 'post_type' => 'post' ) );
		update_post_meta( $lead, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

		// What the lists show in the columns of the fields marked as one: the editor (the member is the one
		// the profile spec edits), the category and a post in it. The lead post is outside the category, so its cell stays empty.
		$listed = (int) wp_insert_post( array( 'post_title' => 'E2E ACF listed post', 'post_status' => 'publish', 'post_type' => 'post', 'post_category' => array( $category ) ) );
		update_post_meta( $listed, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

		update_field( 'field_fd_nickname', 'Columnist', 'user_' . $editor );
		update_field( 'field_fd_tags', array( 'music', 'film' ), 'user_' . $editor );
		update_field( 'field_fd_pin', '4321', 'user_' . $editor );
		update_field( 'field_fd_term_tagline', 'Shelf of the week', 'term_' . $category );
		update_field( 'field_fd_post_subtitle', 'Read in the list', $listed );

		// The product category the product group is located at, where the store is there.
		if ( taxonomy_exists( 'product_cat' ) ) {
			$shelf = wp_insert_term( 'E2E ACF shelf', 'product_cat' );

			if ( ! is_wp_error( $shelf ) ) {
				update_term_meta( (int) $shelf['term_id'], FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );
			}
		}

		// A menu with one link, and the groups located at that menu and at its items.
		$menu = (int) wp_create_nav_menu( 'ACF E2E menu' );
		$menu_item = (int) wp_update_nav_menu_item( $menu, 0, array( 'menu-item-title' => 'E2E ACF link', 'menu-item-url' => 'https://example.test/', 'menu-item-type' => 'custom', 'menu-item-status' => 'publish' ) );

		foreach ( $fixture['menu_groups']( $menu ) as $group ) {
			acf_import_field_group( $group );
		}

		// A comment on a post of the fixture's type, and a file of the type its group is located at.
		$book = (int) wp_insert_post( array( 'post_title' => 'E2E ACF book', 'post_status' => 'publish', 'post_type' => $fixture['post_types'][0]['post_type'] ) );
		update_post_meta( $book, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

		$comment = (int) wp_insert_comment( array( 'comment_post_ID' => $book, 'comment_author' => 'E2E ACF reader', 'comment_author_email' => 'reader@example.test', 'comment_content' => 'E2E ACF review', 'comment_approved' => 1 ) );

		$file = (int) wp_insert_attachment( array( 'post_title' => 'E2E ACF document', 'post_mime_type' => 'application/pdf', 'post_status' => 'inherit' ) );
		update_post_meta( $file, FLEXIFY_DASHBOARD_E2E_ACF_MARK, 1 );

		flexify_dashboard_e2e_acf_out(
			array(
				'available' => true,
				'data'      => true,
				'member'    => $member,
				'editor'    => $editor,
				'category'  => $category,
				'lead'      => $lead,
				'listed'    => $listed,
				'comment'   => $comment,
				'menu'      => $menu,
				'menu_item' => $menu_item,
				'file'      => $file,
				'post_type' => $fixture['post_types'][0]['post_type'],
				'taxonomy'  => $fixture['taxonomies'][0]['taxonomy'],
			)
		);
		break;

	case 'value':
		$ids = array( 'user' => 'user_', 'term' => 'term_', 'nav_menu' => 'term_', 'comment' => 'comment_' );
		$id  = ( $ids[ $args[1] ?? '' ] ?? '' ) . absint( $args[2] ?? 0 );

		flexify_dashboard_e2e_acf_out( array( 'value' => function_exists( 'get_field' ) ? get_field( (string) ( $args[3] ?? '' ), $id, false ) : null ) );
		break;

	case 'find':
		// Id of a user by login, or of a term by taxonomy and name.
		if ( 'user' === ( $args[1] ?? '' ) ) {
			$found = get_user_by( 'login', (string) ( $args[2] ?? '' ) );
			flexify_dashboard_e2e_acf_out( array( 'id' => $found ? (int) $found->ID : 0 ) );
			break;
		}

		$found = get_term_by( 'name', (string) ( $args[3] ?? '' ), sanitize_key( $args[2] ?? '' ) );
		flexify_dashboard_e2e_acf_out( array( 'id' => $found ? (int) $found->term_id : 0 ) );
		break;

	case 'check':
		flexify_dashboard_e2e_acf_out( array( 'available' => flexify_dashboard_e2e_acf_available() ) );
		break;
}
