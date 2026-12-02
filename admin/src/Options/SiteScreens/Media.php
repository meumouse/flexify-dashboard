<?php

namespace MeuMouse\Flexify_Dashboard\Options\SiteScreens;

use MeuMouse\Flexify_Dashboard\Options\SiteSettingsSchema as Schema;

defined('ABSPATH') || exit;

/**
 * Class Media
 *
 * Settings → Media as data: the sizes WordPress cuts an uploaded image into, and how uploads are
 * filed.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options\SiteScreens
 * @author MeuMouse.com
 */
class Media {

	// phpcs:disable WordPress.WP.I18n.MissingArgDomain -- the labels are core's own strings, translated by core.

	/**
	 * The groups of the screen.
	 *
	 * @since 2.1.0
	 * @return array[]
	 */
	public static function groups() {
		$pixels = array( 'customAttributes' => array( 'min' => 0, 'step' => 1 ) );

		$thumbnail = array(
			Schema::field( 'thumbnail_size_w', 'integer', __( 'Width' ), $pixels ),
			Schema::field( 'thumbnail_size_h', 'integer', __( 'Height' ), $pixels ),
			Schema::field( 'thumbnail_crop', 'checkbox', __( 'Crop thumbnail to exact dimensions (normally thumbnails are proportional)' ) ),
		);

		$medium = array(
			Schema::field( 'medium_size_w', 'integer', __( 'Max Width' ), $pixels ),
			Schema::field( 'medium_size_h', 'integer', __( 'Max Height' ), $pixels ),
		);

		$large = array(
			Schema::field( 'large_size_w', 'integer', __( 'Max Width' ), $pixels ),
			Schema::field( 'large_size_h', 'integer', __( 'Max Height' ), $pixels ),
		);

		$uploads = array();

		if ( ! is_multisite() ) {
			$uploads[] = Schema::field( 'uploads_use_yearmonth_folders', 'checkbox', __( 'Organize my uploads into month- and year-based folders' ) );
		}

		$sizes = __( 'The sizes listed below determine the maximum dimensions in pixels to use when adding an image to the Media Library.' );

		return array(
			array( 'id' => 'thumbnail', 'title' => __( 'Thumbnail size' ), 'description' => $sizes, 'fields' => $thumbnail ),
			array( 'id' => 'medium', 'title' => __( 'Medium size' ), 'description' => '', 'fields' => $medium ),
			array( 'id' => 'large', 'title' => __( 'Large size' ), 'description' => '', 'fields' => $large ),
			array( 'id' => 'uploads', 'title' => __( 'Uploading Files' ), 'description' => '', 'fields' => $uploads ),
		);
	}

	// phpcs:enable WordPress.WP.I18n.MissingArgDomain
}
