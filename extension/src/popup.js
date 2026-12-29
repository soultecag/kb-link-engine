import { EXTERNAL_HOST, findKbs, formatForCopy, linksFor, parseUrl } from './kb.js';
import { loadSettings, saveSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const settings = await loadSettings();
let pageKb = null; // the KB open in the current tab, if there is one
let shown = [];

$('format').value = settings.copyFormat;
$('format').addEventListener('change', (event) => {
  settings.copyFormat = event.target.value;
  saveSettings({ copyFormat: settings.copyFormat });
});
$('settings').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('input').addEventListener('input', render);
for (const button of $('copy-all').children) {
  button.addEventListener('click', () => copy(shown, button.dataset.view, button));
}

render();
pageKb = await kbInCurrentTab();
if (pageKb && !$('input').value.trim()) render();

// The external article page shows the current number and the title. Reading them
// is what turns an old VMware number into an internal link.
async function kbInCurrentTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const kb = tab?.url ? parseUrl(tab.url) : null;
  if (!kb || new URL(tab.url).hostname !== EXTERNAL_HOST) return kb;
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        id: document.body.innerText.match(/Article\s*Id\s*:\s*(\d{4,8})/i)?.[1],
        title: document.querySelector('h2.article_detail')?.innerText.trim(),
      }),
    });
    if (!result?.id) return kb;
    return { id: result.id, title: result.title, legacy: false, uncertain: false, was: kb.legacy ? kb.id : null };
  } catch {
    return kb;
  }
}

function render() {
  const text = $('input').value;
  const typed = text.trim().length > 0;
  shown = typed ? findKbs(text) : pageKb ? [pageKb] : [];

  $('results').replaceChildren(...shown.map(row));
  $('copy-all').hidden = shown.length < 2;
  $('message').hidden = !typed || shown.length > 0;
  $('message').textContent = 'No KB number in this text. Paste a number such as 318697, or a KB link.';
}

function row(kb) {
  const li = $('row').content.cloneNode(true).firstElementChild;
  const part = (selector) => li.querySelector(selector);
  const links = linksFor(kb, settings.templates);

  part('.number').textContent = `KB ${kb.id}`;
  part('.old').hidden = !kb.legacy;
  part('.title').textContent = kb.title ?? '';
  part('.title').hidden = !kb.title;

  for (const view of ['external', 'internal']) {
    const open = part(`.${view} .open`);
    const copyButton = part(`.${view} .copy`);
    open.disabled = copyButton.disabled = !links[view];
    open.title = links[view] ?? '';
    copyButton.setAttribute('aria-label', `Copy ${view} link for KB ${kb.id}`);
    open.addEventListener('click', (event) => {
      chrome.tabs.create({ url: links[view], active: !(event.metaKey || event.ctrlKey) });
    });
    copyButton.addEventListener('click', () => copy([kb], view, copyButton));
  }

  const hint = part('.hint');
  if (kb.legacy) hint.textContent = 'For the internal link, open the external article and click the KB icon there.';
  else if (kb.was) hint.textContent = `Replaces the old VMware number ${kb.was}.`;
  hint.hidden = !hint.textContent;

  const switcher = part('.switch');
  switcher.hidden = !kb.uncertain;
  switcher.textContent = kb.legacy ? 'This is a current KB number' : 'This is an old VMware number';
  switcher.addEventListener('click', () => {
    kb.legacy = !kb.legacy;
    li.replaceWith(row(kb));
  });
  return li;
}

async function copy(kbs, view, button) {
  const items = kbs
    .map((kb) => ({ kb, url: linksFor(kb, settings.templates)[view] }))
    .filter(({ url }) => url);
  const label = button.dataset.label ?? (button.dataset.label = button.textContent);
  let done = label;
  if (!items.length) {
    done = 'Only old numbers here';
  } else {
    const { text, html } = formatForCopy(items, settings.copyFormat);
    const data = { 'text/plain': new Blob([text], { type: 'text/plain' }) };
    if (html) data['text/html'] = new Blob([html], { type: 'text/html' });
    await navigator.clipboard.write([new ClipboardItem(data)]);
    done = items.length < kbs.length ? `Copied ${items.length} of ${kbs.length}` : 'Copied';
  }
  button.textContent = done;
  setTimeout(() => (button.textContent = label), 1600);
}
