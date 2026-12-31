import type { App, PluginManifest } from 'obsidian';

export interface PluginTab {
	id: string;
	name: string;
	navEl?: HTMLElement;
}

export interface InternalApp extends App {
	plugins?: {
		manifests?: Record<string, PluginManifest>;
		loadManifests?: (...args: unknown[]) => Promise<unknown>;
	};
	setting?: {
		pluginTabs?: PluginTab[];
		addSettingTab?: (...args: unknown[]) => unknown;
		open?: (...args: unknown[]) => unknown;
	};
}

export interface RenamerSettings {
	customNames: Record<string, string>;
}

export interface OriginalManifestState {
	originalName: string;
	appliedName: string;
}

export interface OriginalTabState {
	descriptor: PropertyDescriptor | undefined;
	name: string;
	appliedName: string;
}

export const DEFAULT_SETTINGS: RenamerSettings = {
	customNames: {},
};
