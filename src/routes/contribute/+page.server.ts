import { error, fail, redirect } from '@sveltejs/kit';
import { createSubmission } from '$lib/server/create-submission';
import { requireDb } from '$lib/server/dynamic-db';
import { parseSubmission, readSubmissionForm } from '$lib/server/submission';
import { env } from '$env/dynamic/private';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent, platform }) => {
	const { demoMode } = await parent();
	const platformEnv = platform?.env as Record<string, string | undefined> | undefined;
	return {
		mcpUrl: demoMode
			? 'http://127.0.0.1:5199/mcp'
			: platformEnv?.BANSOS_MCP_URL || env.BANSOS_MCP_URL || 'https://mcp.bansos.dev/mcp'
	};
};

export const actions: Actions = {
	create: async ({ locals, platform, request }) => {
		if (!locals.user) redirect(303, '/auth/github?next=contribute');
		if (locals.user.banned_at) error(403, 'Akun ini tidak dapat mengirim usulan.');
		const db = requireDb(platform);
		let values: Record<string, string> = {};
		try {
			const input = await readSubmissionForm(request);
			const fields = [
				'id',
				'title',
				'provider',
				'description',
				'benefits',
				'requirements',
				'tags',
				'ctaLink',
				'source',
				'promoCode',
				'validityType',
				'validityDate',
				'validityDescription',
				'status'
			];
			values = Object.fromEntries(fields.map((key) => [key, String(input.get(key) || '')]));
			const payload = parseSubmission(input);
			const result = await createSubmission(db, locals.user.github_id, payload, {
				...platform?.env,
				...env
			});
			if (!result.ok) {
				if (result.reason === 'duplicate')
					return fail(400, { message: 'Slug sudah dipakai atau diajukan.', values });
				return fail(429, { message: 'Maksimal tiga usulan menunggu review.', values });
			}
		} catch {
			return fail(400, {
				message: 'Periksa isian form, ukuran maksimal 32 KB, dan pastikan slug belum diajukan.',
				values
			});
		}
		redirect(303, '/dashboard/?submitted=1');
	}
};
