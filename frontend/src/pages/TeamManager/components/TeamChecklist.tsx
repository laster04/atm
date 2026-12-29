import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import SetupChecklist, { type SetupStep } from '@/components/SetupChecklist';
import { AttendanceStatus } from '@types';
import { DEFAULT_TEAM_COLOR } from '../teamColor';
import { useWorkspace } from '../workspace';
import { tabPath } from './Shell';

type SkippableStep = 'look' | 'accounts' | 'training';

/** Per team and browser: steps the manager chose to leave, e.g. no trainings. */
const skipKey = (teamId: string) => `atm.teamChecklist.skip.${teamId}`;

function readSkips(teamId: string): SkippableStep[] {
	try {
		return JSON.parse(localStorage.getItem(skipKey(teamId)) ?? '[]') as SkippableStep[];
	} catch {
		return [];
	}
}

/**
 * A new team manager's first steps, on the screen they will use every week.
 * Every step ticks from the team's own data; the optional ones can be skipped.
 */
export default function TeamChecklist({ onSendLinks }: { onSendLinks: () => void }) {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { team, players, events } = useWorkspace();
	const [skips, setSkips] = useState(() => readSkips(team.id));
	// Without the calendar its steps would look undone; show nothing instead.
	if (!events) return null;
	const color = team.primaryColor;

	const skip = (id: SkippableStep) => () => {
		const next = [...skips, id];
		try {
			localStorage.setItem(skipKey(team.id), JSON.stringify(next));
		} catch {
			// Private mode: the skip lasts until the page is left.
		}
		setSkips(next);
	};

	// An answer from a player, or an account, shows that the links are in use.
	const answered = new Set(events.flatMap((event) => (event.attendances ?? [])
		.filter((row) => row.status !== AttendanceStatus.NO_RESPONSE)
		.map((row) => row.playerId))).size;
	const connected = players.filter((player) => player.userId).length;

	const steps: SetupStep[] = [
		{
			id: 'look',
			title: t('teamChecklist.steps.look.title'),
			status: color || team.logo
				? t('teamChecklist.steps.look.set')
				: t('teamChecklist.steps.look.default'),
			body: t('teamChecklist.steps.look.body'),
			action: t('teamChecklist.steps.look.action'),
			run: () => navigate(tabPath(team.id, 'team', 'view=look')),
			done: !!color || !!team.logo || skips.includes('look'),
			skip: { label: t('teamChecklist.steps.look.skip'), run: skip('look') },
		},
		{
			id: 'roster',
			title: t('teamChecklist.steps.roster.title'),
			status: players.length > 0
				? t('teamChecklist.steps.roster.status', { count: players.length })
				: t('teamChecklist.steps.roster.none'),
			body: t('teamChecklist.steps.roster.body'),
			action: t('teamChecklist.steps.roster.action'),
			run: () => navigate(`/team-management/${team.id}/player/new`),
			done: players.length > 0,
		},
		{
			id: 'accounts',
			title: t('teamChecklist.steps.accounts.title'),
			status: answered > 0
				? t('teamChecklist.steps.accounts.status', { count: answered })
				: t('teamChecklist.steps.accounts.none'),
			body: t('teamChecklist.steps.accounts.body'),
			action: players.length > 0 ? t('teamChecklist.steps.accounts.action') : t('teamChecklist.steps.roster.action'),
			run: players.length > 0 ? onSendLinks : () => navigate(`/team-management/${team.id}/player/new`),
			done: answered > 0 || connected > 0 || skips.includes('accounts'),
			skip: { label: t('teamChecklist.steps.accounts.skip'), run: skip('accounts') },
		},
		{
			id: 'training',
			title: t('teamChecklist.steps.training.title'),
			status: events.length > 0
				? t('teamChecklist.steps.training.status', { count: events.length })
				: t('teamChecklist.steps.training.none'),
			body: t('teamChecklist.steps.training.body'),
			action: t('teamChecklist.steps.training.action'),
			run: () => navigate(tabPath(team.id, 'program', 'add=1')),
			done: events.length > 0 || skips.includes('training'),
			skip: { label: t('teamChecklist.steps.training.skip'), run: skip('training') },
		},
	];

	return (
		<SetupChecklist
			steps={steps}
			title={t('teamChecklist.title')}
			accent={color || DEFAULT_TEAM_COLOR}
			accentInk="var(--team-ink)"
			guide={{ to: '/docs/zacinate-jako-manazer-tymu', label: t('teamChecklist.guide') }}
		/>
	);
}
