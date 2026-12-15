# dewpoint-ts
[![CI](https://github.com/KristjanHS/dewpoint-ts/actions/workflows/ci.yml/badge.svg)](https://github.com/KristjanHS/dewpoint-ts/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Dew point tracks how much water vapour the air holds, whatever its temperature, while relative humidity shifts as the air warms or cools, so cold outdoor air at 90% humidity can still be drier than indoor air. Compare indoor and outdoor dew points to know when to ventilate, for optimal indoor humidity.

Live: [https://dewpoint-ts.vercel.app](https://dewpoint-ts.vercel.app)

![dewpoint-ts screenshot](docs/screenshot.png)

## Quick start

Needs Node 20.19+ or 22.13+ and an OpenWeather API key.

```bash
npm install
cp .env.local.example .env.local   # then set OPENWEATHER_API_KEY in .env.local
npm run dev                         # http://localhost:3000
```

To deploy, import the repo in Vercel (it detects Next.js) and set `OPENWEATHER_API_KEY` there.

## What it does

- Finds your location by browser geolocation, or takes a city name.
- Computes the outdoor dew point from OpenWeather's current reading, and the indoor one from the temperature and humidity you enter.
- Shows OpenWeather's forecast temperature and humidity for about 6 and 12 hours out.
- Tells you to ventilate (or run a heat-recovery unit) when the outdoor dew point is lower, and to keep ventilation low when it is higher.
- Plots a dew point heatmap with your indoor and outdoor points marked. Its temperature and humidity ranges adjust to fit both points.
- With geolocation on, adds humidity from the nearest Estonian weather station and readings from the nearest coastal sea station.

## How it works

A Next.js 15 app on Vercel: one client page (`app/page.tsx`) and three serverless routes under `app/api/`.
The browser gets all its weather data from those routes. `weather` proxies OpenWeather current and forecast data, so the API key stays on the server.
`humidity` and `beach` fetch XML from the Estonian Environment Agency's public API (`publicapi.envir.ee`), parse it with `xml2js`, and return the station closest by great-circle distance.
When the current hour has no humidity data yet, `humidity` steps back an hour at a time, up to 3 hours.
The dew point formula (Magnus, a = 17.625, b = 243.04 °C) and the advice rule are in `lib/dewpoint.ts`. Distance and station lookup are in `lib/geo.ts`.

## How it was built

Built with Claude Code. The test suite started as a written design (Vitest, one config, jsdom only for the page test), and a separate review pass read that design before any test code existed.
It found that the design mocked the Plotly package, while the page loads Plotly through `next/dynamic`, so the mock would never have applied. It also found that `degToCompass` in `lib/geo.ts` returned `undefined` for bearings from 337.5° up to 360°, a bug that the first geo test pinned and the same commit fixed.
The design and an earlier agent-config cleanup are in [docs/plans/archive/](docs/plans/archive/). Method and agent setup: [claudeconf](https://github.com/KristjanHS/claudeconf).

## Tests

```bash
npm test
```

58 tests, as `npm test` counts them. They cover the dew point math, the geo helpers, all three API routes with `fetch`, env and clock stubbed, and a render of the page. Four of them only check that dated doc names and relative Markdown links point at files in the repo.
CI (`.github/workflows/ci.yml`) runs `npm ci`, `npx tsc --noEmit`, `npm run lint` and `npm test` on every push to `main` and on every pull request. It skips `npm run build`, so run that locally before a commit.

## Limits

- The advice uses a fixed 2 °C band: dew points within ±2 °C of each other count as "close" (`lib/dewpoint.ts:10-11`).
- Station humidity and coastal data cover Estonia only. Outside Estonia the nearest station returned is still an Estonian one (`app/api/humidity/route.ts:19`, `:121`).
- Without `OPENWEATHER_API_KEY` the weather route returns HTTP 500 (`app/api/weather/route.ts:31-38`). The page shows the error and gives no advice until you type in the outdoor temperature and humidity.
- Indoor temperature and humidity are typed in by hand (defaults 22 °C and 50 %), with no sensor input (`app/page.tsx:57-58`).

## License

MIT. See [LICENSE](LICENSE).
