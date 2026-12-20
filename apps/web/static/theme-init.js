try {
	const mode = window.localStorage.getItem('authforest-theme');
	if (mode === 'light' || mode === 'dark') {
		document.documentElement.dataset.theme = mode;
	}
} catch (error) {
	if (error instanceof DOMException && error.name === 'SecurityError') {
		console.warn('AuthForest could not read the saved theme preference.', error);
	} else {
		throw error;
	}
}
