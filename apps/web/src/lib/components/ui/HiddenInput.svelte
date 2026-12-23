<script lang="ts" module>
	export type Props = {
		name: string;
		value: string;
	};
</script>

<script lang="ts">
	let { name, value }: Props = $props();
</script>

<input type="hidden" {name} {value} />
