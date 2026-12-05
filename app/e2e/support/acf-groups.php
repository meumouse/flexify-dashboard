<?php
/**
 * The field groups, the post type and the taxonomy the specs and the integration test of the
 * Advanced Custom Fields integration work with. Included by `acf.php` (end-to-end fixtures) and by
 * `tests/integration/acf.php`; answers them as ACF exports them.
 *
 * Every key starts with `group_fd_e2e_` or `field_fd_`, so `acf.php data off` finds what to delete.
 */

defined( 'ABSPATH' ) || exit;

$choices = array(
	'red'   => 'Red',
	'green' => 'Green',
	'blue'  => 'Blue',
);

/**
 * A field with the settings every field has.
 *
 * @param string $name     Name of the field; its key is `field_fd_<name>`.
 * @param string $type     Field type.
 * @param string $label    Label.
 * @param array  $settings Settings of the type.
 * @return array
 */
$field = function ( $name, $type, $label, array $settings = array() ) {
	return array_merge(
		array(
			'key'   => 'field_fd_' . $name,
			'name'  => 'fd_' . $name,
			'label' => $label,
			'type'  => $type,
		),
		$settings
	);
};

/**
 * A location that is one rule.
 *
 * @param string $param Rule.
 * @param string $value Value it is compared with.
 * @return array
 */
$at = function ( $param, $value ) {
	return array( array( array( 'param' => $param, 'operator' => '==', 'value' => $value ) ) );
};

return array(
	'field_groups' => array(
		// Every simple type, on the user's profile.
		array(
			'key'      => 'group_fd_e2e_user',
			'title'    => 'E2E member details',
			'location' => $at( 'user_form', 'all' ),
			'fields'   => array(
				$field( 'tab_basic', 'tab', 'Basics' ),
				$field( 'nickname', 'text', 'Badge name', array( 'required' => 1, 'instructions' => 'Printed on the badge.', 'maxlength' => 20, 'fd_list_column' => 1, 'wrapper' => array( 'width' => '50' ) ) ),
				$field( 'contact', 'email', 'Contact e-mail', array( 'wrapper' => array( 'width' => '50' ) ) ),
				$field( 'site', 'url', 'Portfolio' ),
				$field( 'bio', 'textarea', 'Short bio', array( 'rows' => 3 ) ),
				$field( 'seats', 'number', 'Seats', array( 'min' => 1, 'max' => 10, 'default_value' => 2 ) ),
				$field( 'level', 'range', 'Level', array( 'min' => 0, 'max' => 5, 'step' => 1 ) ),
				// Marked as a column, and never one: a password is not shown in a list.
				$field( 'pin', 'password', 'Locker PIN', array( 'fd_list_column' => 1 ) ),
				$field( 'tab_choices', 'tab', 'Choices' ),
				$field( 'color', 'select', 'Favourite colour', array( 'choices' => $choices, 'allow_null' => 1 ) ),
				$field( 'colors', 'select', 'Other colours', array( 'choices' => $choices, 'multiple' => 1 ) ),
				$field( 'tags', 'checkbox', 'Interests', array( 'choices' => array( 'music' => 'Music', 'sport' => 'Sport', 'film' => 'Film' ), 'fd_list_column' => 1 ) ),
				$field( 'size', 'radio', 'Shirt size', array( 'choices' => array( 's' => 'Small', 'm' => 'Medium', 'l' => 'Large' ), 'default_value' => 'm' ) ),
				$field( 'plan', 'button_group', 'Plan', array( 'choices' => array( 'free' => 'Free', 'pro' => 'Pro' ), 'default_value' => 'free' ) ),
				$field( 'vip', 'true_false', 'VIP', array( 'message' => 'Gets the lounge', 'ui' => 1 ) ),
				$field(
					'vip_note',
					'text',
					'Lounge note',
					array( 'conditional_logic' => array( array( array( 'field' => 'field_fd_vip', 'operator' => '==', 'value' => '1' ) ) ) )
				),
				$field( 'tab_dates', 'tab', 'Dates' ),
				$field( 'joined', 'date_picker', 'Joined on', array( 'display_format' => 'd/m/Y', 'return_format' => 'd/m/Y' ) ),
				$field( 'meeting', 'date_time_picker', 'Next meeting' ),
				$field( 'alarm', 'time_picker', 'Alarm' ),
				$field( 'accent', 'color_picker', 'Accent colour', array( 'default_value' => '#3366ff' ) ),
				$field( 'help', 'message', 'About these fields', array( 'message' => 'Fields of the <strong>e2e</strong> fixture.' ) ),
				$field( 'more', 'accordion', 'Address' ),
				$field(
					'address',
					'group',
					'Address',
					array(
						'sub_fields' => array(
							$field( 'street', 'text', 'Street' ),
							$field( 'city', 'text', 'City', array( 'required' => 1 ) ),
						),
					)
				),
			),
		),
		// A field the panel does not draw, only for editors: the notice that sends to the classic screen.
		array(
			'key'        => 'group_fd_e2e_undrawn',
			'title'      => 'E2E map',
			'menu_order' => 1,
			'location' => $at( 'user_role', 'editor' ),
			'fields'   => array(
				$field( 'place', 'google_map', 'Place' ),
			),
		),
		// Terms of a core taxonomy, and of the store's categories.
		array(
			'key'      => 'group_fd_e2e_term',
			'title'    => 'E2E category details',
			'location' => array_merge( $at( 'taxonomy', 'category' ), $at( 'taxonomy', 'product_cat' ) ),
			'fields'   => array(
				$field( 'term_tagline', 'text', 'Tagline', array( 'required' => 1, 'fd_list_column' => 1 ) ),
				$field( 'term_featured', 'true_false', 'Featured' ),
			),
		),
		// Posts of the fixture's category only: no other post of the site meets these groups, and
		// ticking the category in the editor is what brings them in.
		array(
			'key'            => 'group_fd_e2e_post',
			'title'          => 'E2E article details',
			'location'       => $at( 'post_category', 'category:e2e-acf-category' ),
			'hide_on_screen' => array( 'excerpt' ),
			'fields'         => array(
				$field( 'post_subtitle', 'text', 'Subtitle', array( 'required' => 1, 'fd_list_column' => 1 ) ),
				$field( 'post_source', 'url', 'Source' ),
			),
		),
		array(
			'key'        => 'group_fd_e2e_post_side',
			'title'      => 'E2E article badge',
			'location'   => $at( 'post_category', 'category:e2e-acf-category' ),
			'position'   => 'side',
			'menu_order' => 1,
			'fields'     => array(
				$field( 'post_badge', 'select', 'Badge', array( 'choices' => array( 'new' => 'New', 'hot' => 'Hot' ), 'allow_null' => 1 ) ),
			),
		),
		// Products of one category of the fixture, for the same reason.
		array(
			'key'      => 'group_fd_e2e_product',
			'title'    => 'E2E product details',
			'location' => $at( 'post_taxonomy', 'product_cat:e2e-acf-shelf' ),
			'fields'   => array(
				$field( 'product_origin', 'text', 'Origin', array( 'required' => 1, 'fd_list_column' => 1 ) ),
				$field( 'product_fragile', 'true_false', 'Fragile' ),
			),
		),
		// Comments on the fixture's post type, and files of one type: nothing else on the site
		// meets these groups.
		array(
			'key'      => 'group_fd_e2e_comment',
			'title'    => 'E2E review details',
			'location' => $at( 'comment', 'fd_e2e_book' ),
			'fields'   => array(
				$field( 'comment_rating', 'number', 'Rating', array( 'required' => 1, 'min' => 1, 'max' => 5 ) ),
				$field( 'comment_verified', 'true_false', 'Verified reader' ),
			),
		),
		array(
			'key'      => 'group_fd_e2e_file',
			'title'    => 'E2E document details',
			'location' => $at( 'attachment', 'application/pdf' ),
			'fields'   => array(
				$field( 'file_credit', 'text', 'Credit', array( 'required' => 1 ) ),
				$field( 'file_license', 'select', 'License', array( 'choices' => array( 'cc' => 'Creative Commons', 'all' => 'All rights reserved' ), 'allow_null' => 1 ) ),
			),
		),
		// The types that hold formatted text, a file, or the id of something else, on the terms of
		// the fixture's own taxonomy so no other screen meets them.
		array(
			'key'      => 'group_fd_e2e_links',
			'title'    => 'E2E genre links',
			'location' => $at( 'taxonomy', 'fd_e2e_genre' ),
			'fields'   => array(
				$field( 'genre_about', 'wysiwyg', 'About' ),
				$field( 'genre_cover', 'image', 'Cover', array( 'return_format' => 'array' ) ),
				$field( 'genre_sheet', 'file', 'Sheet' ),
				$field( 'genre_site', 'link', 'Site' ),
				$field( 'genre_video', 'oembed', 'Video' ),
				$field( 'genre_post', 'post_object', 'Lead post', array( 'post_type' => array( 'post' ), 'allow_null' => 1 ) ),
				$field( 'genre_pages', 'page_link', 'Pages', array( 'post_type' => array( 'page' ), 'multiple' => 1, 'allow_archives' => 0 ) ),
				$field( 'genre_picks', 'relationship', 'Picks', array( 'post_type' => array( 'post' ), 'max' => 2 ) ),
				$field( 'genre_topics', 'taxonomy', 'Topics', array( 'taxonomy' => 'category', 'field_type' => 'multi_select' ) ),
				$field( 'genre_owner', 'user', 'Owner', array( 'role' => array( 'editor' ), 'allow_null' => 1 ) ),
			),
		),
	),
	// The groups of a menu and of its items are located at one menu, whose id is only known once
	// the fixture created it.
	'menu_groups'  => function ( $menu_id ) use ( $field, $at ) {
		return array(
			array(
				'key'      => 'group_fd_e2e_menu',
				'title'    => 'E2E menu details',
				'location' => $at( 'nav_menu', (string) $menu_id ),
				'fields'   => array(
					$field( 'menu_note', 'text', 'Menu note' ),
				),
			),
			array(
				'key'      => 'group_fd_e2e_menu_item',
				'title'    => 'E2E menu item details',
				'location' => $at( 'nav_menu_item', (string) $menu_id ),
				'fields'   => array(
					$field( 'item_badge', 'text', 'Badge', array( 'required' => 1 ) ),
					$field( 'item_highlight', 'true_false', 'Highlight' ),
				),
			),
		);
	},
	'post_types'   => array(
		array(
			'key'          => 'post_type_fd_e2e_book',
			'title'        => 'E2E Books',
			'post_type'    => 'fd_e2e_book',
			'labels'       => array( 'name' => 'E2E Books', 'singular_name' => 'E2E Book', 'menu_name' => 'E2E Books' ),
			'public'       => true,
			'show_in_rest' => true,
			// The panel's list reads a post type through its REST route, which needs a base.
			'rest_base'    => 'fd-e2e-books',
			'supports'     => array( 'title', 'editor' ),
			'taxonomies'   => array( 'fd_e2e_genre' ),
		),
	),
	'taxonomies'   => array(
		array(
			'key'          => 'taxonomy_fd_e2e_genre',
			'title'        => 'E2E Genres',
			'taxonomy'     => 'fd_e2e_genre',
			'labels'       => array( 'name' => 'E2E Genres', 'singular_name' => 'E2E Genre', 'menu_name' => 'E2E Genres' ),
			'object_type'  => array( 'fd_e2e_book' ),
			'public'       => true,
			'show_in_rest' => true,
		),
	),
);
