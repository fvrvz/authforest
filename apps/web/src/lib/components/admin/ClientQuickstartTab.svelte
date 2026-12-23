<script lang="ts" module>
	export interface ClientQuickstartTabProps {
		issuer: string;
		clientId: string;
		scopes: string;
		redirectUris: string[];
		logoutUris: string[];
		authMode: 'public' | 'private_key_jwt' | 'client_secret';
	}
</script>

<script lang="ts">
	import { Code2, Link2 } from 'lucide-svelte';
	import CopyButton from '#components/ui/CopyButton.svelte';
	import InfoTip from '#components/ui/InfoTip.svelte';

	let {
		issuer,
		clientId,
		scopes,
		redirectUris,
		logoutUris,
		authMode
	}: ClientQuickstartTabProps = $props();

	const cleanIssuer = $derived(issuer.replace(/\/+$/, ''));
	const discoveryUrl = $derived(`${cleanIssuer}/.well-known/openid-configuration`);
	const scopeList = $derived(scopes.split(/\s+/).filter(Boolean));
	const primaryRedirect = $derived(redirectUris[0] ?? 'https://your-app.example.com/callback');
	const primaryLogout = $derived(logoutUris[0]);

	const betterAuthSnippet = $derived.by(() => {
		const authLine =
			authMode === 'private_key_jwt'
				? `  // Configured for ES256 private_key_jwt (set AUTHFOREST_CLIENT_PRIVATE_JWK)`
				: authMode === 'client_secret'
					? `  clientSecret: process.env.AUTHFOREST_CLIENT_SECRET!,`
					: `  // Public client: PKCE S256 only (no clientSecret needed)`;
		const logoutLine = primaryLogout
			? `\n  postLogoutRedirectURI: ${JSON.stringify(primaryLogout)},`
			: '';
		return [
			`genericOAuth({`,
			`  config: [`,
			`    {`,
			`      providerId: "authforest",`,
			`      clientId: ${JSON.stringify(clientId)},`,
			`    ${authLine}`,
			`      discoveryUrl: ${JSON.stringify(discoveryUrl)},${logoutLine}`,
			`      scopes: ${JSON.stringify(scopeList)},`,
			`      pkce: true,`,
			`    },`,
			`  ],`,
			`});`
		].join('\n');
	});

	const authorizePreview = $derived.by(() => {
		const params = [
			`response_type=code`,
			`client_id=${encodeURIComponent(clientId)}`,
			`redirect_uri=${encodeURIComponent(primaryRedirect)}`,
			`scope=${encodeURIComponent(scopeList.join(' '))}`,
			`code_challenge=<S256_CHALLENGE>`,
			`code_challenge_method=S256`,
			`state=<RANDOM_STATE>`
		].join('&');
		return `${cleanIssuer}/oauth2/authorize?${params}`;
	});
</script>

<section class="settings-section" aria-labelledby="quickstart-endpoints-title">
	<div class="section-heading">
		<div class="section-icon">
			<Link2 size={19} aria-hidden="true" />
		</div>
		<div>
			<h2 id="quickstart-endpoints-title">OIDC endpoints</h2>
			<p>Use these endpoints to configure any OpenID Connect client library.</p>
		</div>
	</div>

	<div class="endpoint-grid">
		<div class="endpoint-box">
			<span class="endpoint-label">
				<span>Issuer URL</span>
				<InfoTip content="Exact iss claim emitted in ID and access tokens." />
			</span>
			<div class="endpoint-value">
				<code>{cleanIssuer}</code>
				<CopyButton
					value={cleanIssuer}
					label="Copy issuer URL"
					successMessage="Issuer URL copied."
				/>
			</div>
		</div>

		<div class="endpoint-box">
			<span class="endpoint-label">
				<span>Discovery URL</span>
				<InfoTip content="OpenID Connect metadata document for automatic client configuration." />
			</span>
			<div class="endpoint-value">
				<code>{discoveryUrl}</code>
				<CopyButton
					value={discoveryUrl}
					label="Copy discovery URL"
					successMessage="Discovery URL copied."
				/>
			</div>
		</div>
	</div>
</section>

<section class="settings-section" aria-labelledby="quickstart-better-auth-title">
	<div class="section-heading">
		<div class="section-icon">
			<Code2 size={19} aria-hidden="true" />
		</div>
		<div class="snippet-heading-copy">
			<h2 id="quickstart-better-auth-title">Better Auth (genericOAuth)</h2>
			<p>Ready-to-paste configuration matching this application's client ID, scopes, and auth mode.</p>
		</div>
		<CopyButton
			value={betterAuthSnippet}
			label="Copy Better Auth snippet"
			successMessage="Better Auth snippet copied."
		/>
	</div>

	<pre class="code-block"><code>{betterAuthSnippet}</code></pre>
</section>

<section class="settings-section" aria-labelledby="quickstart-authorize-title">
	<div class="section-heading">
		<div class="section-icon">
			<Link2 size={19} aria-hidden="true" />
		</div>
		<div class="snippet-heading-copy">
			<h2 id="quickstart-authorize-title">Sample PKCE authorize URL</h2>
			<p>Replace the challenge and state placeholders before opening in a browser.</p>
		</div>
		<CopyButton
			value={authorizePreview}
			label="Copy authorize URL"
			successMessage="Authorize URL copied."
		/>
	</div>

	<pre class="code-block"><code>{authorizePreview}</code></pre>
</section>

<style>
	.settings-section {
		display: grid;
		gap: 1.15rem;
		padding: clamp(1.1rem, 3vw, 1.6rem);
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-lg);
		background: var(--ns-surface);
	}

	.section-heading {
		display: flex;
		align-items: flex-start;
		gap: 0.85rem;
	}

	.snippet-heading-copy {
		flex: 1 1 auto;
		min-inline-size: 0;
	}

	.section-icon {
		display: grid;
		inline-size: 2.5rem;
		block-size: 2.5rem;
		flex: 0 0 auto;
		place-items: center;
		border-radius: var(--ns-radius-md);
		background: var(--ns-primary-soft);
		color: var(--ns-primary);
	}

	.section-heading h2 {
		margin: 0;
		font-size: 1.05rem;
		font-weight: 680;
		letter-spacing: -0.025em;
	}

	.section-heading p {
		margin: 0.35rem 0 0;
		color: var(--ns-muted);
		font-size: 0.85rem;
		line-height: 1.5;
	}

	.endpoint-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
		gap: 0.85rem;
	}

	.endpoint-box {
		display: grid;
		gap: 0.45rem;
		padding: 0.9rem 1rem;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
	}

	.endpoint-label {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		color: var(--ns-muted);
		font-size: 0.73rem;
		font-weight: 650;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.endpoint-value {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.endpoint-value code {
		overflow-wrap: anywhere;
		font-size: 0.84rem;
		font-weight: 560;
	}

	.code-block {
		margin: 0;
		padding: 0.95rem 1.05rem;
		overflow-x: auto;
		border: 1px solid var(--ns-border);
		border-radius: var(--ns-radius-md);
		background: var(--ns-surface-alt);
		font-size: 0.82rem;
		line-height: 1.55;
	}
</style>
