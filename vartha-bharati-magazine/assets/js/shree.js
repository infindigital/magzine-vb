// Text of PDF pages, for the search. Many Kannada newspapers are set in old Shree-Lipi fonts (SHREE-KAN...), which
// store Latin letters that only look like Kannada on paper. Here they become real Kannada (Unicode).

// Letters, some already joined with a vowel sign.
const BASE = {
	A: 'ಅ', B: 'ಆ', C: 'ಇ', D: 'ಈ', E: 'ಉ', F: 'ಊ', M: 'ಋ', G: 'ಎ', H: 'ಏ', I: 'ಐ', J: 'ಒ', K: 'ಓ', L: 'ಔ',
	P: 'ಕ', Q: 'ಕಿ', S: 'ಖ', T: 'ಖ', U: 'ಖಿ', W: 'ಗ', X: 'ಗಿ', Z: 'ಘ', '[': 'ಘ', '\\': 'ಘಿ', N: 'ಘೆ',
	a: 'ಚ', b: 'ಚಿ', d: 'ಛ', e: 'ಛಿ', g: 'ಜ', h: 'ಜ', i: 'ಜಿ', o: 'ಟ', p: 'ಟ', q: 'ಟಿ', s: 'ಠ', t: 'ಠಿ', v: 'ಡ', w: 'ಡಿ', y: 'ಢ', '{': 'ಢಿ',
	O: 'ಣ', '|': 'ಣ', '~': 'ಣಿ', 'ñ': 'ತ', '£': 'ತಿ', '¥': 'ಥ', '¦': 'ಥಿ', '¨': 'ದ', '©': 'ದಿ', '«': 'ಧ', '˜': 'ಧಿ', '®': 'ನ', '¯': 'ನಿ',
	'±': 'ಪ', '²': 'ಪಿ', '¶': 'ಫ', 'µ': 'ಫಿ', '¸': 'ಬ', 'Ÿ': 'ಬ', '¹': 'ಬಿ', '»': 'ಭ', '¼': 'ಭಿ',
	'¿': 'ಯ', 'À': 'ಯಿ', 'Á': 'ಯೆ', 'Ã': 'ರ', 'Ä': 'ರಿ', 'Æ': 'ಲ', 'Ç': 'ಲ', 'È': 'ಲಿ', 'Ê': 'ವ', 'Ë': 'ವಿ',
	'Í': 'ಶ', 'Î': 'ಶಿ', 'Ð': 'ಷ', 'Ñ': 'ಷಿ', 'Ó': 'ಸ', 'Ô': 'ಸಿ', 'Ö': 'ಹ', '×': 'ಹಿ', 'Ù': 'ಳ', 'Ú': 'ಳಿ',
	'û': 'ಕ್ಷ', 'ü': 'ಕ್ಷಿ', 'ý': 'ಜ್ಞ', 'þ': 'ಜ್ಞ',
};
// Letters written below the line.
const BELOW = {
	R: 'ಕ', Y: 'ಗ', c: 'ಚ', f: 'ಛ', j: 'ಜ', l: 'ಜ', n: 'ಞ', r: 'ಟ', u: 'ಠ', x: 'ಡ', '¡': 'ಣ', '¤': 'ತ', '§': 'ಥ', 'ª': 'ದ', 'œ': 'ಧ', '°': 'ನ',
	'³': 'ಪ', '#': 'ಫ', 'º': 'ಬ', '½': 'ಭ', '¾': 'ಮ', 'Â': 'ಯ', 'é': 'ಯ', 'Å': 'ರ', '†': 'ರ', '›': 'ರ', 'É': 'ಲ', 'Ì': 'ವ', 'Ò': 'ಷ', 'Õ': 'ಸ', 'Ø': 'ಹ', 'Û': 'ಳ',
	'ð': 'ಕ್ರ', 'ó': 'ಟ್ರ', 'Œ': 'ತ್ರ',
};
const OTHER = { '&': '-', '"': '‘', "'": '’' };
const MARKS = 'ÜÝÞàáâãäåæçè„êƒ¢õìí…k@$';
const HALANT = '್';

/** One syllable: a letter, the marks that follow it and the letters below it. */
function syllable(base, rest) {
	let letter = base[0], sign = base.length > 1 && !/^[ಕಜ]್/.test(base) ? base[1] : '';
	if (/^[ಕಜ]್/.test(base)) { letter = base.slice(0, 3); sign = base[3] ?? ''; }
	let below = '', before = '', after = '', bare = false;
	// ಯ, ಮ and ಝ end in a stroke that looks like the sign ು: the first one belongs to the letter.
	let stroke = letter === 'ಯ' || letter === 'ಋ';
	for (const m of rest) {
		if (BELOW[m]) below += HALANT + BELOW[m];
		else if (m === 'k' && letter === 'ರ') { letter = 'ಝ'; stroke = true; }
		else if (m === 'Ý') sign = 'ಾ';
		else if (m === 'Þ') { if (letter === 'ವ') letter = 'ಮ'; stroke = false; sign = 'ಾ'; }
		else if (m === 'á' || m === 'å') {
			if (letter === 'ವ') letter = 'ಮ';
			else if (stroke) stroke = false;
			else if (m === 'á') sign = 'ು';
		} else if (m === 'â') sign = 'ು';
		else if (m === 'ã' || m === 'ä') {
			if (m === 'ã' && letter === 'ವ') letter = 'ಮ';
			stroke = false;
			sign = sign === 'ೆ' ? 'ೊ' : 'ೂ';
		} else if (m === 'æ') sign = 'ೆ';
		else if (m === 'à') sign = { 'ಿ': 'ೀ', 'ೆ': 'ೇ', 'ೊ': 'ೋ' }[sign] ?? sign;
		else if (m === 'ç' || m === '„') sign = 'ೈ';
		else if (m === 'è') sign = 'ೌ';
		else if (m === 'ê' || m === 'ƒ') sign = 'ೃ';
		else if (m === '¢') { below += '್ಕ'; sign = 'ೃ'; }
		else if (m === 'õ') { below += '್ತ'; sign = 'ೃ'; }
		else if (m === 'ì') before = 'ರ್';
		else if (m === 'í') after = 'ಂ';
		else if (m === '@') after = 'ಃ';
		else if (m === '…') bare = true;
	}
	return before + letter + below + (bare ? HALANT : sign) + after;
}

export function toKannada(text) {
	let out = '';
	const all = [...text];
	for (let i = 0; i < all.length; i++) {
		const base = BASE[all[i]];
		if (!base) {
			if (!BELOW[all[i]] && !MARKS.includes(all[i])) out += OTHER[all[i]] ?? all[i];
			else if (all[i] === 'í') out += 'ಂ';
			continue;
		}
		const rest = [];
		while (i + 1 < all.length && (BELOW[all[i + 1]] || MARKS.includes(all[i + 1]))) rest.push(all[++i]);
		// Without this, a letter after a bare consonant would be drawn below it.
		if (out.endsWith(HALANT) && /^[ಕ-ಹ]/.test(base)) out += '\u200c';
		out += syllable(base, rest);
	}
	return out;
}

/** Readable text of one page, from PDF.js. */
export function pageText({ items }) {
	// A font is Shree-Lipi when its text is full of these signs and has no real Kannada.
	const fonts = new Map();
	for (const { str, fontName } of items) {
		if (str === undefined) continue;
		const f = fonts.get(fontName) ?? { letters: 0, high: 0, top: 0, real: 0 };
		for (const c of str) {
			if (c <= ' ') continue;
			f.letters++;
			if (c >= '\u00a1' && c <= '\u00ff') f.high++;
			if (c === 'Ü' || c === 'æ' || c === 'Ý') f.top++;
			if (c >= '\u0c80' && c <= '\u0cff') f.real++;
		}
		fonts.set(fontName, f);
	}
	const old = new Set([...fonts].filter(([, f]) => !f.real && f.high > f.letters * 0.25 && f.top > f.letters * 0.08).map(([name]) => name));
	let text = '';
	for (const { str, fontName, hasEOL } of items) {
		if (str === undefined) continue;
		text += old.has(fontName) ? toKannada(str) : str;
		if (hasEOL) text = /[\p{L}\p{M}]-$/u.test(text) ? text.slice(0, -1) : text + ' ';
	}
	return text.normalize('NFC').replace(/[\u0000-\u001f\ue000-\uf8ff\ufffd\u00ad\s]+/g, ' ').trim();
}
