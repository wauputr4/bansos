<script lang="ts">
	import type { ListingComment } from '$lib/server/comments';

	let { comment }: { comment: ListingComment } = $props();
	let failedAvatar = $state<string>();
	const avatar = $derived(
		comment.github_id ? `https://avatars.githubusercontent.com/u/${comment.github_id}?s=80` : null
	);
	const date = $derived(
		new Date(
			/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(comment.created_at)
				? comment.created_at.replace(' ', 'T') + 'Z'
				: comment.created_at
		)
	);
	const dateFormat = new Intl.DateTimeFormat('id-ID', {
		timeZone: 'Asia/Jakarta',
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	});
</script>

<div class="author">
	<span class="avatar" aria-hidden="true">
		{#if avatar && failedAvatar !== avatar}
			<img
				src={avatar}
				alt=""
				width="36"
				height="36"
				loading="lazy"
				decoding="async"
				referrerpolicy="no-referrer"
				onerror={() => (failedAvatar = avatar ?? undefined)}
			/>
		{:else}
			{comment.login.charAt(0).toUpperCase()}
		{/if}
	</span>
	<div class="identity">
		<a href={`https://github.com/${encodeURIComponent(comment.login)}`} rel="nofollow"
			>@{comment.login}</a
		>
		{#if !Number.isNaN(date.getTime())}
			<time datetime={date.toISOString()}>{dateFormat.format(date)} WIB</time>
		{/if}
	</div>
</div>

<style>
	.author {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		min-width: 0;
	}
	.avatar {
		display: grid;
		place-items: center;
		flex: none;
		width: 2.25rem;
		height: 2.25rem;
		overflow: hidden;
		border-radius: 50%;
		color: var(--color-accent);
		background: var(--color-accent-glow);
		font-weight: 700;
	}
	.identity {
		display: grid;
		gap: 0.1rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	a {
		color: var(--color-accent);
		font-size: 0.9rem;
		font-weight: 700;
	}
	time {
		color: var(--text-secondary);
		font-size: 0.8rem;
	}
</style>
