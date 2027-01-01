<?php
/**
 * Loads the magazine and styles ordinary pages to match.
 * The magazine folder is the vartha-bharati-magazine plugin, copied in by build.sh.
 */

defined( 'ABSPATH' ) || exit;

define( 'VBM_THEME', true );

if ( ! defined( 'VBM_VERSION' ) ) {
	define( 'VBM_DIR', get_template_directory() . '/magazine/' );
	define( 'VBM_URL', get_template_directory_uri() . '/magazine/' );
	require VBM_DIR . 'vartha-bharati-magazine.php';
}

add_action(
	'after_setup_theme',
	function () {
		add_theme_support( 'title-tag' );
		add_theme_support( 'post-thumbnails' );
		add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
		add_theme_support( 'responsive-embeds' );
		register_nav_menus( array( 'vbm' => 'Header menu' ) );
	}
);

add_action(
	'wp_enqueue_scripts',
	function () {
		if ( ! vbm_view() ) {
			wp_enqueue_style( 'vbm', VBM_URL . 'assets/css/magazine.css', array(), VBM_VERSION );
			wp_enqueue_style( 'vbm-theme', get_stylesheet_uri(), array( 'vbm' ), VBM_VERSION );
		}
	}
);

// Magazine addresses work as soon as the theme is switched on.
add_action(
	'after_switch_theme',
	function () {
		if ( ! get_option( 'permalink_structure' ) ) {
			global $wp_rewrite;
			$wp_rewrite->set_permalink_structure( '/%postname%/' );
		}
		delete_option( 'rewrite_rules' );
	}
);
