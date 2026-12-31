/**
 * The league, season or tournament the visitor's first page is about, as the
 * web server sent it along (seo.mjs; `first` in seoRecords.mjs lists the
 * fields). Enough to draw the page's heading at once instead of waiting for
 * the API, whose fuller and fresher answer then takes its place.
 */
const read = (): { id: string } | null => {
	const text = document.getElementById('first-view')?.textContent;
	if (!text) return null;
	try {
		return JSON.parse(text) as { id: string };
	} catch {
		return null;
	}
};

const served = read();

export const servedRecord = <T extends { id: string }>(id: string | undefined): T | null =>
	served && served.id === id ? served as T : null;

/** The API says there is nothing here for this visitor, as opposed to not answering at all. */
export const isGone = (error: unknown): boolean =>
	[403, 404].includes((error as { response?: { status?: number } }).response?.status ?? 0);
