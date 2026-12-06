import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { dev } from '$app/environment';
import fs from 'node:fs/promises';
import path from 'node:path';

export const prerender = false;

const ALLOWED_TYPES: Record<string, string> = {
	'image/webp': 'webp',
	'image/png': 'png',
	'image/jpeg': 'jpg',
	'image/gif': 'gif'
};
const MAX_BYTES = 2 * 1024 * 1024; // 2MB

type R2BucketLike = {
	put: (
		key: string,
		value: ArrayBuffer,
		options?: { httpMetadata?: { contentType?: string } }
	) => Promise<unknown>;
};

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	if (!dev && !locals.user) {
		error(401, 'Silakan login terlebih dahulu untuk mengunggah thumbnail.');
	}

	const formData = await request.formData();
	const file = formData.get('file');
	if (!(file instanceof File)) {
		error(400, 'File gambar tidak ditemukan.');
	}

	const ext = ALLOWED_TYPES[file.type];
	if (!ext) {
		error(400, 'Format gambar harus WEBP, PNG, JPG, atau GIF.');
	}
	if (file.size > MAX_BYTES) {
		error(400, 'Ukuran gambar maksimal 2 MB.');
	}

	const key = `thumbnails/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
	const buffer = await file.arrayBuffer();

	const bucket = (platform?.env as { MEDIA_BUCKET?: R2BucketLike } | undefined)?.MEDIA_BUCKET;
	if (bucket) {
		await bucket.put(key, buffer, { httpMetadata: { contentType: file.type } });
		return json({ url: `/api/media/${key}`, key });
	}

	if (dev) {
		const outPath = path.join(process.cwd(), 'static', 'uploads', key);
		await fs.mkdir(path.dirname(outPath), { recursive: true });
		await fs.writeFile(outPath, new Uint8Array(buffer));
		return json({ url: `/uploads/${key}`, key });
	}

	error(503, 'Storage R2 (MEDIA_BUCKET) belum dikonfigurasi.');
};
