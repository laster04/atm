import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CalendarDays } from 'lucide-react';
import { seasonApi } from '@/services/api';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { SeasonStatus, type Season } from '@types';
import { EmptyState, ListHeader, SearchField } from '@/components/public';
import FilterTabs, { type FilterTab } from '@/components/public/FilterTabs';
import SeasonCard from './components/SeasonCard';

/** `applications`: seasons taking team sign-ups right now. */
type Filter = 'all' | 'applications' | SeasonStatus;

export default function SeasonsScreen() {
	const { t } = useTranslation();
	const [filter, setFilter] = useState<Filter>(SeasonStatus.ACTIVE);
	const [search, setSearch] = useState('');
	const [seasons, setSeasons] = useState<Season[]>([]);
	const [loading, setLoading] = useState(true);

	useDocumentTitle([t('public.seasons.title')]);

	useEffect(() => {
		seasonApi.getAll()
			.then((res) => {
				setSeasons(res.data);
				// Running seasons come first; with none running, show them all.
				if (!res.data.some((season) => season.status === SeasonStatus.ACTIVE)) setFilter('all');
			})
			.catch((error) => console.error(error))
			.finally(() => setLoading(false));
	}, []);

	const tabs: FilterTab<Filter>[] = [
		{ value: 'all', label: t('seasons.filter.all') },
		{ value: SeasonStatus.ACTIVE, label: t('seasons.status.ACTIVE'), dot: 'rgb(var(--success))' },
		{ value: SeasonStatus.COMPLETED, label: t('seasons.status.COMPLETED') },
		{ value: SeasonStatus.DRAFT, label: t('seasons.status.DRAFT') },
		...(seasons.some((season) => season.registrationOpen)
			? [{ value: 'applications' as const, label: t('public.seasons.filterApplications'), dot: 'rgb(var(--success))' }]
			: []),
	];

	const visible = useMemo(() => {
		const term = search.trim().toLowerCase();
		return seasons.filter((season) => {
			if (filter === 'applications' ? !season.registrationOpen : filter !== 'all' && season.status !== filter) return false;
			if (!term) return true;
			return (
				season.name.toLowerCase().includes(term) ||
				(season.league?.name ?? '').toLowerCase().includes(term)
			);
		});
	}, [seasons, filter, search]);

	return (
		<>
			<ListHeader
				title={t('public.seasons.title')}
				subtitle={t('public.seasons.subtitle')}
				crumbs={[{ label: t('public.nav.home'), to: '/' }, { label: t('public.seasons.title') }]}
			/>

			<div className="mx-auto flex max-w-[1600px] flex-col gap-3.5 px-3 py-3.5 sm:gap-5 sm:px-8 sm:py-6">
				<div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-3.5">
					<FilterTabs tabs={tabs} value={filter} onChange={setFilter} />
					<SearchField label={t('public.seasons.searchPlaceholder')} value={search} onChange={setSearch} className="sm:ml-auto sm:w-80" />
				</div>

				{loading ? (
					<div className="grid gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
						{[0, 1, 2].map((key) => (
							<div key={key} className="h-48 animate-pulse rounded-2xl border border-border bg-card" />
						))}
					</div>
				) : visible.length === 0 ? (
					<EmptyState
						icon={<CalendarDays className="size-7" />}
						title={t('seasons.noSeasons')}
						hint={t('public.seasons.emptyHint')}
					/>
				) : (
					<div className="grid gap-3.5 sm:grid-cols-2 sm:gap-5 xl:grid-cols-3">
						{visible.map((season) => (
							<SeasonCard key={season.id} season={season} />
						))}
					</div>
				)}
			</div>
		</>
	);
}
