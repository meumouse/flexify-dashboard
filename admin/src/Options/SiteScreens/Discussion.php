<?php

namespace MeuMouse\Flexify_Dashboard\Options\SiteScreens;

use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema as Schema;

defined('ABSPATH') || exit;

/**
 * Class Discussion
 *
 * Settings → Discussion as data: comments on new posts, moderation, notifications and avatars.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options\SiteScreens
 * @author MeuMouse.com
 */
class Discussion {

	// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- the labels are core's own strings, translated by core.

	/**
	 * The groups of the screen.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function groups() {
		// Two options store "open" or "closed" where the others store 1 or nothing.
		$open = array( 'states' => array( 'open', 'closed' ) );

		$defaults = array(
			Schema::field( 'default_pingback_flag', 'checkbox', __( 'Attempt to notify any blogs linked to from the post' ) ),
			Schema::field( 'default_ping_status', 'checkbox', __( 'Allow link notifications from other blogs (pingbacks and trackbacks) on new posts' ), $open ),
			Schema::field( 'default_comment_status', 'checkbox', __( 'Allow people to submit comments on new posts' ), $open ),
		);

		$threaded = array( 'controller' => 'thread_comments', 'value' => true );
		$paged = array( 'controller' => 'page_comments', 'value' => true );

		/** This filter is documented in wp-includes/comment-template.php */
		$max_depth = (int) apply_filters( 'thread_comments_depth_max', 10 );
		$depths = array();

		for ( $depth = 2; $depth <= $max_depth; $depth++ ) {
			$depths[ $depth ] = $depth;
		}

		$comments = array(
			Schema::field( 'require_name_email', 'checkbox', __( 'Comment author must fill out name and email' ) ),
			Schema::field( 'comment_registration', 'checkbox', __( 'Users must be registered and logged in to comment' ) ),
			Schema::field( 'close_comments_for_old_posts', 'checkbox', __( 'Automatically close comments on old posts' ) ),
			Schema::field(
				'close_comments_days_old',
				'integer',
				__( 'Close comments when post is how many days old' ),
				array(
					'customAttributes' => array( 'min' => 0, 'step' => 1 ),
					'visibility'       => array( 'controller' => 'close_comments_for_old_posts', 'value' => true ),
				)
			),
			Schema::field( 'show_comments_cookies_opt_in', 'checkbox', __( 'Show comments cookies opt-in checkbox, allowing comment author cookies to be set' ) ),
			Schema::field( 'thread_comments', 'checkbox', __( 'Enable threaded (nested) comments' ) ),
			Schema::field(
				'thread_comments_depth',
				'select',
				__( 'Number of levels for threaded (nested) comments' ),
				array( 'options' => Schema::options( $depths ), 'visibility' => $threaded )
			),
		);

		$pagination = array(
			Schema::field( 'page_comments', 'checkbox', __( 'Break comments into pages' ) ),
			Schema::field(
				'comments_per_page',
				'integer',
				__( 'Top level comments per page' ),
				array( 'customAttributes' => array( 'min' => 0, 'step' => 1 ), 'visibility' => $paged )
			),
			Schema::field(
				'default_comments_page',
				'select',
				__( 'Comments page to display by default' ),
				array(
					'options'    => Schema::options( array( 'newest' => __( 'last page' ), 'oldest' => __( 'first page' ) ) ),
					'visibility' => $paged,
				)
			),
			Schema::field(
				'comment_order',
				'select',
				__( 'Comments to display at the top of each page' ),
				array( 'options' => Schema::options( array( 'asc' => __( 'older' ), 'desc' => __( 'newer' ) ) ) )
			),
		);

		$notify = array(
			Schema::field( 'comments_notify', 'checkbox', __( 'Anyone posts a comment' ) ),
			Schema::field( 'moderation_notify', 'checkbox', __( 'A comment is held for moderation' ) ),
			// On until turned off, so a site that never saved this screen reads as on.
			Schema::field( 'wp_notes_notify', 'checkbox', __( 'Anyone posts a note' ), array( 'value' => (bool) get_option( 'wp_notes_notify', 1 ) ) ),
		);

		$moderation = array(
			Schema::field( 'comment_moderation', 'checkbox', __( 'Comment must be manually approved' ) ),
			Schema::field( 'comment_previously_approved', 'checkbox', __( 'Comment author must have a previously approved comment' ) ),
			Schema::field(
				'comment_max_links',
				'integer',
				__( 'Number of links to allow in a comment before holding for moderation:' ),
				array(
					'customAttributes' => array( 'min' => 0, 'step' => 1 ),
					'description'      => __( '(A common characteristic of comment spam is a large number of hyperlinks.)' ),
				)
			),
			Schema::field(
				'moderation_keys',
				'textarea',
				__( 'Comment Moderation' ),
				array( 'description' => __( 'A comment with any of these words in its content, author name, URL, e-mail, IP address or browser is held for moderation. One word or IP address per line; it matches inside words too.', 'flexify-dashboard' ) )
			),
			Schema::field(
				'disallowed_keys',
				'textarea',
				__( 'Disallowed Comment Keys' ),
				array( 'description' => __( 'A comment with any of these words goes straight to the Trash. One word or IP address per line; it matches inside words too.', 'flexify-dashboard' ) )
			),
		);

		$shown = array( 'controller' => 'show_avatars', 'value' => true );

		$avatars = array(
			Schema::field( 'show_avatars', 'checkbox', __( 'Show Avatars' ) ),
			Schema::field(
				'avatar_rating',
				'radio',
				__( 'Maximum Rating' ),
				array(
					'options'    => Schema::options(
						array(
							'G'  => __( 'G &#8212; Suitable for all audiences' ),
							'PG' => __( 'PG &#8212; Possibly offensive, usually for audiences 13 and above' ),
							'R'  => __( 'R &#8212; Intended for adult audiences above 17' ),
							'X'  => __( 'X &#8212; Even more mature than above' ),
						)
					),
					'visibility' => $shown,
				)
			),
			Schema::field(
				'avatar_default',
				'image_choice',
				__( 'Default Avatar' ),
				array(
					'options'     => self::avatar_choices(),
					'visibility'  => $shown,
					'description' => __( 'For users without a custom avatar of their own, you can either display a generic logo or a generated one based on their email address.' ),
				)
			),
		);

		return array(
			array(
				'id'          => 'defaults',
				'title'       => __( 'Default post settings' ),
				'description' => __( 'Individual posts may override these settings. Changes here will only be applied to new posts.' ),
				'fields'      => $defaults,
			),
			array( 'id' => 'comments', 'title' => __( 'Other comment settings' ), 'description' => '', 'fields' => $comments ),
			array( 'id' => 'pagination', 'title' => __( 'Comment Pagination' ), 'description' => '', 'fields' => $pagination ),
			array( 'id' => 'notify', 'title' => __( 'Email me whenever' ), 'description' => '', 'fields' => $notify ),
			array( 'id' => 'moderation', 'title' => __( 'Before a comment appears' ), 'description' => '', 'fields' => $moderation ),
			array(
				'id'          => 'avatars',
				'title'       => __( 'Avatars' ),
				'description' => __( 'An avatar is an image that can be associated with a user across multiple websites. In this area, you can choose to display avatars of users who interact with the site.' ),
				'fields'      => $avatars,
			),
		);
	}


	/**
	 * The default avatars to choose from, each with the picture it gives the current user.
	 *
	 * @since 2.1.0
	 * @return array[] Each with `value`, `label` and `image`.
	 */
	private static function avatar_choices() {
		$defaults = array(
			'mystery'          => __( 'Mystery Person' ),
			'blank'            => __( 'Blank' ),
			'gravatar_default' => __( 'Gravatar Logo' ),
			'identicon'        => __( 'Identicon (Generated)' ),
			'wavatar'          => __( 'Wavatar (Generated)' ),
			'monsterid'        => __( 'MonsterID (Generated)' ),
			'retro'            => __( 'Retro (Generated)' ),
			'robohash'         => __( 'RoboHash (Generated)' ),
			'initials'         => __( 'Initials (Generated)' ),
			'color'            => __( 'Color (Generated)' ),
		);

		/** This filter is documented in wp-admin/options-discussion.php */
		$defaults = apply_filters( 'avatar_defaults', $defaults );
		$email = wp_get_current_user()->user_email;
		$choices = array();

		foreach ( $defaults as $value => $label ) {
			$choices[] = array(
				'value' => (string) $value,
				'label' => wp_strip_all_tags( (string) $label ),
				// `force_default`: the picture of the choice, not the user's own avatar.
				'image' => (string) get_avatar_url( $email, array( 'size' => 64, 'default' => $value, 'force_default' => true ) ),
			);
		}

		return $choices;
	}

	// phpcs:enable WordPress.WP.I18n.MissingArgDomain
}
