/* Upload form: choosing a PDF draws its first page and saves it as the cover. */
(() => {
	const cfg = window.VBM_ADMIN;
	const $ = (id) => document.getElementById(id);

	function pick(title, type, done) {
		const frame = wp.media({ title, library: { type }, multiple: false, button: { text: 'Use this file' } });
		frame.on('select', () => done(frame.state().get('selection').first().toJSON()));
		frame.open();
	}

	document.querySelectorAll('[data-vbm-pick]').forEach((b) => {
		b.onclick = () => pick(b.textContent, b.dataset.vbmPick, (file) => ($(b.dataset.for).value = file.url));
	});
	if (!$('vbm-pdf')) return;

	const say = (text) => ($('vbm-status').textContent = text);
	function setCover(id, url) {
		$('vbm-cover').value = id;
		const img = Object.assign(new Image(), { src: url, alt: '' });
		img.style.cssText = 'max-width:200px;height:auto;margin-bottom:10px;box-shadow:0 2px 8px #0004';
		$('vbm-cover-view').replaceChildren(img);
	}

	async function coverFrom(pdf) {
		const pdfjs = await import(`${cfg.pdfjs}pdf.min.js?ver=${cfg.ver}`);
		pdfjs.GlobalWorkerOptions.workerSrc = `${cfg.pdfjs}pdf.worker.min.js?ver=${cfg.ver}`;
		const doc = await pdfjs.getDocument({
			url: pdf.url, disableAutoFetch: true, disableStream: true,
			cMapUrl: cfg.pdfjs + 'cmaps/', standardFontDataUrl: cfg.pdfjs + 'standard_fonts/',
			wasmUrl: cfg.pdfjs + 'wasm/', iccUrl: cfg.pdfjs + 'iccs/',
		}).promise;
		const page = await doc.getPage(1);
		const viewport = page.getViewport({ scale: 1000 / page.getViewport({ scale: 1 }).width });
		const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
		await page.render({ canvas, canvasContext: canvas.getContext('2d', { alpha: false }), viewport }).promise;
		const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
		const res = await fetch(cfg.media, {
			method: 'POST',
			headers: {
				'X-WP-Nonce': cfg.nonce,
				'Content-Type': 'image/jpeg',
				'Content-Disposition': `attachment; filename="magazine-cover-${pdf.id}.jpg"`,
			},
			body: blob,
		});
		if (!res.ok) throw new Error(await res.text());
		const image = await res.json();
		setCover(image.id, image.source_url);
		return doc.numPages;
	}

	$('vbm-pick-pdf').onclick = () => pick('Choose the magazine PDF', 'application/pdf', async (pdf) => {
		$('vbm-pdf').value = pdf.id;
		$('vbm-pdf-name').textContent = pdf.filename;
		const publish = $('publish');
		publish.disabled = true; // saving now would lose the cover
		say('Making the cover from the first page…');
		try {
			say(`Cover ready. This magazine has ${await coverFrom(pdf)} pages.`);
		} catch (e) {
			console.error(e);
			say('The cover could not be made from this PDF. Choose a cover picture instead. If the PDF has a password, remove it first.');
		}
		publish.disabled = false;
	});
	$('vbm-pick-cover').onclick = () => pick('Choose a cover picture', 'image', (img) => setCover(img.id, img.url));
})();
