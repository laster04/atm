import { hasAdConsent } from '@/components/CookieConsent';

/**
 * Google Ads conversion action "Registrace" (category Sign-up, counted once
 * per click). The account id matches the Google tag in index.html.
 */
const SIGN_UP = 'AW-18542927824/bUrcCO7FocIdENC_-olF';

/**
 * Reports a new account to Google Ads, for e-mail and Google sign-up alike.
 * Nothing is sent without consent: with basic Consent Mode gtag.js is not even
 * loaded then (index.html), and a queued event must not fire if the visitor
 * accepts later on the same page.
 */
export function trackSignUp(): void {
	if (!hasAdConsent()) return;
	window.gtag?.('event', 'conversion', { send_to: SIGN_UP });
}
