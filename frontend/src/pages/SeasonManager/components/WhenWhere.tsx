import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { gameApi } from '@/services/api';
import { GameStatus, type Game } from '@types';
import { lineButton, mainButton } from '@/components/manager/ui';
import { useSeason } from '../workspace';
import { fromLocalInput, toLocalInput } from './util';

/** The day, time and place of one game. */
export default function WhenWhere({ game, onDone }: { game: Game; onDone: () => void }) {
	const { t } = useTranslation();
	const { applyGames } = useSeason();
	const postponed = game.status === GameStatus.POSTPONED;
	const [date, setDate] = useState(postponed ? '' : toLocalInput(game.date));
	const [place, setPlace] = useState(game.location ?? '');
	const [busy, setBusy] = useState(false);

	const save = async (event: React.FormEvent) => {
		event.preventDefault();
		setBusy(true);
		try {
			const res = await gameApi.update(game.id, {
				location: place.trim() || null,
				// A postponed game keeps its old day until it has a new one.
				...(postponed
					? date && { date: fromLocalInput(date), status: GameStatus.SCHEDULED }
					: { date: fromLocalInput(date) }),
			});
			applyGames([res.data]);
			toast.success(t('seasonHub.match.dateSaved'));
			onDone();
		} catch (err) {
			toast.error((err as AxiosError<{ error: string }>).response?.data?.error || t('seasonManagement.dates.saveError'));
			setBusy(false);
		}
	};

	const field = 'h-12 w-full rounded-lg border border-slate-300 bg-card px-3 text-base font-normal';
	return (
		<form onSubmit={(event) => void save(event)} className="flex flex-col gap-3 p-3.5">
			<label className="flex flex-col gap-1.5 text-sm font-semibold">
				{t('seasonHub.match.dateField')}
				<input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
			</label>
			<label className="flex flex-col gap-1.5 text-sm font-semibold">
				{t('seasonHub.match.placeField')}
				<input type="text" value={place} maxLength={200} onChange={(e) => setPlace(e.target.value)} className={field} />
			</label>
			<div className="grid grid-cols-2 gap-2.5">
				<button type="button" onClick={onDone} className={lineButton}>{t('common.cancel')}</button>
				<button type="submit" disabled={busy} className={mainButton}>{t('common.save')}</button>
			</div>
		</form>
	);
}
