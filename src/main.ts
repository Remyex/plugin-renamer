import { Notice, Plugin } from 'obsidian';
import { PluginNameManager } from './renamer';
import { parseSettings } from './settings';
import type { InternalApp, RenamerSettings } from './types';
import { RenamerSettingTab } from './ui/settings-tab';

const SAVE_DEBOUNCE_MS = 250;
const APPLY_DEBOUNCE_MS = 50;

export default class PluginRenamer extends Plugin {
	settings!: RenamerSettings;
	nameManager!: PluginNameManager;
	private unpatchFns: (() => void)[] = [];
	private isUnloaded = false;
	private applyTimer: number | null = null;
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

		this.patchMethod(
			internalApp.plugins,
			'loadManifests',
			() => this.applyToMemoryAndSidebar(),
			true,
		);
		this.patchMethod(
			internalApp.setting,
			'addSettingTab',
			() => this.scheduleApply(),
		);
		this.patchMethod(
			internalApp.setting,
			'open',
			() => this.scheduleApply(),
		);

		this.addSettingTab(new RenamerSettingTab(this.app, this));

		this.app.workspace.onLayoutReady(() => {
			if (!this.isUnloaded) {
				this.applyToMemoryAndSidebar();
			}
		});
	}

	onunload(): void {
		this.isUnloaded = true;
		this.clearApplyTimer();
		this.clearSaveTimer();
		if (this.hasPendingSave) {
			this.flushPendingSave().catch((error: unknown) => {
				console.error('Plugin Renamer: failed to flush settings on unload', error);
			});
		}

		for (const unpatch of this.unpatchFns) {
			unpatch();
		}
		this.unpatchFns = [];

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

	private scheduleApply(): void {
		this.clearApplyTimer();
		this.applyTimer = window.setTimeout(() => {
			this.applyTimer = null;
			if (!this.isUnloaded) {
				try {
					this.applyToMemoryAndSidebar();
				} catch (error) {
					console.error('Plugin Renamer: failed to re-apply names', error);
				}
			}
		}, APPLY_DEBOUNCE_MS);
	}

	private clearApplyTimer(): void {
		if (this.applyTimer !== null) {
			window.clearTimeout(this.applyTimer);
			this.applyTimer = null;
		}
	}

	private patchMethod<T extends object, K extends keyof T>(
		target: T | undefined,
		key: K,
		onAfter: () => void,
		isAsync = false,
	): void {
		if (!target) {
			return;
		}
		const original = target[key];
		if (typeof original !== 'function') {
			return;
		}

		const runAfter = (): void => {
			if (this.isUnloaded) {
				return;
			}
			try {
				onAfter();
			} catch (error) {
				console.error(`Plugin Renamer: failed in ${String(key)} hook`, error);
			}
		};

		const originalFn = original as (...args: unknown[]) => unknown;
		const wrapper = isAsync
			? async (...args: unknown[]): Promise<unknown> => {
				const result: unknown = await originalFn.apply(target, args);
				runAfter();
				return result;
			}
			: (...args: unknown[]): unknown => {
				const result: unknown = originalFn.apply(target, args);
				runAfter();
				return result;
			};

		target[key] = wrapper as T[K];
		this.unpatchFns.push(() => {
			if (target[key] === wrapper) {
				target[key] = original;
			}
		});
	}
}
