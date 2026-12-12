// One-off, fail-closed publication of the reviewed partner fee documentation.
// Dry-run is the default. Only --publish can create/merge a GitBook change request.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, dirname } from 'node:path';

const root = dirname(fileURLToPath(import.meta.url));
const manifestText = await readFile(resolve(root, 'partner-fee-guide-patch.json'), 'utf8');
const manifest = JSON.parse(manifestText);
const digest = value => createHash('sha256').update(value).digest('hex');
const manifestSha256 = digest(manifestText);
const allowedPaths = ['tutorials/non-custodial-customers', 'tutorials/funding-your-wallet'];
if (manifest.head !== 'bc132f54578bc2bbd50a6addfeb61af90effd1d4' ||
    manifest.base !== 'e8d2a763f5347da24df8f6c35d8b4d67749b411b' ||
    JSON.stringify(manifest.pages.map(page => page.path)) !== JSON.stringify(allowedPaths)) {
  throw new Error('Unexpected source commits or target pages');
}

function render(markdown) {
  return markdown.replace(/\]\((?:\.\.\/|\.\/)?non-custodial-customers\.md(?=[#)])/g,
    '](https://developers.unigox.com/tutorials/non-custodial-customers');
}

function whitespacePattern(text) {
  return text.trim().split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
}

export function applyPagePatch(markdown, page) {
  let result = markdown;
  for (const operation of page.operations) {
    const before = new RegExp(whitespacePattern(render(operation.before)), 'g');
    const after = render(operation.after);
    const afterPattern = new RegExp(whitespacePattern(after), 'g');
    const previous = [...result.matchAll(before)];
    const current = [...result.matchAll(afterPattern)];
    // Some insertions include the old paragraph. Check the complete new block first.
    if (current.length === 1 && previous.length === [...after.matchAll(before)].length) continue;
    if (current.length !== 0 || previous.length !== 1) {
      throw new Error('Live content differs at a reviewed replacement in ' + page.path);
    }
    result = result.replace(before, () => after);
  }
  return result;
}

function normalized(markdown) {
  return markdown.replace(/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/gm,
    line => line.replace(/-{3,}/g, '---')).replace(/\s+/g, ' ').trim();
}

async function savePlan(plan, file) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(plan, null, 2) + '\n', { mode: 0o600 });
  for (const page of plan.pages) {
    await writeFile(resolve(dirname(file), page.path.split('/').at(-1) + '.planned.md'), page.after);
  }
  console.log('Saved reviewed plan: ' + file);
}

function transport() {
  const token = process.env.GITBOOK_TOKEN;
  const space = process.env.GITBOOK_SPACE;
  if (!token || !space) throw new Error('Load existing GITBOOK_TOKEN and GITBOOK_SPACE privately');
  const base = '/spaces/' + encodeURIComponent(space);
  const api = async (method, path, body) => {
    const response = await fetch('https://api.gitbook.com/v1' + path, {
      method, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) throw new Error('GitBook ' + method + ': HTTP ' + response.status);
    return response.json();
  };
  return { api, space, base };
}

function contentPath(base, path) {
  return base + '/content/path/' + encodeURIComponent(path) + '?format=markdown';
}

async function readPage(api, base, path) {
  const page = await api('GET', contentPath(base, path));
  if (!page.id || typeof page.markdown !== 'string') throw new Error('Missing page ID or Markdown: ' + path);
  return page;
}

export async function dryRun(planFile = resolve(root, 'api-plan.json')) {
  const { api, space, base } = transport();
  const pages = [];
  for (const target of manifest.pages) {
    const page = await readPage(api, base, target.path);
    const after = applyPagePatch(page.markdown, target);
    pages.push({ path: target.path, id: page.id, before: page.markdown,
      beforeSha256: digest(page.markdown), after, afterSha256: digest(after) });
    console.log('Read authenticated page and matched reviewed changes: ' + target.path);
  }
  await savePlan({ source: 'authenticated-api', space, manifestSha256, pages }, planFile);
  console.log('Dry-run complete: no GitBook writes. Review the plan before --publish.');
}

export async function publish(planFile = resolve(root, 'api-plan.json')) {
  const plan = JSON.parse(await readFile(planFile, 'utf8'));
  const { api, space, base } = transport();
  if (plan.source !== 'authenticated-api' || plan.space !== space || plan.manifestSha256 !== manifestSha256 ||
      JSON.stringify(plan.pages.map(page => page.path)) !== JSON.stringify(allowedPaths)) {
    throw new Error('A matching authenticated dry-run plan is required');
  }
  for (const [index, page] of plan.pages.entries()) {
    if (page.beforeSha256 !== digest(page.before) || page.afterSha256 !== digest(page.after) ||
        applyPagePatch(page.before, manifest.pages[index]) !== page.after) {
      throw new Error('Plan was modified after dry-run');
    }
    const live = await readPage(api, base, page.path);
    if (live.id !== page.id || digest(live.markdown) !== page.beforeSha256) {
      throw new Error('Live content changed after dry-run; refresh and review the plan: ' + page.path);
    }
  }
  const changed = plan.pages.filter(page => page.before !== page.after);
  if (changed.length === 0) { console.log('Both pages already contain the reviewed documentation. No writes.'); return; }
  const cr = await api('POST', base + '/change-requests', { subject: 'Partner Bridge fee minimums (api-guides PR 113 only)' });
  if (!cr.id || !cr.revision) throw new Error('GitBook change request lacks ID/revision');
  console.log('Prepared scoped GitBook change request ' + cr.id);
  const target = base + '/change-requests/' + encodeURIComponent(cr.id);
  for (const page of plan.pages) {
    const staged = await readPage(api, target, page.path);
    if (staged.id !== page.id || digest(staged.markdown) !== page.beforeSha256) {
      throw new Error('Change request snapshot differs; left unmerged: ' + cr.id);
    }
  }
  await api('POST', target + '/content', {
    expectedRevision: cr.revision,
    changes: changed.map(page => ({ operation: 'update_page', page: page.id, document: { markdown: page.after } })),
  });
  for (const page of plan.pages) {
    const staged = await readPage(api, target, page.path);
    if (staged.id !== page.id || normalized(staged.markdown) !== normalized(page.after)) {
      throw new Error('Imported content differs; left unmerged: ' + cr.id);
    }
    const live = await readPage(api, base, page.path);
    if (live.id !== page.id || digest(live.markdown) !== page.beforeSha256) {
      throw new Error('Live content changed during staging; left unmerged: ' + cr.id);
    }
  }
  const result = await api('POST', target + '/merge', {});
  if (result.result !== 'merge') throw new Error('GitBook did not report a clean merge: ' + cr.id);
  for (const page of plan.pages) {
    const live = await readPage(api, base, page.path);
    if (live.id !== page.id || normalized(live.markdown) !== normalized(page.after)) {
      throw new Error('Post-publication verification differs: ' + page.path);
    }
    console.log('Published and verified ' + page.path);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const mode = process.argv[2] || '--dry-run';
  const planFile = process.argv[3] ? resolve(process.argv[3]) : undefined;
  if (mode === '--dry-run') await dryRun(planFile);
  else if (mode === '--publish') await publish(planFile);
  else throw new Error('Use --dry-run or --publish; optionally supply a plan path');
}
