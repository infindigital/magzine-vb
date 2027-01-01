<?php
/**
 * Ready-made page pictures. The editor's computer draws every page of a PDF once and sends the pictures here,
 * so that readers' phones only have to show them.
 */

defined( 'ABSPATH' ) || exit;

/** What is stored for a PDF: key, ext, total, ratio, ready. */
function vbm_pages_info( $pdf ) {
	$info = get_post_meta( $pdf, '_vbm_pages', true );
	return is_array( $info ) && isset( $info['key'], $info['ext'], $info['total'], $info['ratio'] ) ? $info : null;
}

function vbm_pages_folder( $pdf, $info, $root = 'basedir' ) {
	$uploads = wp_upload_dir();
	return $uploads[ $root ] . '/vbm-pages/' . (int) $pdf . '-' . $info['key'];
}

/** For the reader; null until every page is there. */
function vbm_pages_ready( $pdf ) {
	$info = vbm_pages_info( $pdf );
	if ( ! $info || empty( $info['ready'] ) ) {
		return null;
	}
	return array(
		'base'  => set_url_scheme( vbm_pages_folder( $pdf, $info, 'baseurl' ) ) . '/',
		'ext'   => $info['ext'],
		'total' => (int) $info['total'],
		'ratio' => (float) $info['ratio'],
	);
}

/** Page numbers that still have to be sent. */
function vbm_pages_missing( $pdf, $info ) {
	$dir  = vbm_pages_folder( $pdf, $info );
	$have = is_dir( $dir ) ? array_flip( scandir( $dir ) ) : array();
	$left = array();
	for ( $n = 1; $n <= $info['total']; $n++ ) {
		if ( ! isset( $have[ "p$n.{$info['ext']}" ], $have[ "t$n.{$info['ext']}" ] ) ) {
			$left[] = $n;
		}
	}
	return $left;
}

function vbm_pages_request() {
	check_ajax_referer( 'vbm_piece', 'nonce' );
	$pdf = isset( $_POST['pdf'] ) ? absint( $_POST['pdf'] ) : 0;
	if ( ! current_user_can( 'upload_files' ) || ! $pdf || 'application/pdf' !== get_post_mime_type( $pdf ) || ! current_user_can( 'edit_post', $pdf ) ) {
		wp_send_json_error( 'You are not allowed to change this magazine.', 403 );
	}
	return $pdf;
}

/** Start, or carry on where an earlier attempt stopped. */
add_action(
	'wp_ajax_vbm_pages_start',
	function () {
		$pdf   = vbm_pages_request();
		$total = isset( $_POST['total'] ) ? absint( $_POST['total'] ) : 0; // phpcs:ignore
		$ratio = isset( $_POST['ratio'] ) ? (float) $_POST['ratio'] : 0; // phpcs:ignore
		$ext   = isset( $_POST['ext'] ) && 'webp' === $_POST['ext'] ? 'webp' : 'jpg'; // phpcs:ignore
		if ( $total < 1 || $total > 5000 || $ratio < 0.1 || $ratio > 10 ) {
			wp_send_json_error( 'The PDF could not be read.', 400 );
		}
		$info = vbm_pages_info( $pdf );
		if ( ! $info || $info['ext'] !== $ext || (int) $info['total'] !== $total ) {
			if ( $info ) {
				vbm_pages_delete( $pdf );
			}
			$info = array(
				'key'   => strtolower( wp_generate_password( 12, false ) ),
				'ext'   => $ext,
				'total' => $total,
				'ratio' => $ratio,
				'ready' => false,
			);
			update_post_meta( $pdf, '_vbm_pages', $info );
		}
		if ( ! wp_mkdir_p( vbm_pages_folder( $pdf, $info ) ) ) {
			wp_send_json_error( 'WordPress is not allowed to save files in the uploads folder. Ask your hosting to make it writable.', 507 );
		}
		wp_send_json_success( array( 'missing' => vbm_pages_missing( $pdf, $info ) ) );
	}
);

/** A few pages at a time: files p12 (page) and t12 (small picture). */
add_action(
	'wp_ajax_vbm_pages_put',
	function () {
		$pdf  = vbm_pages_request();
		$info = vbm_pages_info( $pdf );
		if ( ! $info || ! $_FILES ) { // phpcs:ignore
			wp_send_json_error( 'The server did not receive the pages.', 400 );
		}
		$dir  = vbm_pages_folder( $pdf, $info );
		$mime = 'webp' === $info['ext'] ? 'image/webp' : 'image/jpeg';
		foreach ( $_FILES as $name => $file ) { // phpcs:ignore
			if ( ! preg_match( '/^[pt]([1-9]\d{0,3})$/', $name, $m ) || $m[1] > $info['total'] || ! is_string( $file['tmp_name'] ) || ! is_uploaded_file( $file['tmp_name'] ) ) {
				wp_send_json_error( 'The server did not receive the pages.', 400 );
			}
			$size = @getimagesize( $file['tmp_name'] ); // phpcs:ignore
			if ( ! $size || $mime !== $size['mime'] ) {
				wp_send_json_error( 'A page picture was damaged on the way.', 400 );
			}
			$to = "$dir/$name.{$info['ext']}";
			if ( ! move_uploaded_file( $file['tmp_name'], $to ) || filesize( $to ) !== $file['size'] ) { // phpcs:ignore
				wp_delete_file( $to );
				wp_send_json_error( 'The server could not save the pages. The hosting space is probably full.', 507 );
			}
			chmod( $to, 0644 & ~umask() ); // phpcs:ignore
		}
		wp_send_json_success();
	}
);

add_action(
	'wp_ajax_vbm_pages_done',
	function () {
		$pdf     = vbm_pages_request();
		$info    = vbm_pages_info( $pdf );
		$missing = $info ? vbm_pages_missing( $pdf, $info ) : array( 0 );
		if ( ! $missing ) {
			$info['ready'] = true;
			update_post_meta( $pdf, '_vbm_pages', $info );
			vbm_pages_changed( $pdf );
		}
		wp_send_json_success( array( 'missing' => $missing ) );
	}
);

/** Let page caches such as LiteSpeed drop the old page. */
function vbm_pages_changed( $pdf ) {
	foreach ( get_posts( array( 'post_type' => VBM_TYPE, 'post_status' => 'any', 'numberposts' => -1, 'meta_key' => '_vbm_pdf', 'meta_value' => $pdf ) ) as $post ) { // phpcs:ignore
		clean_post_cache( $post );
		do_action( 'litespeed_purge_post', $post->ID );
	}
}

/** Remove the pictures of one PDF. */
function vbm_pages_delete( $pdf ) {
	$info = vbm_pages_info( $pdf );
	if ( ! $info || ! preg_match( '/^[a-z0-9]{12}$/', $info['key'] ) ) {
		return;
	}
	$dir = vbm_pages_folder( $pdf, $info );
	foreach ( (array) glob( $dir . '/[pt]*.' . ( 'webp' === $info['ext'] ? 'webp' : 'jpg' ) ) as $file ) {
		wp_delete_file( $file );
	}
	@rmdir( $dir ); // phpcs:ignore
	delete_post_meta( $pdf, '_vbm_pages' );
}
add_action( 'delete_attachment', 'vbm_pages_delete' );
