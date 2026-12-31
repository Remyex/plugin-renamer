# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-31

### Added

- Custom display names for installed community plugins in the settings sidebar.
- Prefix-based grouping and live alphabetical re-sorting of plugins in the settings sidebar as you type.
- Separate **Renamed plugins** and **Original plugins** sections in the plugin settings tab.
- Automatic re-application of custom names after plugin manifests are reloaded, with restoration of `loadManifests` on unload.
- Self-exclusion so the plugin cannot accidentally hide or misplace itself in the settings sidebar.
- Non-destructive storage of custom names in plugin settings without modifying original plugin manifests on disk.
