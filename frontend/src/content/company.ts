/**
 * Who runs ATM, shown on the company page, the contact page and in the footer.
 * The payment gateway checks these before it goes live, and Germany and
 * Austria expect them in an "Impressum". Tax documents keep their own copy
 * (backend services/invoices/template.ts), and so do the terms and the
 * privacy policy; change them together.
 */
interface Company {
	name: string;
	street: string;
	city: string;
	ico: string;
	dic: string;
	director: string;
	email: string;
	/** Not published, by the owner's choice; the pages leave it out. International form with spaces, e.g. "+420 123 456 789". */
	phone?: string;
}

export const COMPANY: Company = {
	name: 'Conesoft s.r.o.',
	street: 'Horní Žďár 112',
	city: '377 01 Jindřichův Hradec',
	ico: '24359114',
	dic: 'CZ24359114',
	director: 'Lukáš Širhal',
	email: 'info@atm-online.cz',
	phone: undefined,
};

export const phoneHref = (phone: string) => `tel:${phone.replace(/\s+/g, '')}`;
