<?php
/**
 * Plugin Name: Vartha Bharati Magazine
 * Description: A separate magazine page with a page-turning flipbook reader: sound, zoom, search, contents, autoplay, crop and print. Upload one PDF per magazine.
 * Version: 1.7.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 * Text Domain: vb-magazine
 */

defined( 'ABSPATH' ) || exit;

// The Vartha Bharati theme carries the same code; whichever loads first wins.
if ( defined( 'VBM_VERSION' ) ) {
	return;
}

define( 'VBM_VERSION', '1.7.0' );
defined( 'VBM_DIR' ) || define( 'VBM_DIR', plugin_dir_path( __FILE__ ) );
defined( 'VBM_URL' ) || define( 'VBM_URL', plugin_dir_url( __FILE__ ) );
define( 'VBM_TYPE', 'vb_magazine' );

require VBM_DIR . 'includes/strings.php';
require VBM_DIR . 'includes/data.php';
require VBM_DIR . 'includes/front.php';
require VBM_DIR . 'includes/pages.php';
require VBM_DIR . 'includes/text.php';
if ( is_admin() ) {
	require VBM_DIR . 'includes/admin.php';
	require VBM_DIR . 'includes/upload.php';
}

// WordPress rebuilds its addresses on the next visit, from whatever is active then:
// this plugin, the theme, or neither.
$vbm_reset = function () {
	delete_option( 'rewrite_rules' );
};
register_activation_hook( __FILE__, $vbm_reset );
register_deactivation_hook( __FILE__, $vbm_reset );
