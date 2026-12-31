const notice = "Opening new EUR and GBP accounts is temporarily unavailable.";
const comingSoon = {
  before: "Virtual and named fiat accounts (EUR IBAN, GBP, USD) are coming soon.",
  after: notice + " Contact us about USD account availability.",
};

// Exact sentences from the public Markdown for these five GitBook-owned pages.
export const sites = {
  guide: {
    host: "guide.unigox.com",
    pages: {
      "introduction": [comingSoon, {
        before: "for instant integration — with named fiat accounts (EUR, GBP, USD) coming soon.",
        after: "for instant integration.",
      }],
      "faq": [comingSoon],
      "user-guides/fees": [{
        before: "Pricing for upcoming fiat account services (virtual and named accounts) is available on request.",
        after: "Pricing for fiat account services is available on request. " + notice,
      }],
    },
  },
  developers: {
    host: "developers.unigox.com",
    pages: {
      "basics/how-it-works": [{
        before: "An optional product: issue dedicated fiat accounts (IBANs) to your own end customers, then read their balances, ledger and incoming payments.",
        after: notice + " You can use the API to read balances, ledger entries and incoming payments for existing accounts.",
      }],
      "getting-started/welcome-to-the-unigox-api-documentation": [{
        before: " to issue IBANs for your own customers.",
        after: " for account integration details. " + notice,
      }],
    },
  },
};
