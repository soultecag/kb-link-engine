import { LINK_PATTERNS, findKbs, formatForCopy, linksFor, parseUrl, redirectRules } from './kb.js';
import { REDIRECT_ORIGIN, loadSettings, saveSettings } from './settings.js';

const MAX_TABS = 10;

// ---------- Right-click menu ----------

const MENU = [
  ['open-internal', 'Open internal'],
  ['open-external', 'Open external'],
  ['copy-internal', 'Copy internal link'],
  ['copy-external', 'Copy external link'],
];

async function createMenus() {
  await chrome.contextMenus.removeAll();
  for (const [id, title] of MENU) {
    chrome.contextMenus.create({
      id: `${id}:link`,
      title,
      contexts: ['link'],
      targetUrlPatterns: LINK_PATTERNS,
    });
    chrome.contextMenus.create({ id: `${id}:selection`, title, contexts: ['selection'] });
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const [command, source] = String(info.menuItemId).split(':');
  const [action, view] = command.split('-');
  const kbs = source === 'link' ? [parseUrl(info.linkUrl)].filter(Boolean) : findKbs(info.selectionText);
  if (!kbs.length) return flash('?', 'No KB number found');

  const settings = await loadSettings();
  const items = kbs.map((kb) => ({ kb, links: linksFor(kb, settings.templates) }));

  if (action === 'open') {
    // An old VMware number has no internal link yet. The external article shows
    // the new number, and the popup reads it from there.
    for (const [i, { links }] of items.slice(0, MAX_TABS).entries()) {
      const index = tab?.index >= 0 ? tab.index + 1 + i : undefined;
      await chrome.tabs.create({ url: links[view] ?? links.external, index });
    }
    return;
  }

  const copyable = items.filter(({ links }) => links[view]).map(({ kb, links }) => ({ kb, url: links[view] }));
  if (!copyable.length) {
    return flash('OLD', 'Old VMware number: open the external article, then click this icon there');
  }
  await copyOffscreen(formatForCopy(copyable, settings.copyFormat));
  flash('OK', 'Copied');
});

// ---------- Address bar: "kb 318697", "kb i 318697", "kb e 318697" ----------

function parseOmnibox(text) {
  const m = text.trim().match(/^(i|int|internal|e|ext|external)\s+(.+)$/i);
  const view = m ? (m[1].toLowerCase().startsWith('i') ? 'internal' : 'external') : null;
  return { view, kb: findKbs(m ? m[2] : text)[0] };
}

chrome.omnibox.onInputStarted.addListener(() => {
  chrome.omnibox.setDefaultSuggestion({ description: 'Type a KB number or paste a KB link' });
});

chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
  const { view, kb } = parseOmnibox(text);
  if (!kb) return;
  const { defaultView } = await loadSettings();
  const first = kb.legacy ? 'external' : (view ?? defaultView);
  const other = first === 'internal' ? 'external' : 'internal';
  const note = kb.legacy ? ' (old VMware number)' : '';
  chrome.omnibox.setDefaultSuggestion({ description: `Open KB ${kb.id} in the ${first} view${note}` });
  if (!kb.legacy) suggest([{ content: `${other} ${kb.id}`, description: `Open KB ${kb.id} in the ${other} view` }]);
});

chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
  const { view, kb } = parseOmnibox(text);
  if (!kb) return flash('?', 'No KB number found');
  const settings = await loadSettings();
  const links = linksFor(kb, settings.templates);
  const url = links[view ?? settings.defaultView] ?? links.external;
  if (disposition === 'currentTab') chrome.tabs.update({ url });
  else chrome.tabs.create({ url, active: disposition !== 'newBackgroundTab' });
});

// ---------- Redirect of old public links (off by default) ----------

async function syncRedirect() {
  const { redirect, templates } = await loadSettings();
  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((rule) => rule.id),
    addRules: redirect ? redirectRules(templates.internal) : [],
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.redirect || changes.templates)) syncRedirect();
});

chrome.permissions.onRemoved.addListener(({ origins = [] }) => {
  if (origins.includes(REDIRECT_ORIGIN)) saveSettings({ redirect: false });
});

chrome.runtime.onInstalled.addListener(() => {
  createMenus();
  syncRedirect();
});

// ---------- Helpers ----------

// A service worker has no clipboard, so a hidden page does the copying.
async function copyOffscreen(payload) {
  if (!(await chrome.offscreen.hasDocument())) {
    await chrome.offscreen.createDocument({
      url: 'src/offscreen.html',
      reasons: ['CLIPBOARD'],
      justification: 'Copy the KB link chosen in the right-click menu.',
    });
  }
  await chrome.runtime.sendMessage({ target: 'offscreen', payload });
  await chrome.offscreen.closeDocument();
}

// Short feedback on the toolbar icon for actions without a window of their own.
function flash(badge, title) {
  chrome.action.setBadgeBackgroundColor({ color: badge === 'OK' ? '#0E6A78' : '#8A5A00' });
  chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
  chrome.action.setBadgeText({ text: badge });
  chrome.action.setTitle({ title });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setTitle({ title: 'KB Link Engine' });
  }, 4000);
}
