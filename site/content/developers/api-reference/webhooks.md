# Webhooks

Signed notifications for orders, KYC/KYB, fiat accounts, business customers and wallet deposits. The system sends a signed HTTP POST to your configured webhook URL on every relevant event.

**Event model**

These event types are delivered:

| Event type                         | Fired when                                                                                                                                                                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order.status.changed`             | An order transitions to a new status                                                                                                                                                                                                           |
| `order.refund.required`            | An order's crypto is stuck in escrow and only your signature can return it                                                                                                                                                                     |
| `user.kyc.updated`                 | A user's KYC verification is approved, declined or put on manual review                                                                                                                                                                        |
| `fiat_account.updated`             | An issued fiat account changes status. No money moved.                                                                                                                                                                                         |
| `fiat_account.deposit.received`    | Money arrived on an issued fiat account. Not sent for a credit matched to exactly one off-ramp paid through that account, which `order.own_account_payout.updated` covers. A business customer's account sends it with `holder_type: business` |
| `fiat_account.payment.sent`        | Money left a business customer's account                                                                                                                                                                                                       |
| `fiat_account.payment.updated`     | A transfer on a business customer's account reached a new status (`pending`, `confirmed`, `sent`, `blocked`, `refused`, `refunded`…)                                                                                                           |
| `business_customer.kyb.updated`    | A business customer's KYB status changed                                                                                                                                                                                                       |
| `order.own_account_payout.updated` | An off-ramp paid through the customer's own fiat account was sent on to the bank, or stopped on the account                                                                                                                                    |
| `wallet.linked`                    | An external-wallet customer linked their address                                                                                                                                                                                               |
| `wallet.deposit.received`          | A bridge payment was credited to a linked customer wallet on XAI                                                                                                                                                                               |
| `wallet.withdrawal.status.changed` | A customer withdrawal from an external wallet changed status                                                                                                                                                                                   |

**Customer wallet events**

`wallet.linked` carries `user_uuid`, `address` and `linked_at`. The link response and `GET /api/v1/partner/users/{user_uuid}/wallet` confirm the link even if that notification is not delivered. This event has no automatic delivery retry.

`wallet.deposit.received` reports the credited XAI token and amount, with the source transaction and XAI settlement transaction. It reports supported bridge credits to linked wallets, not every transfer into that wallet. It does not include a memo or memo-lock ID.

```json
{
  "event_id": "evt_dep_42_12345",
  "event_type": "wallet.deposit.received",
  "created_at": "2026-10-18T10:01:00Z",
  "data": {
    "deposit_id": "intent:12345",
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "address": "0x1111111111111111111111111111111111111111",
    "chain_id": "660279",
    "crypto_currency": "USDC",
    "token_address": "0x37bf70ee0dc89a408de31b79cccc3152f0c8af43",
    "amount": "1",
    "amount_atomic": "1000000",
    "source_chain_id": "8453",
    "source_tx_hash": "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "tx_hash": "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "credited_at": "2026-10-18T10:00:00Z"
  }
}
```

Register and enable your webhook before accepting deposits. Deposit notifications retry failed delivery with the same `event_id` (first retry after 30 s, the wait doubling up to 6 h, at most 10 attempts); `data.deposit_id` identifies the credited payment. Process each deposit once within your partner account and environment. Return a 2xx after accepting the event. Delivery is bounded; disabling a webhook does not queue a later replay. Both wallet events use the partner signature scheme described below. `created_at` and the delivery signature can change on retry; `credited_at` is the settlement time.

**Payload shape — the fiat account events**

```json
{
  "event_id": "evt_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "event_type": "fiat_account.deposit.received",
  "created_at": "2026-09-18T10:04:23Z",
  "data": {
    "fiat_account_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    "holder_type": "retail",
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "transaction_id": "5f1b2c9a-1d44-4f0e-9c1a-2b5f0d7e9a31",
    "amount": "500.00",
    "currency": "EUR",
    "order_id": null
  }
}
```

`order_id` is the on-ramp this deposit funded, or `null` when it matched no order. The event is not sent for a credit matched to exactly one off-ramp paid through the customer's own fiat account (`payout_via_own_account: true`); `order.own_account_payout.updated` reports that money instead. Any other credit still sends it, including one held for review because it cannot be tied to a single order. `fiat_account.updated` carries `fiat_account_id`, `user_uuid`, `status` and `currency`. A business customer's account sends `fiat_account.deposit.received` (with `holder_type: business`) and `fiat_account.payment.sent` / `fiat_account.payment.updated` with a different `data`; see Business customers, Webhooks.

**Payload shape — `order.own_account_payout.updated`**

Sent only on an off-ramp paid through the customer's own fiat account (`payout_via_own_account: true`), when the onward payment to the bank you named reaches `sent_to_bank`, `held`, `under_review` or `left_on_account`, once per change of state. It does not change the order's `status`. The provider's payment into the customer's account, once matched to the order, does not send `fiat_account.deposit.received`.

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

`fiat_account_id` is omitted when the account is not one you can address by id. `amount` is a decimal string with at least two decimals.

All events share the same envelope (`event_id`, `event_type`, `created_at`, `data`) and the same signature scheme. The structure of the `data` object differs per event type.

**Payload shape — `order.status.changed`**

```json
{
  "event_id": "evt_a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "event_type": "order.status.changed",
  "created_at": "2026-02-01T12:00:05Z",
  "data": {
    "order_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    "status": "crypto_received",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "crypto_amount": "101.5",
    "crypto_currency": "USDT",
    "partner_fee": "1",
    "partner_fee_pct": 1,
    "fiat_amount": "152880.00",
    "fiat_currency": "NGN",
    "provider": "p2p",
    "payment_details_id": "987"
  }
}
```

`user_id` is the customer's `user_uuid`.

**Payload shape — `order.refund.required`**

Fired when an off-ramp order has stopped without a payout and its crypto is still in escrow. This has its own event type because there is no status change to carry it: the order reads `cancelled` from the moment it stopped, exactly like an order whose refund was already paid out, so a listener filtering on status transitions would never learn that anything is owed. It is sent **at most once per order**, and the same information is on `GET /orders/{order_id}` for as long as it stays true.

The `data` object is the order.status.changed payload plus `action_required`.

```json
{
  "event_id": "evt_refund_required_b2c3d4e5-f6a7-8901-bcde-f12345678901",
  "event_type": "order.refund.required",
  "created_at": "2026-09-09T09:14:00Z",
  "data": {
    "order_id": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
    "status": "cancelled",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "crypto_amount": "1000.25",
    "crypto_currency": "USDT",
    "fiat_amount": "3070.50",
    "fiat_currency": "KWD",
    "provider": "p2p",
    "payment_details_id": "987",
    "action_required": {
      "type": "authorize_refund",
      "message": "This order ended without a payout and the crypto is still in escrow. ...",
      "endpoint": "POST /api/v1/partner/orders/{order_id}/authorize-refund"
    }
  }
}
```

Act on it with the refund pair: `GET /orders/{order_id}/refund-authorization-parameters` for the transaction to sign, then `POST /orders/{order_id}/authorize-refund` with the signature. Nobody else can produce that signature — the escrow needs two of its three owners, we hold one key and you hold the other.

**Payload shape — `user.kyc.updated`**

Fired when a user's KYC status changes — to `VERIFIED`, `REJECTED`, or to a manual compliance review hold (`UNDER_REVIEW`). Use this event to unlock order creation for the user on your side (only on `VERIFIED`; `UNDER_REVIEW` is not cleared).

```json
{
  "event_id": "evt_2d8418dd-e3a8-4463-a11e-6b54f354ca90",
  "event_type": "user.kyc.updated",
  "created_at": "2026-03-10T11:37:42Z",
  "data": {
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "kyc_status": "VERIFIED"
  }
}
```

When KYC is declined, `rejection_reasons` is included:

```json
{
  "event_id": "evt_fc75484d-b374-4d05-b54e-820f3dd80e6d",
  "event_type": "user.kyc.updated",
  "created_at": "2026-03-10T12:00:00Z",
  "data": {
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "kyc_status": "REJECTED",
    "rejection_reasons": ["Document expired", "Photo quality low"]
  }
}
```

When a customer is placed on a manual compliance review hold, `kyc_status` is `UNDER_REVIEW`:

```json
{
  "event_id": "evt_9a1c7f20-4d3b-4e88-9f2a-1b6d0c5e7a3f",
  "event_type": "user.kyc.updated",
  "created_at": "2026-03-10T12:05:00Z",
  "data": {
    "user_uuid": "550e8400-e29b-41d4-a716-446655440000",
    "kyc_status": "UNDER_REVIEW"
  }
}
```

`kyc_status` values: `VERIFIED` | `REJECTED` | `UNDER_REVIEW`

`UNDER_REVIEW` is a manual compliance review: the customer is NOT cleared and can take up to 24 hours (unlike an automated check of a couple of minutes). Do not unlock order creation until `VERIFIED`.

**Signature verification**

Every delivery includes two headers for HMAC-SHA256 verification:

* `X-Unigox-Signature: sha256=<hex>` — HMAC of `"<timestamp>.<raw_body>"`
* `X-Unigox-Timestamp: <unix_seconds>`

Verification pseudocode:

```
expected = HMAC-SHA256(webhook_secret, "<timestamp>.<raw_body>")
valid    = constant_time_compare(expected, signature_from_header)
```

**Delivery guarantees**

* At-least-once delivery. Your endpoint may receive the same event more than once.
* De-duplicate by `event_id`.
* Respond with any 2xx status within 10 seconds to acknowledge receipt.

**Retry policy**

Failed deliveries (non-2xx or timeout) are retried with exponential backoff: 1 min → 5 min → 15 min → 1 h → 6 h → 12 h → 24 h (max 10 attempts over \~3.5 days).

**Partner-facing statuses** (`order.status.changed`)

| Status                                   | Description                                                                                                   |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `created`                                | Order created                                                                                                 |
| `awaiting_liquidity_provider`            | Waiting for vendor match                                                                                      |
| `awaiting_crypto_transfer_authorization` | Partner must authorize crypto transfer                                                                        |
| `crypto_transfer_authorization_pending`  | Authorization submitted, awaiting on-chain confirmation                                                       |
| `price_changed_requote_needed`           | Slippage exceeded at initiation; create a new quote                                                           |
| `crypto_received`                        | Crypto received in escrow                                                                                     |
| `fiat_payment_started`                   | Buyer submitted fiat payment proof                                                                            |
| `fiat_payment_review_started`            | Payment proof under review                                                                                    |
| `awaiting_fiat_received_confirmation`    | Proof approved, awaiting seller confirmation                                                                  |
| `completed`                              | Order completed, crypto released                                                                              |
| `cancelled`                              | Order cancelled or payment declined                                                                           |
| `failed`                                 | Escrow error, or fiat-anchored safety bound exceeded (see below)                                              |
| `dispute_started`                        | Dispute opened                                                                                                |
| `settlement_in_progress`                 | Delayed settlement (T+1): the release of the crypto has started or is confirmed, and the fiat has not arrived |
| `returned`                               | Delayed settlement (T+1): the bank sent the payout back and no new attempt has been approved yet              |
| `awaiting_vendor_escrow_funding`         | On-ramp: vendor accepted, funding escrow with crypto                                                          |
| `awaiting_fiat_transfer`                 | On-ramp: crypto locked in escrow, waiting for the fiat payment                                                |
| `fiat_transfer_pending`                  | On-ramp: fiat payment confirmed, awaiting vendor confirmation of receipt                                      |
| `send_out_pending`                       | On-ramp send-out: cross-chain transfer in progress                                                            |
| `send_out_completed`                     | On-ramp send-out: delivered on the destination chain                                                          |
| `send_out_failed`                        | On-ramp send-out: cross-chain transfer failed; the on-ramp itself stays completed                             |

**Fiat-anchored safety bound failure**

For fiat-anchored off-ramp orders (`anchor_type: "fiat"`), if the crypto cost we quote exceeds 1.20× the expected amount at the time of settlement, the order moves to `failed` status asynchronously (not during `/initiate`). The deposit is automatically refunded from escrow back to the partner wallet. Create a new quote to retry the trade flow.

**Settlement notifications (recipient received the fiat)**

Some liquidity providers automatically confirm when the fiat payout reaches the recipient's bank account or mobile wallet. When the provider matched to an order supports this, the order moves to `completed` on its own and you receive an `order.status.changed` webhook with `status=completed` — that webhook is your signal that the recipient has actually received the money.

Whether the matched provider sends this is reported per order by the `has_fiat_settlement_notification` field on the **quote** and **order** responses:

* `true` — the matched provider sends an automatic settlement confirmation. You will receive the `completed` webhook once fiat is delivered; no manual action is needed.
* `false` — no automatic confirmation for this order. Confirm delivery yourself by calling `confirm-fiat-received` (or rely on your own banking/payment systems).

A delayed settlement (T+1) quote, and a T+1 order once a liquidity provider has accepted it, always read `true`: the fiat leg ends in the `completed` webhook, and `confirm-fiat-received` refuses it. Every order a liquidity provider has not accepted yet, T+1 included, reads `false`; read the flag again after acceptance.

To match **only** providers that send settlement notifications, pass `has_fiat_settlement_notification: true` in the quote request — providers that can't offer it are then excluded from matching.

Availability is provider- and corridor-dependent: not every currency has a provider that sends settlement notifications, so always read the flag on each quote rather than assuming it. Manual `confirm-fiat-received` and the automatic confirmation are mutually idempotent — whichever happens first wins and the other is a safe no-op.
