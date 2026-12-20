import { describe, expect, it } from 'vite-plus/test';
import { appErrors, toSafeAppError } from './app-error';

describe('toSafeAppError', () => {
	it('keeps intentional public errors safe and useful', () => {
		expect(toSafeAppError(appErrors.badRequest('Choose a valid redirect URI.'), 500, 'Internal Error')).toEqual({
			status: 400,
			code: 'BAD_REQUEST',
			message: 'Choose a valid redirect URI.',
		});
	});

	it('does not expose unexpected server error details', () => {
		expect(toSafeAppError(new Error('database connection includes private details'), 500, 'Internal Error')).toEqual({
			status: 500,
			code: 'INTERNAL_ERROR',
			message: 'Something went wrong. Please try again.',
		});
	});

	it('preserves SvelteKit safe messages for expected HTTP errors', () => {
		expect(toSafeAppError(new Error('not found'), 404, 'Not Found')).toEqual({
			status: 404,
			code: 'NOT_FOUND',
			message: 'Not Found',
		});
	});
});
