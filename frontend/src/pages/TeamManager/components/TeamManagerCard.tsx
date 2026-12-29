import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Send, UserPlus } from 'lucide-react';
import { AxiosError } from 'axios';
import { inviteApi } from '@/services/api';
import InviteManagerSheet from '@/components/invite/InviteManagerSheet';
import { sentAgo } from '@/components/invite/inviteState';
import { SEASON_ACCENT } from '@/pages/SeasonManager/components/util';
import type { ManagerInvite, ManagerInviteSent, Team } from '@types';

/** Who manages the team, and inviting someone else: the season side's call. */
export default function TeamManagerCard({ team }: { team: Team }) {
	const { t, i18n } = useTranslation();
	const [invite, setInvite] = useState<ManagerInvite | null>(null);
	const [sheet, setSheet] = useState<{ sent?: ManagerInviteSent } | null>(null);
	const [inviteError, setInviteError] = useState('');

	useEffect(() => {
		inviteApi.getForTeam(team.id)
			.then((res) => setInvite(res.data))
			.catch(() => setInviteError(t('teamHub.team.managerError')));
	}, [team.id, t]);

	const resend = async () => {
		if (!invite) return;
		setInviteError('');
		try {
			const res = await inviteApi.resend(invite.id);
			setInvite(res.data.invite);
			setSheet({ sent: res.data });
		} catch (err) {
			const axiosError = err as AxiosError<{ error: string }>;
			setInviteError(axiosError.response?.data?.error || t('invites.actions.resendError'));
		}
	};

	const cancel = async () => {
		if (!invite) return;
		setInviteError('');
		try {
			await inviteApi.cancel(invite.id);
			setInvite(null);
		} catch (err) {
			const axiosError = err as AxiosError<{ error: string }>;
			setInviteError(axiosError.response?.data?.error || t('invites.actions.cancelError'));
		}
	};

	return (
		<div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
			<p className="text-sm">
					{team.manager
						? t('invites.teamCard.current', { name: team.manager.name, email: team.manager.email })
						: t('invites.status.noManager')}
				</p>
				{invite && (
					<div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
						<p className="text-[13px] leading-snug text-amber-900">
							{invite.status === 'EXPIRED'
								? t('invites.status.expired', { email: invite.email })
								: t('invites.status.invited', { when: sentAgo(invite.sentAt, i18n.language), email: invite.email })}
						</p>
						<div className="flex gap-2">
							<button
								type="button"
								onClick={() => void resend()}
								className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg bg-card text-[13px] font-semibold"
							>
								<Send className="size-3.5" aria-hidden />
								{t('invites.actions.resend')}
							</button>
							<button
								type="button"
								onClick={() => void cancel()}
								className="h-10 flex-1 rounded-lg text-[13px] font-semibold text-amber-900"
							>
								{t('invites.actions.cancel')}
							</button>
						</div>
					</div>
				)}
				<button
					type="button"
					onClick={() => setSheet({})}
					className="flex h-11 items-center justify-center gap-2 rounded-[10px] text-[14.5px] font-semibold text-white"
					style={{ backgroundColor: SEASON_ACCENT }}
				>
					<UserPlus className="size-4" aria-hidden />
					{team.manager ? t('invites.teamCard.change') : t('invites.actions.inviteManager')}
				</button>
			{inviteError && <p role="alert" className="text-sm text-destructive-strong">{inviteError}</p>}

			{sheet && (
				<InviteManagerSheet
					target={{ kind: 'TEAM', id: team.id, name: team.name }}
					accent={SEASON_ACCENT}
					currentManagerName={team.manager?.name}
					sent={sheet.sent}
					onSent={(result) => setInvite(result.invite)}
					onClose={() => setSheet(null)}
				/>
			)}
		</div>
	);
}
