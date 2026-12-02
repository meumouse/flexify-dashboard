<?php

namespace MeuMouse\Flexify_Dashboard\Options;

defined('ABSPATH') || exit;

/**
 * Class ImageConversion
 *
 * Converts JPEG and PNG uploads to AVIF or WebP as they reach the media library, following the
 * `image_conversion_format` setting. The original is re-encoded once, right after it is stored and
 * before WordPress builds the attachment, so the sub-sizes are generated from the converted file and
 * inherit its format. GIFs are left alone: re-encoding would drop their animation.
 *
 * @since 2.1.0
 * @package MeuMouse\Flexify_Dashboard\Options
 * @author MeuMouse.com
 */
class ImageConversion {

    /**
     * Setting key.
     *
     * @since 2.1.0
     * @var string
     */
    public const SETTING = 'image_conversion_format';

    /**
     * Values the setting accepts. `off` keeps every upload as it came.
     *
     * @since 2.1.0
     * @var string[]
     */
    public const FORMATS = array( 'off', 'avif', 'webp' );

    /**
     * Largest image converted, in pixels. Decoding takes about 4 bytes a pixel, so anything bigger
     * (about 160 MB once decoded) is kept as uploaded rather than risk exhausting the memory.
     *
     * @since 2.1.0
     * @var int
     */
    public const MAX_PIXELS = 40000000;

    /**
     * Formats that are converted.
     *
     * @since 2.1.0
     * @var string[]
     */
    private const SOURCE_TYPES = array( 'image/jpeg', 'image/png' );


    /**
     * Class constructor.
     *
     * @since 2.1.0
     * @return void
     */
    public function __construct() {
        add_filter( 'wp_handle_upload', array( __CLASS__, 'convert_upload' ), 10, 2 );
        add_filter( 'wp_editor_set_quality', array( __CLASS__, 'filter_quality' ), 10, 2 );
    }


    /**
     * Format uploads are saved in: the chosen one when the server can write it, the other modern
     * format otherwise, and an empty string (keep the uploaded format) when conversion is off or the
     * server can write neither.
     *
     * @since 2.1.0
     * @return string MIME type, or '' to keep the uploaded one.
     */
    public static function output_mime(): string {
        $format = Settings::get_setting( self::SETTING, 'off' );

        if ( ! in_array( $format, array( 'avif', 'webp' ), true ) ) {
            return '';
        }

        // Asking the editors loads and probes them, and the quality filter asks on every saved size.
        static $resolved = array();

        if ( isset( $resolved[ $format ] ) ) {
            return $resolved[ $format ];
        }

        $order = 'webp' === $format
            ? array( 'image/webp', 'image/avif' )
            : array( 'image/avif', 'image/webp' );

        $resolved[ $format ] = '';

        foreach ( $order as $mime ) {
            if ( wp_image_editor_supports( array( 'mime_type' => $mime ) ) ) {
                $resolved[ $format ] = $mime;
                break;
            }
        }

        return $resolved[ $format ];
    }


    /**
     * Compression quality for a format: AVIF reaches the look of WebP at 80 with a lower number.
     *
     * @since 2.1.0
     * @param string $mime Output MIME type.
     * @return int
     */
    private static function quality_for( string $mime ): int {
        $quality = 'image/webp' === $mime ? 80 : 64;

        /**
         * Filters the quality converted images are saved at.
         *
         * @since 2.1.0
         * @param int    $quality Compression quality, 1 to 100.
         * @param string $mime Output MIME type (image/avif or image/webp).
         */
        return min( 100, max( 1, (int) apply_filters( 'Flexify_Dashboard/Image_Conversion/Quality', $quality, $mime ) ) );
    }


    /**
     * `wp_editor_set_quality` callback: the conversion quality for the converted format, so the
     * sub-sizes WordPress generates from the converted original match it. Changing the format resets
     * the editor to the default quality of the new one, which goes through this filter too.
     *
     * @since 2.1.0
     * @param int    $quality Quality WordPress chose.
     * @param string $mime MIME type being saved.
     * @return int
     */
    public static function filter_quality( $quality, $mime = '' ) {
        $output = self::output_mime();

        return '' !== $output && $mime === $output ? self::quality_for( $output ) : $quality;
    }


    /**
     * `wp_handle_upload` callback: re-encode a stored JPEG or PNG in the output format, rotated as the
     * camera recorded it and without its metadata (re-encoding drops EXIF, GPS position included).
     * Any failure keeps the upload as it came: a conversion that goes wrong must not lose the file.
     *
     * @since 2.1.0
     * @param array  $upload `{ file, url, type }` of the stored upload.
     * @param string $context `upload` or `sideload`.
     * @return array
     */
    public static function convert_upload( $upload, $context = 'upload' ) {
        if ( ! is_array( $upload ) || isset( $upload['error'] ) || empty( $upload['file'] ) ) {
            return $upload;
        }

        $path = (string) $upload['file'];
        $mime = (string) ( $upload['type'] ?? '' );

        if ( ! in_array( $mime, self::SOURCE_TYPES, true ) ) {
            return $upload;
        }

        $target = self::output_mime();

        /**
         * Filters whether an upload is converted.
         *
         * @since 2.1.0
         * @param bool   $convert Whether to convert it.
         * @param array  $upload `{ file, url, type }` of the stored upload.
         * @param string $target Output MIME type, '' when conversion is off or not supported.
         * @param string $context `upload` or `sideload`.
         */
        if ( '' === $target || ! apply_filters( 'Flexify_Dashboard/Image_Conversion/Convert', true, $upload, $target, $context ) ) {
            return $upload;
        }

        $dimensions = wp_getimagesize( $path );

        if ( ! is_array( $dimensions ) || (int) $dimensions[0] * (int) $dimensions[1] > self::MAX_PIXELS ) {
            return $upload;
        }

        require_once ABSPATH . 'wp-admin/includes/image.php';

        $editor = wp_get_image_editor( $path, array( 'mime_type' => $mime, 'output_mime_type' => $target ) );

        if ( is_wp_error( $editor ) ) {
            return $upload;
        }

        $editor->maybe_exif_rotate();
        $editor->set_quality( self::quality_for( $target ) );

        $directory = dirname( $path );
        $extension = (string) wp_get_default_extension_for_mime_type( $target );
        $filename  = wp_unique_filename( $directory, pathinfo( $path, PATHINFO_FILENAME ) . '.' . $extension );
        $saved     = $editor->save( $directory . '/' . $filename, $target );

        if ( is_wp_error( $saved ) || empty( $saved['path'] ) || ! file_exists( $saved['path'] ) ) {
            return $upload;
        }

        // A PNG of flat colors can come out larger as AVIF or WebP: keep whichever is smaller.
        if ( filesize( $saved['path'] ) >= filesize( $path ) ) {
            wp_delete_file( $saved['path'] );

            return $upload;
        }

        wp_delete_file( $path );

        return array_merge( $upload, array(
            'file' => (string) $saved['path'],
            'url'  => trailingslashit( dirname( (string) $upload['url'] ) ) . wp_basename( (string) $saved['path'] ),
            'type' => (string) ( $saved['mime-type'] ?? $target ),
        ) );
    }
}
