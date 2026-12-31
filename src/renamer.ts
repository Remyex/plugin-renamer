import { compareNames, hasOwn } from './settings';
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
					const existingState = this.originalTabStates.get(tab);
					const candidateNames = this.collectLabelCandidates(tab, existingState);
					this.applyTabName(tab, customName);

					if (tab.navEl) {
						this.setNavElementLabel(tab.navEl, customName, candidateNames);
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

	private applyTabName(tab: PluginTab, customName: string): void {
		const existing = this.originalTabStates.get(tab);
		if (existing) {
			existing.appliedName = customName;
			return;
		}

		const descriptor = Object.getOwnPropertyDescriptor(tab, 'name');
		if (descriptor && descriptor.configurable === false) {
			return;
		}

		const state: OriginalTabState = {
			descriptor,
			name: tab.name,
			appliedName: customName,
		};

		try {
			Object.defineProperty(tab, 'name', {
				configurable: true,
				enumerable: descriptor?.enumerable ?? true,
				get: () => state.appliedName,
				set: (value: string) => {
					state.name = value;
				},
			});
			this.originalTabStates.set(tab, state);
		} catch (error) {
			console.error(`Plugin Renamer: failed to override tab name for ${tab.id}`, error);
		}
	}

	private restoreTab(tab: PluginTab): void {
		const original = this.originalTabStates.get(tab);
		if (!original) {
			return;
		}

		const currentDescriptor = Object.getOwnPropertyDescriptor(tab, 'name');
		if (!currentDescriptor || currentDescriptor.configurable !== false) {
			try {
				if (original.descriptor) {
					Object.defineProperty(tab, 'name', original.descriptor);
					if (original.descriptor.writable && tab.name !== original.name) {
						tab.name = original.name;
					}
				} else {
					delete (tab as Partial<PluginTab>).name;
				}
			} catch (error) {
				console.error(`Plugin Renamer: failed to restore tab name for ${tab.id}`, error);
			}
		}

		const candidateNames = this.collectLabelCandidates(tab, original);
		const restoredName = tab.name ?? original.name;
		if (tab.navEl) {
			this.setNavElementLabel(tab.navEl, restoredName, candidateNames);
		}

		this.originalTabStates.delete(tab);
	}

	private collectLabelCandidates(tab: PluginTab, state: OriginalTabState | undefined): string[] {
		const candidates: string[] = [];
		if (state) {
			candidates.push(state.appliedName, state.name);
		}
		candidates.push(tab.name);
		const manifestOriginal = this.originalManifestStates.get(tab.id)?.originalName;
		if (manifestOriginal !== undefined) {
			candidates.push(manifestOriginal);
		}
		return candidates.filter((name) => name.trim() !== '');
	}

	private setNavElementLabel(navEl: HTMLElement, label: string, candidateNames: string[]): void {
		if (navEl.childElementCount === 0) {
			if (navEl.textContent !== label) {
				navEl.textContent = label;
			}
			return;
		}

		const textNode = this.findLabelTextNode(navEl, candidateNames);
		if (textNode && textNode.nodeValue !== label) {
			textNode.nodeValue = label;
		}
	}

	private findLabelTextNode(root: Node, candidateNames: string[]): Node | null {
		const textNodes: Node[] = [];
		const visit = (node: Node): void => {
			for (const child of Array.from(node.childNodes)) {
				if (child.nodeType === 3) {
					if ((child.nodeValue ?? '').trim() !== '') {
						textNodes.push(child);
					}
				} else if (child.childNodes && child.childNodes.length > 0) {
					visit(child);
				}
			}
		};
		visit(root);

		const exactMatch = textNodes.find((node) => {
			const trimmed = (node.nodeValue ?? '').trim();
			return candidateNames.some((candidate) => candidate.trim() === trimmed);
		});
		if (exactMatch) {
			return exactMatch;
		}

		return textNodes.length === 1 ? (textNodes[0] ?? null) : null;
	}

	private sortAndReorderSidebar(tabs: PluginTab[]): void {
		tabs.sort((a, b) => compareNames(a.name, b.name));

		const navContainer = this.findPrimaryNavContainer(tabs);
		if (!navContainer) {
			return;
		}

		const orderedElements = tabs
			.map((tab) => tab.navEl)
			.filter((el): el is HTMLElement => el !== undefined && el.parentElement === navContainer);

		const orderedSet = new Set<Element>(orderedElements);
		const currentElements = Array.from(navContainer.children).filter((el) => orderedSet.has(el));
		const alreadySorted =
			currentElements.length === orderedElements.length &&
			orderedElements.every((el, index) => currentElements[index] === el);

		if (alreadySorted) {
			return;
		}

		for (const el of orderedElements) {
			navContainer.appendChild(el);
		}
	}

	private findPrimaryNavContainer(tabs: PluginTab[]): HTMLElement | null {
		const counts = new Map<HTMLElement, number>();
		let bestContainer: HTMLElement | null = null;
		let bestCount = 0;

		for (const tab of tabs) {
			const parent = tab.navEl?.parentElement;
			if (!parent) {
				continue;
			}
			const nextCount = (counts.get(parent) ?? 0) + 1;
			counts.set(parent, nextCount);
			if (nextCount > bestCount) {
				bestCount = nextCount;
				bestContainer = parent;
			}
		}

		return bestContainer;
	}
}
