import { getContext } from 'svelte';
import { readable, type Readable } from 'svelte/store';
import { createThemeService } from '@nostyle/svelte/services';

export const themeContextKey = Symbol('authforest.theme');
export type ThemeService = ReturnType<typeof createThemeService>;
export type ThemeState = ReturnType<ThemeService['getState']>;

export interface AuthForestTheme {
	service: ThemeService;
	state: Readable<ThemeState>;
	destroy: () => void;
}

export function createAuthForestTheme(): AuthForestTheme {
	const service = createThemeService({ storageKey: 'authforest-theme' });
	const state = readable(service.getState(), (set) => service.subscribe(set));
	return { service, state, destroy: service.destroy };
}

export function getThemeService(): AuthForestTheme {
	const theme = getContext<AuthForestTheme | undefined>(themeContextKey);
	if (!theme) {
		throw new Error('Theme service is not available in this component tree.');
	}
	return theme;
}
