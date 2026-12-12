# Twitter Helper

A userscript that adds a download button next to Share on X (Twitter). Save photos, videos, and GIFs individually or download a whole post as a ZIP.

## Install

**[Install Twitter Helper](https://raw.githubusercontent.com/hilja/twitter-helper/main/twitter-helper.user.js)**

Install [Violentmonkey](https://violentmonkey.github.io/get-it/) or [Tampermonkey](https://www.tampermonkey.net/) first. Click **Install Twitter Helper** above, confirm the installation in your userscript manager, then reload [X](https://x.com/).

## Settings

On X, open Violentmonkey or Tampermonkey and select **Twitter/X Media Downloader → Settings** to change filenames, ZIP packaging, and download history. You can also export your history as Markdown from the script menu.

### Download folder

Leave **Download subfolder** blank to use the browser default. To save files in a folder such as `Downloads/X/Media`, first enable browser downloads in your userscript manager.

- **Violentmonkey** — In Settings, enable **Use browser download API** and grant the requested permission.
- **Tampermonkey** — In Settings, set **Download Mode** to **Browser API**.

Then enter `X/Media` in Twitter Helper’s **Download subfolder** field and click **Save**.

Based on [ChinaGodMan’s Twitter Media Downloader](https://github.com/ChinaGodMan/UserScripts/tree/main/twitter-media-downloader). Licensed under the [MIT License](LICENSE).
