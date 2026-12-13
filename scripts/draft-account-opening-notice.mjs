import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { sites } from "./account-opening-copy.mjs";
import { SPACE as guideSpace } from "./publish-business-guide.mjs";

// Copy only the authored document. GitBook adds an ephemeral content token to reads.
function authoredDocument(page) {
  if (page.type !== "document" || page.document?.object !== "document" || !Array.isArray(page.document.nodes)) {
    throw new Error("Missing GitBook JSON document");
  }
  const doc = structuredClone(page.document);
  if (doc.meta) {
    delete doc.meta.token;
    if (!Object.keys(doc.meta).length) delete doc.meta;
  }
  return doc;
}

function* textLeaves(node) {
  if (node.object === "text") yield* node.leaves;
  else for (const child of node.nodes ?? []) yield* textLeaves(child);
}

// Replacing text inside an individual leaf retains its marks, links, block IDs,
// embedded media and opaque GitBook data. A split or ambiguous match needs review.
export function patchDocument(document, edits, path) {
  const leaves = [...textLeaves(document)];
  let changed = false;
  for (const { before, after } of edits) {
    let count = 0;
    let match;
    for (const leaf of leaves) {
      count += leaf.text.split(before).length - 1;
      count += leaf.text.split(after).length - 1;
      if (leaf.text.includes(before)) match = leaf;
    }
    if (count !== 1) throw new Error(`Copy changed or ambiguous in ${path}; review the source`);
    if (match) {
      match.text = match.text.replace(before, after);
      changed = true;
    }
  }
  return changed;
}

async function readPlan(api, base, site) {
  const plan = [];
  for (const [path, edits] of Object.entries(site.pages)) {
    const endpoint = `/content/path/${encodeURIComponent(path)}?format=document`;
    const page = await api("GET", base + endpoint);
    if (!page.id || page.path !== path || plan.some(other => other.id === page.id)) {
      throw new Error(`Unexpected GitBook page identity for ${path}`);
    }
    const document = authoredDocument(page);
    const changed = patchDocument(document, edits, path);
    plan.push({ id: page.id, path, endpoint, document, changed });
  }
  return plan;
}

export async function prepareNotice(api, siteName, spaceId, createDraft = false) {
  const site = Object.hasOwn(sites, siteName) && sites[siteName];
  if (!site || !spaceId) throw new Error("A configured site and space are required");
  const base = `/spaces/${encodeURIComponent(spaceId)}`;
  const space = await api("GET", base);
  if (![space.urls?.published, space.urls?.public].some(url => url && new URL(url).hostname === site.host)) {
    throw new Error(`Unexpected GitBook space for ${site.host}`);
  }
  const live = await readPlan(api, base, site);
  const paths = live.filter(page => page.changed).map(page => page.path);
  if (!createDraft || !paths.length) return { paths };

  const cr = await api("POST", base + "/change-requests", { subject: "Clarify temporary EUR and GBP account opening availability" });
  if (!cr.id || !cr.revision) throw new Error("Missing GitBook change request ID or revision");
  const target = `${base}/change-requests/${encodeURIComponent(cr.id)}`;
  // Print the draft ID before further requests so a failed run can be inspected.
  console.log(`Created GitBook change request ${cr.id} in ${site.host}`);
  const draft = await readPlan(api, target, site);
  if (!isDeepStrictEqual(draft, live)) throw new Error("GitBook content changed during preflight. Review the draft.");
  const changes = draft.filter(page => page.changed).map(({ id, document }) => ({
    operation: "update_page", page: id, document: { document },
  }));
  await api("POST", target + "/content?compat=false", { expectedRevision: cr.revision, changes });
  for (const { id, path, endpoint, document } of draft) {
    const saved = await api("GET", target + endpoint);
    if (saved.id !== id || saved.path !== path || !isDeepStrictEqual(document, authoredDocument(saved))) {
      throw new Error(`Draft verification failed for ${path}`);
    }
  }
  return { paths, changeRequest: cr.id };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [siteName, action, ...extra] = process.argv.slice(2);
  if (!Object.hasOwn(sites, siteName) || extra.length || (action && action !== "--create-draft")) {
    throw new Error("Usage: node scripts/draft-account-opening-notice.mjs <guide|developers> [--create-draft]");
  }
  const token = process.env.GITBOOK_TOKEN;
  if (!token) throw new Error("Missing GITBOOK_TOKEN");
  const api = async (method, path, body) => {
    const res = await fetch("https://api.gitbook.com/v1" + path, {
      method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`GitBook ${method} ${path}: HTTP ${res.status}`);
    return res.json();
  };
  const result = await prepareNotice(api, siteName, siteName === "guide" ? guideSpace : process.env.GITBOOK_SPACE, action === "--create-draft");
  console.log(result.paths.length ? result.paths.join("\n") : "All pages already contain the reviewed copy.");
}
