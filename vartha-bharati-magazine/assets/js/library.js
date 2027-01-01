// Choosing a year swaps the magazine at the top of the page. Without this script the years are plain links.
(() => {
	const rail = document.querySelector('.rail');
	if (!rail) return;
	const get = (name) => document.querySelector(`[data-hero="${name}"]`);
	const holder = get('cover');
	const calm = matchMedia('(prefers-reduced-motion: reduce)');
	let turn = 0;

	function coverFor(link) {
		if (link.dataset.cover) {
			const img = new Image();
			img.src = link.dataset.cover;
			img.alt = '';
			return img;
		}
		const blank = document.createElement('span');
		blank.className = 'vbm-nocover';
		blank.textContent = link.dataset.title;
		return blank;
	}

	async function choose(link) {
		const mine = ++turn;
		rail.querySelector('[aria-current]')?.removeAttribute('aria-current');
		link.setAttribute('aria-current', 'true');
		get('year').textContent = link.textContent;
		get('title').textContent = link.dataset.title;
		document.querySelectorAll('[data-hero="link"]').forEach((a) => (a.href = link.href));

		const cover = coverFor(link);
		if (cover.decode) await cover.decode().catch(() => {});
		if (mine !== turn) return;
		if (calm.matches || !holder.animate) return holder.replaceChildren(cover);
		const rest = getComputedStyle(holder).transform;
		await holder.animate([{ transform: rest }, { transform: 'rotateY(-90deg)' }], { duration: 220, easing: 'ease-in' }).finished;
		if (mine !== turn) return;
		holder.replaceChildren(cover);
		holder.animate([{ transform: 'rotateY(80deg)' }, { transform: 'rotateY(-24deg) rotateX(3deg)' }], { duration: 480, easing: 'cubic-bezier(.2,.7,.2,1)' });
	}

	rail.addEventListener('click', (e) => {
		const link = e.target.closest('a');
		if (!link || e.ctrlKey || e.metaKey || e.shiftKey) return;
		e.preventDefault();
		if (!link.hasAttribute('aria-current')) choose(link);
	});
})();
