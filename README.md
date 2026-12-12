# Twitter Helper

A userscript that adds a download button next to Share on X (Twitter). Save photos, videos, and GIFs individually or download a whole post as a ZIP.

## Install

**[Install Twitter Helper](https://raw.githubusercontent.com/hilja/twitter-helper/main/twitter-helper.user.js)**

If you don’t have [Tampermonkey](https://www.tampermonkey.net/) yet, install it first. Click the link above, confirm **Install** in Tampermonkey, then reload [X](https://x.com/).

## Settings

Open **Twitter/X Media Downloader → Settings** in Tampermonkey to change filenames, ZIP packaging, and download history. You can also export your history as Markdown from the script menu.

To save media under your browser’s downloads folder, set Tampermonkey’s **Download Mode** to **Browser API** and enter a subfolder such as `X/Media` in the script settings. Leave it blank to use the browser default.

Based on [ChinaGodMan’s Twitter Media Downloader](https://github.com/ChinaGodMan/UserScripts/tree/main/twitter-media-downloader). Licensed under the [MIT License](LICENSE).
