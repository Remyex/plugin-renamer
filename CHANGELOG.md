# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-31

### Added

- Custom display names for installed community plugins (including Plugin Renamer itself) in Obsidian's settings sidebar, stored non-destructively in `data.json`.
- Compact, theme-aware, responsive settings table showing original names with plugin IDs underneath, custom names, and action buttons.
- Inline editing triggered from the edit (`pencil`) button with live sidebar preview, `Enter`/blur save, `Escape` revert, and one-click reset (`rotate-ccw`).
- Multi-word search across **All fields**, **Original name**, **Custom name**, or **Plugin ID**, with a clear (`×`) button and dynamic scope placeholder.
- Filter tabs with live counts (**Renamed**, **All**, **Original**, and **Uninstalled** for orphaned entries with single removal and **Remove all**, guarded so saved names are never misclassified if installed manifests are unavailable).
- Sort menu supporting **Original name**, **Custom name**, and **Plugin ID** in ascending or descending order using natural, case-insensitive sorting (`Intl.Collator`).
- Debounced and serialized settings persistence with validation, error handling, and automatic flush when closing the settings tab or unloading the plugin.
- Automatic re-application of custom names and sidebar order after workspace layout initialization, `loadManifests`, `addSettingTab`, and `setting.open`, with full cleanup of memory, tab descriptors, DOM labels, DOM order, and wrappers on unload.
- Nested text node updates for `tab.navEl` labels to preserve Obsidian's native layout elements, icons, and badges, with majority-container detection and no-op DOM reorder skipping.
- Support for Obsidian **1.1.0+** on desktop and mobile.
