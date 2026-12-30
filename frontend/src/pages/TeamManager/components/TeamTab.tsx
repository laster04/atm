import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { CircleHelp, Code2, Globe, MessageCircle, Palette, Send, Trophy, UserCog } from 'lucide-react';
import TeamCrest from '@components/public/TeamCrest';
import { useAuth } from '@/context/AuthContext';
import { inviteApi } from '@/services/api';
import { useWorkspace } from '../workspace';
import Shell, { DetailHeader, TabHeader, tabPath } from './Shell';
import TeamChatCard from './TeamChatCard';
import TeamColorPicker from './TeamColorPicker';
import TeamEmbedCard from './TeamEmbedCard';
import TeamLogoCard from './TeamLogoCard';
import TeamManagerCard from './TeamManagerCard';
import { card, IconRow, rows, Section } from './ui';
import { seasonPath, teamPath } from '@/utils/addresses';

/** The team itself: how it looks, where it talks and plays, and where to get help. */
export default function TeamTab() {
	const { t } = useTranslation();
	const { team, standing, isOwn, patchTeam } = useWorkspace();
	const { isAdmin, isSeasonManager } = useAuth();
	const [params] = useSearchParams();
	const view = params.get('view');

	// Naming the manager is the season side's call. The team's own manager may
	// also run some other league, so the server's answer decides, not the badge.
	const mayInvite = isAdmin() || (isSeasonManager() && !isOwn);
	const [canInvite, setCanInvite] = useState(false);
	useEffect(() => {
		if (!mayInvite) return;
		inviteApi.getForTeam(team.id).then(() => setCanInvite(true)).catch(() => setCanInvite(false));
	}, [team.id, mayInvite]);

	const views: Record<string, { title: string; content: ReactNode } | undefined> = {
		look: {
			title: t('teamHub.team.look'),
			content: (
				<>
					<TeamColorPicker
						teamId={team.id}
						teamName={team.name}
						initialColor={team.primaryColor}
						points={standing?.points}
						onColorChange={(primaryColor) => patchTeam({ primaryColor })}
					/>
					<TeamLogoCard
						teamId={team.id}
						teamName={team.name}
						color={team.primaryColor}
						initialLogo={team.logo}
						onLogoChange={(logo) => patchTeam({ logo })}
					/>
				</>
			),
		},
		chat: {
			title: t('teamManagement.chat.title'),
			content: <TeamChatCard teamId={team.id} initialUrl={team.chatUrl} onSaved={(chatUrl) => patchTeam({ chatUrl })} />,
		},
		web: team.season && {
			title: t('teamHub.team.web'),
			content: <TeamEmbedCard team={team} seasonId={team.season.id} />,
		},
		manager: canInvite ? { title: t('invites.teamCard.title'), content: <TeamManagerCard team={team} /> } : undefined,
	};
	const open = view ? views[view] : undefined;
	if (open) {
		return (
			<Shell tab="team" header={<DetailHeader fallback={tabPath(team.id, 'team')} backLabel={t('teamHub.nav.team')} title={open.title} />}>
				<div className="flex flex-col gap-4">{open.content}</div>
			</Shell>
		);
	}

	const record = standing && [
		t('teamHub.team.wins', { count: standing.wins }),
		t('teamHub.team.draws', { count: standing.draws }),
		t('teamHub.team.losses', { count: standing.losses }),
	].join(', ');

	return (
		<Shell tab="team" replace header={<TabHeader title={t('teamHub.nav.team')} />}>
			<div className="flex flex-col gap-[22px]">
				<div className={`${card} flex items-center gap-3.5 p-4`}>
					<TeamCrest team={team} size={58} />
					<div className="min-w-0">
						<h2 className="text-xl font-extrabold leading-tight tracking-tight">{team.name}</h2>
						{team.season && <p className="text-sm text-subtle-foreground">{team.season.name}</p>}
						{standing && record && (
							<p className="text-sm text-subtle-foreground">{record} · {t('teamHub.team.points', { count: standing.points })}</p>
						)}
					</div>
				</div>

				<Section title={t('teamHub.team.settings')}>
					<div className={rows}>
						<IconRow icon={Palette} title={t('teamHub.team.look')} text={t('teamHub.team.lookHint')} to={tabPath(team.id, 'team', 'view=look')} />
						<IconRow icon={MessageCircle} title={t('teamManagement.chat.title')} text={t(team.chatUrl ? 'teamHub.team.chatOn' : 'teamHub.team.chatOff')} to={tabPath(team.id, 'team', 'view=chat')} />
						{team.season && <IconRow icon={Code2} title={t('teamHub.team.web')} text={t('teamHub.team.webHint')} to={tabPath(team.id, 'team', 'view=web')} />}
					</div>
				</Section>

				<Section title={t('teamHub.team.competition')}>
					<div className={rows}>
						{team.season && <IconRow icon={Trophy} title={t('teamHub.team.table')} text={t('teamHub.team.tableHint')} to={`${seasonPath(team.season)}?tab=standings`} />}
						<IconRow icon={Globe} title={t('teamHub.team.publicPage')} text={t('teamHub.team.publicPageHint')} to={teamPath(team)} />
						<IconRow icon={UserCog} title={t('invites.teamCard.title')} text={team.manager?.name ?? t('invites.status.noManager')} to={canInvite ? tabPath(team.id, 'team', 'view=manager') : undefined} />
					</div>
				</Section>

				<Section title={t('teamHub.team.support')}>
					<div className={rows}>
						<IconRow icon={CircleHelp} title={t('teamHub.team.guide')} text={t('teamHub.team.guideHint')} to="/docs/sprava-tymu" />
						<IconRow icon={Send} title={t('teamHub.team.contact')} text={t('teamHub.team.contactHint')} to="/contact" />
					</div>
				</Section>
			</div>
		</Shell>
	);
}
