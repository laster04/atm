import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import HomeTab from './components/HomeTab';
import PaymentsTab from './components/PaymentsTab';
import PlayersTab from './components/PlayersTab';
import ProgramTab from './components/ProgramTab';
import TeamTab from './components/TeamTab';
import type { TeamTab as TabId } from './components/Shell';

const TABS: Record<TabId, () => React.JSX.Element> = {
	home: HomeTab,
	program: ProgramTab,
	players: PlayersTab,
	payments: PaymentsTab,
	team: TeamTab,
};

/** The tabs as they were called before, still out there in bookmarks and messages. */
const OLD_TABS: Record<string, TabId> = {
	overview: 'home',
	roster: 'players',
	schedule: 'program',
	events: 'program',
	settings: 'team',
};

/** The team's main screens. The tab lives in the URL, so back from a match or a player lands on it. */
export default function Detail() {
	const [params] = useSearchParams();
	const wanted = params.get('tab') ?? 'home';
	const view = params.get('view');
	const tab: TabId = wanted in TABS
		? (wanted as TabId)
		: wanted === 'events' && view === 'attendance' ? 'payments' : OLD_TABS[wanted] ?? 'home';

	useEffect(() => { window.scrollTo(0, 0); }, [tab, view]);

	const Tab = TABS[tab];
	return <Tab />;
}
