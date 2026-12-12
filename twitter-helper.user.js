// ==UserScript==
// @name               Twitter/X Media Downloader
// @description        Download videos/pictures with one click | Automatically package them into a ZIP file for batch download
// @author             goemon2017,天音,Tiande,molanp,人民的勤务员 <china.qinwuyuan@gmail.com>
// @namespace          https://github.com/ChinaGodMan/UserScripts
// @supportURL         https://github.com/hilja/twitter-helper/issues
// @homepageURL        https://github.com/hilja/twitter-helper
// @license            MIT
// @icon               https://raw.githubusercontent.com/ChinaGodMan/UserScriptsHistory/main/scriptsIcon/x.svg
// @compatible         chrome
// @compatible         firefox
// @compatible         edge
// @compatible         opera
// @compatible         safari
// @compatible         kiwi
// @compatible         qq
// @compatible         via
// @compatible         brave
// @grant              GM_registerMenuCommand
// @grant              GM_setValue
// @grant              GM_getValue
// @grant              GM_download
// @match              https://x.com/*
// @match              https://twitter.com/*
// @version            2026.12.12.4
// @created            2025-03-11 08:11:29
// @modified           2026-12-12
// @require            https://cdnjs.cloudflare.com/ajax/libs/jszip/3.7.1/jszip.min.js
// @updateURL          https://raw.githubusercontent.com/hilja/twitter-helper/main/twitter-helper.user.js
// @downloadURL        https://raw.githubusercontent.com/hilja/twitter-helper/main/twitter-helper.user.js
// ==/UserScript==

// Copyright © 2024 - 2025 ChinaGodMan & molanp,Inc
// Fix contributed by goemon2017 at https://greasyfork.org/scripts/423001/discussions/296626#comment-589742

const filename = 'twitter_{user-name}(@{user-id})_{date-time}_{status-id}_{file-type}'
const invalid_chars = { '\\': '＼', '/': '／', '|': '｜', '<': '＜', '>': '＞', ':': '：', '*': '＊', '?': '？', '"': '＂', '\u200b': '', '\u200c': '', '\u200d': '', '\u2060': '', '\ufeff': '', '🔞': '' }
const TMD = (function () {
    let host, history
    return {
        init: function () {
            GM_registerMenuCommand('Settings', this.settings)
            GM_registerMenuCommand('Export History (Markdown)', async () => this.exportHistory())
            host = location.hostname
            const oldHistory = this.storage_obsolete()
            if (oldHistory.length) {
                this.storage(oldHistory)
                this.storage_obsolete(true)
            }
            history = this.storage()
            document.head.insertAdjacentHTML('beforeend', '<style>' + this.css + '</style>')
            const observer = new MutationObserver(mutations => {
                for (const mutation of mutations) {
                    if (mutation.type === 'attributes') this.detect(mutation.target)
                    else mutation.addedNodes.forEach(node => this.detect(node))
                }
            })
            observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ['href'] })
            this.detect(document.body)
        },
        exportHistory: async function () {
            try {
                const history = await GM_getValue('download_history', [])
                if (!history || !Array.isArray(history) || history.length === 0) {
                    return
                }
                const markdownContent = '# Twitter/X Media Downloader history\n\n' +
                    (await Promise.all(history.map(id =>
                        this.generateMarkdown(id).catch(() => this.generateMarkdown(id, false))
                    ))).join('\n')
                const blob = new Blob([markdownContent], { type: 'text/markdown;charset=utf-8' })
                const link = document.createElement('a')
                link.href = URL.createObjectURL(blob)
                link.download = `twitter_download_history_(${history.length}).md`
                document.body.appendChild(link)
                try {
                    link.click()
                } finally {
                    setTimeout(() => {
                        link.remove()
                        URL.revokeObjectURL(link.href)
                    }, 100)
                }
            } catch (error) {
                console.error('An error occurred while exporting Markdown history:', error)
                alert('An error occurred while exporting Markdown history, please check the console for details.')
            }
        },
        generateMarkdown: async function (tweet_id, fetch = true) {
            if (!fetch) return `[Tweet ${tweet_id}](https://x.com/i/web/status/${tweet_id})\n`
            let json = await this.fetchJson(tweet_id)
            let quoted = this.quotedTweet(json)
            let post = quoted?.legacy ? quoted : json
            let tweet = post.legacy
            let user = this.tweetUser(post)
            let user_name = user.name.replace(/([\\/|*?:"\u200b-\u200d\u2060\ufeff]|🔞)/g, v => invalid_chars[v])
            let full_text = tweet.full_text.split('\n').join(' ').replace(/\s*https:\/\/t\.co\/\w+/g, '').replace(/[\\/|<>*?:"\u200b-\u200d\u2060\ufeff]/g, v => invalid_chars[v])
            return `[${user_name} (@${user.screen_name})](https://x.com/i/web/status/${tweet_id})\n>  ${full_text}\n`
        },
        detect: function (node) {
            if (node.nodeType !== 1 || node.closest('.tmd-down')) return
            let article = node.closest('article')
            if (article) this.addButtonTo(article)
            node.querySelectorAll('article').forEach(article => this.addButtonTo(article))
            let listitem = node.closest('li[role="listitem"]')
            if (listitem) this.addButtonToMedia([listitem])
            this.addButtonToMedia(node.querySelectorAll('li[role="listitem"]'))
        },
        downloadButton: function (container, kind, status_id, index) {
            const existing = container.querySelector(`:scope > .${kind}[data-index="${index ?? ''}"]`)
            if (existing?.dataset.statusId === status_id) return
            existing?.remove()
            const btn = document.createElement('button')
            btn.type = 'button'
            btn.classList.add('tmd-down', kind)
            btn.dataset.statusId = status_id
            btn.dataset.index = index ?? ''
            btn.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24">' + this.svg + '</svg>'
            const completed = !index && history.includes(status_id)
            this.status(btn, completed ? 'completed' : 'download', completed ? 'Download Completed' : 'Download')
            btn.onclick = e => {
                e.preventDefault()
                e.stopPropagation()
                this.click(btn, status_id, index)
            }
            container.appendChild(btn)
        },
        addButtonTo: function (article) {
            const media_selector = [
                'a[href*="/status/"][href*="/photo/"]',
                'a[href*="/status/"][href*="/video/"]',
                'video',
                '[role="group"][data-press-control]',
                '[data-testid="videoComponent"]',
                '[data-testid="tweetPhoto"]',
                'div[role="progressbar"]',
                'button[data-testid="playButton"]',
                'a[href="/settings/content_you_see"]', // Hidden content
                'div.media-image-container',
                'div.media-preview-container',
                'div[aria-labelledby]>div:first-child>div[role="button"][tabindex="0"]' // Experimental audio support
            ]
            if (!article.querySelector(media_selector.join(','))) return
            const status_link = article.querySelector('a[href*="/status/"][aria-current="page"]')
                || article.querySelector('a[href*="/status/"][id$="-time"]')
                || article.querySelector('a[href*="/status/"] time')?.closest('a')
                || article.querySelector('a[href*="/status/"]')
            let status_id = this.statusId(status_link?.href)
            if (!status_id && article === document.querySelector('article')) {
                status_id = this.statusId(location.pathname)
            }
            if (!status_id) return
            // X groups Bookmark and Share together. Video controls also use role="group".
            const actions = article.querySelector('[data-engagement-action="share"]')?.parentElement
                || article.querySelector('[data-testid="reply"], [data-testid="like"], [data-testid="unlike"]')?.closest('[role="group"]')
                || article.querySelector('ul.tweet-actions, ul.tweet-detail-actions')
            if (actions) this.downloadButton(actions, 'tmd-action', status_id)

            const imgs = article.querySelectorAll('a[href*="/status/"][href*="/photo/"]')
            if (imgs.length > 1) {
                imgs.forEach(img => {
                    let index = img.href.match(/\/photo\/(\d+)(?=[/?#]|$)/)?.[1]
                    if (!index) return
                    this.downloadButton(img.parentElement, 'tmd-img', status_id, index)
                })
            }
        },
        statusId: function (url) {
            return url?.match(/\/status\/(\d+)(?=[/?#]|$)/)?.[1]
        },
        addButtonToMedia: function (listitems) {
            listitems.forEach(li => {
                let status_id = this.statusId(li.querySelector('a[href*="/status/"]')?.href)
                if (!status_id) return
                this.downloadButton(li, 'tmd-media', status_id)
            })
        },
        selectTweetDialog: function (originalUser, quotedUser) {
            return new Promise((resolve) => {
                const overlay = document.createElement('div')
                overlay.style.cssText = `
                    position: fixed;
                    left: 0;
                    top: 0;
                    width: 100%;
                    height: 100%;
                    background-color: rgba(0, 0, 0, 0.7);
                    z-index: 10000;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                `

                const dialog = document.createElement('div')
                dialog.style.cssText = `
                    background: white;
                    border-radius: 16px;
                    padding: 24px;
                    width: 400px;
                    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
                    font-family: system-ui, -apple-system, sans-serif;
                `

                const title = document.createElement('h3')
                title.textContent = 'Select media to download'
                title.style.cssText = `
                    margin-top: 0;
                    margin-bottom: 20px;
                    text-align: center;
                    color: #0f1419;
                `

                const buttonsContainer = document.createElement('div')
                buttonsContainer.style.cssText = `
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                `

                const originalBtn = document.createElement('button')
                originalBtn.textContent = `Original Tweet (by ${originalUser})`
                originalBtn.style.cssText = `
                    background: #1DA1F2;
                    color: white;
                    border: none;
                    border-radius: 50px;
                    padding: 16px;
                    font-size: 16px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: background 0.2s;
                `
                originalBtn.addEventListener('mouseenter', () => {
                    originalBtn.style.background = '#1a91da'
                })
                originalBtn.addEventListener('mouseleave', () => {
                    originalBtn.style.background = '#1DA1F2'
                })
                originalBtn.addEventListener('click', () => {
                    resolve('original')
                    document.body.removeChild(overlay)
                })

                const quotedBtn = document.createElement('button')
                quotedBtn.textContent = `Quoted Tweet (by ${quotedUser})`
                quotedBtn.style.cssText = `
                    background: #fff;
                    color: #1DA1F2;
                    border: 2px solid #1DA1F2;
                    border-radius: 50px;
                    padding: 16px;
                    font-size: 16px;
                    font-weight: 600;
                    cursor: pointer;
                    transition: all 0.2s;
                `
                quotedBtn.addEventListener('mouseenter', () => {
                    quotedBtn.style.background = '#f0f8ff'
                })
                quotedBtn.addEventListener('mouseleave', () => {
                    quotedBtn.style.background = '#fff'
                })
                quotedBtn.addEventListener('click', () => {
                    resolve('quoted')
                    document.body.removeChild(overlay)
                })

                const cancelBtn = document.createElement('button')
                cancelBtn.textContent = 'Cancel'
                cancelBtn.style.cssText = `
                    background: transparent;
                    color: #657786;
                    border: none;
                    padding: 12px;
                    font-size: 14px;
                    cursor: pointer;
                    margin-top: 8px;
                `
                cancelBtn.addEventListener('click', () => {
                    resolve(null)
                    document.body.removeChild(overlay)
                })

                buttonsContainer.appendChild(originalBtn)
                buttonsContainer.appendChild(quotedBtn)
                buttonsContainer.appendChild(cancelBtn)
                dialog.appendChild(title)
                dialog.appendChild(buttonsContainer)
                overlay.appendChild(dialog)
                document.body.appendChild(overlay)

                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) {
                        resolve(null)
                        document.body.removeChild(overlay)
                    }
                })
            })
        },
        quotedTweet: function (post) {
            const result = post.quoted_status_result?.result
            return result?.tweet ?? result
        },
        tweetUser: function (post) {
            const result = post.core?.user_results?.result
            return {
                name: result?.legacy?.name ?? result?.core?.name ?? '',
                screen_name: result?.legacy?.screen_name ?? result?.core?.screen_name ?? ''
            }
        },
        tweetMedia: function (post) {
            const tweet = post?.legacy
            if (Array.isArray(tweet?.extended_entities?.media) && tweet.extended_entities.media.length) {
                return tweet.extended_entities.media
            }
            return Array.isArray(tweet?.media) ? tweet.media : []
        },
        click: async function (btn, status_id, index) {
            if (btn.classList.contains('loading')) return
            this.status(btn, 'loading')
            try {
                const out = GM_getValue('filename', filename).split('\n').join('')
                const save_history = GM_getValue('save_history', true)
                const original = await this.fetchJson(status_id)
                const quoted = this.quotedTweet(original)
                let post = original
                if (this.tweetMedia(quoted).length) {
                    const originalUser = this.tweetUser(original)
                    const quotedUser = this.tweetUser(quoted)
                    const choice = await this.selectTweetDialog(
                        `${originalUser.name} @${originalUser.screen_name}`,
                        `${quotedUser.name} @${quotedUser.screen_name}`
                    )
                    if (!choice) {
                        this.status(btn, 'download', 'Download')
                        return
                    }
                    if (choice === 'quoted') post = quoted
                }

                let medias = this.tweetMedia(post)
                if (index !== undefined) {
                    const media = medias[Number(index) - 1]
                    medias = media ? [media] : []
                }
                if (!medias.length) throw new Error('MEDIA_NOT_FOUND')

                const tweet = post.legacy
                const user = this.tweetUser(post)
                const datetime = out.match(/\{date-time(?:-local)?:([^{}]+)\}/)?.[1]
                    ?.replace(/[\\/|<>*?:"]/g, v => invalid_chars[v]) ?? 'YYYYMMDD-hhmmss'
                const info = {
                    'status-id': status_id,
                    'user-name': user.name.replace(/([\\/|*?:"\u200b-\u200d\u2060\ufeff]|🔞)/g, v => invalid_chars[v]),
                    'user-id': user.screen_name,
                    'date-time': this.formatDate(tweet.created_at, datetime),
                    'date-time-local': this.formatDate(tweet.created_at, datetime, true),
                    'full-text': (tweet.full_text ?? '').split('\n').join(' ').replace(/\s*https:\/\/t\.co\/\w+/g, '').replace(/[\\/|<>*?:"\u200b-\u200d\u2060\ufeff]/g, v => invalid_chars[v])
                }
                const tasks = medias.map((media, i) => {
                    const url = media.type === 'photo'
                        ? media.media_url_https && media.media_url_https + ':orig'
                        : media.video_info?.variants?.filter(variant => variant.content_type === 'video/mp4' && variant.url)
                            .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))[0]?.url
                    if (!url) throw new Error('MEDIA_URL_NOT_FOUND')
                    const file = url.split('/').pop().split(/[:?]/).shift()
                    const suffix = (medias.length > 1 || index !== undefined) && !out.includes('{file-name}')
                        ? '-' + (index === undefined ? i : Number(index) - 1)
                        : ''
                    const values = {
                        ...info,
                        url,
                        file,
                        'file-name': file.split('.').shift(),
                        'file-ext': file.split('.').pop(),
                        'file-type': media.type.replace('animated_', '')
                    }
                    const name = (out.replace(/\.?\{file-ext\}/, '') + suffix + '.{file-ext}')
                        .replace(/\{([^{}:]+)(:[^{}]+)?\}/g, (_, key) => values[key])
                    return { url, name }
                })
                await this.downloader.add(tasks, GM_getValue('enable_packaging', true))
                if (save_history) history = this.storage(status_id)
                this.status(btn, 'completed', 'Download Completed')
            } catch (error) {
                this.status(btn, 'failed', error?.message || 'Download failed')
            }
        },
        downloader: (function () {
            let queued = 0, thread = 0, failed = 0, notifier, has_failed = false
            return {
                add: async function (tasks, enable_packaging) {
                    const folder = GM_getValue('download_folder', '')
                    const zip = enable_packaging && tasks.length > 1 ? new JSZip() : null
                    queued += tasks.length
                    const results = await Promise.allSettled(tasks.map(task => {
                        queued--
                        return this.track(async () => {
                            if (zip) {
                                const response = await fetch(task.url)
                                if (!response.ok) throw new Error(`HTTP ${response.status}`)
                                zip.file(task.name, await response.arrayBuffer())
                            } else {
                                await this.downloadFile(task.url, task.name, folder)
                            }
                        })
                    }))
                    const failure = results.find(result => result.status === 'rejected')
                    if (failure) throw failure.reason
                    if (zip) {
                        await this.track(async () => {
                            const blob = await zip.generateAsync({ type: 'blob' })
                            const name = `${tasks[0].name}.zip`
                            // A link's download attribute cannot specify a subfolder.
                            if (folder && typeof GM_info !== 'undefined' && GM_info.scriptHandler === 'Tampermonkey') {
                                return this.downloadFile(blob, name, folder)
                            }
                            const url = URL.createObjectURL(blob)
                            let link
                            try {
                                if (folder || /firefox/i.test(navigator.userAgent)) {
                                    await this.downloadFile(url, name, folder)
                                } else {
                                    link = document.createElement('a')
                                    link.href = url
                                    link.download = name
                                    document.body.appendChild(link)
                                    link.click()
                                }
                            } finally {
                                setTimeout(() => {
                                    link?.remove()
                                    URL.revokeObjectURL(url)
                                }, 100)
                            }
                        })
                    }
                },
                downloadFile: function (url, name, folder) {
                    return new Promise((resolve, reject) => {
                        GM_download({
                            url,
                            name: folder ? folder + '/' + name : name,
                            ...(folder && { saveAs: false }),
                            onload: resolve,
                            onerror: result => reject(new Error(result?.details?.current || result?.statusText ||
                                (result?.status ? `HTTP ${result.status}` : 'Download failed'))),
                            onabort: () => reject(new Error('Download aborted')),
                            ontimeout: () => reject(new Error('Download timed out'))
                        })
                    })
                },
                track: async function (download) {
                    thread++
                    this.update()
                    try {
                        await download()
                    } catch (error) {
                        failed++
                        throw error
                    } finally {
                        thread--
                        this.update()
                    }
                },
                update: function () {
                    if (!notifier) {
                        notifier = document.createElement('div')
                        notifier.title = 'Twitter Media Downloader'
                        notifier.classList.add('tmd-notifier')
                        notifier.innerHTML = '<label>0</label>|<label>0</label>'
                        document.body.appendChild(notifier)
                    }
                    if (failed > 0 && !has_failed) {
                        has_failed = true
                        notifier.innerHTML += '|'
                        let clear = document.createElement('label')
                        notifier.appendChild(clear)
                        clear.onclick = () => {
                            notifier.innerHTML = '<label>0</label>|<label>0</label>'
                            failed = 0
                            has_failed = false
                            this.update()
                        }
                    }
                    notifier.firstChild.innerText = thread
                    notifier.firstChild.nextElementSibling.innerText = queued
                    if (failed > 0) notifier.lastChild.innerText = failed
                    if (thread > 0 || queued > 0 || failed > 0) notifier.classList.add('running')
                    else notifier.classList.remove('running')
                }
            }
        })(),
        status: function (btn, css, title, style) {
            if (css) {
                btn.classList.remove('download', 'completed', 'loading', 'failed')
                btn.classList.add(css)
            }
            if (title) btn.title = title
            if (style) btn.style.cssText = style
        },
        settings: async function () {
            const $element = (parent, tag, style, content, css) => {
                let el = document.createElement(tag)
                if (style) el.style.cssText = style
                if (typeof content !== 'undefined') {
                    if (tag == 'input') {
                        if (content == 'checkbox') el.type = content
                        else el.value = content
                    } else if (tag === 'textarea') el.value = content
                    else el.innerHTML = content
                }
                if (css) css.split(' ').forEach(c => el.classList.add(c))
                parent.appendChild(el)
                return el
            }
            let wapper = $element(document.body, 'div', 'position: fixed; left: 0px; top: 0px; width: 100%; height: 100%; background-color: #0009; z-index: 10000;')
            let wapper_close
            wapper.onmousedown = e => {
                wapper_close = e.target == wapper
            }
            wapper.onmouseup = e => {
                if (wapper_close && e.target == wapper) wapper.remove()
            }
            let dialog = $element(wapper, 'div', 'position: absolute; left: 50%; top: 50%; transform: translateX(-50%) translateY(-50%); width: fit-content; width: -moz-fit-content; max-height: 95vh; max-width: 95vw; overflow: auto; background-color: #f3f3f3; border: 1px solid #ccc; border-radius: 10px; color: black;')
            let title = $element(dialog, 'h3', 'margin: 10px 20px;', 'Download Settings')
            let options = $element(dialog, 'div', 'margin: 10px; border: 1px solid #ccc; border-radius: 5px;')
            let save_history_label = $element(options, 'label', 'display: block; margin: 10px;', 'Remember download history')
            let save_history_input = $element(save_history_label, 'input', 'float: left;', 'checkbox')
            save_history_input.checked = await GM_getValue('save_history', true)
            save_history_input.onchange = () => {
                GM_setValue('save_history', save_history_input.checked)
            }
            let clear_history = $element(save_history_label, 'label', 'display: inline-block; margin: 0 10px; color: blue;', '(Clear)')
            clear_history.onclick = () => {
                if (confirm('Clear download history?')) {
                    history = []
                    GM_setValue('download_history', [])
                }
            }
            let show_enable_packaging = $element(options, 'label', 'display: block; margin: 10px;', 'Package multiple files into a ZIP')
            let show_enable_packaging_input = $element(show_enable_packaging, 'input', 'float: left;', 'checkbox')
            show_enable_packaging_input.checked = await GM_getValue('enable_packaging', true)
            show_enable_packaging_input.onchange = () => {
                GM_setValue('enable_packaging', show_enable_packaging_input.checked)
            }
            let filename_div = $element(dialog, 'div', 'margin: 10px; border: 1px solid #ccc; border-radius: 5px;')
            const folderLabel = $element(filename_div, 'label', 'display: block; margin: 10px 15px;', 'Download subfolder (optional)')
            const folderInput = $element(folderLabel, 'input', 'display: block; width: 100%; box-sizing: border-box; padding: 5px; border: 1px solid #ccc; background: white; color: black;')
            folderInput.placeholder = 'X/Media'
            folderInput.value = await GM_getValue('download_folder', '')
            folderInput.oninput = () => folderInput.setCustomValidity('')
            const folderHint = typeof GM_info !== 'undefined' && GM_info.scriptHandler === 'Violentmonkey'
                ? 'In Violentmonkey, enable “Use browser download API” and grant the requested permission.'
                : 'In Tampermonkey, set Download Mode to Browser API.'
            $element(folderLabel, 'small', 'display: block; max-width: 500px; margin-top: 4px;', 'Relative to your browser’s downloads folder. ' + folderHint)
            let filename_label = $element(filename_div, 'label', 'display: block; margin: 10px 15px;', 'File Name Pattern')
            let filename_input = $element(filename_label, 'textarea', 'display: block; min-width: 500px; max-width: 500px; min-height: 100px; font-size: inherit; background: white; color: black;', await GM_getValue('filename', filename))
            let filename_tags = $element(filename_div, 'label', 'display: table; margin: 10px;', `
<span class="tmd-tag" title="user name">{user-name}</span>
<span class="tmd-tag" title="The user name after @ sign.">{user-id}</span>
<span class="tmd-tag" title="example: 1234567890987654321">{status-id}</span>
<span class="tmd-tag" title="{date-time} : Posted time in UTC.\n{date-time-local} : Your local time zone.\n\nDefault:\nYYYYMMDD-hhmmss => 20201231-235959\n\nExample of custom:\n{date-time:DD-MMM-YY hh.mm} => 31-DEC-21 23.59">{date-time}</span><br>
<span class="tmd-tag" title="Text content in tweet.">{full-text}</span>
<span class="tmd-tag" title="Type of &#34;video&#34; or &#34;photo&#34; or &#34;gif&#34;.">{file-type}</span>
<span class="tmd-tag" title="Original filename from URL.">{file-name}</span>
`)
            filename_input.selectionStart = filename_input.value.length
            filename_tags.querySelectorAll('.tmd-tag').forEach(tag => {
                tag.onclick = () => {
                    let ss = filename_input.selectionStart
                    let se = filename_input.selectionEnd
                    filename_input.value = filename_input.value.substring(0, ss) + tag.innerText + filename_input.value.substring(se)
                    filename_input.selectionStart = ss + tag.innerText.length
                    filename_input.selectionEnd = ss + tag.innerText.length
                    filename_input.focus()
                }
            })
            let btn_save = $element(title, 'label', 'float: right;', 'Save', 'tmd-btn')
            btn_save.onclick = async () => {
                const folder = folderInput.value.trim().replace(/\\/g, '/').replace(/([^/])\/+$/, '$1')
                if (folder && folder.split('/').some(part => !part.trim() || /[. ]$|[<>:"|?*\x00-\x1f]/.test(part))) {
                    folderInput.setCustomValidity('Enter a relative folder such as X/Media, without special characters or ..')
                    folderInput.reportValidity()
                    return
                }
                await GM_setValue('download_folder', folder)
                await GM_setValue('filename', filename_input.value)
                wapper.remove()
            }
        },
        fetchJson: async function (status_id) {
            let base_url = `https://${host}/i/api/graphql/2ICDjqPd81tulZcYrtpTuQ/TweetResultByRestId`
            let variables = {
                'tweetId': status_id,
                'with_rux_injections': false,
                'includePromotedContent': true,
                'withCommunity': true,
                'withQuickPromoteEligibilityTweetFields': true,
                'withBirdwatchNotes': true,
                'withVoice': true,
                'withV2Timeline': true
            }
            let features = {
                'articles_preview_enabled': true,
                'c9s_tweet_anatomy_moderator_badge_enabled': true,
                'communities_web_enable_tweet_community_results_fetch': false,
                'creator_subscriptions_quote_tweet_preview_enabled': false,
                'creator_subscriptions_tweet_preview_api_enabled': false,
                'freedom_of_speech_not_reach_fetch_enabled': true,
                'graphql_is_translatable_rweb_tweet_is_translatable_enabled': true,
                'longform_notetweets_consumption_enabled': false,
                'longform_notetweets_inline_media_enabled': true,
                'longform_notetweets_rich_text_read_enabled': false,
                'premium_content_api_read_enabled': false,
                'profile_label_improvements_pcf_label_in_post_enabled': true,
                'responsive_web_edit_tweet_api_enabled': false,
                'responsive_web_enhance_cards_enabled': false,
                'responsive_web_graphql_exclude_directive_enabled': false,
                'responsive_web_graphql_skip_user_profile_image_extensions_enabled': false,
                'responsive_web_graphql_timeline_navigation_enabled': false,
                'responsive_web_grok_analysis_button_from_backend': false,
                'responsive_web_grok_analyze_button_fetch_trends_enabled': false,
                'responsive_web_grok_analyze_post_followups_enabled': false,
                'responsive_web_grok_image_annotation_enabled': false,
                'responsive_web_grok_share_attachment_enabled': false,
                'responsive_web_grok_show_grok_translated_post': false,
                'responsive_web_jetfuel_frame': false,
                'responsive_web_media_download_video_enabled': false,
                'responsive_web_twitter_article_tweet_consumption_enabled': true,
                'rweb_tipjar_consumption_enabled': true,
                'rweb_video_screen_enabled': false,
                'standardized_nudges_misinfo': true,
                'tweet_awards_web_tipping_enabled': false,
                'tweet_with_visibility_results_prefer_gql_limited_actions_policy_enabled': true,
                'tweetypie_unmention_optimization_enabled': false,
                'verified_phone_label_enabled': false,
                'view_counts_everywhere_api_enabled': true
            }
            let url = encodeURI(`${base_url}?variables=${JSON.stringify(variables)}&features=${JSON.stringify(features)}`)
            let cookies = this.getCookie()
            let headers = {
                'authorization': 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA',
                'x-twitter-active-user': 'yes',
                'x-twitter-client-language': 'en'
            }
            if (cookies.ct0) headers['x-csrf-token'] = cookies.ct0
            if (cookies.gt && (!cookies.ct0 || cookies.ct0.length === 32)) headers['x-guest-token'] = cookies.gt
            const response = await fetch(url, { headers })
            if (!response.ok) throw new Error(`Tweet lookup failed (HTTP ${response.status})`)
            const detail = await response.json()
            const result = detail.data?.tweetResult?.result
            const post = result?.tweet ?? result
            if (!post?.legacy) throw new Error('TWEET_NOT_FOUND')
            return post
        },
        getCookie: function (name) {
            let cookies = {}
            document.cookie.split(';').filter(n => n.indexOf('=') > 0).forEach(n => {
                n.replace(/^([^=]+)=(.+)$/, (match, name, value) => {
                    cookies[name.trim()] = value.trim()
                })
            })
            return name ? cookies[name] : cookies
        },
        storage: function (value) {
            const data = GM_getValue('download_history', [])
            if (value === undefined) return data
            const updated = [...new Set(data.concat(value))]
            if (updated.length !== data.length || updated.some((id, i) => id !== data[i])) {
                GM_setValue('download_history', updated)
            }
            return updated
        },
        storage_obsolete: function (is_remove) {
            if (is_remove) {
                localStorage.removeItem('history')
                return
            }
            try {
                const data = JSON.parse(localStorage.getItem('history'))
                return Array.isArray(data) ? data : []
            } catch {
                return []
            }
        },
        formatDate: function (i, o, tz) {
            let d = new Date(i)
            if (tz) d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
            let m = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
            let v = {
                YYYY: d.getUTCFullYear().toString(),
                YY: d.getUTCFullYear().toString(),
                MM: d.getUTCMonth() + 1,
                MMM: m[d.getUTCMonth()],
                DD: d.getUTCDate(),
                hh: d.getUTCHours(),
                mm: d.getUTCMinutes(),
                ss: d.getUTCSeconds(),
                h2: d.getUTCHours() % 12,
                ap: d.getUTCHours() < 12 ? 'AM' : 'PM'
            }
            return o.replace(/(YY(YY)?|MMM?|DD|hh|mm|ss|h2|ap)/g, n => ('0' + v[n]).substr(-n.length))
        },

        css: `
button.tmd-down {
    display: inline-flex; align-items: center; justify-content: center; flex: none;
    width: 36px; height: 36px; padding: 0; border: 0; border-radius: 50%;
    cursor: pointer; color: var(--x-fg-secondary, #71767b); background: transparent;
}
.tmd-down svg {width: 19px; height: 19px;}
button.tmd-down:hover {color: #1da1f2; background: rgba(29, 161, 242, 0.1);}
button.tmd-down:active {background: rgba(29, 161, 242, 0.2);}
button.tmd-media, button.tmd-img {
    position: absolute; right: 2px; z-index: 11; width: 30px; height: 30px;
    color: #fff; background: rgba(0, 0, 0, 0.45);
}
button.tmd-media {top: 2px;}
button.tmd-img {bottom: 2px;}
button.tmd-img:hover, button.tmd-media:hover {background: rgba(255, 255, 255, 0.9);}
@media (hover: hover) {
    :not(:hover) > button.tmd-img.download:not(:focus) {opacity: 0;}
}
.tmd-down g {display: none;}
.tmd-down.download g.download, .tmd-down.completed g.completed, .tmd-down.loading g.loading,.tmd-down.failed g.failed {display: unset;}
.tmd-down.loading svg {animation: spin 1s linear infinite;}
@keyframes spin {0% {transform: rotate(0deg);} 100% {transform: rotate(360deg);}}
.tmd-btn {display: inline-block; background-color: #1DA1F2; color: #FFFFFF; padding: 0 20px; border-radius: 99px;}
.tmd-tag {display: inline-block; background-color: #FFFFFF; color: #1DA1F2; padding: 0 10px; border-radius: 10px; border: 1px solid #1DA1F2;  font-weight: bold; margin: 5px;}
.tmd-btn:hover {background-color: rgba(29, 161, 242, 0.9);}
.tmd-tag:hover {background-color: rgba(29, 161, 242, 0.1);}
.tmd-notifier {display: none; position: fixed; left: 16px; bottom: 16px; color: #000; background: #fff; border: 1px solid #ccc; border-radius: 8px; padding: 4px;}
.tmd-notifier.running {display: flex; align-items: center;}
.tmd-notifier label {display: inline-flex; align-items: center; margin: 0 8px;}
.tmd-notifier label:before {content: " "; width: 32px; height: 16px; background-position: center; background-repeat: no-repeat;}
.tmd-notifier label:nth-child(1):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l4,4 q1,1 2,0 l4,-4 M12,3 v11%22 fill=%22none%22 stroke=%22%23666%22 stroke-width=%222%22 stroke-linecap=%22round%22 /></svg>");}
.tmd-notifier label:nth-child(2):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M12,2 a1,1 0 0 1 0,20 a1,1 0 0 1 0,-20 M12,5 v7 h6%22 fill=%22none%22 stroke=%22%23999%22 stroke-width=%222%22 stroke-linejoin=%22round%22 stroke-linecap=%22round%22 /></svg>");}
.tmd-notifier label:nth-child(3):before {background-image:url("data:image/svg+xml;charset=utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22><path d=%22M12,0 a2,2 0 0 0 0,24 a2,2 0 0 0 0,-24%22 fill=%22%23f66%22 stroke=%22none%22 /><path d=%22M14.5,5 a1,1 0 0 0 -5,0 l0.5,9 a1,1 0 0 0 4,0 z M12,17 a2,2 0 0 0 0,5 a2,2 0 0 0 0,-5%22 fill=%22%23fff%22 stroke=%22none%22 /></svg>");}
.tweet-detail-action-item {width: 20% !important;}
`,
        svg: `
<g class="download"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l4,4 q1,1 2,0 l4,-4 M12,3 v11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></g>
<g class="completed"><path d="M3,14 v5 q0,2 2,2 h14 q2,0 2,-2 v-5 M7,10 l3,4 q1,1 2,0 l8,-11" fill="none" stroke="#1DA1F2" stroke-width="2" stroke-linecap="round" /></g>
<g class="loading"><circle cx="12" cy="12" r="10" fill="none" stroke="#1DA1F2" stroke-width="4" opacity="0.4" /><path d="M12,2 a10,10 0 0 1 10,10" fill="none" stroke="#1DA1F2" stroke-width="4" stroke-linecap="round" /></g>
<g class="failed"><circle cx="12" cy="12" r="11" fill="#f33" stroke="currentColor" stroke-width="2" opacity="0.8" /><path d="M14,5 a1,1 0 0 0 -4,0 l0.5,9.5 a1.5,1.5 0 0 0 3,0 z M12,17 a2,2 0 0 0 0,4 a2,2 0 0 0 0,-4" fill="#fff" stroke="none" /></g>
`
    }
})()

TMD.init()
