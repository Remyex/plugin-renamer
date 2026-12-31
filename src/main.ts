import { Notice, Plugin } from 'obsidian';
import { PluginNameManager } from './renamer';
import { parseSettings } from './settings';
import type { InternalApp, RenamerSettings } from './types';
import { RenamerSettingTab } from './ui/settings-tab';

const SAVE_DEBOUNCE_MS = 250;

export default class PluginRenamer extends Plugin {
	settings!: RenamerSettings;
	nameManager!: PluginNameManager;
	private originalLoadManifests: ((...args: unknown[]) => Promise<unknown>) | null = null;
	private patchedLoadManifests: ((...args: unknown[]) => Promise<unknown>) | null = null;
	private isUnloaded = false;
	private saveTimer: number | null = null;
	private hasPendingSave = false;
	private isSaving = false;
	private activeSavePromise: Promise<void> | null = null;

	async onload(): Promise<void> {
		this.isUnloaded = false;
		await this.loadSettings();

		const internalApp = this.app as InternalApp;
		this.nameManager = new PluginNameManager(internalApp);

		this.applyToMemoryAndSidebar();

		const plugins = internalApp.plugins;
		if (plugins && typeof plugins.loadManifests === 'function') {
			const original = plugins.loadManifests;
			const wrapper = async (...args: unknown[]): Promise<unknown> => {
				const result: unknown = await original.apply(plugins, args);
				if (!this.isUnloaded) {
					try {
						this.applyToMemoryAndSidebar();
					} catch (error) {
						console.error('Plugin Renamer: failed to re-apply names after loadManifests', error);
					}
				}
				return result;
			};

			this.originalLoadManifests = original;
			this.patchedLoadManifests = wrapper;
			plugins.loadManifests = wrapper;
		}

		this.addSettingTab(new RenamerSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			if (!this.isUnloaded) {
				this.applyToMemoryAndSidebar();
			}
		});
	}

	onunload(): void {
		this.isUnloaded = true;
		this.clearSaveTimer();
		if (this.hasPendingSave) {
			this.flushPendingSave().catch((error: unknown) => {
				console.error('Plugin Renamer: failed to flush settings on unload', error);
			});
		}

		const internalApp = this.app as InternalApp;
		const plugins = internalApp.plugins;

		if (
			plugins &&
			this.originalLoadManifests &&
			this.patchedLoadManifests &&
			plugins.loadManifests === this.patchedLoadManifests
		) {
			plugins.loadManifests = this.originalLoadManifests;
		}

		this.originalLoadManifests = null;
		this.patchedLoadManifests = null;

		this.nameManager?.restoreAll();
	}

	applyToMemoryAndSidebar(): void {
		this.nameManager.apply(this.settings.customNames);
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

	scheduleSaveSettings(): void {
		this.applyToMemoryAndSidebar();
		this.hasPendingSave = true;
		this.clearSaveTimer();
		this.saveTimer = window.setTimeout(() => {
			this.saveTimer = null;
			this.flushPendingSave().catch((error: unknown) => {
				console.error('Plugin Renamer: failed to flush debounced settings', error);
			});
		}, SAVE_DEBOUNCE_MS);
	}

	async saveSettings(): Promise<void> {
		this.applyToMemoryAndSidebar();
		this.hasPendingSave = true;
		this.clearSaveTimer();
		await this.flushPendingSave();
	}

	flushPendingSave(): Promise<void> {
		this.clearSaveTimer();
		if (!this.hasPendingSave) {
			return this.activeSavePromise ?? Promise.resolve();
		}
		if (this.isSaving && this.activeSavePromise) {
			return this.activeSavePromise;
		}

		this.isSaving = true;
		const savePromise = (async () => {
			try {
				while (this.hasPendingSave) {
					this.hasPendingSave = false;
					const snapshot: RenamerSettings = {
						customNames: { ...this.settings.customNames },
					};
					try {
						await this.saveData(snapshot);
					} catch (error) {
						console.error('Plugin Renamer: failed to save settings', error);
						new Notice('Failed to save Plugin Renamer settings.');
					}
				}
			} finally {
				this.isSaving = false;
				this.activeSavePromise = null;
			}
		})();

		this.activeSavePromise = savePromise;
		return savePromise;
	}

	private clearSaveTimer(): void {
		if (this.saveTimer !== null) {
			window.clearTimeout(this.saveTimer);
			this.saveTimer = null;
		}
	}
}
