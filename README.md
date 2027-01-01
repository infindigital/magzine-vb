# Vartha Bharati Magazine

A magazine page, and a flipbook reader with page-turning animation and sound. It comes in two forms with the same features; install one:

- **Theme** (`vartha-bharati-theme`): a complete magazine website. The magazine page is the home page. Use it on a site made only for the magazine, such as `magazine.example.com`.
- **Plugin** (`vartha-bharati-magazine`): adds the magazine page to a site that keeps its own theme.

## Install

Run `./build.sh` to make both zips in `dist/`.

- Theme: Appearance > Themes > Add New Theme > Upload Theme, then activate. Add a header menu under Appearance > Menus if you want one.
- Plugin: Plugins > Add New > Upload Plugin, then activate.

The magazine page is at `https://your-site/magazine/`, and with the theme also at the home page.

If the page says "not found", open Settings > Permalinks and press Save once. Permalinks must not be set to "Plain".

## Add a magazine

Magazines > Add magazine: type the name and year, choose the PDF, publish. The cover is made from the first page. The year only sets the order and is never shown to readers. The name is the big heading on the home page; "24th Year Annual Issue" is shown as 'ವಾರ್ತಾಭಾರತಿ' 24ನೇ ವಾರ್ಷಿಕ ವಿಶೇಷಾಂಕ, with any number. The address comes from the number in the name, for example `/magazine/24/`.

- Export the PDF as single pages, not two-page spreads.
- Any file size works. Files over 40 MB are first turned into a lighter web version in the editor's browser (one 2000 pixel wide JPEG per page), then sent in pieces of up to 4 MB, so the hosting's upload limits do not need changing. Use a computer, not a phone, for this. The original file is not uploaded.
- After an upload the editor's computer also makes "fast pages": a 1440 pixel picture and a thumbnail of every page, stored in `uploads/vbm-pages/`. The reader shows these, and uses the PDF only to draw enlarged pages sharply. For magazines added before version 1.4.0, open the magazine and press "Make fast pages" once. A 310-page issue took about 110 MB and 3 minutes. They are deleted together with the PDF.
- The reader downloads a PDF in parts, so long magazines open quickly. This needs a host that supports range requests, which Apache and nginx do by default.

## Change things

- Magazines > Settings: name of the publication, logo, page-turning sound, main website link, download button, and using the magazine page as the home page (for a site such as `magazine.example.com`).
- Pages also turn by clicking an outer corner, or by themselves with autoplay (speed under Magazines > Settings).
- Table of contents: typed in the magazine form, one line each: `16 Title | Writer`. PDF bookmarks fill it in when there are any.
- Search: the editor's computer reads the text from the original PDF; old Shree-Lipi fonts are turned into Unicode (`assets/js/shree.js`). A PDF with only pictures cannot be searched.
- Print: the open pages or up to 40 pages at a time. Can be switched off in the settings.
- Readers can crop part of a page with the crop button, then save or share it as a picture.
- Kannada wording: `includes/strings.php`.
- Colours: the first lines of `assets/css/magazine.css`.

## Included libraries

[StPageFlip](https://github.com/Nodlik/StPageFlip) 2.0.7 (MIT), [PDF.js](https://mozilla.github.io/pdf.js/) 5.7.284 legacy build (Apache 2.0), [Anek Kannada](https://github.com/EkType/Anek) (OFL). PDF.js files are renamed from `.mjs` to `.js` because many hosts serve `.mjs` with a type browsers refuse.
