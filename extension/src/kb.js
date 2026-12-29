// Pure logic: find KB numbers in text or links, and build links from them.
// No browser APIs in here, so it can be tested with plain Node.

export const DEFAULT_TEMPLATES = {
  external:
    'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?articleNumber={id}',
  externalLegacy:
    'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?legacyId={id}',
  internal:
    'https://broadcomcms-software-agent.wolkenservicedesk.com/wolken/esd/knowledge-base-view/view-kb-article?articleNumber={id}',
};

export const EXTERNAL_HOST = 'broadcomcms-software.wolkenservicedesk.com';
export const INTERNAL_HOST = 'broadcomcms-software-agent.wolkenservicedesk.com';
const PUBLIC_HOST = 'knowledge.broadcom.com';
const VMWARE_HOSTS = ['kb.vmware.com', 'ikb.vmware.com'];

// Link patterns the right-click menu reacts to. The last one covers links
// wrapped by Outlook and Teams.
export const LINK_PATTERNS = [
  `*://${PUBLIC_HOST}/*`,
  ...VMWARE_HOSTS.map((host) => `*://${host}/*`),
  `*://${EXTERNAL_HOST}/*`,
  `*://${INTERNAL_HOST}/*`,
  '*://*.safelinks.protection.outlook.com/*',
];

const DIGITS = /^\d{1,8}$/;

function makeKb(id, legacy, uncertain = false) {
  return { id: String(id), legacy, uncertain };
}

// A number without a link around it. VMware's old numbers have seven digits and
// start with 1 or 2. Other seven-digit numbers are not Broadcom KBs (Microsoft
// uses them). Five digits or fewer can be either kind, so they are flagged.
function fromBareNumber(digits) {
  if (digits.length === 7) return /^[12]/.test(digits) ? makeKb(digits, true) : null;
  if (digits.length < 4 || digits.length > 7) return null;
  return makeKb(digits, false, digits.length <= 5);
}

export function parseUrl(raw, depth = 0) {
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const params = new Map([...url.searchParams].map(([k, v]) => [k.toLowerCase(), v.trim()]));
  const pick = (...names) => names.map((n) => params.get(n)).find((v) => v && DIGITS.test(v));

  if (VMWARE_HOSTS.includes(host)) {
    const id = url.pathname.match(/\/(?:kb|article)\/(\d{1,8})(?:\/|$)/)?.[1] ?? pick('externalid', 'legacyid');
    return id ? makeKb(id, true) : null;
  }
  if ([PUBLIC_HOST, EXTERNAL_HOST, INTERNAL_HOST].includes(host)) {
    const id = url.pathname.match(/\/article\/(\d{1,8})(?:\/|$)/)?.[1] ?? pick('articlenumber', 'articleid');
    if (id) return makeKb(id, false);
    const legacy = pick('legacyid');
    return legacy ? makeKb(legacy, true) : null;
  }
  // Links wrapped by Outlook, Teams or a search engine carry the real link as a parameter.
  if (depth < 3) {
    for (const value of params.values()) {
      if (/^https?:\/\//i.test(value)) {
        const inner = parseUrl(value, depth + 1);
        if (inner) return inner;
      }
    }
  }
  return null;
}

const URL_IN_TEXT =
  /(?:https?:\/\/|\b(?:knowledge\.broadcom|i?kb\.vmware|broadcomcms-software(?:-agent)?\.wolkenservicedesk)\.com\/)[^\s<>"'`\])}|]+/gi;
const MENTION =
  /\bKBs?[\s-]*(?:articles?|artikel|id|nr|no|number)?[\s:#.-]*(\d{5,7}(?:\s*(?:,|;|&|\/|and|und)\s*(?:KB[\s-]*)?\d{5,7})*)(?!\d)/gi;
const ONLY_NUMBERS = /^[\s,;#\d]+$/;

// Returns every KB in the text, in reading order, without duplicates.
export function findKbs(text) {
  const input = String(text ?? '');
  const hits = [];

  if (ONLY_NUMBERS.test(input)) {
    for (const m of input.matchAll(/\d+/g)) hits.push([m.index, fromBareNumber(m[0])]);
  } else {
    const withoutUrls = input.replace(URL_IN_TEXT, (match, offset) => {
      hits.push([offset, parseUrl(match.replace(/[.,;:!?]+$/, ''))]);
      return ' '.repeat(match.length);
    });
    for (const m of withoutUrls.matchAll(MENTION)) {
      for (const n of m[1].matchAll(/\d+/g)) hits.push([m.index + n.index, fromBareNumber(n[0])]);
    }
  }

  const unique = new Map();
  for (const [, kb] of hits.filter(([, kb]) => kb).sort((a, b) => a[0] - b[0])) {
    const known = unique.get(kb.id);
    // A link says for certain which kind of number it is, a bare number does not.
    if (!known) unique.set(kb.id, kb);
    else if (known.uncertain && !kb.uncertain) Object.assign(known, kb);
  }
  return [...unique.values()];
}

// internal is null for old VMware numbers: the internal page cannot look them up.
export function linksFor(kb, templates = DEFAULT_TEMPLATES) {
  const fill = (template) => template.replaceAll('{id}', kb.id);
  return kb.legacy
    ? { external: fill(templates.externalLegacy), internal: null }
    : { external: fill(templates.external), internal: fill(templates.internal) };
}

export function labelFor(kb) {
  return kb.title ? `KB ${kb.id}: ${kb.title}` : `KB ${kb.id}`;
}

const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// items: [{ kb, url }]. Returns { text, html }; html is only set for the "rich" format.
export function formatForCopy(items, format) {
  if (format === 'markdown') {
    const escapeMd = (s) => s.replace(/([\\[\]])/g, '\\$1');
    return { text: items.map(({ kb, url }) => `[${escapeMd(labelFor(kb))}](${url})`).join('\n') };
  }
  if (format === 'rich') {
    return {
      text: items.map(({ kb, url }) => `${labelFor(kb)} ${url}`).join('\n'),
      html: items.map(({ kb, url }) => `<a href="${escapeHtml(url)}">${escapeHtml(labelFor(kb))}</a>`).join('<br>'),
    };
  }
  return { text: items.map(({ url }) => url).join('\n') };
}

export function templateProblem(template) {
  if (!template.includes('{id}')) return 'Add {id} where the KB number goes.';
  try {
    if (new URL(template).protocol !== 'https:') return 'The link has to start with https://.';
  } catch {
    return 'This is not a valid link.';
  }
  return null;
}

// Rules that send old public KB links straight to the internal view.
// Links with an old VMware number are left alone on purpose.
export function redirectRules(internalTemplate) {
  const regexSubstitution = internalTemplate.replaceAll('\\', '\\\\').replaceAll('{id}', '\\1');
  const filters = [
    '^https://knowledge\\.broadcom\\.com/external/article/(\\d+)(?:[/?#].*)?$',
    '^https://knowledge\\.broadcom\\.com/external/article/?\\?(?:.*&)?article(?:number|id)=(\\d+)(?:[&#].*)?$',
  ];
  return filters.map((regexFilter, i) => ({
    id: i + 1,
    priority: 1,
    action: { type: 'redirect', redirect: { regexSubstitution } },
    condition: { regexFilter, isUrlFilterCaseSensitive: false, resourceTypes: ['main_frame'] },
  }));
}
