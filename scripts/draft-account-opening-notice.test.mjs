import test from "node:test";
import assert from "node:assert/strict";
import { sites } from "./account-opening-copy.mjs";
import { patchDocument, prepareNotice } from "./draft-account-opening-notice.mjs";

const text = value => ({ object: "text", leaves: [{ object: "leaf", marks: [], text: value }] });
const paragraph = (...nodes) => ({ object: "block", type: "paragraph", data: {}, nodes });
const card = { object: "block", type: "table", data: { view: "cards", columns: [{ id: "c1" }] }, nodes: [] };
const link = { object: "inline", type: "link", data: { ref: { kind: "page", page: "fiat" } }, nodes: [text("Fiat accounts")] };

function fixture(siteName, { updated = false, changeDraft, stripOnSave, staleRevision } = {}) {
  const { pages, host } = sites[siteName];
  const live = Object.fromEntries(Object.entries(pages).map(([path, edits], idx) => {
    const nodes = [card, paragraph(text("Product information"))];
    for (const edit of edits) nodes.push(paragraph(link, text(" " + edit[updated ? "after" : "before"])));
    return [path, { path, id: "page" + idx, type: "document", document: { object: "document", data: { schemaVersion: 3 }, nodes } }];
  }));
  let draft;
  let reads = 0;
  const posts = [];
  const api = async (method, url, body) => {
    if (method === "GET" && url === "/spaces/test") return { urls: { published: "https://" + host } };
    if (method === "GET") {
      const current = url.includes("/change-requests/cr/") ? draft : live;
      const path = decodeURIComponent(url.split("/content/path/")[1].split("?")[0]);
      const page = structuredClone(current[path]);
      page.document.meta = { token: "volatile-" + ++reads };
      return page;
    }
    posts.push({ url, body });
    if (url === "/spaces/test/change-requests") {
      draft = structuredClone(live);
      changeDraft?.(draft);
      return { id: "cr", revision: "start" };
    }
    assert.equal(url, "/spaces/test/change-requests/cr/content?compat=false");
    assert.equal(body.expectedRevision, "start");
    if (staleRevision) throw new Error("HTTP 409");
    for (const change of body.changes) {
      assert.deepEqual(Object.keys(change).sort(), ["document", "operation", "page"]);
      assert.equal(change.operation, "update_page");
      const page = Object.values(draft).find(row => row.id === change.page);
      page.document = structuredClone(change.document.document);
      assert.equal(page.document.meta, undefined);
      if (stripOnSave) page.document.nodes.shift();
    }
    return {};
  };
  return { live, posts, api };
}

for (const name of ["guide", "developers"]) {
  test(name + " preview only reads and draft updates exactly the configured pages", async () => {
    const { api, posts, live } = fixture(name);
    const before = structuredClone(live);
    const paths = Object.keys(sites[name].pages);
    assert.deepEqual(await prepareNotice(api, name, "test"), { paths });
    assert.equal(posts.length, 0);
    assert.deepEqual(await prepareNotice(api, name, "test", true), { paths, changeRequest: "cr" });
    assert.equal(posts.length, 2);
    const updates = posts[1].body.changes;
    assert.deepEqual(updates.map(update => update.page), Object.values(live).map(page => page.id));
    for (const { document: { document } } of updates) {
      assert.deepEqual(document.nodes.slice(0, 2), [card, paragraph(text("Product information"))]);
      assert.deepEqual(document.nodes[2].nodes[0], link);
      assert.ok(document.nodes[2].nodes[1].leaves[0].text.includes("temporarily unavailable"));
    }
    assert.deepEqual(live, before);
  });
}

test("fully updated pages produce no draft", async () => {
  const { api, posts } = fixture("guide", { updated: true });
  assert.deepEqual(await prepareNotice(api, "guide", "test", true), { paths: [] });
  assert.equal(posts.length, 0);
});

test("partially updated sites send only pages with outstanding edits", async () => {
  const { api, live, posts } = fixture("guide");
  patchDocument(live.faq.document, sites.guide.pages.faq, "faq");
  const result = await prepareNotice(api, "guide", "test", true);
  assert.deepEqual(result.paths, ["introduction", "user-guides/fees"]);
  assert.deepEqual(posts[1].body.changes.map(change => change.page), [live.introduction.id, live["user-guides/fees"].id]);
});

test("preserves marks and rejects split, duplicated, missing and mixed versions", () => {
  const edit = { before: "previous wording", after: "approved wording" };
  const doc = paragraph(text("A previous wording B"));
  doc.nodes[0].leaves[0].marks = [{ object: "mark", type: "bold" }];
  assert.equal(patchDocument(doc, [edit], "x"), true);
  assert.deepEqual(doc.nodes[0].leaves[0], { text: "A approved wording B", marks: [{ object: "mark", type: "bold" }], object: "leaf" });
  assert.equal(patchDocument(doc, [edit], "x"), false);
  for (const leaves of [["previous ", "wording"], ["previous wording previous wording"], ["changed"], ["previous wording approved wording"]]) {
    assert.throws(() => patchDocument(paragraph(...leaves.map(text)), [edit], "x"), /ambiguous/);
  }
});

test("rejects unknown spaces or altered live copy before creating a draft", async () => {
  const { api, posts, live } = fixture("guide");
  await assert.rejects(prepareNotice(api, "developers", "test", true), /Unexpected GitBook space/);
  live.faq.document.nodes.pop();
  await assert.rejects(prepareNotice(api, "guide", "test", true), /Copy changed/);
  assert.equal(posts.length, 0);
});

test("intervening changes are preserved and trigger a new review", async () => {
  const { api, posts } = fixture("guide", { changeDraft: draft => draft.faq.document.nodes.push(paragraph(text("New context"))) });
  await assert.rejects(prepareNotice(api, "guide", "test", true), /changed during preflight/);
  assert.equal(posts.length, 1);
});

test("stale revision is never retried and an altered readback fails verification", async () => {
  for (const [options, error] of [[{ staleRevision: true }, /HTTP 409/], [{ stripOnSave: true }, /verification failed/]]) {
    const { api, posts } = fixture("developers", options);
    await assert.rejects(prepareNotice(api, "developers", "test", true), error);
    assert.equal(posts.length, 2);
  }
});
