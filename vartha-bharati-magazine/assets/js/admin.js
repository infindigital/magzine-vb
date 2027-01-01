/* Upload form: makes big PDFs light enough for the web, sends them in pieces, and draws the cover. */
(() => {
	const cfg = window.VBM_ADMIN;
	const $ = (id) => document.getElementById(id);
	const HEAVY = 40 * 1024 * 1024; // above this, make a web version first
	const PAGE_PX = 2000;           // page width in the web version: sharp when enlarged, about 240 dpi on A4
	const mb = (bytes) => Math.max(1, Math.round(bytes / 1048576)) + ' MB';

	function pick(title, type, done) {
		const frame = wp.media({ title, library: { type }, multiple: false, button: { text: 'Use this file' } });
		frame.on('select', () => done(frame.state().get('selection').first().toJSON()));
		frame.open();
	}

	document.querySelectorAll('[data-vbm-pick]').forEach((b) => {
		b.onclick = () => pick(b.textContent, b.dataset.vbmPick, (file) => ($(b.dataset.for).value = file.url));
	});
	if (!$('vbm-pdf')) return;

	/* ---------- progress ---------- */
	const bar = $('vbm-progress');
	const say = (text, part) => {
		$('vbm-status').textContent = text;
		bar.hidden = part === undefined;
		bar.value = part || 0;
	};
	const stay = (e) => { e.preventDefault(); e.returnValue = ''; };

	/** Run one job at a time; saving or leaving half-way would lose the file. */
	async function busy(job) {
		const buttons = ['publish', 'save-post', 'vbm-upload', 'vbm-pick-pdf', 'vbm-pick-cover'].map($).filter(Boolean);
		buttons.forEach((b) => (b.disabled = true));
		addEventListener('beforeunload', stay);
		try {
			await job();
		} catch (e) {
			console.error(e);
			say(e.name === 'PasswordException' ? 'This PDF has a password. Save a copy without the password and upload that.' : `The PDF was not added. ${e.message}`);
		}
		removeEventListener('beforeunload', stay);
		buttons.forEach((b) => (b.disabled = false));
	}

	/* ---------- reading PDFs ---------- */
	let lib;
	async function openPdf(source) {
		if (!lib) {
			lib = await import(`${cfg.pdfjs}pdf.min.js?ver=${cfg.ver}`);
			lib.GlobalWorkerOptions.workerSrc = `${cfg.pdfjs}pdf.worker.min.js?ver=${cfg.ver}`;
		}
		const options = {
			disableAutoFetch: true, disableStream: true,
			cMapUrl: cfg.pdfjs + 'cmaps/', standardFontDataUrl: cfg.pdfjs + 'standard_fonts/',
			wasmUrl: cfg.pdfjs + 'wasm/', iccUrl: cfg.pdfjs + 'iccs/',
		};
		if (typeof source === 'string') return lib.getDocument({ ...options, url: source }).promise;
		// Read from the computer's disk bit by bit: a print file may not fit in memory.
		const range = new lib.PDFDataRangeTransport(source.size, null);
		const task = lib.getDocument({ ...options, range, rangeChunkSize: 1048576 });
		return new Promise((ok, no) => {
			range.requestDataRange = (from, to) =>
				source.slice(from, to).arrayBuffer().then((b) => range.onDataRange(from, new Uint8Array(b)), no);
			task.promise.then(ok, no);
		});
	}

	async function picture(doc, number, width, quality) {
		const page = await doc.getPage(number);
		const size = page.getViewport({ scale: 1 });
		const viewport = page.getViewport({ scale: width / size.width });
		const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
		// "print" keeps drawing when the editor switches to another tab.
		await page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport, intent: 'print' }).promise;
		const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
		const made = { blob, w: canvas.width, h: canvas.height, points: [size.width, size.height] };
		canvas.width = canvas.height = 0;
		page.cleanup();
		if (!blob) throw new Error(`Page ${number} could not be drawn.`);
		return made;
	}

	/* ---------- web version ---------- */
	/** A PDF with one JPEG filling each page. */
	function pdfFrom(pages) {
		const parts = [], at = [];
		let length = 0;
		const add = (x) => { parts.push(x); length += x.size ?? x.length; }; // all text here is plain ASCII
		const object = (n, ...body) => { at[n] = length; add(`${n} 0 obj\n`); body.forEach(add); add('\nendobj\n'); };
		add('%PDF-1.4\n');
		object(1, '<</Type/Catalog/Pages 2 0 R>>');
		// Page entries sit together at the front: the reader looks up all of them when it opens the file,
		// and would otherwise download a piece from around every single page.
		const count = pages.length, page = (i) => 3 + i, image = (i) => 3 + count + i * 2;
		object(2, `<</Type/Pages/Count ${count}/Kids[${pages.map((_, i) => `${page(i)} 0 R`).join(' ')}]>>`);
		const size = ({ points }) => points.map((p) => p.toFixed(2)).join(' ');
		pages.forEach((p, i) => object(page(i), `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${size(p)}]/Contents ${image(i) + 1} 0 R/Resources<</XObject<</P ${image(i)} 0 R>>>>>>`));
		pages.forEach((p, i) => {
			const draw = `${size(p).replace(' ', ' 0 0 ')} 0 0 cm /P Do`;
			object(image(i), `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.blob.size}>>stream\n`, p.blob, '\nendstream');
			object(image(i) + 1, `<</Length ${draw.length}>>stream\n${draw}\nendstream`);
		});
		const start = length;
		add(`xref\n0 ${at.length}\n0000000000 65535 f \n${at.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('')}`);
		add(`trailer<</Size ${at.length}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`);
		return new Blob(parts, { type: 'application/pdf' });
	}

	async function lighten(file, doc) {
		const total = doc.numPages, pages = [], began = Date.now();
		for (let n = 1; n <= total; n++) {
			const left = n > 3 ? Math.ceil(((Date.now() - began) / (n - 1)) * (total - n + 1) / 60000) : 0;
			say(`Step 1 of 2: making the web version, page ${n} of ${total}${left > 1 ? `, about ${left} min left` : ''}. Keep this page open.`, (n - 1) / total);
			pages.push(await picture(doc, n, PAGE_PX, 0.82));
			if (n % 15 === 0 && n < total) {
				// Start afresh so the parts already read do not pile up in memory.
				await doc.loadingTask.destroy();
				doc = await openPdf(file);
			}
		}
		await doc.loadingTask.destroy();
		const light = pdfFrom(pages);
		return light.size < file.size ? light : file;
	}

	/* ---------- sending ---------- */
	const wait = (ms) => new Promise((r) => setTimeout(r, ms));

	async function send(blob, name, label) {
		const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
		let size = cfg.piece, offset = 0, tries = 0;
		for (;;) {
			say(`${label}: ${mb(offset)} of ${mb(blob.size)}. Keep this page open.`, offset / blob.size);
			const form = new FormData();
			for (const [k, v] of Object.entries({ action: 'vbm_piece', nonce: cfg.token, id, offset, total: blob.size, name })) form.append(k, v);
			form.append('piece', blob.slice(offset, offset + size), 'piece');
			let res, answer;
			try {
				res = await fetch(cfg.ajax, { method: 'POST', body: form });
				answer = await res.json();
			} catch (e) { /* no connection, or an error page from the hosting */ }
			if (answer?.success) {
				tries = 0;
				offset = answer.data.next;
				if (answer.data.id) return answer.data;
				continue;
			}
			if (res?.status === 413 && size > 262144) { // the hosting wants smaller pieces
				size = Math.max(262144, size >> 1);
				continue;
			}
			if (++tries > 6 || (answer?.data && res.status < 500)) {
				throw new Error(answer?.data || (res ? `The server answered with error ${res.status}.` : 'The internet connection was lost. Please try again.'));
			}
			await wait(1000 * 2 ** tries);
		}
	}

	/* ---------- cover ---------- */
	function setCover(id, url) {
		$('vbm-cover').value = id;
		const img = Object.assign(new Image(), { src: url, alt: '' });
		img.style.cssText = 'max-width:200px;height:auto;margin-bottom:10px;box-shadow:0 2px 8px #0004';
		$('vbm-cover-view').replaceChildren(img);
	}

	async function makeCover(doc) {
		const { blob } = await picture(doc, 1, 1000, 0.88);
		const res = await fetch(cfg.media, {
			method: 'POST',
			headers: {
				'X-WP-Nonce': cfg.nonce,
				'Content-Type': 'image/jpeg',
				'Content-Disposition': 'attachment; filename="magazine-cover.jpg"',
			},
			body: blob,
		});
		if (!res.ok) throw new Error(await res.text());
		const image = await res.json();
		setCover(image.id, image.source_url);
	}

	/** The PDF is usable without a cover, so a failure here is only reported. */
	async function finish(pdf, doc, pages, note = '') {
		$('vbm-pdf').value = pdf.id;
		$('vbm-pdf-name').textContent = pdf.filename;
		let cover = 'Cover ready.';
		try {
			await makeCover(doc);
		} catch (e) {
			console.error(e);
			cover = 'The cover could not be made, so please choose a cover picture.';
		}
		say(`PDF ready, ${pages} pages${note}. ${cover} Press Publish to save.`);
	}

	/* ---------- buttons ---------- */
	$('vbm-upload').onclick = () => $('vbm-file').click();
	$('vbm-file').onchange = () => {
		const file = $('vbm-file').files[0];
		$('vbm-file').value = '';
		if (file) busy(async () => {
			say('Opening the PDF…');
			let doc = await openPdf(file);
			const pages = doc.numPages, heavy = file.size > HEAVY;
			const ready = heavy ? await lighten(file, doc) : file;
			const pdf = await send(ready, file.name, heavy ? 'Step 2 of 2: uploading' : 'Uploading');
			say('Making the cover…');
			if (heavy) doc = await openPdf(ready);
			await finish(pdf, doc, pages, ready === file ? '' : `, made smaller from ${mb(file.size)} to ${mb(ready.size)}`);
			doc.loadingTask.destroy();
		});
	};
	$('vbm-pick-pdf').onclick = () => pick('Choose the magazine PDF', 'application/pdf', (pdf) => busy(async () => {
		say('Making the cover…');
		const doc = await openPdf(pdf.url);
		await finish(pdf, doc, doc.numPages);
	}));
	$('vbm-pick-cover').onclick = () => pick('Choose a cover picture', 'image', (img) => setCover(img.id, img.url));
})();
