<?php
defined( 'ABSPATH' ) || exit;
$issue    = vbm_issue( get_queried_object() );
$locked   = post_password_required( get_queried_object() );
$settings = vbm_settings();
$vendor   = VBM_URL . 'assets/vendor/';
$sounds   = $settings['sound']
	? array( $settings['sound'] )
	: array( VBM_URL . 'assets/sound/page-turn-1.mp3', VBM_URL . 'assets/sound/page-turn-2.mp3', VBM_URL . 'assets/sound/page-turn-3.mp3' );
$config   = array(
	'pdf'    => $issue['pdf'],
	'pdfjs'  => $vendor . 'pdfjs/',
	'ver'    => VBM_VERSION,
	'sounds' => $sounds,
	'page'   => vbm_s( 'page' ),
);
$library  = get_post_type_archive_link( VBM_TYPE );
$button   = function ( $id, $icon, $label, $attrs = '' ) {
	printf( '<button type="button" id="%s" aria-label="%2$s" title="%2$s" %3$s>%4$s</button>', esc_attr( $id ), esc_attr( $label ), $attrs, vbm_icon( $icon ) ); // phpcs:ignore
};
vbm_page_start( vbm_embedded() ? 'vbm-reader vbm-embed' : 'vbm-reader' );
?>
<header class="top">
	<a class="logo" href="<?php echo esc_url( $library ); ?>"><img src="<?php echo esc_url( vbm_logo_url() ); ?>" alt="ವಾರ್ತಾಭಾರತಿ"></a>
	<h1><?php echo esc_html( $issue['title'] ); ?></h1>
	<label class="pick"><span class="sr"><?php echo esc_html( vbm_s( 'pick_year' ) ); ?></span>
		<select id="issue">
			<?php foreach ( vbm_issues() as $other ) : ?>
			<option value="<?php echo esc_url( $other['url'] ); ?>"<?php selected( $other['id'], $issue['id'] ); ?>><?php echo esc_html( $other['year'] ); ?></option>
			<?php endforeach; ?>
		</select>
	</label>
	<a class="icon" href="<?php echo esc_url( $library ); ?>" aria-label="<?php echo esc_attr( vbm_s( 'all' ) ); ?>" title="<?php echo esc_attr( vbm_s( 'all' ) ); ?>"><?php echo vbm_icon( 'close' ); // phpcs:ignore ?></a>
</header>
<?php if ( $locked ) : ?>
<main class="message"><?php echo get_the_password_form(); // phpcs:ignore ?></main>
<?php elseif ( ! $issue['pdf'] ) : ?>
<main class="message"><p><?php echo esc_html( vbm_s( 'empty' ) ); ?></p></main>
<?php else : ?>
<main id="stage" class="is-loading">
	<?php $button( 'prev', 'prev', vbm_s( 'prev' ), 'class="side"' ); ?>
	<div id="desk">
		<div id="wait" role="status">
			<?php echo vbm_cover( $issue, 'large', array( 'alt' => '', 'loading' => 'eager' ) ); // phpcs:ignore ?>
			<p><?php echo esc_html( vbm_s( 'loading' ) ); ?> <b id="percent"></b></p>
			<i><b id="bar"></b></i>
		</div>
	</div>
	<?php $button( 'next', 'next', vbm_s( 'next' ), 'class="side"' ); ?>
	<div id="fail" class="message" role="alert" hidden>
		<p><?php echo esc_html( vbm_s( 'error' ) ); ?></p>
		<button type="button" id="retry" class="btn"><?php echo esc_html( vbm_s( 'retry' ) ); ?></button>
	</div>
	<div id="zoom" tabindex="0" hidden></div>
</main>
<div id="tools" class="tools" hidden>
	<label class="seek"><span class="sr"><?php echo esc_html( vbm_s( 'page' ) ); ?></span><input type="range" id="seek" min="1" value="1"></label>
	<output id="count" for="seek"></output>
	<div class="set">
		<?php
		$button( 'thumbs', 'grid', vbm_s( 'pages' ), 'aria-haspopup="dialog"' );
		$button( 'zoomout', 'minus', vbm_s( 'zoom_out' ), 'disabled' );
		$button( 'zoomin', 'plus', vbm_s( 'zoom_in' ) );
		$button( 'sound', 'sound', vbm_s( 'sound' ), 'aria-pressed="true"' );
		$button( 'full', 'full', vbm_s( 'fullscreen' ) );
		if ( $settings['download'] ) :
			?>
		<a href="<?php echo esc_url( $issue['pdf'] ); ?>" download aria-label="<?php echo esc_attr( vbm_s( 'download' ) ); ?>" title="<?php echo esc_attr( vbm_s( 'download' ) ); ?>"><?php echo vbm_icon( 'down' ); // phpcs:ignore ?></a>
		<?php endif; ?>
		<a id="bigger" href="<?php echo esc_url( $issue['url'] ); ?>" target="_top"<?php echo vbm_embedded() ? '' : ' hidden'; ?>><?php echo vbm_icon( 'full' ) . '<span>' . esc_html( vbm_s( 'bigger' ) ) . '</span>'; // phpcs:ignore ?></a>
	</div>
</div>
<dialog id="sheet" aria-label="<?php echo esc_attr( vbm_s( 'pages' ) ); ?>">
	<header><h2><?php echo esc_html( vbm_s( 'pages' ) ); ?></h2><?php $button( 'unsheet', 'close', vbm_s( 'close' ) ); ?></header>
	<div id="grid"></div>
</dialog>
<script>window.VBM = <?php echo wp_json_encode( $config ); ?>;</script>
<script src="<?php echo esc_url( $vendor . 'page-flip.browser.js?ver=' . VBM_VERSION ); ?>"></script>
<script type="module" src="<?php echo esc_url( VBM_URL . 'assets/js/reader.js?ver=' . VBM_VERSION ); ?>"></script>
<?php endif; ?>
<?php
if ( $locked || ! $issue['pdf'] ) {
	echo '<script>document.getElementById("issue").onchange=function(){location.href=this.value}</script>';
}
vbm_page_end();
