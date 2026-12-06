import { addMessages, init, locale } from 'svelte-i18n';
import { browser } from '$app/environment';
import { writable } from 'svelte/store';

export const ALL_LANGUAGES = [
	{ code: 'en', name: 'English' },
	{ code: 'id', name: 'Indonesia' },
	{ code: 'zh', name: '简体中文', hoverName: 'Simplified Chinese' },
	{ code: 'ja', name: '日本語', hoverName: 'Japanese' },
	{ code: 'ko', name: '한국어', hoverName: 'Korean' },
	{ code: 'es', name: 'Español' },
	{ code: 'fr', name: 'Français' },
	{ code: 'de', name: 'Deutsch' },
	{ code: 'ru', name: 'Русский', hoverName: 'Russian' },
	{ code: 'ar', name: 'العربية', hoverName: 'Arabic' },
	{ code: 'hi', name: 'हिन्दी', hoverName: 'Hindi' },
	{ code: 'pt', name: 'Português' }
] as const;

export type SupportedLocale = (typeof ALL_LANGUAGES)[number]['code'];

const i18nFiles = import.meta.glob('./*.json', { eager: true });
export const availableCodes = Object.keys(i18nFiles).map(
	(path) => path.split('/').pop()?.replace('.json', '') || ''
) as SupportedLocale[];

// Re-export t for convenience
export { t } from 'svelte-i18n';

// Persistent locale store
export const currentLocale = writable<SupportedLocale>('id');

availableCodes.forEach((code) => {
	const mod = i18nFiles[`./${code}.json`] as { default?: Parameters<typeof addMessages>[1] };
	addMessages(code, (mod.default || mod) as Parameters<typeof addMessages>[1]);
});

export function isValidLocale(loc: string | null | undefined): loc is SupportedLocale {
	return loc != null && availableCodes.includes(loc as SupportedLocale);
}

function getInitialLocale(serverDefault: SupportedLocale = 'id'): SupportedLocale {
	if (!browser) return serverDefault;
	const stored = localStorage.getItem('bansos-locale');
	if (isValidLocale(stored)) return stored;
	return serverDefault;
}

export function applyDefaultLocale(serverDefault: string | null | undefined) {
	if (!isValidLocale(serverDefault)) return;
	if (browser) {
		const stored = localStorage.getItem('bansos-locale');
		if (isValidLocale(stored)) return;
	}
	locale.set(serverDefault);
	currentLocale.set(serverDefault);
}

init({
	fallbackLocale: 'en',
	initialLocale: getInitialLocale('id')
});

// Persist locale changes (only when explicitly switched by user)
if (browser) {
	locale.subscribe(($locale) => {
		if (isValidLocale($locale)) {
			currentLocale.set($locale);
		}
	});
}

export function switchLocale(newLocale: SupportedLocale) {
	if (isValidLocale(newLocale)) {
		if (browser) {
			localStorage.setItem('bansos-locale', newLocale);
		}
		locale.set(newLocale);
	}
}
