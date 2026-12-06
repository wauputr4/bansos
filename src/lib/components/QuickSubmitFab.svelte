<script lang="ts">
	import { browser } from '$app/environment';
	import { page } from '$app/stores';

	const DRAFT_KEY = 'bansos_quick_submit_draft';
	const viewer = $derived($page.data.viewer);
	const loginHref = $derived(
		$page.data.demoMode
			? '/auth/demo?as=user'
			: `/auth/github?next=${encodeURIComponent(`${$page.url.pathname}?quickSubmit=1`)}`
	);

	let open = $state(false);
	let title = $state('');
	let provider = $state('');
	let description = $state('');
	let ctaLink = $state('');
	let source = $state('');
	let benefits = $state('');
	let tags = $state('');
	let submitting = $state(false);
	let feedback = $state('');
	let feedbackType = $state<'ok' | 'err' | ''>('');

	function loadDraft() {
		if (!browser) return;
		try {
			const raw = localStorage.getItem(DRAFT_KEY);
			if (!raw) return;
			const d = JSON.parse(raw);
			title = d.title || '';
			provider = d.provider || '';
			description = d.description || '';
			ctaLink = d.ctaLink || '';
			source = d.source || '';
			benefits = d.benefits || '';
			tags = d.tags || '';
		} catch {
			/* ignore */
		}
	}

	function saveDraft() {
		if (!browser) return;
		localStorage.setItem(
			DRAFT_KEY,
			JSON.stringify({ title, provider, description, ctaLink, source, benefits, tags })
		);
	}

	$effect(() => {
		if (!browser) return;
		if ($page.url.searchParams.get('quickSubmit') === '1') {
			loadDraft();
			open = true;
		}
	});

	function openModal() {
		loadDraft();
		feedback = '';
		feedbackType = '';
		open = true;
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault();
		saveDraft();

		if (!viewer) {
			feedbackType = 'ok';
			feedback = 'Draft tersimpan! Mengarahkan ke login GitHub...';
			window.location.href = loginHref;
			return;
		}

		submitting = true;
		feedback = '';
		try {
			const res = await fetch('/api/quick-submit', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ title, provider, description, ctaLink, source, benefits, tags })
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || 'Gagal mengirim usulan.');
			localStorage.removeItem(DRAFT_KEY);
			title = provider = description = ctaLink = source = benefits = tags = '';
			feedbackType = 'ok';
			feedback = data.message || 'Usulan berhasil dikirim untuk review admin!';
		} catch (err) {
			feedbackType = 'err';
			feedback = err instanceof Error ? err.message : 'Gagal mengirim usulan.';
		} finally {
			submitting = false;
		}
	}
</script>

<button
	type="button"
	class="quick-submit-fab"
	onclick={openModal}
	aria-label="Quick Submit Bansos"
	title="Kirim Info Bansos Cepat"
>
	<i class="fa-solid fa-plus"></i>
</button>

{#if open}
	<div
		class="qs-backdrop"
		role="dialog"
		aria-modal="true"
		aria-label="Quick Submit Bansos"
		tabindex="-1"
		onclick={(e) => {
			if (e.target === e.currentTarget) open = false;
		}}
		onkeydown={(e) => {
			if (e.key === 'Escape') open = false;
		}}
	>
		<div class="glass-card qs-modal">
			<div class="qs-header">
				<h2><i class="fa-solid fa-bolt text-emerald"></i> Quick Submit Bansos</h2>
				<button type="button" class="qs-close" onclick={() => (open = false)} aria-label="Tutup">
					<i class="fa-solid fa-xmark"></i>
				</button>
			</div>
			<p class="qs-subtitle">
				Isi field wajib saja. {!viewer
					? 'Draft akan otomatis disimpan lalu diarahkan ke login GitHub saat kamu klik kirim.'
					: 'Usulan langsung masuk antrean review admin.'}
			</p>

			{#if feedback}
				<div class="qs-feedback" class:is-ok={feedbackType === 'ok'} class:is-err={feedbackType === 'err'}>
					{feedback}
				</div>
			{/if}

			<form onsubmit={handleSubmit} class="qs-form">
				<label>
					<span>Judul Program *</span>
					<input type="text" required bind:value={title} placeholder="Mis. Kredit Cloud Gratis $100" />
				</label>
				<label>
					<span>Provider *</span>
					<input type="text" required bind:value={provider} placeholder="Mis. DigitalOcean / Cloudflare" />
				</label>
				<label>
					<span>Deskripsi Singkat *</span>
					<textarea rows="2" required bind:value={description} placeholder="Jelaskan singkat promo/kreditnya..."></textarea>
				</label>
				<label>
					<span>Link Klaim (CTA) *</span>
					<input type="url" required bind:value={ctaLink} placeholder="https://..." />
				</label>
				<label>
					<span>Link Sumber Resmi *</span>
					<input type="url" required bind:value={source} placeholder="https://..." />
				</label>
				<label>
					<span>Benefit Utama (1 per baris) *</span>
					<textarea rows="2" required bind:value={benefits} placeholder="Kredit $100 untuk 60 hari"></textarea>
				</label>
				<label>
					<span>Tag (pisahkan koma) *</span>
					<input type="text" required bind:value={tags} placeholder="AI Credits, Cloud, No Credit Card" />
				</label>

				<button type="submit" class="btn-primary qs-submit" disabled={submitting}>
					{#if submitting}
						Mengirim...
					{:else if !viewer}
						<i class="fa-brands fa-github"></i> Simpan &amp; Masuk untuk Kirim
					{:else}
						<i class="fa-solid fa-paper-plane"></i> Kirim untuk Review
					{/if}
				</button>
			</form>
		</div>
	</div>
{/if}

<style>
	.quick-submit-fab {
		position: fixed;
		right: 1.5rem;
		bottom: 1.5rem;
		z-index: 60;
		width: 3.35rem;
		height: 3.35rem;
		border-radius: 999px;
		border: none;
		background: var(--color-accent);
		color: #fff;
		font-size: 1.35rem;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		box-shadow: 0 10px 28px -6px rgba(16, 185, 129, 0.55);
		transition: transform 0.2s ease, box-shadow 0.2s ease;
	}
	.quick-submit-fab:hover {
		transform: scale(1.07);
		box-shadow: 0 14px 32px -6px rgba(16, 185, 129, 0.7);
	}
	.qs-backdrop {
		position: fixed;
		inset: 0;
		z-index: 90;
		background: rgba(0, 0, 0, 0.55);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 1rem;
	}
	.qs-modal {
		width: 100%;
		max-width: 30rem;
		max-height: 90vh;
		overflow-y: auto;
		padding: 1.4rem;
		display: flex;
		flex-direction: column;
		gap: 0.85rem;
	}
	.qs-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.qs-header h2 {
		font-size: 1.15rem;
		margin: 0;
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.qs-close {
		background: transparent;
		border: none;
		color: var(--text-muted);
		font-size: 1.15rem;
		cursor: pointer;
	}
	.qs-subtitle {
		margin: 0;
		font-size: 0.85rem;
		color: var(--text-secondary);
	}
	.qs-feedback {
		padding: 0.65rem 0.85rem;
		border-radius: 0.6rem;
		font-size: 0.85rem;
		font-weight: 600;
	}
	.qs-feedback.is-ok {
		background: rgba(16, 185, 129, 0.14);
		color: var(--color-accent);
	}
	.qs-feedback.is-err {
		background: rgba(239, 68, 68, 0.14);
		color: #dc2626;
	}
	.qs-form {
		display: flex;
		flex-direction: column;
		gap: 0.7rem;
	}
	.qs-form label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.83rem;
		font-weight: 600;
	}
	.qs-form input,
	.qs-form textarea {
		padding: 0.55rem 0.75rem;
		border-radius: 0.55rem;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
		color: var(--text-primary);
		font: inherit;
	}
	.qs-submit {
		margin-top: 0.35rem;
		justify-content: center;
		gap: 0.45rem;
		padding: 0.75rem 1rem;
		font-weight: 700;
	}
</style>
