import { Menu } from 'obsidian';
import type { SearchScope, SortDirection, SortField } from './table-data';

export function openSortMenu(
	event: MouseEvent,
	currentField: SortField,
	currentDirection: SortDirection,
	onSelectField: (field: SortField) => void,
	onSelectDirection: (direction: SortDirection) => void,
): void {
	const menu = new Menu();

	const addFieldItem = (field: SortField, title: string): void => {
		menu.addItem((item) => {
			item.setTitle(title)
				.setChecked(currentField === field)
				.onClick(() => onSelectField(field));
		});
	};

	addFieldItem('original', 'Original name');
	addFieldItem('custom', 'Custom name');
	addFieldItem('id', 'Plugin ID');

	menu.addSeparator();

	menu.addItem((item) => {
		item.setTitle('Ascending')
			.setChecked(currentDirection === 'asc')
			.onClick(() => onSelectDirection('asc'));
	});

	menu.addItem((item) => {
		item.setTitle('Descending')
			.setChecked(currentDirection === 'desc')
			.onClick(() => onSelectDirection('desc'));
	});

	menu.showAtMouseEvent(event);
}

export function openSearchScopeMenu(
	event: MouseEvent,
	currentScope: SearchScope,
	onSelectScope: (scope: SearchScope) => void,
): void {
	const menu = new Menu();

	const addScopeItem = (scope: SearchScope, title: string): void => {
		menu.addItem((item) => {
			item.setTitle(title)
				.setChecked(currentScope === scope)
				.onClick(() => onSelectScope(scope));
		});
	};

	addScopeItem('all', 'All fields');
	addScopeItem('original', 'Original name');
	addScopeItem('custom', 'Custom name');
	addScopeItem('id', 'Plugin ID');

	menu.showAtMouseEvent(event);
}
