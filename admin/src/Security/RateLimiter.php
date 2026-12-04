<?php

namespace MeuMouse\Flexify_Dashboard\Security;

defined('ABSPATH') || exit;

/**
 * Class RateLimiter
 *
 * Fixed-window rate limiter for the routes anybody can call before signing in.
 *
 * Buckets are keyed by a salted hash of the client address (`hit()`) or of a subject such as a
 * phone number (`hit_subject()`), so neither is stored in clear. With a persistent object cache the
 * counter is atomic; otherwise transients hold it. A refused hit remembers how long the client has
 * to wait (`retry_after()`).
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Security
 * @author MeuMouse.com
 */
class RateLimiter {

	/**
	 * Object cache group.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const GROUP = 'flexify_dashboard_rate_limit';

	/**
	 * Prefix of every counter key.
	 *
	 * @since 2.1.0
	 * @var string
	 */
	private const PREFIX = 'flexify_dashboard_rl_';

	/**
	 * Seconds until the longest window refused in the current request resets; 0 when none was refused.
	 *
	 * @since 2.1.0
	 * @var int
	 */
	private static $retry_after = 0;


	/**
	 * Register a hit for the client and tell whether it is still within the limit.
	 *
	 * @since 2.1.0
	 * @param string $bucket Bucket name.
	 * @param int    $limit Hits allowed per window.
	 * @param int    $window Window in seconds.
	 * @return bool False when the limit is exceeded.
	 */
	public static function hit( string $bucket, int $limit, int $window ): bool {
		return self::hit_subject( $bucket, self::client_ip(), $limit, $window );
	}


	/**
	 * Register a hit for a subject, whatever the client: it stops attempts spread over many addresses.
	 *
	 * @since 2.1.0
	 * @param string $bucket Bucket name.
	 * @param string $subject Subject, normalized by the caller.
	 * @param int    $limit Hits allowed per window.
	 * @param int    $window Window in seconds.
	 * @return bool False when the limit is exceeded.
	 */
	public static function hit_subject( string $bucket, string $subject, int $limit, int $window ): bool {
		return self::count( $bucket . '_' . substr( hash_hmac( 'sha256', $subject, wp_salt( 'nonce' ) ), 0, 32 ), $limit, $window );
	}


	/**
	 * Seconds the client has to wait after a refusal in the current request; 0 when none.
	 *
	 * @since 2.1.0
	 * @return int
	 */
	public static function retry_after(): int {
		return self::$retry_after;
	}


	/**
	 * The connecting address. Forwarded headers are not trusted: a site behind a reverse proxy
	 * resolves the real address with the `flexify_dashboard_client_ip` filter.
	 *
	 * @since 2.1.0
	 * @return string
	 */
	private static function client_ip(): string {
		$ip = isset( $_SERVER['REMOTE_ADDR'] ) ? sanitize_text_field( wp_unslash( (string) $_SERVER['REMOTE_ADDR'] ) ) : '';

		/**
		 * Filter the client address used for rate limits.
		 *
		 * @since 2.1.0
		 * @param string $ip Connecting address.
		 */
		$ip = (string) apply_filters( 'flexify_dashboard_client_ip', $ip );

		return filter_var( $ip, FILTER_VALIDATE_IP ) ? $ip : '0.0.0.0';
	}


	/**
	 * Increment a counter and compare it with the limit.
	 *
	 * @since 2.1.0
	 * @param string $key Counter key.
	 * @param int    $limit Hits allowed per window.
	 * @param int    $window Window in seconds.
	 * @return bool
	 */
	private static function count( string $key, int $limit, int $window ): bool {
		$key = self::PREFIX . $key;

		if ( wp_using_ext_object_cache() ) {
			wp_cache_add( $key . '_reset', time() + $window, self::GROUP, $window );
			wp_cache_add( $key, 0, self::GROUP, $window );

			if ( (int) wp_cache_incr( $key, 1, self::GROUP ) <= $limit ) {
				return true;
			}

			self::refused( (int) wp_cache_get( $key . '_reset', self::GROUP ), $window );

			return false;
		}

		$count = (int) get_transient( $key );

		if ( $count >= $limit ) {
			self::refused( (int) get_option( '_transient_timeout_' . $key, 0 ), $window );

			return false;
		}

		if ( 0 === $count ) {
			set_transient( $key, 1, $window );
		} else {
			// Keep the original expiry: set_transient() would restart the window on every hit.
			update_option( '_transient_' . $key, $count + 1, false );
		}

		return true;
	}


	/**
	 * Remember the wait of a refused hit.
	 *
	 * @since 2.1.0
	 * @param int $reset_at Unix time the window resets, 0 when unknown.
	 * @param int $window Window in seconds.
	 * @return void
	 */
	private static function refused( int $reset_at, int $window ): void {
		$wait = $reset_at > 0 ? $reset_at - time() : $window;

		self::$retry_after = max( self::$retry_after, max( 1, min( $window, $wait ) ) );
	}
}
