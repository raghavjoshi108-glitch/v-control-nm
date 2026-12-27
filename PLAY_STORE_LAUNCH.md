# Google Play Store Launch Guide — V-CONTROL (NM)

Package ID: **`in.vcontrol.nm`**  
Live PWA URL: **`https://raghavjoshi108-glitch.github.io/v-control-nm/`**  
Privacy Policy: **`https://raghavjoshi108-glitch.github.io/v-control-nm/privacy.html`**  
Backend Project: **`v-control-nm`** (Supabase `ap-south-1` Mumbai, `lmbptgiikdczggyayuzg`)

---

## Step 1: Add Your Gemini API Key (For Live `Aoede` AI Female Voice)
1. Open your Supabase Dashboard → project **`v-control-nm`** → **Edge Functions** → **Secrets**.
2. Add a secret named **`GEMINI_API_KEY`** with your Google AI Studio Gemini key.
3. The deployed **`gemini-tts`** Edge Function will automatically speak in the warm **`Aoede`** female voice (until then, the browser female voice fallback works automatically!).

## Step 2: Create Your Owner Account in Supabase Auth
1. Supabase Dashboard → **Authentication** → **Users** → **Add User** (your email + password).
2. Under **Raw App Meta Data** for your Owner user, set:
   ```json
   { "role": "owner" }
   ```
3. For field staff users, set `{ "role": "sales" }`, `{ "role": "accounts" }`, or `{ "role": "store" }`.
4. Sign in via **Cloud Sign In** in the top bar of V-CONTROL (NM)!

## Step 3: Build the Android `.aab` for Google Play Console
On a computer with Node.js + Java 17 installed:
```bash
npm install -g @bubblewrap/cli
bubblewrap init --manifest=https://raghavjoshi108-glitch.github.io/v-control-nm/manifest.webmanifest
bubblewrap build
```
1. Upload the generated `app-release-bundle.aab` to **Google Play Console** under new app **`in.vcontrol.nm`**.
2. Copy the **App Signing Key SHA-256 fingerprint** from Play Console → **Setup → App signing**.
3. Replace `REPLACE_WITH_NEW_PLAY_CONSOLE_APP_SIGNING_SHA256` inside `.well-known/assetlinks.json` and push to GitHub.
4. Set your Play Store Privacy Policy URL to:
   `https://raghavjoshi108-glitch.github.io/v-control-nm/privacy.html`
