# CalmPage — Distraction-Free Article Reader Studio

> Transforms any cluttered webpage into a serene, magazine-grade reading view with 4 paper themes, auto-TOC, Listen Mode, and Markdown export.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![CalmPage Preview](docs/preview.png)

## Overview
One-click magazine-grade reading view with paper themes, Listen Mode, TOC, and Markdown copy. Built using `Background Service Worker` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- 1-click (or `Alt+R`) full-screen Shadow DOM magazine overlay preserving lists, tables, links, figures, and code blocks
- 4 curated paper themes (White, Warm Sepia, Soft Sage, Midnight OLED) + persistent font, size, line-height, width, and Reset button
- Paragraph-chunked Web Speech Listen Mode with Pause/Resume, live paragraph spotlight, and mid-speech speed changes
- Auto-generated clickable Table of Contents rail
- Paragraph Focus Dimmer + 1-click Copy Markdown & Clean Print

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Reset`

## Keyboard Shortcuts
- `Alt+R` — Toggle CalmPage Reader

_Shortcuts can be customized anytime at `chrome://extensions/shortcuts`._

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `activeTab, scripting, storage`

- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`scripting`**: Injects local styles or reader/helper scripts into pages when requested.
- **`storage`**: Persists user preferences, rules, and local data inside `chrome.storage` without external servers.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/calmpage.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `calmpage` folder.

## Project Structure
```text
calmpage/
.gitignore
LICENSE.md
PRIVACY.md
README.md
background.js
manifest.json
content/
  reader_studio.js
docs/
  preview.png
icons/
  icon128.png
  icon16.png
  icon48.png
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
