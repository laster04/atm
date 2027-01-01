/**
 * The next change of the terms and the privacy policy: paying through the GoPay
 * gateway.
 *
 * Our terms (section 11) promise to announce a change at least one month ahead,
 * so the old wording stays in the locale files and the new one waits beside it,
 * in `terms.change` and `privacy.change`. Setting `from` announces it: both
 * pages and the dashboard say what will change and when, and from that day on
 * the pages show the new wording by themselves.
 *
 * Set `from` to a day at least one month after the deployment, never earlier.
 * Once it has passed, the texts can be moved into the sections and this emptied.
 */
export const LEGAL_CHANGE_FROM: string | undefined = '2027-02-10'; // 'YYYY-MM-DD'

export interface LegalEdit {
	/** The text's name in `<ns>.change.texts`. */
	key: string;
	/** Counted from 0; readers see it counted from 1. */
	section: number;
	list: 'items' | 'paragraphs';
	/** Its place in the new list. */
	at: number;
	/** A new entry; otherwise it replaces the one at that place. */
	added?: boolean;
}

export const LEGAL_EDITS: Record<'terms' | 'privacy', LegalEdit[]> = {
	terms: [
		{ key: 'payment', section: 3, list: 'items', at: 3 },
		{ key: 'gateway', section: 3, list: 'items', at: 4, added: true },
		{ key: 'delivery', section: 3, list: 'items', at: 5, added: true },
		{ key: 'complaints', section: 5, list: 'paragraphs', at: 0 },
	],
	privacy: [
		{ key: 'payments', section: 1, list: 'items', at: 1 },
		{ key: 'gateway', section: 4, list: 'items', at: 2, added: true },
	],
};

/** Where the change stands: none planned, announced, or already in force. A day starts in Prague. */
export function legalChangeState(from = LEGAL_CHANGE_FROM, now = new Date()): 'none' | 'announced' | 'inForce' {
	if (!from) return 'none';
	return now.toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }) >= from ? 'inForce' : 'announced';
}
