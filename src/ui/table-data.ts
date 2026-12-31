import type { PluginManifest } from 'obsidian';
import { compareNames, hasOwn } from '../settings';

export type FilterMode = 'renamed' | 'all' | 'original' | 'uninstalled';
export type SortField = 'original' | 'custom' | 'id';
export type SortDirection = 'asc' | 'desc';
export type SearchScope = 'all' | 'original' | 'custom' | 'id';

export interface PluginRowData {
	id: string;
	originalName: string;
	customName: string | undefined;
	isUninstalled: boolean;
}

export interface PluginTableData {
	renamed: PluginRowData[];
	original: PluginRowData[];
	all: PluginRowData[];
	uninstalled: PluginRowData[];
}

export function collectPluginRows(
	manifests: Record<string, PluginManifest>,
	customNames: Record<string, string>,
	getOriginalName: (id: string, fallbackName: string) => string,
	sortField: SortField,
	sortDirection: SortDirection,
): PluginTableData {
	const renamed: PluginRowData[] = [];
	const original: PluginRowData[] = [];
	const all: PluginRowData[] = [];

	const installedManifests = Object.values(manifests);
	const hasInstalledManifests = installedManifests.length > 0;

	for (const manifest of installedManifests) {
		const originalName = getOriginalName(manifest.id, manifest.name);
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

	const uninstalled: PluginRowData[] = hasInstalledManifests
		? Object.entries(customNames)
			.filter(([id]) => !hasOwn(manifests, id))
			.map(([id, customName]) => ({
				id,
				originalName: id,
				customName,
				isUninstalled: true,
			}))
		: [];

	const multiplier = sortDirection === 'asc' ? 1 : -1;
	const sortRows = (rows: PluginRowData[]): void => {
		rows.sort((a, b) => {
			let cmp = 0;
			if (sortField === 'id') {
				cmp = compareNames(a.id, b.id);
			} else if (sortField === 'custom') {
				cmp = compareNames(a.customName ?? a.originalName, b.customName ?? b.originalName);
			} else {
				cmp = compareNames(a.originalName, b.originalName);
			}
			if (cmp === 0) {
				cmp = compareNames(a.id, b.id);
			}
			return cmp * multiplier;
		});
	};

	sortRows(renamed);
	sortRows(original);
	sortRows(all);
	sortRows(uninstalled);

	return { renamed, original, all, uninstalled };
}

export function getSearchTerms(query: string): string[] {
	return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function getSearchHaystack(row: PluginRowData, scope: SearchScope): string {
	switch (scope) {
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

export function filterPluginRows(
	rows: PluginRowData[],
	terms: string[],
	scope: SearchScope,
): PluginRowData[] {
	if (terms.length === 0) {
		return rows;
	}
	return rows.filter((row) => {
		const haystack = getSearchHaystack(row, scope);
		return terms.every((term) => haystack.includes(term));
	});
}

export function getSortButtonLabel(field: SortField, direction: SortDirection): string {
	const fieldLabel = field === 'original'
		? 'Original name'
		: field === 'custom'
			? 'Custom name'
			: 'Plugin ID';
	const dirLabel = direction === 'asc' ? 'ascending' : 'descending';
	return `Sort by ${fieldLabel} (${dirLabel})`;
}

export function getSearchPlaceholder(scope: SearchScope): string {
	switch (scope) {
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

export function getSearchScopeLabel(scope: SearchScope): string {
	switch (scope) {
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
