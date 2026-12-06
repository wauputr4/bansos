import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ request, platform }) => {
	const body = (await request.json().catch(() => null)) as {
		endpoint?: string;
		keys?: { p256dh?: string; auth?: string };
	} | null;

	if (!body?.endpoint || !body.keys?.p256dh || !body.keys?.auth) {
		error(400, 'Data langganan push tidak lengkap.');
	}

	if (platform?.env.DB) {
		try {
			await platform.env.DB.prepare(
				`INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT(endpoint) DO UPDATE SET
				   p256dh = excluded.p256dh,
				   auth = excluded.auth`
			)
				.bind(body.endpoint, body.keys.p256dh, body.keys.auth, new Date().toISOString())
				.run();
		} catch {
			// Migration may not be applied yet in local preview.
		}
	}

	return json({ ok: true });
};
