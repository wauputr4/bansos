import { fail } from '@sveltejs/kit';
import { dev } from '$app/environment';
import type { Actions, PageServerLoad } from './$types';
import { listBlogPosts, saveBlogPost } from '$lib/server/blog';

export const prerender = false;

export const load: PageServerLoad = async ({ locals, platform }) => {
	const posts = await listBlogPosts(platform?.env.DB);
	return {
		posts,
		canWrite: dev || (!!locals.user && !locals.user.banned_at)
	};
};

export const actions: Actions = {
	create: async ({ request, locals, platform }) => {
		if (!dev && (!locals.user || locals.user.banned_at)) {
			return fail(401, { error: 'Silakan login terlebih dahulu untuk menerbitkan artikel.' });
		}
		const form = await request.formData();
		const title = String(form.get('title') || '').trim();
		const excerpt = String(form.get('excerpt') || '').trim();
		const content = String(form.get('content') || '').trim();
		const thumbnailUrl = String(form.get('thumbnailUrl') || '').trim();
		const relatedRaw = String(form.get('relatedBansosIds') || '').trim();

		if (!title || !excerpt || !content) {
			return fail(400, { error: 'Judul, ringkasan, dan konten wajib diisi.' });
		}

		const slug =
			String(form.get('slug') || '')
				.trim()
				.toLowerCase()
				.replace(/[^a-z0-9-]+/g, '-')
				.replace(/^-+|-+$/g, '') ||
			title
				.toLowerCase()
				.replace(/[^a-z0-9]+/g, '-')
				.replace(/^-+|-+$/g, '');

		const relatedBansosIds = relatedRaw
			? relatedRaw
					.split(',')
					.map((s) => s.trim())
					.filter(Boolean)
			: [];

		const saved = await saveBlogPost(platform?.env.DB, {
			slug,
			title,
			excerpt,
			content,
			thumbnailUrl: thumbnailUrl || null,
			relatedBansosIds,
			authorName: locals.user?.display_name || locals.user?.login || 'Tim bansos.dev',
			status: 'published',
			publishedAt: new Date().toISOString().slice(0, 10)
		});

		if (!saved.ok) {
			return fail(409, { error: 'Slug artikel sudah digunakan. Silakan gunakan judul lain.' });
		}

		return { success: true, slug };
	}
};
