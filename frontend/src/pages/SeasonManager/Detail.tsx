import { useEffect } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import GamesTab from './components/GamesTab';
import HomeTab from './components/HomeTab';
import SeasonSheets from './components/SeasonSheets';
import SettingsTab from './components/SettingsTab';
import { viewPath, type SeasonTab } from './components/Shell';
import TableTab from './components/TableTab';
import TeamsTab from './components/TeamsTab';
import { useSeason } from './workspace';

const TABS: Record<SeasonTab, () => React.JSX.Element> = {
	home: HomeTab,
	games: GamesTab,
	teams: TeamsTab,
	table: TableTab,
	settings: SettingsTab,
};

/** The tabs as they were called before, still out there in bookmarks and messages. */
const OLD_TABS: Record<string, SeasonTab> = {
	overview: 'home',
	more: 'settings',
};

/** The season's main screens. The tab lives in the URL, so back from a game lands on it. */
export default function Detail() {
	const { season } = useSeason();
	const [params] = useSearchParams();
	const wanted = params.get('tab') ?? 'home';
	const tab: SeasonTab = wanted in TABS ? (wanted as SeasonTab) : OLD_TABS[wanted] ?? 'home';

	useEffect(() => { window.scrollTo(0, 0); }, [tab]);

	// The email about a new application links to ?registrations=1.
	if (params.get('registrations') === '1') return <Navigate to={viewPath(season.id, 'teams', 'registrations')} replace />;

	const Tab = TABS[tab];
	return (
		<>
			<Tab />
			<SeasonSheets tab={tab} />
		</>
	);
}
