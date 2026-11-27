<script lang="ts">
	/* eslint-disable svelte/no-navigation-without-resolve -- Imported provenance URLs are validated absolute GitHub URLs, not internal routes. */
	import { resolve } from '$app/paths';
	import CommentAction from './CommentAction.svelte';
	import CommentAuthor from './CommentAuthor.svelte';
	import type { ListingComment } from '$lib/server/comments';
	let {
		comments,
		viewer,
		message
	}: { comments: ListingComment[]; viewer: App.Locals['user']; message?: string } = $props();
</script>

<section id="comments" aria-label="Komentar komunitas">
	<h2>Komentar komunitas</h2>
	<p>Identitas mengikuti akun GitHub. Menampilkan hingga 50 komentar terbaru.</p>
	{#if message}<p role="alert">{message}</p>{/if}
	{#if viewer && !viewer.banned_at}
		<form method="POST" action="?/comment">
			<textarea
				id="comment-body"
				name="body"
				required
				maxlength="2000"
				rows="1"
				aria-label={`Tulis komentar sebagai @${viewer.login}`}
				placeholder="Tulis komentar…"
			></textarea>
			<button type="submit" aria-label="Kirim komentar" title="Kirim komentar">
				<i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
			</button>
		</form>
	{:else if viewer?.banned_at}
		<p>Akun diblokir dan tidak dapat berkomentar.</p>
	{:else}
		<a href={resolve('/auth/github/')}>Masuk dengan GitHub untuk berkomentar</a>
	{/if}
	{#each comments as comment (`${comment.source}:${comment.id}`)}
		<article class:reply={!!comment.parent_source_id}>
			<header>
				<CommentAuthor {comment} />
				{#if viewer && !viewer.banned_at && (viewer.role === 'admin' || viewer.github_id === comment.github_id)}
					<CommentAction {comment} />
				{/if}
			</header>
			{#if comment.source === 'github'}
				<p class="provenance">
					Diimpor dari <a
						href={comment.source_url || 'https://github.com/wauputr4/bansos/discussions'}
						target="_blank"
						rel="noopener noreferrer nofollow">GitHub Discussions</a
					>.
					{#if comment.parent_source_id}
						Balasan untuk @{comment.parent_login || 'penulis komentar'};
						<a
							href={comment.source_url || 'https://github.com/wauputr4/bansos/discussions'}
							target="_blank"
							rel="noopener noreferrer">lihat utas asli</a
						>.{/if}
				</p>
			{/if}
			<p class="body">{comment.body}</p>
		</article>
	{:else}<p>Belum ada komentar.</p>{/each}
</section>

<style>
	section {
		padding: 1.5rem;
		border: 1px solid var(--border-color);
		border-radius: 1rem;
		background: var(--bg-secondary);
	}
	h2 {
		color: var(--text-primary);
	}
	p {
		color: var(--text-secondary);
	}
	form {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 0.5rem;
		margin-top: 0.85rem;
	}
	textarea {
		width: 100%;
		box-sizing: border-box;
		min-height: 2.75rem;
		resize: none;
		background: var(--bg-primary);
		color: var(--text-primary);
		border: 1px solid var(--border-color);
		border-radius: 0.65rem;
		padding: 0.6rem 0.85rem;
		font: inherit;
		line-height: 1.4;
	}
	textarea:focus,
	textarea:not(:placeholder-shown) {
		min-height: 6rem;
		resize: vertical;
	}
	button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		background: var(--color-accent);
		border: 0;
		border-radius: 0.5rem;
		cursor: pointer;
		color: #06130f;
	}
	button:hover {
		background: color-mix(in srgb, var(--color-accent) 85%, white);
	}
	button:active {
		background: color-mix(in srgb, var(--color-accent) 85%, black);
	}
	button:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
	}
	a {
		color: var(--color-accent);
	}
	article {
		padding-block: 1rem;
		border-top: 1px solid var(--border-color);
		margin-top: 1rem;
	}
	header {
		display: flex;
		align-items: start;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.body {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.reply {
		margin-left: 1rem;
		padding-left: 1rem;
		border-left: 2px solid var(--border-color);
	}
	.provenance {
		font-size: 0.8rem;
	}
</style>
