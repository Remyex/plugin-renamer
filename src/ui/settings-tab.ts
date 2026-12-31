import { App, PluginSettingTab, Setting, setIcon } from 'obsidian';
import type PluginRenamer from '../main';
import type { InternalApp } from '../types';
import {
	collectPluginRows,
	filterPluginRows,
	getSearchPlaceholder,
	getSearchScopeLabel,
	getSearchTerms,
	getSortButtonLabel,
	type FilterMode,
	type PluginRowData,
	type PluginTableData,
	type SearchScope,
	type SortDirection,
	type SortField,
} from './table-data';
import { openSearchScopeMenu, openSortMenu } from './table-menus';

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
		this.renderSearchBar(toolbarEl);

		this.filterBarEl = toolbarEl.createDiv({ cls: 'plugin-renamer-filter-bar' });
		this.tableContainerEl = containerEl.createDiv();

		this.ensureValidFilter();
		this.renderFilterBar();
		this.renderTable();
	}

	private renderSearchBar(toolbarEl: HTMLElement): void {
		const searchRowEl = toolbarEl.createDiv({ cls: 'plugin-renamer-search-row' });
		const searchWrapEl = searchRowEl.createDiv({ cls: 'plugin-renamer-search-wrap' });

		const searchInput = searchWrapEl.createEl('input', {
			cls: 'plugin-renamer-search',
			type: 'text',
			placeholder: getSearchPlaceholder(this.searchScope),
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

		const scopeLabel = getSearchScopeLabel(this.searchScope);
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
			openSearchScopeMenu(event, this.searchScope, (scope) => {
				this.searchScope = scope;
				searchInput.placeholder = getSearchPlaceholder(scope);
				const label = getSearchScopeLabel(scope);
				scopeBtn.setAttribute('aria-label', label);
				scopeBtn.setAttribute('title', label);
				this.renderTable();
			});
		});
	}

	private getTableData(): PluginTableData {
		const internalApp = this.app as InternalApp;
		const manifests = internalApp.plugins?.manifests ?? {};
		return collectPluginRows(
			manifests,
			this.plugin.settings.customNames,
			(id, fallback) => this.plugin.nameManager.getOriginalName(id, fallback),
			this.sortField,
			this.sortDirection,
		);
	}

	private ensureValidFilter(): void {
		const { renamed, uninstalled } = this.getTableData();
		if (this.filter === null || (this.filter === 'uninstalled' && uninstalled.length === 0)) {
			this.filter = renamed.length > 0 ? 'renamed' : 'all';
		}
	}

	private renderFilterBar(): void {
		const filterBarEl = this.filterBarEl;
		if (!filterBarEl) {
			return;
		}
		filterBarEl.empty();

		const data = this.getTableData();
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

		const sortLabel = getSortButtonLabel(this.sortField, this.sortDirection);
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
			openSortMenu(
				event,
				this.sortField,
				this.sortDirection,
				(field) => {
					this.sortField = field;
					this.refreshView();
				},
				(direction) => {
					this.sortDirection = direction;
					this.refreshView();
				},
			);
		});
	}

	private renderTable(): void {
		const container = this.tableContainerEl;
		if (!container) {
			return;
		}
		container.empty();

		const data = this.getTableData();
		const activeFilter = this.filter ?? 'all';
		const terms = getSearchTerms(this.searchQuery);
		const filteredRows = filterPluginRows(data[activeFilter], terms, this.searchScope);

		const wrapEl = container.createDiv({ cls: 'plugin-renamer-table-wrap' });
		if (filteredRows.length === 0) {
			const message = data.all.length === 0
				? 'Could not read installed plugins from Obsidian. Your saved names are preserved.'
				: terms.length > 0
					? 'No plugins match your search.'
					: activeFilter === 'renamed'
						? 'No renamed plugins yet. Select All to rename one.'
						: 'No plugins to display.';
			wrapEl.createDiv({ cls: 'plugin-renamer-empty', text: message });
			return;
		}

		const tableEl = wrapEl.createEl('table', { cls: 'plugin-renamer-table' });
		const headerRow = tableEl.createEl('thead').createEl('tr');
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

	private renderRow(tbodyEl: HTMLElement, row: PluginRowData): void {
		const tr = tbodyEl.createEl('tr');

		const pluginTd = tr.createEl('td', { cls: 'plugin-renamer-cell-plugin' });
		if (!row.isUninstalled) {
			pluginTd.createDiv({ cls: 'plugin-renamer-plugin-name', text: row.originalName });
		}
		pluginTd.createDiv({ cls: 'plugin-renamer-plugin-id', text: row.id });

		const customTd = tr.createEl('td', { cls: 'plugin-renamer-cell-custom' });
		if (!row.isUninstalled && this.editingId === row.id) {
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

		const actionsEl = tr.createEl('td', { cls: 'plugin-renamer-cell-actions' })
			.createDiv({ cls: 'plugin-renamer-actions' });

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

			if (inputEl.value.trim() !== previousValue.trim()) {
				if (cancelled) {
					this.applyCustomNameValue(row.id, previousValue);
					this.plugin.scheduleSaveSettings();
				} else {
					this.applyCustomNameValue(row.id, inputEl.value);
					this.saveImmediate();
				}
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
