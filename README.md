# PDFPilot deployment notes

Artifacts to upload to Firebase Hosting (site `pdf.ionity.co.za`):

1. `dist/` — the whole site + `/api/proxy` Cloudflare Worker (`functions/api/proxy.js`).
2. `storage.rules` + `firebase.json` — allowed domains for the site.

```
firebase apps:sdkconfig WEB 1:386945546851:web:0bf8afefb9f34f7cdad656  # (optional) read back the config
firebase deploy --only hosting:pdf.ionity.co.za,storage --project ionity-taxpilot
```

Project: `ionity-taxpilot` (free-tier Spark; Firestore is in africa-south1).
Custom pages: `/sign-pdf/`, `/compress-pdf/`, `/merge-pdf/`, `/split-pdf/`, `/rotate-pdf/`, `/images-to-pdf/`, `/pdf-to-images/`, `/pdf-to-text/`, `/invoice-template/`, `/protect-pdf/`, `/unlock-pdf/`, `/privacy/`, `/terms/`.
