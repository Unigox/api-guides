# Funding your wallet

Your Unigox partner account is itself an account with a wallet, and that wallet is what moves crypto on both sides of the API. You top it up in advance for off-ramp orders; on-ramp orders pay into it.

This page applies to **off-ramp, third-party payouts and on-ramp alike**, for your `partner_wallet` customers:

* **Off-ramp and third-party payouts.** The wallet funds each order: it signs the transfer into the order's escrow. It appears as `sender_address` on `GET /orders/{order_id}/transfer-authorization-parameters`.
* **On-ramp.** The wallet does not fund the order; it receives the purchased crypto, which is then sent on to your customer from there. It appears as `sender_address` on `GET /orders/{order_id}/bridge-authorization-parameters`.

For `external_wallet` customers the customer's own address is used instead; see [Non-custodial customers](/tutorials/non-custodial-customers). If you set a fee wallet, your markup goes there.

You hold the private key to that wallet: every movement out of it is authorized by an EIP-712 signature you produce.

The practical consequence: **an empty balance stops every off-ramp order and payout**, not just the next one. Keep the wallet funded ahead of demand.

## Before offering an on-ramp send-out

The same [2% Bridge cost limit and fixed-fee minimums](/tutorials/non-custodial-customers#minimum-amounts-with-fixed-bridge-fees) apply to an order-bound send-out. Its input is the crypto released to your partner wallet **after your withheld partner fee**, not the order's fiat amount or the recipient's final amount. For example, a $0.60 Tron service fee needs at least $30 of bridge input, and a $0.25 Ethereum service fee needs at least $12.50, before any additional route, swap or account-opening costs.

`GET /orders/{order_id}/bridge-authorization-parameters` obtains and checks the bridge quote only after the order's crypto has been released. An amount that exceeds the 2% cost limit can therefore be refused with `422 AMOUNT_TOO_LOW` **after the customer has paid**. That refusal does not reverse the completed purchase or move the crypto out of the XAI wallet. Account for the destination's minimum before collecting payment, and handle a refused send-out instead of promising delivery based only on the on-ramp quote.

## Where to see your wallet

Sign in to unigox.com with your partner account and open **My Wallet**. It shows your balance and your wallet address. The address does not change, and it is the same address returned as `sender_address` by the authorization endpoints above. If those two ever disagree, stop and contact Unigox rather than sending to either.

## Check your balance by API

All partners with Partner API access can [check their funding wallet balance](/api-reference/operations/getpartnerfundingbalance).

Before collecting payment for a payout you fund, check the token you will send.
Call from your server with your own API key. Send one currency per request and
no other parameters. Your key selects your current partner funding wallet.

```sh
curl -sS 'https://api.unigox.com/api/v1/partner/wallet/funding-balance?crypto_currency=USDC' \
  -H "X-API-Key: $UNIGOX_API_KEY"
```

```json
{
  "success": true,
  "data": {
    "crypto_currency": "USDC",
    "wallet_address": "0x1111111111111111111111111111111111111111",
    "token_address": "0x2222222222222222222222222222222222222222",
    "balance_available": true,
    "balance_atomic": "125000000",
    "balance": "125.000000",
    "decimals": 6
  }
}
```

- **HTTP 200 and `balance_available: true`** means you can compare
  `balance_atomic` as an integer with the amount required in the same token
  and units. Here 125 USDC covers a transfer of 40 USDC (40000000 units).
  Use `balance` for display. An empty wallet returns `balance_atomic: "0"`.
- **HTTP 200 and `balance_available: false`** means the balance is unknown.
  Both amount fields are absent. Pause collection and retry with backoff.
- **If funds are short**, wait for the top-up to reach XAI and read again.
  A confirmation on the sending chain alone does not mean you can spend it.
- **On errors**, check the currency and parameters (400), key (401) or
  Partner API access (403). On a timeout or 5xx, pause and retry with backoff.
  Contact support if your wallet remains unavailable.

The read reserves nothing. Allow for concurrent orders. For an existing order,
check its transfer authorization parameters for the actual sender and amount.
Handle `422 INSUFFICIENT_BALANCE` at authorization even after a successful read.
For a customer who funds from an external wallet, [check the customer's own wallet](/tutorials/non-custodial-customers).

## The wallet lives on XAI

Your wallet address is on the **XAI** chain. Send only USDC or USDT on XAI to it. A transfer on any other chain to your XAI address is **not recoverable**.

The token you fund with must be the token your orders are denominated in: a USDC order cannot be funded by a USDT balance.

## Funding from another chain

You do not have to source USDC on XAI yourself.

Unigox provisions a deposit address for your account on each supported chain and monitors it. A deposit that lands there is moved to your XAI wallet automatically and credited 1:1 with no fee, usually within minutes; a deposit held for a compliance check is credited after review.

In **My Wallet**, choose **Add Money**, then **Deposit from External Wallet or Exchange**, to see them. Each chain has its own address, and each accepts only the tokens listed against it:

| Deposit chain                                                              | Accepted   |
| -------------------------------------------------------------------------- | ---------- |
| Ethereum, Arbitrum, BNB Smart Chain, Polygon, Optimism, HyperEVM, Unichain | USDC, USDT |
| Base, Avalanche                                                            | USDC       |
| Solana                                                                     | USDC, USDT |
| Tron                                                                       | USDT       |
| TON                                                                        | USDT       |

Other tokens may be credited, but only USDC and USDT can fund orders.

USDC is credited as USDC on XAI and USDT (including USDT0) as USDT.

Very small amounts can round down to zero after decimal conversion; send at least 1 USDC or USDT.

> **Danger**
>
> **A deposit address is not your XAI wallet address, and the two are never interchangeable.** Sending Solana USDC to your XAI address, or XAI USDC to your Solana deposit address, is unrecoverable in either direction. Sending a token a chain does not accept, such as USDC to Tron, is equally unrecoverable.
>
> Always take the address for the exact chain you are sending from, check it against the accepted-token list, and send a small test amount first.
