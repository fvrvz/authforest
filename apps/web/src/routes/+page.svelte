<script lang="ts">
	import { ArrowRight, Compass, ShieldCheck, UsersRound } from 'lucide-svelte';
	import SiteFooter from '#components/SiteFooter';
	import SiteHeader from '#components/SiteHeader';
	import './home.css';
</script>

<svelte:head>
	<title>AuthForest — Identity on your terms</title>
	<meta
		name="description"
		content="AuthForest is building a clearer, more portable way for software teams to manage identity."
	/>
</svelte:head>

<div class="home">
	<SiteHeader />

	<main id="main-content">
		<section class="hero" aria-labelledby="hero-title">
			<div class="hero-copy">
				<p class="eyebrow">Identity for software teams</p>
				<h1 id="hero-title">A simpler way to bring people into your product.</h1>
				<p class="hero-description">
					Give people a sign-in they can trust. Keep your identity data — and your choices for the
					future — in your hands.
				</p>
				<div class="hero-actions">
					<a class="button button-primary" href="#principles">
						Meet AuthForest
						<ArrowRight size={17} aria-hidden="true" />
					</a>
					<a class="button button-secondary" href="/docs">Read the documentation</a>
				</div>
				<p class="release-note">
					<span class="release-dot" aria-hidden="true"></span>
					AuthForest is in development and is not ready for production use.
				</p>
			</div>

			<aside class="hero-aside" aria-label="AuthForest principles">
				<p class="aside-heading">A thoughtful approach to identity</p>
				<ul>
					<li>
						<span>01</span>
						<p>Clear and respectful sign-in for the people who use your product.</p>
					</li>
					<li>
						<span>02</span>
						<p>Practical security that supports the way your team works.</p>
					</li>
					<li>
						<span>03</span>
						<p>Room to adapt without being locked into one path.</p>
					</li>
				</ul>
			</aside>
		</section>

		<section class="principles" id="principles" aria-labelledby="principles-title">
			<div class="section-intro">
				<p class="eyebrow">What matters to us</p>
				<h2 id="principles-title">Identity should make things simpler.</h2>
				<p>
					The best identity experience works quietly in the background: people feel confident, and
					teams stay in control.
				</p>
			</div>

			<div class="principle-list">
				<article>
					<UsersRound size={22} strokeWidth={1.7} aria-hidden="true" />
					<h3>People come first</h3>
					<p>Make each sign-in clear, familiar, and easy to understand.</p>
				</article>
				<article>
					<ShieldCheck size={22} strokeWidth={1.7} aria-hidden="true" />
					<h3>Trust is built in</h3>
					<p>Put thoughtful safeguards behind a straightforward experience.</p>
				</article>
				<article>
					<Compass size={22} strokeWidth={1.7} aria-hidden="true" />
					<h3>Keep your options</h3>
					<p>Build for change, with a path to move your identity forward.</p>
				</article>
			</div>
		</section>

		<section class="getting-started" id="how-it-works" aria-labelledby="getting-started-title">
			<div>
				<p class="eyebrow">A good place to begin</p>
				<h2 id="getting-started-title">See what AuthForest can do today.</h2>
			</div>
			<div class="getting-started-copy">
				<p>
					AuthForest is being built in the open. The documentation explains what is available in
					the development preview and what is still on the way.
				</p>
				<a class="text-link" href="/docs">
					Explore the documentation
					<ArrowRight size={16} aria-hidden="true" />
				</a>
			</div>
		</section>
	</main>

	<SiteFooter />
</div>
