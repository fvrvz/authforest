const genericErrorMessage = 'Something went wrong. Please try again.';

export type AppErrorCode =
	| 'BAD_REQUEST'
	| 'UNAUTHENTICATED'
	| 'FORBIDDEN'
	| 'NOT_FOUND'
	| 'CONFLICT'
	| 'RATE_LIMITED'
	| 'INTERNAL_ERROR';

export class AppError extends Error {
	constructor(
		readonly status: number,
		readonly code: AppErrorCode,
		message: string,
		readonly publicMessage?: string,
		options?: ErrorOptions,
	) {
		super(message, options);
		this.name = 'AppError';
	}
}

export const appErrors = {
	badRequest(message = 'The request could not be processed.') {
		return new AppError(400, 'BAD_REQUEST', message, message);
	},
	unauthenticated() {
		return new AppError(401, 'UNAUTHENTICATED', 'Authentication is required.', 'Please sign in to continue.');
	},
	forbidden() {
		return new AppError(403, 'FORBIDDEN', 'Access is not permitted.', 'You do not have access to this resource.');
	},
	notFound() {
		return new AppError(404, 'NOT_FOUND', 'The requested resource was not found.', 'This page could not be found.');
	},
	conflict(message = 'The request conflicts with the current state.') {
		return new AppError(409, 'CONFLICT', message, message);
	},
	rateLimited() {
		return new AppError(429, 'RATE_LIMITED', 'The request rate limit was exceeded.', 'Please wait a moment and try again.');
	},
	internal(cause?: unknown) {
		return new AppError(
			500,
			'INTERNAL_ERROR',
			'An unexpected application error occurred.',
			undefined,
			{ cause },
		);
	},
};

export function toSafeAppError(
	error: unknown,
	status: number,
	message: string,
): Pick<App.Error, 'code' | 'message'> & { status: number } {
	if (error instanceof AppError) {
		return {
			status: error.status,
			code: error.code,
			message: error.publicMessage ?? genericErrorMessage,
		};
	}

	if (status < 500) {
		return {
			status,
			code: status === 404 ? 'NOT_FOUND' : 'REQUEST_FAILED',
			message,
		};
	}

	return {
		status: 500,
		code: 'INTERNAL_ERROR',
		message: genericErrorMessage,
	};
}
