import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

function isValidHttpsEndpoint(raw: string): boolean {
	if (!raw || raw.length > 2048) return false;
	try {
		const parsed = new URL(raw);
		return parsed.protocol === 'https:';
	} catch {
		return false;
	}
}

function isValidBase64Url(raw: string, minLen: number, maxLen: number): boolean {
	return raw.length >= minLen && raw.length <= maxLen && /^[A-Za-z0-9_-]+={0,2}$/.test(raw);
}

export const POST: RequestHandler = async ({ request, platform }) => {
	const db = platform?.env.DB;
	if (!db) {
		return json({ ok: false, error: 'Layanan penyimpanan push belum aktif.' }, { status: 503 });
	}

	const body = (await request.json().catch(() => null)) as {
		endpoint?: string;
		keys?: { p256dh?: string; auth?: string };
	} | null;

	const endpoint = body?.endpoint?.trim() || '';
	const p256dh = body?.keys?.p256dh?.trim() || '';
	const auth = body?.keys?.auth?.trim() || '';

	if (
		!isValidHttpsEndpoint(endpoint) ||
		!isValidBase64Url(p256dh, 40, 200) ||
		!isValidBase64Url(auth, 16, 64)
	) {
		return json({ ok: false, error: 'Data langganan push tidak valid.' }, { status: 400 });
	}

	try {
		await db
			.prepare(
				`INSERT INTO push_subscriptions (endpoint, p256dh, auth, created_at)
				 VALUES (?, ?, ?, ?)
				 ON CONFLICT(endpoint) DO UPDATE SET
				   p256dh = excluded.p256dh,
				   auth = excluded.auth`
			)
			.bind(endpoint, p256dh, auth, new Date().toISOString())
			.run();
	} catch {
		return json({ ok: false, error: 'Gagal menyimpan langganan push.' }, { status: 500 });
	}

	return json({ ok: true });
};
