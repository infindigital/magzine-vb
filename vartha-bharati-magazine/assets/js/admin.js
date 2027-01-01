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
		const buttons = ['publish', 'save-post', 'vbm-fast-make', 'vbm-find-make', 'vbm-upload', 'vbm-pick-pdf', 'vbm-pick-cover'].map($).filter(Boolean);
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

	/** One page drawn on a canvas. */
	async function sheet(page, width) {
		const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
		const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(viewport.width), height: Math.round(viewport.height) });
		// "print" keeps drawing when the editor switches to another tab.
		await page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport, intent: 'print' }).promise;
		return canvas;
	}

	async function picture(doc, number, width, quality) {
		const page = await doc.getPage(number);
		const size = page.getViewport({ scale: 1 });
		const canvas = await sheet(page, width);
		const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', quality));
		const made = { blob, w: canvas.width, h: canvas.height, points: [size.width, size.height] };
		canvas.width = canvas.height = 0;
		page.cleanup();
		if (!blob) throw new Error(`Page ${number} could not be drawn.`);
		return made;
	}

	/* ---------- web version ---------- */
	const MADE_HERE = '%vbm-web-version'; // so a saved web version is not converted a second time

	/** A PDF with one JPEG filling each page. */
	function pdfFrom(pages) {
		const parts = [], at = [];
		let length = 0;
		const add = (x) => { parts.push(x); length += x.size ?? x.length; }; // all text here is plain ASCII
		const object = (n, ...body) => { at[n] = length; add(`${n} 0 obj\n`); body.forEach(add); add('\nendobj\n'); };
		add(`%PDF-1.4\n${MADE_HERE}\n`);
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
	const SILENCE = 60000; // give up on a piece after this long without any sign of life
	const SMALLEST = 131072;

	/** Send one piece. Resolves to { status, answer }; status 0 means no reply at all. */
	function post(form, moved) {
		return new Promise((done) => {
			const xhr = new XMLHttpRequest();
			let timer;
			const alive = () => { clearTimeout(timer); timer = setTimeout(() => xhr.abort(), SILENCE); };
			const end = () => {
				clearTimeout(timer);
				let answer;
				// Other plugins sometimes print warnings around the reply, so look for the reply itself.
				const found = (xhr.responseText || '').match(/\{"success":(true|false).*\}/);
				try { answer = JSON.parse(found[0]); } catch (e) { /* an error page, or nothing */ }
				done({ status: xhr.status, answer });
			};
			xhr.upload.onprogress = (e) => { alive(); moved(e.loaded); };
			xhr.onload = xhr.onerror = xhr.onabort = end;
			xhr.open('POST', cfg.ajax);
			alive();
			xhr.send(form);
		});
	}

	function explain({ status }) {
		if (!status) return 'The server did not reply. Check the internet connection.';
		if (status === 403 || status === 406) return `The website's security system refused the upload (error ${status}). Ask your hosting to allow uploads through admin-ajax.php for logged-in editors.`;
		if (status === 400 || status === 401) return `You may have been logged out (error ${status}). Save the web version on this computer, log in again and upload it.`;
		if (status === 413) return 'The hosting refused even very small pieces (error 413). Ask them to raise client_max_body_size.';
		return `The server answered with error ${status}.`;
	}

	/** job: { blob, name, label, id, offset } and is kept, so a stopped upload can carry on where it was. */
	async function send(job) {
		const { blob } = job;
		let size = Math.min(1048576, cfg.piece), tries = 0, restarts = 0;
		for (;;) {
			const show = (extra = 0, note = '') => {
				const sent = Math.min(blob.size, job.offset + extra);
				say(`${job.label}: ${(sent / 1048576).toFixed(1)} of ${mb(blob.size)}. ${note || 'Keep this page open.'}`, sent / blob.size);
			};
			show();
			const form = new FormData();
			for (const [k, v] of Object.entries({ action: 'vbm_piece', nonce: cfg.token, id: job.id, offset: job.offset, total: blob.size, name: job.name })) form.append(k, v);
			form.append('piece', blob.slice(job.offset, job.offset + size), 'piece');
			const began = Date.now();
			const reply = await post(form, (n) => show(Math.min(n, size)));
			const { status, answer } = reply;
			if (answer?.success) {
				const { next, id } = answer.data;
				if (id) return answer.data;
				if (next < job.offset && ++restarts > 3) throw new Error('The server keeps losing the file. Its storage may be split over several machines or cleaned automatically; please ask your hosting.');
				if (next > job.offset) tries = 0;
				job.offset = next;
				if (Date.now() - began < 2500) size = Math.min(cfg.piece, size * 2); // fast connection
				continue;
			}
			if (answer && status < 500 || status === 507) throw new Error(answer?.data || explain(reply));
			if (++tries > 6) throw new Error(explain(reply));
			size = Math.max(SMALLEST, size >> 1);
			if (status === 413) continue;
			show(0, `${explain(reply)} Trying again (${tries} of 6)…`);
			await wait(Math.min(15000, 1000 * 2 ** tries));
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

	/* ---------- fast pages ---------- */
	const FAST_PX = 1440, THUMB_PX = 260; // FAST_PX is also PICTURE in reader.js
	const fast = (text, part) => {
		$('vbm-fast-status').textContent = text;
		$('vbm-fast-progress').hidden = part === undefined;
		$('vbm-fast-progress').value = part || 0;
	};
	const encode = (canvas, type) => new Promise((r) => canvas.toBlob(r, type, type === 'image/webp' ? 0.8 : 0.84));

	async function ask(action, fields) {
		for (let tries = 0; ; tries++) {
			const form = new FormData();
			for (const [k, v] of Object.entries({ action, nonce: cfg.token, ...fields })) form.append(k, v);
			const reply = await post(form, () => {});
			if (reply.answer?.success) return reply.answer.data;
			if (tries >= 5 || reply.status === 403 || reply.status === 507) throw new Error(reply.answer?.data || explain(reply));
			await wait(1000 * 2 ** tries);
		}
	}

	/** source: the file on this computer, or the address of the PDF on the website. */
	async function makeFast(id, source) {
		$('vbm-fast').hidden = false;
		try {
			fast('Opening the PDF…');
			let doc = await openPdf(source);
			const total = doc.numPages;
			const first = (await doc.getPage(1)).getViewport({ scale: 1 });
			const probe = Object.assign(document.createElement('canvas'), { width: 2, height: 2 });
			const type = (await encode(probe, 'image/webp'))?.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
			const { missing } = await ask('vbm_pages_start', { pdf: id, total, ratio: first.width / first.height, ext: type === 'image/webp' ? 'webp' : 'jpg' });
			const began = Date.now(), sending = new Set();
			let batch = {}, weight = 0, count = 0, trouble;
			const flush = () => {
				if (!count) return;
				const job = ask('vbm_pages_put', { pdf: id, ...batch }).catch((e) => (trouble = e)).finally(() => sending.delete(job));
				sending.add(job);
				[batch, weight, count] = [{}, 0, 0];
			};
			for (const [k, n] of missing.entries()) {
				const left = k > 3 ? Math.ceil(((Date.now() - began) / k) * (missing.length - k) / 60000) : 0;
				fast(`Page ${n} of ${total}${left > 1 ? `, about ${left} min left` : ''}. Keep this page open.`, (total - missing.length + k) / total);
				const page = await doc.getPage(n);
				const canvas = await sheet(page, FAST_PX);
				const small = Object.assign(document.createElement('canvas'), { width: THUMB_PX, height: Math.round(THUMB_PX * canvas.height / canvas.width) });
				const pen = small.getContext('2d');
				pen.imageSmoothingQuality = 'high';
				pen.drawImage(canvas, 0, 0, small.width, small.height);
				const [p, t] = [await encode(canvas, type), await encode(small, type)];
				canvas.width = canvas.height = small.width = small.height = 0;
				page.cleanup();
				if (!p || !t) throw new Error(`Page ${n} could not be drawn.`);
				if (weight + p.size + t.size > cfg.piece * 0.9) flush();
				batch[`p${n}`] = p;
				batch[`t${n}`] = t;
				weight += p.size + t.size;
				if (++count === 6) flush(); // most servers take at most 20 files at once
				while (sending.size > 2) await Promise.race(sending);
				if (trouble) throw trouble;
				if (k % 15 === 14 && typeof source !== 'string') {
					await doc.loadingTask.destroy(); // a print file read from disk would pile up in memory
					doc = await openPdf(source);
				}
			}
			flush();
			fast('Saving the last pages…', 1);
			await Promise.all(sending);
			if (trouble) throw trouble;
			doc.loadingTask.destroy();
			const end = await ask('vbm_pages_done', { pdf: id });
			if (end.missing.length) throw new Error(`${end.missing.length} pages did not arrive.`);
			$('vbm-fast-state').innerHTML = '<strong>Ready.</strong> Phones and computers load this magazine quickly.';
			$('vbm-fast-make').hidden = true;
			fast('');
			return true;
		} catch (e) {
			console.error(e);
			$('vbm-fast-state').innerHTML = '<strong>Not finished.</strong> The magazine works, but pages turn slowly on phones.';
			$('vbm-fast-make').hidden = false;
			fast(`It stopped. ${e.message} Press "Make fast pages" to carry on.`);
		}
	}

	/* ---------- text for the search, and the contents ---------- */
	const findSay = (text) => ($('vbm-find-status').textContent = text);
	/** The text of every page. The original PDF is needed: a web version has only pictures. */
	async function readText(doc, say) {
		const { pageText } = await import(cfg.shree);
		const pages = [];
		for (let n = 1; n <= doc.numPages; n++) {
			if (n % 10 === 1) say(`Reading the text, page ${n} of ${doc.numPages}…`);
			const page = await doc.getPage(n);
			pages.push(pageText(await page.getTextContent()));
			page.cleanup();
		}
		return pages;
	}
	async function sendText(id, pages) {
		$('vbm-find').hidden = false;
		const filled = pages.filter((t) => t.length > 20).length;
		if (!filled) {
			findSay('No text was found in this PDF; its pages are pictures. Press the button and choose the original PDF from the designer.');
			return;
		}
		const parts = [[]];
		let weight = 0;
		for (const text of pages) {
			if (weight > Math.min(300000, cfg.piece * 0.6)) { parts.push([]); weight = 0; }
			parts.at(-1).push(text);
			weight += text.length * 3; // Kannada takes three bytes a letter
		}
		const key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
		for (const [n, part] of parts.entries()) {
			findSay(`Saving the text, part ${n + 1} of ${parts.length}…`);
			await ask('vbm_text_put', { pdf: id, key, n, parts: parts.length, total: pages.length, text: new Blob([JSON.stringify(part)], { type: 'application/json' }) });
		}
		$('vbm-find-state').innerHTML = '<strong>Ready.</strong> Readers can search this magazine.';
		findSay(`Text found on ${filled} of ${pages.length} pages. The others hold only pictures or advertisements.`);
	}
	/** Bookmarks made by the designer become the table of contents, if none has been typed. */
	async function suggestContents(doc) {
		if ($('vbm-contents').value.trim()) return;
		const lines = [];
		for (const { title, dest } of (await doc.getOutline()) ?? []) {
			const to = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
			if (to?.[0] && title.trim()) lines.push(`${(typeof to[0] === 'number' ? to[0] : await doc.getPageIndex(to[0])) + 1} ${title.trim()}`);
		}
		$('vbm-contents').value = lines.join('\n');
	}
	/** The magazine works without search, so trouble here is only reported. */
	async function readPdf(doc, say) {
		let pages = [];
		try {
			pages = await readText(doc, say);
			await suggestContents(doc);
		} catch (e) {
			console.error(e);
		}
		return pages;
	}
	$('vbm-find-make').onclick = () => $('vbm-find-file').click();
	$('vbm-find-file').onchange = () => {
		const file = $('vbm-find-file').files[0];
		$('vbm-find-file').value = '';
		if (!file) return;
		busy(async () => {
			try {
				findSay('Opening the PDF…');
				const now = await openPdf(fastFrom), total = now.numPages;
				now.loadingTask.destroy();
				const doc = await openPdf(file);
				if (doc.numPages !== total) {
					findSay(`This PDF has ${doc.numPages} pages, but the magazine has ${total}. Search results would point to the wrong pages, so nothing was changed. Choose the same PDF as the magazine.`);
					return doc.loadingTask.destroy();
				}
				const pages = await readText(doc, findSay);
				await suggestContents(doc);
				doc.loadingTask.destroy();
				await sendText($('vbm-pdf').value, pages);
			} catch (e) {
				console.error(e);
				findSay(`It stopped. ${e.message} Press the button to try again.`);
			}
		});
	};
	let fastFrom = cfg.pdf; // where to read the chosen PDF from
	$('vbm-fast-make').onclick = () => busy(() => makeFast($('vbm-pdf').value, fastFrom));

	/** Right after an upload or a choice from the library. */
	async function afterPdf(pdf, source, pages) {
		const ready = $('vbm-status').textContent;
		fastFrom = source;
		$('vbm-fast-make').hidden = false;
		say('The PDF is ready. Now making fast pages (see below); please wait before you press Publish.');
		$('vbm-find').hidden = false;
		$('vbm-find-state').innerHTML = '<strong>Not ready.</strong> The search button is hidden until the text of the magazine has been read.';
		if (pages) await sendText(pdf.id, pages).catch((e) => findSay(`The search could not be prepared. ${e.message}`));
		await makeFast(pdf.id, source);
		say(ready);
	}

	/* ---------- buttons ---------- */
	$('vbm-upload').onclick = () => $('vbm-file').click();
	$('vbm-file').onchange = () => {
		const file = $('vbm-file').files[0];
		$('vbm-file').value = '';
		if (file) busy(async () => {
			stopped = null;
			$('vbm-rescue').hidden = true;
			say('Opening the PDF…');
			const doc = await openPdf(file);
			const pages = doc.numPages;
			const text = await readPdf(doc, say); // before the pages become pictures
			const heavy = file.size > HEAVY && !(await file.slice(0, 64).text()).includes(MADE_HERE);
			const blob = heavy ? await lighten(file, doc) : file;
			if (!heavy) doc.loadingTask.destroy();
			await deliver({
				blob, pages, text, offset: 0,
				name: file.name,
				id: Date.now().toString(36) + Math.random().toString(36).slice(2),
				label: heavy ? 'Step 2 of 2: uploading' : 'Uploading',
				note: blob === file ? '' : `, made smaller from ${mb(file.size)} to ${mb(blob.size)}`,
			});
		});
	};

	let stopped = null; // an upload that did not finish
	async function deliver(job) {
		$('vbm-rescue').hidden = true;
		let pdf;
		try {
			pdf = await send(job);
		} catch (e) {
			stopped = job;
			$('vbm-rescue').hidden = false;
			throw new Error(`It stopped at ${mb(job.offset)} of ${mb(job.blob.size)}. ${e.message}`);
		}
		stopped = null;
		say('Making the cover…');
		const doc = await openPdf(job.blob);
		await finish(pdf, doc, job.pages, job.note);
		doc.loadingTask.destroy();
		await afterPdf(pdf, job.blob, job.text);
	}
	$('vbm-again').onclick = () => stopped && busy(() => deliver(stopped));
	$('vbm-keep').onclick = () => {
		const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(stopped.blob), download: stopped.name.replace(/\.pdf$/i, '') + '-web.pdf' });
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 60000);
	};
	$('vbm-pick-pdf').onclick = () => pick('Choose the magazine PDF', 'application/pdf', (pdf) => busy(async () => {
		say('Making the cover…');
		const doc = await openPdf(pdf.url);
		await finish(pdf, doc, doc.numPages);
		// A web version made here has no text, and reading it would download the whole file.
		const head = await fetch(pdf.url, { headers: { Range: 'bytes=0-63' } }).then(async (r) => {
			const { value } = await r.body.getReader().read();
			return new TextDecoder('latin1').decode(value.slice(0, 64));
		}).catch(() => '');
		await afterPdf(pdf, pdf.url, head.includes(MADE_HERE) ? [] : await readPdf(doc, say));
	}));
	$('vbm-pick-cover').onclick = () => pick('Choose a cover picture', 'image', (img) => setCover(img.id, img.url));
})();
