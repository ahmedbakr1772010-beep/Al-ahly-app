export type NavTab = 'home' | 'news' | 'matches' | 'standings' | 'stats' | 'more';

export type MoreSection = 'menu' | 'squad' | 'stories' | 'settings' | 'trophies' | 'saved';

export type NewsCategory = 'الكل' | 'الفريق الأول' | 'أفريقيا' | 'ألعاب الصالات' | 'بيانات رسمية';

export interface NewsArticle {
  id: string;
  title: string;
  excerpt: string;
  category: Exclude<NewsCategory, 'الكل'>;
  dateLabel: string;
  publishedAt?: string;
  readTimeMinutes: number;
  author: string;
  sourceName?: string;
  sourceUrl?: string;
  isLive?: boolean;
  image?: string;
  imageAlt?: string;
  videoId?: string;
  videoEmbedUrl?: string;
  videoSourceLabel?: string;
  featured?: boolean;
  body: string[];
}

export interface GroundedSource {
  url: string;
  title: string;
}

export interface NewsSourceCount {
  name: string;
  count: number;
}

export type Competition =
  | 'الدوري المصري'
  | 'دوري أبطال أفريقيا'
  | 'كأس الكونفدرالية'
  | 'كأس مصر'
  | 'كأس عاصمة مصر'
  | 'السوبر المصري'
  | 'مباريات ودية';

export interface TeamInfo {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string;
  isAhly?: boolean;
}

export type MatchEventType =
  | 'goal'
  | 'penalty'
  | 'penalty_miss'
  | 'yellow'
  | 'red'
  | 'sub'
  | 'var_cancel'
  | 'var_review'
  | 'half';

export interface MatchEvent {
  minute: number;
  extraMinute?: number;
  type: MatchEventType;
  teamSide: 'home' | 'away' | 'neutral';
  player: string;
  playerOut?: string;
  playerPhoto?: string;
  detail?: string;
}

export interface MatchHighlight {
  id: string;
  minute: string;
  title: string;
  description: string;
  type: MatchEventType;
}

export interface MatchHighlightVideo {
  videoId: string;
  title: string;
  embedUrl: string;
  watchUrl?: string;
  thumbnailUrl: string;
  sourceLabel?: string;
  channelName?: string;
  category?: 'highlight' | 'live' | 'full_match' | 'official';
  embeddable?: boolean;
}

export interface LineupPlayer {
  name: string;
  position?: string;
  lineIndex?: number;
  number?: number;
  photoUrl?: string;
  rating?: number;
  subInMinute?: number;
  subInExtraMinute?: number;
  replacedPlayer?: string;
}

export interface PlayerCompetitionStat {
  competition: string;
  team: string;
  minutes: number;
  matches: number;
  goals: number;
  yellowCards: number;
  redCards: number;
}

export interface PlayerSeasonProfile {
  filgoalId?: string;
  name: string;
  shortName?: string;
  number?: number;
  position: 'GK' | 'DEF' | 'MID' | 'FWD' | string;
  positionLabel: string;
  teamName: string;
  teamLogo?: string;
  isAhly?: boolean;
  photoUrl?: string;
  age?: number;
  birthDate?: string;
  nationality?: string;
  nationalityFlag?: string;
  height?: string;
  preferredFoot?: string;
  status?: string;
  sourceLabel?: string;

  matchesPlayed?: number;
  starts?: number;
  minutesPlayed?: number;
  rating?: number;
  yellowCards?: number;
  redCards?: number;

  // Goalkeeper Specific
  cleanSheets?: number;
  cleanSheetPercentage?: number;
  goalsConceded?: number;
  saves?: number;
  savePercentage?: number;
  penaltiesSaved?: number;

  // Outfield Specific
  goals?: number;
  assists?: number;
  leagueGoals?: number;
  leagueAssists?: number;
  expectedGoals?: number;
  expectedAssists?: number;
  shotsOnTarget?: number;
  passAccuracy?: number;
  keyPasses?: number;
  tackles?: number;

  competitions?: PlayerCompetitionStat[];
}

export interface MatchStat {
  label: string;
  homeValue: number;
  awayValue: number;
  isPercent?: boolean;
}

export interface MatchItem {
  id: string;
  filgoalId?: string;
  fotmobId?: string;
  status: 'upcoming' | 'live' | 'finished';
  liveMinute?: string;
  statusText?: string;
  matchStatusIndicator?: 1 | 2 | 3;
  competition: Competition;
  round: string;
  dateLabel: string;
  timeLabel: string;
  isoDate: string;
  stadium: string;
  channel: string;
  referee?: string;
  homeCoach?: string;
  awayCoach?: string;
  homeTeam: TeamInfo;
  awayTeam: TeamInfo;
  homeScore?: number;
  awayScore?: number;
  events?: MatchEvent[];
  highlights?: MatchHighlight[];
  highlightVideo?: MatchHighlightVideo;
  videos?: MatchHighlightVideo[];
  stats?: MatchStat[];
  lineupStatus?: 'official' | 'expected' | 'unavailable';
  homeFormation?: string;
  awayFormation?: string;
  homeLineupPlayers?: LineupPlayer[];
  awayLineupPlayers?: LineupPlayer[];
  homeBenchPlayers?: LineupPlayer[];
  awayBenchPlayers?: LineupPlayer[];
  homeRating?: number;
  awayRating?: number;
  homeLineup?: string[];
  awayLineup?: string[];
  summary?: string;
}

export type FormResult = 'W' | 'D' | 'L';

export interface StandingRow {
  position: number;
  team: TeamInfo;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: FormResult[];
  zone?: 'acl' | 'confed' | 'relegation';
}

export interface StandingGroup {
  name: string;
  hasAhly?: boolean;
  rows: StandingRow[];
}

export interface ScorerRow {
  rank: number;
  player: string;
  team: string;
  photoUrl?: string;
  isAhly?: boolean;
  goals: number;
  assists: number;
  matches: number;
}

export interface TeamLeaderRow {
  rank: number;
  player: string;
  photoUrl?: string;
  value: number;
}

export interface TeamLeaders {
  assists: TeamLeaderRow[];
  minutes: TeamLeaderRow[];
  sourceLabel: string;
}

export interface AdvancedStatMetric {
  key: string;
  value: number;
  rank?: number;
  leaderName?: string;
  leaderValue?: number;
}

export interface AdvancedTeamStats {
  season: string;
  leagueName: string;
  matchesPlayed: number;
  goalsFor: number;
  goalsAgainst: number;
  possessionAvg?: AdvancedStatMetric;
  xgFor?: AdvancedStatMetric;
  xgAgainst?: AdvancedStatMetric;
  xgDiff?: AdvancedStatMetric;
  rating?: AdvancedStatMetric;
  metrics: Record<string, AdvancedStatMetric>;
  sourceLabel: string;
  updatedAt: string;
}

export type StoryEra = 'الكل' | 'التأسيس والهوية' | 'ملحمة أفريقيا' | 'ليالي العالمية' | 'النجوم والملعب';

export interface ClubStory {
  id: string;
  chapterNumber: string;
  title: string;
  subtitle: string;
  year: string;
  era: Exclude<StoryEra, 'الكل'>;
  readTimeMinutes: number;
  image?: string;
  imageAlt?: string;
  spotlight?: boolean;
  quote?: {
    text: string;
    author: string;
  };
  body: string[];
}

export interface TrophyItem {
  id: string;
  title: string;
  count: number;
  scope: 'محلي' | 'قاري' | 'عالمي';
  firstYear: string;
  latestYear: string;
  note: string;
}

export type ThemeMode = 'light' | 'dark';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type NumeralSystem = 'western' | 'arabic';
export type AutoRefreshMinutes = 0 | 5 | 15;
export type AppLanguage = 'ar' | 'en';

export interface NotificationPrefs {
  matchStartEnd: boolean;
  halves: boolean;
  goals: boolean;
  cards: boolean;
  penalties: boolean;
  disallowedGoal: boolean;
  varReview: boolean;
  officialLineup: boolean;
  newNews: boolean;
}

export interface AppSettings {
  language: AppLanguage;
  theme: ThemeMode;
  fontSize: FontSizeOption;
  numerals: NumeralSystem;
  autoRefreshMinutes: AutoRefreshMinutes;
  notifications: NotificationPrefs;
}

export interface MatchAlertBanner {
  id: string;
  matchId: string;
  articleId?: string;
  title: string;
  playerName?: string;
  body: string;
  scoreLabel?: string;
  image?: string;
  isPlayerPhoto?: boolean;
  targetTab?: 'details' | 'events' | 'videos' | 'lineup' | 'stats';
  timestamp: string;
}
