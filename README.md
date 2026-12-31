# Plugin Renamer

A lightweight, intuitive way to rename, group, and auto-sort your installed community plugins — including Plugin Renamer itself — in Obsidian's settings sidebar.

## Why use this?

If you use dozens of community plugins, Obsidian's settings sidebar quickly becomes hard to scan. Plugins are sorted alphabetically by their developer-assigned names, which rarely match how you think about them.

**Plugin Renamer** takes the simplest possible approach: assign custom names or prefixes (such as `[UI]`, `[sync]`, or numbered emoji groups) and let the sidebar re-sort automatically — locally, with zero clutter and without touching plugin files on disk.

- **Built for simplicity:** No folders to maintain, no icon pickers, no hidden panels, and no background `MutationObserver` — just custom names and natural alphabetical sorting.
- **Fast and intuitive:** A compact, searchable table keeps every plugin's original name and ID visible while you edit inline.
- **Featherweight and safe:** Zero runtime dependencies, 100% offline, and full restoration of original names, DOM order, and hooks on unload.

## Features

- **Custom names and grouping:** Rename any installed plugin (including Plugin Renamer itself) or add prefixes to organize the settings sidebar your way.
- **Compact settings table:** View original names (with plugin IDs underneath), custom names, and actions in a single theme-aware, mobile-friendly table.
- **Inline editing:** Select the edit (`pencil`) button to rename a plugin right inside its row. Changes preview live in the settings sidebar; press `Enter` or blur to save, or `Escape` to revert.
- **Multi-word search with scope control:** Search across multiple words in any order, clear quickly with `×`, and target **All fields**, **Original name**, **Custom name**, or **Plugin ID**.
- **Filters and natural sorting:** Switch between **Renamed** (default when renamed entries exist), **All**, **Original**, and **Uninstalled** with live counts. Sort ascending or descending by **Original name**, **Custom name**, or **Plugin ID** using natural, case-insensitive ordering (for example, `2.` before `10.`).
- **One-click reset and orphan cleanup:** Reset any renamed plugin back to its original name, or remove saved entries for uninstalled plugins individually or with **Remove all**.
- **Update-resilient re-application:** Automatically re-applies custom names and sorting after workspace layout initialization, manifest reloads, plugin updates/tab re-registration, and when opening **Settings**.
- **Safe persistence:** Debounces and serializes writes to `data.json` (flushed on closing the settings tab and on unload) to avoid overlapping writes and cloud-sync conflicts.
- **Self-renaming supported:** You can rename Plugin Renamer itself; its original name and ID always stay visible in the settings table.

## How to use

1. Open **Settings → Plugin Renamer**.
2. Use the **Renamed**, **All**, **Original**, or **Uninstalled** filter buttons to narrow down the list (it opens on **Renamed** if you already have renamed plugins, or **All** otherwise).
3. Type one or more words in the search field to match plugins in any order. Select the filter icon next to the search box to limit matching to **All fields**, **Original name**, **Custom name**, or **Plugin ID**, and select `×` to clear.
4. Select the sort icon (`arrow-up-down`) next to the filter buttons to sort ascending or descending by **Original name**, **Custom name**, or **Plugin ID**.
5. Select the edit (`pencil`) button on a row to edit its custom name inline. The settings sidebar updates immediately as you type; press `Enter` or leave the field to save, or press `Escape` to cancel.
6. Select the reset (`rotate-ccw`) button to restore a plugin's original name, or open **Uninstalled** to remove saved names for plugins that are no longer installed.

## Internal API disclosure and architecture

Obsidian does not provide a public API for renaming or reordering other community plugins' settings tabs. To make this feature possible, Plugin Renamer relies on the following undocumented internal APIs:

| Internal API | Purpose |
| --- | --- |
| `app.plugins.manifests` | Reads installed plugin manifests and overrides `manifest.name` in memory only. |
| `app.plugins.loadManifests` | Re-applies custom names after manifests are reloaded from disk. |
| `app.setting.pluginTabs` | Overrides `tab.name` with a configurable getter/setter, sorts the tab list, updates the nested label text node inside `tab.navEl`, and reorders DOM elements inside the primary nav container. |
| `app.setting.addSettingTab` | Detects tabs registered after plugin updates or newly enabled plugins and schedules re-application. |
| `app.setting.open` | Schedules a lightweight consistency pass when opening **Settings**. |

### Safeguards

- **Non-destructive:** Only modifies in-memory objects and DOM labels. Original plugin files and `manifest.json` files on disk are never touched.
- **Full cleanup on unload:** Restores original `manifest.name` values (without overwriting newer names loaded from disk), original `tab.name` property descriptors, original `navEl` text nodes, original sidebar order, and all monkey-patched methods. Each method is restored only if it still points to this plugin's own wrapper, so wrappers from other plugins are never clobbered.
- **Defensive guards:** Every internal method and object access is guarded with runtime checks (`typeof === 'function'`, `configurable !== false`, `try/catch`, and `isUnloaded` flags). If installed manifests cannot be read, saved names are never classified as uninstalled or exposed to **Remove all**.
- **DOM preservation:** Updates only the target label text node inside `tab.navEl` (preserving nested layout elements, icons, and badges), skips no-op DOM moves, and selects the majority parent container so unrelated elements are never reparented.

## Limitations

1. **Undocumented internal APIs:** Because Obsidian exposes no public API for renaming or reordering other plugins' settings tabs, a future Obsidian update could alter internal structures and temporarily prevent renaming or sorting until the plugin is updated.
2. **Uninstalled plugins show ID only:** Once a plugin is uninstalled, its `manifest.json` is deleted by Obsidian, so only its saved ID and custom name remain in `data.json`.
3. **In-memory manifest name:** Searching by a plugin's original name in **Settings → Community plugins** may not match if the custom name omits the original words (searching inside **Settings → Plugin Renamer** always matches original name, custom name, and ID).

## Compatibility

- **Obsidian:** `v1.1.0+` (desktop and mobile, iOS and Android).

## Installation

### Option A — BRAT (recommended)

1. Install and enable **[BRAT](https://github.com/TfTHacker/obsidian42-brat)** from **Settings → Community plugins**.
2. Open **Settings → BRAT → Add Beta plugin**.
3. Enter `https://github.com/Remyex/plugin-renamer` and select **Add Plugin**.
4. Enable **Plugin Renamer** in **Settings → Community plugins**.

### Option B — Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest [GitHub Release](https://github.com/Remyex/plugin-renamer/releases) (or build them locally with `npm run build`).
2. Copy all three files into `<vault>/.obsidian/plugins/plugin-renamer/`.
3. Reload Obsidian and enable **Plugin Renamer** in **Settings → Community plugins**.

## Privacy & Network

- Operates **100% offline** with zero telemetry, analytics, network requests, or remote code execution.
- Reads and writes only its own settings file (`data.json`).

## Development

```bash
npm install
npm run dev    # watch mode with inline sourcemaps
npm run build  # type-check + production bundle (main.js)
npm run lint   # run ESLint (eslint-plugin-obsidianmd)
```

### Source structure

```text
src/
├── main.ts            # Plugin lifecycle, internal method hooks, debounced persistence
├── types.ts           # Shared TypeScript interfaces and defaults
├── settings.ts        # Pure settings validation and natural sorting helpers
├── renamer.ts         # In-memory name tracking, safe tab patching, DOM reordering
└── ui/
    ├── settings-tab.ts # Compact table settings UI and inline editing
    ├── table-data.ts   # Pure row collection, filtering, and label helpers
    └── table-menus.ts  # Native Obsidian menus for sorting and search scope
```

## License

[MIT](LICENSE) — Copyright (C) 2026 Remyex.
