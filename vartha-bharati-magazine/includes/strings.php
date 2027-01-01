<?php
/**
 * Every word readers see on the magazine pages. Edit the Kannada here.
 */

defined( 'ABSPATH' ) || exit;

function vbm_strings() {
	return apply_filters(
		'vbm_strings',
		array(
			'heading'    => vbm_name() . ' ವಿಶೇಷಾಂಕ',
			'read'       => 'ವಿಶೇಷಾಂಕ ಓದಲು ಕ್ಲಿಕ್ ಮಾಡಿ',
			'annual'     => '\'' . vbm_name() . '\' {number}ನೇ ವಾರ್ಷಿಕ ವಿಶೇಷಾಂಕ',
			'pick'       => 'ವಿಶೇಷಾಂಕ ಆಯ್ಕೆ ಮಾಡಿ',
			'all'        => 'ಎಲ್ಲ ವಿಶೇಷಾಂಕಗಳು',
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
			'crop'       => 'ಕತ್ತರಿಸಿ ಉಳಿಸಿ',
			'crop_hint'  => 'ಬೇಕಾದ ಭಾಗವನ್ನು ಆಯ್ಕೆ ಮಾಡಿ',
			'cut'        => 'ಕತ್ತರಿಸಿ',
			'cancel'     => 'ರದ್ದು ಮಾಡಿ',
			'making'     => 'ಚಿತ್ರ ಸಿದ್ಧವಾಗುತ್ತಿದೆ',
			'crop_error' => 'ಚಿತ್ರ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
			'save'       => 'ಉಳಿಸಿ',
			'share'      => 'ಹಂಚಿಕೊಳ್ಳಿ',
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
