import {
  AdvancedTeamStats,
  Competition,
  FormResult,
  GroundedSource,
  LineupPlayer,
  MatchEvent,
  MatchHighlight,
  MatchHighlightVideo,
  MatchItem,
  MatchStat,
  NewsArticle,
  NewsSourceCount,
  ScorerRow,
  StandingGroup,
  StandingRow,
  TeamInfo,
  TeamLeaders,
} from '../types';
import {TEAMS} from '../data/clubData';

const PALETTE = [
  ['#1E3A8A', '#60A5FA'],
  ['#166534', '#BBF7D0'],
  ['#7C2D12', '#FDBA74'],
  ['#334155', '#CBD5E1'],
  ['#92400E', '#FDE68A'],
  ['#0369A1', '#BAE6FD'],
  ['#4C1D95', '#DDD6FE'],
  ['#115E59', '#99F6E4'],
];

function hashTeamName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

export function resolveTeamInfo(
  rawName: string,
  isAhlyHint?: boolean,
  logoUrl?: string
): TeamInfo {
  const name = rawName.trim();
  const normalized = name.toLowerCase();
  const cleanLogo =
    logoUrl && (logoUrl.trim().startsWith('/') || /^https?:\/\//i.test(logoUrl.trim()))
      ? logoUrl.trim()
      : undefined;

  if (isAhlyHint || (/الأهلي|الاهلي/.test(name) && !/البنك/.test(name))) {
    return {
      ...TEAMS.ahly,
      logoUrl: cleanLogo || '/icons/ahly-crest.png?v=9',
    };
  }

  for (const team of Object.values(TEAMS)) {
    if (
      normalized === team.name.toLowerCase() ||
      normalized.includes(team.name.toLowerCase().split(' ')[0])
    ) {
      if (team.isAhly) continue;
      return {
        ...team,
        name: name || team.name,
        logoUrl: cleanLogo || team.logoUrl,
      };
    }
  }

  const pair = PALETTE[hashTeamName(name) % PALETTE.length];
  const shortName = name.replace(/^ال/, '').slice(0, 3) || 'ن';
  return {
    id: `dyn-${hashTeamName(name)}`,
    name,
    shortName,
    primaryColor: pair[0],
    secondaryColor: pair[1],
    logoUrl: cleanLogo,
  };
}

function normalizeCompetition(raw?: string): Competition {
  const text = raw ?? '';
  if (text.includes('الكونفدرالية')) return 'كأس الكونفدرالية';
  if (text.includes('أبطال') || text.includes('أفريقيا') || text.includes('افريقيا')) {
    return 'دوري أبطال أفريقيا';
  }
  if (text.includes('عاصمة') || text.includes('الرابطة')) return 'كأس عاصمة مصر';
  if (text.includes('سوبر')) return 'السوبر المصري';
  if (text.includes('كأس مصر')) return 'كأس مصر';
  if (text.includes('ودي') || text.includes('جامبر') || text.includes('ودية')) return 'مباريات ودية';
  if (text.includes('الدوري')) return 'الدوري المصري';
  return 'مباريات ودية';
}

function normalizeForm(raw?: string[]): FormResult[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => {
      const upper = String(x).trim().toUpperCase();
      if (upper === 'W' || upper === 'ف') return 'W';
      if (upper === 'D' || upper === 'ت') return 'D';
      if (upper === 'L' || upper === 'خ') return 'L';
      return null;
    })
    .filter((v): v is FormResult => v !== null)
    .slice(0, 5);
}

export interface LiveNewsApiResponse {
  articles: NewsArticle[];
  sources: NewsSourceCount[];
  updatedAt: string;
  fetchedFrom: string[];
}

export interface RawClubLiveApiResponse {
  standings: Array<{
    position: number;
    team: {name: string; logoUrl?: string; isAhly?: boolean};
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    points: number;
    form?: string[];
  }>;
  africaStandings: Array<{
    position: number;
    team: {name: string; logoUrl?: string; isAhly?: boolean};
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    points: number;
    form?: string[];
  }>;
  africaGroups?: Array<{
    name: string;
    hasAhly?: boolean;
    rows: Array<{
      position: number;
      team: {name: string; logoUrl?: string; isAhly?: boolean};
      played: number;
      won: number;
      drawn: number;
      lost: number;
      goalsFor: number;
      goalsAgainst: number;
      points: number;
      form?: string[];
    }>;
  }>;
  liveMatches?: Array<{
    id?: string;
    filgoalId?: string;
    fotmobId?: string;
    liveMinute?: string;
    statusText?: string;
    matchStatusIndicator?: 1 | 2 | 3;
    competition?: string;
    round?: string;
    dateLabel?: string;
    timeLabel?: string;
    isoDate?: string;
    stadium?: string;
    channel?: string;
    referee?: string;
    homeCoach?: string;
    awayCoach?: string;
    homeTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    awayTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    homeScore?: number;
    awayScore?: number;
    summary?: string;
  }>;
  upcomingMatches: Array<{
    id?: string;
    filgoalId?: string;
    fotmobId?: string;
    competition?: string;
    round?: string;
    dateLabel?: string;
    timeLabel?: string;
    isoDate?: string;
    stadium?: string;
    channel?: string;
    referee?: string;
    homeCoach?: string;
    awayCoach?: string;
    homeTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    awayTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    summary?: string;
  }>;
  finishedMatches: Array<{
    id?: string;
    filgoalId?: string;
    fotmobId?: string;
    competition?: string;
    round?: string;
    dateLabel?: string;
    timeLabel?: string;
    isoDate?: string;
    stadium?: string;
    channel?: string;
    referee?: string;
    homeCoach?: string;
    awayCoach?: string;
    homeTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    awayTeam: {name: string; logoUrl?: string; isAhly?: boolean};
    homeScore?: number;
    awayScore?: number;
    summary?: string;
    scorers?: Array<{minute?: number; player: string; teamSide: 'home' | 'away'}>;
  }>;
  topScorers: Array<{
    rank: number;
    player: string;
    team: string;
    photoUrl?: string;
    isAhly?: boolean;
    goals: number;
    assists: number;
    matches: number;
  }>;
  teamLeaders?: {
    assists?: Array<{rank: number; player: string; photoUrl?: string; value: number}>;
    minutes?: Array<{rank: number; player: string; photoUrl?: string; value: number}>;
    sourceLabel?: string;
  };
  advancedStats?: AdvancedTeamStats;
  asOfLabel: string;
  leagueRoundLabel: string;
  africaGroupLabel: string;
  updatedAt: string;
  sources: GroundedSource[];
}

export interface MatchDetailApiResponse {
  filgoalId: string;
  round?: string;
  referee?: string;
  varReferee?: string;
  channel?: string;
  stadium?: string;
  homeCoach?: string;
  awayCoach?: string;
  homeScore?: number;
  awayScore?: number;
  matchStatusName?: string;
  matchStatusIndicator?: 1 | 2 | 3;
  liveMinute?: string;
  isLive?: boolean;
  events: MatchEvent[];
  highlights: MatchHighlight[];
  highlightVideo?: MatchHighlightVideo;
  videos?: MatchHighlightVideo[];
  lineupStatus: 'official' | 'expected' | 'unavailable';
  homeFormation?: string;
  awayFormation?: string;
  homeLineupPlayers: LineupPlayer[];
  awayLineupPlayers: LineupPlayer[];
  homeBenchPlayers?: LineupPlayer[];
  awayBenchPlayers?: LineupPlayer[];
  stats: MatchStat[];
  homeRating?: number;
  awayRating?: number;
}

export interface MappedClubLiveData {
  standings: StandingRow[];
  africaStandings: StandingRow[];
  africaGroups: StandingGroup[];
  matches: MatchItem[];
  topScorers: ScorerRow[];
  teamLeaders?: TeamLeaders;
  advancedStats?: AdvancedTeamStats;
  asOfLabel: string;
  leagueRoundLabel: string;
  africaGroupLabel: string;
  updatedAt: string;
  sources: GroundedSource[];
}

export function mapClubLiveResponse(raw: RawClubLiveApiResponse): MappedClubLiveData {
  const standings: StandingRow[] = (raw.standings ?? []).map((r, i) => ({
    position: Number(r.position) || i + 1,
    team: resolveTeamInfo(r.team?.name || 'فريق', r.team?.isAhly, r.team?.logoUrl),
    played: Number(r.played) || 0,
    won: Number(r.won) || 0,
    drawn: Number(r.drawn) || 0,
    lost: Number(r.lost) || 0,
    goalsFor: Number(r.goalsFor) || 0,
    goalsAgainst: Number(r.goalsAgainst) || 0,
    points: Number(r.points) || 0,
    form: normalizeForm(r.form),
  }));

  const africaStandings: StandingRow[] = (raw.africaStandings ?? []).map((r, i) => ({
    position: Number(r.position) || i + 1,
    team: resolveTeamInfo(r.team?.name || 'فريق', r.team?.isAhly, r.team?.logoUrl),
    played: Number(r.played) || 0,
    won: Number(r.won) || 0,
    drawn: Number(r.drawn) || 0,
    lost: Number(r.lost) || 0,
    goalsFor: Number(r.goalsFor) || 0,
    goalsAgainst: Number(r.goalsAgainst) || 0,
    points: Number(r.points) || 0,
    form: normalizeForm(r.form),
  }));

  const live: MatchItem[] = (raw.liveMatches ?? []).map((m, i) => ({
    id: m.id || `live-now-${i}`,
    filgoalId: m.filgoalId,
    fotmobId: m.fotmobId,
    status: 'live' as const,
    liveMinute: m.liveMinute || m.statusText || 'مباشر',
    statusText: m.statusText || m.liveMinute || 'مباشر',
    matchStatusIndicator: 2,
    competition: normalizeCompetition(m.competition),
    round: m.round || 'مباراة جارية',
    dateLabel: m.dateLabel || 'اليوم',
    timeLabel: m.liveMinute || m.timeLabel || 'مباشر',
    isoDate: m.isoDate || '',
    stadium: m.stadium || 'يُحدد لاحقاً',
    channel: m.channel || 'ON Time Sports',
    referee: m.referee,
    homeCoach: m.homeCoach,
    awayCoach: m.awayCoach,
    homeTeam: resolveTeamInfo(m.homeTeam?.name || 'الأهلي', m.homeTeam?.isAhly, m.homeTeam?.logoUrl),
    awayTeam: resolveTeamInfo(m.awayTeam?.name || 'المنافس', m.awayTeam?.isAhly, m.awayTeam?.logoUrl),
    homeScore: Number(m.homeScore ?? 0),
    awayScore: Number(m.awayScore ?? 0),
    summary: m.summary,
  }));

  const upcoming: MatchItem[] = (raw.upcomingMatches ?? [])
    .map((m, i) => ({
      id: m.id || `live-up-${i}`,
      filgoalId: m.filgoalId,
      fotmobId: m.fotmobId,
      status: 'upcoming' as const,
      competition: normalizeCompetition(m.competition),
      round: m.round || 'مباراة قادمة',
      dateLabel: m.dateLabel || 'قريباً',
      timeLabel: m.timeLabel || 'يُحدد لاحقاً',
      isoDate: m.isoDate || '',
      stadium: m.stadium || 'يُحدد لاحقاً',
      channel: m.channel || 'ON Time Sports',
      referee: m.referee,
      homeCoach: m.homeCoach,
      awayCoach: m.awayCoach,
      homeTeam: resolveTeamInfo(m.homeTeam?.name || 'الأهلي', m.homeTeam?.isAhly, m.homeTeam?.logoUrl),
      awayTeam: resolveTeamInfo(m.awayTeam?.name || 'المنافس', m.awayTeam?.isAhly, m.awayTeam?.logoUrl),
      summary: m.summary,
    }))
    .sort((a, b) => {
      const ra = a.isoDate ? new Date(a.isoDate).getTime() : NaN;
      const rb = b.isoDate ? new Date(b.isoDate).getTime() : NaN;
      const ta = Number.isFinite(ra) ? ra : Number.MAX_SAFE_INTEGER;
      const tb = Number.isFinite(rb) ? rb : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

  const finished: MatchItem[] = (raw.finishedMatches ?? [])
    .map(
      (m, i): MatchItem => ({
        id: m.id || `live-fin-${i}`,
        filgoalId: m.filgoalId,
        fotmobId: m.fotmobId,
        status: 'finished',
        competition: normalizeCompetition(m.competition),
        round: m.round || 'مباراة منتهية',
        dateLabel: m.dateLabel || 'منتهية',
        timeLabel: 'انتهت',
        isoDate: m.isoDate || '',
        stadium: m.stadium || '—',
        channel: m.channel || 'ON Time Sports',
        referee: m.referee,
        homeCoach: m.homeCoach,
        awayCoach: m.awayCoach,
        homeTeam: resolveTeamInfo(m.homeTeam?.name || 'الأهلي', m.homeTeam?.isAhly, m.homeTeam?.logoUrl),
        awayTeam: resolveTeamInfo(m.awayTeam?.name || 'المنافس', m.awayTeam?.isAhly, m.awayTeam?.logoUrl),
        homeScore: Number(m.homeScore ?? 0),
        awayScore: Number(m.awayScore ?? 0),
        summary: m.summary,
        events: Array.isArray(m.scorers)
          ? m.scorers.map((s) => ({
              minute: Number(s.minute) || 0,
              type: 'goal' as const,
              teamSide: s.teamSide === 'away' ? ('away' as const) : ('home' as const),
              player: s.player,
            }))
          : undefined,
      })
    )
    .sort((a, b) => {
      const ra = a.isoDate ? new Date(a.isoDate).getTime() : NaN;
      const rb = b.isoDate ? new Date(b.isoDate).getTime() : NaN;
      const ta = Number.isFinite(ra) ? ra : 0;
      const tb = Number.isFinite(rb) ? rb : 0;
      return tb - ta;
    });

  const africaGroups: StandingGroup[] = (raw.africaGroups ?? []).map((g) => ({
    name: g.name,
    hasAhly: Boolean(g.hasAhly),
    rows: (g.rows ?? []).map((r, i) => ({
      position: Number(r.position) || i + 1,
      team: resolveTeamInfo(r.team?.name || 'فريق', r.team?.isAhly, r.team?.logoUrl),
      played: Number(r.played) || 0,
      won: Number(r.won) || 0,
      drawn: Number(r.drawn) || 0,
      lost: Number(r.lost) || 0,
      goalsFor: Number(r.goalsFor) || 0,
      goalsAgainst: Number(r.goalsAgainst) || 0,
      points: Number(r.points) || 0,
      form: normalizeForm(r.form),
    })),
  }));

  const topScorers: ScorerRow[] = (raw.topScorers ?? []).map((s, i) => ({
    rank: Number(s.rank) || i + 1,
    player: s.player,
    team: s.team,
    photoUrl: s.photoUrl && /^https?:\/\//i.test(s.photoUrl) ? s.photoUrl : undefined,
    isAhly: Boolean(s.isAhly || (/الأهلي|الاهلي/.test(s.team) && !/البنك/.test(s.team))),
    goals: Number(s.goals) || 0,
    assists: Number(s.assists) || 0,
    matches: Number(s.matches) || 0,
  }));

  const teamLeaders: TeamLeaders | undefined = raw.teamLeaders
    ? {
        assists: (raw.teamLeaders.assists ?? []).map((r, i) => ({
          rank: Number(r.rank) || i + 1,
          player: r.player,
          photoUrl: r.photoUrl && /^https?:\/\//i.test(r.photoUrl) ? r.photoUrl : undefined,
          value: Number(r.value) || 0,
        })),
        minutes: (raw.teamLeaders.minutes ?? []).map((r, i) => ({
          rank: Number(r.rank) || i + 1,
          player: r.player,
          photoUrl: r.photoUrl && /^https?:\/\//i.test(r.photoUrl) ? r.photoUrl : undefined,
          value: Number(r.value) || 0,
        })),
        sourceLabel: raw.teamLeaders.sourceLabel || 'الدوري المصري · يلا كورة',
      }
    : undefined;

  return {
    standings,
    africaStandings,
    africaGroups,
    matches: [...live, ...upcoming, ...finished],
    topScorers,
    teamLeaders,
    advancedStats: raw.advancedStats,
    asOfLabel: raw.asOfLabel || 'بيانات محدثة',
    leagueRoundLabel: raw.leagueRoundLabel || 'أحدث جولة متاحة',
    africaGroupLabel: raw.africaGroupLabel || 'كأس الكونفدرالية — جميع المجموعات',
    updatedAt: raw.updatedAt,
    sources: Array.isArray(raw.sources) ? raw.sources : [],
  };
}
