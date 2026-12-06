import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const prerender = false;

type R2ObjectLike = {
	body: ReadableStream;
	httpMetadata?: { contentType?: string };
};

type R2BucketLike = {
	get: (key: string) => Promise<R2ObjectLike | null>;
};

export const GET: RequestHandler = async ({ params, platform }) => {
	const key = params.key;
	if (!key || key.includes('..')) {
		error(400, 'Key tidak valid.');
	}

	const bucket = (platform?.env as { MEDIA_BUCKET?: R2BucketLike } | undefined)?.MEDIA_BUCKET;
	if (!bucket) {
		error(404, 'Media tidak ditemukan.');
	}

	const obj = await bucket.get(key);
	if (!obj) {
		error(404, 'Media tidak ditemukan.');
	}

	return new Response(obj.body, {
		headers: {
			'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
			'Cache-Control': 'public, max-age=31536000, immutable'
		}
	});
};
