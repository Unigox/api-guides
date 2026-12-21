# Documentation previews

This repository owns [Developers](https://developers.unigox.com) and the shared renderer. [Unigox/guide](https://github.com/Unigox/guide) owns the product guide and pins the renderer to a reviewed commit. Each builds independently of the main website. A preview is not a release. A successful main build publishes the static files for that site; see [Publication](../README.md#publication).

## Local review

Use Node 24, npm and a checkout with the published commit available (or network access to its checksum-pinned public source). Run in `site/`:

```sh
npm ci --ignore-scripts
npm ci --prefix server --ignore-scripts
npm test
DOCS_SPACE=developers npm run build
npm run typecheck
node scripts/smoke.mjs developers
npm start
```

Open [the preview](http://127.0.0.1:8787). Stop before rebuilding because the next build replaces `out/`. For the product guide, start in [Unigox/guide](https://github.com/Unigox/guide). Its build stages its own `site/content/guide` into a clean checkout of this engine. Guide CI also validates links to the pinned Developers reference. Builds in one checkout are serialized. To host both, keep separate copies of the output and run `node server/index.mjs /path/to/developers /path/to/guide` (ports 8787/8788 by default). Serve immutable release directories, not a mutable checkout. The server binds to loopback, with noindex headers by default. Put approved releases behind TLS. Do not enable indexing during a pilot.

The preview check installs both dependency trees explicitly with scripts disabled, builds Developers here, tests served pages and compares the proposed release pin to the previous pin. Download the workflow artifact for the corresponding site and serve the extracted directory containing `docs-manifest.json` (Developers: `out/`; Guide: artifact root) to preview. Run the server from a reviewed checkout, not from an untrusted artifact. Never put tokens, hidden examples or customer information in this public repository.

## Editing

1. Edit a Markdown article under `content/developers`. For the product guide use [its own repository](https://github.com/Unigox/guide). Keep its first line as the only H1. Use root-relative paths, accepted image names in `media/`, and example-only JSON. Verify guidance with the responsible owner. Never execute payment examples against production.
2. Keep the existing slug, historic anchors in `anchors.json`, and navigation order. For new articles add `navigation.json` entries. For moves add a permanent redirect in `scripts/output.mjs`, update the inventory tests and verify old links. Do not remove history to get a green build.
3. Open a PR and check the preview in the repository you edited. Test shared renderer changes in a Guide checkout before updating its pin. For an API change include production evidence, availability, any required partner action and a dated partner changelog. Keep unrelated product announcements separate.
4. Editorial change requests are reviewed before merging. Require the preview checks and human review on main before enabling real CMS access.

Optional browser editor: add `DOCS_EDITOR=demo` at build time and open `/admin/` to practice. This is a throwaway test backend; reload discards all entries. No editor ships by default. For GitHub editing use a separate `DOCS_EDITOR=github` build **only after** configuring a trusted, same-origin Decap OAuth bridge at `/editor-auth` and its callback. This repository does not provision OAuth. Authorize only approved GitHub editors. Never expose a client secret to the browser. Confirm a practice PR, review and preview before enabling access. Editors can propose prose changes but not edit generated pages in the CMS.

### Reviewed article and screenshot workflow

The connected editor is **draft-only**. Before enabling it, protect `main` against direct pushes, require PR review and the owning repository’s preview check, and remove any bypass for the editor account. Browser checks prevent accidental writes in the normal UI, not direct use of GitHub. Test again on a protected repository before granting real editors access.

1. Open the article. Keep its title line, working links, existing figures and code blocks intact. Edit the text in Markdown with the preview open.
2. To add a screenshot, use **Choose an image inside the article**. Use a new filename (letters, digits, hyphens or underscores; PNG, JPEG, GIF or WebP). Add a plain-text description. Save adds it to the end of the article. Reopen to move the resulting Markdown line. Reuse an existing path instead of uploading identical bytes under a second name. If a new file from a different PR isn't known yet, wait for the next editor build.
3. Use **Save** for the draft, then inspect the preview and changed files together in the GitHub PR. Do not include real customer data or secrets: draft PRs in this repository are public. Use a reviewed Git change for deletion or replacement of existing media.

Standalone Media uploads normally skip the editorial workflow and write directly to the repository's default branch. This build refuses them, along with standalone deletes, direct saves and browser merges. Never enable the editor merely because a local or demo test passed.

## Contract and machine-readable outputs

`release.json` selects the immutable public source commit, source checksum and normalized JSON checksum. Do not point it at unreleased work. `node scripts/compare.mjs` reports draft differences, not approval. Confirm API owner evidence, gateway parity and rollout before updating the pin. Preserve operation IDs and redirects on rename. Reference groups use the first tag; missing and duplicate tags fail closed. Only an explicitly released method in `updates.paths` with a new public tag can fall back to the API Reference index. The pinned base must always match navigation. Do not use the index for draft, internal or sandbox operations. Edit contract and navigation sources, never generated endpoints. The deployed API is authoritative. Correct inaccurate documentation rather than preserving obsolete response fields. Keep examples and regression fixtures aligned with sanitized, observed responses.

Both spaces export `sitemap.xml`, `llms.txt`, `llms-full.txt`, per-page Markdown, search and read-only HTTP MCP at `/mcp` and `/~gitbook/mcp`. The developer site also exports `/openapi.json`, `/docs/swagger.yaml` and `/authentication.md`. The lightweight runtime serves static files and exposes only two MCP tools: `search_docs` and `get_page`. No application session or partner credentials are needed.

The initial migration pin removes one obsolete 409 **example** pointing to a method not in that release and supplies the original missing liquidity ID in `parseContract` (`scripts/contract.mjs`). The affected 409 schema is unchanged. The reviewed `responses` overlay adds three previously unspecified send-out success response shapes and aligns the webhook test HTTP 400 error envelope with the deployed handler. The `webhookTest` correction matches the accepted sample events, holder choices and `ping` envelope. It does not change the service. Remove both corrections with the historical flag on the next independently reviewed source. `npm test` and the export verify structural conformance of JSON body examples to their declared schemas; this does not assert business behavior or custom formats. Omit `omitHeldT1Example` from the **new** pin when advancing to a new independently verified source. Retain the normalization code so older pins can be compared and restored. The **informational** change report compares with the last published docs revision. Historical differences never block a correction. Unreadable inputs, tool failures, bad pins and invalid examples still fail CI. During migration the default is the frozen GitBook contract. Set `PARTNER_DOCS_PUBLISHED_REVISION` to the verified 40-character site commit after the first cutover, update only after verifying a later publication, and restore on rollback. An unreadable revision fails the build.

### Try the read-only MCP service

POST JSON-RPC to either MCP path. With the local preview running:

```sh
curl -sS http://127.0.0.1:8787/mcp \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  --data '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_docs","arguments":{"query":"authentication"}}}'
```

The response contains `result.content` with text blocks (titles, links and excerpts). For a full page, use `get_page` with `{"path":"/"}` and optionally the returned next `offset`. Unknown paths return `{"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"Unknown published page."}],"isError":true}}`. Protocol errors use JSON-RPC `error.code` and `error.message`. Invalid origin, method, body over 32 KiB and media type return HTTP 403, 405, 413 and 415 respectively, with empty bodies.
