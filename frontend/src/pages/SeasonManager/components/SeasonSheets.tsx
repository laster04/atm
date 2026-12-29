import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { gameApi, seasonApi } from '@/services/api';
import { SeasonStatus } from '@types';
import GenerateScheduleModal, { type GenerateScheduleData } from '@/pages/Admin/components/games/GenerateScheduleModal';
import { useGoBack } from '@/hooks';
import { useSeason } from '../workspace';
import DivisionsSheet from './DivisionsSheet';
import EmbedSheet from './EmbedSheet';
import PlayoffSheet from './PlayoffSheet';
import RegistrationsSheet from './RegistrationsSheet';
import ResultsEmailSheet from './ResultsEmailSheet';
import RoundDatesSheet from './RoundDatesSheet';
import ScheduleImportSheet from './ScheduleImportSheet';
import ScoringSheet from './ScoringSheet';
import { SEASON_THEME, tabPath, type SeasonTab, type SeasonView } from './Shell';
import StartSeasonSheet from './StartSeasonSheet';

/** The step open over a screen, named in the address: a link leads to it and back closes it. */
export default function SeasonSheets({ tab }: { tab: SeasonTab }) {
	const [params] = useSearchParams();
	const { season, teams, games, archived, applyGames, patchSeason, refresh } = useSeason();
	const close = useGoBack(tabPath(season.id, tab));
	const reload = () => void refresh();

	const sheet = () => {
		// Nothing in an archived season can change; its table can still go on a website.
		if (archived && params.get('view') !== 'web') return null;
		switch (params.get('view') as SeasonView | null) {
			case 'start':
				return season.status === SeasonStatus.DRAFT && <StartSeasonSheet onClose={close} />;
			case 'dates':
				return (
					<RoundDatesSheet
						round={Number(params.get('round')) || 0}
						games={games}
						onClose={close}
						onSaved={(updated) => { applyGames(updated); close(); }}
					/>
				);
			case 'generate':
				return season.status === SeasonStatus.DRAFT && teams.length > 1 && <GenerateSheet onClose={close} />;
			case 'import':
				return <ScheduleImportSheet season={season} onClose={close} onImported={reload} />;
			case 'playoff':
				return teams.length > 1 && <PlayoffSheet season={season} teamCount={teams.length} onClose={close} onChanged={reload} />;
			case 'registrations':
				return <RegistrationsSheet season={season} onClose={() => { reload(); close(); }} onTeamsChanged={reload} />;
			case 'groups':
				return <DivisionsSheet season={season} teams={teams} onClose={close} onChanged={reload} />;
			case 'email':
				return <ResultsEmailSheet season={season} onClose={close} />;
			case 'scoring':
				return <ScoringSheet season={season} onClose={close} onSaved={patchSeason} />;
			case 'web':
				return <EmbedSheet season={season} onClose={close} />;
			default:
				return null;
		}
	};

	return <div style={SEASON_THEME}>{sheet()}</div>;
}

/** Draws the schedule; inside divisions when the season has any. */
function GenerateSheet({ onClose }: { onClose: () => void }) {
	const { t } = useTranslation();
	const { season, teams, refresh } = useSeason();
	const [groupCount, setGroupCount] = useState(0);

	// Only decides whether keeping games inside divisions is offered, so a
	// failure here quietly means "no divisions".
	useEffect(() => {
		seasonApi.getGroups(season.id).then((res) => setGroupCount(res.data.length)).catch(() => setGroupCount(0));
	}, [season.id]);

	const generate = async (data: GenerateScheduleData) => {
		try {
			await gameApi.generateSchedule(season.id, data);
			await refresh();
			onClose();
		} catch (err) {
			toast.error((err as AxiosError<{ error: string }>).response?.data?.error || t('seasonManagement.more.generateError'));
		}
	};

	return <GenerateScheduleModal teamsCount={teams.length} groupCount={groupCount} onSubmit={generate} onClose={onClose} />;
}
