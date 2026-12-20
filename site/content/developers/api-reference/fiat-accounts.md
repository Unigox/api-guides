# Fiat Accounts

Accounts Unigox issues to your customers, in their own name, for them to be paid into.

A fiat account belongs to a customer you created with `POST /api/v1/partner/users` and put through KYC, and it is addressed by its own `fiat_account_id`. Open one, show the customer where to pay in, and read what lands on it. In v1 neither you nor the customer can move money off an account through this API, and converting it is an order. EUR and GBP off-ramps are paid through the customer's account by Unigox itself, on to the bank you named: see `payout_via_own_account` on the order.

Optional automatic collection into the partner's operating account is configured separately by Unigox; it does not require a retail transfer API call. Issuance enablement does not confirm collection enablement. A deposit notification does not confirm collection completion. See [collection and reconciliation](/tutorials/fiat-accounts#collecting-deposits-into-your-operating-account).

An optional product Unigox activates per partner. `GET /api/v1/partner/fiat-accounts/config` answers whether it is on for you, before any customer is in scope.
