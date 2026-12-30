# Sentiment & Predictive Analytics

A clean, browser-based data dashboard for sentiment analysis and predictive analytics. Paste reviews to score them, or upload a CSV to explore statistics, charts, and linear-regression forecasts — everything runs locally in your browser, with no data sent to a server.

## What it does

- **Sentiment analyzer** — paste one text or many reviews (one per line). A lexicon-based scorer with negation handling ("not good", "never happy") classifies each item as positive, negative, or neutral, shows a score gauge, and highlights the sentiment words that drove the result.
- **Aggregate view** — donut and bar charts summarise the positive / neutral / negative split and average score.
- **CSV analytics** — upload a CSV file (or load a built-in sample). Numeric columns are auto-detected and summarised with count, mean, median, min, max, and standard deviation.
- **Charts** — bar or line chart of any chosen column, drawn as inline SVG.
- **Predictive model** — simple linear regression on a chosen column (against row order or another numeric column), with slope, intercept, R², a scatter + trend-line chart, and a forecast of the next values.
- **Sample datasets** — built-in product-reviews sample for sentiment and a monthly-sales sample for CSV analytics.
- **Export** — download sentiment results and CSV statistics / forecasts as JSON or CSV.
- **Persistence** — your last inputs and settings are saved in `localStorage` and restored on reload.

## Features

- Lexicon scoring with intensifiers ("very", "extremely") and negation flipping
- Per-item gauges and word highlighting; aggregate donut + bar charts (SVG, no chart library needed)
- In-browser CSV parser (handles quoted fields and commas)
- Descriptive statistics table for every numeric column
- Ordinary least-squares regression with R² and next-value forecasting
- JSON / CSV export of all results
- Responsive, light, professional dashboard UI with tasteful GSAP entrance animations
- Graceful empty and error states; works even if the animation CDN is unavailable

## Tech stack

- HTML, CSS, and vanilla JavaScript (no framework, no build step)
- GSAP + ScrollTrigger via cdnjs for animations (progressive enhancement only)
- Zero-dependency Node.js `http` static server (`server.js`)
- `localStorage` for persistence

## Run locally

Requires Node.js 18 or newer. No `npm install` needed — there are no dependencies.

```bash
node server.js
# then open http://localhost:3000
```

Set a custom port with `PORT=3104 node server.js`. A health check is available at `/health` and returns `{"ok":true}`.

## Deploy on Render

This repo includes a `render.yaml` blueprint for a free Render web service named `sentiment-analytics`:

1. Push the project to GitHub.
2. In Render, create a new **Blueprint** (or Web Service) from the repo.
3. Render reads `render.yaml`: runtime `node`, no build step, start command `node server.js`, plan `free`, auto-deploy on push.
4. The server binds `0.0.0.0` and listens on `process.env.PORT`, as Render requires.

Note: free Render services sleep after inactivity, so the first request after idle may take a few seconds.

## Author

Barot Yaksh — Ahmedabad
GitHub: https://github.com/yaksh007-tech
