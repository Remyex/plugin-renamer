import { DEFAULT_SETTINGS, type RenamerSettings } from './types';

const nameCollator = new Intl.Collator(undefined, {
	numeric: true,
	sensitivity: 'base',
});

export function compareNames(a: string, b: string): number {
	return nameCollator.compare(a, b);
}

export function hasOwn(obj: object, key: string): boolean {
	return Object.prototype.hasOwnProperty.call(obj, key);
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeCustomNames(value: unknown): Record<string, string> {
	const result: Record<string, string> = {};
	if (!isPlainObject(value)) {
		return result;
	}

	for (const [id, name] of Object.entries(value)) {
		if (id === '__proto__' || id === 'constructor' || id === 'prototype') {
			continue;
		}
		if (typeof name === 'string') {
			const trimmed = name.trim();
			if (trimmed !== '') {
				result[id] = trimmed;
			}
		}
	}

	return result;
}

export function parseSettings(raw: unknown): RenamerSettings {
	if (!isPlainObject(raw)) {
		return { customNames: { ...DEFAULT_SETTINGS.customNames } };
	}

	return {
		customNames: sanitizeCustomNames(raw.customNames),
	};
}
