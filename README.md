# Vartha Bharati Magazine

A WordPress plugin that adds a separate magazine page with a year picker, and a flipbook reader with page-turning animation and sound.

## Install

1. Zip the `vartha-bharati-magazine` folder.
2. In WordPress, go to Plugins > Add New > Upload Plugin, choose the zip and activate it.
3. The magazine page is at `https://your-site/magazine/`.

If the page says "not found", open Settings > Permalinks and press Save once. Permalinks must not be set to "Plain".

## Add a magazine

Magazines > Add magazine: type the name and year, choose the PDF, publish. The cover is made from the first page. The address is the year, for example `/magazine/2026/`. A second magazine in the same year gets `/magazine/2026-2/`.

- Export the PDF as single pages, not two-page spreads.
- The form shows the largest file your hosting accepts. Ask your host to raise `upload_max_filesize` and `post_max_size` if your PDFs are bigger.
- The reader downloads a PDF in parts, so long magazines open quickly. This needs a host that supports range requests, which Apache and nginx do by default.

## Change things

- Magazines > Settings: logo, page-turning sound, main website link, download button, and using the magazine page as the home page (for a site such as `magazine.example.com`).
- Kannada wording: `includes/strings.php`.
- Colours: the first lines of `assets/css/magazine.css`.

## Included libraries

[StPageFlip](https://github.com/Nodlik/StPageFlip) 2.0.7 (MIT), [PDF.js](https://mozilla.github.io/pdf.js/) 5.7.284 legacy build (Apache 2.0), [Anek Kannada](https://github.com/EkType/Anek) (OFL). PDF.js files are renamed from `.mjs` to `.js` because many hosts serve `.mjs` with a type browsers refuse.
