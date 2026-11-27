<script lang="ts">
	import type { ListingComment } from '$lib/server/comments';

	let { comment, restore = false }: { comment: ListingComment; restore?: boolean } = $props();
	const label = $derived(`${restore ? 'Pulihkan' : 'Hapus'} komentar @${comment.login}`);
</script>

<form
	method="POST"
	action={restore ? '?/restoreComment' : '?/deleteComment'}
	onsubmit={(event) => {
		if (
			!restore &&
			!confirm(`Hapus komentar @${comment.login} dari bansos.dev? Admin dapat memulihkannya.`)
		)
			event.preventDefault();
	}}
>
	<input type="hidden" name="id" value={comment.id} />
	<input type="hidden" name="source" value={comment.source} />
	<button type="submit" aria-label={label} title={label} class:restore>
		<i class={restore ? 'fa-solid fa-rotate-left' : 'fa-regular fa-trash-can'} aria-hidden="true"
		></i>
	</button>
</form>

<style>
	button {
		display: grid;
		place-items: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 1px solid var(--border-color);
		border-radius: 0.55rem;
		background: transparent;
		color: var(--text-primary);
		cursor: pointer;
		font-size: 1rem;
	}
	button:hover {
		background: var(--bg-primary);
		border-color: currentColor;
	}
	button:active {
		background: var(--color-accent-glow);
	}
	button:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
	}
	button.restore {
		color: var(--color-accent);
	}
</style>
