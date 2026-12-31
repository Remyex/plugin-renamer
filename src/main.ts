// noinspection JSUnusedGlobalSymbols,JSIgnoredPromiseFromCall

import { Notice, Plugin } from 'obsidian';
import { PluginNameManager } from './renamer';
import { parseSettings } from './settings';
import type { InternalApp, RenamerSettings } from './types';
import { RenamerSettingTab } from './ui/settings-tab';

export default class PluginRenamer extends Plugin {
	settings!: RenamerSettings;
	nameManager!: PluginNameManager;
	private originalLoadManifests!: () => Promise<void>;

	async onload(): Promise<void> {
		await this.loadSettings();

		const internalApp = this.app as InternalApp;
		this.nameManager = new PluginNameManager(internalApp);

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
