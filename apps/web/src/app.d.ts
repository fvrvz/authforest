// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		interface Error {
			message?: string;
			code?: string;
			requestId?: string;
		}
		interface Locals {
			requestId: string;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	namespace Cloudflare {
		interface GlobalProps {
			mainModule: {
				default: ExportedHandler<Cloudflare.Env>;
			};
		}
	}
}

export {};
