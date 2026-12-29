import { DEFAULT_TEMPLATES } from './kb.js';

export const REDIRECT_ORIGIN = 'https://knowledge.broadcom.com/*';

export const DEFAULTS = {
  defaultView: 'external', // view opened from the address bar
  copyFormat: 'url', // url, markdown or rich
  redirect: false, // send old public links to the internal view
  templates: DEFAULT_TEMPLATES,
};

export async function loadSettings() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  return { ...stored, templates: { ...DEFAULT_TEMPLATES, ...stored.templates } };
}

export const saveSettings = (changes) => chrome.storage.local.set(changes);
