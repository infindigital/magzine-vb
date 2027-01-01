<?php
defined( 'ABSPATH' ) || exit;
$issues = vbm_issues();
$first  = $issues ? $issues[0] : null;
vbm_page_start( 'vbm-library' );
vbm_top();
?>
<main>
<section class="hero">
	<?php if ( $first ) : ?>
	<div class="hero-in">
		<div class="hero-text">
			<h1 class="hero-name"><?php echo esc_html( $first['title'] ); ?></h1>
			<a class="btn" href="<?php echo esc_url( $first['url'] ); ?>"><?php echo esc_html( vbm_s( 'read' ) ); ?></a>
		</div>
		<a class="book" href="<?php echo esc_url( $first['url'] ); ?>" tabindex="-1" aria-hidden="true">
			<span class="book-in"><?php echo vbm_cover( $first, 'large', array( 'loading' => 'eager', 'fetchpriority' => 'high' ) ); // phpcs:ignore ?></span>
		</a>
	</div>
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
			<strong><?php echo esc_html( $issue['title'] ); ?></strong>
		</a></li>
		<?php endforeach; ?>
	</ul>
</section>
<?php endif; ?>
</main>
<?php
vbm_foot();
vbm_page_end();
