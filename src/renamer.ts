import { hasOwn } from './settings';
import type {
	InternalApp,
	OriginalManifestState,
	OriginalTabState,
	PluginTab,
} from './types';

export class PluginNameManager {
	private originalManifestStates = new Map<string, OriginalManifestState>();
	private originalTabStates = new Map<PluginTab, OriginalTabState>();

	constructor(private readonly app: InternalApp) {}

	apply(customNames: Record<string, string>): void {
		const manifests = this.app.plugins?.manifests;
		if (!manifests) {
			return;
		}

		for (const [id, state] of [...this.originalManifestStates.entries()]) {
			if (!hasOwn(customNames, id)) {
				const manifest = manifests[id];
				if (manifest && manifest.name === state.appliedName) {
					manifest.name = state.originalName;
				}
				this.originalManifestStates.delete(id);
			}
		}

		for (const [id, customName] of Object.entries(customNames)) {
			const manifest = manifests[id];
			if (manifest === undefined) {
				continue;
			}

			const existing = this.originalManifestStates.get(id);
			if (!existing) {
				this.originalManifestStates.set(id, {
					originalName: manifest.name,
					appliedName: customName,
				});
			} else {
				if (manifest.name !== existing.appliedName) {
					existing.originalName = manifest.name;
				}
				existing.appliedName = customName;
			}

			manifest.name = customName;
		}

		if (this.app.setting && this.app.setting.pluginTabs) {
			const tabs = this.app.setting.pluginTabs;
			const activeTabs = new Set<PluginTab>(tabs);

			for (const trackedTab of [...this.originalTabStates.keys()]) {
				if (!activeTabs.has(trackedTab)) {
					this.originalTabStates.delete(trackedTab);
				}
			}

			tabs.forEach((tab) => {
				const hasCustomName = hasOwn(customNames, tab.id);
				const customName = hasCustomName ? customNames[tab.id] : undefined;

				if (customName !== undefined) {
					if (!this.originalTabStates.has(tab)) {
						this.originalTabStates.set(tab, {
							descriptor: Object.getOwnPropertyDescriptor(tab, 'name'),
							name: tab.name,
						});
					}

					Object.defineProperty(tab, 'name', {
						get: () => customName,
						configurable: true,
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

	restoreAll(): void {
		const manifests = this.app.plugins?.manifests;
		if (manifests) {
			for (const [id, state] of this.originalManifestStates.entries()) {
				const manifest = manifests[id];
				if (manifest && manifest.name === state.appliedName) {
					manifest.name = state.originalName;
				}
			}
		}
		this.originalManifestStates.clear();

		if (this.app.setting && this.app.setting.pluginTabs) {
			const tabs = this.app.setting.pluginTabs;
			tabs.forEach((tab) => {
				if (this.originalTabStates.has(tab)) {
					this.restoreTab(tab);
				}
			});
			this.sortAndReorderSidebar(tabs);
		}
		this.originalTabStates.clear();
	}

	getOriginalName(id: string, fallbackName: string): string {
		return this.originalManifestStates.get(id)?.originalName ?? fallbackName;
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
}
