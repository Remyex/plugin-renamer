import { App, PluginManifest, PluginSettingTab, Setting } from 'obsidian';
import type PluginRenamer from '../main';
import { hasOwn } from '../settings';
import type { InternalApp } from '../types';

const BaseSettingTab = PluginSettingTab;

export class RenamerSettingTab extends BaseSettingTab {
	plugin: PluginRenamer;

	constructor(app: App, plugin: PluginRenamer) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		void new Setting(containerEl)
			.setHeading()
			.setName('Plugin renamer & grouper');

		void new Setting(containerEl)
			.setDesc('Assign custom names to your plugins. Use prefixes (e.g., [UI], [sync]) to automatically group them. Watch the left sidebar update and re-sort instantly!');

		const internalApp = this.app as InternalApp;
		const manifests = internalApp.plugins.manifests;

		const allPlugins = Object.values(manifests).filter(
			(manifest) => manifest.id !== this.plugin.manifest.id,
		);

		const renamedPlugins: PluginManifest[] = [];
		const originalPlugins: PluginManifest[] = [];

		allPlugins.forEach((manifest: PluginManifest) => {
			if (hasOwn(this.plugin.settings.customNames, manifest.id)) {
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
				.addText((text) => {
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
