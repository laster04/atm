import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useGoBack } from '@/hooks';
import { useTranslation } from 'react-i18next';
import {
	ArrowLeft,
	Home,
	Users,
	BarChart3,
	CalendarDays,
	Settings,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { teamApi, playerApi, seasonApi } from '@/services/api';
import { Button } from '@components/base/button';
import type { Player, Standing, Team } from '@types';
import OverviewTab from './components/OverviewTab';
import RosterTab from './components/RosterTab';
import ScheduleTab from './components/ScheduleTab';
import EventsTab from './components/EventsTab';
import SettingsTab from './components/SettingsTab';
import TeamChecklist from './components/TeamChecklist';

type TabType = 'overview' | 'roster' | 'schedule' | 'events' | 'settings';
const TAB_IDS: TabType[] = ['overview', 'roster', 'schedule', 'events', 'settings'];

export default function Detail() {
	const { id } = useParams<{ id: string }>();
	const { t } = useTranslation();
	const { canManageTeam, isAdmin, user } = useAuth();

	// The tab lives in the URL, so returning from a player or game screen lands
	// on the tab that opened it. Switching replaces the entry: back still leaves
	// the team rather than walking through its tabs.
	const [searchParams, setSearchParams] = useSearchParams();
	const tabParam = searchParams.get('tab') as TabType | null;
	const activeTab: TabType = tabParam && TAB_IDS.includes(tabParam) ? tabParam : 'overview';
	const setActiveTab = (tab: TabType) => {
		setSearchParams((params) => {
			if (tab === 'overview') params.delete('tab');
			else params.set('tab', tab);
			return params;
		}, { replace: true });
	};
	const [team, setTeam] = useState<Team | null>(null);
	const [players, setPlayers] = useState<Player[]>([]);
	const [standing, setStanding] = useState<Standing | undefined>();
	const [loading, setLoading] = useState(false);
	const [localColor, setLocalColor] = useState<string | null | undefined>(null);

	useEffect(() => {
		if (!id) return;
		setLoading(true);
		Promise.all([
			teamApi.getById(id),
			playerApi.getByTeam(id)
		])
			.then(([teamRes, playersRes]) => {
				setTeam(teamRes.data);
				setPlayers(playersRes.data);
				setLocalColor(teamRes.data.primaryColor);
			})
			.catch((err) => console.error(err))
			.finally(() => setLoading(false));
	}, [id]);

	useEffect(() => {
		const fetchData = async () => {
			if (!team || !team.season) return;
			try {
				const standingsRes = await seasonApi.getTeamStanding(team.season.id, team.id);
				setStanding(standingsRes.data);
			} catch (error) {
				console.error('Failed to fetch season data:', error);
			}
		};
		fetchData();
	}, [team]);

	// Reached from three places now — the manager's own team list, a season's
	// Teams tab, and a deep link — so the caller's history is the right
	// destination, and the team list when there is none.
	const handleBack = useGoBack('/team-management/my-teams');

	const tabs = [
		{ id: 'overview' as TabType, icon: Home, label: t('teamManagement.pwa.tabs.overview') },
		{ id: 'roster' as TabType, icon: Users, label: t('teamManagement.pwa.tabs.roster') },
		{ id: 'schedule' as TabType, icon: BarChart3, label: t('teamManagement.pwa.tabs.schedule') },
		{ id: 'events' as TabType, icon: CalendarDays, label: t('teamManagement.pwa.tabs.events') },
		{ id: 'settings' as TabType, icon: Settings, label: t('teamManagement.pwa.tabs.settings') },
	];

	if (loading && !team) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="text-center">{t('teamDetail.loading')}</div>
			</div>
		);
	}

	if (!team) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="text-center">{t('teamDetail.notFound')}</div>
			</div>
		);
	}

	const canManage = canManageTeam(team.managerId);

	if (!canManage) {
		return (
			<div className="min-h-screen flex items-center justify-center">
				<div className="text-center">
					<h1 className="text-2xl font-bold text-red-600">{t('myTeams.accessDenied')}</h1>
					<p className="text-gray-600 mt-2">{t('myTeams.noPrivileges')}</p>
				</div>
			</div>
		);
	}

	return (
		<div className="min-h-screen bg-background flex flex-col lg:flex-row">
			{/* Mobile/Tablet Header */}
			<div
				className="tm-team-header sticky top-0 z-10 text-white border-b shadow-md lg:hidden"
				style={{ backgroundColor: localColor || '#003E7E' }}
			>
				<div className="px-4 py-3">
					<div className="flex items-center gap-3">
						<Button
							variant="ghost"
							size="sm"
							className="text-white hover:bg-white/20 -ml-2"
							onClick={handleBack}
						>
							<ArrowLeft className="size-5" />
						</Button>
						<div className="flex-1 min-w-0">
							<h1 className="text-lg font-bold truncate">{team.name}</h1>
							{team.season && (
								<p className="text-sm opacity-80 truncate">{team.season.name}</p>
							)}
						</div>
					</div>
				</div>
			</div>

			{/* Desktop Sidebar */}
			<div
				className="hidden lg:flex lg:flex-col lg:w-64 text-white border-r shadow-sm"
				style={{ backgroundColor: localColor || '#003E7E' }}
			>
				<div className="p-6 border-b border-white/20">
					<Button
						variant="ghost"
						size="sm"
						className="text-white hover:bg-white/20 -ml-2 mb-4"
						onClick={handleBack}
					>
						<ArrowLeft className="size-5 mr-2" />
						{t('common.back')}
					</Button>
					<h1 className="text-2xl font-bold">{team.name}</h1>
					{team.season && (
						<p className="text-sm opacity-80 mt-2">{team.season.name}</p>
					)}
				</div>

				{/* Desktop Navigation */}
				<nav className="flex-1 p-4 space-y-2">
					{tabs.map((tab) => (
						<button
							key={tab.id}
							data-tour={`team-tab-${tab.id}`}
							onClick={() => setActiveTab(tab.id)}
							className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
								activeTab === tab.id
									? 'bg-white/20 text-white'
									: 'text-white/80 hover:bg-white/10'
							}`}
						>
							<tab.icon className="size-5" />
							<span className="font-medium">{tab.label}</span>
						</button>
					))}
				</nav>
			</div>

			{/* Main Content */}
			<div className="flex-1 flex flex-col">
				{/* Desktop Header - Visible only on desktop */}
				<div className="hidden lg:block border-b bg-card">
					<div className="px-6 py-4">
						<h2 className="text-xl font-semibold text-foreground">
							{tabs.find((tab) => tab.id === activeTab)?.label}
						</h2>
					</div>
				</div>

				{/* Content Area */}
				<div className="tm-content flex-1 overflow-y-auto px-4 pt-4 lg:px-6 lg:py-6">
					{activeTab === 'overview' && (
						<div className="flex flex-col gap-4">
							{/* Setup steps are for the team's own manager, not the season side
							    looking in. */}
							{user && user.id === team.managerId && (
								<TeamChecklist
									team={team}
									players={players}
									color={localColor}
									onTabChange={setActiveTab}
								/>
							)}
							<OverviewTab
								team={team}
								standing={standing}
								playerCount={players.length}
								teamColor={localColor}
								onTabChange={setActiveTab}
							/>
						</div>
					)}
					{activeTab === 'roster' && (
						<RosterTab
							players={players}
							teamId={team.id}
							teamColor={localColor}
							seasonId={team.season?.id}
						/>
					)}
					{activeTab === 'schedule' && (
						<ScheduleTab
							games={team.games || []}
							teamId={team.id}
							teamColor={localColor}
						/>
					)}
					{activeTab === 'events' && (
						<EventsTab
							teamId={team.id}
							teamName={team.name}
							teamColor={localColor}
							seesPayments={isAdmin() || user?.id === team.managerId}
						/>
					)}
					{activeTab === 'settings' && (
						<SettingsTab
							team={team}
							standing={standing}
							onColorChange={setLocalColor}
							onLogoChange={(logo) => setTeam((current) => current && { ...current, logo })}
						/>
					)}
				</div>

				{/* Mobile Bottom Navigation */}
				<div className="tm-bottom-nav lg:hidden">
					<div className="grid grid-cols-5 h-14">
						{tabs.map((tab) => (
							<button
								key={tab.id}
								data-tour={`team-tab-${tab.id}`}
								onClick={() => setActiveTab(tab.id)}
								className={`tm-bottom-nav-item ${
									activeTab === tab.id ? 'is-active' : ''
								}`}
								style={activeTab === tab.id ? { color: localColor || '#003E7E' } : undefined}
							>
								<tab.icon className="size-5" />
								<span className="text-xs font-medium">{tab.label}</span>
							</button>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
