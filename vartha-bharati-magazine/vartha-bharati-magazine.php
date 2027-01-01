<?php
/**
 * Plugin Name: Vartha Bharati Magazine
 * Description: A separate magazine page with a year picker and a page-turning flipbook reader with sound. Upload one PDF per magazine.
 * Version: 1.0.0
 * Requires at least: 6.0
 * Requires PHP: 7.4
 * License: GPL-2.0-or-later
 * Text Domain: vb-magazine
 */

defined( 'ABSPATH' ) || exit;

define( 'VBM_VERSION', '1.0.0' );
define( 'VBM_DIR', plugin_dir_path( __FILE__ ) );
define( 'VBM_URL', plugin_dir_url( __FILE__ ) );
define( 'VBM_TYPE', 'vb_magazine' );

require VBM_DIR . 'includes/strings.php';
require VBM_DIR . 'includes/data.php';
require VBM_DIR . 'includes/front.php';
if ( is_admin() ) {
	require VBM_DIR . 'includes/admin.php';
}

register_activation_hook(
	__FILE__,
	function () {
		vbm_register_type();
		flush_rewrite_rules();
	}
);
register_deactivation_hook(
	__FILE__,
	function () {
		unregister_post_type( VBM_TYPE );
		flush_rewrite_rules();
	}
);
