import { DEFAULT_TEMPLATES, templateProblem } from './kb.js';
import { REDIRECT_ORIGIN, loadSettings, saveSettings } from './settings.js';

const $ = (id) => document.getElementById(id);
const form = $('templates');
const names = Object.keys(DEFAULT_TEMPLATES);
const settings = await loadSettings();

for (const radio of document.getElementsByName('view')) {
  radio.checked = radio.value === settings.defaultView;
  radio.addEventListener('change', () => saveSettings({ defaultView: radio.value }));
}

$('redirect').checked = settings.redirect;
$('redirect').addEventListener('change', async (event) => {
  const box = event.target;
  $('redirect-message').textContent = '';
  if (box.checked) {
    const granted = await chrome.permissions.request({ origins: [REDIRECT_ORIGIN] });
    if (!granted) {
      box.checked = false;
      $('redirect-message').textContent = 'Still off: Chrome needs access to knowledge.broadcom.com for this.';
      return;
    }
    await saveSettings({ redirect: true });
  } else {
    await saveSettings({ redirect: false });
    await chrome.permissions.remove({ origins: [REDIRECT_ORIGIN] });
  }
});

function fill(templates) {
  for (const name of names) form.elements[name].value = templates[name];
}
fill(settings.templates);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  let firstBad = null;
  const templates = {};
  for (const name of names) {
    const input = form.elements[name];
    templates[name] = input.value.trim();
    const problem = templateProblem(templates[name]);
    form.querySelector(`[data-for="${name}"]`).textContent = problem ?? '';
    input.setAttribute('aria-invalid', String(Boolean(problem)));
    if (problem) firstBad ??= input;
  }
  if (firstBad) {
    $('saved').textContent = '';
    firstBad.focus();
    return;
  }
  await saveSettings({ templates });
  $('saved').textContent = 'Link formats saved';
});

$('reset').addEventListener('click', () => {
  fill(DEFAULT_TEMPLATES);
  form.requestSubmit();
});
