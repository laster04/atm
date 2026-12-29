/** What the manager chose to do without, kept per season and browser. */
const SKIP_KEYS = {
	managers: 'atm.seasonChecklist.skipManagers.',
	registrations: 'atm.seasonChecklist.skipRegistrations.',
} as const;

export type SkippableStep = keyof typeof SKIP_KEYS;

export function isSkipped(step: SkippableStep, seasonId: string): boolean {
	try {
		return localStorage.getItem(SKIP_KEYS[step] + seasonId) === '1';
	} catch {
		return false;
	}
}

export function rememberSkip(step: SkippableStep, seasonId: string): void {
	try {
		localStorage.setItem(SKIP_KEYS[step] + seasonId, '1');
	} catch {
		// Private mode: the skip lasts until the page is left.
	}
}
