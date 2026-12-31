# Plugin Renamer

Assign custom display names to your installed community plugins — including Plugin Renamer itself — to visually group and re-sort them in Obsidian's settings sidebar.

## Features

- **Custom names and grouping:** Rename any installed plugin or add prefixes (such as `[UI]`, `[sync]`, or numbered emoji groups) to organize the settings sidebar your way.
- **Compact settings table:** View original names (with plugin IDs underneath), custom names, and actions in a single theme-aware, mobile-friendly table.
- **Inline editing:** Select the edit (`pencil`) button to rename a plugin right inside its row. Changes preview live in the settings sidebar; press `Enter` or blur to save, or `Escape` to revert.
- **Multi-word search with scope control:** Search across multiple words in any order, clear quickly with `×`, and target **All fields**, **Original name**, **Custom name**, or **Plugin ID**.
- **Filters and natural sorting:** Switch between **Renamed** (default when renamed entries exist), **All**, **Original**, and **Uninstalled** with live counts. Sort ascending or descending by **Original name**, **Custom name**, or **Plugin ID** using natural, case-insensitive ordering (for example, `2.` before `10.`).
- **One-click reset and orphan cleanup:** Reset any renamed plugin back to its original name, or remove saved entries for uninstalled plugins individually or with **Remove all**.
- **Update-resilient re-application:** Automatically re-applies custom names and sorting after workspace layout initialization, manifest reloads, plugin updates/tab re-registration, and when opening **Settings**.
- **Safe persistence:** Debounces and serializes writes to `data.json` (flushed on closing the settings tab and on unload) to avoid overlapping writes and cloud-sync conflicts.
- **Self-renaming supported:** You can rename Plugin Renamer itself; its original name and ID always stay visible in the settings table.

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
- **Defensive guards:** Every internal method and object access is guarded with runtime checks (`typeof === 'function'`, `configurable !== false`, `try/catch`, and `isUnloaded` flags). If a future Obsidian update changes an internal API, the plugin fails gracefully instead of crashing Obsidian.
- **DOM preservation:** Updates only the target label text node inside `tab.navEl` (preserving nested layout elements, icons, and badges), skips no-op DOM moves, and selects the majority parent container so unrelated elements are never reparented.
- **Privacy and offline operation:** 100% local and offline. Zero network requests, zero telemetry, zero runtime dependencies. Reads and writes only its own `data.json`.

## Compatibility

- Requires Obsidian **1.1.0** or later.
- Works on both desktop and mobile (`isDesktopOnly: false`).

## Installation

### Manual installation

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest GitHub release.
2. Copy them into `<Vault>/.obsidian/plugins/plugin-renamer/`.
3. Reload Obsidian and enable **Plugin Renamer** in **Settings → Community plugins**.

## License

MIT — Copyright (C) 2026 Remyex.
