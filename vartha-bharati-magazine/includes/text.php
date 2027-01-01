<?php
/**
 * The text of each PDF page, for the search, and the table of contents.
 * The editor's computer reads the text from the PDF and sends it here in parts.
 */

defined( 'ABSPATH' ) || exit;

/** What is stored for a PDF: key, parts, total, ready. */
function vbm_text_info( $pdf ) {
	$info = get_post_meta( $pdf, '_vbm_text', true );
	return is_array( $info ) && isset( $info['key'], $info['parts'], $info['total'] ) && preg_match( '/^[a-z0-9]{12}$/', $info['key'] ) ? $info : null;
}

function vbm_text_folder( $pdf, $key, $root = 'basedir' ) {
	$uploads = wp_upload_dir();
	return $uploads[ $root ] . '/vbm-text/' . (int) $pdf . '-' . $key;
}

/** Addresses of the parts, in order; empty while there is no text. */
function vbm_text_ready( $pdf ) {
	$info = vbm_text_info( $pdf );
	if ( ! $info ) {
		return array();
	}
	$base = set_url_scheme( vbm_text_folder( $pdf, $info['key'], 'baseurl' ) );
	return array_map(
		function ( $n ) use ( $base ) {
			return "$base/$n.json";
		},
		range( 0, $info['parts'] - 1 )
	);
}

function vbm_text_delete( $pdf, $key = '' ) {
	if ( ! $key ) {
		$info = vbm_text_info( $pdf );
		if ( ! $info ) {
			return;
		}
		$key = $info['key'];
		delete_post_meta( $pdf, '_vbm_text' );
	}
	$dir = vbm_text_folder( $pdf, $key );
	foreach ( (array) glob( $dir . '/*.json' ) as $file ) {
		wp_delete_file( $file );
	}
	@rmdir( $dir ); // phpcs:ignore
}
add_action(
	'delete_attachment',
	function ( $pdf ) {
		vbm_text_delete( $pdf );
	}
);

/** One part: a JSON list with the text of some pages. The last part puts the new text in place of the old. */
add_action(
	'wp_ajax_vbm_text_put',
	function () {
		$pdf   = vbm_pages_request();
		$key   = isset( $_POST['key'] ) ? sanitize_key( $_POST['key'] ) : ''; // phpcs:ignore
		$n     = isset( $_POST['n'] ) ? absint( $_POST['n'] ) : 0; // phpcs:ignore
		$parts = isset( $_POST['parts'] ) ? absint( $_POST['parts'] ) : 0; // phpcs:ignore
		$total = isset( $_POST['total'] ) ? absint( $_POST['total'] ) : 0; // phpcs:ignore
		$file  = isset( $_FILES['text']['tmp_name'] ) ? $_FILES['text']['tmp_name'] : ''; // phpcs:ignore
		if ( ! preg_match( '/^[a-z0-9]{12}$/', $key ) || ! $parts || $parts > 500 || $n >= $parts || ! $total || ! is_string( $file ) || ! is_uploaded_file( $file ) ) {
			wp_send_json_error( 'The server did not receive the text.', 400 );
		}
		$pages = json_decode( file_get_contents( $file ), true ); // phpcs:ignore
		if ( ! is_array( $pages ) || array_filter( $pages, function ( $page ) { return ! is_string( $page ); } ) ) { // phpcs:ignore
			wp_send_json_error( 'The text was damaged on the way.', 400 );
		}
		$dir  = vbm_text_folder( $pdf, $key );
		$json = wp_json_encode( array_values( $pages ), JSON_UNESCAPED_UNICODE );
		if ( ! wp_mkdir_p( $dir ) || strlen( $json ) !== file_put_contents( "$dir/$n.json", $json ) ) { // phpcs:ignore
			wp_send_json_error( 'The server could not save the text. The hosting space is probably full.', 507 );
		}
		if ( $n === $parts - 1 ) {
			for ( $i = 0; $i < $parts; $i++ ) {
				if ( ! is_file( "$dir/$i.json" ) ) {
					wp_send_json_error( 'Some of the text did not arrive.', 400 );
				}
			}
			$old = vbm_text_info( $pdf );
			update_post_meta( $pdf, '_vbm_text', compact( 'key', 'parts', 'total' ) );
			if ( $old && $old['key'] !== $key ) {
				vbm_text_delete( $pdf, $old['key'] );
			}
			vbm_pages_changed( $pdf );
		}
		wp_send_json_success();
	}
);

/** The table of contents as typed: one line each, "14 Title | Writer". */
function vbm_contents( $id ) {
	$list = array();
	foreach ( preg_split( '/\R/u', (string) get_post_meta( $id, '_vbm_contents', true ) ) as $line ) {
		if ( preg_match( '/^\s*(\d{1,4})[\s.,:)\-–]+(.+)$/u', $line, $m ) ) {
			$parts  = array_map( 'trim', explode( '|', $m[2], 2 ) );
			$list[] = array( (int) $m[1], $parts[0], isset( $parts[1] ) ? $parts[1] : '' );
		}
	}
	usort(
		$list,
		function ( $a, $b ) {
			return $a[0] <=> $b[0];
		}
	);
	return $list;
}
