# Unigox Developers

Public source for [developers.unigox.com](https://developers.unigox.com). The [user guide](https://github.com/Unigox/guide) is a separate site and repository.

Contributors and coding agents: start with [AGENTS.md](AGENTS.md).

## What to edit

- Articles, navigation, images, historical anchors and the **published** [changelog](site/content/developers/changelog.md): [site/content/developers](site/content/developers). Reference pages are generated.
- Released API: [site/release.json](site/release.json) pins a reviewed source revision and digests. The [JSON](https://developers.unigox.com/openapi.json) and [YAML](https://developers.unigox.com/docs/swagger.yaml) come from that same contract. The root [working spec](openapi/swagger.yaml), [changelog](changelog.md) and source articles can include unreleased work. Editing them alone does **not** release a new API contract.
- Verify deployed behavior, gateway routes and rollout flags first. If old docs disagree with production, fix the docs. Historical differences are reported, not enforced as compatibility requirements. Never publish account data, keys or private rollout evidence.

## Partner API changes

The automated publisher proposes one verified change at a time: the released contract, the affected integration guide and both changelogs. It checks the exact PR revision, tests, preview, active deployments, rollout flags and the hosted contract again before merging. It confirms the hosted result separately. A maintenance edit is not a new release. Do not duplicate an automated entry or use a merge date as a launch date.

For each change, explain who can use it, prerequisites, a realistic request, the result, failure handling and the next step. Check Getting Started, Authentication, relevant integration tutorials and crypto processing for affected examples. Use fictitious data, consistent terminology and the shared components. Keep the existing headings and any `partner-change` markers. Do not edit text inside `partner-operation` blocks by hand: correct the source contract. New integration behavior belongs in Developers, not the general product guide.

## Releasing documentation ahead of the code

Draft on a branch; keep pending features out of the public site tree and the release pin. Mark held source entries `## Unreleased`, link the affected draft pages and retain their `> **Not available yet.**` notices. Never put confidential information in this public repo, even in a draft. After release, reconcile the source, remove holds for the shipped feature, update the reviewed release pin where needed, and update the live articles and dated changelog together. Check the [build and editing instructions](site/README.md).

## Publication

Released operations share one Fumadocs layout. Write a short action-led summary and a description that explains when to call the method and what to do with its result. Document parameters, access, responses, errors and examples in OpenAPI. Keep the operation ID stable: it is the public URL. Use an existing tag where possible; newly released categories appear on the API Reference index until they have a dedicated section.

The release pin can carry verified changes under `updates.paths` (individual HTTP methods), `updates.schemas` and `updates.descriptions`. Only these entries modify the pinned base after historical corrections. The final JSON must match `artifactSha256`. Keep draft-only changes out of this object. Failed validation leaves the last successful site in place.

PRs produce previews only. On a successful `main` build, GitHub Actions publishes static files as a prerelease tagged `docs-<commit>`, separate from API versions. The host checks for the current main commit, keeps the previous version on failure, and never runs code from the archive. Check [revision.txt](https://developers.unigox.com/revision.txt) against the full commit SHA. Retry a failed build using **Actions → Self-hosted documentation** on main. If an interrupted upload leaves a draft release, inspect it and remove only the incomplete draft before retrying. Server runtime changes are a separate operator rollout.

For rollback, restore a verified static release. The retired GitBook publishers remain in Git history only. No GitBook credentials are needed.

## Source-specific release notes (not proof of deployment)

## Widget integration documentation

- [Integration Guide](./integration-guide/README.md) links the widget and Partner API instructions.
- [Edit the published Widget and API integration article in Unigox/guide](https://github.com/Unigox/guide/blob/main/site/content/guide/integration-guide/partner-integration-instructions.md). This repository keeps [the working draft](./integration-guide/partner-integration-instructions.md).
- [Personal widget settings](./integration-guide/partner-integration-instructions.md#personal-widget-settings) describes the upcoming per-user fee configuration. **Not available yet.**

The personal section is prepared ahead of release. Keep its availability notice and the linked `Unreleased` changelog entry until the coordinated feature is live. Only the released site tree is served to partners. Existing company widget and Partner API instructions retain their own settings and authorization contract.

## Crypto processing: Unigox Checkout

Start here for payment links, the checkout on a partner's site and customer deposit
addresses. One draft guide in six source files, held until release:

- `checkout-quickstart.md`: Quickstart (`tutorials/crypto-checkout`): which way to start,
  the no-code quickstart, the checkout on your site, and what you need.
- `checkout-embed.md`: create a payment and show the checkout on your site.
- `checkout-confirm.md`: confirm payments on your server (`tutorials/crypto-checkout-confirm`), with or without your wallet's key.
- `checkout-links.md`: make payment links and customers' deposit pages on your server
  (`tutorials/crypto-checkout-links`), and a payment page of your own.
- `checkout-reference.md`: networks and coins, troubleshooting, questions, types, changes, and
  notifications to your server (not available yet).
- `checkout-testing.md`: test without money, test before you go live, go live.
- `checkout-integration.md`: the same guide on one page.

These six files are written by `node scripts/crypto-checkout-guide-sync.mjs` in the
unigox.com repository from its `public/checkout-integration.md`; do not edit them here.

## Low-level payments API

- `crypto-payments.md`: low-level payments API: payment addresses for a payment page of
  your own (advanced).
- `api-reference/payment-addresses.md`: its API reference: signed address requests,
  responses, callback verification and transaction reconciliation.

These pages describe the memo-address release contract, initially checked against Quote
`653080043c2a23bc68316e58daac7c3de1f7cd02`. Deadline metadata, address projections,
webhook environment guidance and route-specific error responses were checked against Quote
`4de61c51b7b025d6993c27091259e7f3237e6af9` on 2026-10-15. Collection-network and token
selection rules were also checked against that Quote head, Agent
`7a2bc0d871aa26d49b3bf0628a6db56ea2ecf5c2` and Solana Monitor
`c5bc893465c6166b201680f4541114ea6a7b501d` on 2026-10-15. They do not claim deployment
or a live merchant canary. The wallet UI's Privy path does not accept merchant callback URLs;
these examples use direct EVM wallet signing.

The payout minimum and confirmed-amount additions describe the coordinated cost-slippage release contract.
The Quote projection and quote policy were checked against lane commit
`bf2592deec3896e71290fb4ca88a6e24638de525` on 2026-10-16. The Core, KMS, Relay, Account,
frontend, Quote and documentation lanes have been reviewed and tested. A funded adjusted-payout canary
is still required before enabling the policy or publishing these additions; historical receipts and
unfunded previews do not establish that this flow works on chain.

Deploy Core immutability first, then KMS/Relay enforcement, then Account/frontend projections.
Enable Quote policy emission after those dependencies are ready. Publish the documentation last,
after the funded canary and user preview. These edits do not establish that the behavior is deployed.

The Partner API OpenAPI spec also documents customer deposit-address allocation
and listing, including saved addresses returned with pending monitoring and the
per-network confirmations used before accepting payments. Those routes use the
Partner API base URL, API key and customer ownership checks. Their matching
Account/Quote readiness changes must be deployed before publishing this contract.

The partner wallet setup reference was checked against Account #690 at
`42ad9228cec0524aa628bf85221d907a8f2904ae`. It documents external-wallet enablement,
customer creation, challenge/sign/link, wallet state, XAI credits and partner wallet
webhooks. The three wallet operations are additions to the OpenAPI operation list;
publish a verified release pin only after the matching Account routes and deposit notifier are deployed and reviewed.

The wallet-signed Bridge paths use another base URL and authorization contract.
They remain in the separate Bridge payment reference; do not put them under the
Partner API's global server/API-key contract without per-operation overrides or
a dedicated bridge spec.

### Temporary EUR and GBP account opening notice on GitBook-owned pages

The Introduction, FAQ and Fees pages on the user guide and the Welcome and How it
works pages on the developer site are edited in GitBook. The reviewed sentences
and their replacements are in `scripts/account-opening-copy.mjs`.

After release approval, run the preflight with the existing `GITBOOK_TOKEN`
and developer `GITBOOK_SPACE` settings. Run each site independently.

```sh
node scripts/draft-account-opening-notice.mjs guide
node scripts/draft-account-opening-notice.mjs developers
```

Append `--create-draft` to prepare a change request for that site. The script
prints the draft ID, checks the revision, and verifies the saved rich-text
documents. Review the diff in GitBook before merging manually. If a run fails
after printing an ID, inspect the existing draft before starting another run.
