# KB Link Engine

A Chrome extension that turns Broadcom and VMware KB numbers and links into working links.

KB articles have lived at several addresses over the years. Most old links still redirect, but only to the view for
customers and partners. Broadcom employees need a different link. And often there is no link at all, just a number in an
email. This extension finds the KB numbers in any text and builds the right link for both views:

| View | Login | Link |
|---|---|---|
| External | Partner or customer | `https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?articleNumber=<ID>` |
| Internal | Broadcom | `https://broadcomcms-software-agent.wolkenservicedesk.com/wolken/esd/knowledge-base-view/view-kb-article?articleNumber=<ID>` |

![The popup with three KB numbers found in a pasted email](docs/popup.png)

## Install

1. Download this repository (**Code > Download ZIP**) and unpack it, or clone it.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `extension` folder **inside** the unpacked `kb-link-engine-main` folder.
5. Optional: pin the icon with the puzzle piece menu.

Chrome 120 or later is required. After an update, click the reload arrow on the extension's card.

Keep the folder where it is after installing: Chrome loads the extension from there.

### "Manifest file is missing or unreadable"

Chrome shows this error when you select the outer `kb-link-engine-main` folder. The file it looks for, `manifest.json`,
is one level down in `extension`. Click **Cancel**, then **Load unpacked** again, and select the `extension` folder.

If you see another `kb-link-engine-main` folder first, open that one too. Some unzip tools add an extra folder.

![Select the extension folder inside kb-link-engine-main, not kb-link-engine-main itself](docs/install-folder.png)

## Use

* **Toolbar icon:** paste a number, a link or a whole email. On an open KB article it shows that article.
* **Right click** a KB link or a selected KB number: open or copy either view.
* **Address bar:** `kb 318697`, or `kb i 318697` and `kb e 318697` to pick the view.
* **Copy as:** link only, Markdown, or a link with a title for Word and Teams.
* **Settings:** default view, link formats, and an optional redirect of old `knowledge.broadcom.com` links to the
  internal view (off by default).

### Old VMware numbers

Old numbers from `kb.vmware.com` only work in the external view. Open the external article and click the extension icon
there: it reads the current number from the page and offers the internal link.

### If the links change again

Open the settings and edit the link formats. `{id}` stands for the KB number.

## Privacy and permissions

Everything runs locally and the extension sends no data anywhere. It reads a page only when you click its icon there, and
only on the external KB site.

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the number and the title from the KB article you have open, when you click the icon |
| `clipboardWrite`, `offscreen` | Copy links |
| `contextMenus` | The entries in the right click menu |
| `storage` | Keep your settings |
| `declarativeNetRequestWithHostAccess` | The optional redirect. Chrome asks for access to `knowledge.broadcom.com` when you turn it on |

## Tests

```
node --test tests/*.test.mjs
```

## What has been checked

* External links with `articleNumber`, `articleId` and `legacyId` open articles with a partner login.
* The internal link has not been opened with a Broadcom login during development. If it doesn't work for you, please open
  an issue.

## License

[MIT](LICENSE). This is a community project and not a product of Broadcom.
