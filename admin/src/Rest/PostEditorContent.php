<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

defined('ABSPATH') || exit;

/**
 * Class PostEditorContent
 *
 * Gives the panel's post editor the content of a post with its paragraphs written out.
 *
 * A post written in the classic editor is stored without paragraph tags: a blank line is a
 * paragraph, and `wpautop()` writes the tags when the post is shown. `content.raw` is that stored
 * text, and an HTML editor reads blank lines as nothing — the whole post would arrive as one
 * paragraph. `content.rendered` is no answer either: it has the shortcodes already run. So the
 * post carries one more field, in the edit context only, with `wpautop()` applied and nothing else.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class PostEditorContent {

	/**
	 * Name of the field on the post.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	const FIELD = 'flexify_editor_content';


	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_field' ) );
	}


	/**
	 * Register the field on blog posts.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public static function register_field() {
		register_rest_field(
			'post',
			self::FIELD,
			array(
				'get_callback' => array( __CLASS__, 'get_content' ),
				'schema'       => array(
					'description' => __( 'The stored content with its paragraphs written out, for an HTML editor.', 'flexify-dashboard' ),
					'type'        => 'string',
					// Raw content is for who can edit the post, the same as `content.raw`.
					'context'     => array( 'edit' ),
					'readonly'    => true,
				),
			)
		);
	}


	/**
	 * The content of a post, with paragraph tags.
	 *
	 * Blocks are left as stored: `wpautop()` would write tags around their comments, and the
	 * editor does not open a post with blocks anyway.
	 *
	 * @since 2.1.0
	 * @param array $post The post, as the REST response has it so far.
	 * @return string
	 */
	public static function get_content( $post ) {
		$stored = get_post( isset( $post['id'] ) ? absint( $post['id'] ) : 0 );

		if ( ! $stored ) {
			return '';
		}

		return has_blocks( $stored->post_content ) ? $stored->post_content : wpautop( $stored->post_content );
	}
}
