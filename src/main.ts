// noinspection JSUnusedGlobalSymbols,JSIgnoredPromiseFromCall

import {App, Notice, Plugin, PluginManifest, PluginSettingTab, Setting} from 'obsidian';

interface PluginTab {
    id: string;
    name: string;
    navEl?: HTMLElement;
}

interface InternalApp extends App {
    plugins: {
        manifests: Record<string, PluginManifest>;
        loadManifests: () => Promise<void>;
    };
    setting?: {
        pluginTabs: PluginTab[];
    };
}

interface RenamerSettings {
    customNames: Record<string, string>;
}

const DEFAULT_SETTINGS: RenamerSettings = {
    customNames: {}
};

function hasOwn(obj: object, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeCustomNames(value: unknown): Record<string, string> {
    const result: Record<string, string> = {};
    if (!isPlainObject(value)) {
        return result;
    }

    for (const [id, name] of Object.entries(value)) {
        if (id === '__proto__' || id === 'constructor' || id === 'prototype') {
            continue;
        }
        if (typeof name === 'string') {
            const trimmed = name.trim();
            if (trimmed !== '') {
                result[id] = trimmed;
            }
        }
    }

    return result;
}

function parseSettings(raw: unknown): RenamerSettings {
    if (!isPlainObject(raw)) {
        return {customNames: {...DEFAULT_SETTINGS.customNames}};
    }

    return {
        customNames: sanitizeCustomNames(raw.customNames)
    };
}

interface OriginalManifestState {
    originalName: string;
    appliedName: string;
}

interface OriginalTabState {
    descriptor: PropertyDescriptor | undefined;
    name: string;
}

export default class PluginRenamer extends Plugin {
    settings!: RenamerSettings;
    private originalLoadManifests!: () => Promise<void>;
    private originalManifestStates = new Map<string, OriginalManifestState>();
    private originalTabStates = new Map<PluginTab, OriginalTabState>();

    async onload(): Promise<void> {
        await this.loadSettings();

        const internalApp = this.app as InternalApp;

        this.applyToMemoryAndSidebar();

        this.originalLoadManifests = internalApp.plugins.loadManifests.bind(internalApp.plugins);

        internalApp.plugins.loadManifests = async () => {
            await this.originalLoadManifests();
            this.applyToMemoryAndSidebar();
        };

        this.addSettingTab(new RenamerSettingTab(this.app, this));
    }

    onunload(): void {
        const internalApp = this.app as InternalApp;

        if (this.originalLoadManifests) {
            internalApp.plugins.loadManifests = this.originalLoadManifests;
        }

        this.restoreOriginalNamesAndSidebar();
    }

    private restoreOriginalNamesAndSidebar(): void {
        const internalApp = this.app as InternalApp;
        const manifests = internalApp.plugins.manifests;

        for (const [id, state] of this.originalManifestStates.entries()) {
            const manifest = manifests[id];
            if (manifest && manifest.name === state.appliedName) {
                manifest.name = state.originalName;
            }
        }
        this.originalManifestStates.clear();

        if (internalApp.setting && internalApp.setting.pluginTabs) {
            const tabs = internalApp.setting.pluginTabs;
            tabs.forEach((tab) => {
                if (this.originalTabStates.has(tab)) {
                    this.restoreTab(tab);
                }
            });
            this.sortAndReorderSidebar(tabs);
        }
        this.originalTabStates.clear();
    }

    applyToMemoryAndSidebar(): void {
        const internalApp = this.app as InternalApp;
        const manifests = internalApp.plugins.manifests;

        for (const [id, state] of [...this.originalManifestStates.entries()]) {
            if (!hasOwn(this.settings.customNames, id)) {
                const manifest = manifests[id];
                if (manifest && manifest.name === state.appliedName) {
                    manifest.name = state.originalName;
                }
                this.originalManifestStates.delete(id);
            }
        }

        for (const [id, customName] of Object.entries(this.settings.customNames)) {
            const manifest = manifests[id];
            if (manifest === undefined) {
                continue;
            }

            const existing = this.originalManifestStates.get(id);
            if (!existing) {
                this.originalManifestStates.set(id, {
                    originalName: manifest.name,
                    appliedName: customName
                });
            } else {
                if (manifest.name !== existing.appliedName) {
                    existing.originalName = manifest.name;
                }
                existing.appliedName = customName;
            }

            manifest.name = customName;
        }

        if (internalApp.setting && internalApp.setting.pluginTabs) {
            const tabs = internalApp.setting.pluginTabs;
            const activeTabs = new Set<PluginTab>(tabs);

            for (const trackedTab of [...this.originalTabStates.keys()]) {
                if (!activeTabs.has(trackedTab)) {
                    this.originalTabStates.delete(trackedTab);
                }
            }

            tabs.forEach((tab) => {
                const hasCustomName = hasOwn(this.settings.customNames, tab.id);
                const customName = hasCustomName ? this.settings.customNames[tab.id] : undefined;

                if (customName !== undefined) {
                    if (!this.originalTabStates.has(tab)) {
                        this.originalTabStates.set(tab, {
                            descriptor: Object.getOwnPropertyDescriptor(tab, 'name'),
                            name: tab.name
                        });
                    }

                    Object.defineProperty(tab, 'name', {
                        get: () => customName,
                        configurable: true
                    });

                    if (tab.navEl && tab.navEl.innerText !== customName) {
                        tab.navEl.innerText = customName;
                    }
                } else if (this.originalTabStates.has(tab)) {
                    this.restoreTab(tab);
                }
            });

            this.sortAndReorderSidebar(tabs);
        }
    }

    private restoreTab(tab: PluginTab): void {
        const original = this.originalTabStates.get(tab);
        if (!original) {
            return;
        }

        if (original.descriptor) {
            Object.defineProperty(tab, 'name', original.descriptor);
        } else {
            delete (tab as Partial<PluginTab>).name;
        }

        const restoredName = tab.name ?? original.name;
        if (tab.navEl && tab.navEl.innerText !== restoredName) {
            tab.navEl.innerText = restoredName;
        }

        this.originalTabStates.delete(tab);
    }

    private sortAndReorderSidebar(tabs: PluginTab[]): void {
        tabs.sort((a, b) => a.name.localeCompare(b.name));

        const navContainer = tabs[0]?.navEl?.parentElement;
        if (navContainer) {
            tabs.forEach((tab) => {
                if (tab.navEl) {
                    navContainer.appendChild(tab.navEl);
                }
            });
        }
    }

    async loadSettings(): Promise<void> {
        try {
            const loadedData: unknown = await this.loadData();
            this.settings = parseSettings(loadedData);
        } catch (error) {
            console.error('Plugin Renamer: failed to load settings', error);
            this.settings = parseSettings(null);
            new Notice('Failed to load Plugin Renamer settings. Using defaults.');
        }
    }

    async saveSettings(): Promise<void> {
        this.applyToMemoryAndSidebar();
        try {
            await this.saveData(this.settings);
        } catch (error) {
            console.error('Plugin Renamer: failed to save settings', error);
            new Notice('Failed to save Plugin Renamer settings.');
        }
    }
}

const BaseSettingTab = PluginSettingTab;

class RenamerSettingTab extends BaseSettingTab {
    plugin: PluginRenamer;

    constructor(app: App, plugin: PluginRenamer) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display(): void {
        const {containerEl} = this;
        containerEl.empty();

        void new Setting(containerEl)
            .setHeading()
            .setName('Plugin renamer & grouper');

        void new Setting(containerEl)
            .setDesc('Assign custom names to your plugins. Use prefixes (e.g., [UI], [sync]) to automatically group them. Watch the left sidebar update and re-sort instantly!');

        const internalApp = this.app as InternalApp;
        const manifests = internalApp.plugins.manifests;

        const allPlugins = Object.values(manifests).filter(manifest => manifest.id !== this.plugin.manifest.id);

        const renamedPlugins: PluginManifest[] = [];
        const originalPlugins: PluginManifest[] = [];

        allPlugins.forEach((manifest: PluginManifest) => {
            if (this.plugin.settings.customNames[manifest.id] !== undefined) {
                renamedPlugins.push(manifest);
            } else {
                originalPlugins.push(manifest);
            }
        });

        renamedPlugins.sort((a: PluginManifest, b: PluginManifest) => {
            const nameA = (this.plugin.settings.customNames[a.id] ?? a.name).toLowerCase();
            const nameB = (this.plugin.settings.customNames[b.id] ?? b.name).toLowerCase();
            return nameA.localeCompare(nameB);
        });

        originalPlugins.sort((a: PluginManifest, b: PluginManifest) => {
            return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
        });

        const renderPluginRow = (manifest: PluginManifest) => {
            void new Setting(containerEl)
                .setName(manifest.id)
                .setDesc(`Current name: ${manifest.name}`)
                .addText(text => {
                    void text.setPlaceholder('Enter custom name...')
                        .setValue(this.plugin.settings.customNames[manifest.id] ?? '')
                        .onChange((value) => {
                            const trimmedValue = value.trim();
                            if (trimmedValue === '') {
                                delete this.plugin.settings.customNames[manifest.id];
                            } else {
                                this.plugin.settings.customNames[manifest.id] = trimmedValue;
                            }
                            this.plugin.saveSettings().catch((error: unknown) => {
                                console.error('Plugin Renamer: unexpected error saving settings', error);
                            });
                        });
                    return text;
                });
        };

        if (renamedPlugins.length > 0) {
            void new Setting(containerEl)
                .setHeading()
                .setName('Renamed plugins');

            renamedPlugins.forEach(renderPluginRow);
        }

        if (originalPlugins.length > 0) {
            void new Setting(containerEl)
                .setHeading()
                .setName('Original plugins');

            originalPlugins.forEach(renderPluginRow);
        }
    }
}
