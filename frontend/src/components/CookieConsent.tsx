import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

declare global {
	interface Window {
		gtag?: (...args: unknown[]) => void;
		/** Defined in index.html: downloads gtag.js once consent is given. */
		atmLoadGoogleTag?: () => void;
		atmGoogleTagLoaded?: boolean;
		/** gtag.js runs and knows the ad click; announced by "atm:google-tag-ready". */
		atmGoogleTagReady?: boolean;
	}
}

/** Read early by the Google tag in index.html too; keep the two in step. */
const STORAGE_KEY = 'atm-cookie-consent';

/** Fired by the footer's "Cookie settings" link to bring the banner back. */
export const COOKIE_SETTINGS_EVENT = 'atm:cookie-settings';

/** Fired after every answer to the banner. */
export const COOKIE_CHOICE_EVENT = 'atm:cookie-choice';

type Choice = 'granted' | 'denied';

/** The visitor's answer about ads; null until they give one. */
export const adConsent = (): Choice | null => {
	try {
		const value = localStorage.getItem(STORAGE_KEY);
		return value === 'granted' || value === 'denied' ? value : null;
	} catch {
		return null;
	}
};

/** A person's name for the page's title; left out where the Google tag, which reports titles, is running. */
export const nameForTitle = (name: string | undefined) => window.atmGoogleTagLoaded ? undefined : name;

export function openCookieSettings() {
	window.dispatchEvent(new Event(COOKIE_SETTINGS_EVENT));
}

/**
 * Asks once whether Google Ads may set its cookies. Until the visitor agrees
 * gtag.js is not loaded at all (see index.html).
 * Accept and decline are equally prominent, as the EU rules ask.
 */
export default function CookieConsent() {
	const { t } = useTranslation();
	const { pathname } = useLocation();
	const [open, setOpen] = useState(() => adConsent() === null);

	useEffect(() => {
		const reopen = () => setOpen(true);
		window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
		return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
	}, []);

	// The tag skips some pages (index.html); an earlier "accept" counts again on
	// the next one.
	useEffect(() => {
		if (adConsent() === 'granted') window.atmLoadGoogleTag?.();
	}, [pathname]);

	const choose = (choice: Choice) => {
		try {
			localStorage.setItem(STORAGE_KEY, choice);
		} catch {
			// Private mode: the banner simply asks again next visit.
		}
		window.dispatchEvent(new Event(COOKIE_CHOICE_EVENT));
		if (choice === 'granted') {
			window.atmLoadGoogleTag?.();
		} else {
			// Only matters when the tag was loaded by an earlier "accept".
			window.gtag?.('consent', 'update', {
				ad_storage: 'denied',
				ad_user_data: 'denied',
				ad_personalization: 'denied',
				analytics_storage: 'denied',
			});
		}
		setOpen(false);
	};

	// A player's personal page never loads the tag (see index.html), so there is
	// nothing to agree to; the question waits for the next page.
	if (!open || pathname.startsWith('/dochazka/')) return null;

	return (
		<section
			aria-label={t('cookieConsent.title')}
			className="fixed inset-x-0 bottom-0 z-50 p-4 print:hidden sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-md sm:p-0"
		>
			<div className="flex flex-col gap-3 rounded-2xl bg-navy p-5 text-white shadow-2xl">
				<h2 className="text-base font-bold">{t('cookieConsent.title')}</h2>
				<p className="text-sm leading-relaxed text-white/80">
					{t('cookieConsent.text')}{' '}
					<Link to="/privacy" className="font-bold text-white underline underline-offset-2 hover:text-white/80">
						{t('cookieConsent.more')}
					</Link>
				</p>
				<div className="flex flex-col gap-2 sm:flex-row">
					<button
						type="button"
						onClick={() => choose('denied')}
						className="h-11 flex-1 rounded-lg border border-white/40 px-4 text-sm font-bold hover:bg-white/10"
					>
						{t('cookieConsent.decline')}
					</button>
					<button
						type="button"
						onClick={() => choose('granted')}
						className="h-11 flex-1 rounded-lg bg-brand px-4 text-sm font-bold text-brand-ink hover:opacity-90"
					>
						{t('cookieConsent.accept')}
					</button>
				</div>
			</div>
		</section>
	);
}
