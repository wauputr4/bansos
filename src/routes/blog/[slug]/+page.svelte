<script lang="ts">
	import { resolve } from '$app/paths';
	import BansosCard from '$lib/components/BansosCard.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	const post = $derived(data.post);

	const blocks = $derived(
		post.content
			.split(/\n\n+/)
			.map((b) => b.trim())
			.filter(Boolean)
	);

	const articleSchema = $derived(
		JSON.stringify({
			'@context': 'https://schema.org',
			'@type': 'Article',
			headline: post.title,
			description: post.excerpt,
			image: post.thumbnailUrl ? `https://bansos.dev${post.thumbnailUrl}` : 'https://bansos.dev/og-banner.png',
			datePublished: post.publishedAt,
			dateModified: post.updatedAt,
			author: { '@type': 'Person', name: post.authorName },
			publisher: { '@type': 'Organization', name: 'bansos.dev', url: 'https://bansos.dev' }
		}).replace(/</g, '\\u003c')
	);
</script>

<svelte:head>
	<title>{post.title} - Blog bansos.dev</title>
	<meta name="description" content={post.excerpt} />
	<meta property="og:type" content="article" />
	<meta property="og:title" content={post.title} />
	<meta property="og:description" content={post.excerpt} />
	{#if post.thumbnailUrl}
		<meta property="og:image" content={post.thumbnailUrl} />
	{/if}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html '<script type="application/ld+json">' + articleSchema + '</' + 'script>'}
</svelte:head>

<main class="page-wrapper container">
	<a href={resolve('/blog')} class="back-link">
		<i class="fa-solid fa-arrow-left"></i> Kembali ke Blog
	</a>

	<article class="glass-card article-card">
		<header class="article-header">
			<span class="article-meta">{post.publishedAt} · {post.authorName}</span>
			<h1 class="text-gradient">{post.title}</h1>
			<p class="article-excerpt">{post.excerpt}</p>
		</header>

		{#if post.thumbnailUrl}
			<div class="article-thumb">
				<img src={post.thumbnailUrl} alt={post.title} />
			</div>
		{/if}

		<div class="article-body">
			{#each blocks as block, i (i)}
				{#if block.startsWith('## ')}
					<h2>{block.slice(3)}</h2>
				{:else if block.startsWith('### ')}
					<h3>{block.slice(4)}</h3>
				{:else if /^\d+\.\s/.test(block)}
					<ol>
						{#each block.split('\n').filter(Boolean) as line, j (j)}
							<li>{line.replace(/^\d+\.\s*/, '')}</li>
						{/each}
					</ol>
				{:else if block.startsWith('- ')}
					<ul>
						{#each block.split('\n').filter(Boolean) as line, j (j)}
							<li>{line.replace(/^-\s*/, '')}</li>
						{/each}
					</ul>
				{:else}
					<p>{block}</p>
				{/if}
			{/each}
		</div>
	</article>

	{#if data.relatedBansos.length > 0}
		<section class="related-section">
			<h2><i class="fa-solid fa-gift text-emerald"></i> Bansos Terkait Artikel Ini</h2>
			<div class="related-grid">
				{#each data.relatedBansos as item (item.id)}
					<BansosCard {item} compact={true} />
				{/each}
			</div>
		</section>
	{/if}
</main>

<style>
	.page-wrapper {
		padding-block: 2.5rem 5rem;
		max-width: 56rem;
		display: flex;
		flex-direction: column;
		gap: 1.75rem;
	}
	.back-link {
		color: var(--color-accent);
		text-decoration: none;
		font-weight: 600;
		font-size: 0.9rem;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	.article-card {
		padding: clamp(1.25rem, 3vw, 2.5rem);
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
	.article-meta {
		font-size: 0.85rem;
		color: var(--text-muted);
	}
	.article-header h1 {
		font-size: clamp(1.6rem, 3vw, 2.3rem);
		line-height: 1.25;
		margin: 0.35rem 0 0.75rem;
	}
	.article-excerpt {
		color: var(--text-secondary);
		font-size: 1.02rem;
		margin: 0;
	}
	.article-thumb {
		border-radius: 0.9rem;
		overflow: hidden;
		border: 1px solid var(--border-color);
	}
	.article-thumb img {
		width: 100%;
		max-height: 420px;
		object-fit: cover;
		display: block;
	}
	.article-body {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		line-height: 1.75;
		color: var(--text-primary);
	}
	.article-body h2 {
		font-size: 1.3rem;
		margin: 0.75rem 0 0;
	}
	.article-body h3 {
		font-size: 1.1rem;
		margin: 0.5rem 0 0;
	}
	.article-body ol,
	.article-body ul {
		padding-left: 1.35rem;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.related-section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.related-section h2 {
		font-size: 1.25rem;
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.related-grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
		gap: 1rem;
	}
</style>
