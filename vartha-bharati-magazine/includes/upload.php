<?php
/**
 * Receives a PDF in small pieces, so the hosting's upload limit does not apply to the whole file.
 */

defined( 'ABSPATH' ) || exit;

/** Largest piece to send: safely under the hosting's limit, 4 MB at most. */
function vbm_piece_size() {
	return (int) max( 262144, min( 4 * MB_IN_BYTES, wp_max_upload_size() * 0.8 ) );
}

function vbm_parts_dir() {
	$uploads = wp_upload_dir();
	$dir     = $uploads['basedir'] . '/vbm-parts';
	if ( ! is_dir( $dir ) ) {
		wp_mkdir_p( $dir );
		file_put_contents( $dir . '/index.html', '' ); // phpcs:ignore
	}
	return $dir;
}

add_action(
	'wp_ajax_vbm_piece',
	function () {
		check_ajax_referer( 'vbm_piece', 'nonce' );
		if ( ! current_user_can( 'upload_files' ) ) {
			wp_send_json_error( 'You are not allowed to upload files.', 403 );
		}
		$id     = isset( $_POST['id'] ) ? sanitize_key( $_POST['id'] ) : '';
		$offset = isset( $_POST['offset'] ) ? (int) $_POST['offset'] : -1;
		$total  = isset( $_POST['total'] ) ? (int) $_POST['total'] : 0;
		if ( ! $id || $offset < 0 || $total < 1 || empty( $_FILES['piece']['tmp_name'] ) || ! is_uploaded_file( $_FILES['piece']['tmp_name'] ) ) { // phpcs:ignore
			wp_send_json_error( 'The server did not receive this part of the file.', 400 );
		}
		$dir  = vbm_parts_dir();
		$part = $dir . '/' . wp_hash( get_current_user_id() . '|' . $id ) . '.part';

		if ( 0 === $offset ) {
			// Clear out uploads that were abandoned more than a day ago.
			foreach ( (array) glob( $dir . '/*.part' ) as $old ) {
				if ( filemtime( $old ) < time() - DAY_IN_SECONDS ) {
					wp_delete_file( $old );
				}
			}
		}

		$out = fopen( $part, 'cb' ); // phpcs:ignore
		if ( ! $out || ! flock( $out, LOCK_EX ) ) {
			wp_send_json_error( 'The server could not save the file. Its disk may be full.', 500 );
		}
		$size = fstat( $out )['size'];
		if ( $offset > $size ) {
			// A piece is missing: tell the browser where to carry on from.
			wp_send_json_success( array( 'next' => $size ) );
		}
		// Writing at the offset makes a repeated piece harmless.
		fseek( $out, $offset );
		$in      = fopen( $_FILES['piece']['tmp_name'], 'rb' ); // phpcs:ignore
		$written = stream_copy_to_stream( $in, $out );
		fclose( $in ); // phpcs:ignore
		$ok = fflush( $out ) && filesize( $_FILES['piece']['tmp_name'] ) === $written; // phpcs:ignore
		fclose( $out ); // phpcs:ignore
		if ( ! $ok ) {
			wp_send_json_error( 'The server could not save the file. Its disk may be full.', 500 );
		}
		$next = $offset + $written;
		if ( $next < $total ) {
			wp_send_json_success( array( 'next' => $next ) );
		}

		clearstatcache();
		if ( filesize( $part ) !== $total || false === strpos( (string) file_get_contents( $part, false, null, 0, 1024 ), '%PDF-' ) ) { // phpcs:ignore
			wp_delete_file( $part );
			wp_send_json_error( 'This file is not a working PDF.', 400 );
		}

		$uploads = wp_upload_dir();
		$base    = sanitize_file_name( pathinfo( isset( $_POST['name'] ) ? wp_unslash( $_POST['name'] ) : '', PATHINFO_FILENAME ) ); // phpcs:ignore
		$name    = wp_unique_filename( $uploads['path'], ( $base ? $base : 'magazine' ) . '.pdf' );
		$file    = $uploads['path'] . '/' . $name;
		if ( ! rename( $part, $file ) ) { // phpcs:ignore
			wp_send_json_error( 'The server could not save the file.', 500 );
		}
		chmod( $file, 0644 & ~umask() ); // phpcs:ignore
		$attachment = wp_insert_attachment(
			array(
				'post_mime_type' => 'application/pdf',
				'post_title'     => preg_replace( '/\.pdf$/', '', $name ),
				'post_status'    => 'inherit',
				'guid'           => $uploads['url'] . '/' . $name,
			),
			$file,
			0,
			true
		);
		if ( is_wp_error( $attachment ) ) {
			wp_send_json_error( $attachment->get_error_message(), 500 );
		}
		wp_send_json_success(
			array(
				'next'     => $total,
				'id'       => $attachment,
				'filename' => $name,
			)
		);
	}
);
