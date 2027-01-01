#!/bin/sh
# Makes the two installable zips in dist/: the theme (complete site) and the plugin (for a site that keeps its own theme).
set -e
cd "$(dirname "$0")"
rm -rf dist && mkdir dist
cp -R vartha-bharati-theme dist/vartha-bharati-theme
cp -R vartha-bharati-magazine dist/vartha-bharati-theme/magazine
(cd dist && zip -qr vartha-bharati-theme.zip vartha-bharati-theme && rm -r vartha-bharati-theme)
zip -qr dist/vartha-bharati-magazine-plugin.zip vartha-bharati-magazine
ls -lh dist
