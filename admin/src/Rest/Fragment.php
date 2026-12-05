<?php

namespace MeuMouse\Flexify_Dashboard\Rest;

defined('ABSPATH') || exit;

/**
 * Class Fragment
 *
 * HTML another plugin printed on a hook, made safe to draw on a screen that is not the one it was
 * written for: captured in a buffer and cut down to what is for reading.
 *
 * Controls and scripts are dropped, since the script that would wire them is not on the screen.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Rest
 * @author MeuMouse.com
 */
class Fragment {

	/**
	 * Run a callback that fires hooks and answer what was printed, cut down.
	 *
	 * @since 2.1.0
	 * @param callable $callback Fires the hooks; whatever it returns as a string is added to what it printed.
	 * @param bool     $blocks Whether block-level markup (headings, tables, lists of definitions) stays.
	 * @return string
	 */
	public static function capture( callable $callback, $blocks = true ) {
		ob_start();

		try {
			$returned = call_user_func( $callback );
		} catch ( \Throwable $error ) {
			// One plugin's failure is that plugin's fragment missing, not the screen's.
			$returned = '';
		}

		$html = (string) ob_get_clean() . ( is_string( $returned ) ? $returned : '' );

		return self::clean( $html, $blocks );
	}


	/**
	 * Cut HTML down to formatting, links and images — and tables and headings, when asked.
	 *
	 * @since 2.1.0
	 * @param string $html The HTML a plugin printed.
	 * @param bool   $blocks Whether block-level markup stays.
	 * @return string
	 */
	public static function clean( $html, $blocks = false ) {
		// wp_kses drops a tag and keeps what was between its ends: the code of a script, the label of
		// a button nothing on this screen would answer.
		$html = preg_replace( '#<(script|style|button|select|textarea|form|template|noscript)\b[^>]*>.*?</\1>#is', '', (string) $html );
		$html = trim( wp_kses( (string) $html, self::allowed_html( $blocks ) ) );

		// Rows printed for a table of the native screen (the totals of an order) need a table to sit in.
		if ( $blocks && preg_match( '#^<tr\b#i', $html ) ) {
			$html = '<table><tbody>' . $html . '</tbody></table>';
		}

		// A block with nothing to read in it (the empty wrappers left of a form) is no fragment. A cell
		// is kept as it is: an icon alone, drawn by a class, is a cell.
		return $blocks && '' === trim( wp_strip_all_tags( $html ) ) && false === stripos( $html, '<img' ) ? '' : $html;
	}


	/**
	 * What a fragment may hold.
	 *
	 * `style` stays (filtered by `safecss_filter_attr`): plugins draw their badges with it.
	 *
	 * @since 2.1.0
	 * @param bool $blocks Whether block-level markup stays.
	 * @return array
	 */
	private static function allowed_html( $blocks ) {
		$common = array(
			'class' => true,
			'style' => true,
			'title' => true,
			'aria-label' => true,
			'aria-hidden' => true,
		);

		$tags = array( 'span', 'div', 'p', 'br', 'strong', 'b', 'em', 'i', 'small', 'mark', 'code', 'abbr', 'ul', 'ol', 'li' );

		if ( $blocks ) {
			$tags = array_merge( $tags, array( 'h2', 'h3', 'h4', 'h5', 'hr', 'pre', 'dl', 'dt', 'dd', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'del', 'ins', 'bdi', 'sup', 'sub' ) );
		}

		$allowed = array_fill_keys( $tags, $common );

		$allowed['a'] = $common + array(
			'href' => true,
			'target' => true,
			'rel' => true,
		);
		$allowed['time'] = $common + array( 'datetime' => true );
		$allowed['img'] = $common + array(
			'src' => true,
			'alt' => true,
			'width' => true,
			'height' => true,
		);

		if ( $blocks ) {
			$cell = $common + array(
				'colspan' => true,
				'rowspan' => true,
				'scope' => true,
			);
			$allowed['td'] = $cell;
			$allowed['th'] = $cell;
		}

		return $allowed;
	}
}
