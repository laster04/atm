// Role only separates a global administrator from a regular account. Whether a
// user manages a league, a team or a tournament series comes from User.manages,
// which counts the manager relations they actually hold.
export enum Role {
  ADMIN = 'ADMIN',
  USER = 'USER',
}

export interface ManagedCounts {
  leagues: number;
  teams: number;
  series: number;
}
/**
 * Who may see a league, a season or a tournament series. Inherited downwards,
 * strictest wins: a season is never more visible than its league.
 */
export enum Visibility {
  PUBLIC = 'PUBLIC',
  UNLISTED = 'UNLISTED',
  PRIVATE = 'PRIVATE',
}

export enum SeasonStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
}

export enum SportType {
  HOCKEY = 'HOCKEY',
  FOOTBALL = 'FOOTBALL',
  BASKETBALL = 'BASKETBALL',
  VOLLEYBALL = 'VOLLEYBALL',
  TENNIS = 'TENNIS',
  HANDBALL = 'HANDBALL',
  FLOORBALL = 'FLOORBALL',
  OTHER = 'OTHER',
}

export enum GameStatus {
  SCHEDULED = 'SCHEDULED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  POSTPONED = 'POSTPONED',
  CANCELLED = 'CANCELLED',
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  emailVerified?: boolean;
  /** Opt-out for the round summary. Transactional mail ignores it. */
  emailDigest?: boolean;
  onboardingCompletedAt?: string | null;
  teamTourCompletedAt?: string | null;
  /** When the user last opened /updates; drives the unread marker. */
  updatesSeenAt?: string | null;
  /** Language of the e-mails the user gets; follows the language picked in the app. */
  locale?: string;
  /** Admin user list only. Null if the user never logged in. */
  lastLoggedInAt?: string | null;
  /** Only present on the signed-in user, from /auth/me and /auth/login. */
  manages?: ManagedCounts;
}

/** How results become table points, and how ties are broken. */
/** SET_RATIO and BALL_RATIO are volleyball's: sets and balls won over lost. */
export type Tiebreaker = 'HEAD_TO_HEAD' | 'GOAL_DIFF' | 'GOALS_FOR' | 'WINS' | 'PLAYED' | 'SET_RATIO' | 'BALL_RATIO';

export interface ScoringPolicy {
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
  otWinPoints: number;
  otLossPoints: number;
  allowDraws: boolean;
  tiebreakers: Tiebreaker[];
  /** Volleyball only: how many sets a match has. */
  setFormat?: SetFormat;
}

/**
 * How a volleyball match is played: to three won sets, to two, or exactly two
 * sets where 1:1 is a draw. A play-off game in the last needs a third set.
 */
export type SetFormat = 'BEST_OF_5' | 'BEST_OF_3' | 'TWO_SETS';

/** What a results email says, as the preview endpoint returns it. */
export interface RoundSummary {
  seasonId: string;
  seasonName: string;
  leagueName: string;
  /** Null for an email of hand-picked games. */
  round: number | null;
  results: {
    homeTeam: string;
    awayTeam: string;
    homeScore: number | null;
    awayScore: number | null;
    playedOn: string | null;
    confirmed: boolean;
  }[];
  standings: {
    rank: number;
    team: string;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    points: number;
  }[];
  topScorers: { name: string; team: string; goals: number; assists: number; points: number; detail: string | null }[];
}

export interface SeasonDigest {
  id: string;
  /** Null for an email of hand-picked games. */
  round: number | null;
  sentAt: string;
  recipientCount: number;
  sentBy?: Pick<User, 'id' | 'name'> | null;
  _count?: { games: number };
}

/** A finished game no results email has mentioned yet. */
export interface UnsentGame {
  id: string;
  date: string | null;
  round: number | null;
  homeScore: number | null;
  awayScore: number | null;
  confirmedAt: string | null;
  homeTeam: { id: string; name: string };
  awayTeam: { id: string; name: string };
}

export interface ResultsEmailCandidates {
  games: UnsentGame[];
  recipientCount: number;
}

/** Who runs something. The address comes only to those who work with them. */
export type ManagerRef = Pick<User, 'id' | 'name'> & { email?: string };

export interface League {
  id: string;
  name: string;
  /** Public address, e.g. /leagues/ahs; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  sportType: SportType;
  /** Null inherits the sport default; a season may override again. */
  scoring?: ScoringPolicy | null;
  logo?: string | null;
  description?: string | null;
  visibility?: Visibility;
  createdAt: string;
  updatedAt: string;
  managerId?: string | null;
  manager?: ManagerRef | null;
  seasons?: Season[];
  _count?: {
    seasons: number;
  };
}

export interface LeagueRef {
  id: string;
  name: string;
  /** Public address, e.g. /leagues/ahs; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  sportType: SportType;
  logo?: string | null;
  managerId?: string | null;
  visibility?: Visibility;
}

/** How a season is covered by the League plan; fixed when it is created. */
export type SeasonPlan = 'FREE' | 'TRIAL' | 'LEAGUE' | 'UNPAID';

export interface Season {
  id: string;
  name: string;
  /** Public address, e.g. /leagues/ahs/2026-2027; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  startDate: string;
  endDate: string;
  status: SeasonStatus;
  /** Null inherits the league, which in turn falls back to the sport default. */
  scoring?: ScoringPolicy | null;
  /** New seasons start UNLISTED and are published once the draw is ready. */
  visibility?: Visibility;
  /** Both teams reporting the same score completes and confirms the game. */
  autoConfirmAgreed?: boolean;
  /** How the season is paid for (League plan); UNPAID waits for the plan. */
  plan?: SeasonPlan;
  archivedAt?: string | null;
  /** Kept on archive, when the games are deleted: games played, play-off included. */
  archivedGames?: number | null;
  /** Goals scored in those games. */
  archivedGoals?: number | null;
  createdAt: string;
  updatedAt: string;
  leagueId: string;
  league?: LeagueRef;
  /** In public lists: the season takes team applications right now. */
  registrationOpen?: boolean;
  teams?: Team[];
  _count?: {
    seasonTeams?: number;
    teams?: number;
    games: number;
  };
}

export interface Team {
  id: string;
  name: string;
  /** Public address, e.g. /teams/raketaci; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  logo?: string | null;
  primaryColor?: string | null;
  /** Invite link to the team's group chat; only sent to the team's own people. */
  chatUrl?: string | null;
  managerId?: string | null;
  season?: Season;
  seasonTeams?: { id: string; seasonId: string; teamId: string; season: Season }[];
  /** Sports of every season the team is in, listed or not; from GET /teams/:id and GET /players/:id. */
  sportTypes?: SportType[];
  manager?: ManagerRef | null;
  players?: Player[];
  homeGames?: Game[];
  awayGames?: Game[];
  games?: Game[];
  /** Next dated SCHEDULED fixture; only returned by GET /teams/my. */
  nextGame?: Game | null;
  _count?: {
    players: number;
  };
}

/** Mirrors the backend PlayerPosition enum; which ones a player may hold depends on the sport. */
export type PlayerPosition =
  | 'GOALIE'
  | 'DEFENDER'
  | 'MIDFIELDER'
  | 'FORWARD'
  | 'WING'
  | 'BACK'
  | 'PIVOT'
  | 'GUARD'
  | 'CENTER'
  | 'SETTER'
  | 'OUTSIDE_HITTER'
  | 'OPPOSITE'
  | 'MIDDLE_BLOCKER'
  | 'LIBERO';

export interface Player {
  id: string;
  name: string;
  number?: number | null;
  position?: PlayerPosition | null;
  bornYear?: number | null;
  note?: string | null;
  teamId: string;
  team?: Team;
  // A roster row exists whether or not the person behind it has an account.
  userId?: string | null;
  user?: Pick<User, 'id' | 'name' | 'email'> | null;
}

/** A roster spot the signed-in user holds, from `GET /players/me`. */
export interface MyPlayerProfile extends Player {
  team: Team & { seasons?: Pick<Season, 'id' | 'name' | 'status' | 'startDate'>[] };
}

export interface Game {
  id: string;
  date?: string | null;
  location?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  /** Score of each period, half, quarter or set, in order (utils/sportProfiles.ts). */
  periodScores?: PartScore[] | null;
  status: GameStatus;
  round?: number | null;
  /** Set on a play-off game: the series it belongs to. Such games never count in the table. */
  playoffSeriesId?: string | null;
  /** The stage of a play-off game; from GET /games/season/:id. */
  playoffSeries?: { round: PlayoffRound } | null;
  // True when this game's scores come from its match report. They are then
  // read-only: the API refuses a direct edit.
  eventsAuthoritative?: boolean;
  // Set once the report is closed. Everything about the game is then read-only
  // until someone with season access reopens it with a reason.
  confirmedAt?: string | null;
  confirmedById?: string | null;
  confirmedBy?: Pick<User, 'id' | 'name'> | null;
  seasonId: string;
  homeTeamId: string;
  awayTeamId: string;
  season?: Season;
  homeTeam?: Pick<Team, 'id' | 'name' | 'managerId' | 'logo' | 'primaryColor' | 'path'>;
  awayTeam?: Pick<Team, 'id' | 'name' | 'managerId' | 'logo' | 'primaryColor' | 'path'>;
}

/** A division or group inside a season. */
export interface SeasonGroup {
  id: string;
  name: string;
  position: number;
  seasonId: string;
  seasonTeams?: { id: string; teamId: string; team: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'> }[];
}

/**
 * One table. `group` is null for an undivided season, and for the teams in a
 * divided season that have not been placed yet.
 */
export interface GroupTable {
  group: Pick<SeasonGroup, 'id' | 'name' | 'position'> | null;
  standings: Standing[];
}

export interface LiveProjection {
  rank: number;
  points: number;
  played: number;
  /** Places gained if the games in progress end as they stand. */
  movement: number;
}

export interface Standing {
  team: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Wins and losses decided after regulation: a volleyball 3:2 / 2:3. */
  otWins: number;
  otLosses: number;
  /** Volleyball balls (míče) won and lost, summed from the set scores. */
  partPointsFor: number;
  partPointsAgainst: number;
  /** Position in the official table, 1-based. */
  rank: number;
  /** True while this team has a game in progress. */
  inPlay: boolean;
  /** True when this team has a result played but not yet confirmed. */
  awaitingConfirmation: boolean;
  /** Where the team would stand if the games in progress ended as they are. */
  live: LiveProjection | null;
}

export const MatchEventType = {
  GOAL: 'GOAL',
  PENALTY: 'PENALTY',
  GOALIE_CHANGE: 'GOALIE_CHANGE',
  TIMEOUT: 'TIMEOUT',
  PERIOD_START: 'PERIOD_START',
  PERIOD_END: 'PERIOD_END',
  SHOOTOUT_ATTEMPT: 'SHOOTOUT_ATTEMPT',
  CARD: 'CARD',
} as const;
export type MatchEventType = (typeof MatchEventType)[keyof typeof MatchEventType];

export type CardColor = 'YELLOW' | 'RED';

/** The score of one part of a game: a period, half, quarter or set. */
export interface PartScore {
  home: number;
  away: number;
}

/** A number a player line can carry; each sport keeps a few (utils/sportProfiles.ts). */
export type StatKey = 'goals' | 'assists' | 'penaltyMinutes' | 'yellowCards' | 'redCards' | 'points' | 'fouls';

export type StatTotals = Record<StatKey, number>;

type EventPlayerRef = Pick<Player, 'id' | 'name' | 'number'>;

/**
 * One line of a match report. A game's score, period scores and player
 * statistics are all derived from these, so editing one corrects all of them.
 */
export interface MatchEvent {
  id: string;
  type: MatchEventType;
  period: number;
  minute?: number | null;
  second?: number | null;
  gameId: string;
  teamId: string;
  team?: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
  playerId?: string | null;
  player?: EventPlayerRef | null;
  assistPlayerId?: string | null;
  assistPlayer?: EventPlayerRef | null;
  secondaryAssistPlayerId?: string | null;
  secondaryAssistPlayer?: EventPlayerRef | null;
  penaltyMinutes?: number | null;
  penaltyType?: string | null;
  cardColor?: CardColor | null;
  note?: string | null;
  createdAt: string;
}

export const TeamEventType = {
  MATCH: 'MATCH',
  TRAINING: 'TRAINING',
  MEETING: 'MEETING',
  OTHER: 'OTHER',
} as const;
export type TeamEventType = (typeof TeamEventType)[keyof typeof TeamEventType];

export const AttendanceStatus = {
  ATTENDING: 'ATTENDING',
  NOT_ATTENDING: 'NOT_ATTENDING',
  MAYBE: 'MAYBE',
  NO_RESPONSE: 'NO_RESPONSE',
} as const;
export type AttendanceStatus = (typeof AttendanceStatus)[keyof typeof AttendanceStatus];

export interface Attendance {
  // Null for a roster member who has not answered: the row is written on the
  // first answer, not when the event is created.
  id: string | null;
  eventId: string;
  playerId: string;
  status: AttendanceStatus;
  note?: string | null;
  respondedAt?: string | null;
  player?: Pick<Player, 'id' | 'name' | 'number' | 'userId'>;
}

/** Anything the team turns up to, including a mirrored league fixture. */
export interface TeamEvent {
  id: string;
  type: TeamEventType;
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  teamId: string;
  gameId?: string | null;
  attendances?: Attendance[];
}

/** One upcoming event as the signed-in player sees it, from `GET /events/mine`. */
export interface MyTeamEvent extends Omit<TeamEvent, 'attendances'> {
  team: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
  myAttendance: Pick<Attendance, 'id' | 'playerId' | 'status' | 'note'> | null;
}

export type PlayerPaymentType = 'PER_MATCH' | 'LONG_TERM';

/** A roster member on one event, from `GET /events/:id`. */
export interface TeamEventPlayer {
  id: string;
  name: string;
  number: number | null;
  status: AttendanceStatus;
  note: string | null;
  /** The payment side is there only when the event's `payments` is true. */
  paymentType?: PlayerPaymentType | null;
  /** Pays for this one match; settled on the day, whatever the type says later. */
  perMatch?: boolean;
  paid?: boolean;
}

export interface TeamEventDetail extends Omit<TeamEvent, 'attendances'> {
  team: Pick<Team, 'id' | 'name' | 'primaryColor' | 'path'>;
  /** Whether the viewer sees payments: the team's own manager, on a match. */
  payments: boolean;
  players: TeamEventPlayer[];
}

export type MatchAttendance = 'CAME' | 'PAID' | 'OWES';

/** Players against played matches; a match a player missed is left out of theirs. */
export interface AttendanceOverview {
  payments: boolean;
  /** `gameId` is set on a league fixture, whose page is the game's. */
  matches: { id: string; title: string; startsAt: string; gameId: string | null }[];
  players: {
    id: string;
    name: string;
    number: number | null;
    paymentType?: PlayerPaymentType | null;
    matches: Record<string, MatchAttendance>;
  }[];
}

/** A player's own link for answering without an account. */
export interface AttendanceLink {
  playerId: string;
  url: string;
  lastUsedAt: string | null;
}

/** What a player sees behind their link. */
export interface AttendancePage {
  player: { name: string; number: number | null };
  team: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
  events: (Pick<TeamEvent, 'id' | 'type' | 'title' | 'description' | 'startsAt' | 'endsAt' | 'location'> & {
    status: AttendanceStatus;
  })[];
}

export interface TeamEventInput {
  type?: TeamEventType;
  title: string;
  description?: string | null;
  startsAt: string;
  endsAt?: string | null;
  location?: string | null;
  gameId?: string | null;
}

export type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE' | 'CONFIRM' | 'REOPEN' | 'AUTO_CONFIRM' | 'DEADLINE_CONFIRM'
  | 'SCORER_LINK_CREATE' | 'SCORER_LINK_REVOKE';

/** Why a team cannot report a game's result right now. */
export type ResultClaimBlock = 'SPORT' | 'CONFIRMED' | 'ARCHIVED' | 'NOT_PLAYED_YET' | 'NOT_PLAYED';

/** How the two teams' reported results stand against each other and the game. */
export type ResultClaimState = 'WAITING' | 'CONFIRMED' | 'CONFIRMED_BY_ONE' | 'AGREED' | 'DISAGREE' | 'CONFLICTS_WITH_GAME' | 'NEEDS_WINNER';

/** One team's reported score. The other side's score stays hidden until a team has sent its own. */
export interface ResultClaim {
  teamId: string;
  submitted: true;
  homeScore: number | null;
  awayScore: number | null;
  updatedAt: string;
}

export interface ResultClaimsView {
  block: ResultClaimBlock | null;
  autoConfirm: boolean;
  state: ResultClaimState | null;
  /** When the only score sent starts to count; null when that waits for a person. */
  deadline: string | null;
  /** The teams of this game the viewer reports for. */
  teamIds: string[];
  claims: ResultClaim[];
  /** Set on the answer to a report: what sending it led to. */
  outcome?: ResultClaimState;
}

/** A game of the season the teams have reported on, for the season manager. */
export interface SeasonResultClaims {
  gameId: string;
  state: ResultClaimState | null;
  /** When the only score sent starts to count; null when that waits for a person. */
  deadline: string | null;
  claims: { teamId: string; homeScore: number; awayScore: number; updatedAt: string }[];
}

export type ScorerLinkStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

/** What the season manager sees of a game's scorer link. The address itself is shown only once. */
export interface ScorerLinkSummary {
  id: string;
  label: string | null;
  expiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
  status: ScorerLinkStatus;
}

export interface ScorerLinkState {
  /** False for sports without a goal report (volleyball, basketball, tennis). */
  supported: boolean;
  link: ScorerLinkSummary | null;
}

export interface ScorerLinkCreated {
  link: ScorerLinkSummary;
  url: string;
}

/** Why the scorer's page cannot change the report. */
export type ScorerBlock = 'CONFIRMED' | 'ARCHIVED' | 'HAND_STATS' | 'NOT_PLAYED';

type ScorerTeam = Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor'>;

/** Everything the page behind a scorer link shows. */
export interface ScorerPage {
  status: ScorerLinkStatus;
  label: string | null;
  expiresAt: string;
  game: {
    id: string;
    date: string | null;
    location: string | null;
    status: GameStatus;
    homeScore: number | null;
    awayScore: number | null;
    confirmed: boolean;
    homeTeam: ScorerTeam;
    awayTeam: ScorerTeam;
    seasonName: string;
    leagueName: string;
    sportType: SportType;
  };
  block: ScorerBlock | null;
  /** `mine`: recorded through this link, so the scorer may remove it. */
  events: (MatchEvent & { mine: boolean })[];
  rosters: Record<string, EventPlayerRef[]>;
  /** After finishing: CONFIRMED when the teams' reports confirmed the game at once. */
  outcome?: string | null;
}

/** What a tournament court's link records: goals, or set scores for volleyball. Null: neither, for this sport. */
export type CourtScorerMode = 'GOALS' | 'SETS';

/** One court of a tournament (the games sharing a location) and its scorer link. */
export interface TournamentScorerCourt {
  location: string;
  games: number;
  link: ScorerLinkSummary | null;
}

export interface TournamentScorerLinks {
  mode: CourtScorerMode | null;
  /** False on the free plan: scorer links are a paid feature. */
  allowed: boolean;
  plan: string;
  courts: TournamentScorerCourt[];
}

/** Why a court's link cannot change one of its games. */
export type CourtScorerBlock = 'HAND_RESULT' | 'NOT_PLAYED' | 'TEAMS_UNKNOWN';

type CourtTeam = Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor'>;

export interface CourtGame {
  id: string;
  phase: TournamentGamePhase;
  date: string | null;
  status: GameStatus;
  homeScore: number | null;
  awayScore: number | null;
  periodScores: PartScore[] | null;
  homeTeam: CourtTeam | null;
  awayTeam: CourtTeam | null;
  groupName: string | null;
  block: CourtScorerBlock | null;
}

export interface CourtGoal {
  id: string;
  teamId: string;
  player: EventPlayerRef | null;
  assistPlayer: EventPlayerRef | null;
  createdAt: string;
  /** Recorded through this link, so the scorer may remove it. */
  mine: boolean;
}

/** Everything the page behind a tournament court's link shows. */
export interface CourtScorerPage {
  status: ScorerLinkStatus;
  label: string | null;
  location: string;
  expiresAt: string;
  mode: CourtScorerMode | null;
  tournament: { id: string; name: string; seriesName: string; sportType: SportType; setFormat: SetFormat | null };
  games: CourtGame[];
  /** The open game's goals and rosters, when one was asked for. */
  game: { id: string; goals: CourtGoal[]; rosters: Record<string, EventPlayerRef[]> } | null;
}

export interface CourtGoalInput {
  teamId: string;
  playerId: string | null;
  assistPlayerId: string | null;
}

export interface ScorerGoalInput {
  teamId: string;
  period: number;
  minute: number | null;
  playerId: string | null;
  assistPlayerId: string | null;
  secondaryAssistPlayerId: string | null;
}

/** One line of the administrative trail behind a record. */
export interface AuditEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: AuditAction;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  reason?: string | null;
  actor?: Pick<User, 'id' | 'name' | 'email'> | null;
  createdAt: string;
}

export interface MatchEventInput {
  type: MatchEventType;
  teamId: string;
  period?: number;
  minute?: number | null;
  second?: number | null;
  playerId?: string | null;
  assistPlayerId?: string | null;
  secondaryAssistPlayerId?: string | null;
  penaltyMinutes?: number | null;
  penaltyType?: string | null;
  cardColor?: CardColor | null;
  note?: string | null;
}

/** One player's line in one game; numbers the sport does not keep stay null. */
export interface PlayerGameStatistic {
  id: string;
  playerId: string;
  gameId: string;
  goals?: number | null;
  assists?: number | null;
  penaltyMinutes?: number | null;
  yellowCards?: number | null;
  redCards?: number | null;
  points?: number | null;
  fouls?: number | null;
  player?: Player & { team?: Team };
  game?: Game & { homeTeam?: Team; awayTeam?: Team };
}

/** An invitation to manage a team or league, as its sender sees it. */
export type ManagerInviteStatus = 'PENDING' | 'EXPIRED' | 'ACCEPTED' | 'REVOKED';

/** What an invitation is for: running a team or a league, or a spot on a roster. */
export type InviteKind = 'TEAM' | 'LEAGUE' | 'PLAYER';

export interface ManagerInvite {
  id: string;
  teamId: string | null;
  leagueId: string | null;
  playerId: string | null;
  email: string;
  name: string;
  locale: string;
  sentAt: string;
  expiresAt: string;
  status: ManagerInviteStatus;
}

/** Sending or resending answers with the link; it is the only time it is known. */
export interface ManagerInviteSent {
  invite: ManagerInvite;
  link: string;
}

/** What the person holding an invitation link sees before accepting. */
export interface PublicManagerInvite {
  status: ManagerInviteStatus;
  kind: InviteKind;
  email: string;
  name: string;
  /** The team to manage, or the one a player joins. */
  team: { id: string; name: string; primaryColor: string | null } | null;
  league: { id: string; name: string } | null;
  player: { name: string; number: number | null } | null;
  seasonName: string | null;
  leagueName: string | null;
  invitedByName: string | null;
  expiresAt: string;
  hasAccount: boolean;
}

export interface AcceptedManagerInvite {
  kind: InviteKind;
  teamId: string | null;
  leagueId: string | null;
  playerId: string | null;
  /** Set when the invite created the account; the invitee is signed in with it. */
  session: { user: User; token: string } | null;
}

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<{ user: User; token: string }>;
  register: (email: string, password: string, name: string) => Promise<{ user: User; token: string }>;
  logout: () => void;
  completeOnboarding: () => Promise<void>;
  completeTeamTour: () => Promise<void>;
  isAdmin: () => boolean;
  isSeasonManager: () => boolean;
  isTeamManager: () => boolean;
  isTournamentManager: () => boolean;
  canManageTeam: (teamManagerId?: string | null) => boolean;
  markUpdatesSeen: () => Promise<void>;
  /** Adopts a session the server already started, e.g. by accepting an invitation. */
  startSession: (session: { user: User; token: string }) => void;
  /** Re-reads the signed-in user, e.g. after they were given something to manage. */
  refreshUser: () => Promise<void>;
}

export type SupportCategory = 'QUESTION' | 'PROBLEM' | 'COMPLAINT' | 'IDEA';
export type SupportTicketStatus = 'NEW' | 'IN_PROGRESS' | 'WAITING_FOR_USER' | 'RESOLVED' | 'CLOSED';

export interface SupportTicketInput {
  category: SupportCategory;
  subject: string;
  message: string;
  email?: string;
  context?: { page: string; viewport: string; userAgent: string; signedIn: boolean };
  clientToken: string;
  /** Honeypot; a person never fills it in. */
  website?: string;
}

export interface SupportTicket {
  id: string;
  category: SupportCategory;
  subject: string;
  message: string;
  email: string | null;
  context: Record<string, string | boolean> | null;
  status: SupportTicketStatus;
  createdAt: string;
  user: { id: string; name: string; email: string } | null;
}

/**
 * A player's totals. `points` is basketball points scored; `rankTotal` is what
 * the sport ranks by (goals + assists in hockey, goals in football, points in basketball).
 */
export interface TopScorer extends StatTotals {
  player: Player;
  gamesPlayed: number;
  rankTotal: number;
}

export interface ArchivedStanding extends Standing {
  rank: number;
  totalTeams: number;
}

export interface ArchivedPlayerStat extends StatTotals {
  player: { id: string; name: string; number?: number | null; team: { id: string; name: string; path?: string | null } };
  gamesPlayed: number;
  rankTotal: number;
}

// ============================================================
// TOURNAMENT
// ============================================================

export type TournamentStatus = 'DRAFT' | 'REGISTRATION' | 'GROUP_STAGE' | 'PLAYOFF' | 'COMPLETED';
export type PlayoffRound = 'ROUND_OF_16' | 'QUARTER_FINAL' | 'SEMI_FINAL' | 'FINAL' | 'BRONZE';

/** One pairing of a season's play-off, played as a best-of series. */
export interface PlayoffSeries {
  id: string;
  round: PlayoffRound;
  slot: number;
  bestOf: number;
  /** Seeds stand in for the teams until the regular season is settled. */
  homeSeed: number | null;
  awaySeed: number | null;
  homeTeamId: string | null;
  awayTeamId: string | null;
  winnerTeamId: string | null;
  homeTeam: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'> | null;
  awayTeam: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'> | null;
  winnerTeam: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'> | null;
  homeWins: number;
  awayWins: number;
  games: (Pick<Game, 'id' | 'date' | 'location' | 'status' | 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore'>
    & { confirmedAt: string | null })[];
}

export interface SeasonPlayoff {
  qualifiers: number;
  bracketSize: number;
  /** First round through the final; BRONZE is not listed. */
  rounds: Exclude<PlayoffRound, 'BRONZE'>[];
  seedsResolved: boolean;
  series: PlayoffSeries[];
}

export interface CreatePlayoffInput {
  qualifiers: number;
  bestOf: Partial<Record<PlayoffRound, number>>;
  bronze: boolean;
}

export type TournamentGamePhase = 'GROUP' | 'ROUND_OF_16' | 'QUARTER_FINAL' | 'SEMI_FINAL' | 'BRONZE' | 'FINAL';

export interface TournamentSeries {
  id: string;
  name: string;
  /** Public address, e.g. /tournaments/letni-pohar; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  sportType: SportType;
  logo?: string | null;
  description?: string | null;
  visibility?: Visibility;
  managerId?: string | null;
  manager?: ManagerRef | null;
  tournaments?: Tournament[];
  _count?: { tournaments: number };
  /** In public lists: one of its tournaments takes team applications right now. */
  registrationOpen?: boolean;
}

export type TournamentPlan = 'FREE' | 'TOURNAMENT' | 'TOURNAMENT_PLUS';
/** The plan a tournament's limits come from: its own, or the series manager's Organizer plan. */
export type PlanName = TournamentPlan | 'ORGANIZER' | 'LEAGUE_SMALL' | 'LEAGUE_LARGE';

export interface TeamAllowance {
  plan: PlanName;
  ownPlan: TournamentPlan;
  /** Teams the plan allows; null is unlimited. */
  limit: number | null;
  teams: number;
  /** When the series manager's Organizer plan ends, while one runs. */
  organizerUntil: string | null;
  /** A plan paid for and waiting for ATM to confirm the transfer. */
  pending: { paymentId: string; plan: PlanName; limit: number | null } | null;
}

export type PaymentStatus = 'PENDING' | 'PAID' | 'CANCELLED';
export type PaymentCurrency = 'CZK' | 'EUR';
/** How a transfer is made: Czech SPD QR code, Slovak PAY by square QR code, or a SEPA transfer typed in by hand (no QR code). */
export type PaymentMethod = 'SPD' | 'BYSQUARE' | 'SEPA';
export const METHOD_CURRENCY: Record<PaymentMethod, PaymentCurrency> = { SPD: 'CZK', BYSQUARE: 'EUR', SEPA: 'EUR' };
export type OfferPlan = 'TOURNAMENT' | 'TOURNAMENT_PLUS' | 'ORGANIZER';

export interface PlanPayment {
  id: string;
  variableSymbol: number;
  status: PaymentStatus;
  productCode: string;
  plan: PlanName | null;
  productName: { cs: string; en: string };
  currency: PaymentCurrency;
  /** Minor units, VAT included. */
  amount: number;
  base: number;
  vat: number;
  vatRateBp: number;
  upgradeFrom: TournamentPlan | LeaguePlanBand | null;
  tournament: { id: string; name: string } | null;
  league: { id: string; name: string } | null;
  payer: { id: string; name: string; email: string } | null;
  confirmedBy: { id: string; name: string; email: string } | null;
  createdAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  /** The tax document issued on confirmation. */
  document: { id: string; number: string; kind: 'SIMPLIFIED' | 'FULL'; issuedAt: string; emailedAt: string | null } | null;
  account: { local: string; iban: string; bic: string | null; recipient: string } | null;
  /** The QR formats the payment's currency can be paid with. */
  methods: PaymentMethod[];
  /** The QR payment string per format while the payment waits. */
  qr: Partial<Record<PaymentMethod, string>> | null;
  /** What to type in by hand while the payment waits. */
  transfer: {
    iban: string;
    bic: string;
    recipient: string;
    /** "59.00" */
    amount: string;
    currency: PaymentCurrency;
    variableSymbol: number;
    message: string;
  } | null;
}

/** A competition as the embedded widget's API describes it. */
export interface EmbedCompetition {
  kind: 'season' | 'tournament';
  id: string;
  name: string;
  parentName: string;
  sport: string;
  canHideBrand: boolean;
}

/** Where the widget is embedded, last 30 days. */
export interface EmbedUsage {
  sites: number;
  views: number;
  competitions: { kind: 'season' | 'tournament'; id: string; path?: string | null; name: string; sites: string[]; views: number }[];
}

export interface EmbedTeamOption {
  id: string;
  name: string;
  logo: string | null;
  color: string | null;
}

/** "Mám zájem" on the Liga plan, which is not on sale yet. */
export interface PlanInterestInput {
  plan: 'LEAGUE';
  clientToken: string;
  email?: string;
  leagueName?: string;
  teamCount?: number;
  website?: string;
}

/** Admin: how many asked for the Liga plan, and who left a way to reach them. */
export interface PlanInterestOverview {
  plan: 'LEAGUE';
  total: number;
  last30Days: number;
  contacts: number;
  leads: {
    id: string;
    email: string | null;
    leagueName: string | null;
    teamCount: number | null;
    createdAt: string;
    user: { id: string; name: string; email: string } | null;
  }[];
}

/** One tournament plan on the public price list. Minor units, VAT included; a null limit is unlimited. */
export interface PublicPlanPrice {
  plan: PlanName;
  prices: Record<PaymentCurrency, number>;
  limits: { teams: number | null; sponsorLogos: number | null; documents: number | null };
}

export interface PlanStatus extends TeamAllowance {
  payment: PlanPayment | null;
}

/** The League plan's two bands: up to 12 teams a season, and no limit. */
export type LeaguePlanBand = 'SMALL' | 'LARGE';
export type LeagueOfferKind = 'NEW' | 'UPGRADE' | 'RENEWAL';

export interface LeaguePlanOffer {
  band: LeaguePlanBand;
  kind: LeagueOfferKind;
  productCode: string;
  limit: number | null;
  prices: Partial<Record<PaymentCurrency, number>>;
  upgradeFrom: LeaguePlanBand | null;
  /** A renewal: when the next year starts. */
  startsAt: string | null;
  /** An upgrade: it runs to the end of the current year. */
  endsAt: string | null;
}

/** What a league's manager sees about its League plan. */
export interface LeaguePlanView {
  /** Whether the paywall is on; off, every new season is free. */
  enabled: boolean;
  /** The league needs no plan for seasons created before this. */
  freeUntil: string | null;
  plan: { band: LeaguePlanBand; until: string } | null;
  waitingSeasons: { id: string; name: string; teams: number }[];
  trialAvailable: boolean;
  offers: LeaguePlanOffer[];
  currencies: PaymentCurrency[];
  /** The QR format the viewer most likely needs, from their language. */
  suggestedMethod: PaymentMethod | null;
  payment: PlanPayment | null;
}

export interface PlanOffer {
  plan: OfferPlan;
  productCode: string;
  limit: number | null;
  prices: Partial<Record<PaymentCurrency, number>>;
  upgradeFrom: TournamentPlan | null;
  /** A renewal of a running Organizer year: when the new one starts. */
  startsAt: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  /** Public address, e.g. /tournaments/letni-pohar/2026; missing while the public cannot find it in a list (utils/addresses.ts). */
  path?: string | null;
  year?: number | null;
  status: TournamentStatus;
  plan?: TournamentPlan;
  /** The tournament's own scoring override, e.g. its volleyball set format; null inherits. */
  scoring?: Partial<ScoringPolicy> | null;
  startDate?: string | null;
  endDate?: string | null;
  location?: string | null;
  seriesId: string;
  series?: Pick<TournamentSeries, 'id' | 'name' | 'path' | 'sportType' | 'logo' | 'visibility'>;
  teams?: TournamentTeam[];
  groups?: TournamentGroup[];
  games?: TournamentGame[];
  _count?: { teams: number; groups: number; games: number };
  /** In a series' list: the tournament takes team applications right now. */
  registrationOpen?: boolean;
  /** Public detail only (celek C): partners, documents and how much ATM brand to show. */
  sponsors?: TournamentSponsor[];
  documents?: TournamentDocumentRef[];
  branding?: Branding;
}

/**
 * FULL: the site's header, menu and footer. LIGHT (Turnaj Plus, Organizátor):
 * only a small "Běží na ATM" credit.
 */
export type Branding = 'FULL' | 'LIGHT';

export interface TournamentSponsor {
  id: string;
  name: string;
  url: string | null;
  logo: string;
}

export interface TournamentDocumentRef {
  id: string;
  title: string;
  /** Bytes. */
  size: number;
}

/** What the organiser's plan allows of partners and documents, and what is there. */
export interface TournamentPlus {
  plan: PlanName;
  branding: Branding;
  sponsors: { limit: number; used: number; items: TournamentSponsor[] };
  documents: { limit: number; used: number; maxMb: number; items: TournamentDocumentRef[] };
}

export interface TournamentTeam {
  id: string;
  name: string;
  logo?: string | null;
  primaryColor?: string | null;
  country?: string | null;
  tournamentId: string;
  players?: TournamentPlayer[];
  groupTeams?: Array<{ group: Pick<TournamentGroup, 'id' | 'name'> }>;
  _count?: { players: number };
}

export interface TournamentPlayer {
  id: string;
  name: string;
  number?: number | null;
  position?: PlayerPosition | null;
  bornYear?: number | null;
  note?: string | null;
  teamId: string;
  team?: TournamentTeam;
}

export interface TournamentGroup {
  id: string;
  name: string;
  tournamentId: string;
  teams?: Array<{ team: TournamentTeam }>;
  games?: TournamentGame[];
  _count?: { games: number };
}

export interface TournamentGame {
  id: string;
  phase: TournamentGamePhase;
  homeScore?: number | null;
  awayScore?: number | null;
  date?: string | null;
  location?: string | null;
  status: GameStatus;
  bracketSlot?: number | null;
  homeSeed?: number | null;
  awaySeed?: number | null;
  note?: string | null;
  /** Volleyball sets; the score follows from them. */
  periodScores?: PartScore[] | null;
  /** A court's scorer link keeps the result; a score typed by hand takes it back. */
  keptByLink?: boolean;
  tournamentId: string;
  groupId?: string | null;
  homeTeamId?: string | null;
  awayTeamId?: string | null;
  homeTeam?: Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor' | 'country'> | null;
  awayTeam?: Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor' | 'country'> | null;
  group?: Pick<TournamentGroup, 'id' | 'name'> | null;
  statistics?: TournamentGameStatistic[];
}

export interface TournamentGameStatistic {
  id: string;
  gameId: string;
  playerId: string;
  goals?: number | null;
  assists?: number | null;
  player?: TournamentPlayer & { team?: TournamentTeam };
}

export interface TournamentStanding {
  teamId: string;
  team?: TournamentTeam;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  /** Volleyball: wins and losses in the deciding set, and balls. */
  otWins: number;
  otLosses: number;
  partPointsFor: number;
  partPointsAgainst: number;
}

export interface TournamentTopScorer {
  player: TournamentPlayer & { team?: TournamentTeam };
  goals: number;
  assists: number;
  points: number;
  gamesPlayed: number;
}

/* ---------------------------------------------------------------------------
 * The public directories — /teams, /players, /games, /stats and the header's
 * search. These read across seasons, which the manager endpoints never do, so
 * they page (`Paged`) rather than return everything.
 * ------------------------------------------------------------------------- */

export interface Paged<T> {
  items: T[];
  /** Rows matching the filter, not the page — what the counter shows. */
  total: number;
}

/** A team in the public directory, with the season it last played. */
export interface PublicTeam extends Omit<Team, 'season'> {
  /** The team's current season, or its most recent; null if it has none. */
  season: Season | null;
  seasonCount: number;
}

export interface PlayerTotals extends StatTotals {
  gamesPlayed: number;
  /** What the player's sport ranks by. */
  rankTotal: number;
}

/** A player in the public directory. Totals are career-wide unless narrowed. */
export interface PublicPlayer extends Player {
  team: Team;
  stats: PlayerTotals;
}

export interface PublicTeamQuery {
  search?: string;
  leagueId?: string;
  seasonId?: string;
  sport?: SportType;
  take?: number;
  skip?: number;
}

export interface PublicPlayerQuery {
  search?: string;
  teamId?: string;
  seasonId?: string;
  leagueId?: string;
  /** 'points' ranks before paging; the default pages by name. */
  sort?: 'name' | 'points';
  take?: number;
  skip?: number;
}

export interface PublicGameQuery {
  /** 'upcoming' (default) hides undated fixtures; 'results' reads newest first. */
  scope?: 'upcoming' | 'live' | 'results' | 'all';
  from?: string;
  to?: string;
  seasonId?: string;
  leagueId?: string;
  teamId?: string;
  take?: number;
  skip?: number;
}

export interface TopScorerQuery {
  leagueId?: string;
  seasonId?: string;
  sport?: SportType;
  limit?: number;
}

export interface SearchResults {
  query: string;
  teams: (Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'> & { _count: { players: number } })[];
  players: (Pick<Player, 'id' | 'name' | 'number' | 'position'> & {
    team: Pick<Team, 'id' | 'name' | 'primaryColor' | 'path'>;
  })[];
  seasons: (Pick<Season, 'id' | 'name' | 'status' | 'startDate' | 'endDate' | 'path'> & {
    league: LeagueRef;
  })[];
  leagues: (Pick<League, 'id' | 'name' | 'sportType' | 'logo' | 'path'> & { _count: { seasons: number } })[];
  /** Admin only; empty for everyone else. */
  users?: Pick<User, 'id' | 'name' | 'email' | 'role' | 'active'>[];
  /** Admin only; empty for everyone else. */
  tournaments?: (Pick<Tournament, 'id' | 'name' | 'status' | 'startDate'> & {
    series: Pick<TournamentSeries, 'id' | 'name' | 'sportType'>;
  })[];
}

// ============================================================
// ADMINISTRATION
// ============================================================

/** One page of an admin list. `estimated` totals come from the planner. */
export interface ListPage<T> {
  rows: T[];
  total: number;
  estimated: boolean;
  page: number;
  pageSize: number;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  active: boolean;
  emailVerified: boolean;
  lastLoggedInAt: string | null;
  createdAt: string;
  _count: { managedLeagues: number; managedTeams: number; managedTournamentSeries: number };
}

export interface AdminUserDetail extends Omit<AdminUserRow, '_count'> {
  emailVerifiedAt: string | null;
  emailDigest: boolean;
  managedLeagues: (Pick<League, 'id' | 'name' | 'sportType' | 'path'> & {
    seasons: Pick<Season, 'id' | 'name' | 'status'>[];
  })[];
  managedTournamentSeries: (Pick<TournamentSeries, 'id' | 'name' | 'sportType'> & {
    tournaments: Pick<Tournament, 'id' | 'name' | 'status'>[];
  })[];
  managedTeams: Pick<Team, 'id' | 'name' | 'primaryColor'>[];
  _count: AdminUserRow['_count'] & { playerProfiles: number; supportTickets: number; registrations: number };
}

/** A dated version of a price, rate or limit; nothing is edited in place. */
interface Versioned {
  id: string;
  validFrom: string;
  createdAt: string;
}

export interface PriceVersion extends Versioned {
  /** Minor units (haléře / cents), VAT included. */
  priceCzk: number;
  priceEur: number;
}

export interface VatRateVersion extends Versioned {
  country: string;
  /** Hundredths of a percent: 2100 = 21 %. */
  rateBp: number;
}

export interface PlanLimitVersion extends Versioned {
  plan: string;
  key: string;
  /** null = unlimited, 0 = not included. */
  value: number | null;
}

export interface VersionSplit<T> {
  current: T | null;
  scheduled: T[];
  history: T[];
}

export interface PricingOverview {
  /** Only the account flagged for pricing may change anything here. */
  canEdit: boolean;
  products: ({ id: string; code: string; nameCs: string; nameEn: string } & VersionSplit<PriceVersion>)[];
  vatRates: ({ country: string } & VersionSplit<VatRateVersion>)[];
  euCountries: string[];
  limits: {
    plans: string[];
    keys: string[];
    cells: ({ plan: string; key: string } & VersionSplit<PlanLimitVersion>)[];
  };
  oss: {
    enabled: boolean;
    year: number;
    totalEurCents: number;
    limitEurCents: number;
    level: 'OK' | 'WARNING' | 'EXCEEDED';
    /** False until payments (celek B) feed the counter. */
    tracked: boolean;
  };
  /** The League plan paywall; off, every new season is free. */
  leaguePlans: { enabled: boolean };
  /** The accounts organisers pay to; a currency without one cannot be paid in. */
  bankAccounts: Partial<Record<PaymentCurrency, BankAccount>>;
}

export interface BankAccount {
  currency: PaymentCurrency;
  local: string;
  iban: string;
  bic: string;
  recipient: string;
}

export interface VatCheckResult {
  id: string;
  countryCode: string;
  vatNumber: string;
  status: 'VALID' | 'INVALID' | 'UNAVAILABLE';
  name: string | null;
  address: string | null;
  requestIdentifier: string | null;
  checkedAt: string;
}

export interface CompanyLookup {
  ico: string;
  name: string;
  vatId: string | null;
  address: { street: string | null; city: string | null; postalCode: string | null; country: string; text: string | null };
}

export interface AdminOverview {
  queues: { payments: number; openTickets: number; staleRegistrations: number };
  last30Days: { newUsers: number; activeLeagues: number; activeTournaments: number };
}

// ============================================================
// REGISTRATIONS
// ============================================================

export type RegistrationKind = 'season' | 'tournament';
export type RegistrationStatus = 'PENDING' | 'WAITLISTED' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';

/**
 * Where a competition's places stand: teams in, applications holding a place
 * while they wait for a decision, and the waiting list. `free` is null when
 * the competition has no maximum.
 */
export interface RegistrationCapacity {
  approved: number;
  pending: number;
  waitlisted: number;
  max: number | null;
  free: number | null;
}

/** The form's life as the manager sees it: a draft until first published. */
export type RegistrationLifecycle = 'DRAFT' | 'OPEN' | 'FULL' | 'PAST_DEADLINE' | 'CLOSED';

/** A season or tournament the signed-in user runs, as the dashboard lists it. */
export interface ManagedCompetition {
  kind: RegistrationKind;
  id: string;
  name: string;
  /** League or series. */
  parentName: string;
  lifecycle: RegistrationLifecycle;
  pending: number;
  waitlisted: number;
  /** The competition's applications inbox inside the app. */
  inboxPath: string;
}

/** What the public sign-up form of a season or tournament shows. */
export interface RegistrationForm {
  kind: RegistrationKind;
  id: string;
  /** The competition's public address. */
  path: string;
  name: string;
  parentName: string;
  sport: SportType;
  state: 'OPEN' | 'CLOSED' | 'PAST_DEADLINE';
  deadline: string | null;
  maxTeams: number | null;
  placesTaken: number;
  /** A new application now would join the waiting list. */
  full: boolean;
  capacity: RegistrationCapacity;
  rules: string | null;
  rulesVersion: number;
  fee: string | null;
  branding: Branding;
  /** A tournament's partners, for the printed poster. */
  sponsors: TournamentSponsor[];
}

export interface RegistrationSettings {
  open: boolean;
  deadline: string | null;
  maxTeams: number | null;
  rules: string | null;
  rulesVersion: number;
  fee: string | null;
  publishedAt: string | null;
  closedAt: string | null;
  lifecycle: RegistrationLifecycle;
  capacity: RegistrationCapacity;
  /** A tournament's plan and team limit; null for a season. */
  plan: TeamAllowance | null;
  competitionName: string;
}

export type RegistrationSettingsInput = Partial<Pick<RegistrationSettings, 'open' | 'deadline' | 'maxTeams' | 'rules' | 'fee'>>;

export interface RosterEntry {
  name: string;
  number: number | null;
}

export interface Registration {
  id: string;
  status: RegistrationStatus;
  applicantId: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  note: string | null;
  existingTeamId: string | null;
  existingTeam?: { id: string; name: string } | null;
  teamName: string;
  primaryColor: string | null;
  roster: RosterEntry[] | null;
  rulesAcceptedAt: string | null;
  decidedAt: string | null;
  reason: string | null;
  withdrawnAt: string | null;
  promotedAt: string | null;
  promotedBy?: { id: string; name: string } | null;
  /** Moved up from the waiting list ahead of an older application. */
  promotedOutOfOrder: boolean;
  teamId: string | null;
  tournamentTeamId: string | null;
  createdAt: string;
  /** Only in the answer to a tournament submit: the applicant's own status page. */
  statusLink?: string | null;
}

export interface MyRegistration extends Registration {
  competition: { kind: RegistrationKind; id: string; path?: string | null; name: string };
}

export interface RegistrationInbox {
  registrations: Registration[];
  capacity: RegistrationCapacity;
}

/** What a tournament applicant's status link shows. */
export interface RegistrationStatusView {
  id: string;
  status: RegistrationStatus;
  teamName: string;
  primaryColor: string | null;
  contactName: string;
  email: string;
  phone: string | null;
  note: string | null;
  roster: RosterEntry[] | null;
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
  withdrawnAt: string | null;
  waitlistPosition: number | null;
  competition: { kind: RegistrationKind; id: string; path: string; name: string; branding: Branding };
}

/** The admin's view of whether the forms get used. Times are in hours. */
export interface RegistrationFunnel {
  competitions: number;
  published: number;
  publishedWithApplications: number;
  applications: number;
  approvalRate: number | null;
  medianHoursToPublish: number | null;
  medianHoursToFirstApplication: number | null;
}

export interface RegistrationInput {
  clientToken: string;
  teamName?: string;
  existingTeamId?: string;
  primaryColor?: string | null;
  contactName?: string;
  email?: string;
  phone?: string;
  note?: string;
  roster?: RosterEntry[];
  acceptRules?: boolean;
  locale?: string;
  /** Honeypot: left empty by people. */
  website?: string;
}

/** One player's line on the match page; only players with a number on it. */
export interface GameDetailLine extends Partial<Record<StatKey, number | null>> {
  teamId: string;
  player: EventPlayerRef & { id: string };
}

/** The public match page: GET /api/games/:id/detail. */
export interface GameDetail {
  game: {
    id: string;
    date: string | null;
    location: string | null;
    round: number | null;
    status: GameStatus;
    homeScore: number | null;
    awayScore: number | null;
    periodScores: PartScore[] | null;
    /** The season manager has confirmed it; only then does it count in the table. */
    confirmed: boolean;
    playoff: boolean;
    homeTeam: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
    awayTeam: Pick<Team, 'id' | 'name' | 'logo' | 'primaryColor' | 'path'>;
  };
  season: { id: string; name: string; path?: string | null };
  league: { id: string; name: string; path?: string | null; sportType: SportType };
  events: Pick<MatchEvent, 'id' | 'type' | 'period' | 'minute' | 'second' | 'teamId' | 'player' | 'assistPlayer' | 'secondaryAssistPlayer' | 'penaltyMinutes' | 'penaltyType' | 'cardColor'>[];
  players: GameDetailLine[];
  /** The table the game counts in: its division when both teams share one. */
  table: { group: { id: string; name: string } | null; rows: Standing[] };
  /** The two teams' other games this season. */
  headToHead: {
    id: string;
    date: string | null;
    status: GameStatus;
    homeTeamId: string;
    awayTeamId: string;
    homeScore: number | null;
    awayScore: number | null;
    periodScores: PartScore[] | null;
    confirmed: boolean;
  }[];
}

/** The public page of one tournament game: GET /api/tournaments/games/:id/detail. */
export interface TournamentGameDetail {
  game: {
    id: string;
    phase: TournamentGamePhase;
    group: { id: string; name: string } | null;
    date: string | null;
    location: string | null;
    status: GameStatus;
    homeScore: number | null;
    awayScore: number | null;
    periodScores: PartScore[] | null;
    homeTeam: Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor' | 'country'> | null;
    awayTeam: Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor' | 'country'> | null;
  };
  tournament: { id: string; name: string; path?: string | null };
  series: { id: string; name: string; path?: string | null; sportType: SportType; logo: string | null };
  /** Only players with goals or assists. */
  players: { teamId: string; player: { id: string; name: string; number: number | null }; goals: number; assists: number }[];
  /** A group game's group table. */
  table: { group: { id: string; name: string } | null; rows: TournamentStanding[] } | null;
  /** A play-off game: the round its winner moves to and who waits there. */
  next: {
    phase: TournamentGamePhase;
    gameId: string | null;
    date: string | null;
    opponent: Pick<TournamentTeam, 'id' | 'name' | 'logo' | 'primaryColor'> | null;
  } | null;
  /** The two teams' other games in this tournament. */
  meetings: {
    id: string;
    phase: TournamentGamePhase;
    date: string | null;
    status: GameStatus;
    homeTeamId: string | null;
    awayTeamId: string | null;
    homeScore: number | null;
    awayScore: number | null;
  }[];
  sponsors: TournamentSponsor[];
  documents: TournamentDocumentRef[];
  branding: Branding;
}

/** What importing a fixture list would do (POST /seasons/:id/schedule-import/preview). */
export interface ScheduleImportPlan {
  teams: { name: string; existing: boolean; games: number }[];
  fixtures: {
    line: number;
    round: number | null;
    date: string | null;
    location: string | null;
    home: string;
    away: string;
    group: string | null;
    /** A played game's result from the file; parts are volleyball sets. */
    result: { home: number; away: number; parts: { home: number; away: number }[] | null } | null;
    problem: 'NO_TEAMS' | 'SAME_TEAM' | 'BAD_DATE' | 'DUPLICATE' | 'BAD_RESULT' | 'PLAYED' | null;
    action: 'CREATE' | 'UPDATE' | 'UNCHANGED' | 'SKIP';
    changes: ('date' | 'location' | 'result')[];
    gameId: string | null;
  }[];
  counts: { create: number; update: number; unchanged: number; skip: number; newTeams: number; results: number };
}
