# FinanceFlow

FinanceFlow is a static app for store finances and inventory. It runs in the browser, saves data locally with IndexedDB, and can synchronize shared store data through a Google Drive folder. There is no FinanceFlow username, password, API server, or database to configure.

## What it does

- Keeps more than one store, with separate accounts, categories, transactions, products, and stock.
- Records income and expenses, monthly budgets, account balances, and cash flow.
- Creates products with SKU, unit, cost, selling price, minimum stock, and a product photo.
- Records purchases as one operation: item quantities enter inventory and the total is recorded as an expense from the selected account.
- Records sales as one operation: stock decreases and the selected account receives the income.
- Supports stock corrections with a reason and preserves the movement history.
- Works on one device without Drive. Optional JSON backup and restore are in Settings.
- Synchronizes shared Drive event files automatically every 15 seconds while the Google access token is active. **Atualizar agora** runs a manual synchronization.
- Imports all stores and their settings from the selected Drive folder.
- Installs as a browser app or as a Windows app, with update controls in **Configurações → Instalação e atualizações**.

Changes are saved locally first. Drive writes are append-only event packets, so two people can add purchases or other records at the same time without replacing a shared database file. Entity edits are merged per field; simultaneous edits to the same field use the most recent event. Stock and account totals are calculated from their movement records.

## Run locally

Serve the repository over HTTP so the browser can load the JavaScript files, IndexedDB, and installable app:

```powershell
npm run serve
```

Then open [http://localhost:8000](http://localhost:8000). The local app works without any Google configuration.

## Install and update

Open the FinanceFlow site in a supported browser and choose **Instalar no dispositivo** in Settings, or use the browser's install menu. The installed web app caches its interface and checks for published versions from inside the app.

For Windows, download the **FinanceFlow 0.1 BETA** installer from the [GitHub release](https://github.com/KaykyFerro/FinanceFlow/releases/latest). The installer creates Start Menu and desktop shortcuts. Open **Configurações → Instalação e atualizações** inside the app to check, download, and apply a newer Windows release.

The GitHub Actions workflow builds and publishes a Windows x64 installer whenever a `v*` tag is pushed. The app's Windows updater reads the release feed from this repository. See [Windows installer and releases](docs/windows-installer.md) for the release steps.

## Connect Google Drive

Drive needs a Google Cloud project because OAuth credentials belong to the app owner. Follow [Google Drive setup](docs/google-drive-setup.md), then enter the OAuth client ID, API key, and project number in **Configurações → Google Drive**. These are public client-side identifiers; never enter a client secret.

On the first device, connect a Google account and create or select a folder. Share that folder with the other Google accounts as editors in Google Drive. On each other device, connect the account that received access, choose the same folder with the Drive picker, and select **Importar todas as lojas do Drive**. The app checks for new changes every 15 seconds. If Google access expires, use **Atualizar agora** to reconnect and sync.

The Google credentials may instead be placed in `config.js` so every deployment visitor uses the same client configuration. The app keeps credentials entered through Settings in that browser's local storage.

## Data and privacy

- Local records, including product images, stay in the browser's IndexedDB until exported or synchronized.
- When connected, records are stored in the folder explicitly selected by the user. Share that folder only with people who should see the store's financial and inventory data.
- Google tokens stay in memory and are not saved in FinanceFlow's local data store. Reconnect after a page reload or token expiry.
- Product photos are resized to fit within 640 pixels before saving to reduce storage and sync size.
- A JSON backup can be downloaded or merged from **Configurações → Dados neste dispositivo**.

## Project structure

```text
index.html          Static app shell
styles.css          Responsive visual design
config.js           Optional public Google client configuration
js/data.js          IndexedDB, local ledger, event merge, and backup format
js/drive.js         Google OAuth, Drive Picker, upload, and synchronization
js/app.js           Store, inventory, purchase, finance, and report screens
docs/               Google Drive setup and architecture
```

GitHub Pages deploys the static app through `.github/workflows/static.yml`. The former password login, password reset, API, PostgreSQL, Docker deployment, and separate credit-card page were removed from this version; those components depended on the old per-user backend.
