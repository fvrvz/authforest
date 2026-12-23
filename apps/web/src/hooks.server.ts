import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { AppError, toSafeAppError } from '#lib/errors/app-error.ts';

const CSRF_EXEMPT_PREFIXES = ['/oauth2/token', '/oauth2/revoke', '/scim/v2/', '/api/v1/'];

function isFormContentType(request: Request): boolean {
	const type = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() ?? '';
	return (
		type === 'application/x-www-form-urlencoded' ||
		type === 'multipart/form-data' ||
		type === 'text/plain'
	);
}

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.requestId = crypto.randomUUID();

	const { request, url } = event;
	const isMutation =
		request.method === 'POST' ||
		request.method === 'PUT' ||
		request.method === 'PATCH' ||
		request.method === 'DELETE';
	const isExempt = CSRF_EXEMPT_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));

	if (isMutation && !isExempt && isFormContentType(request)) {
		const origin = request.headers.get('origin');
		if (origin !== url.origin) {
			return new Response('Cross-site POST form submissions are forbidden', { status: 403 });
		}
	}

	return resolve(event);
};

export const handleError: HandleServerError = ({ error, event, kind }) => {
	const requestId = event.locals.requestId || crypto.randomUUID();
	if (kind === 'app') {
		return {
			...error,
			code: error.code ?? 'REQUEST_FAILED',
			requestId,
		};
	}

	const status =
		kind === 'framework' || kind === 'validation'
			? error.status
			: error instanceof AppError
				? error.status
				: 500;
	const message =
		kind === 'framework' || kind === 'validation' ? error.message : 'Internal Error';
	const safeError = toSafeAppError(error, status, message);

	if (status >= 500) {
		console.error(
			JSON.stringify({
				event: 'app.server_error',
				requestId,
				status,
				method: event.request.method,
				route: event.route.id,
				code: safeError.code,
			}),
		);
	}

	return { ...safeError, requestId };
};
