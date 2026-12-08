import { error, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { catalogItem } from '$lib/server/dynamic-catalog';

export const prerender = false;

export const GET: RequestHandler = async ({ params, platform }) => {
	const item = await catalogItem(platform?.env.DB, params.id);
	if (!item || !item.ctaLink) {
		error(404, 'Bansos tidak ditemukan.');
	}

	let targetUrl: URL;
	try {
		targetUrl = new URL(item.ctaLink);
	} catch {
		error(400, 'Tautan klaim tidak valid.');
	}

	if (!['http:', 'https:'].includes(targetUrl.protocol)) {
		error(400, 'Protokol tautan tidak didukung.');
	}

	if (platform?.env.DB) {
		try {
			await platform.env.DB.prepare(
				`INSERT INTO listing_clicks (listing_id, clicks, last_clicked_at)
				 VALUES (?, 1, ?)
				 ON CONFLICT(listing_id) DO UPDATE SET
				   clicks = clicks + 1,
				   last_clicked_at = excluded.last_clicked_at`
			)
				.bind(item.id, new Date().toISOString())
				.run();
		} catch {
			// Do not block redirect if migration has not been applied yet.
		}
	}

	redirect(302, targetUrl.toString());
};
