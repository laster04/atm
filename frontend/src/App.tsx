import { lazy, Suspense, useEffect, type ComponentType } from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation } from 'react-router-dom';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from './store';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import { PublicLayout } from './components/public';
import Landing from './pages/Landing';
import './index.css';

import { Toaster } from "@components/base/toaster.tsx";
import ErrorBoundary from './components/ErrorBoundary';
import CookieConsent from './components/CookieConsent';
import PageLoading from './components/PageLoading';
import { leaveServedPage } from './utils/servedPage';
import i18n, { changeLanguage } from './i18n';
import { LOCALIZED, languageAt } from './i18n/localized';

/** One page of an area whose pages are loaded together. */
const page = <M extends object>(area: () => Promise<M>, name: keyof M) =>
  lazy(async () => ({ default: (await area())[name] as ComponentType }));

// Only the shell and the landing page come with the first download; every other
// page is fetched when it is opened. The management areas alone are more than
// half of the app, and a visitor or a search engine never needs them.
const Leagues = lazy(() => import('./pages/Leagues'));
const LeagueDetail = lazy(() => import('./pages/LeagueDetail'));
const Seasons = lazy(() => import('./pages/Seasons'));
const SeasonDetail = lazy(() => import('./pages/SeasonDetail'));
const Teams = lazy(() => import('./pages/Teams'));
const TeamDetail = lazy(() => import('./pages/TeamDetail'));
const Players = lazy(() => import('./pages/Players'));
const PlayerDetail = lazy(() => import('./pages/PlayerDetail'));
const Games = lazy(() => import('./pages/Games'));
const GameDetail = lazy(() => import('./pages/GameDetail/Screen'));
const Tournaments = lazy(() => import('./pages/Tournaments'));
const TournamentSeriesDetail = lazy(() => import('./pages/Tournaments/SeriesDetail'));
const TournamentDetail = lazy(() => import('./pages/TournamentDetail'));
const TournamentGameDetail = lazy(() => import('./pages/TournamentGameDetail/Screen'));
const Stats = lazy(() => import('./pages/Stats'));
const About = lazy(() => import('./pages/About'));
const Docs = lazy(() => import('./pages/Docs'));
const Organisers = lazy(() => import('./pages/Organisers'));
const Updates = lazy(() => import('./pages/Updates'));
const Contact = lazy(() => import('./pages/Contact'));
const Company = lazy(() => import('./pages/Company'));
const Privacy = lazy(() => import('./pages/Privacy'));
const Terms = lazy(() => import('./pages/Terms'));
const NotFound = lazy(() => import('./pages/NotFound'));

const Home = lazy(() => import('./pages/Home'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const Activate = lazy(() => import('./pages/Activate'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Invite = lazy(() => import('./pages/Invite'));

const Registration = lazy(() => import('./pages/Registration'));
const RegistrationStatus = lazy(() => import('./pages/Registration/StatusScreen'));
const RegistrationPoster = lazy(() => import('./pages/Registration/PosterScreen'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Scorer = lazy(() => import('./pages/Scorer'));
const TournamentScorer = page(() => import('./pages/Scorer'), 'TournamentScorer');

const teamManager = () => import('./pages/TeamManager');
const TeamManagerLayout = page(teamManager, 'TeamManagerLayout');
const TeamManagerIndex = page(teamManager, 'TeamManagerIndex');
const MyTeamsPage = page(teamManager, 'MyTeamsPage');
const TeamDetailPage = page(teamManager, 'TeamDetailPage');
const TeamWorkspace = page(teamManager, 'TeamWorkspace');
const TeamManagerMatchPage = page(teamManager, 'TeamManagerMatchPage');
const TeamManagerEventPage = page(teamManager, 'TeamManagerEventPage');
const TeamManagerPlayerDetailPage = page(teamManager, 'TeamManagerPlayerDetailPage');
const GameStatistic = lazy(() => import('./pages/Admin/components/games/GameStatistic'));

const seasonManager = () => import('./pages/SeasonManager');
const SeasonManagerLayout = page(seasonManager, 'SeasonManagerLayout');
const SeasonManagerIndex = page(seasonManager, 'SeasonManagerIndex');
const MySeasonsPage = page(seasonManager, 'MySeasonsPage');
const SeasonManagePage = page(seasonManager, 'SeasonManagePage');
const SeasonWorkspace = page(seasonManager, 'SeasonWorkspace');
const SeasonManagerMatchPage = page(seasonManager, 'SeasonManagerMatchPage');

const tournamentManagement = () => import('./pages/TournamentManagement');
const TournamentManagementLayout = page(tournamentManagement, 'TournamentManagementLayout');
const TournamentManagementIndex = page(tournamentManagement, 'TournamentManagementIndex');
const SeriesListPage = page(tournamentManagement, 'SeriesListPage');
const SeriesDetailPage = page(tournamentManagement, 'SeriesDetailPage');
const TournamentManagePage = page(tournamentManagement, 'TournamentManagePage');

const admin = () => import('./pages/Admin');
const AdminLayout = page(admin, 'AdminLayout');
const OverviewPage = page(admin, 'OverviewPage');
const PaymentsPage = page(admin, 'PaymentsPage');
const PricingPage = page(admin, 'PricingPage');
const UsersPage = page(admin, 'UsersPage');
const AuditPage = page(admin, 'AuditPage');
const LeaguesPage = page(admin, 'LeaguesPage');
const SeasonsPage = page(admin, 'SeasonsPage');
const PlayersPage = page(admin, 'PlayersPage');
const PlayerDetailPage = page(admin, 'PlayerDetailPage');
const GamesPage = page(admin, 'GamesPage');
const SupportPage = page(admin, 'SupportPage');

/**
 * The account pages — sign-in, registration, activation, invites — keep the
 * original navbar. The public part has its own shell (PublicLayout) and the
 * manager shells bring their own chrome, so neither is wrapped here.
 */
function AccountShell() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto px-2 py-3">
        <ErrorBoundary>
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

function AppContent() {
  const { pathname } = useLocation();
  useEffect(() => leaveServedPage(pathname), [pathname]);
  // Going back to an address written in another language brings that language back.
  useEffect(() => {
    const language = languageAt(pathname);
    if (language && language !== i18n.language) void changeLanguage(language);
  }, [pathname]);

  return (
    <>
      <Toaster />
      <CookieConsent />
      <Suspense fallback={<PageLoading />}>
        <Routes>
          {Object.values(LOCALIZED.home).map((path) => <Route key={path} path={path} element={<Landing />} />)}
          {/* Printed and pinned up, so without the site's header and footer. */}
          <Route path="/prihlaska/:kind/:id/plakat" element={<RegistrationPoster />} />
          {/* Kept on a phone at the rink by someone without an account: the app's own bar only. */}
          <Route path="/zapis/:token" element={<Scorer />} />
          <Route path="/zapis/t/:token" element={<TournamentScorer />} />

          {/* A player's own link: answers without an account, no site chrome. */}
          <Route path="/dochazka/:token" element={<Attendance />} />

          {/* Public part: readable signed out, one header and footer for all. */}
          <Route element={<PublicLayout />}>
            <Route path="/leagues" element={<Leagues />} />
            {/* Records open at a readable address and at the older one with an id (hooks/useRecordAddress.ts). */}
            <Route path="/leagues/:league" element={<LeagueDetail />} />
            <Route path="/leagues/:league/:season" element={<SeasonDetail />} />
            <Route path="/seasons" element={<Seasons />} />
            <Route path="/season-detail/:id" element={<SeasonDetail />} />
            <Route path="/teams" element={<Teams />} />
            <Route path="/teams/:id" element={<TeamDetail />} />
            <Route path="/players" element={<Players />} />
            <Route path="/players/:id" element={<PlayerDetail />} />
            <Route path="/games" element={<Games />} />
            <Route path="/games/:id" element={<GameDetail />} />
            <Route path="/stats" element={<Stats />} />
            <Route path="/about" element={<About />} />
            {Object.values(LOCALIZED.forLeagues).map((path) => <Route key={path} path={path} element={<Organisers kind="leagues" />} />)}
            {Object.values(LOCALIZED.forTournaments).map((path) => <Route key={path} path={path} element={<Organisers kind="tournaments" />} />)}
            <Route path="/docs" element={<Docs />} />
            <Route path="/docs/:slug" element={<Docs />} />
            <Route path="/updates" element={<Updates />} />
            <Route path="/updates/roadmap" element={<Updates />} />
            <Route path="/contact" element={<Contact />} />
            {Object.values(LOCALIZED.company).map((path) => <Route key={path} path={path} element={<Company />} />)}
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/terms" element={<Terms />} />
            <Route path="/prihlaska/stav/:token" element={<RegistrationStatus />} />
            <Route path="/prihlaska/:kind/:id" element={<Registration />} />
            <Route path="/tournaments" element={<Tournaments />} />
            <Route path="/tournaments/:series" element={<TournamentSeriesDetail />} />
            <Route path="/tournaments/:series/:tournament" element={<TournamentDetail />} />
            <Route path="/tournament/games/:id" element={<TournamentGameDetail />} />
            <Route path="/tournament/:id" element={<TournamentDetail />} />
            {/* Signed in only; the page sends anyone else to the landing page. */}
            <Route path="/dashboard" element={<Home />} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route element={<AccountShell />}>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/activate/:token" element={<Activate />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password/:token" element={<ResetPassword />} />
            <Route path="/invite/:token" element={<Invite />} />
          </Route>

          <Route path="/team-management" element={<TeamManagerLayout />}>
            <Route index element={<TeamManagerIndex />} />
            <Route path="my-teams" element={<MyTeamsPage />} />
            <Route path=":id" element={<TeamWorkspace />}>
              <Route index element={<TeamDetailPage />} />
              <Route path="game/:gameId" element={<TeamManagerMatchPage />} />
              <Route path="event/:eventId" element={<TeamManagerEventPage />} />
              <Route path="player/:playerId" element={<TeamManagerPlayerDetailPage />} />
            </Route>
            <Route path="game-statistic/:id" element={<GameStatistic />} />
          </Route>
          <Route path="/season-management" element={<SeasonManagerLayout />}>
            <Route index element={<SeasonManagerIndex />} />
            <Route path="my-seasons" element={<MySeasonsPage />} />
            <Route path=":id" element={<SeasonWorkspace />}>
              <Route index element={<SeasonManagePage />} />
              <Route path="game/:gameId" element={<SeasonManagerMatchPage />} />
            </Route>
          </Route>
          <Route path="/tournament-management" element={<TournamentManagementLayout />}>
            <Route index element={<TournamentManagementIndex />} />
            <Route path="series" element={<SeriesListPage />} />
            <Route path="series/:id" element={<SeriesDetailPage />} />
            <Route path="tournament/:id" element={<TournamentManagePage />} />
          </Route>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="users" element={<UsersPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="leagues" element={<LeaguesPage />} />
            <Route path="seasons" element={<SeasonsPage />} />
            <Route path="players" element={<PlayersPage />} />
            <Route path="players/:id" element={<PlayerDetailPage />} />
            <Route path="games" element={<GamesPage />} />
            {/* The old More tab; every section is in the menu now. */}
            <Route path="more" element={<Navigate to="/admin" replace />} />
            <Route path="support" element={<SupportPage />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}

function App() {
  return (
    <Provider store={store}>
      <PersistGate loading={null} persistor={persistor}>
        <AuthProvider>
          <BrowserRouter>
            <AppContent />
          </BrowserRouter>
        </AuthProvider>
      </PersistGate>
    </Provider>
  );
}

export default App;
