# Twitter Helper

A userscript that adds a download button next to Share on X (Twitter). Save photos, videos, and GIFs individually or download a whole post as a ZIP.

## Install

1. Install [Tampermonkey](https://www.tampermonkey.net/).
2. Copy the contents of [index.js](https://raw.githubusercontent.com/hilja/twitter-helper/main/index.js).
3. In Tampermonkey, create a new script, replace the template with the copied code, and save.
4. Reload [X](https://x.com/) and open a post with media.

## Settings

Open **Twitter/X Media Downloader → Settings** in Tampermonkey to change filenames, ZIP packaging, and download history. You can also export your history as Markdown from the script menu.

To save media under your browser’s downloads folder, set Tampermonkey’s **Download Mode** to **Browser API** and enter a subfolder such as `X/Media` in the script settings. Leave it blank to use the browser default.

Based on [ChinaGodMan’s Twitter Media Downloader](https://github.com/ChinaGodMan/UserScripts/tree/main/twitter-media-downloader). Licensed under the [MIT License](LICENSE).
