import React, {useMemo, useState} from 'react';
import {
  Activity,
  Award,
  Clock,
  Flame,
  Gauge,
  Home,
  Plane,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  AdvancedStatMetric,
  AdvancedTeamStats,
  AppLanguage,
  Competition,
  FormResult,
  MatchItem,
  NumeralSystem,
  ScorerRow,
  StandingRow,
  TeamLeaders,
} from '../types';
import {formatNum, formatTextDigits} from '../utils/format';
import {SafeImage} from './SafeImage';

interface AnalyticsViewProps {
  matches: MatchItem[];
  scorers: ScorerRow[];
  standings: StandingRow[];
  teamLeaders?: TeamLeaders;
  advancedStats?: AdvancedTeamStats;
  numerals: NumeralSystem;
  language: AppLanguage;
  onSelectPlayer?: (player: {name: string; teamName?: string; photoUrl?: string}) => void;
}

interface NormalizedMatch {
  id: string;
  competition: Competition;
  isHome: boolean;
  opponent: string;
  opponentLogo?: string;
  dateLabel: string;
  isoMs: number;
  gf: number;
  ga: number;
  gd: number;
  totalGoals: number;
  result: FormResult;
}

interface SplitStats {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  ppg: number;
  winPct: number;
  drawPct: number;
  lossPct: number;
  ptsPct: number;
  gfPerMatch: number;
  gaPerMatch: number;
  gdPerMatch: number;
  totalGoalsPerMatch: number;
  cleanSheets: number;
  cleanSheetPct: number;
  failedToScore: number;
  failedToScorePct: number;
  scoringRatePct: number;
  btts: number;
  bttsPct: number;
  over15Pct: number;
  over25Pct: number;
  over35Pct: number;
  winToNil: number;
  winToNilPct: number;
  dominantWins: number;
  dominantWinsPct: number;
}

function isAhlyTeam(team: {name: string; isAhly?: boolean}): boolean {
  if (team.isAhly) return true;
  return /(الأهلي|الاهلي)/.test(team.name) && !/البنك/.test(team.name);
}

function computeSplit(list: NormalizedMatch[]): SplitStats {
  const played = list.length;
  if (played === 0) {
    return {
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      ppg: 0,
      winPct: 0,
      drawPct: 0,
      lossPct: 0,
      ptsPct: 0,
      gfPerMatch: 0,
      gaPerMatch: 0,
      gdPerMatch: 0,
      totalGoalsPerMatch: 0,
      cleanSheets: 0,
      cleanSheetPct: 0,
      failedToScore: 0,
      failedToScorePct: 0,
      scoringRatePct: 0,
      btts: 0,
      bttsPct: 0,
      over15Pct: 0,
      over25Pct: 0,
      over35Pct: 0,
      winToNil: 0,
      winToNilPct: 0,
      dominantWins: 0,
      dominantWinsPct: 0,
    };
  }
  let won = 0;
  let drawn = 0;
  let lost = 0;
  let gf = 0;
  let ga = 0;
  let cleanSheets = 0;
  let failedToScore = 0;
  let btts = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let winToNil = 0;
  let dominantWins = 0;

  for (const m of list) {
    gf += m.gf;
    ga += m.ga;
    if (m.result === 'W') won++;
    else if (m.result === 'D') drawn++;
    else lost++;
    if (m.ga === 0) cleanSheets++;
    if (m.gf === 0) failedToScore++;
    if (m.gf > 0 && m.ga > 0) btts++;
    if (m.totalGoals >= 2) over15++;
    if (m.totalGoals >= 3) over25++;
    if (m.totalGoals >= 4) over35++;
    if (m.result === 'W' && m.ga === 0) winToNil++;
    if (m.gd >= 2) dominantWins++;
  }

  const points = won * 3 + drawn;
  const pct = (n: number) => Math.round((n / played) * 100);

  return {
    played,
    won,
    drawn,
    lost,
    gf,
    ga,
    gd: gf - ga,
    points,
    ppg: points / played,
    winPct: pct(won),
    drawPct: pct(drawn),
    lossPct: pct(lost),
    ptsPct: Math.round((points / (played * 3)) * 100),
    gfPerMatch: gf / played,
    gaPerMatch: ga / played,
    gdPerMatch: (gf - ga) / played,
    totalGoalsPerMatch: (gf + ga) / played,
    cleanSheets,
    cleanSheetPct: pct(cleanSheets),
    failedToScore,
    failedToScorePct: pct(failedToScore),
    scoringRatePct: pct(played - failedToScore),
    btts,
    bttsPct: pct(btts),
    over15Pct: pct(over15),
    over25Pct: pct(over25),
    over35Pct: pct(over35),
    winToNil,
    winToNilPct: pct(winToNil),
    dominantWins,
    dominantWinsPct: pct(dominantWins),
  };
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  matches,
  scorers,
  standings,
  teamLeaders,
  advancedStats,
  numerals,
  language,
  onSelectPlayer,
}) => {
  const isRtl = language === 'ar';
  const [scope, setScope] = useState<'all' | 'official'>('official');

  const fmt = (n: number) => formatNum(n, numerals);
  const fmtDec = (n: number, digits = 2) =>
    formatTextDigits(n.toFixed(digits), numerals);
  const fmtPct = (n: number) => `${fmt(n)}%`;

  const normalizedMatches = useMemo<NormalizedMatch[]>(() => {
    const out: NormalizedMatch[] = [];
    for (const m of matches) {
      if (m.status !== 'finished') continue;
      if (typeof m.homeScore !== 'number' || typeof m.awayScore !== 'number') continue;
      const homeIsAhly = isAhlyTeam(m.homeTeam);
      const awayIsAhly = isAhlyTeam(m.awayTeam);
      if (!homeIsAhly && !awayIsAhly) continue;
      const isHome = homeIsAhly;
      const gf = isHome ? m.homeScore : m.awayScore;
      const ga = isHome ? m.awayScore : m.homeScore;
      const gd = gf - ga;
      const result: FormResult = gd > 0 ? 'W' : gd < 0 ? 'L' : 'D';
      const parsedMs = m.isoDate ? Date.parse(m.isoDate) : NaN;
      out.push({
        id: m.id,
        competition: m.competition,
        isHome,
        opponent: isHome ? m.awayTeam.name : m.homeTeam.name,
        opponentLogo: isHome ? m.awayTeam.logoUrl : m.homeTeam.logoUrl,
        dateLabel: m.dateLabel,
        isoMs: Number.isFinite(parsedMs) ? parsedMs : 0,
        gf,
        ga,
        gd,
        totalGoals: gf + ga,
        result,
      });
    }
    return out.sort((a, b) => a.isoMs - b.isoMs);
  }, [matches]);

  const scopedMatches = useMemo(
    () =>
      scope === 'official'
        ? normalizedMatches.filter((m) => m.competition !== 'مباريات ودية')
        : normalizedMatches,
    [normalizedMatches, scope]
  );

  const analytics = useMemo(() => {
    const overall = computeSplit(scopedMatches);
    const home = computeSplit(scopedMatches.filter((m) => m.isHome));
    const away = computeSplit(scopedMatches.filter((m) => !m.isHome));

    // Streaks (chronological ascending)
    let longestWin = 0;
    let longestUnbeaten = 0;
    let longestCS = 0;
    let longestScoring = 0;
    let curWin = 0;
    let curUnbeaten = 0;
    let curCS = 0;
    let curScoring = 0;

    for (const m of scopedMatches) {
      if (m.result === 'W') {
        curWin++;
        if (curWin > longestWin) longestWin = curWin;
      } else {
        curWin = 0;
      }
      if (m.result !== 'L') {
        curUnbeaten++;
        if (curUnbeaten > longestUnbeaten) longestUnbeaten = curUnbeaten;
      } else {
        curUnbeaten = 0;
      }
      if (m.ga === 0) {
        curCS++;
        if (curCS > longestCS) longestCS = curCS;
      } else {
        curCS = 0;
      }
      if (m.gf > 0) {
        curScoring++;
        if (curScoring > longestScoring) longestScoring = curScoring;
      } else {
        curScoring = 0;
      }
    }

    // Current streak from newest match
    const desc = [...scopedMatches].reverse();
    let activeResultStreak: {type: FormResult; count: number} | null = null;
    if (desc.length > 0) {
      const first = desc[0].result;
      let count = 0;
      for (const m of desc) {
        if (m.result === first) count++;
        else break;
      }
      activeResultStreak = {type: first, count};
    }

    const last10 = desc.slice(0, 10);
    const last5 = desc.slice(0, 5);
    const last5Stats = computeSplit(last5);
    const last10Stats = computeSplit(last10);

    // Extremes
    let biggestWin: NormalizedMatch | null = null;
    let biggestLoss: NormalizedMatch | null = null;
    let highestScoring: NormalizedMatch | null = null;
    for (const m of scopedMatches) {
      if (m.result === 'W') {
        if (!biggestWin || m.gd > biggestWin.gd || (m.gd === biggestWin.gd && m.gf > biggestWin.gf)) {
          biggestWin = m;
        }
      }
      if (m.result === 'L') {
        if (!biggestLoss || m.gd < biggestLoss.gd || (m.gd === biggestLoss.gd && m.ga > biggestLoss.ga)) {
          biggestLoss = m;
        }
      }
      if (!highestScoring || m.totalGoals > highestScoring.totalGoals || (m.totalGoals === highestScoring.totalGoals && m.gf > highestScoring.gf)) {
        highestScoring = m;
      }
    }

    // Competition breakdown
    const compMap = new Map<Competition, NormalizedMatch[]>();
    for (const m of scopedMatches) {
      const arr = compMap.get(m.competition) || [];
      arr.push(m);
      compMap.set(m.competition, arr);
    }
    const competitions = Array.from(compMap.entries())
      .map(([name, list]) => ({name, stats: computeSplit(list)}))
      .sort((a, b) => b.stats.played - a.stats.played);

    // Exact scoreline frequency (from Ahly perspective: GF-GA)
    const scoreMap = new Map<string, {label: string; count: number; result: FormResult}>();
    for (const m of scopedMatches) {
      const key = `${m.gf}-${m.ga}`;
      const existing = scoreMap.get(key);
      if (existing) existing.count++;
      else scoreMap.set(key, {label: key, count: 1, result: m.result});
    }
    const topScorelines = Array.from(scoreMap.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    // Outcome margin buckets
    const margins = [
      {
        key: 'w3',
        label: isRtl ? 'فوز +3' : 'Win 3+',
        count: scopedMatches.filter((m) => m.gd >= 3).length,
        color: 'bg-[#0F7A4D]',
      },
      {
        key: 'w2',
        label: isRtl ? 'فوز بفارق 2' : 'Win by 2',
        count: scopedMatches.filter((m) => m.gd === 2).length,
        color: 'bg-[#22A06B]',
      },
      {
        key: 'w1',
        label: isRtl ? 'فوز بفارق 1' : 'Win by 1',
        count: scopedMatches.filter((m) => m.gd === 1).length,
        color: 'bg-[#5CC293]',
      },
      {
        key: 'd',
        label: isRtl ? 'تعادل' : 'Draw',
        count: scopedMatches.filter((m) => m.gd === 0).length,
        color: 'bg-[#D99A00]',
      },
      {
        key: 'l',
        label: isRtl ? 'هزيمة' : 'Loss',
        count: scopedMatches.filter((m) => m.gd < 0).length,
        color: 'bg-[#C1121F]',
      },
    ];

    return {
      overall,
      home,
      away,
      longestWin,
      longestUnbeaten,
      longestCS,
      longestScoring,
      curUnbeaten,
      activeResultStreak,
      last10,
      last5Stats,
      last10Stats,
      biggestWin,
      biggestLoss,
      highestScoring,
      competitions,
      topScorelines,
      margins,
    };
  }, [scopedMatches, isRtl]);

  const ahlyLeagueRow = useMemo(
    () => standings.find((r) => isAhlyTeam(r.team)),
    [standings]
  );

  const ahlyScorers = useMemo(
    () =>
      scorers
        .filter((s) => s.goals > 0)
        .sort((a, b) => b.goals - a.goals),
    [scorers]
  );
  const totalScorerGoals = ahlyScorers.reduce((sum, s) => sum + s.goals, 0);
  const topScorerShare =
    ahlyScorers[0] && totalScorerGoals > 0
      ? Math.round((ahlyScorers[0].goals / totalScorerGoals) * 100)
      : 0;

  const {overall, home, away} = analytics;
  const totalGoalsBalance = Math.max(1, overall.gf + overall.ga);
  const attackShare = Math.round((overall.gf / totalGoalsBalance) * 100);
  const defenseShare = 100 - attackShare;

  const resultBadge = (r: FormResult) => {
    if (r === 'W') {
      return {
        label: isRtl ? 'ف' : 'W',
        cls: 'bg-[#0F7A4D] text-white',
      };
    }
    if (r === 'D') {
      return {
        label: isRtl ? 'ت' : 'D',
        cls: 'bg-[#D99A00] text-white',
      };
    }
    return {
      label: isRtl ? 'خ' : 'L',
      cls: 'bg-[#C1121F] text-white',
    };
  };

  if (overall.played === 0) {
    return (
      <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-8 text-center text-sm text-[#646473] dark:text-[#9E9EAE]">
        {isRtl
          ? 'لا توجد مباريات منتهية كافية لحساب الإحصائيات حالياً.'
          : 'Not enough finished matches to compute season analytics yet.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Scope Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22">
          <button
            type="button"
            onClick={() => setScope('official')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              scope === 'official'
                ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-sm'
                : 'text-[#6A5255] dark:text-[#C8B2B5] hover:text-[#1A1112] dark:hover:text-white'
            }`}
          >
            {isRtl ? 'البطولات الرسمية' : 'Official Only'}
          </button>
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`min-h-[36px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              scope === 'all'
                ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-sm'
                : 'text-[#6A5255] dark:text-[#C8B2B5] hover:text-[#1A1112] dark:hover:text-white'
            }`}
          >
            {isRtl ? 'الكل (مع الوديات)' : 'All (incl. Friendlies)'}
          </button>
        </div>

        <span className="text-xs text-[#646473] dark:text-[#9E9EAE] tabular-nums">
          {isRtl
            ? `تحليل مبني على ${fmt(overall.played)} مباراة منتهية هذا الموسم`
            : `Based on ${fmt(overall.played)} completed matches this season`}
        </span>
      </div>

      {/* 1. HERO SEASON RECORD */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#120406] via-[#3A070E] to-[#9E0C17] border border-[#C49A3A]/35 ahly-star-glow text-white p-5 md:p-6">
        <div className="pointer-events-none absolute inset-0 ahly-kit-stripe" aria-hidden="true" />
        <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] ahly-gold-line" aria-hidden="true" />
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold tracking-wide text-[#E2C275]">
              {isRtl ? 'ملخص الأداء الكامل' : 'SEASON SNAPSHOT'}
            </div>
            <h2 className="font-display text-xl md:text-2xl font-extrabold mt-0.5 tabular-nums">
              {isRtl
                ? `${fmt(overall.won)} فوز · ${fmt(overall.drawn)} تعادل · ${fmt(overall.lost)} هزيمة`
                : `${fmt(overall.won)}W · ${fmt(overall.drawn)}D · ${fmt(overall.lost)}L`}
            </h2>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-end">
              <div className="font-display text-2xl md:text-3xl font-extrabold tabular-nums text-[#E2C275]">
                {fmtDec(overall.ppg)}
              </div>
              <div className="text-[11px] text-white/65">
                {isRtl ? 'نقطة / مباراة' : 'PPG'}
              </div>
            </div>
            <div className="w-px h-9 bg-white/15" />
            <div className="text-end">
              <div className="font-display text-2xl md:text-3xl font-extrabold tabular-nums">
                {fmtPct(overall.winPct)}
              </div>
              <div className="text-[11px] text-white/65">
                {isRtl ? 'نسبة الفوز' : 'Win Rate'}
              </div>
            </div>
          </div>
        </div>

        {/* W/D/L Stacked Bar */}
        <div className="mt-5">
          <div className="h-3 rounded-full overflow-hidden flex bg-white/10">
            {overall.won > 0 && (
              <div
                className="bg-[#16A366] h-full transition-all"
                style={{width: `${overall.winPct}%`}}
              />
            )}
            {overall.drawn > 0 && (
              <div
                className="bg-[#E2B233] h-full transition-all"
                style={{width: `${overall.drawPct}%`}}
              />
            )}
            {overall.lost > 0 && (
              <div
                className="bg-[#EF3B47] h-full transition-all"
                style={{width: `${overall.lossPct}%`}}
              />
            )}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] text-white/75 mt-2 tabular-nums">
            <span>
              {isRtl ? `فوز ${fmtPct(overall.winPct)}` : `W ${fmtPct(overall.winPct)}`}
            </span>
            <span>
              {isRtl ? `تعادل ${fmtPct(overall.drawPct)}` : `D ${fmtPct(overall.drawPct)}`}
            </span>
            <span>
              {isRtl ? `خسارة ${fmtPct(overall.lossPct)}` : `L ${fmtPct(overall.lossPct)}`}
            </span>
          </div>
        </div>

        {/* Core Totals Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10">
          <div>
            <div className="text-[11px] text-white/60">
              {isRtl ? 'أهداف مسجلة' : 'Goals Scored'}
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
              {fmt(overall.gf)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-white/60">
              {isRtl ? 'أهداف مستقبلة' : 'Goals Conceded'}
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
              {fmt(overall.ga)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-white/60">
              {isRtl ? 'فارق الأهداف' : 'Goal Difference'}
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums mt-0.5 text-[#E2C275]">
              {overall.gd > 0 ? `+${fmt(overall.gd)}` : fmt(overall.gd)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-white/60">
              {isRtl ? 'كفاءة حصد النقاط' : 'Points Efficiency'}
            </div>
            <div className="font-display text-2xl font-extrabold tabular-nums mt-0.5">
              {fmtPct(overall.ptsPct)}
            </div>
          </div>
        </div>
      </section>

      {/* LIVE POSSESSION, xG & ADVANCED TACTICAL ANALYTICS (FotMob) */}
      {advancedStats && (advancedStats.possessionAvg || advancedStats.xgFor) && (() => {
        const playedAdv = Math.max(1, advancedStats.matchesPlayed || 1);
        const poss = advancedStats.possessionAvg;
        const xgFor = advancedStats.xgFor;
        const xgAgainst = advancedStats.xgAgainst;
        const xgDiff = advancedStats.xgDiff;
        const m = advancedStats.metrics ?? {};

        const xgPerMatch = xgFor ? xgFor.value / playedAdv : 0;
        const xgaPerMatch = xgAgainst ? xgAgainst.value / playedAdv : 0;
        const xgdVal = xgDiff
          ? xgDiff.value
          : xgFor && xgAgainst
            ? xgFor.value - xgAgainst.value
            : 0;
        const xgdPerMatch = xgdVal / playedAdv;
        const actualVsXg = xgFor ? advancedStats.goalsFor - xgFor.value : 0;
        const actualVsXga = xgAgainst ? advancedStats.goalsAgainst - xgAgainst.value : 0;

        const possVal = Math.max(0, Math.min(100, poss?.value ?? 0));
        const ringRadius = 42;
        const ringCirc = 2 * Math.PI * ringRadius;
        const ringOffset = ringCirc * (1 - possVal / 100);

        const rankBadge = (rank?: number) => {
          if (!rank) return undefined;
          return isRtl ? `المركز ${fmt(rank)}` : `#${fmt(rank)}`;
        };

        const renderMetricRow = (
          key: string,
          labelAr: string,
          labelEn: string,
          suffix = '',
          digits = 1
        ) => {
          const item: AdvancedStatMetric | undefined = m[key];
          if (!item) return null;
          const isInt = Math.abs(item.value - Math.round(item.value)) < 0.001;
          const valStr = isInt ? fmt(Math.round(item.value)) : fmtDec(item.value, digits);
          return (
            <div
              key={key}
              className="flex items-center justify-between gap-2 py-2 border-b border-[#EFEFF4] dark:border-white/[0.06] last:border-b-0"
            >
              <span className="text-xs text-[#484858] dark:text-[#C9C9D6] truncate">
                {isRtl ? labelAr : labelEn}
              </span>
              <div className="flex items-center gap-2 shrink-0 tabular-nums">
                {item.rank && (
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      item.rank === 1
                        ? 'bg-[#E2C275]/20 text-[#9B7212] dark:text-[#E2C275]'
                        : item.rank <= 3
                          ? 'bg-[#0F7A4D]/12 text-[#0F7A4D] dark:text-[#4ED598]'
                          : 'bg-[#F2F2F6] dark:bg-white/[0.07] text-[#6B6B7A] dark:text-[#A4A4B4]'
                    }`}
                  >
                    {isRtl ? `#${fmt(item.rank)}` : `#${fmt(item.rank)}`}
                  </span>
                )}
                <span className="text-xs font-extrabold text-[#141418] dark:text-white min-w-[44px] text-end">
                  {valStr}
                  {suffix}
                </span>
              </div>
            </div>
          );
        };

        const maxGoalBar = Math.max(
          1,
          advancedStats.goalsFor,
          xgFor?.value ?? 0,
          advancedStats.goalsAgainst,
          xgAgainst?.value ?? 0
        );

        return (
          <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#C1121F]" />
                <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
                  {isRtl
                    ? 'متوسط الاستحواذ والأهداف المتوقعة (xG) والتحليل التكتيكي'
                    : 'Avg Possession, Expected Goals (xG) & Tactical Metrics'}
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-[#6E6E7E] dark:text-[#9E9EAE] tabular-nums">
                {isRtl
                  ? `الدوري المصري ${formatTextDigits(advancedStats.season, numerals)} · ${fmt(advancedStats.matchesPlayed)} مباراة`
                  : `Premier League ${advancedStats.season} · ${fmt(advancedStats.matchesPlayed)} matches`}
              </span>
            </div>

            {/* Possession Gauge + xG / xGA / xGD Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Possession Ring Card */}
              <div className="lg:col-span-4 rounded-2xl border border-[#ECECF2] dark:border-white/[0.07] bg-[#FAFAFC] dark:bg-white/[0.03] p-4 flex items-center gap-4">
                <div className="relative w-24 h-24 shrink-0">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="9"
                      className="stroke-[#E8E8EE] dark:stroke-white/[0.1]"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r={ringRadius}
                      fill="none"
                      strokeWidth="9"
                      strokeLinecap="round"
                      stroke="#C1121F"
                      strokeDasharray={ringCirc}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center tabular-nums">
                    <span className="font-display text-lg font-extrabold text-[#141418] dark:text-white leading-none">
                      {poss ? `${fmtDec(poss.value, 1)}%` : '—'}
                    </span>
                    <span className="text-[9px] font-semibold text-[#707080] dark:text-[#9E9EAE] mt-1">
                      {isRtl ? 'استحواذ' : 'Poss'}
                    </span>
                  </div>
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-extrabold text-[#141418] dark:text-white">
                    {isRtl ? 'متوسط الاستحواذ' : 'Average Possession'}
                  </div>
                  {poss?.rank && (
                    <div className="text-xs font-bold text-[#0F7A4D] dark:text-[#4ED598]">
                      {isRtl
                        ? `${rankBadge(poss.rank)} في الدوري`
                        : `${rankBadge(poss.rank)} in the league`}
                    </div>
                  )}
                  {poss?.leaderName && poss.leaderValue !== undefined && (
                    <div className="text-[10px] text-[#707080] dark:text-[#9E9EAE] tabular-nums leading-snug">
                      {isRtl
                        ? `الأعلى: ${poss.leaderName} (${fmtDec(poss.leaderValue, 1)}%)`
                        : `Leader: ${poss.leaderName} (${fmtDec(poss.leaderValue, 1)}%)`}
                    </div>
                  )}
                </div>
              </div>

              {/* xG / xGA / xGD Metrics */}
              <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <MetricTile
                  label={isRtl ? 'xG / مباراة' : 'xG / Match'}
                  value={xgFor ? fmtDec(xgPerMatch, 2) : '—'}
                  sub={
                    xgFor
                      ? `${isRtl ? 'الإجمالي' : 'Total'}: ${fmtDec(xgFor.value, 1)}${xgFor.rank ? ` · #${fmt(xgFor.rank)}` : ''}`
                      : undefined
                  }
                  accent="green"
                />
                <MetricTile
                  label={isRtl ? 'xGA / مباراة' : 'xGA / Match'}
                  value={xgAgainst ? fmtDec(xgaPerMatch, 2) : '—'}
                  sub={
                    xgAgainst
                      ? `${isRtl ? 'الإجمالي' : 'Total'}: ${fmtDec(xgAgainst.value, 1)}${xgAgainst.rank ? ` · #${fmt(xgAgainst.rank)}` : ''}`
                      : undefined
                  }
                  accent="red"
                />
                <MetricTile
                  label={isRtl ? 'فارق xGD' : 'xG Difference'}
                  value={`${xgdVal >= 0 ? '+' : ''}${fmtDec(xgdVal, 1)}`}
                  sub={`${xgdPerMatch >= 0 ? '+' : ''}${fmtDec(xgdPerMatch, 2)} ${isRtl ? 'للمباراة' : '/ match'}${xgDiff?.rank ? ` · #${fmt(xgDiff.rank)}` : ''}`}
                  accent="gold"
                />
                <MetricTile
                  label={isRtl ? 'متوسط تقييم الفريق' : 'Team Rating'}
                  value={advancedStats.rating ? fmtDec(advancedStats.rating.value, 2) : '—'}
                  sub={
                    advancedStats.rating?.rank
                      ? isRtl
                        ? `${rankBadge(advancedStats.rating.rank)} بالدوري`
                        : `${rankBadge(advancedStats.rating.rank)} overall`
                      : undefined
                  }
                />
              </div>
            </div>

            {/* Actual vs Expected Goals Comparison Bars */}
            {xgFor && xgAgainst && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                <div className="rounded-xl border border-[#ECECF2] dark:border-white/[0.07] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#141418] dark:text-white">
                      {isRtl ? 'الأهداف المسجلة مقابل xG' : 'Goals Scored vs xG'}
                    </span>
                    <span
                      className={`tabular-nums ${
                        actualVsXg >= 0
                          ? 'text-[#0F7A4D] dark:text-[#4ED598]'
                          : 'text-[#C1121F] dark:text-[#FF8A93]'
                      }`}
                    >
                      {actualVsXg >= 0 ? '+' : ''}
                      {fmtDec(actualVsXg, 1)} {isRtl ? 'فارق الإنهاء' : 'finishing'}
                    </span>
                  </div>
                  <div className="space-y-2 tabular-nums">
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-[11px] text-[#646473] dark:text-[#9E9EAE]">
                        {isRtl ? 'فعلية' : 'Actual'}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#0F7A4D]"
                          style={{width: `${Math.min(100, (advancedStats.goalsFor / maxGoalBar) * 100)}%`}}
                        />
                      </div>
                      <span className="w-9 text-end text-xs font-extrabold text-[#141418] dark:text-white">
                        {fmt(advancedStats.goalsFor)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-[11px] text-[#646473] dark:text-[#9E9EAE]">
                        {isRtl ? 'متوقعة xG' : 'xG'}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#D99A00]"
                          style={{width: `${Math.min(100, (xgFor.value / maxGoalBar) * 100)}%`}}
                        />
                      </div>
                      <span className="w-9 text-end text-xs font-extrabold text-[#141418] dark:text-white">
                        {fmtDec(xgFor.value, 1)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#ECECF2] dark:border-white/[0.07] p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#141418] dark:text-white">
                      {isRtl ? 'الأهداف المستقبَلة مقابل xGA' : 'Goals Conceded vs xGA'}
                    </span>
                    <span
                      className={`tabular-nums ${
                        actualVsXga <= 0
                          ? 'text-[#0F7A4D] dark:text-[#4ED598]'
                          : 'text-[#C1121F] dark:text-[#FF8A93]'
                      }`}
                    >
                      {actualVsXga >= 0 ? '+' : ''}
                      {fmtDec(actualVsXga, 1)} {isRtl ? 'مقابل المتوقع' : 'vs expected'}
                    </span>
                  </div>
                  <div className="space-y-2 tabular-nums">
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-[11px] text-[#646473] dark:text-[#9E9EAE]">
                        {isRtl ? 'فعلية' : 'Actual'}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#C1121F]"
                          style={{width: `${Math.min(100, (advancedStats.goalsAgainst / maxGoalBar) * 100)}%`}}
                        />
                      </div>
                      <span className="w-9 text-end text-xs font-extrabold text-[#141418] dark:text-white">
                        {fmt(advancedStats.goalsAgainst)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-16 text-[11px] text-[#646473] dark:text-[#9E9EAE]">
                        {isRtl ? 'متوقعة xGA' : 'xGA'}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#8D8D9E]"
                          style={{width: `${Math.min(100, (xgAgainst.value / maxGoalBar) * 100)}%`}}
                        />
                      </div>
                      <span className="w-9 text-end text-xs font-extrabold text-[#141418] dark:text-white">
                        {fmtDec(xgAgainst.value, 1)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Deep Tactical Analyst Breakdown (3 columns) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              <div className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-4">
                <h4 className="font-display text-xs font-extrabold text-[#C1121F] mb-2">
                  {isRtl ? 'الهجوم وصناعة الفرص' : 'Attack & Chance Creation'}
                </h4>
                {renderMetricRow('ontarget_scoring_att_team', 'تسديدات على المرمى / م', 'Shots on Target / m')}
                {renderMetricRow('big_chance_team', 'الفرص المحققة', 'Big Chances')}
                {renderMetricRow('big_chance_missed_team', 'الفرص المهدرة', 'Big Chances Missed')}
                {renderMetricRow('touches_in_opp_box_team', 'لمسات داخل منطقة الخصم', 'Touches in Opp Box')}
                {renderMetricRow('corner_taken_team', 'الركنيات', 'Corners Won')}
                {renderMetricRow('set_piece_goals_team', 'أهداف الكرات الثابتة', 'Set Piece Goals')}
                {renderMetricRow('penalty_won_team', 'ركلات جزاء محتسبة', 'Penalties Awarded')}
              </div>

              <div className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-4">
                <h4 className="font-display text-xs font-extrabold text-[#B88A1F] dark:text-[#E2C275] mb-2">
                  {isRtl ? 'التمرير والبناء والتحكم' : 'Passing & Build-Up'}
                </h4>
                {renderMetricRow('possession_percentage_team', 'متوسط الاستحواذ', 'Avg Possession', '%')}
                {renderMetricRow('accurate_pass_team', 'تمريرات صحيحة / م', 'Accurate Passes / m')}
                {renderMetricRow('accurate_long_balls_team', 'كرات طويلة صحيحة / م', 'Long Balls / m')}
                {renderMetricRow('accurate_cross_team', 'عرضيات صحيحة / م', 'Crosses / m')}
                {renderMetricRow('goals_team_match', 'معدل التهديف / م', 'Goals / Match')}
                {renderMetricRow('clean_sheet_team', 'شباك نظيفة', 'Clean Sheets')}
              </div>

              <div className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-4">
                <h4 className="font-display text-xs font-extrabold text-[#0F7A4D] dark:text-[#4ED598] mb-2">
                  {isRtl ? 'الدفاع والضغط والانضباط' : 'Defense, Pressing & Discipline'}
                </h4>
                {renderMetricRow('poss_won_att_3rd_team', 'استرجاع بالثلث الهجومي / م', 'Won Final 3rd / m')}
                {renderMetricRow('total_tackle_team', 'تدخلات دفاعية / م', 'Tackles / Match')}
                {renderMetricRow('interception_team', 'اعتراضات / م', 'Interceptions / m')}
                {renderMetricRow('effective_clearance_team', 'تشتيت كرة / م', 'Clearances / m')}
                {renderMetricRow('saves_team', 'تصديات الحارس / م', 'Saves / Match')}
                {renderMetricRow('set_piece_goals_conceded_team', 'أهداف ثابتة مستقبَلة', 'Set Piece Conceded')}
                {renderMetricRow('penalty_conceded_team', 'ركلات جزاء ضد الفريق', 'Penalties Conceded')}
                {renderMetricRow('fk_foul_lost_team', 'أخطاء مرتكبة / م', 'Fouls / Match')}
                {renderMetricRow('total_yel_card_team', 'بطاقات صفراء', 'Yellow Cards')}
              </div>
            </div>
          </section>
        );
      })()}

      {/* 2. ATTACK & DEFENSE EFFICIENCY */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[#C1121F]" />
            <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {isRtl ? 'مؤشرات الكفاءة الهجومية والدفاعية' : 'Attack & Defense Efficiency'}
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-[#646473] dark:text-[#9E9EAE] tabular-nums">
            {fmt(overall.played)} {isRtl ? 'مباراة' : 'GP'}
          </span>
        </div>

        {/* Balance bar: Goals For vs Against */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold mb-1.5 tabular-nums">
            <span className="text-[#0F7A4D] dark:text-[#4ED598]">
              {isRtl ? `له ${fmt(overall.gf)} (${fmtPct(attackShare)})` : `GF ${fmt(overall.gf)} (${fmtPct(attackShare)})`}
            </span>
            <span className="text-[#C1121F] dark:text-[#FF8A93]">
              {isRtl ? `عليه ${fmt(overall.ga)} (${fmtPct(defenseShare)})` : `GA ${fmt(overall.ga)} (${fmtPct(defenseShare)})`}
            </span>
          </div>
          <div className="h-2.5 rounded-full overflow-hidden flex bg-[#F0F0F5] dark:bg-white/[0.08]">
            <div className="bg-[#0F7A4D] h-full" style={{width: `${attackShare}%`}} />
            <div className="bg-[#C1121F] h-full" style={{width: `${defenseShare}%`}} />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <MetricTile
            label={isRtl ? 'الأهداف / مباراة' : 'Goals / Match'}
            value={fmtDec(overall.gfPerMatch)}
            sub={isRtl ? 'المعدل الهجومي' : 'Attack rate'}
            accent="green"
          />
          <MetricTile
            label={isRtl ? 'استقبال / مباراة' : 'Conceded / Match'}
            value={fmtDec(overall.gaPerMatch)}
            sub={isRtl ? 'المعدل الدفاعي' : 'Defense rate'}
            accent="red"
          />
          <MetricTile
            label={isRtl ? 'الشباك النظيفة' : 'Clean Sheets'}
            value={fmtPct(overall.cleanSheetPct)}
            sub={`${fmt(overall.cleanSheets)} / ${fmt(overall.played)}`}
            accent="gold"
          />
          <MetricTile
            label={isRtl ? 'معدل التسجيل' : 'Scoring Rate'}
            value={fmtPct(overall.scoringRatePct)}
            sub={
              isRtl
                ? `فشل في التسجيل: ${fmt(overall.failedToScore)}`
                : `Failed to score: ${fmt(overall.failedToScore)}`
            }
          />
          <MetricTile
            label={isRtl ? 'فوز بشباك نظيفة' : 'Win to Nil'}
            value={fmtPct(overall.winToNilPct)}
            sub={`${fmt(overall.winToNil)} ${isRtl ? 'مباراة' : 'matches'}`}
            accent="green"
          />
          <MetricTile
            label={isRtl ? 'فوز بفارق +2 أو أكثر' : 'Dominant Wins (2+)'}
            value={fmtPct(overall.dominantWinsPct)}
            sub={`${fmt(overall.dominantWins)} ${isRtl ? 'مباراة' : 'matches'}`}
          />
          <MetricTile
            label={isRtl ? 'كلا الفريقين يسجل' : 'BTTS'}
            value={fmtPct(overall.bttsPct)}
            sub={`${fmt(overall.btts)} ${isRtl ? 'مباراة' : 'matches'}`}
          />
          <MetricTile
            label={isRtl ? 'إجمالي أهداف المباراة' : 'Total Goals / Match'}
            value={fmtDec(overall.totalGoalsPerMatch)}
            sub={`${isRtl ? 'فارق' : 'GD/G'}: ${overall.gdPerMatch >= 0 ? '+' : ''}${fmtDec(overall.gdPerMatch)}`}
          />
        </div>

        {/* Over 1.5 / 2.5 / 3.5 bars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#EFEFF3] dark:border-white/[0.07]">
          {[
            {label: isRtl ? 'أكثر من 1.5 هدف' : 'Over 1.5 Goals', value: overall.over15Pct},
            {label: isRtl ? 'أكثر من 2.5 هدف' : 'Over 2.5 Goals', value: overall.over25Pct},
            {label: isRtl ? 'أكثر من 3.5 هدف' : 'Over 3.5 Goals', value: overall.over35Pct},
          ].map((item) => (
            <div key={item.label} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="text-[#505060] dark:text-[#C5C5D2] font-medium">{item.label}</span>
                <span className="font-bold text-[#141418] dark:text-white">{fmtPct(item.value)}</span>
              </div>
              <div className="h-2 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#C1121F]"
                  style={{width: `${item.value}%`}}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. HOME VS AWAY SPLITS */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#C1121F]" />
          <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
            {isRtl ? 'الأداء على الأرض وخارج الأرض' : 'Home vs Away Splits'}
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[
            {title: isRtl ? 'على ملعبه (الأرض)' : 'Home', icon: Home, data: home},
            {title: isRtl ? 'خارج ملعبه (الضيف)' : 'Away', icon: Plane, data: away},
          ].map(({title, icon: Icon, data}) => (
            <div
              key={title}
              className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-[#C1121F]/[0.1] text-[#C1121F] dark:text-[#FF9AA2] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-display text-sm font-bold text-[#141418] dark:text-white">
                    {title}
                  </span>
                </div>
                <span className="text-xs text-[#646473] dark:text-[#9E9EAE] tabular-nums">
                  {fmt(data.played)} {isRtl ? 'مباراة' : 'GP'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
                <div className="rounded-lg bg-white dark:bg-[#15080B] py-2 border border-[#EFE3E3] dark:border-[#C1121F]/16">
                  <div className="text-sm font-extrabold text-[#141418] dark:text-white">
                    {fmt(data.won)}-{fmt(data.drawn)}-{fmt(data.lost)}
                  </div>
                  <div className="text-[10px] text-[#707080] dark:text-[#9E9EAE]">
                    {isRtl ? 'ف-ت-خ' : 'W-D-L'}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#15080B] py-2 border border-[#EFE3E3] dark:border-[#C1121F]/16">
                  <div className="text-sm font-extrabold text-[#0F7A4D] dark:text-[#4ED598]">
                    {fmtPct(data.winPct)}
                  </div>
                  <div className="text-[10px] text-[#707080] dark:text-[#9E9EAE]">
                    {isRtl ? 'نسبة الفوز' : 'Win %'}
                  </div>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#15080B] py-2 border border-[#EFE3E3] dark:border-[#C1121F]/16">
                  <div className="text-sm font-extrabold text-[#B88A1F] dark:text-[#E2C275]">
                    {fmtDec(data.ppg)}
                  </div>
                  <div className="text-[10px] text-[#707080] dark:text-[#9E9EAE]">
                    {isRtl ? 'نقطة/م' : 'PPG'}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#555565] dark:text-[#B6B6C4] pt-1 border-t border-[#EAEAEF] dark:border-white/[0.06] tabular-nums">
                <span>
                  {isRtl ? `له/عليه: ${fmt(data.gf)}:${fmt(data.ga)}` : `GF:GA ${fmt(data.gf)}:${fmt(data.ga)}`}
                </span>
                <span>
                  {isRtl
                    ? `${fmtDec(data.gfPerMatch)} / ${fmtDec(data.gaPerMatch)} بالمباراة`
                    : `${fmtDec(data.gfPerMatch)} / ${fmtDec(data.gaPerMatch)} pg`}
                </span>
                <span>
                  {isRtl ? `نظيفة ${fmtPct(data.cleanSheetPct)}` : `CS ${fmtPct(data.cleanSheetPct)}`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. FORM, STREAKS & EXTREMES */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-[#C1121F]" />
            <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {isRtl ? 'الفورمة والسلاسل وأبرز النتائج' : 'Form, Streaks & Extremes'}
            </h3>
          </div>
          <div className="text-xs text-[#646473] dark:text-[#9E9EAE] tabular-nums">
            {isRtl
              ? `آخر 5: ${fmtDec(analytics.last5Stats.ppg)} ن/م · آخر 10: ${fmtDec(analytics.last10Stats.ppg)} ن/م`
              : `L5: ${fmtDec(analytics.last5Stats.ppg)} PPG · L10: ${fmtDec(analytics.last10Stats.ppg)} PPG`}
          </div>
        </div>

        {/* Last 10 Form Strip */}
        <div>
          <div className="text-xs font-semibold text-[#555565] dark:text-[#A9A9B8] mb-2">
            {isRtl ? 'آخر 10 مباريات (الأحدث يميناً)' : 'Last 10 Matches (Newest First)'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {analytics.last10.map((m) => {
              const badge = resultBadge(m.result);
              return (
                <div
                  key={m.id}
                  title={`${m.opponent} (${m.gf}-${m.ga})`}
                  className="flex flex-col items-center gap-1"
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-extrabold ${badge.cls}`}
                  >
                    {badge.label}
                  </span>
                  <span className="text-[10px] text-[#707080] dark:text-[#9A9AAA] tabular-nums">
                    {fmt(m.gf)}-{fmt(m.ga)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Streaks */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <MetricTile
            label={isRtl ? 'أطول سلسلة انتصارات' : 'Longest Win Streak'}
            value={fmt(analytics.longestWin)}
            sub={isRtl ? 'متتالية' : 'matches'}
            accent="green"
          />
          <MetricTile
            label={isRtl ? 'أطول سلسلة بلا هزيمة' : 'Unbeaten Streak'}
            value={fmt(analytics.longestUnbeaten)}
            sub={
              isRtl
                ? `الحالية: ${fmt(analytics.curUnbeaten)}`
                : `Current: ${fmt(analytics.curUnbeaten)}`
            }
            accent="gold"
          />
          <MetricTile
            label={isRtl ? 'سلسلة شباك نظيفة' : 'Clean Sheet Streak'}
            value={fmt(analytics.longestCS)}
            sub={isRtl ? 'متتالية' : 'matches'}
          />
          <MetricTile
            label={isRtl ? 'سلسلة تسجيل متتالي' : 'Scoring Streak'}
            value={fmt(analytics.longestScoring)}
            sub={isRtl ? 'متتالية' : 'matches'}
          />
        </div>

        {/* Biggest Win / Loss / Highest Scoring */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-[#EFEFF3] dark:border-white/[0.07]">
          {analytics.biggestWin && (
            <ExtremeCard
              label={isRtl ? 'أكبر فوز' : 'Biggest Win'}
              score={`${fmt(analytics.biggestWin.gf)} - ${fmt(analytics.biggestWin.ga)}`}
              opponent={analytics.biggestWin.opponent}
              meta={`${analytics.biggestWin.competition} · ${formatTextDigits(analytics.biggestWin.dateLabel, numerals)}`}
              tone="green"
            />
          )}
          <ExtremeCard
            label={isRtl ? 'أكبر هزيمة' : 'Biggest Defeat'}
            score={
              analytics.biggestLoss
                ? `${fmt(analytics.biggestLoss.gf)} - ${fmt(analytics.biggestLoss.ga)}`
                : isRtl
                ? '—'
                : 'None'
            }
            opponent={
              analytics.biggestLoss
                ? analytics.biggestLoss.opponent
                : isRtl
                ? 'بلا هزائم في هذا النطاق'
                : 'No losses recorded'
            }
            meta={
              analytics.biggestLoss
                ? `${analytics.biggestLoss.competition} · ${formatTextDigits(analytics.biggestLoss.dateLabel, numerals)}`
                : ''
            }
            tone="red"
          />
          {analytics.highestScoring && (
            <ExtremeCard
              label={isRtl ? 'أعلى مباراة أهدافاً' : 'Highest-Scoring Match'}
              score={`${fmt(analytics.highestScoring.gf)} - ${fmt(analytics.highestScoring.ga)}`}
              opponent={analytics.highestScoring.opponent}
              meta={`${fmt(analytics.highestScoring.totalGoals)} ${isRtl ? 'أهداف' : 'goals'} · ${analytics.highestScoring.competition} · ${formatTextDigits(analytics.highestScoring.dateLabel, numerals)}`}
              tone="gold"
            />
          )}
        </div>
      </section>

      {/* 5. COMPETITION BREAKDOWN */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-[#C1121F]" />
          <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
            {isRtl ? 'التحليل حسب البطولة' : 'Breakdown by Competition'}
          </h3>
        </div>

        <div className="divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
          {analytics.competitions.map(({name, stats}) => (
            <div key={name} className="py-3.5 first:pt-0 last:pb-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-display text-sm font-bold text-[#141418] dark:text-white">
                  {name}
                </div>
                <div className="flex items-center gap-3 text-xs tabular-nums">
                  <span className="text-[#646473] dark:text-[#9E9EAE]">
                    {fmt(stats.played)} {isRtl ? 'م' : 'GP'}
                  </span>
                  <span className="font-bold text-[#0F7A4D] dark:text-[#4ED598]">
                    {fmt(stats.won)}-{fmt(stats.drawn)}-{fmt(stats.lost)}
                  </span>
                  <span className="text-[#505060] dark:text-[#C5C5D2]">
                    {fmt(stats.gf)}:{fmt(stats.ga)}
                  </span>
                  <span className="font-extrabold text-[#B88A1F] dark:text-[#E2C275]">
                    {fmtDec(stats.ppg)} {isRtl ? 'ن/م' : 'PPG'}
                  </span>
                </div>
              </div>
              <div className="h-2 rounded-full overflow-hidden flex bg-[#F0F0F5] dark:bg-white/[0.08]">
                {stats.won > 0 && (
                  <div className="bg-[#0F7A4D] h-full" style={{width: `${stats.winPct}%`}} />
                )}
                {stats.drawn > 0 && (
                  <div className="bg-[#D99A00] h-full" style={{width: `${stats.drawPct}%`}} />
                )}
                {stats.lost > 0 && (
                  <div className="bg-[#C1121F] h-full" style={{width: `${stats.lossPct}%`}} />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#707080] dark:text-[#9A9AAA] tabular-nums">
                <span>
                  {isRtl ? `نسبة الفوز ${fmtPct(stats.winPct)}` : `Win ${fmtPct(stats.winPct)}`}
                </span>
                <span>
                  {isRtl
                    ? `شباك نظيفة: ${fmt(stats.cleanSheets)} (${fmtPct(stats.cleanSheetPct)})`
                    : `CS: ${fmt(stats.cleanSheets)} (${fmtPct(stats.cleanSheetPct)})`}
                </span>
              </div>
            </div>
          ))}
        </div>

        {ahlyLeagueRow && (
          <div className="pt-3 border-t border-[#EFEFF3] dark:border-white/[0.07] text-xs text-[#646473] dark:text-[#9E9EAE] flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span>
              {isRtl ? 'موقف الدوري المصري الرسمي الآن:' : 'Official League Table Status:'}
            </span>
            <span className="font-semibold text-[#141418] dark:text-white">
              {isRtl
                ? `المركز ${fmt(ahlyLeagueRow.position)} · ${fmt(ahlyLeagueRow.points)} نقطة من ${fmt(ahlyLeagueRow.played)} مباراة`
                : `#${fmt(ahlyLeagueRow.position)} · ${fmt(ahlyLeagueRow.points)} pts in ${fmt(ahlyLeagueRow.played)} GP`}
            </span>
          </div>
        )}
      </section>

      {/* 6. SCORELINES & MARGINS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#C1121F]" />
            <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {isRtl ? 'النتائج الأكثر تكراراً' : 'Most Common Scorelines'}
            </h3>
          </div>
          <div className="space-y-3">
            {analytics.topScorelines.map((s) => {
              const barPct = Math.round((s.count / Math.max(1, overall.played)) * 100);
              const colorCls =
                s.result === 'W'
                  ? 'bg-[#0F7A4D]'
                  : s.result === 'D'
                  ? 'bg-[#D99A00]'
                  : 'bg-[#C1121F]';
              return (
                <div key={s.label} className="flex items-center gap-3 tabular-nums">
                  <span className="w-12 text-xs font-extrabold text-[#141418] dark:text-white dir-ltr text-center py-1 rounded-lg bg-[#F4F4F8] dark:bg-white/[0.06]">
                    {formatTextDigits(s.label, numerals)}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                    <div className={`h-full rounded-full ${colorCls}`} style={{width: `${Math.max(8, barPct * 2)}%`}} />
                  </div>
                  <span className="w-14 text-end text-xs font-semibold text-[#555565] dark:text-[#C5C5D2]">
                    {fmt(s.count)} {isRtl ? 'م' : 'x'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#C1121F]" />
            <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {isRtl ? 'توزيع فوارق الأهداف' : 'Victory & Result Margins'}
            </h3>
          </div>
          <div className="space-y-3">
            {analytics.margins.map((m) => {
              const pct = Math.round((m.count / Math.max(1, overall.played)) * 100);
              return (
                <div key={m.key} className="flex items-center gap-3 tabular-nums">
                  <span className="w-24 text-xs font-semibold text-[#484858] dark:text-[#C9C9D6] truncate">
                    {m.label}
                  </span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
                    <div className={`h-full rounded-full ${m.color}`} style={{width: `${pct}%`}} />
                  </div>
                  <span className="w-16 text-end text-xs font-bold text-[#141418] dark:text-white">
                    {fmt(m.count)} ({fmtPct(pct)})
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 7. SQUAD LEADERS: SCORERS, ASSISTS, MINUTES */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Scorers */}
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[#C1121F]" />
              <h3 className="font-display text-sm font-bold text-[#141418] dark:text-white">
                {isRtl ? 'أبرز الهدافين' : 'Top Scorers'}
              </h3>
            </div>
            <span className="text-[11px] text-[#707080] dark:text-[#9E9EAE] tabular-nums">
              {fmt(ahlyScorers.length)} {isRtl ? 'هداف' : 'scorers'}
            </span>
          </div>

          {ahlyScorers.slice(0, 5).map((s) => {
            const max = Math.max(1, ahlyScorers[0]?.goals || 1);
            return (
              <LeaderBarRow
                key={`${s.rank}-${s.player}`}
                name={s.player}
                photoUrl={s.photoUrl}
                valueLabel={
                  isRtl
                    ? `${fmt(s.goals)} هدف · ${fmt(s.assists)} صناعة`
                    : `${fmt(s.goals)} G · ${fmt(s.assists)} A`
                }
                pct={Math.round((s.goals / max) * 100)}
                colorCls="bg-[#C1121F]"
                onClick={
                  onSelectPlayer
                    ? () => onSelectPlayer({name: s.player, teamName: 'الأهلي', photoUrl: s.photoUrl})
                    : undefined
                }
              />
            );
          })}

          {topScorerShare > 0 && (
            <div className="pt-2.5 border-t border-[#EFEFF3] dark:border-white/[0.07] text-[11px] text-[#646473] dark:text-[#9E9EAE] tabular-nums">
              {isRtl
                ? `نسبة مساهمة الهداف الأول: ${fmtPct(topScorerShare)} من أهداف الفريق`
                : `Top scorer share: ${fmtPct(topScorerShare)} of team goals`}
            </div>
          )}
        </div>

        {/* Assists Leaders (YallaKora Live) */}
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B88A1F] dark:text-[#E2C275]" />
              <h3 className="font-display text-sm font-bold text-[#141418] dark:text-white">
                {isRtl ? 'صانعو الأهداف' : 'Top Assists'}
              </h3>
            </div>
            <span className="text-[11px] text-[#707080] dark:text-[#9E9EAE]">
              {isRtl ? 'الدوري' : 'League'}
            </span>
          </div>

          {teamLeaders && teamLeaders.assists.length > 0 ? (
            teamLeaders.assists.slice(0, 5).map((r) => {
              const max = Math.max(1, teamLeaders.assists[0]?.value || 1);
              return (
                <LeaderBarRow
                  key={`${r.rank}-${r.player}`}
                  name={r.player}
                  photoUrl={r.photoUrl}
                  valueLabel={fmt(r.value)}
                  pct={Math.round((r.value / max) * 100)}
                  colorCls="bg-[#D99A00]"
                  onClick={
                    onSelectPlayer
                      ? () => onSelectPlayer({name: r.player, teamName: 'الأهلي', photoUrl: r.photoUrl})
                      : undefined
                  }
                />
              );
            })
          ) : (
            <p className="text-xs text-[#707080] dark:text-[#9E9EAE] py-4 text-center">
              {isRtl ? 'جاري جلب قائمة صناع الأهداف...' : 'Loading assists leaders...'}
            </p>
          )}
        </div>

        {/* Minutes Played (YallaKora Live) */}
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0F7A4D]" />
              <h3 className="font-display text-sm font-bold text-[#141418] dark:text-white">
                {isRtl ? 'الأكثر مشاركة بالدقائق' : 'Minutes Played'}
              </h3>
            </div>
            <span className="text-[11px] text-[#707080] dark:text-[#9E9EAE]">
              {isRtl ? 'الدوري' : 'League'}
            </span>
          </div>

          {teamLeaders && teamLeaders.minutes.length > 0 ? (
            teamLeaders.minutes.slice(0, 5).map((r) => {
              const max = Math.max(1, teamLeaders.minutes[0]?.value || 1);
              return (
                <LeaderBarRow
                  key={`${r.rank}-${r.player}`}
                  name={r.player}
                  photoUrl={r.photoUrl}
                  valueLabel={`${fmt(r.value)}′`}
                  pct={Math.round((r.value / max) * 100)}
                  colorCls="bg-[#0F7A4D]"
                  onClick={
                    onSelectPlayer
                      ? () => onSelectPlayer({name: r.player, teamName: 'الأهلي', photoUrl: r.photoUrl})
                      : undefined
                  }
                />
              );
            })
          ) : (
            <p className="text-xs text-[#707080] dark:text-[#9E9EAE] py-4 text-center">
              {isRtl ? 'جاري جلب دقائق اللعب...' : 'Loading minutes played...'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};

interface MetricTileProps {
  label: string;
  value: string;
  sub?: string;
  accent?: 'green' | 'red' | 'gold';
}

const MetricTile: React.FC<MetricTileProps> = ({label, value, sub, accent}) => {
  const color =
    accent === 'green'
      ? 'text-[#0F7A4D] dark:text-[#4ED598]'
      : accent === 'red'
      ? 'text-[#C1121F] dark:text-[#FF8A93]'
      : accent === 'gold'
      ? 'text-[#B88A1F] dark:text-[#E2C275]'
      : 'text-[#141418] dark:text-white';

  return (
    <div className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-3.5">
      <div className="text-[11px] font-medium text-[#646473] dark:text-[#9E9EAE] truncate">
        {label}
      </div>
      <div className={`font-display text-xl font-extrabold tabular-nums mt-1 ${color}`}>
        {value}
      </div>
      {sub && (
        <div className="text-[10px] text-[#7B7B8B] dark:text-[#8E8E9E] mt-0.5 truncate tabular-nums">
          {sub}
        </div>
      )}
    </div>
  );
};

const ExtremeCard: React.FC<{
  label: string;
  score: string;
  opponent: string;
  meta: string;
  tone: 'green' | 'red' | 'gold';
}> = ({label, score, opponent, meta, tone}) => {
  const toneCls =
    tone === 'green'
      ? 'text-[#0F7A4D] dark:text-[#4ED598]'
      : tone === 'red'
      ? 'text-[#C1121F] dark:text-[#FF8A93]'
      : 'text-[#B88A1F] dark:text-[#E2C275]';
  return (
    <div className="rounded-xl border border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] p-3.5 space-y-1">
      <div className="text-[11px] font-semibold text-[#646473] dark:text-[#9E9EAE]">{label}</div>
      <div className={`font-display text-xl font-extrabold tabular-nums ${toneCls}`}>{score}</div>
      <div className="text-xs font-bold text-[#141418] dark:text-white truncate">{opponent}</div>
      {meta && (
        <div className="text-[10px] text-[#787888] dark:text-[#8E8E9E] truncate">{meta}</div>
      )}
    </div>
  );
};

const LeaderBarRow: React.FC<{
  name: string;
  photoUrl?: string;
  valueLabel: string;
  pct: number;
  colorCls: string;
  onClick?: () => void;
}> = ({name, photoUrl, valueLabel, pct, colorCls, onClick}) => {
  const inner = (
    <>
      <div className="w-8 h-8 rounded-full overflow-hidden bg-[#EFEFF4] dark:bg-white/[0.08] shrink-0">
        <SafeImage
          src={photoUrl}
          alt={name}
          className="w-full h-full object-cover object-top"
        />
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#141418] dark:text-white truncate">
            {name}
          </span>
          <span className="text-xs font-extrabold text-[#141418] dark:text-white tabular-nums shrink-0">
            {valueLabel}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[#EFEFF4] dark:bg-white/[0.08] overflow-hidden">
          <div className={`h-full rounded-full ${colorCls}`} style={{width: `${Math.max(8, pct)}%`}} />
        </div>
      </div>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full flex items-center gap-2.5 text-start rounded-xl -mx-1.5 px-1.5 py-1 hover:bg-[#F5F5F9] dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
      >
        {inner}
      </button>
    );
  }

  return <div className="flex items-center gap-2.5">{inner}</div>;
};
