/**
 * A tab left open over a release asks for pages of the version it runs, whose
 * files the server no longer has. Loading the tab again brings the new version,
 * at the address the visitor was going to.
 */
const LAST = 'atm-release-reload';
const A_MINUTE = 60_000;

export function reloadAfterRelease(): void {
	window.addEventListener('vite:preloadError', () => {
		try {
			// Offline it would not help, and neither would doing it again and again.
			if (!navigator.onLine || Date.now() - Number(sessionStorage.getItem(LAST) ?? 0) < A_MINUTE) return;
			sessionStorage.setItem(LAST, String(Date.now()));
		} catch {
			return;
		}
		window.location.reload();
	});
}
