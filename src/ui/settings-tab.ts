import { App, Menu, PluginSettingTab, Setting, setIcon } from 'obsidian';
import type PluginRenamer from '../main';
import { compareNames, hasOwn } from '../settings';
import type { InternalApp } from '../types';

type FilterMode = 'renamed' | 'all' | 'original' | 'uninstalled';
type SortField = 'original' | 'custom' | 'id';
type SortDirection = 'asc' | 'desc';
type SearchScope = 'all' | 'original' | 'custom' | 'id';

interface PluginRowData {
	id: string;
	originalName: string;
	customName: string | undefined;
	isUninstalled: boolean;
}

export class RenamerSettingTab extends PluginSettingTab {
	plugin: PluginRenamer;
	private filter: FilterMode | null = null;
	private sortField: SortField = 'custom';
	private sortDirection: SortDirection = 'asc';
	private searchScope: SearchScope = 'all';
	private searchQuery = '';
	private editingId: string | null = null;
	private filterBarEl: HTMLElement | null = null;
	private tableContainerEl: HTMLElement | null = null;

	constructor(app: App, plugin: PluginRenamer) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		this.render();
	}

	hide(): void {
		this.editingId = null;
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

		containerEl.createEl('p', {
			cls: 'plugin-renamer-intro',
			text: 'Assign custom names to group and re-sort plugins in the settings sidebar.',
		});

		const toolbarEl = containerEl.createDiv({ cls: 'plugin-renamer-toolbar' });
		const searchRowEl = toolbarEl.createDiv({ cls: 'plugin-renamer-search-row' });
		const searchWrapEl = searchRowEl.createDiv({ cls: 'plugin-renamer-search-wrap' });

		const searchInput = searchWrapEl.createEl('input', {
			cls: 'plugin-renamer-search',
			type: 'text',
			placeholder: this.getSearchPlaceholder(),
			value: this.searchQuery,
		});

		const clearBtn = searchWrapEl.createEl('button', {
			cls: 'clickable-icon plugin-renamer-search-clear',
			attr: {
				type: 'button',
				'aria-label': 'Clear search',
				title: 'Clear search',
			},
		});
		setIcon(clearBtn, 'x');

		const updateClearVisibility = (): void => {
			clearBtn.toggleClass('is-visible', this.searchQuery.length > 0);
		};
		updateClearVisibility();

		searchInput.addEventListener('input', () => {
			this.searchQuery = searchInput.value;
			updateClearVisibility();
			this.renderTable();
		});

		clearBtn.addEventListener('click', () => {
			this.searchQuery = '';
			searchInput.value = '';
			updateClearVisibility();
			this.renderTable();
			searchInput.focus();
		});

		const scopeLabel = this.getSearchScopeLabel();
		const scopeBtn = searchRowEl.createEl('button', {
			cls: 'clickable-icon plugin-renamer-scope-btn',
			attr: {
				type: 'button',
				'aria-label': scopeLabel,
				title: scopeLabel,
			},
		});
		setIcon(scopeBtn, 'filter');
		scopeBtn.addEventListener('click', (event: MouseEvent) => {
			this.openSearchScopeMenu(event, searchInput, scopeBtn);
		});

		this.filterBarEl = toolbarEl.createDiv({ cls: 'plugin-renamer-filter-bar' });
		this.tableContainerEl = containerEl.createDiv();

		this.ensureValidFilter();
		this.renderFilterBar();
		this.renderTable();
	}

	private collectData(): {
		renamed: PluginRowData[];
		original: PluginRowData[];
		all: PluginRowData[];
		uninstalled: PluginRowData[];
	} {
		const internalApp = this.app as InternalApp;
		const manifests = internalApp.plugins?.manifests ?? {};
		const customNames = this.plugin.settings.customNames;

		const installedManifests = Object.values(manifests);

		const renamed: PluginRowData[] = [];
		const original: PluginRowData[] = [];
		const all: PluginRowData[] = [];

		for (const manifest of installedManifests) {
			const originalName = this.plugin.nameManager.getOriginalName(manifest.id, manifest.name);
			const customName = hasOwn(customNames, manifest.id) ? customNames[manifest.id] : undefined;
			const row: PluginRowData = {
				id: manifest.id,
				originalName,
				customName,
				isUninstalled: false,
			};
			all.push(row);
			if (customName !== undefined) {
				renamed.push(row);
			} else {
				original.push(row);
			}
		}

		const uninstalled: PluginRowData[] = Object.entries(customNames)
			.filter(([id]) => !hasOwn(manifests, id))
			.map(([id, customName]) => ({
				id,
				originalName: id,
				customName,
				isUninstalled: true,
			}));

		const sortMultiplier = this.sortDirection === 'asc' ? 1 : -1;
		const sortRows = (rows: PluginRowData[]): void => {
			rows.sort((a, b) => {
				let cmp = 0;
				if (this.sortField === 'id') {
					cmp = compareNames(a.id, b.id);
				} else if (this.sortField === 'custom') {
					cmp = compareNames(a.customName ?? a.originalName, b.customName ?? b.originalName);
				} else {
					cmp = compareNames(a.originalName, b.originalName);
				}
				if (cmp === 0) {
					cmp = compareNames(a.id, b.id);
				}
				return cmp * sortMultiplier;
			});
		};

		sortRows(renamed);
		sortRows(original);
		sortRows(all);
		sortRows(uninstalled);

		return { renamed, original, all, uninstalled };
	}

	private ensureValidFilter(): void {
		const { renamed, uninstalled } = this.collectData();
		if (this.filter === null) {
			this.filter = renamed.length > 0 ? 'renamed' : 'all';
		} else if (this.filter === 'uninstalled' && uninstalled.length === 0) {
			this.filter = renamed.length > 0 ? 'renamed' : 'all';
		}
	}

	private renderFilterBar(): void {
		const filterBarEl = this.filterBarEl;
		if (!filterBarEl) {
			return;
		}
		filterBarEl.empty();

		const data = this.collectData();
		const filtersEl = filterBarEl.createDiv({ cls: 'plugin-renamer-filters' });

		const tabs: { mode: FilterMode; label: string; count: number }[] = [
			{ mode: 'renamed', label: 'Renamed', count: data.renamed.length },
			{ mode: 'all', label: 'All', count: data.all.length },
			{ mode: 'original', label: 'Original', count: data.original.length },
		];
		if (data.uninstalled.length > 0) {
			tabs.push({ mode: 'uninstalled', label: 'Uninstalled', count: data.uninstalled.length });
		}

		for (const tab of tabs) {
			const btn = filtersEl.createEl('button', {
				cls: 'plugin-renamer-filter-btn',
				text: `${tab.label} (${tab.count})`,
			});
			btn.type = 'button';
			if (this.filter === tab.mode) {
				btn.addClass('is-active');
			}
			btn.addEventListener('click', () => {
				if (this.filter === tab.mode) {
					return;
				}
				this.editingId = null;
				this.filter = tab.mode;
				this.renderFilterBar();
				this.renderTable();
			});
		}

		const rightControlsEl = filterBarEl.createDiv({ cls: 'plugin-renamer-filter-actions' });

		if (this.filter === 'uninstalled' && data.uninstalled.length > 0) {
			const removeAllBtn = rightControlsEl.createEl('button', {
				cls: 'mod-warning',
				text: 'Remove all',
			});
			removeAllBtn.type = 'button';
			removeAllBtn.addEventListener('click', () => {
				for (const row of data.uninstalled) {
					delete this.plugin.settings.customNames[row.id];
				}
				this.saveImmediate();
				this.refreshView();
			});
		}

		const sortLabel = this.getSortButtonLabel();
		const sortBtn = rightControlsEl.createEl('button', {
			cls: 'clickable-icon plugin-renamer-sort-btn',
			attr: {
				type: 'button',
				'aria-label': sortLabel,
				title: sortLabel,
			},
		});
		setIcon(sortBtn, 'arrow-up-down');
		sortBtn.addEventListener('click', (event: MouseEvent) => {
			this.openSortMenu(event);
		});
	}

	private getSortButtonLabel(): string {
		const fieldLabel = this.sortField === 'original'
			? 'Original name'
			: this.sortField === 'custom'
				? 'Custom name'
				: 'Plugin ID';
		const dirLabel = this.sortDirection === 'asc' ? 'ascending' : 'descending';
		return `Sort by ${fieldLabel} (${dirLabel})`;
	}

	private openSortMenu(event: MouseEvent): void {
		const menu = new Menu();

		const addFieldItem = (field: SortField, title: string): void => {
			menu.addItem((item) => {
				item.setTitle(title)
					.setChecked(this.sortField === field)
					.onClick(() => {
						this.sortField = field;
						this.refreshView();
					});
			});
		};

		addFieldItem('original', 'Original name');
		addFieldItem('custom', 'Custom name');
		addFieldItem('id', 'Plugin ID');

		menu.addSeparator();

		menu.addItem((item) => {
			item.setTitle('Ascending')
				.setChecked(this.sortDirection === 'asc')
				.onClick(() => {
					this.sortDirection = 'asc';
					this.refreshView();
				});
		});

		menu.addItem((item) => {
			item.setTitle('Descending')
				.setChecked(this.sortDirection === 'desc')
				.onClick(() => {
					this.sortDirection = 'desc';
					this.refreshView();
				});
		});

		menu.showAtMouseEvent(event);
	}

	private getSearchPlaceholder(): string {
		switch (this.searchScope) {
			case 'original':
				return 'Search by original name...';
			case 'custom':
				return 'Search by custom name...';
			case 'id':
				return 'Search by plugin ID...';
			case 'all':
				return 'Search by name or ID...';
		}
	}

	private getSearchScopeLabel(): string {
		switch (this.searchScope) {
			case 'original':
				return 'Search in: Original name';
			case 'custom':
				return 'Search in: Custom name';
			case 'id':
				return 'Search in: Plugin ID';
			case 'all':
				return 'Search in: All fields';
		}
	}

	private openSearchScopeMenu(
		event: MouseEvent,
		searchInput: HTMLInputElement,
		scopeBtn: HTMLButtonElement,
	): void {
		const menu = new Menu();

		const addScopeItem = (scope: SearchScope, title: string): void => {
			menu.addItem((item) => {
				item.setTitle(title)
					.setChecked(this.searchScope === scope)
					.onClick(() => {
						this.searchScope = scope;
						searchInput.placeholder = this.getSearchPlaceholder();
						const label = this.getSearchScopeLabel();
						scopeBtn.setAttribute('aria-label', label);
						scopeBtn.setAttribute('title', label);
						this.renderTable();
					});
			});
		};

		addScopeItem('all', 'All fields');
		addScopeItem('original', 'Original name');
		addScopeItem('custom', 'Custom name');
		addScopeItem('id', 'Plugin ID');

		menu.showAtMouseEvent(event);
	}

	private renderTable(): void {
		const container = this.tableContainerEl;
		if (!container) {
			return;
		}
		container.empty();

		const data = this.collectData();
		const activeFilter = this.filter ?? 'all';
		const rows = data[activeFilter];
		const terms = this.searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);

		const filteredRows = terms.length === 0
			? rows
			: rows.filter((row) => {
				const haystack = this.getSearchHaystack(row);
				return terms.every((term) => haystack.includes(term));
			});

		const wrapEl = container.createDiv({ cls: 'plugin-renamer-table-wrap' });
		if (filteredRows.length === 0) {
			const message = terms.length > 0
				? 'No plugins match your search.'
				: activeFilter === 'renamed'
					? 'No renamed plugins yet. Select All to rename one.'
					: 'No plugins to display.';
			wrapEl.createDiv({ cls: 'plugin-renamer-empty', text: message });
			return;
		}

		const tableEl = wrapEl.createEl('table', { cls: 'plugin-renamer-table' });
		const theadEl = tableEl.createEl('thead');
		const headerRow = theadEl.createEl('tr');
		headerRow.createEl('th', {
			cls: 'plugin-renamer-col-plugin',
			text: activeFilter === 'uninstalled' ? 'Plugin ID' : 'Original name',
		});
		headerRow.createEl('th', {
			cls: 'plugin-renamer-col-custom',
			text: activeFilter === 'uninstalled' ? 'Saved name' : 'Custom name',
		});
		headerRow.createEl('th', {
			cls: 'plugin-renamer-col-actions',
			text: 'Actions',
		});

		const tbodyEl = tableEl.createEl('tbody');
		for (const row of filteredRows) {
			this.renderRow(tbodyEl, row);
		}
	}

	private getSearchHaystack(row: PluginRowData): string {
		switch (this.searchScope) {
			case 'original':
				return row.originalName.toLowerCase();
			case 'custom':
				return (row.customName ?? '').toLowerCase();
			case 'id':
				return row.id.toLowerCase();
			case 'all':
				return `${row.originalName}\n${row.id}\n${row.customName ?? ''}`.toLowerCase();
		}
	}

	private renderRow(tbodyEl: HTMLElement, row: PluginRowData): void {
		const tr = tbodyEl.createEl('tr');

		const pluginTd = tr.createEl('td', { cls: 'plugin-renamer-cell-plugin' });
		if (row.isUninstalled) {
			pluginTd.createDiv({ cls: 'plugin-renamer-plugin-id', text: row.id });
		} else {
			pluginTd.createDiv({ cls: 'plugin-renamer-plugin-name', text: row.originalName });
			pluginTd.createDiv({ cls: 'plugin-renamer-plugin-id', text: row.id });
		}

		const customTd = tr.createEl('td', { cls: 'plugin-renamer-cell-custom' });
		const isEditing = !row.isUninstalled && this.editingId === row.id;

		if (isEditing) {
			this.renderInlineEditor(customTd, row);
		} else {
			const hasCustom = row.customName !== undefined;
			const textEl = customTd.createSpan({
				cls: 'plugin-renamer-custom-text',
				text: hasCustom ? row.customName : '—',
			});
			if (!hasCustom) {
				textEl.addClass('is-empty');
			}
		}

		const actionsTd = tr.createEl('td', { cls: 'plugin-renamer-cell-actions' });
		const actionsEl = actionsTd.createDiv({ cls: 'plugin-renamer-actions' });

		if (row.isUninstalled) {
			this.createActionButton(actionsEl, 'trash-2', 'Remove saved name', () => {
				delete this.plugin.settings.customNames[row.id];
				this.saveImmediate();
				this.refreshView();
			});
			return;
		}

		this.createActionButton(actionsEl, 'pencil', 'Edit custom name', () => {
			this.editingId = row.id;
			this.refreshView();
		});

		if (row.customName !== undefined) {
			this.createActionButton(actionsEl, 'rotate-ccw', 'Reset to original name', () => {
				delete this.plugin.settings.customNames[row.id];
				if (this.editingId === row.id) {
					this.editingId = null;
				}
				this.saveImmediate();
				this.refreshView();
			});
		}
	}

	private renderInlineEditor(cellEl: HTMLElement, row: PluginRowData): void {
		const previousValue = row.customName ?? '';
		const inputEl = cellEl.createEl('input', {
			cls: 'plugin-renamer-inline-input',
			type: 'text',
			placeholder: 'Custom name',
			value: previousValue,
		});

		let closed = false;
		const finishEditing = (cancelled: boolean): void => {
			if (closed) {
				return;
			}
			closed = true;

			if (cancelled) {
				if (inputEl.value.trim() !== previousValue.trim()) {
					this.applyCustomNameValue(row.id, previousValue);
					this.plugin.scheduleSaveSettings();
				}
			} else if (inputEl.value.trim() !== previousValue.trim()) {
				this.applyCustomNameValue(row.id, inputEl.value);
				this.saveImmediate();
			}

			this.editingId = null;
			this.refreshView();
		};

		inputEl.addEventListener('input', () => {
			this.applyCustomNameValue(row.id, inputEl.value);
			this.plugin.scheduleSaveSettings();
		});

		inputEl.addEventListener('keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter') {
				event.preventDefault();
				finishEditing(false);
			} else if (event.key === 'Escape') {
				event.preventDefault();
				finishEditing(true);
			}
		});

		inputEl.addEventListener('blur', () => {
			finishEditing(false);
		});

		inputEl.focus();
		inputEl.select();
	}

	private applyCustomNameValue(id: string, rawValue: string): void {
		const trimmed = rawValue.trim();
		if (trimmed === '') {
			delete this.plugin.settings.customNames[id];
		} else {
			this.plugin.settings.customNames[id] = trimmed;
		}
	}

	private createActionButton(
		parentEl: HTMLElement,
		icon: string,
		label: string,
		onClick: () => void,
	): void {
		const btn = parentEl.createEl('button', {
			cls: 'clickable-icon plugin-renamer-action-btn',
			attr: {
				type: 'button',
				'aria-label': label,
				title: label,
			},
		});
		setIcon(btn, icon);
		btn.addEventListener('mousedown', (event: MouseEvent) => {
			// Prevent inline editor blur from firing and re-rendering before click completes.
			if (this.editingId !== null) {
				event.preventDefault();
			}
		});
		btn.addEventListener('click', onClick);
	}

	private saveImmediate(): void {
		this.plugin.saveSettings().catch((error: unknown) => {
			console.error('Plugin Renamer: unexpected error saving settings', error);
		});
	}

	private refreshView(): void {
		this.ensureValidFilter();
		this.renderFilterBar();
		this.renderTable();
	}
}
