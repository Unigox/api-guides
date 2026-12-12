import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyPagePatch, dryRun, publish } from './publish-partner-fee-guides.mjs';

const manifest = JSON.parse(await readFile(new URL('./partner-fee-guide-patch.json', import.meta.url), 'utf8'));
const publicPlan = JSON.parse(await readFile(new URL('./fixtures/partner-fee-guides-20261212.json', import.meta.url), 'utf8'));

test('actual public pages accept the reviewed patch, preserve unrelated text, and are idempotent', () => {
  for (const [index, page] of publicPlan.pages.entries()) {
    const marker = '\n\nOperator-added note outside the changed paragraphs.\n';
    const updated = applyPagePatch(page.before + marker, manifest.pages[index]);
    assert.equal(updated, page.after + marker);
    assert.equal(applyPagePatch(updated, manifest.pages[index]), updated);
  }
});

test('an edited or duplicated target paragraph refuses the patch', () => {
  const page = manifest.pages[1];
  const before = publicPlan.pages[1].before;
  assert.throws(() => applyPagePatch(before.replace('Keep the wallet funded ahead of demand.', 'Changed by another editor.'), page), /Live content differs/);
  assert.throws(() => applyPagePatch(before + '\n' + page.operations[0].before, page), /Live content differs/);
});

async function withMockApi(run, { corruptImport = false, editDuringStaging = false } = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'partner-guide-publisher-'));
  const previousFetch = globalThis.fetch;
  const oldToken = process.env.GITBOOK_TOKEN;
  const oldSpace = process.env.GITBOOK_SPACE;
  process.env.GITBOOK_TOKEN = 'test-fixture-only';
  process.env.GITBOOK_SPACE = 'test-space';
  const live = publicPlan.pages.map((page, index) => ({ ...page, id: 'page-' + index, markdown: page.before }));
  let staged;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const path = String(url).replace('https://api.gitbook.com/v1', '');
    const body = options.body ? JSON.parse(options.body) : undefined;
    calls.push({ method: options.method, path, body });
    let response;
    if (options.method === 'GET') {
      const decodedPath = decodeURIComponent(path.split('/content/path/')[1]?.split('?')[0] || '');
      const pages = path.includes('/change-requests/') ? staged : live;
      response = pages?.find(page => page.path === decodedPath);
      assert(response, 'Only the two target pages may be read');
    } else if (path.endsWith('/change-requests')) {
      staged = structuredClone(live);
      response = { id: 'test-cr', revision: 'test-revision' };
    } else if (path.endsWith('/content')) {
      assert.equal(body.expectedRevision, 'test-revision');
      for (const change of body.changes) {
        assert.equal(change.operation, 'update_page');
        const target = staged.find(page => page.id === change.page);
        assert(target, 'Only existing target page IDs may be changed');
        target.markdown = change.document.markdown;
      }
      if (corruptImport) staged[0].markdown += '\nUnexpected importer content.\n';
      if (editDuringStaging) live[1].markdown += '\nNew edit during staging.\n';
      response = {};
    } else if (path.endsWith('/merge')) {
      staged.forEach((page, index) => { live[index].markdown = page.markdown; });
      response = { result: 'merge' };
    } else assert.fail('Unexpected request: ' + options.method + ' ' + path);
    return { ok: true, status: 200, json: async () => structuredClone(response) };
  };
  try { await run({ live, calls, planFile: join(directory, 'plan.json') }); }
  finally {
    globalThis.fetch = previousFetch;
    if (oldToken === undefined) delete process.env.GITBOOK_TOKEN; else process.env.GITBOOK_TOKEN = oldToken;
    if (oldSpace === undefined) delete process.env.GITBOOK_SPACE; else process.env.GITBOOK_SPACE = oldSpace;
    await rm(directory, { recursive: true, force: true });
  }
}

test('authenticated dry-run only reads; publication changes exactly two pages and verifies them', async () => {
  await withMockApi(async ({ live, calls, planFile }) => {
    await dryRun(planFile);
    assert.equal(calls.length, 2);
    assert(calls.every(call => call.method === 'GET'));
    await publish(planFile);
    const writes = calls.filter(call => call.method === 'POST');
    assert.equal(writes.length, 3);
    const contentWrite = writes.find(call => call.path.endsWith('/content'));
    assert.deepEqual(contentWrite.body.changes.map(change => change.page), ['page-0', 'page-1']);
    live.forEach((page, index) => assert.equal(page.markdown, publicPlan.pages[index].after));
  });
});

test('a live edit after dry-run prevents every write', async () => {
  await withMockApi(async ({ live, calls, planFile }) => {
    await dryRun(planFile);
    live[0].markdown += '\nNew operator edit.\n';
    await assert.rejects(publish(planFile), /Live content changed after dry-run/);
    assert(calls.every(call => call.method === 'GET'));
  });
});

test('public previews cannot authorize a publication', async () => {
  await withMockApi(async ({ calls }) => {
    await assert.rejects(publish(new URL('./fixtures/partner-fee-guides-20261212.json', import.meta.url)), /authenticated dry-run plan is required/);
    assert.equal(calls.length, 0);
  });
});

test('already-published pages make no writes', async () => {
  await withMockApi(async ({ live, calls, planFile }) => {
    live.forEach((page, index) => { page.markdown = publicPlan.pages[index].after; });
    await dryRun(planFile);
    await publish(planFile);
    assert(calls.every(call => call.method === 'GET'));
  });
});

test('an import mismatch leaves the change request unmerged', async () => {
  await withMockApi(async ({ calls, planFile }) => {
    await dryRun(planFile);
    await assert.rejects(publish(planFile), /Imported content differs; left unmerged/);
    assert(!calls.some(call => call.path.endsWith('/merge')));
  }, { corruptImport: true });
});

test('a live edit during staging leaves the change request unmerged', async () => {
  await withMockApi(async ({ calls, planFile }) => {
    await dryRun(planFile);
    await assert.rejects(publish(planFile), /Live content changed during staging; left unmerged/);
    assert(!calls.some(call => call.path.endsWith('/merge')));
  }, { editDuringStaging: true });
});
