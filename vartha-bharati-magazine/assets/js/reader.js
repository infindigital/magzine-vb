// The flipbook. PDF pages are drawn to images only when they are about to be seen, so long magazines open fast.
const cfg = window.VBM;
const $ = (id) => document.getElementById(id);
const stage = $('stage'), desk = $('desk'), zoomBox = $('zoom'), seek = $('seek');
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

let doc, flip, book, total, ratio; // ratio = page width / height
let leaves = [];                   // one element per page
let at = 0;                        // first page on show, counted from 0
let single = false;                // one page at a time (phones held upright)
let pageW = 0;                     // width of one page on screen, in CSS pixels

/* ---------- sound ---------- */
let soundOn = localStorage.getItem('vbm-sound') !== 'off';
let audio, clips = [], lastClip = -1;

// Decode ahead of time so the very first turn is already heard.
const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
if (Offline) {
	const decoder = new Offline(1, 1, 44100);
	for (const url of cfg.sounds) {
		fetch(url)
			.then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
			.then((file) => new Promise((ok, no) => decoder.decodeAudioData(file, ok, no)))
			.then((clip) => clips.push(clip))
			.catch((e) => console.warn('Page-turning sound not loaded', url, e));
	}
}

// Browsers allow sound only after the reader has touched the page.
function wakeAudio() {
	const Audio = window.AudioContext || window.webkitAudioContext;
	if (Audio) audio ??= new Audio();
	if (audio?.state !== 'running') audio?.resume();
}
['pointerdown', 'pointerup', 'keydown'].forEach((type) => addEventListener(type, wakeAudio, { capture: true }));

function rustle() {
	if (!soundOn || !audio || !clips.length) return;
	let n = Math.floor(Math.random() * clips.length);
	if (n === lastClip) n = (n + 1) % clips.length;
	lastClip = n;
	const source = audio.createBufferSource();
	source.buffer = clips[n];
	source.playbackRate.value = 0.94 + Math.random() * 0.12;
	source.connect(audio.destination);
	source.start();
}

function showSound() {
	$('sound').setAttribute('aria-pressed', soundOn);
}
$('sound').onclick = () => {
	soundOn = !soundOn;
	localStorage.setItem('vbm-sound', soundOn ? 'on' : 'off');
	showSound();
	rustle();
};
showSound();

/* ---------- drawing pages ---------- */
const drawn = new Map();  // page -> { url, width }
const thumbs = new Map(); // page -> element waiting for its picture
const failed = new Set();
let drawing = null;

const sharp = () => Math.min(1700, Math.round(pageW * Math.min(2, Math.max(1.5, devicePixelRatio || 1))));

async function paint(i, width) {
	const page = await doc.getPage(i + 1);
	const base = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({ scale: width / base.width });
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(viewport.width);
	canvas.height = Math.round(viewport.height);
	await page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
	page.cleanup();
	return canvas;
}

const toUrl = (canvas) => new Promise((done) => canvas.toBlob((b) => {
	canvas.width = canvas.height = 0; // iOS frees canvas memory only this way
	done(URL.createObjectURL(b));
}, 'image/jpeg', 0.9));

function near() {
	const order = [0, 1, 2, 3, -1, -2, 4, 5, -3, -4, 6, 7];
	return order.map((d) => at + d).filter((i) => i >= 0 && i < total);
}

function nextJob() {
	const width = sharp();
	const i = near().find((n) => !failed.has(n) && !(drawn.get(n)?.width >= width * 0.8));
	if (i !== undefined) return { i, width };
	for (const t of thumbs.keys()) if (!failed.has(t)) return { i: t, width: 260, thumb: true };
}

function pump() {
	drawing ??= (async () => {
		for (let job; (job = nextJob());) {
			try {
				await draw(job);
			} catch (e) {
				failed.add(job.i);
				console.error('Page', job.i + 1, e);
			}
		}
	})().finally(() => (drawing = null));
	return drawing;
}

async function draw({ i, width, thumb }) {
	const url = await toUrl(await paint(i, width));
	const img = new Image();
	img.src = url;
	img.alt = '';
	await img.decode().catch(() => {});
	if (thumb) {
		thumbs.get(i)?.append(img);
		thumbs.delete(i);
		return;
	}
	const old = drawn.get(i);
	leaves[i].firstChild.replaceChildren(img);
	drawn.set(i, { url, width });
	if (old) setTimeout(() => URL.revokeObjectURL(old.url), 2000); // a turning page may still be showing it
	for (const [n, { url: far }] of drawn) {
		if (Math.abs(n - at) < 24) continue;
		leaves[n].firstChild.textContent = n + 1;
		URL.revokeObjectURL(far);
		drawn.delete(n);
	}
}

/* ---------- layout ---------- */
// The library hurries small pages; this makes a turn last about 1.1 seconds on every screen.
const turnTime = () => 1100 * (1000 / Math.min(1000, pageW * 2));

function layout() {
	const w = desk.clientWidth - 24, h = desk.clientHeight - 24;
	single = w <= h * 1.05;
	pageW = Math.floor(Math.min(single ? w : w / 2, h * ratio));
	book.style.width = pageW * (single ? 1 : 2) + 'px';
	book.style.height = Math.floor(pageW / ratio) + 'px';
	book.classList.toggle('single', single);
	if (flip) {
		flip.getSettings().minWidth = single ? 1e5 : 1; // this is what makes the library show one page or two
		flip.getSettings().flippingTime = turnTime();
		flip.update();
		settle(at);
		if (zoom) drawZoom();
		pump();
	}
}

const closedFront = (i) => !single && i === 0;
const closedBack = (i) => !single && i === total - 1 && total % 2 === 0;
const pair = (i) => (single || closedFront(i) || closedBack(i) || i + 1 >= total ? [i] : [i, i + 1]);
const spreadOf = (i) => (single || i === 0 ? i : i - ((i + 1) % 2));

/** Centre a closed magazine and show how thick each side is. */
function settle(i) {
	book.style.translate = closedFront(i) ? '-25% 0' : closedBack(i) ? '25% 0' : '0 0';
	const thick = Math.min(12, total / 6), done = i / Math.max(1, total - 1);
	book.style.setProperty('--l', single || i === 0 ? '0px' : Math.round(thick * done) + 'px');
	book.style.setProperty('--r', (closedBack(i) ? 0 : Math.round(thick * (1 - done))) + 'px');
}

function arrived(i) {
	at = i;
	settle(i);
	const pages = pair(i).map((n) => n + 1);
	$('count').textContent = `${pages.join('–')} / ${total}`;
	seek.value = pages[0];
	seek.style.setProperty('--p', (total > 1 ? (i / (total - 1)) * 100 : 100) + '%');
	seek.setAttribute('aria-valuetext', `${cfg.page} ${pages.join('–')}`);
	$('prev').disabled = i === 0;
	$('next').disabled = pages.at(-1) === total;
	history.replaceState(null, '', i ? '#p' + pages[0] : location.pathname + location.search);
	pump();
}

/* ---------- turning ---------- */
let heading = null; // page we are turning to, when it was asked for directly

// The turn plays even when the computer asks for reduced motion: it happens only when the reader asks for it,
// and many Windows computers have animations off without their owners knowing.
async function goTo(i) {
	i = spreadOf(clamp(i, 0, total - 1));
	if (i === at) return;
	if (zoom) {
		rustle();
		flip.turnToPage(i);
		if (zoom) drawZoom(true);
		return;
	}
	const far = Math.abs(i - at) > 2;
	if (far) {
		// Draw the destination first so the page does not turn to blank paper.
		const before = at;
		at = i;
		pump();
		await Promise.race([new Promise((r) => setTimeout(r, 900)), ready([...pair(i), Math.max(0, i - 1)])]);
		at = before;
	}
	heading = i;
	flip.flip(i, 'bottom');
}
const ready = async (pages) => {
	while (!pages.every((n) => drawn.has(n) || failed.has(n))) await new Promise((r) => setTimeout(r, 40));
};
const step = (d) => goTo(d > 0 ? at + pair(at).length : at - 1);

$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
seek.oninput = () => ($('count').textContent = `${seek.value} / ${total}`);
seek.onchange = () => (spreadOf(seek.value - 1) === at ? arrived(at) : goTo(seek.value - 1));
addEventListener('keydown', (e) => {
	if (!flip || $('sheet').open || e.target.matches('input, select') || e.ctrlKey || e.metaKey || e.altKey) return;
	if (e.key === 'Escape' && zoom) return setZoom(0);
	if (zoom && e.key.startsWith('Arrow')) return; // arrows move around the enlarged page
	const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
	if (d) { e.preventDefault(); step(d); }
	if (e.key === 'Home') goTo(0);
	if (e.key === 'End') goTo(total - 1);
});
addEventListener('hashchange', () => flip && goTo(+location.hash.slice(2) - 1 || 0));

// Swipes. The library guesses the direction from where a slow swipe has got to, and often guesses wrong,
// so it never sees the touch; taps still reach it as clicks.
function watchSwipes() {
	let from = null;
	book.addEventListener('touchstart', (e) => {
		e.stopPropagation();
		const t = e.touches[0];
		from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
	}, { capture: true, passive: true });
	book.addEventListener('touchend', (e) => {
		if (!from || visualViewport?.scale > 1.05) return; // pinched in: the finger is moving the view
		const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
		from = null;
		if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
	});
}

/* ---------- zoom ---------- */
const levels = [1, 1.7, 2.6, 3.8];
let zoom = 0, zoomRun = 0;

function setZoom(z) {
	zoom = clamp(z, 0, levels.length - 1);
	$('zoomout').disabled = !zoom;
	$('zoomin').disabled = zoom === levels.length - 1;
	zoomBox.hidden = !zoom;
	zoom ? drawZoom() : zoomBox.replaceChildren();
}

async function drawZoom(top) {
	const run = ++zoomRun;
	const mid = top || !zoomBox.firstChild
		? [0.5, 0]
		: [(zoomBox.scrollLeft + zoomBox.clientWidth / 2) / zoomBox.scrollWidth, (zoomBox.scrollTop + zoomBox.clientHeight / 2) / zoomBox.scrollHeight];
	const w = Math.round(pageW * levels[zoom]);
	const row = document.createElement('div');
	const pages = pair(at).map((i) => {
		const el = document.createElement('div');
		el.className = 'z';
		el.style.cssText = `width:${w}px;height:${Math.round(w / ratio)}px`;
		if (drawn.has(i)) el.append(Object.assign(new Image(), { src: drawn.get(i).url, alt: '' }));
		row.append(el);
		return [i, el];
	});
	zoomBox.replaceChildren(row);
	zoomBox.scrollTo(mid[0] * zoomBox.scrollWidth - zoomBox.clientWidth / 2, mid[1] * zoomBox.scrollHeight - zoomBox.clientHeight / 2);
	for (const [i, el] of pages) {
		// Stay under the canvas size phones can hold (about 16 million pixels).
		const canvas = await paint(i, Math.min(w * Math.min(2, devicePixelRatio || 1), Math.sqrt(15e6 * ratio))).catch(() => null);
		if (run !== zoomRun || !zoom) return;
		if (canvas) el.replaceChildren(canvas);
	}
}
$('zoomin').onclick = () => setZoom(zoom + 1);
$('zoomout').onclick = () => setZoom(zoom - 1);

// Drag with the mouse to move around; touch screens scroll by themselves.
zoomBox.onpointerdown = (e) => {
	if (e.pointerType !== 'mouse') return;
	let { clientX: x, clientY: y } = e;
	zoomBox.setPointerCapture(e.pointerId);
	zoomBox.classList.add('drag');
	zoomBox.onpointermove = (m) => {
		zoomBox.scrollBy(x - m.clientX, y - m.clientY);
		({ clientX: x, clientY: y } = m);
	};
	zoomBox.onpointerup = zoomBox.onpointercancel = () => {
		zoomBox.onpointermove = null;
		zoomBox.classList.remove('drag');
	};
};

/* ---------- other controls ---------- */
$('issue')?.addEventListener('change', (e) => (location.href = e.target.value));

const page = document.documentElement;
const enter = page.requestFullscreen || page.webkitRequestFullscreen;
$('full').hidden = !enter; // iPhones cannot do this
$('full').onclick = () =>
	document.fullscreenElement || document.webkitFullscreenElement
		? (document.exitFullscreen || document.webkitExitFullscreen).call(document)
		: enter.call(page);

const sheet = $('sheet'), grid = $('grid');
const seen = new IntersectionObserver((entries) => {
	for (const { isIntersecting, target } of entries) {
		const i = +target.dataset.i;
		if (target.querySelector('img')) continue;
		isIntersecting ? thumbs.set(i, target.firstChild) : thumbs.delete(i);
	}
	pump();
}, { root: grid, rootMargin: '200px' });
$('thumbs').onclick = () => {
	if (!grid.firstChild) {
		for (let i = 0; i < total; i++) {
			const b = document.createElement('button');
			b.type = 'button';
			b.dataset.i = i;
			b.innerHTML = `<span style="aspect-ratio:${ratio}"></span>${i + 1}`;
			b.setAttribute('aria-label', `${cfg.page} ${i + 1}`);
			grid.append(b);
			seen.observe(b);
		}
	}
	grid.querySelectorAll('[aria-current]').forEach((b) => b.removeAttribute('aria-current'));
	pair(at).forEach((i) => grid.children[i].setAttribute('aria-current', 'true'));
	sheet.showModal();
	grid.children[at].scrollIntoView({ block: 'center' });
	grid.children[at].focus({ preventScroll: true });
};
$('unsheet').onclick = () => sheet.close();
sheet.onclick = (e) => {
	if (e.target === sheet) return sheet.close();
	const b = e.target.closest('#grid button');
	if (b) { sheet.close(); goTo(+b.dataset.i); }
};
$('retry').onclick = () => location.reload();

/* ---------- fetching the PDF ---------- */
const PART = 262144;
const progress = (share) => ($('bar').style.transform = `scaleX(${clamp(share, 0.04, 1)})`);

async function part(from, to, tries = 3) {
	try {
		const r = await fetch(cfg.pdf, { headers: { Range: `bytes=${from}-${to - 1}` } });
		if (r.status !== 206) {
			r.body?.cancel();
			throw new Error(`Expected part of the PDF, got status ${r.status}`);
		}
		return { bytes: new Uint8Array(await r.arrayBuffer()), total: +r.headers.get('Content-Range')?.split('/')[1] };
	} catch (e) {
		if (tries <= 1) throw e;
		await new Promise((r) => setTimeout(r, 600));
		return part(from, to, tries - 1);
	}
}

/**
 * Ask for parts of the file outright. PDF.js does so only after seeing an Accept-Ranges header, which proxies
 * and caches on the way can drop; it then downloads the whole magazine before showing the cover.
 */
async function source(pdfjs, opening) {
	const start = await opening;
	if (!start?.total) {
		console.warn('The server does not send parts of files, so the whole PDF has to be downloaded.');
		return { url: cfg.pdf };
	}
	const range = new pdfjs.PDFDataRangeTransport(start.total, start.bytes);
	let got = start.bytes.length;
	range.requestDataRange = async (from, to) => {
		try {
			const { bytes } = await part(from, to);
			got += bytes.length;
			progress(1 - Math.exp(-got / 2.5e6)); // how much is needed is not known in advance
			range.onDataRange(from, bytes);
		} catch (e) {
			lost(e);
		}
	};
	return { range };
}
let lost; // called when a part cannot be fetched at all
const gone = new Promise((_, no) => (lost = no));
gone.catch(() => {});

/* ---------- start ---------- */
async function open() {
	const opening = part(0, PART, 2).catch(() => null); // starts while the PDF library is still loading
	const pdfjs = await import(`${cfg.pdfjs}pdf.min.js?ver=${cfg.ver}`);
	pdfjs.GlobalWorkerOptions.workerSrc = `${cfg.pdfjs}pdf.worker.min.js?ver=${cfg.ver}`;
	const task = pdfjs.getDocument({
		...(await source(pdfjs, opening)),
		cMapUrl: cfg.pdfjs + 'cmaps/',
		standardFontDataUrl: cfg.pdfjs + 'standard_fonts/',
		wasmUrl: cfg.pdfjs + 'wasm/',
		iccUrl: cfg.pdfjs + 'iccs/',
		// Fetch only the parts of the file that are needed.
		disableAutoFetch: true,
		disableStream: true,
		rangeChunkSize: PART,
	});
	task.onProgress = ({ loaded, total: size }) => {
		if (size && loaded / size > 0.1) progress(loaded / size); // only when the whole file is on its way
	};
	doc = await Promise.race([task.promise, gone]);
	total = doc.numPages;
	const first = (await doc.getPage(1)).getViewport({ scale: 1 });
	ratio = first.width / first.height;

	book = document.createElement('div');
	book.id = 'book';
	desk.append(book);
	leaves = Array.from({ length: total }, (_, i) => {
		const leaf = document.createElement('div');
		leaf.className = 'leaf';
		leaf.innerHTML = `<div>${i + 1}</div>`;
		return leaf;
	});
	$('tools').hidden = false;
	seek.max = total;
	layout();
	at = spreadOf(clamp(+location.hash.slice(2) - 1 || 0, 0, total - 1));

	flip = new window.St.PageFlip(book, {
		width: 1000 * ratio, height: 1000, size: 'stretch',
		minWidth: 1, minHeight: 1, maxWidth: 4000, maxHeight: 6000,
		autoSize: false, showCover: true, startPage: at,
		flippingTime: turnTime(), maxShadowOpacity: 0.45, mobileScrollSupport: false,
	});
	flip.getSettings().minWidth = single ? 1e5 : 1;
	flip.on('flip', ({ data }) => arrived(data));
	flip.on('changeState', ({ data }) => {
		if (data === 'flipping' || data === 'user_fold') rustle();
		if (data === 'flipping') {
			const back = flip.getRender().getDirection() === 1;
			settle(heading ?? (back ? spreadOf(at - 1) : at + pair(at).length));
		}
		if (data === 'read') heading = null;
	});
	flip.loadFromHTML(leaves);
	watchSwipes();
	await ready(pair(at));
	stage.classList.remove('is-loading');
	new ResizeObserver(layout).observe(desk);
}

open().catch((e) => {
	console.error(e);
	$('tools').hidden = true;
	$('fail').hidden = false;
});
