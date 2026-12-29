import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import SetupChecklist, { type SetupStep } from '@/components/SetupChecklist';
import { invitesByTarget, managerState } from '@/components/invite/inviteState';
import { SeasonStatus } from '@types';
import { needsDate } from '../seasonGames';
import { useSeason } from '../workspace';
import { isSkipped, rememberSkip, type SkippableStep } from './setup';
import { datesPath, tabPath, viewPath } from './Shell';

/** Getting the season going, in the order it is actually built up. */
export default function SeasonChecklist() {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { season, teams, games, invites, registrations } = useSeason();
	const [skipped, setSkipped] = useState<SkippableStep[]>(() =>
		(['managers', 'registrations'] as const).filter((step) => isSkipped(step, season.id)));
	const skip = (step: SkippableStep) => () => {
		rememberSkip(step, season.id);
		setSkipped((prev) => [...prev, step]);
	};

	const inviteFor = invitesByTarget(invites, 'teamId');
	const tally = { ACTIVE: 0, INVITED: 0, EXPIRED: 0, NONE: 0 };
	teams.forEach((team) => {
		tally[managerState(team.managerId ?? team.manager?.id, inviteFor.get(team.id))] += 1;
	});
	const undated = games.filter(needsDate);
	const formOut = !!registrations && registrations.lifecycle !== 'DRAFT';
	// Teams that are already in need no form to get there.
	const byHand = skipped.includes('registrations') || teams.length > 1;

	const steps: SetupStep[] = [
		{
			// Teams can sign themselves up instead of being typed in.
			id: 'registrations',
			title: t('seasonChecklist.steps.registrations.title'),
			status: formOut
				? t(`registrations.lifecycle.${registrations.lifecycle}`)
				: t(byHand ? 'seasonChecklist.steps.registrations.skipped' : 'seasonChecklist.steps.registrations.none'),
			body: t('seasonChecklist.steps.registrations.body'),
			action: t('seasonChecklist.steps.registrations.action'),
			run: () => navigate(viewPath(season.id, 'teams', 'registrations')),
			done: formOut || byHand,
			skip: { label: t('seasonChecklist.steps.registrations.skip'), run: skip('registrations') },
		},
		{
			id: 'teams',
			title: t('seasonChecklist.steps.teams.title'),
			status: teams.length > 0
				? t('seasonChecklist.steps.teams.status', { count: teams.length })
				: t('seasonChecklist.steps.teams.none'),
			body: t('seasonChecklist.steps.teams.body'),
			action: t('seasonChecklist.steps.teams.action'),
			run: () => navigate(tabPath(season.id, 'teams', 'add=1')),
			// It takes two to play.
			done: teams.length > 1,
		},
		{
			id: 'managers',
			title: t('seasonChecklist.steps.managers.title'),
			status: skipped.includes('managers')
				? t('seasonChecklist.steps.managers.skipped')
				: t('seasonChecklist.steps.managers.status', {
					active: tally.ACTIVE,
					invited: tally.INVITED + tally.EXPIRED,
					missing: tally.NONE,
				}),
			body: t('seasonChecklist.steps.managers.body'),
			action: t('seasonChecklist.steps.managers.action', { count: tally.NONE }),
			run: () => navigate(tabPath(season.id, 'teams')),
			// Expired invites still count as asked: the Teams screen offers the resend.
			done: skipped.includes('managers') || (teams.length > 0 && tally.NONE === 0),
			skip: { label: t('seasonChecklist.steps.managers.skip'), run: skip('managers') },
		},
		{
			id: 'schedule',
			title: t('seasonChecklist.steps.schedule.title'),
			status: games.length > 0
				? t('seasonChecklist.steps.schedule.status', { count: games.length })
				: t('seasonChecklist.steps.schedule.none'),
			body: t('seasonChecklist.steps.schedule.body'),
			action: t('seasonChecklist.steps.schedule.action'),
			run: () => navigate(viewPath(season.id, 'games', 'generate')),
			instead: {
				label: t('seasonChecklist.steps.schedule.import'),
				run: () => navigate(viewPath(season.id, 'games', 'import')),
			},
			done: games.length > 0,
		},
		{
			id: 'dates',
			title: t('seasonChecklist.steps.dates.title'),
			status: games.length > 0
				? t('seasonChecklist.steps.dates.status', { undated: undated.length, total: games.length })
				: t('seasonChecklist.steps.dates.none'),
			body: t('seasonChecklist.steps.dates.body'),
			action: t('seasonChecklist.steps.dates.action'),
			// Send the manager to the earliest round that still has a gap.
			run: () => navigate(datesPath(season.id, Math.min(...undated.map((game) => game.round ?? 0)))),
			done: games.length > 0 && undated.length === 0,
		},
		{
			// Starting and showing it are one decision: a season that only started
			// would stay out of sight without anyone saying so.
			id: 'start',
			title: t('seasonChecklist.steps.start.title'),
			status: t('seasonChecklist.steps.start.none'),
			body: t('seasonChecklist.steps.start.body'),
			action: t('seasonHub.start.action'),
			run: () => navigate(viewPath(season.id, 'home', 'start')),
			done: season.status !== SeasonStatus.DRAFT,
		},
	];

	return (
		<SetupChecklist
			steps={steps}
			title={t('seasonChecklist.title')}
			guide={{ to: '/docs/zacinate-jako-manazer-sezony', label: t('seasonChecklist.guide') }}
		/>
	);
}
