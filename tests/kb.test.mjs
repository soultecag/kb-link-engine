import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_TEMPLATES, findKbs, formatForCopy, linksFor, parseUrl, redirectRules, templateProblem,
} from '../extension/src/kb.js';

const short = (kbs) => kbs.map((kb) => `${kb.id}${kb.legacy ? ' old' : ''}${kb.uncertain ? ' ?' : ''}`);

test('every known link shape gives the right number', () => {
  const cases = {
    'https://knowledge.broadcom.com/external/article/318697': [false, '318697'],
    'https://knowledge.broadcom.com/external/article/318697/cpu-support.html': [false, '318697'],
    'https://knowledge.broadcom.com/external/article?articleNumber=318697': [false, '318697'],
    'https://knowledge.broadcom.com/external/article?articleNumber=318697#mcetoc_1hpc3q6oi0': [false, '318697'],
    'https://knowledge.broadcom.com/external/article?articleId=318697': [false, '318697'],
    'https://knowledge.broadcom.com/external/article?legacyId=2143832': [true, '2143832'],
    'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?articleId=318697': [false, '318697'],
    'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?legacyId=2143832': [true, '2143832'],
    'https://broadcomcms-software-agent.wolkenservicedesk.com/wolken/esd/knowledgebase_list?articleId=424294': [false, '424294'],
    'https://broadcomcms-software-agent.wolkenservicedesk.com/wolken/esd/knowledge-base-view/view-kb-article?articleNumber=424294': [false, '424294'],
    'https://kb.vmware.com/s/article/2143832': [true, '2143832'],
    'https://kb.vmware.com/s/article/78146?lang=en_US&queryTerm=1': [true, '78146'],
    'http://kb.vmware.com/kb/2143832': [true, '2143832'],
    'https://ikb.vmware.com/s/article/2143832': [true, '2143832'],
    'https://kb.vmware.com/selfservice/microsites/search.do?cmd=displayKC&externalId=2143832': [true, '2143832'],
    'knowledge.broadcom.com/external/article/318697': [false, '318697'],
    'https://eur03.safelinks.protection.outlook.com/?url=https%3A%2F%2Fknowledge.broadcom.com%2Fexternal%2Farticle%2F318697&data=05': [false, '318697'],
  };
  for (const [url, [legacy, id]] of Object.entries(cases)) {
    const kb = parseUrl(url);
    assert.deepEqual([kb?.legacy, kb?.id], [legacy, id], url);
  }
});

test('links that are not KB articles are ignored', () => {
  for (const url of [
    'https://knowledge.broadcom.com/', 'https://example.com/article/318697', 'not a link',
    'https://kb.vmware.com.evil.example/s/article/2143832',
    'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/mycases?requestId=318697',
  ]) assert.equal(parseUrl(url), null, url);
});

test('plain numbers', () => {
  assert.deepEqual(short(findKbs('424294')), ['424294']);
  assert.deepEqual(short(findKbs(' 424294, 318697\n2143832 ')), ['424294', '318697', '2143832 old']);
  assert.deepEqual(short(findKbs('78146')), ['78146 ?']);
  assert.deepEqual(findKbs('12'), []);
  assert.deepEqual(findKbs(''), []);
});

test('a block of text: order kept, duplicates and unrelated numbers dropped', () => {
  const text = `See [KB 424294](https://knowledge.broadcom.com/external/article/424294/vcfcheck.html).
    Also KB318697, KB-Artikel 316595 and KBs 390634, 391211 und 2143832.
    Old: https://kb.vmware.com/s/article/78146. ESXi build 24022510, case 35123456, Microsoft KB5034441, 64 KB.`;
  assert.deepEqual(short(findKbs(text)), ['424294', '318697', '316595', '390634', '391211', '2143832 old', '78146 old']);
});

test('a link settles what a bare five-digit number means', () => {
  assert.deepEqual(short(findKbs('KB 78146 https://kb.vmware.com/s/article/78146')), ['78146 old']);
});

test('links: old VMware numbers never get an internal link', () => {
  const current = linksFor({ id: '424294', legacy: false });
  assert.equal(current.internal, 'https://broadcomcms-software-agent.wolkenservicedesk.com/wolken/esd/knowledge-base-view/view-kb-article?articleNumber=424294');
  assert.equal(current.external, 'https://broadcomcms-software.wolkenservicedesk.com/wolken-support/kbsearch/article?articleNumber=424294');
  const old = linksFor({ id: '2143832', legacy: true });
  assert.equal(old.internal, null);
  assert.match(old.external, /\?legacyId=2143832$/);
});

test('copy formats', () => {
  const items = [{ kb: { id: '1', title: 'A <b> [x]' }, url: 'https://e.x/?a=1&b=2' }];
  assert.equal(formatForCopy(items, 'url').text, 'https://e.x/?a=1&b=2');
  assert.equal(formatForCopy(items, 'markdown').text, '[KB 1: A <b> \\[x\\]](https://e.x/?a=1&b=2)');
  assert.equal(formatForCopy(items, 'rich').html, '<a href="https://e.x/?a=1&amp;b=2">KB 1: A &lt;b&gt; [x]</a>');
});

test('link formats from the settings page are checked', () => {
  for (const t of Object.values(DEFAULT_TEMPLATES)) assert.equal(templateProblem(t), null);
  assert.ok(templateProblem('https://example.com/'));
  assert.ok(templateProblem('http://example.com/{id}'));
  assert.ok(templateProblem('{id}'));
});

test('redirect rules match public links and leave old numbers alone', () => {
  const rules = redirectRules(DEFAULT_TEMPLATES.internal);
  const apply = (url) => {
    for (const r of rules) {
      const m = url.match(new RegExp(r.condition.regexFilter, 'i'));
      if (m) return r.action.redirect.regexSubstitution.replace('\\1', m[1]);
    }
    return null;
  };
  const target = linksFor({ id: '318697', legacy: false }).internal;
  for (const url of [
    'https://knowledge.broadcom.com/external/article/318697',
    'https://knowledge.broadcom.com/external/article/318697/some-slug.html',
    'https://knowledge.broadcom.com/external/article?articleNumber=318697',
    'https://knowledge.broadcom.com/external/article?lang=en&articleId=318697#top',
  ]) assert.equal(apply(url), target, url);
  assert.equal(apply('https://knowledge.broadcom.com/external/article?legacyId=2143832'), null);
  assert.equal(apply('https://knowledge.broadcom.com/'), null);
});
