<script lang="ts">
	import Input from '#components/ui/Input.svelte';

	let { link, onClose }: { link: string; onClose: () => void } = $props();
</script>

<div class="enrollment-link-content">
	<label for="enrollment-link">One-time enrollment link</label>
	<Input
		id="enrollment-link"
		readonly
		value={link}
		onfocus={(event) => event.currentTarget.select()}
	/>
	<a class="btn btn-secondary" href={link} onclick={onClose}>Open enrollment on this device</a>
</div>

<style>
	label {
		display: block;
		margin-block-end: 0.4rem;
		font-weight: 600;
	}

	.enrollment-link-content :global(.input) {
		inline-size: 100%;
		margin-block-end: 1rem;
	}

	a {
		display: inline-flex;
	}
</style>
