import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createSubmission } from '$lib/server/create-submission';

export const prerender = false;

export const POST: RequestHandler = async ({ request, locals, platform }) => {
	if (!locals.user) {
		error(401, 'Silakan login dengan GitHub untuk mengirim usulan.');
	}

	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) error(400, 'Payload tidak valid.');

	const title = String(body.title || '').trim();
	const provider = String(body.provider || '').trim();
	const description = String(body.description || '').trim();
	const ctaLink = String(body.ctaLink || '').trim();
	const source = String(body.source || '').trim();
	const benefits = Array.isArray(body.benefits)
		? body.benefits.map((s) => String(s).trim()).filter(Boolean)
		: String(body.benefits || '')
				.split('\n')
				.map((s) => s.trim())
				.filter(Boolean);
	const tags = Array.isArray(body.tags)
		? body.tags.map((s) => String(s).trim()).filter(Boolean)
		: String(body.tags || '')
				.split(',')
				.map((s) => s.trim())
				.filter(Boolean);

	if (!title || !provider || !description || !ctaLink || !source || benefits.length === 0 || tags.length === 0) {
		error(400, 'Semua field wajib harus diisi.');
	}

	const slug = title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 64);

	if (!platform?.env.DB) {
		return json({
			ok: true,
			localDemo: true,
			message: 'Usulan diterima (mode lokal tanpa D1).'
		});
	}

	const result = await createSubmission(
		platform.env.DB,
		locals.user.github_id,
		{
			id: slug,
			title,
			provider,
			description,
			ctaLink,
			source,
			benefits,
			tags,
			requirements: [],
			validity: { type: 'uncertain' },
			status: 'active'
		},
		platform.env
	);

	if (!result.ok) {
		const msg =
			result.reason === 'duplicate'
				? 'Slug bansos sudah ada atau sedang direview.'
				: 'Batas pengiriman usulan tercapai. Coba lagi nanti.';
		error(400, msg);
	}

	return json({ ok: true, id: result.id, message: 'Usulan berhasil dikirim untuk review admin!' });
};
