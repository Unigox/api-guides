// Run with: node --test scripts/*.test.mjs
//
// Check the draft source set here. The separate site build tests only released pages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { PAGE_NOTICE, headingSlug, leadOf, releaseProblems } from "./check-release.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SITE = "https://developers.unigox.com/";

// Source documents can target a planned URL before it is in the public navigation.
const checkout = new Map([
  ["tutorials/crypto-checkout", "checkout-quickstart.md"],
  ...["embed", "confirm", "links", "reference", "testing"].map(part =>
    [`tutorials/crypto-checkout-${part}`, `checkout-${part}.md`]),
]);
const CHECKOUT_PAGES = [...checkout.values()];
const sources = new Map([
  ...checkout,
  ["tutorials/crypto-payments", "crypto-payments.md"],
  ["tutorials/fiat-accounts", "fiat-accounts.md"],
  ["tutorials/non-custodial-customers", "non-custodial-customers.md"],
  ["tutorials/third-party-payouts", "api-reference/third-party-payouts.md"],
  ["tutorials/funding-your-wallet", "api-reference/funding-your-wallet.md"],
  ["tutorials/business-customers", "api-reference/business-customers.md"],
  ["api-reference/payment-addresses", "api-reference/payment-addresses.md"],
]);

test("developer links in the crypto guides have a source document", () => {
  // openapi/swagger.yaml too (docs review R1-docs-dev-1): it linked the reference by its former address, bridge-payments.
  for (const page of ["crypto-payments.md", "checkout-integration.md", "api-reference/payment-addresses.md", "openapi/swagger.yaml", ...CHECKOUT_PAGES]) {
    for (const [, path] of read(page).matchAll(/https:\/\/developers\.unigox\.com\/([a-z0-9/-]+)/g)) {
      assert.ok(sources.has(path), `${page} links ${SITE}${path}, which has no source document`);
    }
  }
  const swagger = read("openapi/swagger.yaml");
  assert.doesNotMatch(swagger, /api-reference\/bridge-payments|Bridge payment API|Bridge memo/, "the API spec names the reference by its current address and title");
  assert.match(swagger, /\(https:\/\/developers\.unigox\.com\/api-reference\/payment-addresses\)/);
  for (const page of sources.values()) assert.ok(existsSync(new URL(`../${page}`, import.meta.url)), page);
});

test("every link to a section of another developer page names a section that page has (docs review L61 / L96)", () => {
  // crypto-payments.md sent "Customer deposit addresses" to tutorials/crypto-checkout-server, which has no such section.
  const anchorsOf = (text) => {
    let fenced = false;
    const found = new Set();
    for (const line of text.split("\n")) {
      if (/^\s*```/.test(line)) fenced = !fenced;
      const h = !fenced && /^#{1,6}\s+(.+?)\s*#*$/.exec(line);
      if (h) found.add(headingSlug(h[1]));
    }
    return found;
  };
  let checked = 0;
  for (const page of ["crypto-payments.md", "checkout-integration.md", "api-reference/payment-addresses.md", "changelog.md", ...CHECKOUT_PAGES]) {
    for (const [, path, anchor] of read(page).matchAll(/https:\/\/developers\.unigox\.com\/([a-z0-9/-]+)#([^)\s]+)/g)) {
      const source = sources.get(path);
      assert.ok(source, `${page}: ${path} has no source document`);
      assert.ok(anchorsOf(read(source)).has(decodeURIComponent(anchor)), `${page}: ${SITE}${path}#${anchor} has no such section (in ${source})`);
      checked++;
    }
  }
  assert.ok(checked >= 10, `only ${checked} section links checked`);
});

test("the six pages are the whole guide: each section once, and a bar that links every other page", () => {
  const sections = (text) => [...text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  const fromPages = CHECKOUT_PAGES.flatMap((p) => sections(read(p)));
  assert.deepEqual([...fromPages].sort(), [...sections(read("checkout-integration.md"))].sort());
  for (const page of CHECKOUT_PAGES) {
    const text = read(page);
    assert.match(text, /^> \*\*Crypto processing guide:\*\* /m, `${page}: no page bar`);
    for (const [path, source] of checkout) if (source !== page) assert.ok(text.includes(`(${SITE}${path})`), `${page}: no link to ${path}`);
  }
});

test("checkout sources use portable links and include every referenced picture", () => {
  for (const page of ["checkout-integration.md", "crypto-payments.md", ...CHECKOUT_PAGES]) {
    const guide = read(page);
    for (const [, file] of guide.matchAll(/(?:src="|\]\()(assets\/[^")\s]+)/g)) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `${page}: ${file} is missing`);
    assert.doesNotMatch(guide, /\]\((?!https?:|#)[^)]*\.md/, `${page}: a repository-relative link would not resolve on the site`);
  }
});

test("the changelog announces the checkout guide and its link check, which is not a Bridge endpoint", () => {
  const changelog = read("changelog.md");
  assert.match(changelog, /\]\(\.\/checkout-integration\.md\)/);
  // In plain words: the endpoint's path stays in the guide, and the changelog speaks of no internal name.
  assert.match(changelog, /\[Link check\]\(\.\/checkout-links\.md\): an endpoint that confirms an address belongs to your link/);
  // Docs review L25 / L60 / L96: six pages, the server links page among them, and deposits and the link check on it.
  const unreleased = changelog.slice(changelog.indexOf("## Unreleased"), changelog.indexOf("\n## ", changelog.indexOf("## Unreleased") + 5));
  assert.match(unreleased, /On the developer site it is six pages: /);
  for (const page of CHECKOUT_PAGES) assert.ok(unreleased.includes(`](./${page})`), `the Unreleased entry does not list ${page}`);
  assert.doesNotMatch(unreleased, /checkout-server\.md|\bfive pages\b/);
  // The page was "Create payment links from your server" until orders took the website (2026-11-26).
  assert.match(unreleased, /section "Create a deposit page for a customer" of \[Deposit pages and signed links from your server\]\(\.\/checkout-links\.md\)/);
  // No internal service names in what partners read (L104); the reference's new address is named instead.
  assert.doesNotMatch(unreleased, /\bBridge\b|\brelay|public fingerprint/);
  assert.match(unreleased, /`api-reference\/payment-addresses`/);
  const cryptoEntries = changelog.slice(0, changelog.indexOf("## 2026-10-26"));
  assert.ok(cryptoEntries.includes("credited to your Unigox balance"));
  assert.doesNotMatch(cryptoEntries, /memo-locks\/\{lockId\}|memo v2|\bXAI\b|UNIGOX balance|collection address/);
  // The Bridge stays as on its main: its reference documents no lock read of its own.
  const bridge = read("api-reference/payment-addresses.md");
  assert.doesNotMatch(bridge, /## Public lock read|GET \/memo-locks\/\{lockId\}/);
  assert.doesNotMatch(changelog, /bridge-payments\.md#public-lock-read/);
});

test("while the checkout release is pending, every page and section it adds says so", async () => {
  // The release check finds nothing but the Unreleased heading itself: every page and section it links opens with
  // the notice. Once the entry is dated, it finds nothing at all (no page may still carry the notice).
  const problems = await releaseProblems(new URL("../changelog.md", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  assert.deepEqual(problems.filter((p) => !/describes changes that are not live yet/.test(p.message)), []);
  const pending = problems.length > 0;
  for (const [page, anchor] of [["checkout-integration.md", ""], ...CHECKOUT_PAGES.map((p) => [p, ""]), ["crypto-payments.md", ""]]) {
    assert.equal(leadOf(read(page), anchor).includes(PAGE_NOTICE), pending, `${page}#${anchor}`);
  }
});
