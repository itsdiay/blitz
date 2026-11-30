# Slack message patterns

Copy these shapes. Swap labels for the domain in this repo. Parent is the channel post. Thread is the `*… Details*` reply, delayed ~2s when queued.

`mrkdwn` text only. No Block Kit. Omit a line when the value is missing.

Values are plain text with bold labels (`*Label:* value`). Do not wrap names, emails, roles, handles, or statuses in backticks — those render as inline code and make the message noisy. Reserve `` `code` `` spans only for raw tokens or JSON snippets (ids, hashes, account ids, error fences).

## New user

`messageId`: `user-created-${id}`. Thread: `user-details-${id}`. Channel: `SLACK_USERS_CHANNEL_ID`. Channel name: `#<product>-new-users`.

**Parent**

```text
👋 New user maya
🏷️ *Kind:* user
📧 *Email:* maya@example.com
👤 *Name:* Maya Chen
🔑 *Auth:* email
```

**Thread** (`*User Details*`)

```text
*User Details*
*User ID:* `usr_01JABC`
*Handle:* maya
*Email:* maya@example.com
*Created:* 2026-11-26T19:00:00.000Z
```

Drop `📧` / `👤` / `🔑` when those fields are null. External customer: `👋 New external customer` plus a shortened account id, and `🏷️ *Kind:*` external. Account, if shown: `💳 *Account:*` plus a shortened id on the parent; full id only in the thread (backticks on the id, not the label).

## Order

`messageId`: `order-created-${id}`. Thread: `order-details-${id}`. Channel: `SLACK_ORDERS_CHANNEL_ID`. Channel name: `#<product>-orders`.

**Parent (open / pending)**

```text
🆕 Order by maya
⚡️ *2× <https://app.example.com/item/SKU-100|Widget> ($49.00)*
🤖 *Status:* Pending …
📍 *Platform:* Store
```

**Parent (filled)** — same `messageId`, edit in place:

```text
💰 Order by maya
⚡️ *2× <https://app.example.com/item/SKU-100|Widget> ($49.00)*
🤖 *Status:* Fulfilled
📍 *Platform:* Store
📈 *Total:* $49.00
🔗 <https://app.example.com/orders/ord_01JABC|View order>
```

**Parent (failed)** — `⛔️` for a system failure, `❌` when the count is in a group summary. Failure body is a Slack fenced code block (truncated).

````text
⛔️ Order by maya
⚡️ *2× <https://app.example.com/item/SKU-100|Widget> ($49.00)*
🤖 *Status:* Failed: payment_rejected
📍 *Platform:* Store
Details:
```
insufficient stock
```
````

**Parent (cancelled)** — wrap every parent line in `~…~`:

```text
~🗑️ Order by maya~
~⚡️ *2× <https://app.example.com/item/SKU-100|Widget> ($49.00)*~
~🤖 *Status:* Cancelled~
```

**Thread** (`*Order Details*`)

```text
*Order Details*
*Order ID:* `ord_01JABC`
*User ID:* `usr_01JABC`
*Account:* `acct_01JABC`
*Direction:* Purchase
*Quantity:* 2
*Item:* Widget (SKU-100)
*Trace ID:* `tr_01JABC`
```

Purchase/return on the parent: `🟢` purchase, `🔴` return. Venue on `📍`. Ids, hashes, timestamps in the thread. Backticks on ids/hashes/account ids only.

## Bulk order (group)

`messageId`: `order-group-${groupId}`. Each child order replies to that id (`order-created-${orderId}`), delay ~2s.

**Parent**

```text
💥 *Bulk Order Created*

👤 *User:* <https://app.example.com/customers/usr_01JABC|maya>
📊 *Total Orders:* 4
💵 *Total Value:* $12,500.00

🟢 PURCHASE $8,000.00 of *Widget* in 3 orders
🔴 RETURN $4,500.00 of *Widget* in 1 orders

*Status:* 🆕 3 open · ⏳ 1 pending

📍 *Platform:* Store

🔗 *Group ID:* `grp_01JABC`
```

Status chips: `🆕` open, `⏳` pending, `✅` fulfilled, `❌` failed, `🗑️` cancelled. Totals on `💵` / `📊`. Totals on the filled child, not the group headline, unless the group is fully closed.

## Account credit (same pattern, shorter)

`messageId`: `credit-${id}`. Thread: `credit-details-${id}`. Channel: `SLACK_CREDITS_CHANNEL_ID`.

```text
💵 Credit by maya
⚡️ *$1,250.00* → Store credit
💳 *Account:* `acct_01J…9f0c`
```

```text
*Credit Details*
*Credit ID:* `crd_01JABC`
*User ID:* `usr_01JABC`
*Account:* `acct_01JABC`
*Amount:* $1,250.00
*Ref:* `ref_01JABC`
```
