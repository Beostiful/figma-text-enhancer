# Text Enhancer AI — Figma Plugin

Scan text in your designs, get AI-powered rewrites, and bulk-replace duplicates — all in one click.

## Features

- **Scan & Group** — Select any frame and instantly see every text layer, grouped by content. Duplicates are highlighted.
- **AI-Powered Rewriting** — Generate clearer, more engaging copy. Pick your tone (Friendly, Motivational, Exciting, Simple, Professional) or combine multiple.
- **Bulk Replace** — Change text in one place, apply everywhere. Works within your selection or across the entire page — no components required.
- **Multi-Provider** — Bring your own API key. Works with Claude, OpenAI, and Google Gemini.

## Install

### From Figma (recommended)

Search **"Text Enhancer AI"** in the Figma Community plugins.

### From source

1. Clone this repo
2. In Figma, go to **Plugins → Development → Import plugin from manifest…**
3. Select `manifest.json`

## Setup

1. Open the plugin
2. Click the **gear icon** to open Settings
3. Pick your AI provider (Claude / OpenAI / Gemini)
4. Paste your API key
5. Done — your key is stored locally via `figma.clientStorage` and only sent to the provider you choose

## Usage

1. Select a frame in Figma
2. Click **Scan Selected Frame**
3. Browse the grouped text list — duplicates show a count badge
4. Click any group to expand it
5. **Edit manually** or click **Enhance with AI** for suggestions
6. Click a suggestion to load it, then **Apply Change** to update all instances

## How it works

```
┌─────────────┐     messages     ┌─────────────┐     fetch      ┌──────────┐
│   code.js   │ ◄──────────────► │   ui.html   │ ──────────────► │  AI API  │
│ (Figma sandbox) │              │  (iframe UI)  │               │(Claude/  │
│ - scan nodes    │              │ - render UI   │               │ OpenAI/  │
│ - replace text  │              │ - call APIs   │               │ Gemini)  │
│ - clientStorage │              │ - show results│               └──────────┘
└─────────────┘                  └─────────────┘
```

- `code.js` runs in Figma's sandbox — it reads the design tree and replaces text
- `ui.html` runs in an iframe — it handles the UI and makes API calls (the sandbox has no network access)
- Settings persist via `figma.clientStorage`, which survives plugin reloads

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | Plugin config, allowed API domains |
| `code.js` | Figma sandbox — scan, replace, storage |
| `ui.html` | UI + AI provider calls (~1300 lines, single-file) |
| `icon.png` | Plugin icon (128×128) |

## Privacy

- Your API key is stored **locally** on your device via Figma's `clientStorage`
- Keys are **only sent** to the AI provider you select — nowhere else
- No analytics, no telemetry, no third-party tracking

## License

MIT
