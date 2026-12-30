import { useLocation, useNavigate } from 'react-router-dom';
import { changeLanguage } from '@/i18n';
import { translatedPath } from '@/i18n/localized';

/** Switches the language, and the address too on a page that has one in each (i18n/localized.ts). */
export function useSwitchLanguage(): (language: string) => void {
	const navigate = useNavigate();
	const { pathname, search, hash } = useLocation();

	return (language) => {
		void changeLanguage(language).then(() => {
			const path = translatedPath(pathname, language);
			if (path && path !== pathname) void navigate(`${path}${search}${hash}`, { replace: true, preventScrollReset: true });
		});
	};
}

export default useSwitchLanguage;
