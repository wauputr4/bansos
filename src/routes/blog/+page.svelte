<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageData, ActionData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let showComposer = $state(false);
	let thumbnailUrl = $state('');
	let uploading = $state(false);
	let uploadError = $state('');

	async function handleThumbnailUpload(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		uploading = true;
		uploadError = '';
		try {
			const fd = new FormData();
			fd.append('file', file);
			const res = await fetch('/api/upload', { method: 'POST', body: fd });
			const json = await res.json();
			if (!res.ok) throw new Error(json.message || 'Gagal upload thumbnail');
			thumbnailUrl = json.url;
		} catch (err) {
			uploadError = err instanceof Error ? err.message : 'Gagal upload thumbnail';
		} finally {
			uploading = false;
		}
	}
</script>

<svelte:head>
	<title>Blog & Tutorial Developer - bansos.dev</title>
	<meta
		name="description"
		content="Tutorial, panduan klaim AI credits, cloud gratis, hosting, dan tips hemat budget untuk developer Indonesia."
	/>
</svelte:head>

<main class="page-wrapper container">
	<header class="blog-header">
		<div>
			<span class="kicker">BLOG &amp; TUTORIAL</span>
			<h1 class="text-gradient">Panduan &amp; Artikel Developer</h1>
			<p class="subtitle">
				Tutorial praktis, trik klaim kredit gratis, dan rekomendasi stack hemat untuk developer Indonesia.
			</p>
		</div>
		{#if data.canWrite}
			<button type="button" class="btn-primary" onclick={() => (showComposer = !showComposer)}>
				<i class="fa-solid fa-pen-nib"></i>
				{showComposer ? 'Tutup Editor' : 'Tulis Artikel'}
			</button>
		{/if}
	</header>

	{#if form?.error}
		<div class="alert-error">{form.error}</div>
	{/if}
	{#if form?.success}
		<div class="alert-success">
			Artikel berhasil diterbitkan!
			<a href={resolve(`/blog/${form.slug}`)}>Lihat artikel →</a>
		</div>
	{/if}

	{#if showComposer && data.canWrite}
		<form method="POST" action="?/create" class="glass-card composer-card">
			<h2>Tulis Artikel Baru</h2>
			<div class="field">
				<label for="blog-title">Judul Artikel *</label>
				<input id="blog-title" name="title" type="text" required placeholder="Mis. Cara Klaim Kredit AI Gratis 2026" />
			</div>
			<div class="field">
				<label for="blog-excerpt">Ringkasan Singkat (SEO Description) *</label>
				<input id="blog-excerpt" name="excerpt" type="text" required placeholder="1-2 kalimat ringkas tentang artikel ini..." />
			</div>
			<div class="field">
				<label for="blog-thumb-file">Upload Thumbnail (WEBP/PNG/JPG, maks 2MB)</label>
				<input id="blog-thumb-file" type="file" accept="image/webp,image/png,image/jpeg,image/gif" onchange={handleThumbnailUpload} />
				<input type="hidden" name="thumbnailUrl" value={thumbnailUrl} />
				{#if uploading}<small>Mengunggah thumbnail...</small>{/if}
				{#if uploadError}<small class="err-text">{uploadError}</small>{/if}
				{#if thumbnailUrl}
					<img src={thumbnailUrl} alt="Preview thumbnail" class="thumb-preview" />
				{/if}
			</div>
			<div class="field">
				<label for="blog-related">Slug Bansos Terkait (pisahkan dengan koma)</label>
				<input id="blog-related" name="relatedBansosIds" type="text" placeholder="jagoanhosting-promo-exclusive, digitalplat-free-subdomain" />
			</div>
			<div class="field">
				<label for="blog-content">Konten Artikel (Markdown sederhana: ## Heading, paragraf, list) *</label>
				<textarea id="blog-content" name="content" rows="8" required placeholder="## Langkah 1..."></textarea>
			</div>
			<button type="submit" class="btn-primary">Terbitkan Artikel</button>
		</form>
	{/if}

	<section class="blog-grid">
		{#each data.posts as post (post.slug)}
			<a href={resolve(`/blog/${post.slug}`)} class="glass-card blog-card">
				{#if post.thumbnailUrl}
					<div class="card-thumb">
						<img src={post.thumbnailUrl} alt={post.title} loading="lazy" />
					</div>
				{/if}
				<div class="card-body">
					<span class="post-meta">{post.publishedAt} · {post.authorName}</span>
					<h2>{post.title}</h2>
					<p>{post.excerpt}</p>
					<span class="read-more">Baca selengkapnya <i class="fa-solid fa-arrow-right"></i></span>
				</div>
			</a>
		{/each}
	</section>
</main>

<style>
	.page-wrapper {
		padding-block: 3rem 5rem;
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}
	.blog-header {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: flex-end;
		gap: 1rem;
	}
	.kicker {
		font-size: 0.78rem;
		font-weight: 800;
		letter-spacing: 0.08em;
		color: var(--color-accent);
	}
	.blog-header h1 {
		font-size: clamp(1.75rem, 3vw, 2.5rem);
		margin: 0.25rem 0 0.5rem;
	}
	.subtitle {
		color: var(--text-secondary);
		max-width: 40rem;
	}
	.composer-card {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding: 1.5rem;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.field label {
		font-weight: 600;
		font-size: 0.9rem;
	}
	.field input[type='text'],
	.field textarea {
		padding: 0.65rem 0.85rem;
		border-radius: 0.6rem;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
		color: var(--text-primary);
		font: inherit;
	}
	.thumb-preview {
		max-width: 240px;
		border-radius: 0.5rem;
		margin-top: 0.5rem;
		border: 1px solid var(--border-color);
	}
	.err-text {
		color: #ef4444;
	}
	.alert-error,
	.alert-success {
		padding: 0.85rem 1rem;
		border-radius: 0.75rem;
		font-weight: 600;
	}
	.alert-error {
		background: rgba(239, 68, 68, 0.12);
		color: #dc2626;
	}
	.alert-success {
		background: rgba(16, 185, 129, 0.12);
		color: var(--color-accent);
	}
	.blog-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: 1.5rem;
	}
	.blog-card {
		text-decoration: none;
		color: inherit;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		padding: 0;
		transition: transform 0.2s ease;
	}
	.blog-card:hover {
		transform: translateY(-3px);
	}
	.card-thumb {
		aspect-ratio: 16 / 9;
		overflow: hidden;
		background: var(--bg-surface);
	}
	.card-thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.card-body {
		padding: 1.25rem;
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		flex: 1;
	}
	.post-meta {
		font-size: 0.8rem;
		color: var(--text-muted);
	}
	.card-body h2 {
		font-size: 1.15rem;
		line-height: 1.35;
		margin: 0;
	}
	.card-body p {
		color: var(--text-secondary);
		font-size: 0.92rem;
		margin: 0;
		flex: 1;
	}
	.read-more {
		color: var(--color-accent);
		font-weight: 700;
		font-size: 0.88rem;
		margin-top: 0.5rem;
	}
</style>
