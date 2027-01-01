# Vartha Bharati Magazine

A magazine page with a year picker, and a flipbook reader with page-turning animation and sound. It comes in two forms with the same features; install one:

- **Theme** (`vartha-bharati-theme`): a complete magazine website. The magazine page is the home page. Use it on a site made only for the magazine, such as `magazine.example.com`.
- **Plugin** (`vartha-bharati-magazine`): adds the magazine page to a site that keeps its own theme.

## Install

Run `./build.sh` to make both zips in `dist/`.

- Theme: Appearance > Themes > Add New Theme > Upload Theme, then activate. Add a header menu under Appearance > Menus if you want one.
- Plugin: Plugins > Add New > Upload Plugin, then activate.

The magazine page is at `https://your-site/magazine/`, and with the theme also at the home page.

If the page says "not found", open Settings > Permalinks and press Save once. Permalinks must not be set to "Plain".

## Add a magazine

Magazines > Add magazine: type the name and year, choose the PDF, publish. The cover is made from the first page. The address is the year, for example `/magazine/2026/`. A second magazine in the same year gets `/magazine/2026-2/`.

- Export the PDF as single pages, not two-page spreads.
- Any file size works. Files over 40 MB are first turned into a lighter web version in the editor's browser (one 2000 pixel wide JPEG per page), then sent in pieces of up to 4 MB, so the hosting's upload limits do not need changing. Use a computer, not a phone, for this. The original file is not uploaded.
- The reader downloads a PDF in parts, so long magazines open quickly. This needs a host that supports range requests, which Apache and nginx do by default.

The magazine page shows a working flipbook of the chosen year. It loads only the first three pages until a reader turns one. If it cannot load, the still cover stays and opens the full reader.

## Change things

- Magazines > Settings: logo, page-turning sound, main website link, download button, and using the magazine page as the home page (for a site such as `magazine.example.com`).
- Kannada wording: `includes/strings.php`.
- Colours: the first lines of `assets/css/magazine.css`.

## Included libraries

[StPageFlip](https://github.com/Nodlik/StPageFlip) 2.0.7 (MIT), [PDF.js](https://mozilla.github.io/pdf.js/) 5.7.284 legacy build (Apache 2.0), [Anek Kannada](https://github.com/EkType/Anek) (OFL). PDF.js files are renamed from `.mjs` to `.js` because many hosts serve `.mjs` with a type browsers refuse.
