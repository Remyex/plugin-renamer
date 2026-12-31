import { App, PluginManifest, PluginSettingTab, Setting } from 'obsidian';
import type PluginRenamer from '../main';
import { compareNames, hasOwn } from '../settings';
import type { InternalApp } from '../types';

export class RenamerSettingTab extends PluginSettingTab {
	plugin: PluginRenamer;

	constructor(app: App, plugin: PluginRenamer) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		this.render();
	}

	hide(): void {
		this.plugin.flushPendingSave().catch((error: unknown) => {
			console.error('Plugin Renamer: failed to flush settings when hiding tab', error);
		});
	}

	private render(): void {
		const { containerEl } = this;
		containerEl.empty();

		new Setting(containerEl)
			.setHeading()
			.setName('Plugin Renamer');

		new Setting(containerEl)
			.setDesc('Assign custom names to your plugins. Use prefixes (e.g., [UI], [sync]) to automatically group them. Watch the left sidebar update and re-sort instantly!');

		const internalApp = this.app as InternalApp;
		const manifests = internalApp.plugins?.manifests ?? {};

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

		const uninstalledEntries = Object.entries(this.plugin.settings.customNames).filter(
			([id]) => !hasOwn(manifests, id),
		);

		renamedPlugins.sort((a: PluginManifest, b: PluginManifest) => {
			const nameA = this.plugin.settings.customNames[a.id] ?? a.name;
			const nameB = this.plugin.settings.customNames[b.id] ?? b.name;
			return compareNames(nameA, nameB);
		});

		originalPlugins.sort((a: PluginManifest, b: PluginManifest) => {
			return compareNames(a.name, b.name);
		});

		uninstalledEntries.sort(([idA], [idB]) => {
			return compareNames(idA, idB);
		});

		const saveSettings = (): void => {
			this.plugin.saveSettings().catch((error: unknown) => {
				console.error('Plugin Renamer: unexpected error saving settings', error);
			});
		};

		const renderPluginRow = (manifest: PluginManifest, isRenamed: boolean) => {
			const originalName = this.plugin.nameManager.getOriginalName(manifest.id, manifest.name);
			const setting = new Setting(containerEl)
				.setName(originalName)
				.setDesc(`ID: ${manifest.id}`)
				.addText((text) => {
					text.setPlaceholder('Enter custom name...')
						.setValue(this.plugin.settings.customNames[manifest.id] ?? '')
						.onChange((value) => {
							const trimmedValue = value.trim();
							if (trimmedValue === '') {
								delete this.plugin.settings.customNames[manifest.id];
							} else {
								this.plugin.settings.customNames[manifest.id] = trimmedValue;
							}
							this.plugin.scheduleSaveSettings();
						});

					text.inputEl.addEventListener('blur', () => {
						if (hasOwn(this.plugin.settings.customNames, manifest.id) !== isRenamed) {
							this.render();
						}
					});
				});

			if (isRenamed) {
				setting.addExtraButton((button) => {
					button.setIcon('rotate-ccw')
						.setTooltip('Reset to original name')
						.onClick(() => {
							delete this.plugin.settings.customNames[manifest.id];
							saveSettings();
							this.render();
						});
				});
			}
		};

		if (renamedPlugins.length > 0) {
			new Setting(containerEl)
				.setHeading()
				.setName('Renamed plugins');

			renamedPlugins.forEach((manifest) => renderPluginRow(manifest, true));
		}

		if (originalPlugins.length > 0) {
			new Setting(containerEl)
				.setHeading()
				.setName('Original plugins');

			originalPlugins.forEach((manifest) => renderPluginRow(manifest, false));
		}

		if (uninstalledEntries.length > 0) {
			new Setting(containerEl)
				.setHeading()
				.setName('Uninstalled plugins')
				.addButton((button) => {
					button.setButtonText('Remove all')
						.onClick(() => {
							for (const [id] of uninstalledEntries) {
								delete this.plugin.settings.customNames[id];
							}
							saveSettings();
							this.render();
						});
					button.buttonEl.addClass('mod-warning');
				});

			new Setting(containerEl)
				.setDesc('Saved custom names for plugins that are not currently installed.');

			for (const [id, customName] of uninstalledEntries) {
				new Setting(containerEl)
					.setName(id)
					.setDesc(`Saved name: ${customName}`)
					.addExtraButton((button) => {
						button.setIcon('trash-2')
							.setTooltip('Remove saved name')
							.onClick(() => {
								delete this.plugin.settings.customNames[id];
								saveSettings();
								this.render();
							});
					});
			}
		}
	}
}
