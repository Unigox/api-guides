# Publish the reviewed partner fee guide changes

This one-off workflow publishes only the fee paragraphs reviewed in PR 113. The frozen patch comes from guide publication `e8d2a763f5347da24df8f6c35d8b4d67749b411b` and documentation commit `bc132f54578bc2bbd50a6addfeb61af90effd1d4`. Those two guide files had no intervening changes. It leaves the unrelated `Unreleased` changelog, other guides, API operations and general publication guards unchanged.

After merging the PR, record the reviewed full main commit as `REVIEWED_MAIN_SHA`. The workflow accepts only that exact commit on main and verifies SHA-256 hashes of the two guides, patch, publisher and tests. It shares the existing guide publisher's concurrency lock.

First run a read-only preview with the existing Actions secret. No token enters a local shell or an artifact:

```sh
env -u GH_TOKEN -u GITHUB_TOKEN gh workflow run publish-partner-fee-guides.yml \
  --repo Unigox/api-guides --ref main \
  -f expected_sha="$REVIEWED_MAIN_SHA" -F publish=false
```

Review the run's `partner-fee-guide-plan` artifact. It contains the two current page snapshots and proposed Markdown. The publisher matches only the reviewed paragraphs and preserves other live content. It refuses altered or duplicate target paragraphs.

Then dispatch the same reviewed commit for publication:

```sh
env -u GH_TOKEN -u GITHUB_TOKEN gh workflow run publish-partner-fee-guides.yml \
  --repo Unigox/api-guides --ref main \
  -f expected_sha="$REVIEWED_MAIN_SHA" -F publish=true
```

The publication run takes a fresh read-only snapshot, rechecks page identities and content, creates one GitBook change request, and updates only:

- `tutorials/non-custodial-customers`
- `tutorials/funding-your-wallet`

It verifies the imported content and checks for concurrent live changes before merging, then reads and verifies both live pages. A staging mismatch leaves the change request unmerged and prints its ID. A fully applied patch makes no writes. The public site is never updated by PR checks, pushes, or the default read-only dispatch.

Validation: `node --test scripts/*.test.mjs` includes the publisher's live-page excerpt, preservation, stale-plan, import-failure, concurrent-edit and idempotence checks. No fee settings, service deployments or maintenance state are touched.
