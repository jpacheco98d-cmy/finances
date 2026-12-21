# Finances

Personal paycheck and bill planner PWA with optional **Google Sign-In + Cloud Firestore** sync between Mac and iPhone, offline PDF parsing, and zero analytics or tracking.

## Live URLs
- **Firebase Hosting:** https://finances-app-jp98-426ee.web.app
- **GitHub Pages:** https://jpacheco98d-cmy.github.io/finances/

Both URLs connect to the same Firebase project (`finances-app-jp98-426ee`). Each signed-in user's data is stored privately at `users/{uid}/app/state`, locked strictly by `firestore.rules` to their verified Google account. Signing in is optional—device-only mode works offline out of the box.

## Install on Mac & iPhone
- **iPhone (Safari):** Open either URL → **Share** → **Add to Home Screen** → **Add**.
- **Mac (Safari):** Open either URL → **File → Add to Dock…** → **Add**.
- **Mac (Chrome):** Click the **Install** icon in the address bar.

## Deploying future updates
```bash
# Deploy app updates to Firebase Hosting (keeps all user data intact)
npx -y firebase-tools@latest deploy --only hosting

# Also push to GitHub Pages
git push origin main

# Deploy Firestore rules changes (if ever modified)
npx -y firebase-tools@latest deploy --only firestore:rules
```
