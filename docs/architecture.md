# FinanceFlow architecture

FinanceFlow is a static, browser-based application. Its primary data store is IndexedDB in the current browser profile. No server stores application data, and there is no FinanceFlow account or password.

## Local data model

Stores own accounts, categories, monthly budgets, transactions, products, purchases, and stock movements. Records are keyed by stable IDs. Current account balances are calculated from the opening balance and transactions. Stock is calculated from the opening quantity and stock movements.

A purchase is committed as one local batch containing the purchase record, one stock movement for each line, and one expense transaction for the total. A sale similarly creates a stock movement and an income transaction. These linked records cannot be deleted from the transaction list independently, so inventory and cash remain reconcilable.

## Google Drive synchronization

The user explicitly selects a Drive folder with Google Picker. FinanceFlow requests the narrow `drive.file` OAuth scope and only reads or writes the files made available through that picker selection. Each local change becomes a versioned event. Pending events are uploaded in small JSON packets with unique names; FinanceFlow does not rewrite a shared master file.

On synchronization, the client lists event packets in the chosen folder, downloads packets it has not seen, and merges each event by record ID. Updates are merged per field, using event time, actor ID, and event ID as deterministic tie-breakers. Stock and finance movements are append-only records, so simultaneous purchases are summed rather than overwritten. Deletions are represented by tombstones.

While an access token is active, the client checks Drive every 15 seconds. The header action can request a manual refresh. Google Identity Services access tokens are not persisted; a page reload or token expiration requires the user to reconnect before Drive can sync again. Local changes remain available and queued during that period.

To collaborate, all users must have edit access to the same selected Drive folder. The app does not grant folder permissions automatically; the owner shares the folder in Google Drive.

## App modules

- `js/data.js`: IndexedDB, local event creation, merge rules, derived balances, and JSON backup.
- `js/drive.js`: Google OAuth, Picker, Drive API requests, packet upload, and polling.
- `js/app.js`: screens, validation, forms, and financial/inventory actions.
- `styles.css`: responsive app layout and components.

## Deployment

The site is plain static files and can be hosted by GitHub Pages or any static HTTP server. Local development uses `py -m http.server 8000`. Google OAuth must list each intended host as an authorized JavaScript origin. See [Google Drive setup](google-drive-setup.md).
