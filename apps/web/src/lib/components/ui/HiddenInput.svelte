<script lang="ts" module>
	export type HiddenInputProps = {
		name: string;
		value: string;
	};
</script>

<script lang="ts">
	let { name, value }: HiddenInputProps = $props();
</script>

<input type="hidden" {name} {value} />
