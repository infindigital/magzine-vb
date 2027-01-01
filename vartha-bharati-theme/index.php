<?php
/**
 * Every page that is not the magazine page or the reader: pages, posts, search, 404.
 */

defined( 'ABSPATH' ) || exit;

vbm_page_start( 'vbm-library vbm-plain' );
vbm_top();
?>
<main>
<?php if ( ! have_posts() ) : ?>
	<h1>ಈ ಪುಟ ಸಿಗಲಿಲ್ಲ</h1>
	<a class="btn" href="<?php echo esc_url( get_post_type_archive_link( VBM_TYPE ) ); ?>"><?php echo esc_html( vbm_s( 'all' ) ); ?></a>
	<?php
elseif ( is_singular() ) :
	the_post();
	?>
	<article>
		<h1><?php the_title(); ?></h1>
		<div class="prose"><?php the_content(); ?></div>
		<?php wp_link_pages(); ?>
	</article>
	<?php
else :
	while ( have_posts() ) :
		the_post();
		?>
	<article>
		<h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
		<?php the_excerpt(); ?>
	</article>
		<?php
	endwhile;
	the_posts_pagination();
endif;
?>
</main>
<?php
vbm_foot();
vbm_page_end();
