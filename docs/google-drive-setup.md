# Google Drive setup

FinanceFlow runs locally without Google credentials. To use shared Drive synchronization, the app owner creates one Google Cloud web application configuration. The app uses Google Identity Services, Drive API v3, and Google Picker with the per-file `drive.file` scope.

## 1. Enable the Google APIs

In [Google Cloud Console](https://console.cloud.google.com/):

1. Create or select a project.
2. Enable **Google Drive API** and **Google Picker API**.
3. Configure the OAuth consent screen and add the `openid`, `email`, and `https://www.googleapis.com/auth/drive.file` scopes.
4. While the consent screen is in testing, add the Google accounts that will use the app as test users. Publish and complete Google's app verification steps before offering it publicly.

`drive.file` limits FinanceFlow to files the user creates with the app or selects through Google Picker, avoiding broad access to the user's Drive.

## 2. Create OAuth and API credentials

Create an OAuth client ID for a **Web application**. Add these authorized JavaScript origins:

- `https://kaykyferro.github.io`
- `http://localhost:8000`

Add any other host that will serve the app. Origins contain the scheme and host, with no path.

Create an API key for the Picker. Restrict it to the web origins that serve FinanceFlow and to the Google Drive API and Google Picker API. Google Picker is hosted on `docs.google.com`, so include `https://docs.google.com/*` in website restrictions when using HTTP referrer restrictions.

In FinanceFlow, open **Configurações** and enter:

- **ID do cliente OAuth**: the web OAuth client ID.
- **Chave da API**: the restricted API key.
- **Número do projeto Google**: the numeric Cloud project number.

The OAuth client ID and API key are public browser identifiers. Do not add a client secret. For a shared deployment, the same values can be set in `config.js`.

## 3. Select and share a data folder

1. Open FinanceFlow over HTTPS or through `http://localhost:8000`.
2. Go to **Configurações → Google Drive** and connect the Google account that owns or can edit the data folder.
3. Create a **FinanceFlow compartilhado** folder or select an existing shared folder.
4. Open the folder in Drive and share it with each other Google account as an editor.
5. On the other device, save the same app credentials, connect the account that received access, and select this same folder through Picker.
6. Use **Importar todas as lojas do Drive** to bring all store settings and records into that browser.

Each device saves changes locally before uploading them. Changes are checked in Drive every 15 seconds while authorization remains active. Use **Atualizar agora** for an immediate manual sync. If Google reports that access expired, press the button and authorize again; unsent local changes stay queued.

## 4. Local-only mode and backups

Without Google configuration, the app stores data in the current browser's IndexedDB. That data is available only in that browser profile. Use the JSON backup controls in Settings to transfer it to another device or keep a separate copy.
