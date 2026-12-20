# Trade request acceptance mechanics

Unigox is using a cascading multi-vendor auction model to match buyers and sellers instead of a typical marketplace listing model.

When a user wants to sell 50 USDT, they send a trade request. Unigox sorts by the best price for the user and sends a trade request to vendor A, who has the best price for the user. This trade request is exclusive to vendor A for 45 seconds.

If vendor #1 does not accept the trade request, the same trade request is sent to vendor B, who has the next best price for the user.

Now, both vendor #1 and vendor B can accept this trade request.

If vendor B did not accept trade request within 45 seconds, if there is another vendor C that matches user criteria, trade request is sent to vendor C, and now all 3 vendors can accept trade request. See visualization.

| Timeline (mm:ss) | Unigox system                                                                  | Vendor action                   |
| ---------------- | ------------------------------------------------------------------------------ | ------------------------------- |
| 00:00            | Trade request sent to Vendor A (45-second timer)                               | Vendor A ignores                |
| 00:45            | Trade request sent to Vendor B (Vendor A can still accept trade request)       | Vendor B ignores                |
| 01:30            | Trade request sent to Vedor C (Vendors A and B can still accept trade request) |                                 |
| 01:50            | First vendor to accept wins                                                    | Vendor A accepts trade request. |

<div data-full-width="true"><figure><img src="/media/f3c27518969ff506.png" alt=""><figcaption><p>What you initially see as Vendor A</p></figcaption></figure></div>

<figure><img src="/media/4b445e0e5406dbd2.png" alt=""><figcaption><p>What you see as vendor A when you missed first 45 seconds window and vendor B got trade request as well</p></figcaption></figure>

<figure><img src="/media/08d7332e05d8a6ec.png" alt=""><figcaption><p>What you see as vendor B</p></figcaption></figure>

## Penalty for not accepting trade request

In case you are Vendor A, and if Vendor B or any subsequent vendor accepts trade request, you get 1 penalty point.

3 penalty points total turns your offers inactive until you turn them on again.

This keeps only active vendors on marketplace who are present and ready to process trade requests.

In case you are Vendor C who received trade request and Vendor B or Vendor A accepted trade request, you do not receive a penalty point.
