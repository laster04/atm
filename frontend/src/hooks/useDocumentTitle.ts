import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { servedTitle } from '@/utils/servedPage';

const APP_NAME = 'ATM';
const DEFAULT_TITLE = 'ATM - amateur team management';

/**
 * Sets the browser tab's title: "Premier League - Season 2024 | ATM", or the
 * app's name while there are no parts yet. A public page opened directly keeps
 * the fuller title the server gave it for search engines.
 */
export function useDocumentTitle(parts?: (string | undefined | null)[]) {
	const { pathname } = useLocation();
	const { i18n } = useTranslation();
	const own = parts?.filter(Boolean).join(' - ');
	const title = servedTitle(pathname, i18n.language) ?? (own ? `${own} | ${APP_NAME}` : DEFAULT_TITLE);

	useEffect(() => {
		document.title = title;
		return () => {
			document.title = DEFAULT_TITLE;
		};
	}, [title]);
}

export default useDocumentTitle;
