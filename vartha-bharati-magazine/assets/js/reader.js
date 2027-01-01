// The flipbook. It shows the page pictures made when the magazine was uploaded (cfg.pages). Without them, or when a
// page is enlarged beyond them, pages are drawn here from the PDF, only as they are needed.
const cfg = window.VBM;
const $ = (id) => document.getElementById(id);
const stage = $('stage'), desk = $('desk'), zoomBox = $('zoom'), seek = $('seek');
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

let flip, book, total, ratio; // ratio = page width / height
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
const PICTURE = 1440;     // width of the ready-made pictures
const drawn = new Map();  // page -> { url, width }
const thumbs = new Map(); // page -> element waiting for its picture
const failed = new Set();
const going = new Set();  // pages being fetched or drawn now
const readyMade = (i, kind = 'p') => `${cfg.pages.base}${kind}${i + 1}.${cfg.pages.ext}`;

const sharp = () => Math.min(1800, Math.round(pageW * clamp(devicePixelRatio || 1, 1.5, 3)));

// Drawing waits while a page is turning, otherwise the turn stutters on phones.
let turning = false, rested = [];
const rest = () => (turning ? new Promise((r) => rested.push(r)) : Promise.resolve());
function setTurning(on) {
	turning = on;
	if (!on) rested.splice(0).forEach((r) => r());
}

async function paint(i, width) {
	const page = await (await pdf()).getPage(i + 1);
	const base = page.getViewport({ scale: 1 });
	const viewport = page.getViewport({ scale: width / base.width });
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(viewport.width);
	canvas.height = Math.round(viewport.height);
	const task = page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport });
	task.onContinue = (carryOn) => (turning ? rest().then(carryOn) : carryOn());
	await task.promise;
	page.cleanup();
	return canvas;
}

const toUrl = (canvas) => new Promise((done) => canvas.toBlob((b) => {
	canvas.width = canvas.height = 0; // iOS frees canvas memory only this way
	done(URL.createObjectURL(b));
}, 'image/jpeg', 0.9));

function near() {
	const order = [0, 1, 2, 3, -1, -2, 4, 5, -3, -4, ...(single ? [] : [6, 7])];
	return order.map((d) => at + d).filter((i) => i >= 0 && i < total);
}

function nextJob() {
	const width = sharp();
	const i = near().find((n) => !failed.has(n) && !going.has(n) && !(drawn.get(n)?.width >= width * 0.8));
	if (i !== undefined) return { i, width };
	for (const t of thumbs.keys()) if (!failed.has(t) && !going.has(t)) return { i: t, width: 260, thumb: true };
}

let working = 0;
async function pump() {
	// Pictures are fetched three at a time; drawing from the PDF is one at a time.
	while (working < (cfg.pages ? 3 : 1)) {
		const job = nextJob();
		if (!job) return;
		working++;
		going.add(job.i);
		draw(job)
			.catch((e) => {
				failed.add(job.i);
				console.error('Page', job.i + 1, e);
			})
			.finally(() => {
				working--;
				going.delete(job.i);
				pump();
			});
	}
}

async function load(url) {
	const img = new Image();
	img.decoding = 'async';
	img.alt = '';
	img.src = url;
	await img.decode();
	return img;
}

async function draw({ i, width, thumb }) {
	let url, img;
	if (cfg.pages && !thumb) {
		url = readyMade(i);
		img = await load(url).catch(() => load(url)).catch(() => null);
		width = Infinity; // nothing sharper to fetch
	}
	if (!img) {
		await rest();
		url = await toUrl(await paint(i, thumb ? width : sharp()));
		img = await load(url);
	}
	if (thumb) {
		thumbs.get(i)?.append(img);
		thumbs.delete(i);
		return;
	}
	if (drawn.has(i)) await rest();
	const old = drawn.get(i);
	leaves[i].firstChild.replaceChildren(img);
	drawn.set(i, { url, width });
	if (old) setTimeout(() => free(old.url), 2000); // a turning page may still be showing it
	for (const [n, { url: far }] of drawn) {
		if (Math.abs(n - at) < (single ? 8 : 14)) continue;
		leaves[n].firstChild.textContent = n + 1;
		free(far);
		drawn.delete(n);
	}
}
const free = (url) => url.startsWith('blob:') && URL.revokeObjectURL(url);

/* ---------- layout ---------- */
// The library hurries small pages; this makes a turn last about 1.1 seconds, and 0.8 on a phone.
const turnTime = () => (single ? 800 : 1100) * (1000 / Math.min(1000, pageW * 2));

function layout() {
	const w = desk.clientWidth - 24, h = desk.clientHeight - 24;
	single = w <= h * 1.05;
	pageW = Math.floor(Math.min(single ? w : w / 2, h * ratio));
	book.style.width = pageW * (single ? 1 : 2) + 'px';
	book.style.height = Math.floor(pageW / ratio) + 'px';
	book.classList.toggle('single', single);
	if (flip) {
		if (cropping) endCrop();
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

let turns = 0;
function arrived(i) {
	aim = null;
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
	// Someone who reads on will soon enlarge a page; have the PDF open by then.
	if (cfg.pages && ++turns === 3 && !navigator.connection?.saveData) setTimeout(() => rest().then(pdf).catch(() => {}), 1500);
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
		return drawZoom(true);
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
	if (!flip || cropping || $('shot').open || $('sheet').open || e.target.matches('input, select') || e.ctrlKey || e.metaKey || e.altKey) return;
	if (e.key === 'Escape' && zoom) return (wheel = null, setZoom(0));
	if (zoom && e.key.startsWith('Arrow')) return; // arrows move around the enlarged page
	const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
	if (d) { e.preventDefault(); step(d); }
	if (e.key === 'Home') goTo(0);
	if (e.key === 'End') goTo(total - 1);
});
addEventListener('hashchange', () => flip && goTo(+location.hash.slice(2) - 1 || 0));

// A click beside the book turns the page: left goes back, right goes on. A click on the pages does nothing.
const beside = (e) => (e.target.closest('.leaf') ? 0 : e.clientX < desk.getBoundingClientRect().left + desk.clientWidth / 2 ? -1 : 1);
let pressed = 0; // where the press began: a drag across the pages also ends in a click
desk.addEventListener('pointerdown', (e) => (pressed = beside(e)));
desk.addEventListener('click', (e) => {
	const d = flip && beside(e);
	if (d && d === pressed) step(d);
});
desk.addEventListener('pointermove', (e) => {
	const d = flip ? beside(e) : 0;
	desk.style.cursor = d && !$(d < 0 ? 'prev' : 'next').disabled ? 'pointer' : '';
});

// Swipes, for phones and tablets.
function watchSwipes() {
	let from = null;
	book.addEventListener('touchstart', (e) => {
		e.stopPropagation();
		const t = e.touches[0];
		from = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
	}, { capture: true, passive: true });
	book.addEventListener('touchend', (e) => {
		if (!from || zoom) return;
		const t = e.changedTouches[0], dx = t.clientX - from.x, dy = t.clientY - from.y;
		from = null;
		if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
	});
}

/* ---------- zoom ---------- */
const levels = [1.7, 2.6, 3.8], MOST = 5;
let zoom = 0; // how many times larger than the page on screen; 0 = not enlarged
let tiles = []; // { i, el, page, task, area } for each enlarged page

/** The place on screen taken by the page or pages on view. */
function pagesRect() {
	const all = (zoom && tiles.length ? tiles.map((t) => t.el) : pair(at).map((i) => leaves[i])).map((el) => el.getBoundingClientRect());
	const left = Math.min(...all.map((a) => a.left));
	return { left, top: all[0].top, width: Math.max(...all.map((a) => a.right)) - left, height: all[0].height };
}
/** Which spot of the pages lies under a point, in shares of their width and height. */
function spotAt({ x, y }) {
	const a = pagesRect();
	return [clamp((x - a.left) / a.width, 0, 1), clamp((y - a.top) / a.height, 0, 1)];
}
function bringSpot([u, v], { x, y }) {
	const a = pagesRect();
	zoomBox.scrollBy(a.left + u * a.width - x, a.top + v * a.height - y);
}

/** Enlarge, keeping the spot under `point` (by default the middle of the view) where it is. */
function setZoom(z, point, settled = true) {
	const spot = point && (point.spot ?? spotAt(point));
	const was = zoom;
	zoom = z < 1.05 && settled ? 0 : Math.min(z, MOST);
	$('zoomout').disabled = !zoom;
	$('zoomin').disabled = zoom >= levels.at(-1);
	zoomBox.hidden = !zoom;
	if (!zoom) return dropTiles();
	if (!was) {
		drawZoom(!point);
		if (point) bringSpot(spot, point);
		return;
	}
	const view = zoomBox.getBoundingClientRect();
	const held = point ?? { x: view.left + view.width / 2, y: view.top + view.height / 2 };
	const keep = spot ?? spotAt(held);
	tiles.forEach(({ el }) => sizeTile(el));
	bringSpot(keep, held);
	if (settled) sharpen();
}
const sizeTile = (el) => (el.style.cssText = `width:${pageW * zoom}px;height:${(pageW * zoom) / ratio}px`);

function dropTiles() {
	tiles.forEach(({ task, page }) => { task?.cancel(); page?.cleanup(); });
	tiles = [];
	zoomBox.replaceChildren();
}

/** Show the pages on view enlarged: first the picture at hand, then the part in view drawn sharp from the PDF. */
function drawZoom(top) {
	const old = zoomBox.firstChild;
	const mid = top || !old
		? [0.5, 0]
		: [(zoomBox.scrollLeft + zoomBox.clientWidth / 2) / zoomBox.scrollWidth, (zoomBox.scrollTop + zoomBox.clientHeight / 2) / zoomBox.scrollHeight];
	dropTiles();
	const row = document.createElement('div');
	tiles = pair(at).map((i) => {
		const el = document.createElement('div');
		el.className = 'z';
		sizeTile(el);
		const url = drawn.get(i)?.url ?? (cfg.pages && readyMade(i));
		if (url) el.append(Object.assign(new Image(), { src: url, alt: '' }));
		row.append(el);
		return { i, el };
	});
	zoomBox.replaceChildren(row);
	zoomBox.scrollTo(mid[0] * zoomBox.scrollWidth - zoomBox.clientWidth / 2, mid[1] * zoomBox.scrollHeight - zoomBox.clientHeight / 2);
	sharpen();
}

let soon;
function sharpen() {
	clearTimeout(soon);
	soon = setTimeout(() => tiles.forEach((t) => sharpenTile(t).catch((e) => e?.name === 'RenderingCancelledException' || console.warn('Sharper page', t.i + 1, e))), 120);
}
zoomBox.addEventListener('scroll', sharpen, { passive: true });

// Only the part in view is drawn, so it is as sharp as the screen at any size without running out of memory.
async function sharpenTile(tile) {
	if (pinch || !zoom) return;
	const w = pageW * zoom, h = w / ratio, dots = Math.min(3, devicePixelRatio || 1), seenAt = zoom;
	if (w * dots <= (drawn.get(tile.i)?.width === Infinity ? PICTURE : drawn.get(tile.i)?.width ?? 0) * 1.1) return tile.canvas?.remove();
	const view = zoomBox.getBoundingClientRect(), box = tile.el.getBoundingClientRect();
	const inView = [view.left - box.left, view.top - box.top, view.right - box.left, view.bottom - box.top];
	const within = (pad) => [
		clamp(inView[0] - pad, 0, w), clamp(inView[1] - pad, 0, h), clamp(inView[2] + pad, 0, w), clamp(inView[3] + pad, 0, h),
	].map(Math.round);
	const need = within(0), area = within(Math.min(view.width, view.height) * 0.25);
	if (need[2] - need[0] < 2 || need[3] - need[1] < 2) return;
	const old = tile.area;
	if (old && tile.at === seenAt && need[0] >= old[0] && need[1] >= old[1] && need[2] <= old[2] && need[3] <= old[3]) return;
	tile.task?.cancel();
	tile.area = area;
	tile.at = seenAt;
	try {
		tile.page ??= await (await pdf()).getPage(tile.i + 1);
		if (!tiles.includes(tile) || tile.area !== area) return;
		const wide = area[2] - area[0], high = area[3] - area[1];
		const density = Math.min(dots, Math.sqrt(15e6 / (wide * high))); // phones hold about 16 million pixels
		const canvas = document.createElement('canvas');
		canvas.width = Math.round(wide * density);
		canvas.height = Math.round(high * density);
		const scale = (w * density) / tile.page.getViewport({ scale: 1 }).width;
		const viewport = tile.page.getViewport({ scale, offsetX: -area[0] * density, offsetY: -area[1] * density });
		tile.task = tile.page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport });
		await tile.task.promise;
		if (!tiles.includes(tile) || tile.area !== area) return;
		// In percent, so that it grows with the page during the next pinch.
		canvas.style.cssText = `inset:auto;left:${(area[0] / w) * 100}%;top:${(area[1] / h) * 100}%;width:${(wide / w) * 100}%;height:${(high / h) * 100}%`;
		tile.el.append(canvas);
		if (tile.canvas) { tile.canvas.remove(); tile.canvas.width = tile.canvas.height = 0; }
		tile.canvas = canvas;
	} catch (e) {
		if (tile.area === area) tile.area = null;
		throw e;
	}
}
$('zoomin').onclick = () => (wheel = null, setZoom(levels.find((l) => l > zoom + 0.05) ?? levels.at(-1)));
$('zoomout').onclick = () => (wheel = null, setZoom(levels.findLast((l) => l < zoom - 0.05) ?? 0));

// Two fingers. The browser's own pinch would only stretch the picture on screen and blur it.
let pinch = null;
const fingers = (e) => {
	const [a, b] = e.touches;
	return { gap: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
};
stage.addEventListener('touchstart', (e) => {
	if (e.touches.length !== 2 || turning || cropping) return;
	e.preventDefault();
	pinch = { ...fingers(e), from: zoom || 1 };
}, { capture: true, passive: false });
stage.addEventListener('touchmove', (e) => {
	if (!pinch || e.touches.length !== 2) return;
	if (e.cancelable) e.preventDefault();
	const now = fingers(e);
	setZoom(clamp((pinch.from * now.gap) / pinch.gap, 1, MOST), now, false);
}, { capture: true, passive: false });
for (const type of ['touchend', 'touchcancel']) {
	stage.addEventListener(type, () => {
		if (!pinch) return;
		pinch = null;
		if (zoom) setZoom(zoom);
	}, { capture: true });
}
// Mouse wheel: up enlarges at the pointer, down makes smaller. It glides there instead of jumping.
let wheel = null; // { to, point } while gliding
let aim = null;   // the spot being enlarged; kept until the pointer moves, as a small page cannot always follow it at once
stage.addEventListener('pointermove', () => (aim = null));
stage.addEventListener('pointerdown', () => (aim = null));
stage.addEventListener('wheel', (e) => {
	if (!flip || cropping) return;
	e.preventDefault(); // also stops Ctrl + wheel from enlarging the whole website
	if (turning || pinch || !e.deltaY) return;
	const amount = clamp(e.deltaY * (e.deltaMode ? 33 : 1), -150, 150) * (e.ctrlKey ? 4 : 1); // laptops send a pinch as small Ctrl + wheel steps
	const gliding = !!wheel;
	const to = clamp((wheel?.to ?? (zoom || 1)) * Math.exp(-clamp(amount, -200, 200) * 0.002), 1, MOST);
	if (!zoom && to === 1) return;
	aim ??= spotAt({ x: e.clientX, y: e.clientY });
	wheel = { to, point: { x: e.clientX, y: e.clientY, spot: aim } };
	if (!gliding) requestAnimationFrame(glide);
}, { passive: false });
function glide() {
	if (!wheel) return;
	const { to, point } = wheel, now = zoom || 1;
	if (Math.abs(to - now) > 0.01) {
		setZoom(now + (to - now) * 0.3, point, false);
		return requestAnimationFrame(glide);
	}
	wheel = null;
	setZoom(to, point);
}

document.addEventListener('gesturestart', (e) => e.preventDefault()); // older iPhones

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

/* ---------- cropping ---------- */
const CUT_PX = 2400; // the picture is made as if the whole page were this wide, however small it is on screen
const cropBox = $('crop'), cut = $('cut'), cropNote = $('cropbar').querySelector('p');
let cropping = false;
let frame;  // the chosen area { x, y, w, h } in the crop layer
let limits; // the part of the layer where there are pages

/** Where each visible page is, measured inside the crop layer. */
function pagesOnView() {
	const o = cropBox.getBoundingClientRect();
	return pair(at).map((i, k) => {
		const r = (zoom ? tiles[k].el : leaves[i]).getBoundingClientRect();
		return { i, x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
	});
}

function startCrop() {
	if (turning || wheel) return;
	cropping = true;
	cropBox.hidden = false;
	$('cropbar').style.setProperty('--bar', $('tools').offsetHeight + 'px');
	$('cropbar').hidden = false;
	cropNote.textContent = cfg.crop.hint;
	$('cropdo').disabled = false;
	const pages = pagesOnView();
	const x = Math.max(0, Math.min(...pages.map((p) => p.x))), y = Math.max(0, pages[0].y);
	limits = {
		x, y,
		r: Math.min(cropBox.clientWidth, Math.max(...pages.map((p) => p.x + p.w))),
		b: Math.min(cropBox.clientHeight, pages[0].y + pages[0].h),
	};
	const w = limits.r - x, h = limits.b - y;
	setFrame({ x: x + w * 0.15, y: y + h * 0.25, w: w * 0.7, h: h * 0.5 });
	cut.focus({ preventScroll: true });
	pdf().catch(() => {}); // open it now, for a sharp picture
}
function endCrop() {
	cropping = false;
	cropBox.hidden = $('cropbar').hidden = true;
}
function setFrame(f) {
	const w = clamp(f.w, 24, limits.r - limits.x), h = clamp(f.h, 24, limits.b - limits.y);
	frame = { w, h, x: clamp(f.x, limits.x, limits.r - w), y: clamp(f.y, limits.y, limits.b - h) };
	cut.style.cssText = `left:${frame.x}px;top:${frame.y}px;width:${w}px;height:${h}px`;
}

// Drag a corner to resize, the middle to move, or anywhere else to draw a new area.
cropBox.onpointerdown = (e) => {
	if (!e.isPrimary || e.button || $('cropdo').disabled) return;
	e.preventDefault();
	const o = cropBox.getBoundingClientRect(), was = { ...frame }, corner = e.target.dataset.h, move = e.target === cut;
	const spot = (m) => ({ x: clamp(m.clientX - o.left, limits.x, limits.r), y: clamp(m.clientY - o.top, limits.y, limits.b) });
	const from = spot(e);
	// The corner that stays where it is.
	const fixed = corner ? { x: was.x + (corner[0] === '1' ? 0 : was.w), y: was.y + (corner[1] === '1' ? 0 : was.h) } : from;
	cropBox.setPointerCapture(e.pointerId);
	cropBox.onpointermove = (m) => {
		if (m.pointerId !== e.pointerId) return;
		const to = spot(m);
		if (move) return setFrame({ ...was, x: was.x + to.x - from.x, y: was.y + to.y - from.y });
		if (!corner && Math.hypot(to.x - from.x, to.y - from.y) < 8) return; // only a tap
		setFrame({ x: Math.min(fixed.x, to.x), y: Math.min(fixed.y, to.y), w: Math.abs(to.x - fixed.x), h: Math.abs(to.y - fixed.y) });
	};
	cropBox.onpointerup = cropBox.onpointercancel = () => (cropBox.onpointermove = null);
};
addEventListener('keydown', (e) => {
	if (!cropping) return;
	if (e.key === 'Escape') return endCrop();
	if (e.target !== cut) return;
	if (e.key === 'Enter') return makeShot();
	const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
	if (!d) return;
	e.preventDefault();
	setFrame(e.shiftKey ? { ...frame, w: frame.w + d[0], h: frame.h + d[1] } : { ...frame, x: frame.x + d[0], y: frame.y + d[1] });
});

/** Part of a page, drawn sharp from the PDF. `part` is in shares of the page's place on screen. */
async function pieceOf(i, part, width) {
	const page = await (await pdf()).getPage(i + 1);
	const base = page.getViewport({ scale: 1 }), height = width / ratio;
	const scale = Math.min(width / base.width, height / base.height); // a page of another shape is fitted in
	const canvas = document.createElement('canvas');
	canvas.width = Math.max(1, Math.round(part.w * width));
	canvas.height = Math.max(1, Math.round(part.h * height));
	const pen = canvas.getContext('2d', { alpha: false });
	await page.render({
		canvas, canvasContext: pen,
		viewport: page.getViewport({
			scale,
			offsetX: (width - base.width * scale) / 2 - part.x * width,
			offsetY: (height - base.height * scale) / 2 - part.y * height,
		}),
	}).promise;
	return canvas;
}
/** The same from the picture on screen, if the PDF cannot be had in time. */
async function pieceOfPicture(i, part, width) {
	const img = await load(drawn.get(i)?.url ?? readyMade(i));
	const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(part.w * width)), height: Math.max(1, Math.round((part.h * width) / ratio)) });
	canvas.getContext('2d').drawImage(img, part.x * img.naturalWidth, part.y * img.naturalHeight, part.w * img.naturalWidth, part.h * img.naturalHeight, 0, 0, canvas.width, canvas.height);
	return canvas;
}

let shot; // { url, file }
async function makeShot() {
	if ($('cropdo').disabled) return;
	$('cropdo').disabled = true;
	cropNote.textContent = cfg.crop.making;
	const f = frame, pages = pagesOnView();
	try {
		const grow = Math.min(CUT_PX / pages[0].w, Math.sqrt(12e6 / (f.w * f.h))); // phones hold about 16 million pixels
		const out = Object.assign(document.createElement('canvas'), { width: Math.round(f.w * grow), height: Math.round(f.h * grow) });
		const pen = out.getContext('2d', { alpha: false });
		pen.fillStyle = '#fff';
		pen.fillRect(0, 0, out.width, out.height);
		for (const p of pages) {
			const x = Math.max(f.x, p.x), y = Math.max(f.y, p.y), w = Math.min(f.x + f.w, p.x + p.w) - x, h = Math.min(f.y + f.h, p.y + p.h) - y;
			if (w < 1 || h < 1) continue;
			const part = { x: (x - p.x) / p.w, y: (y - p.y) / p.h, w: w / p.w, h: h / p.h }, width = p.w * grow;
			const late = new Promise((_, no) => setTimeout(() => no(new Error('The PDF took too long')), 12000));
			const piece = await Promise.race([pieceOf(p.i, part, width), late]).catch((e) => {
				console.warn('Cropping from the picture instead', e);
				return pieceOfPicture(p.i, part, width);
			});
			pen.drawImage(piece, Math.round((x - f.x) * grow), Math.round((y - f.y) * grow));
			piece.width = piece.height = 0;
		}
		const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.94));
		out.width = out.height = 0;
		if (!blob) throw new Error('No picture');
		if (!cropping) return; // cancelled meanwhile
		showShot(blob, `vartha-bharati-page-${pages.map((p) => p.i + 1).join('-')}.jpg`);
		endCrop();
	} catch (e) {
		console.error(e);
		cropNote.textContent = cfg.crop.error;
	} finally {
		$('cropdo').disabled = false;
	}
}
function showShot(blob, name) {
	if (shot) URL.revokeObjectURL(shot.url);
	shot = { url: URL.createObjectURL(blob), file: new File([blob], name, { type: blob.type }) };
	$('shotview').replaceChildren(Object.assign(new Image(), { src: shot.url, alt: '' }));
	Object.assign($('shotsave'), { href: shot.url, download: name });
	$('shotshare').hidden = !navigator.canShare?.({ files: [shot.file] });
	$('shot').showModal();
	$('shotsave').focus();
}
$('cropper').onclick = startCrop;
$('cropcancel').onclick = endCrop;
$('cropdo').onclick = makeShot;
$('unshot').onclick = () => $('shot').close();
$('shot').onclick = (e) => {
	if (e.target === $('shot')) $('shot').close(); // no return value: false would cancel the Save link
};
$('shotshare').onclick = () => navigator.share({ files: [shot.file] }).catch((e) => e.name === 'AbortError' || console.warn('Sharing', e));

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
		const all = document.createDocumentFragment();
		for (let i = 0; i < total; i++) {
			const b = document.createElement('button');
			b.type = 'button';
			b.dataset.i = i;
			b.innerHTML = `<span style="aspect-ratio:${ratio}"></span>${i + 1}`;
			b.setAttribute('aria-label', `${cfg.page} ${i + 1}`);
			all.append(b);
			if (cfg.pages) b.firstChild.append(Object.assign(new Image(), { loading: 'lazy', decoding: 'async', alt: '', src: readyMade(i, 't') }));
			else seen.observe(b);
		}
		grid.append(all);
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

let opened;
/** The PDF itself, opened when first needed. */
const pdf = () => (opened ??= openPdf().catch((e) => { opened = null; throw e; }));
async function openPdf() {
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
	return Promise.race([task.promise, gone]);
}

/* ---------- start ---------- */
async function open() {
	if (cfg.pages) {
		({ total, ratio } = cfg.pages);
	} else {
		const doc = await pdf();
		total = doc.numPages;
		const first = (await doc.getPage(1)).getViewport({ scale: 1 });
		ratio = first.width / first.height;
	}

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
		useMouseEvents: false, // clicks on the pages do nothing; see below
	});
	flip.getSettings().minWidth = single ? 1e5 : 1;
	flip.on('flip', ({ data }) => arrived(data));
	flip.on('changeState', ({ data }) => {
		setTurning(data !== 'read');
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
