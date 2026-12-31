import type { App, PluginManifest } from 'obsidian';

export interface PluginTab {
	id: string;
	name: string;
	navEl?: HTMLElement;
}

export interface InternalApp extends App {
	plugins: {
		manifests: Record<string, PluginManifest>;
		loadManifests: () => Promise<void>;
	};
	setting?: {
		pluginTabs: PluginTab[];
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
}

export const DEFAULT_SETTINGS: RenamerSettings = {
	customNames: {},
};
