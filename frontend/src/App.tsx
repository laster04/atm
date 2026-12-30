import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate, useLocation } from 'react-router-dom';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { store, persistor } from './store';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import { PublicLayout } from './components/public';
import Landing from './pages/Landing';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Activate from './pages/Activate';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import Invite from './pages/Invite';
import Leagues from './pages/Leagues';
import LeagueDetail from './pages/LeagueDetail';
import Seasons from './pages/Seasons';
import SeasonDetail from './pages/SeasonDetail';
import TeamDetail from './pages/TeamDetail';
import PlayerDetail from './pages/PlayerDetail';
import { TeamManagerLayout, TeamManagerIndex, MyTeamsPage, TeamDetailPage, TeamWorkspace, TeamManagerMatchPage, TeamManagerEventPage, TeamManagerPlayerDetailPage } from './pages/TeamManager';
import { SeasonManagerLayout, SeasonManagerIndex, MySeasonsPage, SeasonManagePage, SeasonWorkspace, SeasonManagerMatchPage } from './pages/SeasonManager';
import Teams from './pages/Teams';
import Players from './pages/Players';
import Games from './pages/Games';
import GameDetail from './pages/GameDetail/Screen';
import TournamentGameDetail from './pages/TournamentGameDetail/Screen';
import Stats from './pages/Stats';
import About from './pages/About';
import NotFound from './pages/NotFound';
import Updates from './pages/Updates';
import Contact from './pages/Contact';
import Privacy from './pages/Privacy';
import Terms from './pages/Terms';
import Registration from './pages/Registration';
import RegistrationStatus from './pages/Registration/StatusScreen';
import RegistrationPoster from './pages/Registration/PosterScreen';
import Scorer, { TournamentScorer } from './pages/Scorer';
import Attendance from './pages/Attendance';
import Tournaments from './pages/Tournaments';
import TournamentSeriesDetail from './pages/Tournaments/SeriesDetail';
import TournamentDetail from './pages/TournamentDetail';
import { AdminLayout, OverviewPage, PaymentsPage, PricingPage, UsersPage, AuditPage, LeaguesPage, SeasonsPage, PlayersPage, PlayerDetailPage, GamesPage, SupportPage } from './pages/Admin';
import { TournamentManagementLayout, TournamentManagementIndex, SeriesListPage, SeriesDetailPage, TournamentManagePage } from './pages/TournamentManagement';
import GameStatistic from "@/pages/Admin/components/games/GameStatistic.tsx";
import './index.css';

// Help articles are the bulk of this page's weight; load them only on /docs.
const Docs = lazy(() => import('./pages/Docs'));

function DocsFallback() {
  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-10 sm:px-8" aria-busy="true">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
      <div className="h-96 animate-pulse rounded-2xl bg-muted" />
    </div>
  );
}
import { Toaster } from "@components/base/toaster.tsx";
import ErrorBoundary from './components/ErrorBoundary';
import CookieConsent from './components/CookieConsent';
import { leaveServedPage } from './utils/servedPage';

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
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}

function AppContent() {
  const { pathname } = useLocation();
  useEffect(() => leaveServedPage(pathname), [pathname]);

  return (
    <>
      <Toaster />
      <CookieConsent />
      <Routes>
        <Route path="/" element={<Landing />} />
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
          <Route path="/docs" element={<Suspense fallback={<DocsFallback />}><Docs /></Suspense>} />
          <Route path="/docs/:slug" element={<Suspense fallback={<DocsFallback />}><Docs /></Suspense>} />
          <Route path="/updates" element={<Updates />} />
          <Route path="/updates/roadmap" element={<Updates />} />
          <Route path="/contact" element={<Contact />} />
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
