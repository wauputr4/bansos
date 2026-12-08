import type { LayoutServerLoad } from './$types';
import { env } from '$env/dynamic/private';

export const load: LayoutServerLoad = ({ locals, platform, request, url }) => {
	const cfCountry = (
		request.headers.get('cf-ipcountry') ||
		(platform as { cf?: { country?: string } } | undefined)?.cf?.country ||
		''
	)
		.trim()
		.toUpperCase();
	// Default to Indonesian for Indonesia visitors (and local dev without CF header); English for international visitors.
	const defaultLocale = !cfCountry || cfCountry === 'ID' ? 'id' : 'en';

	return {
		viewer: locals.user,
		accountMode: !!platform?.env.DB,
		staging: (env.BANSOS_ENV || platform?.env.BANSOS_ENV) === 'staging',
		demoMode:
			['localhost', '127.0.0.1'].includes(url.hostname) &&
			(env.BANSOS_LOCAL_DEMO ?? platform?.env.BANSOS_LOCAL_DEMO) === '1',
		defaultLocale
	};
};
