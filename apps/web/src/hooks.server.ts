import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { AppError, toSafeAppError } from '#lib/errors/app-error.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.requestId = crypto.randomUUID();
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
