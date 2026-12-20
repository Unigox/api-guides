# User Management

Create and manage your customers, put them through KYC, hold their payout details — and issue the fiat accounts they are paid into.

All of it hangs off one customer. `POST /api/v1/partner/users` creates them and answers with the `user_uuid` every route below takes in its path; KYC verifies them; and an account is opened for that same person. There is no second identity to register and no separate customer record for banking — the person Unigox verified is the person the account belongs to.

**Customer-owned wallets and crypto deposits**

1. Ask Unigox to enable external-wallet customers for your partner account.
2. Create the customer with `wallet_type: external_wallet`. Omitting it creates a `partner_wallet` customer. The type is fixed at creation; use the same type when repeating a request for an existing `user_ref`.
3. Request `POST /api/v1/partner/users/{user_uuid}/wallet/challenge` for the customer's EVM address. Have that wallet sign the returned `message` unchanged with `personal_sign` or its equivalent `signMessage` operation.
4. Submit `address`, `message` and `signature` to `POST /api/v1/partner/users/{user_uuid}/wallet`. `GET` on that path returns the link status and XAI balances.
5. Allocate deposit addresses and check their monitoring status before accepting payments. Supported deposits are credited to the linked wallet on UNIGOX, on XAI (chain ID 660279). Register your partner webhook to receive `wallet.deposit.received` after a bridge credit.

Enabling external-wallet customers controls new customer creation. Existing external-wallet customers can still link their wallet, read it and deposit if that permission is later disabled. These routes use `X-API-Key` and your customer UUID. Wallet-signed Bridge memo addresses use the separate Bridge payment API; the partner deposit-address routes do not attach memos.
