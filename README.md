# Astrology Chat

Ask questions about your Vedic birth chart · अपनी कुंडली से कुछ भी पूछें

**https://sharmarithik.github.io/astrology-chat/**

Enter your birth date, time and place, see your chart, and chat about it with a small language model. Everything runs in your browser. Your birth details never leave your device; only the city name is sent to a geocoder to find its coordinates and time zone.

## How it works

1. **Chart.** The planets are computed in the browser with [Astronomy Engine](https://github.com/cosinekitty/astronomy), using the Parashari system: Lahiri ayanamsa, whole-sign houses and mean nodes. From them come the D1, D9 and D10 charts, dignity, combustion, ashtakavarga, Vimshottari dasha, yogas and today's transits. Positions match Swiss Ephemeris to under half an arcminute for 1902 to today.
2. **Context.** The chart is written out as plain text and given to the model with a short set of reading rules.
3. **Model.** A small GGUF model runs on [llama.cpp](https://github.com/ggml-org/llama.cpp) compiled to WebAssembly by [wllama](https://github.com/ngxson/wllama), on the GPU through WebGPU when the browser supports it. It downloads once and is then cached by the browser.

## Layout

```
index.html            the page
css/style.css         styles
js/app.js             form, chart view and chat
js/ephemeris.js       sidereal positions of the grahas and the ascendant
js/chart.js           houses, divisional charts, strength, dasha, yogas, transits
js/rules.js           Parashari tables
js/context.js         the chart as text, and the system prompt
js/chart-view.js      North Indian chart drawing
js/geo.js             place search and local time to UTC
js/llm.js             loading the model and streaming answers
scripts/build.sh      assembles the site in _site/
```

## Run locally

```bash
npm ci
scripts/build.sh path/to/model.gguf
python3 -m http.server -d _site 8000
```

Then open http://localhost:8000.

## Deploy

The model is a GGUF attached to a GitHub release, so it never enters git history.

1. Create the release named in `MODEL_TAG` in `.github/workflows/pages.yml` and attach the GGUF (or its split parts). Do this before the first push, or the build cannot find the model.
2. In the repository settings, set Pages to deploy from GitHub Actions.
3. Push to `main`. Every push rebuilds the site with that model.

## License

MIT. The model has its own license, shown on its release.
