# Astrology Chat

Ask questions about your Vedic birth chart.

**https://sharmarithik.github.io/astrology-chat/**

Enter your birth date, time and place, press Get started, and chat about your chart with a small language model. Without a birth time the site reads a Moon chart and leaves out what needs the Lagna. The chat is the [llama.cpp](https://github.com/ggml-org/llama.cpp) web UI, and the model runs in your browser. Your birth details and your chats never leave your device; only the city name is sent to a geocoder to find its coordinates and time zone. The page's content security policy blocks connections, scripts, images and other resources from anywhere else. "Forget my details and chats" on the new-chat card deletes everything the site stored about you.

## How it works

1. **Chart.** The planets are computed in the browser with [Astronomy Engine](https://github.com/cosinekitty/astronomy), using the Parashari system: Lahiri ayanamsa, whole-sign houses and mean nodes. From them come the D1, D9 and D10 charts, dignity, combustion, ashtakavarga, Vimshottari dasha, yogas and today's transits. Positions match Swiss Ephemeris to under half an arcminute for 1902 to today.
2. **Chat.** The site is llama.cpp's own web UI, unmodified. A small script answers the requests it would send to `llama-server` and runs the model with [wllama](https://github.com/ngxson/wllama) (llama.cpp compiled to WebAssembly, on the GPU through WebGPU when available). Without a GPU it runs on the CPU with a smaller context and shorter answers, and the card says so. Each conversation keeps the chart it was started with, written out as plain text in its system prompt.
3. **Day reports.** When a question asks about a day ("How will tomorrow be?", "kal ka din kaisa rahega?", "a good time on 15 Nov?"), the reply opens with a report built in code for that date and your current city: good times, Rahu Kaal, tithi, nakshatra and where each planet stands for you. The model then explains it.
4. **Caching.** The model downloads once and stays in the browser. Conversations are kept by the UI, and the last birth details are remembered.

## Layout

```
js/shim.js            answers the UI's server requests and runs the model in the browser
js/details.js         the birth details card on the new-chat screen
js/controls.js        the day and night switch, and the note under the message box
js/llm.js             loading the model and streaming answers
js/turn.js            one reply: its prompt, and a day report when the question is about a day
js/session.js         a conversation's chart and prompt, rebuilt for the current moment
js/dates.js           the day a question is about (today, kal, Friday, 15 Nov, ...)
js/report.js          the day report: times, panchang and transits for one date
js/today.js           sunrise, tithi, nakshatra, Rahu Kaal and choghadiya for one day
js/ephemeris.js       sidereal positions of the grahas and the ascendant
js/chart.js           houses, divisional charts, strength, dasha, yogas, transits
js/rules.js           Parashari tables
js/context.js         the chart as text, and the system prompt
js/chart-view.js      North Indian chart drawing
js/geo.js             place search and local time to UTC
css/astro.css         styles for the card, using the UI's theme
scripts/head.html     tags added to the UI's page
scripts/build.sh      assembles the site in _site/
```

## Run locally

```bash
npm ci
scripts/build.sh path/to/model.gguf
python3 -m http.server -d _site 8000
```

Then open http://localhost:8000. `build.sh` downloads the llama.cpp web UI at the pinned build and checks its sha256.

## Tests

```bash
npm test
```

The fixtures come from Swiss Ephemeris and use made-up births.

## Deploy

The model is a GGUF attached to a GitHub release, so it never enters git history.

1. Create the release named in `MODEL_TAG` in `.github/workflows/pages.yml` and attach the GGUF (or its split parts). Do this before the first push, or the build cannot find the model.
2. Write each file's sha256 to `model.sha256` with `shasum -a 256 *.gguf`. The build stops if a downloaded file does not match.
3. In the repository settings, set Pages to deploy from GitHub Actions.
4. Push to `main`. Every push rebuilds the site with that model.

## License

MIT. The llama.cpp web UI is MIT and is fetched at build time; its license ships with the site. The model has its own license, shown on its release.
