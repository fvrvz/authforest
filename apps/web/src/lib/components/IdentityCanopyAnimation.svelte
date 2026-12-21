<script lang="ts">
	import { AppWindow, Check, Pause, Play, ShieldCheck, Smartphone, UserRound } from 'lucide-svelte';
	import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
	import { gsap } from 'gsap';
	import authForestMark from '#lib/assets/favicon.svg';
	import Button from '#components/ui/Button.svelte';
	import { onMount } from 'svelte';

	gsap.registerPlugin(MotionPathPlugin);

	let {
		reducedMotion,
		onStoryBeat
	}: {
		reducedMotion: boolean;
		onStoryBeat?: (wordIndex: number) => void;
	} = $props();

	let stage: HTMLDivElement;
	let mounted = $state(false);
	let isPlaying = $state(true);
	let activeTimeline: gsap.core.Timeline | null = null;

	onMount(() => {
		mounted = true;
		return () => {
			mounted = false;
		};
	});

	function toggleMotion() {
		isPlaying = !isPlaying;
		activeTimeline?.paused(!isPlaying);
	}

	$effect(() => {
		if (!mounted) return;

		if (reducedMotion) {
			isPlaying = true;
			onStoryBeat?.(0);
			return;
		}

		const context = gsap.context(() => {
			const loop = gsap.timeline();
			activeTimeline = loop;

			const routeSelectors = [
				'.identity-path',
				'.app-path-one',
				'.app-path-two',
				'.app-path-three'
			];

			routeSelectors.forEach((selector, index) => {
				const path = stage.querySelector<SVGPathElement>(selector)!;
				const length = path.getTotalLength();
				const dashLength = length * 0.22;
				const patternLength = dashLength + length;

				gsap.set(path, {
					strokeDasharray: `${dashLength} ${length}`,
					strokeDashoffset: 0
				});
				loop.to(
					path,
					{
						strokeDashoffset: -patternLength,
						duration: 7.2 + index * 1.35,
						ease: 'none',
						repeat: -1
					},
					0
				);
			});

			loop.to(
				stage.querySelector('.orbit-spin-a'),
				{ rotation: 360, svgOrigin: '300 280', duration: 46, ease: 'none', repeat: -1 },
				0
			);
			loop.to(
				stage.querySelector('.orbit-spin-b'),
				{ rotation: -360, svgOrigin: '300 280', duration: 63, ease: 'none', repeat: -1 },
				0
			);
			loop.to(
				'.hub-halo',
				{ scale: 1.14, opacity: 0.82, duration: 3.2, ease: 'sine.inOut', yoyo: true, repeat: -1 },
				0
			);
			loop.to(
				'.hub-mark',
				{ scale: 1.035, duration: 4.4, ease: 'sine.inOut', yoyo: true, repeat: -1 },
				0
			);
			loop.to(
				'.terrain-drift',
				{ strokeDashoffset: -120, duration: 22, ease: 'none', repeat: -1 },
				0
			);

			const addSignal = (
				signalSelector: string,
				pathSelector: string,
				duration: number,
				delay: number
			) => {
				const signal = stage.querySelector<SVGCircleElement>(signalSelector)!;
				const path = stage.querySelector<SVGPathElement>(pathSelector)!;
				const signalLoop = gsap.timeline({ repeat: -1, repeatDelay: 0.35, delay });

				signalLoop
					.fromTo(signal, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22 })
					.to(
						signal,
						{
							duration: duration - 0.44,
							motionPath: { path, align: path, alignOrigin: [0.5, 0.5] },
							ease: 'none'
						}
					)
					.to(signal, { autoAlpha: 0, duration: 0.22 });

				loop.add(signalLoop, 0);
			};

			addSignal('.signal-person', '.identity-path', 4.1, 0);
			addSignal('.signal-app-one', '.app-path-one', 4.8, 0.75);
			addSignal('.signal-app-two', '.app-path-two', 4.2, 1.45);
			addSignal('.signal-app-three', '.app-path-three', 5.1, 2.1);
			addSignal('.signal-person-offset', '.identity-path', 4.1, 2.05);
			addSignal('.signal-app-one-offset', '.app-path-one', 4.8, 3.15);
			addSignal('.signal-app-two-offset', '.app-path-two', 4.2, 3.55);
			addSignal('.signal-app-three-offset', '.app-path-three', 5.1, 4.3);

			const storyClock = { value: 0 };
			const storyBeats = gsap.timeline({ repeat: -1 });
			storyBeats
				.call(() => onStoryBeat?.(0), [], 0)
				.call(() => onStoryBeat?.(1), [], 4.2)
				.call(() => onStoryBeat?.(2), [], 8.4)
				.to(storyClock, { value: 1, duration: 12.6, ease: 'none' }, 0);
			loop.add(storyBeats, 0);
		}, stage);

		return () => {
			context.revert();
			activeTimeline = null;
		};
	});
</script>

<figure class="identity-canopy">
	<div bind:this={stage} class="canopy-stage" aria-hidden="true">
		<div class="scene-kicker">IDENTITY, IN GOOD HANDS</div>

		<svg class="identity-map" viewBox="0 0 600 560" preserveAspectRatio="none" focusable="false">
			<g class="terrain-lines">
				<path d="M31 254C54 161 132 91 218 92c68 1 100 48 159 32 68-18 134 4 182 87" />
				<path d="M44 255c26-77 91-131 168-132 65-1 96 44 153 29 62-16 116 5 157 67" />
				<path d="M58 259c27-57 77-96 138-96 61 0 88 38 139 25 52-13 95 4 128 45" />
				<path d="M570 310c-24 91-101 160-187 160-66 0-96-45-155-30-68 17-134-5-181-89" />
				<path d="M557 309c-27 75-91 131-168 132-65 1-96-44-153-29-62 16-116-5-157-67" />
				<path d="M543 305c-27 56-77 96-138 96-61 0-88-39-139-26-52 13-95-4-128-44" />
			</g>

			<g class="network-tracks">
				<path d="M67 356C124 348 164 311 211 289c30-14 57-16 89-11" />
				<path d="M300 278c49-35 62-81 120-119 35-23 55-25 80-17" />
				<path d="M306 278c57-3 84 4 119 1 35-2 48 2 85 0" />
				<path d="M301 291c49 34 64 79 120 116 37 24 55 28 79 17" />
			</g>

			<g class="network-flows">
				<path class="identity-path flow-path" d="M67 356C124 348 164 311 211 289c30-14 57-16 89-11" />
				<path class="app-path-one flow-path" d="M300 278c49-35 62-81 120-119 35-23 55-25 80-17" />
				<path class="app-path-two flow-path" d="M306 278c57-3 84 4 119 1 35-2 48 2 85 0" />
				<path class="app-path-three flow-path" d="M301 291c49 34 64 79 120 116 37 24 55 28 79 17" />
			</g>

			<g class="orbit-spin-a">
				<ellipse class="orbit-line orbit-line-green" cx="300" cy="280" rx="119" ry="70" />
				<circle class="orbit-seed orbit-seed-green" cx="419" cy="280" r="3.5" />
			</g>
			<g class="orbit-spin-b">
				<ellipse class="orbit-line orbit-line-blue" cx="300" cy="280" rx="94" ry="123" />
				<circle class="orbit-seed orbit-seed-blue" cx="300" cy="157" r="3" />
			</g>

			<path class="terrain-drift" d="M70 440c76 45 148 47 225 12s152-34 235 12" />

			<circle class="signal signal-person" cx="67" cy="356" r="4.3" />
			<circle class="signal signal-app-one" cx="300" cy="278" r="4" />
			<circle class="signal signal-app-two" cx="306" cy="278" r="4" />
			<circle class="signal signal-app-three" cx="301" cy="291" r="4" />
			<circle class="signal signal-person signal-person-offset" cx="67" cy="356" r="4.3" />
			<circle class="signal signal-app-one signal-app-one-offset" cx="300" cy="278" r="4" />
			<circle class="signal signal-app-two signal-app-two-offset" cx="306" cy="278" r="4" />
			<circle class="signal signal-app-three signal-app-three-offset" cx="301" cy="291" r="4" />

			<circle class="network-point" cx="67" cy="356" r="3" />
			<circle class="network-point" cx="500" cy="142" r="3" />
			<circle class="network-point" cx="510" cy="279" r="3" />
			<circle class="network-point" cx="500" cy="424" r="3" />
		</svg>

		<div class="identity-origin">
			<span class="origin-icon"><UserRound size={17} strokeWidth={1.8} /></span>
			<span class="origin-copy">
				<strong>You</strong>
				<small>One identity</small>
			</span>
		</div>

		<div class="forest-hub">
			<span class="hub-halo"></span>
			<span class="hub-orbit"></span>
			<span class="hub-mark"><img src={authForestMark} alt="" /></span>
			<span class="hub-name">AuthForest</span>
		</div>

		<div class="app-constellation">
			<span class="app-node app-node-one"><AppWindow size={16} strokeWidth={1.8} /></span>
			<span class="app-node app-node-two"><Smartphone size={16} strokeWidth={1.8} /></span>
			<span class="app-node app-node-three"><Check size={16} strokeWidth={2} /></span>
			<span class="app-caption">Your apps</span>
		</div>

		<div class="verified-note">
			<ShieldCheck size={14} strokeWidth={1.8} />
			<span>Verified securely</span>
		</div>
	</div>

	{#if !reducedMotion}
		<Button
			variant="ghost"
			class="motion-toggle"
			aria-label={isPlaying ? 'Pause identity animation' : 'Play identity animation'}
			onclick={toggleMotion}
		>
			{#if isPlaying}
				<Pause size={15} strokeWidth={2} aria-hidden="true" />
			{:else}
				<Play size={15} strokeWidth={2} aria-hidden="true" />
			{/if}
		</Button>
	{/if}

	<figcaption>
		One trusted identity, finding its way safely into the apps people use.
	</figcaption>
</figure>

<style>
	.identity-canopy {
		position: relative;
		min-inline-size: 0;
		margin: 0;
	}

	.canopy-stage {
		position: relative;
		min-block-size: 23rem;
		aspect-ratio: 1.08;
		overflow: hidden;
		border: 1px solid rgb(255 255 255 / 13%);
		border-radius: 49% 51% 45% 55% / 43% 39% 61% 57%;
		background:
			radial-gradient(ellipse at 50% 50%, rgb(34 164 112 / 25%), transparent 31%),
			radial-gradient(ellipse at 78% 20%, rgb(40 101 164 / 20%), transparent 32%),
			radial-gradient(ellipse at 24% 72%, rgb(133 91 186 / 15%), transparent 36%),
			linear-gradient(145deg, #10271e 0%, #09140f 58%, #0c1a20 100%);
		box-shadow:
			0 1px 2px rgb(9 20 15 / 12%),
			0 2rem 5rem -2rem rgb(9 20 15 / 45%),
			inset 0 1px rgb(255 255 255 / 10%);
		color: #f2fff7;
		isolation: isolate;
	}

	.canopy-stage::before,
	.canopy-stage::after {
		position: absolute;
		z-index: 4;
		inset: 4.5%;
		border: 1px solid rgb(211 255 227 / 10%);
		border-radius: inherit;
		content: '';
		pointer-events: none;
	}

	.canopy-stage::after {
		inset: 10%;
		border-color: rgb(211 255 227 / 5%);
	}

	.scene-kicker {
		position: absolute;
		z-index: 5;
		inset-block-start: 10%;
		inset-inline-start: 16%;
		color: #c3e9d1;
		font-size: 0.62rem;
		font-weight: 700;
		letter-spacing: 0.14em;
	}

	.identity-map {
		position: absolute;
		z-index: 0;
		inset: 0;
		inline-size: 100%;
		block-size: 100%;
		overflow: visible;
	}

	.terrain-lines {
		fill: none;
		stroke: rgb(180 230 197 / 13%);
		stroke-width: 1;
	}

	.network-tracks {
		fill: none;
		stroke: rgb(213 255 227 / 24%);
		stroke-linecap: round;
		stroke-width: 1.5;
	}

	.flow-path {
		fill: none;
		stroke-linecap: round;
		stroke-width: 3.1;
		filter: drop-shadow(0 0 3px rgb(112 235 161 / 48%));
	}

	.identity-path {
		stroke: #80eeb3;
	}

	.app-path-one {
		stroke: #9de7ba;
	}

	.app-path-two {
		stroke: #79cbd5;
	}

	.app-path-three {
		stroke: #b7a3f4;
	}

	.orbit-line {
		fill: none;
		stroke-width: 1;
	}

	.orbit-line-green {
		stroke: rgb(136 245 184 / 38%);
		stroke-dasharray: 1 7;
	}

	.orbit-line-blue {
		stroke: rgb(130 202 225 / 26%);
		stroke-dasharray: 1 8;
	}

	.orbit-seed {
		stroke: #0b1711;
		stroke-width: 2;
	}

	.orbit-seed-green {
		fill: #a4f6c6;
	}

	.orbit-seed-blue {
		fill: #9edcf0;
	}

	.terrain-drift {
		fill: none;
		stroke: rgb(184 228 198 / 30%);
		stroke-dasharray: 1 8;
		stroke-linecap: round;
		stroke-width: 1.2;
	}

	.signal {
		opacity: 0;
		stroke: #09140f;
		stroke-width: 2.5;
		filter: drop-shadow(0 0 5px currentColor);
	}

	.signal-person {
		color: #a4f6c6;
		fill: #a4f6c6;
	}

	.signal-app-one {
		color: #b4f8cd;
		fill: #b4f8cd;
	}

	.signal-app-two {
		color: #9aeaf0;
		fill: #9aeaf0;
	}

	.signal-app-three {
		color: #d3c4ff;
		fill: #d3c4ff;
	}

	.network-point {
		fill: #e4fff0;
		opacity: 0.7;
	}

	.identity-origin {
		position: absolute;
		z-index: 3;
		inset-block-start: 61%;
		inset-inline-start: 6%;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.52rem 0.68rem 0.52rem 0.52rem;
		border: 1px solid rgb(214 255 226 / 20%);
		border-radius: 1rem;
		background: rgb(8 25 17 / 82%);
		box-shadow: 0 0.7rem 2rem rgb(0 0 0 / 19%);
		backdrop-filter: blur(10px);
	}

	.origin-icon {
		display: grid;
		inline-size: 2rem;
		block-size: 2rem;
		place-items: center;
		border-radius: 0.72rem;
		background: rgb(105 214 151 / 15%);
		color: #b0f2c8;
	}

	.origin-copy {
		display: grid;
		gap: 0.1rem;
	}

	.origin-copy strong {
		font-size: 0.7rem;
		font-weight: 700;
	}

	.origin-copy small {
		color: #a8c9b4;
		font-size: 0.58rem;
		letter-spacing: 0.02em;
	}

	.forest-hub {
		position: absolute;
		z-index: 2;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		display: grid;
		inline-size: 8.5rem;
		block-size: 8.5rem;
		justify-items: center;
		translate: -50% -50%;
	}

	.hub-halo,
	.hub-orbit,
	.hub-mark {
		position: absolute;
		inset-block-start: 50%;
		inset-inline-start: 50%;
		border-radius: 50%;
		translate: -50% -50%;
	}

	.hub-halo {
		inline-size: 10rem;
		block-size: 10rem;
		background: radial-gradient(circle, rgb(61 224 145 / 34%), rgb(61 224 145 / 8%) 48%, transparent 72%);
		filter: blur(2px);
	}

	.hub-orbit {
		inline-size: 6rem;
		block-size: 6rem;
		border: 1px solid rgb(211 255 227 / 36%);
		box-shadow:
			0 0 0 0.5rem rgb(78 205 133 / 5%),
			0 0 1.7rem rgb(56 220 145 / 15%);
	}

	.hub-mark {
		display: grid;
		inline-size: 4.15rem;
		block-size: 4.15rem;
		place-items: center;
		border: 1px solid rgb(255 255 255 / 78%);
		border-radius: 1.3rem;
		background: #fff;
		box-shadow:
			0 0.6rem 1.4rem rgb(0 0 0 / 23%),
			inset 0 1px rgb(255 255 255 / 90%);
	}

	.hub-mark img {
		inline-size: 2.8rem;
		block-size: 3rem;
	}

	.hub-name {
		position: absolute;
		inset-block-start: calc(50% + 2.4rem);
		inset-inline: 0;
		color: #f3fff7;
		font-size: 0.72rem;
		font-weight: 720;
		letter-spacing: 0.01em;
		text-align: center;
		text-shadow: 0 1px 9px rgb(0 0 0 / 55%);
	}

	.app-constellation {
		position: absolute;
		z-index: 3;
		inset-block-start: 24%;
		inset-inline-end: 10%;
		inline-size: 18%;
		block-size: 52%;
	}

	.app-node {
		position: absolute;
		display: grid;
		inline-size: 2.1rem;
		block-size: 2.1rem;
		place-items: center;
		border: 1px solid rgb(236 255 242 / 82%);
		border-radius: 0.75rem;
		background: rgb(247 255 249 / 94%);
		box-shadow:
			0 0.45rem 1rem rgb(0 0 0 / 15%),
			0 0 1.3rem rgb(112 242 165 / 14%);
		color: #176044;
	}

	.app-node-one {
		inset-block-start: 0;
		inset-inline-start: 60%;
	}

	.app-node-two {
		inset-block-start: 43%;
		inset-inline-end: 0;
		color: #09677a;
	}

	.app-node-three {
		inset-block-end: 0;
		inset-inline-start: 60%;
		color: #5b459d;
	}

	.app-caption {
		position: absolute;
		inset-block-end: -1.35rem;
		inset-inline: 0;
		color: #d5efdd;
		font-size: 0.62rem;
		font-weight: 650;
		letter-spacing: 0.04em;
		text-align: center;
	}

	.verified-note {
		position: absolute;
		z-index: 3;
		inset-block-end: 12%;
		inset-inline-start: 50%;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.42rem 0.65rem;
		border: 1px solid rgb(174 239 197 / 24%);
		border-radius: 999px;
		background: rgb(8 25 17 / 76%);
		color: #c9f3d4;
		font-size: 0.62rem;
		font-weight: 650;
		letter-spacing: 0.02em;
		translate: -50% 0;
	}

	:global(.motion-toggle) {
		position: absolute;
		z-index: 6;
		inset-block-start: 8%;
		inset-inline-end: 9%;
		display: grid;
		inline-size: 2.25rem;
		block-size: 2.25rem;
		place-items: center;
		border: 1px solid rgb(218 255 228 / 27%);
		border-radius: 50%;
		background: rgb(7 22 15 / 80%);
		color: #e2f8e9;
		cursor: pointer;
		backdrop-filter: blur(8px);
		transition:
			background-color 160ms ease,
			border-color 160ms ease,
			color 160ms ease;
	}

	:global(.motion-toggle:hover) {
		border-color: rgb(218 255 228 / 55%);
		background: rgb(26 72 46 / 92%);
		color: #fff;
	}

	:global(.motion-toggle:focus-visible) {
		outline: 2px solid #d5ffe2;
		outline-offset: 3px;
	}

	.identity-canopy figcaption {
		margin-block-start: 0.85rem;
		color: var(--home-muted);
		font-size: 0.78rem;
		line-height: 1.5;
	}

	@media (max-width: 36rem) {
		.canopy-stage {
			min-block-size: 0;
			aspect-ratio: 0.93;
			border-radius: 48% 52% 45% 55% / 43% 42% 58% 57%;
		}

		.scene-kicker {
			inset-block-start: 11%;
			inset-inline-start: 14%;
			font-size: 0.52rem;
		}

		.identity-origin {
			inset-block-start: 61%;
			inset-inline-start: 4%;
			gap: 0.38rem;
			padding: 0.42rem 0.52rem 0.42rem 0.42rem;
		}

		.origin-icon {
			inline-size: 1.8rem;
			block-size: 1.8rem;
		}

		.origin-copy strong {
			font-size: 0.64rem;
		}

		.origin-copy small {
			font-size: 0.52rem;
		}

		.forest-hub {
			inline-size: 7.1rem;
			block-size: 7.1rem;
		}

		.hub-orbit {
			inline-size: 5.3rem;
			block-size: 5.3rem;
		}

		.hub-halo {
			inline-size: 8.5rem;
			block-size: 8.5rem;
		}

		.hub-mark {
			inline-size: 3.7rem;
			block-size: 3.7rem;
			border-radius: 1.15rem;
		}

		.hub-mark img {
			inline-size: 2.5rem;
			block-size: 2.65rem;
		}

		.hub-name {
			inset-block-start: calc(50% + 2.15rem);
			font-size: 0.66rem;
		}

		.app-constellation {
			inset-block-start: 27%;
			inset-inline-end: 9%;
			inline-size: 20%;
			block-size: 49%;
		}

		.app-node-one,
		.app-node-three {
			inset-inline-start: 35%;
		}

		.app-node {
			inline-size: 1.85rem;
			block-size: 1.85rem;
		}

		.app-caption {
			inset-block-end: -1.2rem;
			font-size: 0.55rem;
		}

		.verified-note {
			inset-block-end: 11%;
			font-size: 0.55rem;
		}

		:global(.motion-toggle) {
			inset-block-start: 9%;
			inset-inline-end: 9%;
			inline-size: 2rem;
			block-size: 2rem;
		}
	}
</style>
