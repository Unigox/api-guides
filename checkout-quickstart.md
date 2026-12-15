# Crypto processing: get started

> **Not available yet.** Crypto processing is not released: `https://www.unigox.com/checkout.js` and the other addresses on this page can answer 404 until it is. Once released, crypto processing is in early access, turned on per business.

> **Crypto processing guide:** **Get started** · [Website checkout](https://developers.unigox.com/tutorials/crypto-checkout-embed) · [Confirm payments](https://developers.unigox.com/tutorials/crypto-checkout-confirm) · [Deposit pages and signed links](https://developers.unigox.com/tutorials/crypto-checkout-links) · [Test and go live](https://developers.unigox.com/tutorials/crypto-checkout-testing) · [Reference](https://developers.unigox.com/tutorials/crypto-checkout-reference)

Crypto processing lets your customers pay you in USDT, USDC, USDG and USDT0 on 13 networks. Unigox shows the payer the amount, the address and the progress of the transfer, so you do not build a payment page. Each payment arrives in your Unigox wallet (your balance at Unigox) in the coin the customer sent: Unigox does not convert it.

This page shows how to open crypto processing for your business, the shortest way to take payments on your website, and how to create a payment link, an invoice and a customer's deposit addresses in the portal, which needs no code. The other pages give the developer of your website every detail. The guide's terms: [Words this guide uses](https://developers.unigox.com/tutorials/crypto-checkout-reference#words-this-guide-uses).

## Pick your task

| What you want to do | Code | Where |
| --- | --- | --- |
| Send a customer a link to pay an order | None | [Your first payment link](#your-first-payment-link) |
| Send an invoice with a PDF | None | [Send an invoice](#send-an-invoice) |
| Give a customer permanent addresses to top up a balance | None | [Give a customer deposit addresses](#give-a-customer-deposit-addresses) |
| Take payments on your website: a **Pay with crypto** button, the checkout inside your page, or a payment page | A few lines on your page and one request on your server, with your API key | [Your website in four steps](#your-website-in-four-steps), then [Website checkout](https://developers.unigox.com/tutorials/crypto-checkout-embed) |
| Mark orders paid on your server | One request with your API key | [Confirm payments](https://developers.unigox.com/tutorials/crypto-checkout-confirm) |
| Create deposit pages, or payment links that stay open longer than 7 days, from your server | Server code and your wallet's private key | [Deposit pages and signed links](https://developers.unigox.com/tutorials/crypto-checkout-links) |
| Build your own payment page | Server and page code, and your wallet's private key | [Your own payment page](https://developers.unigox.com/tutorials/crypto-payments) |
| Check your integration before real customers pay | None | [Test and go live](https://developers.unigox.com/tutorials/crypto-checkout-testing) |

## How a payment works

1. A payment starts as an order or as a payment link. On your website, your server creates a new order for each payment, with your API key. A payment link is one you create in the portal and send to one customer. Both open at `https://www.unigox.com/pay/{token}`.
2. The customer opens the checkout, on a Unigox page or on your site, and picks a coin and a network.
3. The customer sends the amount from any wallet or exchange. Each order and each link has its own addresses, so the customer adds no memo or tag.
4. Unigox adds the payment to your Unigox wallet, in the same coin and the same amount. The portal's **Payments** shows it as **Completed**.
5. You fulfil the order once your server reads it as paid, or once you see the payment in **Payments**.

Creating an order or a link and opening a checkout move no money. A message the checkout sends to your web page is not proof of payment: anyone can produce one in their own browser. Proof is the payment in **Payments**, or your server's check ([Confirm payments](https://developers.unigox.com/tutorials/crypto-checkout-confirm)).

## Open crypto processing

1. On `https://www.unigox.com/crypto-processing`, press **Start business onboarding** (when you are already signed in, the button reads **Open a business account**). Sign in or create an account if you have none.
2. Answer **Your business** and **Your volume**, and under **Your products** pick **Crypto processing**.
3. Answer the questions under **Before you start accepting crypto**. You upload no documents at this step. By finishing, you confirm that you take no payments from sanctioned countries and regions, as the Terms of Service require. The questions are:
   - who you accept payments for: yourself, or a company (then its name);
   - your website and your industry;
   - how you plan to accept payments;
   - whose goods or services your customers pay for;
   - where your customers are: pick countries, or **Worldwide**;
   - the largest single payment you expect.
4. Press **Finish and open my portal**. The portal preview opens. Complete business verification and wait for **Crypto processing** to be enabled before creating your first live payment link.

<figure><img src="assets/crypto-processing/onboarding.gif" alt="Business onboarding: Crypto processing, then the questions of Before you start accepting crypto, filled in for a sample company"><figcaption><p>The crypto processing questions in business onboarding (sample answers).</p></figcaption></figure>

If your account already has access before verification, a banner in **Crypto processing** shows your remaining allowance and links to business verification.

## What you need

To take payments from the portal you need only **Crypto processing in your business portal** ([Open crypto processing](#open-crypto-processing)). A developer who connects your website also needs:

- **Your partner API key.** Your server sends it in the `X-API-Key` header to create and read orders, at `https://api.unigox.com`. [Get your API key](#get-your-api-key) shows where to create it, how to check it and how to replace it. Keep it on your server, never in a web page or a repository.
- **The portal open while you sell.** The portal keeps 10 free payment addresses of each address type and adds more only while **Crypto processing** is open in a browser, signed in as the account whose wallet receives the payments. Each order takes one of each type. With the portal closed your server can create 10 orders; the next answers `409 no_free_addresses` until the portal is open again or an address has rested 24 hours after its order ([Limits](https://developers.unigox.com/tutorials/crypto-checkout-reference#limits)).

Deposit pages, links your server signs and your payment history need two other things:

- **Your wallet's private key**, to sign those requests ([Export the private key](https://developers.unigox.com/tutorials/crypto-checkout-links#export-the-private-key)).
- **The API address**, which **Developers → Environment** shows as **API address**. It can change, so keep it in your configuration, not in your code. The examples call it `UNIGOX_PAYMENTS_API`. The same place shows your wallet's address as **Your Unigox wallet**.

Not sure which key is yours? See [Which key your server needs](#which-key-your-server-needs).

Unigox sends no payment notifications yet: [Payment notifications](https://developers.unigox.com/tutorials/crypto-checkout-reference#payment-notifications).

## Which key your server needs

Crypto processing has two keys, for different tasks. For payments on your website you need only the **API key**. The **private key** of your Unigox wallet is for a server that creates deposit pages or payment links itself, or reads your payment history. If you do everything by hand in the portal, you need neither.

| What you want to do | Key |
| --- | --- |
| Create payment links, invoices and deposit pages in the portal, and follow them in **Payments** | None |
| Check on your server the transfers your page reports | None |
| Take payments on your website: create, read and close orders | API key |
| Keep your customers' names and emails with their orders | API key |
| Create a deposit page for each customer from your server | Private key |
| Create payment links from your server that stay open longer than an order (7 days) | Private key |
| Reserve addresses for a payment page you build yourself | Private key |
| Read your payment history from your server | Private key |

If your server does tasks of both kinds, it needs both keys. One does not work in place of the other.

**Why there are two.** An order uses a payment address the portal has already prepared for your wallet, so Unigox only has to know which business is asking: the API key says that. A deposit page or a signed link reserves a new address for your wallet, and the history shows every payment in and out of the wallet. Unigox accepts those requests only with the wallet's own signature, and only the private key can make it.

| | API key | Private key |
| --- | --- | --- |
| How your server uses it | Sends it in the `X-API-Key` header | Signs each request with it and sends only the signature, never the key |
| Where the requests go | `https://api.unigox.com` | The **API address** in **Developers → Environment** |
| Where you get it | **Checkout → Payment button → Create API key** ([Get your API key](#get-your-api-key)) | **Developers → Confirm payments on your server → Export private key**, once Unigox has turned the export on for your account ([Export the private key](https://developers.unigox.com/tutorials/crypto-checkout-links#export-the-private-key)) |
| If someone else gets it | Create a new key: the old one stops at once ([If the key leaks](#if-the-key-leaks)) | They can move the wallet's whole balance, and the key cannot be replaced. Move the money out at once and write to support@unigox.com |

Do not export the private key unless a task in the table needs it.

## The portal

Everything for crypto processing is under **Crypto processing** in your business portal:

| Tab | What it is for |
| --- | --- |
| **Overview** | Money received, recent payments and shortcuts to the three ways to get paid |
| **Payments** | Every payment, its status and its transactions; **Export CSV** |
| **Payment links** | Create links and invoices, follow them, close them; **Export CSV** |
| **Checkout** | Set up the checkout on your website and copy its code. The payment links you created are listed under it |
| **Deposit addresses** | Customers with permanent addresses and deposit pages |
| **Developers** | Code for your website and server, test pages, the API address and your wallet |

<figure><img src="assets/crypto-processing/portal-overview.png" alt="The Crypto processing Overview: the tabs, how much was received before verification with Verify business, and the totals"><figcaption><p>The Overview before your business is verified (test account).</p></figcaption></figure>

**Settings** is where you set what payers see. It has no tab: open `https://www.unigox.com/portal/crypto/settings`, or follow the **Settings** link that the link form shows when your business name is missing.

- **Shown to the payer as**: your business name on payment pages.
- **Return to your site (optional)**: an `https://` page the payer can go back to.
- **Support email for payers (optional)**: shown when a payer has to contact you.

These settings are stored in your browser, not in your account. They go into every link you create or copy in this browser from then on. A link you already sent keeps what it had, and a link made in another browser does not have them. Orders do not use them: your server sends the name and the return page with each order (`merchantName`, `returnUrl`).

## Get your API key

Your server sends the API key in the `X-API-Key` header of every request to the orders API: it creates, reads and closes orders with it. You create it in the portal. The checkout on your page needs no key.

1. Open **Crypto processing → Checkout** and pick **Payment button**. **Embedded checkout** and **Payment page** open the same setup, and so does **Developers → Website checkout → See the steps**.
2. Scroll to **3. Create the order on your server**. Under the request your server sends, press **Create API key**.
3. The portal asks **Create a new API key?** and says: "It replaces the API key of your account. Every server that still uses the old key stops working until you give it the new one." Press **Create key**.
4. The new key appears under **API key**: 64 characters, the digits `0`-`9` and the letters `a`-`f`. Press **Copy key** and store the key on your server as `UNIGOX_API_KEY`, the environment variable every example in this guide reads.

<figure><img src="assets/crypto-processing/api-key.gif" alt="Creating the API key in the portal: Checkout, Payment button, step 3 Create the order on your server, Create API key, the confirmation Create key, then the new key with Copy key"><figcaption><p>Creating the API key in the portal (sample data, a made-up key).</p></figcaption></figure>

**The key is shown once.** It stays on the page until you leave or reload it. After that it cannot be shown again, not even by Unigox, which keeps only a hash of it. If you lose the key, create a new one and give it to your servers ([Replace the key](#replace-the-key)).

<figure><img src="assets/crypto-processing/api-key.png" alt="Step 3 of the setup after Create key: the request your server sends, then the new API key with Copy key and the line Copy the key now and keep it on your server. It is not shown again."><figcaption><p>The new key under step 3, shown once (a made-up key).</p></figcaption></figure>

### Check that the key works

Read an order that does not exist. The answer tells you whether the key is valid:

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "X-API-Key: $UNIGOX_API_KEY" \
  https://api.unigox.com/api/v1/partner/crypto/orders/ord_test
```

| Answer | What it means |
| --- | --- |
| `404` | The key works: it is valid, and there is no order `ord_test`. |
| `401` | The key does not work: the header is missing, the key was copied incompletely, a newer key replaced it, or the key belongs to the other environment. Copy the key again, or create a new one. |
| `403` | Your partner access is suspended (write to support@unigox.com), or what you sent is a portal session token, not the API key (`api_key_required`). |

On a test account, send the request to `https://api-staging.unigox.com` with the test account's key ([Test your server on a test account](https://developers.unigox.com/tutorials/crypto-checkout-testing#test-your-server-on-a-test-account)). The bodies of these answers are under [Errors](https://developers.unigox.com/tutorials/crypto-checkout-reference#errors).

### Keep the key secret

- Keep the key in your server's environment or secrets store. Never put it in a web page, a mobile app, a repository or a log. Anyone who has it can call the partner API as your business: create, read and close your orders, and create and read your customers.
- Your page never needs the key. The page asks your own server for an order, and your server calls Unigox ([Your website in four steps](#your-website-in-four-steps)).
- Your business has one API key at a time, the key of your Unigox account. Every integration of yours that calls the partner API sends this same key, so a new key has to reach all of them.
- Anyone signed in to your business's portal can create a new key, and a new key stops the old one at once. Agree in your team who does it.
- A test account has its own portal and its own key. A key works only with the API of the account it was created in: a test account's key at `https://api-staging.unigox.com`, your production key at `https://api.unigox.com`.

### Replace the key

Replace the key if it may have leaked, if someone who knew it leaves, or if you lost it. Only one key is valid at a time: pressing **Create key** stops the old key at once, and the two never work side by side. So a replacement always leaves a short window in which your servers still send the old key and every request answers `401`. Keep the window short:

1. Prepare first: list every server and integration that sends `UNIGOX_API_KEY`, and know how each one takes a new value (a change in your secrets store, a restart).
2. Pick a quiet hour.
3. Create the new key as in [Get your API key](#get-your-api-key) and copy it.
4. Give it to every server and integration at once.
5. [Check that the key works](#check-that-the-key-works) on each of them: `404` means it has the new key.

During the window your server cannot create orders. The button of [Your website in four steps](#your-website-in-four-steps) tells the payer that the payment could not be started; the next press after the window works. Orders created before the window are not affected: their checkouts keep taking payments, and your server reads them with the new key. A job that reads orders gets `401` during the window and reads them again on its next pass.

### If the key leaks

If the key was in a web page, a repository, a log, a chat or a support ticket, assume someone else has it:

1. Create a new key at once. The leaked key stops working the moment you press **Create key**.
2. Give the new key to your servers ([Replace the key](#replace-the-key)).
3. Remove the key from where it leaked. A repository keeps it in its history: the new key protects you, not the deletion.
4. If you find orders or customers your shop did not create, write to support@unigox.com.

## Your website in four steps

You add this once. Every payment is then a new order that your server creates.

**1. Create your API key** in the portal and keep it on your server as `UNIGOX_API_KEY`. [Get your API key](#get-your-api-key) shows where, step by step.

**Before the first order, let the portal prepare addresses.** Leave **Crypto processing** open for a few minutes, signed in as the account whose wallet receives the payments: the portal reserves the addresses your orders will take. Until it has reserved some, creating an order answers `409 no_free_addresses`. With the portal closed your server can create 10 orders ([What you need](#what-you-need)).

**2. Put the checkout on your page.** The button asks your server for an order on its first press and opens the checkout over your page:

```html
<script src="https://www.unigox.com/checkout.js"></script>
<button type="button" id="pay-with-crypto">Pay with crypto</button>
<p id="pay-error" role="alert" hidden>The payment could not be started. Please try again.</p>
<script>
  // Your server's route: it creates the order and answers { token, payUrl }.
  const newOrder = () => fetch("/your-server/crypto-order", { method: "POST" })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((o) => (o && o.token && o.payUrl ? o : Promise.reject(new Error("no order"))));
  const button = document.getElementById("pay-with-crypto");
  const error = document.getElementById("pay-error");
  // No order: the button comes back, and the payer reads why nothing opened.
  const failed = () => { button.disabled = false; error.hidden = false; };
  let checkout;
  button.addEventListener("click", () => {
    error.hidden = true;
    // checkout.js did not load (an ad blocker, the network, your CSP): the order's payment page takes the payment.
    if (!window.UnigoxCheckout) {
      button.disabled = true; // one order per press
      return newOrder().then((o) => location.assign(o.payUrl), failed);
    }
    checkout ??= UnigoxCheckout.create({
      token: () => newOrder().then((o) => o.token), // called on the first open: your server creates the order
      mode: "modal",
      onError: ({ code }) => { if (code === "TOKEN_MISSING" || code === "TOKEN_TIMEOUT") failed(); },
      onComplete(payload) { /* update your page; only your server confirms the payment */ },
    });
    checkout.open();
  });
</script>
```

**3. Create the order on your server.** One request with your order number and total:

```bash
curl -X POST https://api.unigox.com/api/v1/partner/crypto/orders \
  -H "X-API-Key: $UNIGOX_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"merchantName": "Northwind", "reference": "A-1001", "amount": "25.00"}'
```

The answer is `{"status": "order_created", "code": 201, "data": {"id": "ord_…", "token": "o_…", "payUrl": "https://www.unigox.com/pay/o_…", …}}`. The same request as the route your page calls, in Node.js:

```js
// Node 18+ with express (npm install express). UNIGOX_API_KEY stays on your server, never in the page.
import express from "express";

const app = express();
const UNIGOX_API = "https://api.unigox.com";
// One POST to the orders API: "orders" with the order's fields, or "orders/{id}/close" with no body.
const unigoxPost = (path, json) => fetch(`${UNIGOX_API}/api/v1/partner/crypto/${path}`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": process.env.UNIGOX_API_KEY },
  ...(json ? { body: JSON.stringify(json) } : {}),
  signal: AbortSignal.timeout(10_000),
});

app.post("/your-server/crypto-order", async (req, res) => {
  const cart = await yourCart(req); // your own order, e.g. { id: "A-1001", total: "25.00", customerId: "cus-77" }
  const order = {
    merchantName: "Northwind",         // the name the payer sees
    // The same reference returns the same order, so a retry or a second press never makes a second one.
    reference: cart.id,                // your order number, at most 64 characters
    amount: cart.total,                // USD as a string, such as "25.00"
    ...(cart.customerId ? { customer: { id: cart.customerId } } : {}), // optional: leave it out for a guest
  };
  let response = await unigoxPost("orders", order);
  let body = await response.json().catch(() => null);
  // A repeat (200) can return this cart's earlier order after its time ran out: it reads "expired" and takes no
  // payment. Close it, which frees the reference at once, and create the order again.
  if (response.status === 200 && body?.data?.status === "expired") {
    await unigoxPost(`orders/${body.data.id}/close`);
    response = await unigoxPost("orders", order);
    body = await response.json().catch(() => null);
  }
  if (!response.ok) {
    console.error("Unigox order not created:", response.status, body?.details, body?.field);
    return res.status(502).end(); // your page tells the payer the payment could not be started
  }
  await saveUnigoxOrderId(cart.id, body.data.id); // you read the order by this id to confirm the payment
  res.json({ token: body.data.token, payUrl: body.data.payUrl });
});

app.listen(3000);
```

`yourCart()` and `saveUnigoxOrderId()` stand for your own code. The same `reference` sent again returns the same order, so a second press never makes a second order.

**4. Read the order to confirm.** Ship when the order reads `paid` or `overpaid`. Read it when the payer returns to your site, and from a job every few minutes:

```js
const unigoxOrderId = await yourUnigoxOrderId(cartId); // the id you saved in step 3, never one from the browser
const response = await fetch(`https://api.unigox.com/api/v1/partner/crypto/orders/${encodeURIComponent(unigoxOrderId)}`, {
  headers: { "X-API-Key": process.env.UNIGOX_API_KEY },
});
if (!response.ok) throw new Error(`Unigox: HTTP ${response.status}`); // try again on the next pass
const { data: order } = await response.json();
if (order.status === "paid" || order.status === "overpaid") { /* mark your order paid, once, and ship */ }
```

[Website checkout](https://developers.unigox.com/tutorials/crypto-checkout-embed) has the other ways to show the checkout, and [Confirm payments](https://developers.unigox.com/tutorials/crypto-checkout-confirm) every status and the job.

## Your first payment link

1. Open **Crypto processing → Payment links**. On the **Payment link** tile, press **Create payment link**.
2. Enter **Amount (USD)**, at least 1.00. Add an **Order ID** to find the payment later, or leave it empty and the portal makes one.
3. Under **Accepted payments**, leave every coin and network ticked, or untick the ones you do not take.
4. Press **Create link**.
5. Press **Copy link** and send it to your customer, or **Open checkout** to see what they see.

<figure><img src="assets/crypto-processing/create-payment-link.gif" alt="Creating a payment link in the portal: amount, order ID, accepted payments, Create link"><figcaption><p>Creating a payment link (sample data).</p></figcaption></figure>

Creating the link takes up to a minute, while its networks get ready. If a network is still getting ready after that, the link says which one, and payers can already use the others.

When the customer pays, the link shows **Payment detected**, then **Paid**, and the payment appears in **Payments**. A payment that is short by at most 0.5 % of the amount, and by no more than 1.00 USD, still counts as paid. This covers an exchange that takes its withdrawal fee out of the amount it sends. An invoice must be paid in full.

## Send an invoice

An invoice is a payment link with an invoice document. Your customer gets the link and a PDF, and pays the total in full.

1. Open **Crypto processing → Payment links** and press **Create invoice**.
2. Under **Customer**, choose a customer or add one. The list holds your customers under **Deposit addresses**; customers your server sends with orders through the API are a separate list and do not appear here.
3. Under **Items**, enter what you charge for: **Description**, **Qty** and **Unit price (USD)**. **Add item** and **Add tax** add lines.
4. Check **Number and dates** and **Your business**, and add **Terms and notes** if you need them. **Invoice preview** shows the document as your customer gets it.
5. Press **Review invoice**, check the coins and networks under **Accepted payments**, then press **Create invoice & payment link**.
6. Under **Invoice created**, press **Copy link** to send the link, or **Download invoice PDF** to attach the invoice to an email.

<figure><img src="assets/crypto-processing/create-invoice.gif" alt="Creating an invoice in the portal: customer, items, review, Create invoice and payment link, Download invoice PDF"><figcaption><p>Creating an invoice (test account, nothing is created).</p></figcaption></figure>

## Give a customer deposit addresses

Use this for a customer who keeps a balance with you. The customer gets permanent addresses of their own and can send any amount at any time. Each deposit appears in **Payments** under that customer.

1. Open **Crypto processing → Deposit addresses** and press **Add a customer**.
2. Enter the **Customer or company name**: the customer sees it on their deposit page. **Tax ID**, **Email** and **Billing address** are optional.
3. Under **Networks**, keep every network or choose the ones you accept, then press **Create addresses**.
4. Under **Deposit addresses ready**, press **Copy link** and send the customer the link to their deposit page. You can also show the addresses in your own product.

<figure><img src="assets/crypto-processing/add-customer.gif" alt="Adding a customer in the portal: customer name, networks, Create addresses, Copy link of the deposit page"><figcaption><p>Adding a customer with deposit addresses (test account, nothing is created).</p></figcaption></figure>

The customer opens the deposit page, picks a coin and a network and copies their address. Their deposits are listed on the same page.

<figure><img src="assets/crypto-processing/deposit-page.gif" alt="The customer's deposit page: choose a coin and a network, copy the address, see earlier deposits"><figcaption><p>The deposit page as your customer sees it (sample page).</p></figcaption></figure>

Unigox does not keep your customers' balances. Add each deposit to the customer's balance in your own system, once: by hand from **Payments**, or from your server ([Deposit pages and signed links](https://developers.unigox.com/tutorials/crypto-checkout-links#create-a-deposit-page-for-a-customer)).

Next: put the checkout on your website ([Website checkout](https://developers.unigox.com/tutorials/crypto-checkout-embed)), or mark orders paid on your server ([Confirm payments](https://developers.unigox.com/tutorials/crypto-checkout-confirm)).
