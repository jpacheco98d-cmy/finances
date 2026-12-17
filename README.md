# Finances

Personal paycheck and bill planner packaged as an installable Progressive Web App (PWA) for Mac and iPhone. All user data stays on the device (IndexedDB + localStorage) with no accounts, analytics, or tracking.

## Install on Mac & iPhone

Deploy once to Cloud Run (HTTPS is required for iOS/macOS PWA installation), then open your URL:

- **iPhone (Safari):** Open the URL → tap **Share** → **Add to Home Screen** → **Add**. It launches full-screen with its own icon and works offline.
- **Mac (Safari):** Open the URL → **File → Add to Dock...** → **Add**. It opens in its own standalone macOS app window in your Dock and Spotlight.
- **Mac (Chrome):** Open the URL → click the **Install Finances** icon in the address bar.

## Deploy to Cloud Run (with Gemini Ask helper)

Keep your `GEMINI_API_KEY` in Google Cloud Secret Manager — never in client code:

```bash
# 1. Store your Gemini API key as a secret (one-time)
printf '%s' "YOUR_GEMINI_API_KEY" | gcloud secrets create GEMINI_API_KEY --data-file=-

# 2. Deploy the PWA + /api/ask serverless endpoint
gcloud run deploy finances \
  --source . \
  --region us-west1 \
  --allow-unauthenticated \
  --set-secrets=GEMINI_API_KEY=GEMINI_API_KEY:latest
```

## Run locally

```bash
npm install
GEMINI_API_KEY=your_key npm start
# Open http://localhost:8080
```
