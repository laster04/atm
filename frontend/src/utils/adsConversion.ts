import { adConsent, COOKIE_CHOICE_EVENT } from '@/components/CookieConsent';

/**
 * Google Ads conversion action "Registrace" (category Sign-up, counted once
 * per click). The account id matches the Google tag in index.html.
 */
const SIGN_UP = 'AW-18542927824/bUrcCO7FocIdENC_-olF';

/**
 * A new account Google Ads has not heard of yet: the visitor has not answered
 * the cookie banner, or the tag is still downloading. Kept only in the page's
 * memory, so it is gone with the page.
 */
let waiting = false;

function settle(): void {
	const consent = adConsent();
	if (consent === 'denied') waiting = false;
	if (!waiting || consent !== 'granted' || !window.atmGoogleTagReady) return;
	waiting = false;
	try {
		window.gtag?.('event', 'conversion', { send_to: SIGN_UP, value: 1.0, currency: 'CZK' });
	} catch {
		// The account exists by now: a broken tag must not turn it into a failed sign-up.
	}
}

// Fired by index.html once gtag.js runs, which is never before the consent.
window.addEventListener('atm:google-tag-ready', settle);
window.addEventListener(COOKIE_CHOICE_EVENT, settle);

/**
 * Reports a new account to Google Ads, for e-mail and Google sign-up alike;
 * once, and only with consent. Someone who has not answered the banner yet is
 * reported if they accept during the same visit, and forgotten if they decline.
 */
export function trackSignUp(): void {
	waiting = true;
	settle();
}
