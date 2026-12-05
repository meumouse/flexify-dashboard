<?php

namespace MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite;

use MeuMouse\Flexify_Dashboard\Rest\PixelYourSite as Routes;

defined('ABSPATH') || exit;

/**
 * Class PixelYourSite
 *
 * Brings PixelYourSite's purchase report into the panel: the dashboard widgets
 * (`Widgets\Integrations`), and the routes they read.
 *
 * The plugin is optional. Every hook here asks `Adapter` first, so a site without PixelYourSite,
 * or with an edition the adapter does not read, gets nothing registered and nothing drawn.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Integrations\PixelYourSite
 * @author MeuMouse.com
 */
class PixelYourSite {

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
