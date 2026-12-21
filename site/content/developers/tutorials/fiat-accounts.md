# Fiat accounts

Issue dedicated fiat accounts (IBANs) for your own end customers, and read their balances, ledger and incoming payments — all under your partner API key.

This guide shows how to use fiat accounts. The endpoint-by-endpoint reference is the **Fiat Accounts** section of the API reference.

Give your customers an account of their own, in their own name, for them to be paid into — and read what lands on it.

**What you will build.** By the end of this guide one of your customers holds a real EUR or GBP account, you can show them where to send money, and you can see every deposit that arrives, including the one that funds an on-ramp order.

**What you need first.** A partner API key and the fiat accounts product switched on for you. It is not self-service; ask Unigox. `GET /api/v1/partner/fiat-accounts/config` answers whether it is on, and is the check to run first.

**How long it takes.** One call per customer once they are KYC-verified. The bank usually opens the account immediately, but not always, which is why the account has a `status` and fires a webhook when it changes.

## An account belongs to a customer, and has one id

The holder is a customer you already have: the one you created with `POST /api/v1/partner/users` and put through KYC. There is no second identity to register.

The account is addressed by **`fiat_account_id`**, a uuid, the way a person is addressed by `user_uuid`. That is the only id on it: there is no field called `id`, and nothing names the bank behind the account.

```
Your partner account
  └── customer (user_uuid)
        ├── KYC                — who they are
        ├── payment details    — THEIR outside bank, where off-ramp money goes
        ├── fiat accounts      — OUR issued account, where money comes in
        └── orders             — conversion; an on-ramp may be funded from the account
```

Accounts are held by individuals. Accounts issued to a company you onboarded through KYB are on their own endpoints: see [Business customers](/tutorials/business-customers).

## What you can and cannot do

You can open accounts and read them. v1 is **receive-only** for you: neither you nor the customer can move money off an account through this API, and converting what arrives is an order, not a transfer. EUR and GBP off-ramps are paid through the customer's account by Unigox itself, on to the bank you named; see [Paying an off-ramp through the account](#paying-an-off-ramp-through-the-account).

Automatic collection into your operating account is a separate, Unigox-managed arrangement; it does not require a transfer call from your integration. See [Collecting deposits into your operating account](#collecting-deposits-into-your-operating-account).

## Conventions

The same as the rest of the Partner API. Responses are wrapped:

```json
{ "success": true, "data": {} }
```

Errors carry a machine `code` you can branch on, a human `message`, and — for a gap in the customer's record — the fields at fault:

```json
{
  "success": false,
  "error": {
    "code": "ISSUANCE_NOT_READY",
    "message": "The bank needs a few details this customer's KYC record does not have.",
    "details": { "missing_fields": ["address", "postal_code"] }
  }
}
```

Field names are `snake_case` at every depth, authentication is the same `X-API-Key`, and every id is scoped to you: an account or a customer you do not own answers `404`, indistinguishable from one that does not exist.

## End to end

First create and KYC-verify a customer (`POST /api/v1/partner/users`, then the KYC flow), or reuse a verified customer you already have. Then:

1. Check what you can offer: `GET /fiat-accounts/config`.
2. Check the customer is ready: `GET /users/{user_uuid}`.
3. Open the account: `POST /fiat-accounts`.
4. Wait for `active`.
5. Show the customer where to pay in.
6. Read what arrives: `GET /fiat-accounts/{fiat_account_id}/transactions`.

### 1. See what you can offer

<!-- partner-change:e9ecc8db79496563390b -->
**Temporary pauses on new fiat accounts.** The configuration lists paused currencies in `paused_issuance_currencies`. Treat an absent field as an empty list. A new account request in a paused currency returns `503 ISSUANCE_PAUSED`. This applies to partners issuing accounts for individuals. Check the configuration before retrying. You can still retrieve a matching pending or active account.

[`POST /api/v1/partner/fiat-accounts`](/api-reference/operations/issuefiataccount) · [`GET /api/v1/partner/fiat-accounts/config`](/api-reference/operations/getfiataccountsconfig)

```http
GET /api/v1/partner/fiat-accounts/config
X-API-Key: <api-key>
```

```json
{
  "success": true,
  "data": {
    "enabled": true,
    "issues_accounts": true,
    "currencies": ["EUR", "GBP"],
    "issuers": { "EUR": ["NL", "MT"], "GBP": ["GB"] }
  }
}
```

`enabled` and `issues_accounts` say whether you may use the product and whether you may open accounts with it. `currencies` and `issuers` (currency → jurisdictions, default first) say what an account may be denominated in, and where it can be issued.

Entitlement is never an error here: when the product is off this still answers `200`, with `enabled: false` and a `disabled_reason`.

### 2. Check the customer is ready

```http
GET /api/v1/partner/users/{user_uuid}
X-API-Key: <api-key>
```

The customer carries one more object:

```json
{
  "fiat_account_issuance": {
    "ready": false,
    "missing_fields": ["address", "postal_code"]
  }
}
```

`ready: true` means the customer has supplied the required details. Check that the currency is open for new accounts, too. Anything under `missing_fields` is a field the bank needs and the KYC record does not have, named the way `PATCH /api/v1/partner/users/{user_uuid}/kyc` takes it: `address`, `city`, `postal_code`, `dob`, `id_number`, `id_type`. Fill them there and the customer is ready.

You can skip this check and read the same list off the refusal in step 3.

### 3. Open the account

```http
POST /api/v1/partner/fiat-accounts
X-API-Key: <api-key>
Content-Type: application/json
```

```json
{
  "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
  "currency": "EUR",
  "issuer_country": "NL"
}
```

`currency` is required and must be one `config.currencies` offers. `issuer_country` is optional: omitted, the currency's default jurisdiction is used. `postal_code` is accepted for the one jurisdiction that will not issue without one, and only when the KYC record has none; sent here, it is written onto that record.

```json
{
  "success": true,
  "data": {
    "fiat_account_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "currency": "EUR",
    "issuer_country": "NL",
    "status": "active",
    "created": true,
    "iban": "NL02EXMP0123456789",
    "bic": "EXMPNL2A",
    "bank_name": "Example Bank",
    "holder_name": "Jane DOE",
    "created_at": "2026-09-18T10:00:00Z"
  }
}
```

**Idempotent per (customer, currency, jurisdiction).** A repeat answers `201` with the same account and no `created` flag; it does not open a second one. One customer may hold accounts in several currencies, and in several jurisdictions of the same currency.

Registering the person with the bank happens behind this call, from the identity Unigox verified.

* The customer is not verified: `422 KYC_NOT_CLEARED`.
* The bank needs a field the KYC record does not have: `422 ISSUANCE_NOT_READY`, with `error.details.missing_fields`. Patch the KYC record and post again.
* The same account is already being opened: `409 PROVISIONING_IN_PROGRESS`.

### 4. Wait for `active`

An account is `pending` until the bank has opened it. Pending accounts have no pay-in details.

| `status`  | What it means                                                         |
| --------- | --------------------------------------------------------------------- |
| `pending` | Being opened. Do not tell the customer to transfer yet.               |
| `active`  | Open. The pay-in details are on the account and money may be sent.    |
| `failed`  | The bank refused. This account will not become usable.                |
| `closed`  | Retired. Its history stays readable; new deposits will not credit it. |

`fiat_account.updated` fires when this changes, and `GET /fiat-accounts/{fiat_account_id}` answers the same thing when you poll.

### 5. Show the customer where to pay in

```http
GET /api/v1/partner/fiat-accounts/{fiat_account_id}
X-API-Key: <api-key>
```

The pay-in details are shaped by the rail the account is on:

| Currency              | Fields                                                    |
| --------------------- | --------------------------------------------------------- |
| EUR (SEPA)            | `iban`, `bic`, `bank_name`, `holder_name`                 |
| GBP (Faster Payments) | `account_number`, `sort_code`, `bank_name`, `holder_name` |

Keys that do not apply are absent rather than empty. This view also carries `balances`, and `balances_unavailable: true` when the balance read failed: a balance we could not read is reported as unavailable rather than as zero.

`GET /api/v1/partner/fiat-accounts?user_uuid={user_uuid}` lists one customer's accounts, with the last four digits of the identifier rather than the whole one.

### 6. Read what arrives

```http
GET /api/v1/partner/fiat-accounts/{fiat_account_id}/transactions?page=1
X-API-Key: <api-key>
```

```json
{
  "success": true,
  "data": {
    "transactions": [
      {
        "transaction_id": "5f1b2c9a-1d44-4f0e-9c1a-2b5f0d7e9a31",
        "type": "credit",
        "amount": "500.00",
        "currency": "EUR",
        "order_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
        "description": "Invoice 2026-114",
        "created_at": "2026-09-18T10:04:22Z"
      }
    ],
    "has_more": false
  }
}
```

Only money coming in is listed, so every row is a `credit`. `order_id` names the on-ramp this deposit funded, and is `null` when it funded none. By default, that money stays on the customer's account. With collection enabled, it can instead be collected into your operating account as described below. `order_id: null` does not confirm that the funds are still available on the customer's account.

## Collecting deposits into your operating account

For partners with collection enabled, the flow is:

1. Create and KYC-verify the customer, open their fiat account and retrieve its payment details using the steps above.
2. The customer sends EUR to their own EUR IBAN. This credits a fiat account; it does not send crypto to the customer's wallet.
3. Unigox automatically collects eligible incoming credits into your configured operating account. A credit claimed to fund an on-ramp order follows that order instead and is not also collected. Your integration does not submit a separate transfer request.
4. Read your operating account's balances and ledger to reconcile the collected funds. Conversion and crypto withdrawal are separate operations, not an automatic consequence of the deposit.

Conversion and withdrawal are available in the B2B portal. The Partner API flow below requires a configured operating account. Confirm access with Unigox before using it. Both use your own UNIGOX wallet as the withdrawal destination; onward delivery to customers is outside this flow.

**Confirm the setup with Unigox before accepting deposits.** Collection is off by default and enabled separately for each partner. Your retail accounts product must remain active, and an operating account must be configured as the collection destination. Account issuance being enabled in `GET /fiat-accounts/config` does not confirm that collection is enabled. An IBAN in your company's own name is a separate account-opening requirement; do not assume that collection creates one.

The endpoints for reading the destination are:

* `GET /api/v1/partner/operating-account` — available fiat and crypto balances.
* `GET /api/v1/partner/operating-account/ledger?page=1` — entries on its ledger.
* `GET /api/v1/partner/operating-account/payments?page=1` — bank transfers, not a substitute for the ledger when following internal collection.

See the [Operating Account API](/api-reference/business-customers#get-api-v1-partner-operating-account) and [operating account ledger](/api-reference/business-customers#get-api-v1-partner-operating-account-ledger). These endpoints return `403 NO_OPERATING_ACCOUNT` if no operating account is configured. The `transfer-to-partner` endpoint under business customers moves a business customer's balance; it is not a transfer endpoint for these retail accounts.

**A deposit notification is not a collection confirmation.** `fiat_account.deposit.received` reports the credit to the customer's account. There is currently no published partner webhook confirming collection into your operating account: the historical `retail.settlement.completed` event is no longer published. Reconcile against the operating account's ledger and available balance before using the funds. Do not infer collection success from the deposit event or from the customer's incoming-transactions list. If a collection is unresolved, contact Unigox with the `fiat_account_id` and `transaction_id`; do not assume it completed or initiate a replacement transfer.

## Converting and withdrawing your operating balance

Use these calls with your partner `X-API-Key` after funds are available on your operating account. They do not change retail collection settings. The source account is resolved from your partner; no account ID is accepted in the body.

### Convert fiat to crypto

`POST /api/v1/partner/operating-account/conversions`

Supply a unique `Idempotency-Key` header (1–128 letters, digits, dots, underscores, colons or hyphens). This submits a market conversion using the same balance and fee handling as the portal. It is not a price quote. Bank availability, supported pairs, balances and fees still apply.

```json
{"amount":"1.00","currency":"EUR","crypto_currency":"USDC"}
```

`amount` is the fiat amount to spend, a positive decimal string with at most two decimals. `currency` is `EUR` or `GBP`; `crypto_currency` is `USDC` or `USDT`. This endpoint buys crypto; it does not sell crypto for fiat. Read the operating balance after conversion before deciding how much crypto to withdraw.

### Withdraw to your own UNIGOX wallet

`POST /api/v1/partner/operating-account/withdrawals`

Use another unique `Idempotency-Key` and supply:

```json
{"amount":"1.00","currency":"USDC"}
```

`amount` is a positive crypto amount with at most six decimals; `currency` is `USDC` or `USDT`. Unigox resolves the **single partner owner's own UNIGOX EVM deposit address** on the server, exactly the destination used by the portal for that owner. The partner must have exactly one live owner with a configured wallet. Missing or ambiguous ownership returns `422 OWNER_WALLET_REQUIRED` before any withdrawal is submitted. An unavailable deposit address returns `503 WALLET_UNAVAILABLE`.

Do not send a destination address, chain, operator ID or source account ID. Unknown fields are rejected. This endpoint does not send directly to end-customer wallets. The banking leg uses Ethereum to the owner's UNIGOX deposit address. Subsequent credit to the UNIGOX wallet is separate from acceptance of the banking withdrawal; check the wallet balance before spending it. Withdrawal/network fees still apply.

### Receipts and safe retries

A recorded submission returns `202` with the Partner API envelope:

```json
{
  "success": true,
  "data": {
    "operation_id": "ef5ecacb-80cf-42f6-bd9d-f5060d607869",
    "type": "conversion",
    "status": "submitted",
    "amount": "1",
    "currency": "EUR",
    "crypto_currency": "USDC"
  }
}
```

Read the recorded outcome with `GET /api/v1/partner/operating-account/operations/{operation_id}`. It is scoped to your partner and returns `404 OPERATION_NOT_FOUND` for another partner's receipt. Conversion receipts may include `conversion` (reported amounts, price, bank fee and bank status) and `fee` (the recorded Unigox fee). Withdrawal receipts include the server-resolved `destination_address`. Provider identifiers are not exposed.

| Status         | Meaning and next step                                                                                                                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `in_progress`  | The request was durably recorded but its outcome is not yet recorded. Read again or repeat the identical request with the same key. If it persists, contact Unigox.                                  |
| `submitted`    | The bank acknowledged the request. This is not confirmation of final wallet delivery or settled conversion balances. Read the operating ledger/balances and, for withdrawal, the destination wallet. |
| `failed`       | The request was definitively rejected before acceptance. Correct the cause before submitting a new operation with a new key.                                                                         |
| `needs_review` | The outcome is uncertain. Contact Unigox with `operation_id`; do not submit a replacement.                                                                                                           |

The GET endpoint returns the stored submission receipt, not a live bank or blockchain status poll. No new operation-status webhook is published by this release.

Retry a lost or timed-out response with the **same key and identical request**. A replay returns the stored receipt with `200` and does not submit money again. Reusing a key for a different amount, currency or operation type returns `409 IDEMPOTENCY_CONFLICT`. Keys are scoped to the partner and shared by both POST endpoints. They are retained, including after a failed request; they do not expire.

Only one unresolved operation per partner may be submitted. A new key while another operation is `in_progress` or `needs_review` returns `409 OPERATION_UNRESOLVED`. An interrupted process does not clear this protection. `503 OPERATION_UNCONFIRMED` means the outcome could not be persisted; its error details contain `operation_id`. Use the same key to read the retained claim and ask Unigox to reconcile it.

These safeguards cover these API calls. Do not issue a replacement through the portal while an API operation is unresolved. Example amounts above illustrate request shape; confirm current provider minimums and fees before initiating a real transaction.

## Unused accounts are closed

An account with no transactions for a period set by Unigox (30 days by default) is closed automatically. You receive `fiat_account.updated` with `status: closed`, as for any close.

To serve the customer again, open a new account with the usual request ([Open the account](#id-3.-open-the-account)). It comes with new pay-in details.

## Webhooks

These events come in the same envelope and with the same signature as `order.status.changed`. The retail `fiat_account.deposit.received` and `fiat_account.updated` (except when an account is closed) are sent once and are not retried.

| `event_type`                       | Fired when                                                                                                                                                                      | `data`                                                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `fiat_account.updated`             | The account's status changed. No money moved.                                                                                                                                   | `fiat_account_id`, `user_uuid`, `status`, `currency`                                                                    |
| `fiat_account.deposit.received`    | Money arrived on the account. Not sent for a credit matched to exactly one off-ramp paid through the account (see `order.own_account_payout.updated`).                          | `fiat_account_id`, `holder_type` (`retail`), `user_uuid`, `transaction_id`, `amount`, `currency`, `order_id` (nullable) |
| `order.own_account_payout.updated` | An off-ramp paid through the account was sent on to the bank, or stopped on the account. See [Paying an off-ramp through the account](#paying-an-off-ramp-through-the-account). | `order_id`, `user_uuid`, `own_account_payout_status`, `fiat_account_id` (omitted when none), `amount`, `currency`       |

Register your endpoint with `POST /api/v1/partner/webhooks` as usual; there is no per-event subscription.

`fiat_account.deposit.received` does not confirm collection into your operating account. See [collection and reconciliation](#collecting-deposits-into-your-operating-account); `retail.settlement.completed` is no longer published.

Accounts of business customers send `fiat_account.deposit.received` too, with `holder_type: business`, and `fiat_account.payment.sent` when money leaves. See [Business customers: Webhooks](/tutorials/business-customers#webhooks).

## Paying for an on-ramp from the account

When a customer holds an account in the order's currency, the on-ramp is funded from it instead of from a vendor's bank details. Such an order carries `fiat_funding_source: "own_account"` and the `fiat_account_id` it is funded from, its `next_action` is `deposit_to_user_account`, and it has no `vendor_payment_details`.

The customer transfers the order's amount into their own account, and the deposit completes the order: `confirm-payment-sent` is not used and answers `409 OPERATION_NOT_ALLOWED`. The transaction on the account carries that `order_id`, so the two books can be reconciled against each other.

Open the order first, then have the customer transfer. A deposit is matched to an open order of the same customer by amount, to the cent; two open orders for the same amount are held for review rather than guessed between.

The order waits for the transfer until `payment_deadline_at` (UTC), on the order and on its `order.status.changed` event. Show it to the customer as the time to pay by. After it the order can be cancelled, and is: on your next read of the order, and in any case within about 20 minutes. A transfer that lands after the deadline but before the cancellation may still complete the order, but that is not guaranteed. One that lands after the cancellation stays on the account, where [`pay-from-balance`](#paying-from-money-already-on-the-account) can use it for a new order.

### Paying from money already on the account

With collection disabled, a deposit that arrives with no open order stays on the customer's account (`fiat_account.deposit.received` with `order_id: null`). Funds already collected into your operating account cannot be spent from the customer's account with this endpoint. To use it for an on-ramp, open the order as usual, then pay it from the balance instead of asking for a new transfer:

```
POST /api/v1/partner/orders/{order_id}/pay-from-balance
```

No body. The order's `fiat_amount` is taken from the account the order names in `fiat_account_id`, and the order then continues exactly as if that amount had just arrived. The answer is the order. It is offered in `allowed_actions` as `pay-from-balance` while the order is `awaiting_fiat_transfer`.

Read `balances` on the account first (`available` is what can be spent). Calling it again for the same order never takes the money twice.

If the order shows `completed` but `allowed_actions` still lists `pay-from-balance`, the money was taken and handing over the crypto has not finished: call it again to retry. It does not take the money a second time.

| Error                          | HTTP | Meaning                                                                                                                                                                                                        |
| ------------------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INSUFFICIENT_BALANCE`         | 422  | The available balance does not cover the order's `fiat_amount`. Nothing was taken.                                                                                                                             |
| `OPERATION_NOT_ALLOWED`        | 409  | The order is not paid from the customer's own account (`fiat_funding_source` is not `own_account`), a transfer already funds it, or part of the balance is under review and the rest does not cover the order. |
| `FIAT_ACCOUNT_REQUIRED`        | 409  | The customer has no open fiat account this order can be paid from. Nothing was taken.                                                                                                                          |
| `INVALID_STATUS`               | 409  | The order is not waiting for its fiat, or its payment window has closed.                                                                                                                                       |
| `KYC_NOT_CLEARED`              | 422  | The customer is no longer cleared.                                                                                                                                                                             |
| `PAY_FROM_BALANCE_UNAVAILABLE` | 503  | Paying from the balance is not available right now. Nothing was taken; the customer can still transfer.                                                                                                        |
| `INTERNAL_ERROR`               | 500  | Read the order before retrying; a retry never takes the money twice.                                                                                                                                           |

## Paying an off-ramp through the account

EUR and GBP off-ramps are paid through the customer's own fiat account in that currency: into the account first, then on to the bank you named, both in the customer's name. Their bank shows the customer as the sender, not Unigox. There is nothing to switch on. It applies once customer fiat accounts are active for your partner in that currency (`GET /api/v1/partner/fiat-accounts/config`).

**When it applies.** An off-ramp (crypto to fiat) in EUR or GBP that pays the customer's own bank, named by `payment_details` (a third party is still paid through a Recipient). If a liquidity provider that pays banks directly can take the order, it may still be paid straight to the bank, as before.

**The customer needs an active account.** If they have none in the order's currency, the quote opens one for them, as `POST /api/v1/partner/fiat-accounts` would, and answers `409 FIAT_ACCOUNT_OPENING` with `error.details.fiat_account_id`. Wait for `fiat_account.updated` to report it `active`, then quote again. Opening needs the customer's verified KYC with an address. Opening it yourself in advance avoids the wait.

**The bank you name must be payable from the account.** Same currency, the account's rail (SEPA to an IBAN for EUR, Faster Payments for GBP), and a holder name that matches the customer. A Wise username or a Revolut tag, for example, cannot be paid from the account.

**When it cannot be paid this way, the quote is refused,** unless a liquidity provider that pays banks directly takes the order:

| `error.code`                     | Status | What it means                                                                                                                                       |
| -------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FIAT_ACCOUNT_OPENING`           | 409    | The customer's account in this currency is being opened. `details.fiat_account_id`, `details.fiat_account_status`. Quote again once it is `active`. |
| `FIAT_ACCOUNT_REQUIRED`          | 409    | The order cannot be paid through the customer's account. `details.reason` says why (below); `details.missing_fields` lists KYC fields to complete.  |
| `FIAT_ACCOUNTS_NOT_ENABLED`      | 409    | Customer fiat accounts are not active for your partner in this currency. Ask Unigox to enable them.                                                 |
| `FIAT_ACCOUNT_CHECK_UNAVAILABLE` | 503    | The payout route could not be checked. Nothing was created; retry shortly.                                                                          |

`details.reason` on `FIAT_ACCOUNT_REQUIRED`:

| `reason`                                                                              | What to do                                                                            |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `kyc_not_verified`                                                                    | The customer completes KYC.                                                           |
| `kyc_details_missing`                                                                 | Complete the fields in `details.missing_fields` (for example the address).            |
| `currency_not_supported`, `country_not_supported`                                     | An account cannot be opened for this customer in this currency.                       |
| `issuance_not_available`, `issuance_failed`, `issuance_needs_support`, `bank_refused` | The bank did not open the account. Contact Unigox.                                    |
| `identity_linked_to_another_customer`                                                 | This person already holds an account under another of your customers. Contact Unigox. |
| `customer_not_found`                                                                  | No such customer, or not yours.                                                       |
| `account_not_payable`                                                                 | The customer's account cannot send this payment. Contact Unigox.                      |
| `onward_rail_not_supported`                                                           | The bank you named is not on the account's rail (see above). Name another bank.       |
| `onward_name_mismatch`                                                                | The holder name of the bank you named does not match the customer.                    |
| `onward_destination_is_source`                                                        | You named the customer's fiat account itself. Name their outside bank.                |
| `onward_destination_unusable`, `onward_destination_not_found`                         | The bank details you named cannot be used. Check or re-create them.                   |

**Name the customer's outside bank, not the account.** An off-ramp quote whose `payment_details_id` is the payment details of the customer's fiat account is refused with `400 INVALID_PAYMENT_DETAILS`: always for an account you opened through this API, and in EUR and GBP for any account Unigox issued to the customer. Name the customer's outside bank; the payout goes through their account on its own.

The initiate checks the same again, and answers the same codes if something changed since the quote.

**What happens.** Two transfers, both in the customer's own name:

1. The liquidity provider pays the fiat into the customer's own account. When this credit is matched to exactly one such order, it is that order paying out, not a deposit: `fiat_account.deposit.received` is not sent for it, and `order.own_account_payout.updated` tells you what happens to the money. Any other credit on the account sends `fiat_account.deposit.received` as before, including one Unigox holds for review because it cannot be tied to a single order.
2. Unigox pays it on from that account to the bank you named. The customer's bank shows the customer as the sender, not Unigox.

You may call `confirm-fiat-received` as today. If you do not, the order is confirmed once Unigox has matched the money on the customer's account, and the escrow is released after the offer's release time. The transactions list shows only money coming in, so the onward payment is not a row there; follow it with `own_account_payout_status`.

**What you see.** Only on such an order, these fields are added. Every other order looks exactly as before.

* `POST /api/v1/partner/offramp/initiate` answers `payout_via_own_account: true`.
* `GET /api/v1/partner/orders/{order_id}`, and each item of `GET /api/v1/partner/orders`, carry `payout_via_own_account: true`, `own_account_payout_status` and the `fiat_account_id` the money goes through.
* `order.status.changed` for such an order carries `payout_via_own_account: true`, and its `payment_details_id` is the payment details you named, not the account's.

`status: completed` means the liquidity provider paid the customer's own account. Whether the money has reached the bank is `own_account_payout_status`:

| `own_account_payout_status` | What it means                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------- |
| `awaiting_credit`           | Nothing has landed on the customer's account for this order yet.                                  |
| `in_progress`               | The money landed; the onward payment is queued, being sent, or being retried.                     |
| `sent_to_bank`              | The money was sent on to the bank you named.                                                      |
| `under_review`              | The onward payment ended without a clear result. Unigox checks it; nothing retries it on its own. |
| `held`                      | The money is on the customer's account and is not moving on by itself. Contact Unigox.            |
| `left_on_account`           | Unigox decided the money stays on the customer's account.                                         |

The field is omitted when the state cannot be read at that moment; read the order again.

**The event.** `order.own_account_payout.updated` is sent when the onward payment reaches `sent_to_bank`, `held`, `under_review` or `left_on_account`, once per change of state. `in_progress` and `awaiting_credit` are not sent; read the order for them. It does not change the order's `status`.

```json
{
  "event_id": "evt_own_account_payout_1234_sent_to_bank_3f9a1c0b7d2e4a55",
  "event_type": "order.own_account_payout.updated",
  "created_at": "2026-10-16T12:00:00Z",
  "data": {
    "order_id": "9f1c6b7e-0000-4000-8000-000000000042",
    "user_uuid": "c0ffee00-0000-4000-8000-000000000001",
    "own_account_payout_status": "sent_to_bank",
    "fiat_account_id": "6b1d2c3e-0000-4000-8000-000000000007",
    "amount": "250.00",
    "currency": "EUR"
  }
}
```

`amount` is a decimal string with at least two decimals. `fiat_account_id` is omitted when the account is not one you can address by id. Deduplicate by `event_id`.

A third party is still paid through a Recipient, never through this account.

## Errors

| `error.code`                 | Status | What it means                                                                                 |
| ---------------------------- | ------ | --------------------------------------------------------------------------------------------- |
| `UNSUPPORTED_CURRENCY`       | 400    | Not in `config.currencies`.                                                                   |
| `UNSUPPORTED_ISSUER_COUNTRY` | 400    | Not in `config.issuers[currency]`.                                                            |
| `POSTAL_CODE_REQUIRED`       | 400    | This jurisdiction will not issue without one, and neither the body nor the KYC record has it. |
| `PRODUCT_NOT_ACTIVATED`      | 403    | The product is not active on your partner.                                                    |
| `ISSUANCE_NOT_GRANTED`       | 403    | You may read accounts but not open them.                                                      |
| `CUSTOMER_NOT_FOUND`         | 404    | No such customer, or not yours.                                                               |
| `FIAT_ACCOUNT_NOT_FOUND`     | 404    | No such account, or not yours.                                                                |
| `PROVISIONING_IN_PROGRESS`   | 409    | The same account is already being opened. Read it rather than retrying.                       |
| `KYC_NOT_CLEARED`            | 422    | The customer is not KYC-verified.                                                             |
| `ISSUANCE_NOT_READY`         | 422    | Verified, but the bank needs the fields in `error.details.missing_fields`.                    |
| `CURRENCY_NOT_PRICED`        | 422    | No pricing is configured for this currency yet.                                               |
| `BANKING_ERROR`              | 502    | The bank refused or failed the request.                                                       |
| `ISSUANCE_PAUSED`            | 503    | Check `paused_issuance_currencies`. Retry only after the pause ends. |
| `BANKING_UNAVAILABLE`        | 503    | The bank could not be reached. Nothing was done.                                              |

Both banking failures are safe to retry: issuance is idempotent per (customer, currency, jurisdiction), so a retry either finishes the account or returns the one that was already opened.
