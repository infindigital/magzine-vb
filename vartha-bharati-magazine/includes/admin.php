<?php
/**
 * The upload form, the magazine list and the settings screen.
 */

defined( 'ABSPATH' ) || exit;

add_filter(
	'enter_title_here',
	function ( $text, $post ) {
		return VBM_TYPE === $post->post_type ? 'Magazine name, as readers will see it' : $text;
	},
	10,
	2
);

add_action(
	'add_meta_boxes_' . VBM_TYPE,
	function () {
		add_meta_box( 'vbm', 'Magazine file', 'vbm_box', VBM_TYPE, 'normal', 'high' );
	}
);

function vbm_box( $post ) {
	$pdf   = (int) get_post_meta( $post->ID, '_vbm_pdf', true );
	$year  = (int) get_post_meta( $post->ID, '_vbm_year', true );
	$cover = (int) get_post_thumbnail_id( $post->ID );
	wp_nonce_field( 'vbm_save', 'vbm_nonce' );
	?>
	<table class="form-table" role="presentation">
		<tr>
			<th><label for="vbm-year">Year</label></th>
			<td><input type="number" id="vbm-year" name="vbm_year" min="1900" max="2100" required value="<?php echo esc_attr( $year ? $year : wp_date( 'Y' ) ); ?>">
				<p class="description">Only puts the magazines in order, newest first. Readers do not see it.</p></td>
		</tr>
		<tr>
			<th>PDF</th>
			<td>
				<input type="hidden" id="vbm-pdf" name="vbm_pdf" value="<?php echo esc_attr( $pdf ); ?>">
				<input type="file" id="vbm-file" accept="application/pdf,.pdf" hidden>
				<button type="button" class="button button-primary" id="vbm-upload">Upload PDF from this computer</button>
				<button type="button" class="button" id="vbm-pick-pdf">Choose from Media Library</button>
				<span id="vbm-pdf-name"><?php echo $pdf ? esc_html( basename( (string) get_attached_file( $pdf ) ) ) : ''; ?></span>
				<p><progress id="vbm-progress" max="1" value="0" style="width:100%;max-width:420px" hidden></progress></p>
				<p id="vbm-status" role="status"></p>
				<p id="vbm-rescue" hidden>
					<button type="button" class="button button-primary" id="vbm-again">Continue uploading</button>
					<button type="button" class="button" id="vbm-keep">Save the web version on this computer</button>
				</p>
				<p class="description">Any size works. Files over 40 MB are first made into a lighter version for the web on this computer; your own file is not changed. One magazine page per PDF page, not two pages side by side.</p>
			</td>
		</tr>
		<tr id="vbm-fast"<?php echo $pdf ? '' : ' hidden'; ?>>
			<th>Fast pages</th>
			<td>
				<p id="vbm-fast-state"><?php echo vbm_pages_ready( $pdf ) ? '<strong>Ready.</strong> Phones and computers load this magazine quickly.' : '<strong>Not made yet.</strong> Until then pages turn slowly on phones.'; ?></p>
				<button type="button" class="button button-primary" id="vbm-fast-make"<?php echo vbm_pages_ready( $pdf ) ? ' hidden' : ''; ?>>Make fast pages</button>
				<p><progress id="vbm-fast-progress" max="1" value="0" style="width:100%;max-width:420px" hidden></progress></p>
				<p id="vbm-fast-status" role="status"></p>
				<p class="description">Makes a picture of every page on this computer and saves it on the website. Use a computer, not a phone. If it stops, press the button again and it carries on.</p>
			</td>
		</tr>
		<tr id="vbm-find"<?php echo $pdf ? '' : ' hidden'; ?>>
			<th>Search</th>
			<td>
				<p id="vbm-find-state"><?php echo vbm_text_info( $pdf ) ? '<strong>Ready.</strong> Readers can search this magazine.' : '<strong>Not ready.</strong> The search button is hidden until the text of the magazine has been read.'; ?></p>
				<input type="file" id="vbm-find-file" accept="application/pdf,.pdf" hidden>
				<button type="button" class="button" id="vbm-find-make">Read the text from the original PDF</button>
				<p id="vbm-find-status" role="status"></p>
				<p class="description">Happens by itself when you upload a PDF here. For a magazine uploaded earlier, press the button and choose the original PDF from the designer. Only its text is sent, so it takes about a minute.</p>
			</td>
		</tr>
		<tr>
			<th><label for="vbm-contents">Table of contents</label></th>
			<td>
				<textarea id="vbm-contents" name="vbm_contents" rows="10" class="large-text" placeholder="16 Title of the article | Writer"><?php echo esc_textarea( get_post_meta( $post->ID, '_vbm_contents', true ) ); ?></textarea>
				<p class="description">One article on each line: page number, title, then | and the writer if you like. Use the page number shown at the bottom of the magazine reader, which can differ from the number printed on the page. Empty: no contents button.</p>
			</td>
		</tr>
		<tr>
			<th>Cover</th>
			<td>
				<input type="hidden" id="vbm-cover" name="vbm_cover" value="<?php echo esc_attr( $cover ); ?>">
				<div id="vbm-cover-view"><?php echo $cover ? wp_get_attachment_image( $cover, 'medium' ) : ''; ?></div>
				<button type="button" class="button" id="vbm-pick-cover">Use a different picture</button>
				<p class="description">The first page of the PDF becomes the cover automatically.</p>
			</td>
		</tr>
	</table>
	<?php
}

add_action(
	'admin_enqueue_scripts',
	function () {
		$screen = get_current_screen();
		if ( VBM_TYPE !== $screen->post_type || ! in_array( $screen->base, array( 'post', VBM_TYPE . '_page_vbm-settings' ), true ) ) {
			return;
		}
		wp_enqueue_media();
		wp_enqueue_script( 'vbm-admin', VBM_URL . 'assets/js/admin.js', array( 'media-editor' ), VBM_VERSION, true );
		wp_localize_script(
			'vbm-admin',
			'VBM_ADMIN',
			array(
				'pdfjs' => VBM_URL . 'assets/vendor/pdfjs/',
				'ver'   => VBM_VERSION,
				'media' => rest_url( 'wp/v2/media' ),
				'nonce' => wp_create_nonce( 'wp_rest' ),
				'ajax'  => admin_url( 'admin-ajax.php' ),
				'shree' => VBM_URL . 'assets/js/shree.js?ver=' . VBM_VERSION,
				'token' => wp_create_nonce( 'vbm_piece' ),
				'piece' => vbm_piece_size(),
				'pdf'   => (string) wp_get_attachment_url( (int) get_post_meta( get_the_ID(), '_vbm_pdf', true ) ),
			)
		);
	}
);

add_action(
	'save_post_' . VBM_TYPE,
	function ( $id ) {
		if ( ! isset( $_POST['vbm_nonce'] ) || ! wp_verify_nonce( sanitize_key( $_POST['vbm_nonce'] ), 'vbm_save' ) ) {
			return;
		}
		if ( ( defined( 'DOING_AUTOSAVE' ) && DOING_AUTOSAVE ) || wp_is_post_revision( $id ) || ! current_user_can( 'edit_post', $id ) ) {
			return;
		}
		$year = isset( $_POST['vbm_year'] ) ? min( 2100, max( 1900, absint( $_POST['vbm_year'] ) ) ) : (int) wp_date( 'Y' );
		update_post_meta( $id, '_vbm_year', $year );

		$pdf = isset( $_POST['vbm_pdf'] ) ? absint( $_POST['vbm_pdf'] ) : 0;
		if ( $pdf && 'application/pdf' === get_post_mime_type( $pdf ) ) {
			update_post_meta( $id, '_vbm_pdf', $pdf );
		}
		if ( isset( $_POST['vbm_contents'] ) ) {
			update_post_meta( $id, '_vbm_contents', wp_slash( sanitize_textarea_field( wp_unslash( $_POST['vbm_contents'] ) ) ) );
		}
		$cover = isset( $_POST['vbm_cover'] ) ? absint( $_POST['vbm_cover'] ) : 0;
		if ( $cover && wp_attachment_is_image( $cover ) ) {
			// Not set_post_thumbnail(): that refuses when image support is off in the theme.
			update_post_meta( $id, '_thumbnail_id', $cover );
		}
	}
);

/** Short web address without the year: /magazine/24/ for the 24th issue. */
function vbm_slug( $title, $id ) {
	if ( preg_match( '/(\d{1,3})\s*(?:st|nd|rd|th|ನೇ)/iu', $title, $m ) ) {
		return $m[1];
	}
	// A Kannada name would become a very long encoded address.
	$slug = preg_match( '/[^\x20-\x7e]/', $title ) ? '' : sanitize_title( $title );
	return $slug ? $slug : 'issue-' . $id;
}
add_filter(
	'wp_insert_post_data',
	function ( $data, $postarr ) {
		if ( VBM_TYPE !== $data['post_type'] || empty( $_POST['vbm_year'] ) || ! in_array( $data['post_status'], array( 'publish', 'future', 'private' ), true ) ) { // phpcs:ignore
			return $data;
		}
		$id   = isset( $postarr['ID'] ) ? (int) $postarr['ID'] : 0;
		$live = $id && in_array( get_post_status( $id ), array( 'publish', 'future', 'private' ), true );
		// Older versions used the year as the address. WordPress forwards the old one.
		if ( ! $live || preg_match( '/^\d{4}(-\d+)?$/', $data['post_name'] ) ) {
			$data['post_name'] = wp_unique_post_slug( vbm_slug( wp_unslash( $data['post_title'] ), $id ), $id, $data['post_status'], VBM_TYPE, 0 );
		}
		return $data;
	},
	10,
	2
);

/* ---------- list ---------- */

add_filter(
	'manage_' . VBM_TYPE . '_posts_columns',
	function () {
		return array(
			'cb'        => '<input type="checkbox">',
			'vbm_cover' => 'Cover',
			'title'     => 'Magazine',
			'vbm_year'  => 'Year',
			'vbm_pdf'   => 'PDF',
		);
	}
);
add_action(
	'manage_' . VBM_TYPE . '_posts_custom_column',
	function ( $column, $id ) {
		if ( 'vbm_cover' === $column ) {
			echo wp_get_attachment_image( (int) get_post_thumbnail_id( $id ), array( 60, 80 ), false, array( 'style' => 'width:60px;height:auto' ) );
		} elseif ( 'vbm_year' === $column ) {
			echo esc_html( get_post_meta( $id, '_vbm_year', true ) );
		} elseif ( 'vbm_pdf' === $column ) {
			$file = get_attached_file( (int) get_post_meta( $id, '_vbm_pdf', true ) );
			echo $file ? esc_html( basename( $file ) ) : '<strong>No PDF yet, so readers cannot see this magazine</strong>';
		}
	},
	10,
	2
);

/* ---------- settings ---------- */

add_action(
	'admin_menu',
	function () {
		add_submenu_page( 'edit.php?post_type=' . VBM_TYPE, 'Magazine settings', 'Settings', 'manage_options', 'vbm-settings', 'vbm_settings_page' );
	}
);
add_action(
	'admin_init',
	function () {
		register_setting(
			'vbm',
			'vbm_settings',
			array(
				'sanitize_callback' => function ( $in ) {
					$in = is_array( $in ) ? $in : array();
					return array(
						'name'     => sanitize_text_field( $in['name'] ?? '' ),
						'logo'     => esc_url_raw( $in['logo'] ?? '' ),
						'sound'    => esc_url_raw( $in['sound'] ?? '' ),
						'home'     => esc_url_raw( $in['home'] ?? '' ) ?: home_url( '/' ),
						'download' => empty( $in['download'] ) ? 0 : 1,
						'print'    => empty( $in['print'] ) ? 0 : 1,
						'seconds'  => min( 60, max( 2, absint( $in['seconds'] ?? 5 ) ) ),
						'front'    => empty( $in['front'] ) ? 0 : 1,
					);
				},
			)
		);
	}
);

function vbm_settings_page() {
	$s = vbm_settings();
	?>
	<div class="wrap">
		<h1>Magazine settings</h1>
		<p>Your magazine page: <a href="<?php echo esc_url( get_post_type_archive_link( VBM_TYPE ) ); ?>"><?php echo esc_html( get_post_type_archive_link( VBM_TYPE ) ); ?></a></p>
		<form method="post" action="options.php">
			<?php settings_fields( 'vbm' ); ?>
			<table class="form-table" role="presentation">
				<tr><th><label for="vbm-name">Name</label></th><td>
					<input type="text" class="regular-text" id="vbm-name" name="vbm_settings[name]" value="<?php echo esc_attr( $s['name'] ); ?>" placeholder="ವಾರ್ತಾಭಾರತಿ">
					<p class="description">For another publication, type its name. It is used at the bottom of the page, in headings and in shared links. Choose its logo below.</p></td></tr>
				<tr><th><label for="vbm-logo">Logo</label></th><td>
					<input type="url" class="regular-text" id="vbm-logo" name="vbm_settings[logo]" value="<?php echo esc_attr( $s['logo'] ); ?>">
					<button type="button" class="button" data-vbm-pick="image" data-for="vbm-logo">Choose picture</button>
					<p class="description">Leave empty to use the built-in Vartha Bharati logo, or the name above in plain letters. A PNG at least 620 pixels wide with a transparent background looks sharpest.</p></td></tr>
				<tr><th><label for="vbm-sound">Page-turning sound</label></th><td>
					<input type="url" class="regular-text" id="vbm-sound" name="vbm_settings[sound]" value="<?php echo esc_attr( $s['sound'] ); ?>">
					<button type="button" class="button" data-vbm-pick="audio" data-for="vbm-sound">Choose sound</button>
					<p class="description">Leave empty to use the built-in paper sound. An MP3 under one second works best.</p></td></tr>
				<tr><th><label for="vbm-home">Main website address</label></th><td>
					<input type="url" class="regular-text" id="vbm-home" name="vbm_settings[home]" value="<?php echo esc_attr( $s['home'] ); ?>"></td></tr>
				<tr><th><label for="vbm-seconds">Autoplay speed</label></th><td>
					<input type="number" class="small-text" id="vbm-seconds" name="vbm_settings[seconds]" min="2" max="60" value="<?php echo esc_attr( $s['seconds'] ); ?>"> seconds before the next page turns</td></tr>
				<tr><th>Options</th><td>
					<label><input type="checkbox" name="vbm_settings[print]" value="1" <?php checked( $s['print'] ); ?>> Show a print button in the reader</label><br>
					<label><input type="checkbox" name="vbm_settings[download]" value="1" <?php checked( $s['download'] ); ?>> Show a PDF download button in the reader</label><br>
					<label><input type="checkbox" name="vbm_settings[front]" value="1" <?php checked( $s['front'] ); ?>> Use the magazine page as the home page of this website</label></td></tr>
			</table>
			<?php submit_button( 'Save settings' ); ?>
		</form>
	</div>
	<?php
}
