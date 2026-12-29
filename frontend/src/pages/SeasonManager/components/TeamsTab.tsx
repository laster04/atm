import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardSignature, LayoutGrid, MoreVertical, Plus, Send, Trash2, UserPlus, X } from 'lucide-react';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { inviteApi, teamApi } from '@/services/api';
import type { ManagerInvite, ManagerInviteSent, Team } from '@types';
import TeamCrest from '@components/public/TeamCrest';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@components/base/dropdown-menu';
import InviteManagerSheet from '@/components/invite/InviteManagerSheet';
import { invitesByTarget, managerState, sentAgo, type ManagerState } from '@/components/invite/inviteState';
import { Empty, IconRow, rows, Section } from '@/components/manager/ui';
import ConfirmDialog from '@/pages/Admin/components/list/ConfirmDialog';
import TeamFormModal, { type TeamFormData } from '@/pages/Admin/components/teams/TeamFormModal';
import { useSeason } from '../workspace';
import Shell, { headerAction, TabHeader, viewPath } from './Shell';
import { SEASON_ACCENT } from './util';

/** Teams nobody runs yet come first. */
const ORDER: Record<ManagerState, number> = { NONE: 0, EXPIRED: 1, INVITED: 2, ACTIVE: 3 };

const messageOf = (err: unknown, fallback: string) =>
	(err as AxiosError<{ error: string }>).response?.data?.error || fallback;

/** Who plays, who runs each team, and how teams get in. */
export default function TeamsTab() {
	const { t, i18n } = useTranslation();
	const { season, teams, invites, registrations, tables, archived, setTeams, setInvites } = useSeason();
	/** The team being invited for, and the result when the sheet shows a sent invite. */
	const [sheet, setSheet] = useState<{ team: Team; sent?: ManagerInviteSent } | null>(null);
	const [deleting, setDeleting] = useState<Team | null>(null);

	const [params, setParams] = useSearchParams();
	const adding = params.get('add') === '1' && !archived;
	const setAdding = (next: boolean) =>
		setParams((prev) => {
			if (next) prev.set('add', '1');
			else prev.delete('add');
			return prev;
		}, { replace: true });

	const list = useMemo(() => {
		const inviteFor = invitesByTarget(invites, 'teamId');
		return teams
			.map((team) => {
				const invite = inviteFor.get(team.id);
				return { team, invite, state: managerState(team.managerId ?? team.manager?.id, invite) };
			})
			.sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.team.name.localeCompare(b.team.name, i18n.language));
	}, [teams, invites, i18n.language]);
	const managed = list.filter(({ state }) => state === 'ACTIVE').length;

	const handleCreate = async (data: TeamFormData) => {
		try {
			const res = await teamApi.create(season.id, { name: data.name, logo: data.logo });
			setTeams([...teams, res.data]);
			setAdding(false);
		} catch (err) {
			toast.error(messageOf(err, t('seasonManagement.teams.createError')));
		}
	};

	const handleDelete = async (team: Team) => {
		try {
			await teamApi.delete(team.id);
			setTeams(teams.filter((other) => other.id !== team.id));
		} catch (err) {
			const body = (err as AxiosError<{ error: string; code?: string; games?: number }>).response?.data;
			// A team with games stays: its results are part of everyone's table.
			toast.error(
				body?.code === 'TEAM_HAS_GAMES'
					? t('seasonManagement.teams.deleteHasGames', { count: body.games ?? 0, team: team.name })
					: body?.error || t('seasonManagement.teams.deleteError')
			);
		}
	};

	const replaceInvite = (invite: ManagerInvite) =>
		setInvites([invite, ...invites.filter((i) => i.teamId !== invite.teamId)]);

	const resend = async (team: Team, invite: ManagerInvite) => {
		try {
			const res = await inviteApi.resend(invite.id);
			replaceInvite(res.data.invite);
			setSheet({ team, sent: res.data });
		} catch (err) {
			toast.error(messageOf(err, t('invites.actions.resendError')));
		}
	};

	const cancel = async (invite: ManagerInvite) => {
		try {
			await inviteApi.cancel(invite.id);
			setInvites(invites.filter((i) => i.id !== invite.id));
		} catch (err) {
			toast.error(messageOf(err, t('invites.actions.cancelError')));
		}
	};

	const statusLine = ({ team, invite, state }: (typeof list)[number]) => {
		if (state === 'ACTIVE') return team.manager?.name;
		if (state === 'INVITED' && invite) return t('invites.status.invited', { when: sentAgo(invite.sentAt, i18n.language), email: invite.email });
		if (state === 'EXPIRED' && invite) return t('invites.status.expired', { email: invite.email });
		return t('invites.status.noManager');
	};

	const inviteButton = ({ team, invite, state }: (typeof list)[number]) => {
		// Someone asked lately is left alone; the menu still has the resend.
		if (state === 'ACTIVE' || state === 'INVITED' || archived) return null;
		const [label, run] = state === 'NONE' || !invite
			? [t('invites.actions.invite'), () => setSheet({ team })] as const
			: [t('invites.actions.resend'), () => void resend(team, invite)] as const;
		return (
			<button
				type="button"
				onClick={run}
				aria-label={`${label}: ${team.name}`}
				className={`h-11 shrink-0 rounded-[10px] px-3 text-[14.5px] font-bold ${
					state === 'NONE' ? 'bg-[color:var(--team)] text-[color:var(--team-ink)]' : 'border border-slate-300 bg-card'
				}`}
			>
				{label}
			</button>
		);
	};

	// After one invite, offer the next team nobody has been asked to run yet.
	const nextUninvited = (current: Team) =>
		list.find(({ team, state }) => team.id !== current.id && state === 'NONE')?.team ?? null;

	const groups = tables.filter((table) => table.group).length;
	const formState = registrations && [
		registrations.lifecycle === 'DRAFT' ? t('seasonHub.teams.formDraft') : t(`registrations.lifecycle.${registrations.lifecycle}`),
		registrations.capacity.waitlisted > 0 && t('seasonHub.teams.waitlisted', { count: registrations.capacity.waitlisted }),
	].filter(Boolean).join(' · ');

	return (
		<Shell
			tab="teams"
			replace
			header={
				<TabHeader
					title={t('seasonHub.nav.teams')}
					action={!archived && (
						<button type="button" onClick={() => setAdding(true)} className={headerAction} aria-label={t('seasonManagement.teams.add')}>
							<Plus className="size-[18px]" strokeWidth={2.5} aria-hidden />
							{t('teamManagement.pwa.add')}
						</button>
					)}
				/>
			}
		>
			<div className="flex flex-col gap-[22px]">
				{list.length === 0 ? (
					<Empty>{t(archived ? 'seasonHub.home.archived' : 'seasonManagement.teams.empty')}</Empty>
				) : (
					<Section title={t('seasonHub.teams.managed', { count: list.length, managed })}>
						<div className="flex h-3 gap-1" aria-hidden>
							{list.map((_, index) => (
								<span key={index} className={`flex-1 rounded ${index < managed ? 'bg-[color:var(--team)]' : 'border-[1.5px] border-slate-400 bg-card'}`} />
							))}
						</div>
						<div className={rows}>
							{list.map((entry) => {
								const { team, invite, state } = entry;
								const players = team._count?.players ?? team.players?.length ?? 0;
								return (
									<div key={team.id} className="flex min-h-16 items-center gap-1 py-2 pl-3 pr-1">
										<Link to={`/team-management/${team.id}`} className="flex min-w-0 flex-1 items-center gap-3">
											<TeamCrest team={team} size={42} />
											<span className="flex min-w-0 flex-1 flex-col">
												<span className="text-base font-bold leading-snug">{team.name}</span>
												<span className={`break-words text-sm ${state === 'ACTIVE' ? 'text-subtle-foreground' : 'text-warning-strong'}`}>{statusLine(entry)}</span>
											</span>
											{state === 'ACTIVE' && (
												<span className="shrink-0 text-sm text-subtle-foreground">{t('teamManagement.pwa.playerCount', { count: players })}</span>
											)}
										</Link>
										{inviteButton(entry)}
										{!archived && (
											<DropdownMenu>
												<DropdownMenuTrigger asChild>
													<button
														type="button"
														className="flex h-11 w-10 shrink-0 items-center justify-center text-subtle-foreground"
														aria-label={t('seasonManagement.teams.menuLabel', { team: team.name })}
													>
														<MoreVertical className="size-5" aria-hidden />
													</button>
												</DropdownMenuTrigger>
												<DropdownMenuContent align="end">
													{invite && (state === 'INVITED' || state === 'EXPIRED') && (
														<>
															<DropdownMenuItem onSelect={() => void resend(team, invite)}>
																<Send className="size-4" aria-hidden />
																{t('invites.actions.resend')}
															</DropdownMenuItem>
															<DropdownMenuItem onSelect={() => void cancel(invite)}>
																<X className="size-4" aria-hidden />
																{t('invites.actions.cancel')}
															</DropdownMenuItem>
														</>
													)}
													{state === 'NONE' && (
														<DropdownMenuItem onSelect={() => setSheet({ team })}>
															<UserPlus className="size-4" aria-hidden />
															{t('invites.actions.inviteManager')}
														</DropdownMenuItem>
													)}
													<DropdownMenuItem onSelect={() => setDeleting(team)} className="text-destructive-strong">
														<Trash2 className="size-4" aria-hidden />
														{t('seasonManagement.teams.delete')}
													</DropdownMenuItem>
												</DropdownMenuContent>
											</DropdownMenu>
										)}
									</div>
								);
							})}
						</div>
					</Section>
				)}

				{!archived && (
					<Section title={t('seasonHub.teams.whoPlays')}>
						<div className={rows}>
							<IconRow
								icon={ClipboardSignature}
								title={t('registrations.title')}
								text={formState || t('registrations.hint')}
								count={registrations?.capacity.pending}
								to={viewPath(season.id, 'teams', 'registrations')}
							/>
							<IconRow
								icon={LayoutGrid}
								title={t('seasonManagement.divisions.title')}
								text={groups > 0 ? t('seasonHub.teams.groups', { count: groups }) : t('seasonHub.teams.noGroups')}
								to={teams.length > 0 ? viewPath(season.id, 'teams', 'groups') : undefined}
							/>
						</div>
					</Section>
				)}
			</div>

			{adding && <TeamFormModal onSubmit={handleCreate} onClose={() => setAdding(false)} />}

			{deleting && (
				<ConfirmDialog
					title={t('seasonManagement.teams.deleteTitle', { team: deleting.name })}
					description={t('seasonManagement.teams.deleteDescription')}
					confirmLabel={t('seasonManagement.teams.deleteConfirm')}
					tone="danger"
					onConfirm={() => handleDelete(deleting)}
					onClose={() => setDeleting(null)}
				/>
			)}

			{sheet && (() => {
				const next = nextUninvited(sheet.team);
				return (
					<InviteManagerSheet
						// A new key per team resets the form when "invite next" moves on.
						key={sheet.team.id}
						target={{ kind: 'TEAM', id: sheet.team.id, name: sheet.team.name }}
						accent={SEASON_ACCENT}
						currentManagerName={sheet.team.manager?.name}
						sent={sheet.sent}
						next={next ? { label: t('invites.sent.inviteNext', { team: next.name }), onClick: () => setSheet({ team: next }) } : null}
						onSent={(result) => replaceInvite(result.invite)}
						onClose={() => setSheet(null)}
					/>
				);
			})()}
		</Shell>
	);
}
