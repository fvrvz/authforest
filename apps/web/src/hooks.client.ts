import type { HandleClientError } from '@sveltejs/kit/hooks';
import { AppError, toSafeAppError } from '#lib/errors/app-error.ts';

export const handleError: HandleClientError = ({ error, event, kind }) => {
	const requestId = crypto.randomUUID();
	if (kind === 'app') {
		return {
			...error,
			code: error.code ?? 'REQUEST_FAILED',
			requestId,
		};
	}

	const status =
		kind === 'framework' ? error.status : error instanceof AppError ? error.status : 500;
	const message = kind === 'framework' ? error.message : 'Internal Error';
	const safeError = toSafeAppError(error, status, message);

	console.error(
		JSON.stringify({
			event: 'app.client_error',
			requestId,
			status,
			path: event.url.pathname,
			code: safeError.code,
		}),
	);

	return { ...safeError, requestId };
};
