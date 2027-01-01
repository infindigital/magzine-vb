<?php
/**
 * Every word readers see on the magazine pages. Edit the Kannada here.
 */

defined( 'ABSPATH' ) || exit;

function vbm_strings() {
	return apply_filters(
		'vbm_strings',
		array(
			'heading'    => 'ವಾರ್ತಾಭಾರತಿ ಮ್ಯಾಗಝಿನ್',
			'read'       => 'ಮ್ಯಾಗಝಿನ್ ಓದಿ',
			'bigger'     => 'ದೊಡ್ಡದಾಗಿ ಓದಿ',
			'pick_year'  => 'ವರ್ಷ ಆಯ್ಕೆ ಮಾಡಿ',
			'all'        => 'ಎಲ್ಲ ವರ್ಷಗಳ ಮ್ಯಾಗಝಿನ್‌ಗಳು',
			'home'       => 'ಮುಖ್ಯ ಜಾಲತಾಣ',
			'empty'      => 'ಮ್ಯಾಗಝಿನ್ ಶೀಘ್ರದಲ್ಲೇ ಬರಲಿದೆ.',
			'page'       => 'ಪುಟ',
			'prev'       => 'ಹಿಂದಿನ ಪುಟ',
			'next'       => 'ಮುಂದಿನ ಪುಟ',
			'pages'      => 'ಎಲ್ಲ ಪುಟಗಳು',
			'zoom_in'    => 'ದೊಡ್ಡದಾಗಿಸಿ',
			'zoom_out'   => 'ಚಿಕ್ಕದಾಗಿಸಿ',
			'sound'      => 'ಪುಟ ತಿರುಗಿಸುವ ಧ್ವನಿ',
			'fullscreen' => 'ಪೂರ್ಣ ಪರದೆ',
			'download'   => 'PDF ಡೌನ್‌ಲೋಡ್',
			'close'      => 'ಮುಚ್ಚಿ',
			'loading'    => 'ಮ್ಯಾಗಝಿನ್ ತೆರೆಯುತ್ತಿದೆ',
			'error'      => 'ಮ್ಯಾಗಝಿನ್ ತೆರೆಯಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಇಂಟರ್ನೆಟ್ ಸಂಪರ್ಕ ಪರಿಶೀಲಿಸಿ, ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
			'retry'      => 'ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
		)
	);
}

function vbm_s( $key ) {
	$strings = vbm_strings();
	return isset( $strings[ $key ] ) ? $strings[ $key ] : $key;
}
