import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { getBlogPostBySlug } from '$lib/server/blog';
import { catalogItems } from '$lib/server/dynamic-catalog';

export const prerender = false;

export const load: PageServerLoad = async ({ params, platform }) => {
	const post = await getBlogPostBySlug(platform?.env.DB, params.slug);
	if (!post) {
		error(404, 'Artikel tidak ditemukan.');
	}

	const allBansos = await catalogItems(platform?.env.DB);
	const relatedBansos = post.relatedBansosIds
		.map((id) => allBansos.find((b) => b.id === id))
		.filter((b): b is NonNullable<typeof b> => Boolean(b));

	return { post, relatedBansos };
};
