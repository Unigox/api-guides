# Updating Unigox Developers

Start with [what to edit](README.md#what-to-edit), the [release rules](README.md#partner-api-changes) and [editing and preview checks](site/README.md#editing). These instructions apply to people and automated contributors.

- Use verified public behavior. Write for the person integrating the API: what to call, when, what comes back and what to do next. Use the existing Markdown and generated reference layout. Keep operation IDs, links and historical anchors stable.
- Preserve release markers and generated instructions. Keep private records and secrets out of all branches, examples and PRs. Never submit live payment requests to test a document.
- Run the [local checks](site/README.md#local-review) with Node 24 and review the rendered pages. Only report a change as live once the hosted revision and affected pages match.
