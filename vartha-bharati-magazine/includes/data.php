<?php
/**
 * The magazine content type, its stored fields and the plugin settings.
 */

defined( 'ABSPATH' ) || exit;

function vbm_register_type() {
	register_post_type(
		VBM_TYPE,
		array(
			'labels'       => array(
				'name'               => 'Magazines',
				'singular_name'      => 'Magazine',
				'add_new'            => 'Add magazine',
				'add_new_item'       => 'Add magazine',
				'new_item'           => 'New magazine',
				'edit_item'          => 'Edit magazine',
				'view_item'          => 'Open magazine',
				'view_items'         => 'Open magazine page',
				'all_items'          => 'All magazines',
				'search_items'       => 'Search magazines',
				'not_found'          => 'No magazines yet. Add your first one.',
				'not_found_in_trash' => 'No magazines in the trash.',
			),
			'public'       => true,
			'has_archive'  => 'magazine',
			'rewrite'      => array(
				'slug'       => 'magazine',
				'with_front' => false,
			),
			'menu_icon'    => 'dashicons-book-alt',
			'supports'     => array( 'title' ),
			'show_in_rest' => false,
		)
	);
}
add_action( 'init', 'vbm_register_type' );

function vbm_settings() {
	return wp_parse_args(
		get_option( 'vbm_settings', array() ),
		array(
			'name'     => '',
			'logo'     => '',
			'sound'    => '',
			'home'     => home_url( '/' ),
			'download' => 1,
			'print'    => 1,
			'seconds'  => 5,
			'front'    => defined( 'VBM_THEME' ) ? 1 : 0,
		)
	);
}

/** The publication's name. */
function vbm_name() {
	$settings = vbm_settings();
	return $settings['name'] ? $settings['name'] : 'ವಾರ್ತಾಭಾರತಿ';
}

/** The logo picture, or the name in letters when another publication has not chosen a logo yet. */
function vbm_logo() {
	$settings = vbm_settings();
	return $settings['name'] && ! $settings['logo']
		? '<b>' . esc_html( $settings['name'] ) . '</b>'
		: '<img src="' . esc_url( vbm_logo_url() ) . '" alt="' . esc_attr( vbm_name() ) . '">';
}

function vbm_logo_url() {
	$settings = vbm_settings();
	return $settings['logo'] ? $settings['logo'] : VBM_URL . 'assets/img/logo.png';
}

/** Readers see "24th Year Annual Issue" in Kannada. Any other name is shown as typed. */
function vbm_title( $title ) {
	return preg_match( '/^\s*(\d+)\s*(?:st|nd|rd|th)\s+(?:year\s+)?annual\s+(?:special\s+)?issue\s*$/i', $title, $m )
		? str_replace( '{number}', $m[1], vbm_s( 'annual' ) )
		: $title;
}

/** One magazine as the templates need it. */
function vbm_issue( $post ) {
	$id  = $post->ID;
	$pdf = wp_get_attachment_url( (int) get_post_meta( $id, '_vbm_pdf', true ) );
	return array(
		'id'    => $id,
		'title' => vbm_title( get_the_title( $post ) ),
		'year'  => (int) get_post_meta( $id, '_vbm_year', true ),
		'url'   => get_permalink( $post ),
		'pdf'   => $pdf ? set_url_scheme( $pdf ) : '',
		'cover' => (int) get_post_thumbnail_id( $id ),
	);
}

/** Published magazines that have a PDF, newest year first. The year only sets the order; readers never see it. */
function vbm_issues() {
	$posts  = get_posts(
		array(
			'post_type'   => VBM_TYPE,
			'numberposts' => -1,
			'meta_key'    => '_vbm_pdf',
			'orderby'     => 'date',
			'order'       => 'DESC',
		)
	);
	$issues = array_filter(
		array_map( 'vbm_issue', $posts ),
		function ( $issue ) {
			return $issue['pdf'];
		}
	);
	// usort is stable only from PHP 8, so break ties on id.
	usort(
		$issues,
		function ( $a, $b ) {
			return array( $b['year'], $b['id'] ) <=> array( $a['year'], $a['id'] );
		}
	);
	return $issues;
}
