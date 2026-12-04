import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { createSubmission, submissionSlugUnavailable } from './create-submission';
import type { DiscordConfig } from './discord';
import type { DynamicDb } from './dynamic-db';
import { takeRateLimit } from './moderation';
import { parseSubmission, SubmissionFieldError } from './submission';

const submissionInput = z.strictObject({
	id: z.string().min(1).max(90).describe('Slug kebab-case'),
	title: z.string().min(1).max(160),
	provider: z.string().min(1).max(100),
	description: z.string().min(1).max(1000),
	benefits: z.array(z.string().min(1).max(350)).min(1).max(20),
	requirements: z.array(z.string().min(1).max(350)).max(20).optional(),
	tags: z.array(z.string().min(1).max(40)).min(1).max(12),
	ctaLink: z.url().max(2000),
	source: z.url().max(2000).describe('Tautan sumber resmi'),
	promoCode: z.string().max(100).optional(),
	validityType: z.enum(['fixed', 'uncertain', 'forever']).optional(),
	validityDate: z.iso.date().optional(),
	validityDescription: z.string().max(300).optional(),
	status: z.enum(['active', 'upcoming']).optional()
});

function toolResult(data: Record<string, unknown>, isError = false) {
	return {
		structuredContent: data,
		content: [{ type: 'text' as const, text: JSON.stringify(data) }],
		isError
	};
}

export function createContributionMcp(
	db: DynamicDb,
	actorId: number,
	site: string,
	config: DiscordConfig
) {
	const server = new McpServer({ name: 'bansos.dev', version: '0.1.0' });
	async function handleSubmission(input: z.infer<typeof submissionInput>, submit: boolean) {
		try {
			await takeRateLimit(db, submit ? 'write' : 'mcp-validate', actorId, 30, 60);
		} catch {
			return toolResult({ message: 'Terlalu banyak permintaan. Coba lagi nanti.' }, true);
		}
		const form = new FormData();
		for (const [key, value] of Object.entries(input)) {
			if (value === undefined) continue;
			if (Array.isArray(value)) {
				if (key === 'tags' && value.some((item) => item.includes(','))) {
					return toolResult(
						{ field: 'tags', message: 'Setiap tag tidak boleh mengandung koma.' },
						true
					);
				}
				if (key !== 'tags' && value.some((item) => /[\r\n]/.test(item))) {
					return toolResult(
						{
							field: key,
							message: `${key === 'benefits' ? 'Benefit' : 'Syarat klaim'} tidak boleh mengandung baris baru dalam satu item.`
						},
						true
					);
				}
				form.set(key, value.join(key === 'tags' ? ',' : '\n'));
			} else {
				form.set(key, value);
			}
		}
		let payload;
		try {
			payload = parseSubmission(form);
		} catch (error) {
			if (error instanceof SubmissionFieldError)
				return toolResult({ field: error.field, message: error.message }, true);
			throw error;
		}
		if (!submit) {
			if (await submissionSlugUnavailable(db, payload.id))
				return toolResult({ field: 'id', message: 'Slug sudah dipakai atau diajukan.' }, true);
			return toolResult({ valid: true, submission: payload });
		}
		const result = await createSubmission(db, actorId, payload, config, true);
		if (!result.ok) {
			return result.reason === 'duplicate'
				? toolResult({ field: 'id', message: 'Slug sudah dipakai atau diajukan.' }, true)
				: toolResult({ message: 'Maksimal tiga usulan menunggu review.' }, true);
		}
		return toolResult({
			submissionId: result.id,
			status: result.state,
			dashboardUrl: new URL('/dashboard/', site).href
		});
	}

	server.registerTool(
		'validate_submission',
		{
			description: 'Periksa usulan dan tampilkan ringkasan untuk pengguna.',
			inputSchema: submissionInput,
			annotations: { readOnlyHint: true }
		},
		(input) => handleSubmission(input, false)
	);
	server.registerTool(
		'submit_for_review',
		{
			description: 'Kirim usulan ke antrean admin setelah pengguna menyetujui isi usulan.',
			inputSchema: submissionInput,
			annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: false }
		},
		(input) => handleSubmission(input, true)
	);
	return server;
}
