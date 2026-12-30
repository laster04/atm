/**
 * The page as the web server sent it. For search engines and link previews the
 * server writes a title, a description and more into a public page (seo.mjs).
 * They describe that one page, so the app leaves them alone while it is shown
 * and clears them once the visitor moves on.
 */

const trimmed = (pathname: string): string => pathname.replace(/\/+$/, '') || '/';

const title = document.querySelector<HTMLTitleElement>('title[data-language]');
const served = title && { pathname: trimmed(window.location.pathname), language: title.dataset.language, title: title.text };

/** The server's title, while its page is shown in the language it was written in. */
export const servedTitle = (pathname: string, language: string): string | undefined =>
	served && served.pathname === trimmed(pathname) && served.language === language ? served.title : undefined;

const arrivedAt = trimmed(window.location.pathname);

/** Clears what the server wrote about the first page when another one is opened. */
export function leaveServedPage(pathname: string): void {
	if (trimmed(pathname) !== arrivedAt) document.head.querySelectorAll('[data-seo]').forEach((tag) => tag.remove());
}
