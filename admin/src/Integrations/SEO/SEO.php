<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\SEO;

use MeuMouse\Flexify_Dashboard\Rest\SEO as Routes;

defined('ABSPATH') || exit;

/**
 * Class SEO
 *
 * Brings what the site's SEO plugin stores — Rank Math, Yoast SEO or All in One SEO — to the
 * panel's own editors, through the routes of `Rest\SEO`.
 *
 * The plugins are optional. On a site with none of them nothing is registered, and the editor
 * keeps the three SEO fields of its own (`Rest\PostEditorSEO`).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\SEO
 * @author MeuMouse.com
 */
class SEO {

	/**
	 * Register hooks.
	 *
	 * @since 2.1.0
	 * @return void
	 */
	public function __construct() {
		new Routes();
	}
}
