<?php
/**
 * Serves the magazine page and the reader with their own layout instead of the theme's.
 */

defined( 'ABSPATH' ) || exit;

/** Which of our pages is being viewed: 'library', 'reader' or ''. */
function vbm_view() {
	if ( is_singular( VBM_TYPE ) ) {
		return 'reader';
	}
	if ( is_post_type_archive( VBM_TYPE ) && ! is_feed() ) {
		return 'library';
	}
	return is_front_page() && vbm_settings()['front'] ? 'library' : '';
}

add_filter(
	'template_include',
	function ( $template ) {
		$view = vbm_view();
		return $view ? VBM_DIR . "templates/$view.php" : $template;
	},
	99
);

/**
 * A new magazine should appear at once. Without this, Cloudflare and browsers may keep showing
 * an old copy of the page for hours. Pictures, scripts and PDFs are still cached.
 */
add_action(
	'template_redirect',
	function () {
		if ( ! headers_sent() && ( vbm_view() || is_front_page() ) && ! is_user_logged_in() ) {
			header( 'Cache-Control: no-cache, must-revalidate, max-age=0' );
			header( 'CDN-Cache-Control: max-age=60' );
		}
	}
);

/** Keep the theme's styles and scripts off these pages so nothing can break the layout. */
add_action(
	'wp_enqueue_scripts',
	function () {
		$view = vbm_view();
		if ( ! $view ) {
			return;
		}
		$theme_urls = array( get_template_directory_uri(), get_stylesheet_directory_uri() );
		foreach ( array( wp_styles(), wp_scripts() ) as $assets ) {
			foreach ( $assets->queue as $handle ) {
				$src = isset( $assets->registered[ $handle ] ) ? (string) $assets->registered[ $handle ]->src : '';
				foreach ( $theme_urls as $url ) {
					if ( $src && 0 === strpos( $src, $url ) ) {
						$assets->dequeue( $handle );
					}
				}
			}
		}
		foreach ( array( 'global-styles', 'classic-theme-styles', 'wp-block-library' ) as $handle ) {
			wp_dequeue_style( $handle );
		}
		wp_enqueue_style( 'vbm', VBM_URL . 'assets/css/magazine.css', array(), VBM_VERSION );
		if ( 'library' === $view ) {
		}
	},
	999
);

/** A cover picture when the link is shared, unless an SEO plugin already does this. */
add_action(
	'wp_head',
	function () {
		if ( ! vbm_view() || defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || defined( 'AIOSEO_VERSION' ) ) {
			return;
		}
		if ( 'reader' === vbm_view() ) {
			$issue = vbm_issue( get_queried_object() );
		} else {
			$issues = vbm_issues();
			$issue  = $issues ? array_merge( $issues[0], array( 'title' => vbm_s( 'heading' ) ) ) : null;
		}
		if ( $issue && $issue['cover'] ) {
			printf(
				'<meta property="og:title" content="%s"><meta property="og:image" content="%s">' . "\n",
				esc_attr( $issue['title'] ),
				esc_url( wp_get_attachment_image_url( $issue['cover'], 'large' ) )
			);
		}
	}
);

/** Shared <head> and opening <body>. */
function vbm_page_start( $class ) {
	?><!DOCTYPE html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="preload" href="<?php echo esc_url( VBM_URL . 'assets/fonts/anek-kannada-kannada-wght-normal.woff2' ); ?>" as="font" type="font/woff2" crossorigin>
	<?php
	if ( ! current_theme_supports( 'title-tag' ) ) {
		echo '<title>' . esc_html( wp_get_document_title() ) . '</title>';
	}
	wp_head();
	// The reader's own files: at once in the reader, in spare time on the magazine page.
	$early = is_singular( VBM_TYPE ) ? 'modulepreload' : 'prefetch';
	if ( vbm_view() ) {
		foreach ( array( 'pdf.min.js', 'pdf.worker.min.js' ) as $file ) {
			printf( '<link rel="%s" href="%s">' . "\n", esc_attr( $early ), esc_url( VBM_URL . 'assets/vendor/pdfjs/' . $file . '?ver=' . VBM_VERSION ) );
		}
	}
	?>
</head>
<body <?php body_class( 'vbm ' . $class ); ?>>
	<?php
	wp_body_open();
}

/** Header with the logo, the optional menu and the link to the main website. */
function vbm_top() {
	$settings = vbm_settings();
	$library  = $settings['front'] ? home_url( '/' ) : get_post_type_archive_link( VBM_TYPE );
	?>
<header class="top">
	<a class="logo" href="<?php echo esc_url( $library ); ?>"><?php echo vbm_logo(); // phpcs:ignore ?></a>
	<nav class="links">
		<?php
		if ( has_nav_menu( 'vbm' ) ) {
			wp_nav_menu( array( 'theme_location' => 'vbm', 'container' => false, 'depth' => 1 ) );
		}
		// No link when the "main website" is this very page.
		if ( ! $settings['front'] || untrailingslashit( $settings['home'] ) !== untrailingslashit( home_url() ) ) :
			?>
		<a href="<?php echo esc_url( $settings['home'] ); ?>"><?php echo esc_html( vbm_s( 'home' ) ); ?></a>
		<?php endif; ?>
	</nav>
</header>
	<?php
}

function vbm_foot() {
	echo '<footer class="foot">© ' . esc_html( vbm_name() ) . '</footer>';
}

function vbm_page_end() {
	wp_footer();
	echo '</body></html>';
}

function vbm_cover( $issue, $size, $attrs = array() ) {
	if ( $issue['cover'] ) {
		return wp_get_attachment_image( $issue['cover'], $size, false, $attrs + array( 'alt' => $issue['title'] ) );
	}
	return '<span class="vbm-nocover">' . esc_html( $issue['title'] ) . '</span>';
}

function vbm_icon( $name ) {
	$paths = array(
		'prev'  => '<path d="M15 5l-7 7 7 7"/>',
		'next'  => '<path d="M9 5l7 7-7 7"/>',
		'grid'  => '<path d="M4 4h6.5v7H4zM13.5 4H20v7h-6.5zM4 14h6.5v6H4zM13.5 14H20v6h-6.5z"/>',
		'plus'  => '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>',
		'minus' => '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>',
		'sound' => '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="on" d="M15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/>',
		'full'  => '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
		'crop'  => '<path d="M7 2.5V17h14.5M2.5 7H17v14.5"/>',
		'list'  => '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
		'find'  => '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
		'play'  => '<path class="off" d="M7.5 5v14l11-7z"/><path class="on" d="M8.5 5.5v13M15.5 5.5v13"/>',
		'print' => '<path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z"/>',
		'more'  => '<path d="M12 5.5h.01M12 12h.01M12 18.5h.01" stroke-width="3"/>',
		'down'  => '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
		'close' => '<path d="M6 6l12 12M18 6L6 18"/>',
	);
	return '<svg viewBox="0 0 24 24" aria-hidden="true">' . $paths[ $name ] . '</svg>';
}
