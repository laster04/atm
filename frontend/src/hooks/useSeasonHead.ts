import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Season } from '@types';

/** "AHS 2026 - 2027"; a season that already carries the league's name says it once. Same as in seo.mjs. */
const seasonTitle = (season: Season): string => {
	const league = season.league?.name;
	return !league || season.name.toLowerCase().includes(league.toLowerCase()) ? season.name : `${league} ${season.name}`;
};

/**
 * Keeps the season's title as the server wrote it into the page (seo.mjs),
 * also when the page is reached from inside the app. What else the server
 * wrote describes this one season, so it leaves with it.
 */
export function useSeasonHead(season: Season | null) {
	const { t } = useTranslation();
	const title = season && `${t('seasonDetail.seo.title', { name: seasonTitle(season) })} | ATM`;

	useEffect(() => {
		if (!title) return;
		const before = 'ATM - amateur team management';
		document.title = title;
		return () => { document.title = before; };
	}, [title]);

	const id = season?.id;
	useEffect(() => {
		if (!id) return;
		return () => document.head.querySelectorAll('[data-seo]').forEach((tag) => tag.remove());
	}, [id]);
}

export default useSeasonHead;
