import catalogIndex from '../data/bansos/index.json';
import type { DiscordConfig } from './discord';
import type { DynamicDb } from './dynamic-db';
import { mutateReview } from './review-notifications';
import type { SubmissionPayload } from './submission';

const repoSlugs = new Set(catalogIndex.items.map(({ id }) => id));

export async function submissionSlugUnavailable(db: DynamicDb, slug: string) {
	if (repoSlugs.has(slug)) return true;
	return !!(await db
		.prepare(
			`SELECT id FROM catalog_items WHERE id = ?
			UNION ALL
			SELECT id FROM submissions WHERE json_extract(payload, '$.id') = ?
			AND state IN ('pending', 'needs_changes', 'published') AND withdrawn_at IS NULL LIMIT 1`
		)
		.bind(slug, slug)
		.first());
}

export async function createSubmission(
	db: DynamicDb,
	actorId: number,
	payload: SubmissionPayload,
	config: DiscordConfig,
	replay = false
) {
	const serialized = JSON.stringify(payload);
	async function existingSubmission() {
		return db
			.prepare(
				`SELECT id, state FROM submissions WHERE github_id = ? AND payload = ?
				AND state IN ('pending', 'needs_changes', 'published') AND withdrawn_at IS NULL
				ORDER BY id DESC LIMIT 1`
			)
			.bind(actorId, serialized)
			.first<{ id: number; state: 'pending' | 'needs_changes' | 'published' }>();
	}

	const prior = replay ? await existingSubmission() : null;
	if (prior) return { ok: true, ...prior } as const;
	if (await submissionSlugUnavailable(db, payload.id)) {
		const concurrent = replay ? await existingSubmission() : null;
		if (concurrent) return { ok: true, ...concurrent } as const;
		return { ok: false, reason: 'duplicate' } as const;
	}

	const created = await mutateReview(
		db,
		db
			.prepare(
				`INSERT INTO submissions (github_id, payload, state)
				SELECT ?, ?, 'pending'
				WHERE EXISTS (SELECT 1 FROM users WHERE github_id = ? AND banned_at IS NULL)
				AND (SELECT COUNT(*) FROM submissions WHERE github_id = ?
				AND state IN ('pending', 'needs_changes') AND withdrawn_at IS NULL) < 3
				AND NOT EXISTS (SELECT 1 FROM catalog_items WHERE id = ?)
				AND NOT EXISTS (SELECT 1 FROM submissions WHERE json_extract(payload, '$.id') = ?
				AND state IN ('pending', 'needs_changes', 'published') AND withdrawn_at IS NULL)
				ON CONFLICT DO NOTHING`
			)
			.bind(actorId, serialized, actorId, actorId, payload.id, payload.id),
		actorId,
		'submit',
		payload.id,
		payload.id,
		config
	);
	if (created && created.meta?.last_row_id)
		return { ok: true, id: created.meta.last_row_id, state: 'pending' } as const;
	const row = created || replay ? await existingSubmission() : null;
	if (row) return { ok: true, ...row } as const;
	if (created) throw new Error('Usulan tersimpan tetapi ID tidak tersedia.');
	if (await submissionSlugUnavailable(db, payload.id))
		return { ok: false, reason: 'duplicate' } as const;
	return { ok: false, reason: 'limit' } as const;
}
