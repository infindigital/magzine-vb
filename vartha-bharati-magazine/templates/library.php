<?php
defined( 'ABSPATH' ) || exit;
$issues = vbm_issues();
$first  = $issues ? $issues[0] : null;
$years  = array();
foreach ( $issues as $issue ) {
	// Newest magazine of each year leads; any others that year are on the shelf below.
	if ( ! isset( $years[ $issue['year'] ] ) ) {
		$years[ $issue['year'] ] = $issue;
	}
}
vbm_page_start( 'vbm-library' );
?>
<header class="top">
	<a class="logo" href="<?php echo esc_url( get_post_type_archive_link( VBM_TYPE ) ); ?>"><img src="<?php echo esc_url( vbm_logo_url() ); ?>" alt="ವಾರ್ತಾಭಾರತಿ"></a>
	<a class="home" href="<?php echo esc_url( vbm_settings()['home'] ); ?>"><?php echo esc_html( vbm_s( 'home' ) ); ?></a>
</header>
<main>
<section class="hero">
	<?php if ( $first ) : ?>
	<div class="hero-in">
		<div class="hero-text" aria-live="polite">
			<h1><?php echo esc_html( vbm_s( 'heading' ) ); ?></h1>
			<p class="hero-year" data-hero="year"><?php echo esc_html( $first['year'] ); ?></p>
			<p class="hero-title" data-hero="title"><?php echo esc_html( $first['title'] ); ?></p>
			<a class="btn" data-hero="link" href="<?php echo esc_url( $first['url'] ); ?>"><?php echo esc_html( vbm_s( 'read' ) ); ?></a>
		</div>
		<a class="book" data-hero="link" href="<?php echo esc_url( $first['url'] ); ?>" tabindex="-1" aria-hidden="true">
			<span class="book-in" data-hero="cover"><?php echo vbm_cover( $first, 'large', array( 'loading' => 'eager', 'fetchpriority' => 'high' ) ); // phpcs:ignore ?></span>
		</a>
	</div>
		<?php if ( count( $years ) > 1 ) : ?>
	<nav class="years" aria-label="<?php echo esc_attr( vbm_s( 'pick_year' ) ); ?>">
		<h2><?php echo esc_html( vbm_s( 'pick_year' ) ); ?></h2>
		<div class="rail">
			<?php foreach ( $years as $year => $issue ) : ?>
			<a href="<?php echo esc_url( $issue['url'] ); ?>" data-title="<?php echo esc_attr( $issue['title'] ); ?>" data-cover="<?php echo esc_url( (string) wp_get_attachment_image_url( $issue['cover'], 'large' ) ); ?>"<?php echo $issue === $first ? ' aria-current="true"' : ''; ?>><?php echo esc_html( $year ); ?></a>
			<?php endforeach; ?>
		</div>
	</nav>
		<?php endif; ?>
	<?php else : ?>
	<div class="hero-in"><div class="hero-text"><h1><?php echo esc_html( vbm_s( 'heading' ) ); ?></h1><p class="hero-title"><?php echo esc_html( vbm_s( 'empty' ) ); ?></p></div></div>
	<?php endif; ?>
</section>
<?php if ( count( $issues ) > 1 ) : ?>
<section class="shelf">
	<h2><?php echo esc_html( vbm_s( 'all' ) ); ?></h2>
	<ul>
		<?php foreach ( $issues as $issue ) : ?>
		<li><a href="<?php echo esc_url( $issue['url'] ); ?>">
			<span class="cover"><?php echo vbm_cover( $issue, 'medium_large', array( 'alt' => '', 'sizes' => '(max-width: 600px) 44vw, 260px' ) ); // phpcs:ignore ?></span>
			<strong><?php echo esc_html( $issue['year'] ); ?></strong>
			<span><?php echo esc_html( $issue['title'] ); ?></span>
		</a></li>
		<?php endforeach; ?>
	</ul>
</section>
<?php endif; ?>
</main>
<footer class="foot">© <?php echo esc_html( wp_date( 'Y' ) ); ?> ವಾರ್ತಾಭಾರತಿ</footer>
<?php
vbm_page_end();
