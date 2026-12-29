# Best Product

A personal shopping research app for Android. You say what you need; Best Product reads reviews, ratings and prices from across the web and scores the options with a fixed formula, so the same evidence always gives the same score.

## The four sections

- **Ask** – type a need, like "65W charger for my phone and laptop". Best Product searches Amazon.in, Flipkart, expert reviews and Reddit, looks up the leaders' own star ratings, and names **the one to buy**, after a second AI has tried to knock it down. Below it are three ranked lists: **Best buy**, **Value buy** and **Recommended** (picked for your profile). Each product gets a score out of 100 with a breakdown, red flags, pros and cons, a confidence badge and links to the stores. Use the sliders button to change what matters to you (price, quality, reviews, brand trust, tech). The lists re-rank straight away, with no new searches.
- **Daily** – ranked lists of everyday items (staples, personal care, home care, breakfast, snacks), compared per kg, litre or 100 ml. Each category has Top rated, Best value, Cleanest and For you lists. Refresh them once a month.
- **Food score** (inside Daily) – scan the barcode of any packed food, or photograph its label, and get a score out of 100 with the reasons, FSSAI's proposed warnings, additives, claims that don't hold up, and healthier packs of the same kind. Set food goals and allergies in Settings for personal warnings; they never change the score. It is the Barcode app's scoring engine (Nutri-Score 2023, ingredients, additives, NOVA) and needs no key.
- **Finder** – Smartprix-style filters for bigger buys. It starts with air conditioners and standing desks. Filter by specs and must-haves, or type what you want in plain words ("quiet 1.5 ton inverter under 45k"), then compare up to 4 side by side.
- **Offers** – opens **Better Offer** with the product filled in, which finds the best price with your cards and the current bank offers.

Any product or list can be sent to the Claude app for a deep dive, with a ready-made prompt.

You can also share a product from the Amazon or Flipkart app to Best Product (Share → Best Product) to get its score and better options.

## Install

1. On your phone, open the latest release on this repo's **Releases** page and download **BestProduct.apk**.
2. Open it and allow installing from your browser if Android asks.
3. New builds install over the old one and keep your keys and lists.

## The free keys

Best Product uses free services, each with your own key. The first two are needed; Groq is optional:

| Service | What it does | Free limit | Get a key |
|---|---|---|---|
| Google Gemini | Reads the pages and writes the verdicts | Flash-Lite about 500 calls a day, Flash about 20 a day | https://aistudio.google.com/apikey |
| Tavily | Web search | 1,000 searches a month | https://app.tavily.com/home |
| Groq (optional) | A second AI from a different company, OpenAI's open GPT-OSS 120B, checks every pick. Without it, a second Gemini model does | 100 requests a day (Dec 2026) | https://console.groq.com/keys |

In the app, tap the profile button (top right), paste each key, tap **Save**, then **Test the keys**. One Ask uses about 8 searches, 3 Gemini calls and 1 check by the second AI.

## Privacy

- Keys are saved on your phone, encrypted with the Android Keystore. They are only sent to Google, Tavily and Groq, each its own, and the app screens never see them.
- Your searches, and the profile you fill in for Recommended, go to Google Gemini and Tavily to do the research. With a Groq key, what you asked for and the leading products go there too, but not your profile. Nothing else leaves the phone.
- Food score looks packs up in Open Food Facts (the barcode or the name goes there, nothing about you). Label photos are read on the phone and not kept.
- Lists, history and settings are stored on the phone only. Android backup is turned off for this app.

## How the score works

Gemini reads and extracts facts (price, rating, number of ratings, specs, problems people report). The score itself is calculated on the phone with fixed rules:

- Ratings are weighted by how many there are (a 4.8★ with 40 ratings counts for less than a 4.4★ with 40,000).
- Value compares price per unit with the median of the products found.
- A serious red flag (safety, fakes, frequent failures) caps the score at 49, and the product is left out of the lists when there are enough others.
- Your profile adds personal flags (skin type, food preference, ingredients or brands to avoid).
- Confidence is High, Medium or Low, depending on how many sources and ratings back the result.

### The one to buy

Reviews decide first (`app/src/main/assets/www/js/pick.js`):

- **The review bar** is a fifth of the most-reviewed product's count, between 50 and 1,000 ratings. At the bar with 4★ or more is "well reviewed".
- Stars are lowered for small counts, so 4.6★ from 40 people doesn't beat 4.2★ from 16,500. Within 0.3 points, more ratings wins.
- A product under the bar shows only when nothing well reviewed fits, or with a real gap: clearly higher stars even after that, 30% cheaper, or an edge on something you asked for. It needs two of these to come first, and it is always marked **Exception** with the reason.
- The second AI's objections count only when it can quote the words that show them.

## Build

GitHub Actions builds the app on every push to `main` (`.github/workflows/build.yml`):

- **build** makes `BestProduct.apk` (release) and `BestProductTest.apk` (test build, installs alongside), and publishes a `build-N` release.
- **web** taps through every screen in headless Chrome with made-up research answers (`tests/web/run_ui.py`). Screenshots go to the `ci-results-web` branch.
- **emulator** installs the test build on an Android 14 emulator, screenshots every screen in the light and night looks, and checks the Android side end to end (`ci/emulator-check.sh`). Results go to the `ci-results-api34-guestgpu` branch.

The app is a Kotlin shell with its screens in `app/src/main/assets/www` (HTML, CSS and JavaScript, shown in a WebView). Requires JDK 17; `./gradlew assembleRelease`.

Food score's engine lives in `app/src/main/assets/www/js/food/engine` and is copied from the [Barcode](https://github.com/shreyas-star05/Barcode) app; change it there first. Product data: Open Food Facts contributors (Open Database License).
