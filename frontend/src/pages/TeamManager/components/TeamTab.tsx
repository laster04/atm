import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, CircleHelp, Code2, Globe, MessageCircle, Palette, Send, Trophy, UserCog, type LucideIcon } from 'lucide-react';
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
import { card, rows, Section } from './ui';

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

	const row = (icon: LucideIcon, title: string, text: string, to?: string) => {
		const Icon = icon;
		const content = (
			<>
				<span className="flex size-[42px] shrink-0 items-center justify-center rounded-lg bg-[color:var(--team-soft)] text-[color:var(--team-text)]">
					<Icon className="size-[22px]" aria-hidden />
				</span>
				<span className="flex min-w-0 flex-1 flex-col">
					<span className="text-base font-bold">{title}</span>
					<span className="text-sm text-subtle-foreground">{text}</span>
				</span>
				{to && <ChevronRight className="size-[18px] shrink-0 text-subtle-foreground" aria-hidden />}
			</>
		);
		const className = 'flex min-h-[66px] items-center gap-3 px-3.5 py-2.5';
		return to ? <Link key={title} to={to} className={className}>{content}</Link> : <div key={title} className={className}>{content}</div>;
	};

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
						{row(Palette, t('teamHub.team.look'), t('teamHub.team.lookHint'), tabPath(team.id, 'team', 'view=look'))}
						{row(MessageCircle, t('teamManagement.chat.title'), t(team.chatUrl ? 'teamHub.team.chatOn' : 'teamHub.team.chatOff'), tabPath(team.id, 'team', 'view=chat'))}
						{team.season && row(Code2, t('teamHub.team.web'), t('teamHub.team.webHint'), tabPath(team.id, 'team', 'view=web'))}
					</div>
				</Section>

				<Section title={t('teamHub.team.competition')}>
					<div className={rows}>
						{team.season && row(Trophy, t('teamHub.team.table'), t('teamHub.team.tableHint'), `/season-detail/${team.season.id}?tab=standings`)}
						{row(Globe, t('teamHub.team.publicPage'), t('teamHub.team.publicPageHint'), `/teams/${team.id}`)}
						{row(UserCog, t('invites.teamCard.title'), team.manager?.name ?? t('invites.status.noManager'), canInvite ? tabPath(team.id, 'team', 'view=manager') : undefined)}
					</div>
				</Section>

				<Section title={t('teamHub.team.support')}>
					<div className={rows}>
						{row(CircleHelp, t('teamHub.team.guide'), t('teamHub.team.guideHint'), '/docs/sprava-tymu')}
						{row(Send, t('teamHub.team.contact'), t('teamHub.team.contactHint'), '/contact')}
					</div>
				</Section>
			</div>
		</Shell>
	);
}
