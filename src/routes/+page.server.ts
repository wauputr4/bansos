import { catalogItems } from '$lib/server/dynamic-catalog';
import { listBlogPosts } from '$lib/server/blog';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ platform }) => ({
	items: await catalogItems(platform?.env.DB),
	latestBlogs: (await listBlogPosts(platform?.env.DB)).slice(0, 3)
});
