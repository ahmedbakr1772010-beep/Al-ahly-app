import React, {useEffect, useState} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ban,
  Calendar,
  Clock,
  ExternalLink,
  Film,
  Info,
  Loader2,
  MapPin,
  Play,
  Tv,
  UserCheck,
} from 'lucide-react';
import {
  AppLanguage,
  LineupPlayer,
  MatchEvent,
  MatchEventType,
  MatchHighlightVideo,
  MatchItem,
  NumeralSystem,
  PlayerSeasonProfile,
  ScorerRow,
} from '../types';
import {formatNum, formatTextDigits, getCountdownParts} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {MatchDetailApiResponse} from '../utils/liveData';
import {resolvePlayerProfile} from '../data/playerProfiles';
import {ClubBadge} from './ClubBadge';
import {PlayerModal} from './PlayerModal';

export type MatchModalTab = 'details' | 'events' | 'videos' | 'lineup' | 'stats';

const TIMELINE_ORDER: Record<MatchEventType, number> = {
  goal: 1,
  penalty: 2,
  penalty_miss: 3,
  var_cancel: 4,
  var_review: 5,
  red: 6,
  yellow: 7,
  sub: 8,
  half: 0,
};

function normalizeChronologicalTimeline(
  rawEvents: MatchEvent[],
  isFinished: boolean,
  language: AppLanguage
): MatchEvent[] {
  let hasRawKickoff = false;
  let hasRawHalfTime = false;
  let hasRawSecondHalf = false;
  let hasRawFullTime = false;
  const nonHalf: MatchEvent[] = [];

  for (const ev of rawEvents) {
    if (ev.type === 'half') {
      const label = ev.player || '';
      if (/بدأت|بداية المباراة|الشوط الاول|الشوط الأول|Kick-off/i.test(label)) hasRawKickoff = true;
      if (/نهاية الشوط|استراحة|Half Time/i.test(label)) hasRawHalfTime = true;
      if (/الشوط الثاني|Second Half/i.test(label)) hasRawSecondHalf = true;
      if (/انتهت|نهاية المباراة|Full Time/i.test(label)) hasRawFullTime = true;
      continue;
    }
    nonHalf.push(ev);
  }

  const sortAsc = (a: MatchEvent, b: MatchEvent) => {
    const ta = a.minute * 100 + (a.extraMinute ?? 0);
    const tb = b.minute * 100 + (b.extraMinute ?? 0);
    if (ta !== tb) return ta - tb;
    return (TIMELINE_ORDER[a.type] ?? 9) - (TIMELINE_ORDER[b.type] ?? 9);
  };

  const firstHalf = nonHalf.filter((e) => e.minute <= 45).sort(sortAsc);
  const secondHalf = nonHalf.filter((e) => e.minute >= 46 && e.minute <= 90).sort(sortAsc);
  const extraTime = nonHalf.filter((e) => e.minute > 90).sort(sortAsc);

  const hasExtraTime = extraTime.length > 0;
  const showSecondHalf =
    isFinished || secondHalf.length > 0 || hasExtraTime || hasRawSecondHalf || hasRawFullTime;
  const showHalfTime = showSecondHalf || hasRawHalfTime;
  const showKickoff = isFinished || firstHalf.length > 0 || showHalfTime || hasRawKickoff;
  const showFullTime = isFinished || hasRawFullTime;
  const isAr = language === 'ar';

  const out: MatchEvent[] = [];
  if (showKickoff) {
    out.push({
      minute: 0,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'بداية المباراة' : 'Kick-off',
    });
  }
  out.push(...firstHalf);
  if (showHalfTime) {
    out.push({
      minute: 45,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'نهاية الشوط الأول' : 'Half Time',
    });
  }
  if (showSecondHalf) {
    out.push({
      minute: 46,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'بداية الشوط الثاني' : 'Second Half',
    });
  }
  out.push(...secondHalf);
  if (hasExtraTime) {
    out.push({
      minute: 90,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'نهاية الوقت الأصلي' : 'End of 90\'',
    });
    out.push({
      minute: 91,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'الأشواط الإضافية' : 'Extra Time',
    });
    out.push(...extraTime);
  }
  if (showFullTime) {
    out.push({
      minute: hasExtraTime ? 120 : 90,
      type: 'half',
      teamSide: 'neutral',
      player: isAr ? 'نهاية المباراة' : 'Full Time',
    });
  }
  return out;
}

interface MatchModalProps {
  match: MatchItem | null;
  initialTab?: MatchModalTab;
  numerals: NumeralSystem;
  language: AppLanguage;
  nowMs: number;
  refreshSignal?: number;
  scorers?: ScorerRow[];
  onMatchDetailUpdate?: (matchId: string, detail: MatchDetailApiResponse) => void;
  onClose: () => void;
}

const SoccerBallIcon: React.FC<{className?: string}> = ({className = 'w-4 h-4'}) => (
  <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#FFFFFF" stroke="#141418" strokeWidth="1.6" />
    <polygon points="12,7 15.5,9.5 14.2,13.6 9.8,13.6 8.5,9.5" fill="#141418" />
    <path
      d="M12 7V2.8M15.5 9.5L20 7.8M14.2 13.6L17.6 18.2M9.8 13.6L6.4 18.2M8.5 9.5L4 7.8"
      stroke="#141418"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
);

const EventBadgeIcon: React.FC<{type: MatchEventType}> = ({type}) => {
  if (type === 'goal') {
    return (
      <span className="w-7 h-7 rounded-full bg-emerald-500/12 flex items-center justify-center shrink-0">
        <SoccerBallIcon className="w-4.5 h-4.5" />
      </span>
    );
  }
  if (type === 'penalty') {
    return (
      <span className="w-7 h-7 rounded-full bg-amber-500/15 ring-1 ring-amber-500/50 flex items-center justify-center shrink-0">
        <SoccerBallIcon className="w-4.5 h-4.5" />
      </span>
    );
  }
  if (type === 'sub') {
    return (
      <span className="w-7 h-7 rounded-full bg-[#F1F1F5] dark:bg-white/10 flex items-center justify-center gap-0 shrink-0">
        <ArrowDown className="w-3.5 h-3.5 text-[#C1121F] -mx-0.5" strokeWidth={2.5} />
        <ArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 -mx-0.5" strokeWidth={2.5} />
      </span>
    );
  }
  if (type === 'yellow') {
    return (
      <span className="w-7 h-7 rounded-full bg-amber-500/12 flex items-center justify-center shrink-0">
        <span className="w-3.5 h-[18px] rounded-[2px] bg-[#FACC15] border border-[#CA8A04] shadow-2xs" />
      </span>
    );
  }
  if (type === 'red') {
    return (
      <span className="w-7 h-7 rounded-full bg-red-500/12 flex items-center justify-center shrink-0">
        <span className="w-3.5 h-[18px] rounded-[2px] bg-[#DC2626] border border-[#991B1B] shadow-2xs" />
      </span>
    );
  }
  if (type === 'penalty_miss') {
    return (
      <span className="relative w-7 h-7 rounded-full bg-red-500/12 flex items-center justify-center shrink-0">
        <SoccerBallIcon className="w-4 h-4 opacity-75" />
        <span className="absolute -bottom-0.5 -end-0.5 w-3.5 h-3.5 rounded-full bg-[#DC2626] text-white text-[9px] font-black leading-none flex items-center justify-center ring-1 ring-white dark:ring-[#17171C]">
          ✕
        </span>
      </span>
    );
  }
  if (type === 'var_cancel') {
    return (
      <span className="w-7 h-7 rounded-full bg-red-600/15 text-[#C1121F] ring-1 ring-[#C1121F]/35 flex items-center justify-center text-[9px] font-black shrink-0">
        ✕VAR
      </span>
    );
  }
  if (type === 'var_review') {
    return (
      <span className="w-7 h-7 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/50 flex items-center justify-center text-[9px] font-extrabold shrink-0">
        VAR
      </span>
    );
  }
  return (
    <span className="w-7 h-7 rounded-full bg-red-600/15 text-[#C1121F] flex items-center justify-center shrink-0">
      <Ban className="w-4 h-4" />
    </span>
  );
};

const PlayerRowAvatar: React.FC<{name: string; photoUrl?: string}> = ({name, photoUrl}) => {
  const [failed, setFailed] = useState(false);
  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-full object-cover object-top bg-[#EAEAEF] dark:bg-white/10 ring-1 ring-black/5 dark:ring-white/10 shrink-0"
      />
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-[#C1121F]/12 text-[#C1121F] dark:bg-[#C1121F]/25 dark:text-[#FF9AA2] flex items-center justify-center font-display font-bold text-sm shrink-0">
      {name.slice(0, 1)}
    </div>
  );
};

function ratingBadgeClass(rating: number): string {
  if (rating >= 7.8) return 'bg-emerald-600 text-white';
  if (rating >= 7.0) return 'bg-emerald-500 text-white';
  if (rating >= 6.5) return 'bg-amber-500 text-[#141418]';
  return 'bg-[#3A3A46] text-white';
}

function getShortPlayerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return fullName.trim();
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

function buildFormationRows(players: LineupPlayer[], formation?: string): LineupPlayer[][] {
  if (players.length === 0) return [];

  // 1. Prefer explicit tactical lineIndex buckets from live/match feeds (e.g. 0=GK, 1=DEF, 2=CDM, 3=AM, 4=FWD)
  const withLineIdx = players.filter((p) => typeof p.lineIndex === 'number');
  if (withLineIdx.length >= players.length * 0.7) {
    const grouped = new Map<number, LineupPlayer[]>();
    for (const p of players) {
      const idx = p.lineIndex ?? 2;
      const arr = grouped.get(idx) ?? [];
      arr.push(p);
      grouped.set(idx, arr);
    }
    const keys = Array.from(grouped.keys()).sort((a, b) => b - a); // Top = FWD/S, Bottom = GK
    if (keys.length >= 3) {
      return keys.map((k) => grouped.get(k) || []).filter((r) => r.length > 0);
    }
  }

  // 2. Split by formation string (e.g. "4-2-3-1", "4-1-2-3", "4-3-3", "3-4-3")
  if (formation && players.length >= 11) {
    const parts = formation
      .trim()
      .split(/[-–—\s]+/)
      .map((n) => Number(n))
      .filter((n) => Number.isFinite(n) && n > 0);
    const sum = parts.reduce((acc, n) => acc + n, 0);
    if (parts.length >= 2 && sum === players.length - 1) {
      const gk = [players[0]];
      const lines: LineupPlayer[][] = [];
      let cursor = 1;
      for (const count of parts) {
        lines.push(players.slice(cursor, cursor + count));
        cursor += count;
      }
      return [...lines.reverse(), gk].filter((r) => r.length > 0);
    }
  }

  // 3. Fallback grouping by granular position tags
  const gk: LineupPlayer[] = [];
  const def: LineupPlayer[] = [];
  const cdm: LineupPlayer[] = [];
  const mid: LineupPlayer[] = [];
  const am: LineupPlayer[] = [];
  const fwd: LineupPlayer[] = [];
  for (const p of players) {
    const pos = (p.position || '').toUpperCase();
    if (pos === 'GK' || /حارس/.test(pos)) gk.push(p);
    else if (pos === 'DEF' || /مدافع|دفاع/.test(pos)) def.push(p);
    else if (pos === 'CDM') cdm.push(p);
    else if (pos === 'AM') am.push(p);
    else if (pos === 'MID' || /وسط/.test(pos)) mid.push(p);
    else if (pos === 'FWD' || /مهاجم|هجوم/.test(pos)) fwd.push(p);
    else mid.push(p);
  }
  const rows = [fwd, am, mid, cdm, def, gk].filter((r) => r.length > 0);
  if (rows.length > 0) return rows;

  return [
    players.slice(8, 11),
    players.slice(5, 8),
    players.slice(1, 5),
    players.slice(0, 1),
  ].filter((r) => r.length > 0);
}

const PitchPlayerNode: React.FC<{
  player: LineupPlayer;
  numerals: NumeralSystem;
  isAhly?: boolean;
  onSelectPlayer?: (p: LineupPlayer) => void;
}> = ({player, numerals, isAhly, onSelectPlayer}) => {
  const [imgFailed, setImgFailed] = useState(false);
  return (
    <button
      type="button"
      onClick={() => onSelectPlayer?.(player)}
      className="flex flex-col items-center gap-1 min-w-0 max-w-[92px] cursor-pointer group focus:outline-none"
      title={player.name}
    >
      <div className="relative inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-110 group-active:scale-95">
        {/* Player Circle with Photo */}
        <div
          className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full overflow-hidden border-2 shadow-lg flex items-center justify-center shrink-0 transition-colors ${
            isAhly
              ? 'border-white group-hover:border-amber-300 bg-[#7D0B14]'
              : 'border-white/90 group-hover:border-amber-300 bg-[#1B2230]'
          }`}
        >
          {player.photoUrl && !imgFailed ? (
            <img
              src={player.photoUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <span className="font-display font-bold text-white text-sm">
              {player.name.slice(0, 1)}
            </span>
          )}
        </div>

        {/* Rating Badge right next to player photo */}
        {typeof player.rating === 'number' && (
          <span
            className={`absolute -top-1 -end-2 px-1.5 py-0.5 rounded-md text-[10px] font-extrabold leading-none tabular-nums shadow-md ring-1 ring-black/25 ${ratingBadgeClass(
              player.rating
            )}`}
          >
            {formatNum(player.rating.toFixed(1), numerals)}
          </span>
        )}

        {/* Shirt Number Badge on the side */}
        {typeof player.number === 'number' && (
          <span className="absolute -bottom-0.5 -start-1.5 min-w-[20px] h-[20px] px-1 rounded-full bg-[#111115]/92 text-white text-[10px] font-extrabold leading-none tabular-nums flex items-center justify-center shadow-md ring-1 ring-white/50">
            {formatNum(player.number, numerals)}
          </span>
        )}
      </div>

      {/* Player Name Underneath */}
      <span className="px-1.5 py-0.5 rounded bg-black/65 backdrop-blur-[2px] text-white text-[10px] sm:text-[11px] font-bold leading-tight text-center truncate max-w-[86px] shadow-xs group-hover:bg-[#C1121F] transition-colors">
        {getShortPlayerName(player.name)}
      </span>
    </button>
  );
};

const FootballPitch: React.FC<{
  teamName: string;
  players: LineupPlayer[];
  formation?: string;
  badgeText: string;
  numerals: NumeralSystem;
  isAhly?: boolean;
  onSelectPlayer?: (p: LineupPlayer) => void;
}> = ({teamName, players, formation, badgeText, numerals, isAhly, onSelectPlayer}) => {
  const rows = buildFormationRows(players, formation);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <h3 className="font-display text-sm font-bold text-[#141418] dark:text-white">
            {teamName}
          </h3>
          {formation && (
            <span
              dir="ltr"
              className="px-2 py-0.5 rounded-md bg-[#141418]/[0.07] dark:bg-white/[0.1] text-[#141418] dark:text-white text-[11px] font-extrabold tabular-nums"
            >
              {formatTextDigits(formation, numerals)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium hidden sm:inline">
            اضغط على أي لاعب لعرض أرقامه
          </span>
          <span className="text-[11px] font-semibold text-[#C1121F]">{badgeText}</span>
        </div>
      </div>

      {/* Green Soccer Pitch Container */}
      <div
        dir="ltr"
        className={`relative rounded-2xl overflow-hidden border border-emerald-900/40 shadow-inner ${
          rows.length >= 5 ? 'min-h-[500px] sm:min-h-[540px]' : 'min-h-[430px] sm:min-h-[470px]'
        } flex flex-col justify-between py-5 px-3 sm:px-5`}
        style={{
          backgroundImage:
            'repeating-linear-gradient(180deg, #1d7038 0px, #1d7038 48px, #196231 48px, #196231 96px)',
        }}
      >
        {/* Crisp White Field Markings */}
        <div className="pointer-events-none absolute inset-2.5 border-2 border-white/45 rounded-lg" />
        {/* Halfway Line */}
        <div className="pointer-events-none absolute inset-x-2.5 top-1/2 -translate-y-1/2 border-t-2 border-white/40" />
        {/* Center Circle & Spot */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border-2 border-white/40" />
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white/60" />
        {/* Top Penalty Box */}
        <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 w-[56%] h-16 border-x-2 border-b-2 border-white/40 rounded-b-sm" />
        <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 w-[28%] h-7 border-x-2 border-b-2 border-white/40 rounded-b-xs" />
        {/* Bottom Penalty Box */}
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-[56%] h-16 border-x-2 border-t-2 border-white/40 rounded-t-sm" />
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 w-[28%] h-7 border-x-2 border-t-2 border-white/40 rounded-t-xs" />

        {/* Player Rows (Attack -> Midfield lines -> Defense -> GK).
            FilGoal/YS list each line RIGHT -> LEFT (e.g. RB, RCB, LCB, LB and RW, CAM, LW).
            Inside dir="ltr", flex-row-reverse puts index 0 on the RIGHT and last index on the LEFT. */}
        <div className="relative z-10 flex-1 flex flex-col justify-between gap-3.5 py-1">
          {rows.map((row, rowIdx) => (
            <div
              key={rowIdx}
              className="flex flex-row-reverse items-center justify-around gap-1.5 sm:gap-3"
            >
              {row.map((player, pIdx) => (
                <PitchPlayerNode
                  key={`${player.name}-${pIdx}`}
                  player={player}
                  numerals={numerals}
                  isAhly={isAhly}
                  onSelectPlayer={onSelectPlayer}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const BenchList: React.FC<{
  teamName: string;
  players: LineupPlayer[];
  numerals: NumeralSystem;
  language: AppLanguage;
  onSelectPlayer?: (p: LineupPlayer) => void;
}> = ({teamName, players, numerals, language, onSelectPlayer}) => {
  if (players.length === 0) return null;
  const isAr = language === 'ar';
  const sorted = [...players].sort((a, b) => {
    const aSub = typeof a.subInMinute === 'number' || Boolean(a.replacedPlayer);
    const bSub = typeof b.subInMinute === 'number' || Boolean(b.replacedPlayer);
    if (aSub !== bSub) return aSub ? -1 : 1;
    return (a.subInMinute ?? 999) - (b.subInMinute ?? 999);
  });

  return (
    <div className="rounded-2xl border border-[#E6E6EB] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-[#1E1E25] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-display text-xs sm:text-sm font-bold text-[#141418] dark:text-white">
          {isAr ? `البدلاء — ${teamName}` : `Substitutes — ${teamName}`}
        </h4>
        <span className="text-[11px] font-semibold text-[#646473] dark:text-[#9E9EAE] tabular-nums">
          {formatNum(sorted.length, numerals)} {isAr ? 'لاعب' : 'players'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {sorted.map((p, idx) => {
          const entered = typeof p.subInMinute === 'number' || Boolean(p.replacedPlayer);
          const minStr =
            typeof p.subInMinute === 'number'
              ? p.subInExtraMinute
                ? `${p.subInMinute}+${p.subInExtraMinute}'`
                : `${p.subInMinute}'`
              : '';
          return (
            <button
              type="button"
              onClick={() => onSelectPlayer?.(p)}
              key={`${p.name}-${idx}`}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 border text-start cursor-pointer hover:border-[#C1121F]/55 hover:shadow-sm transition-all ${
                entered
                  ? 'bg-emerald-500/[0.07] dark:bg-emerald-500/[0.1] border-emerald-500/30'
                  : 'bg-white dark:bg-[#17171C] border-[#EFEFF3] dark:border-white/[0.07]'
              }`}
            >
              <PlayerRowAvatar name={p.name} photoUrl={p.photoUrl} />

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {typeof p.number === 'number' && (
                    <span className="text-[11px] font-extrabold text-[#C1121F] tabular-nums">
                      #{formatNum(p.number, numerals)}
                    </span>
                  )}
                  <span className="font-semibold text-xs sm:text-sm text-[#141418] dark:text-white truncate">
                    {p.name}
                  </span>
                  {entered && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
                      <ArrowUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
                      {minStr && <span>{formatTextDigits(minStr, numerals)}</span>}
                    </span>
                  )}
                </div>

                {entered ? (
                  p.replacedPlayer ? (
                    <div className="flex items-center gap-1 text-[11px] font-semibold text-[#C1121F] dark:text-[#FF7A85] mt-0.5">
                      <ArrowDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
                      <span className="truncate">{p.replacedPlayer}</span>
                    </div>
                  ) : null
                ) : (
                  p.position && (
                    <div className="text-[11px] text-[#707080] dark:text-[#9E9EAE] mt-0.5">
                      {p.position}
                    </div>
                  )
                )}
              </div>

              {typeof p.rating === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums shrink-0 ${ratingBadgeClass(
                    p.rating
                  )}`}
                >
                  {formatNum(p.rating.toFixed(1), numerals)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const MatchModal: React.FC<MatchModalProps> = ({
  match,
  initialTab = 'details',
  numerals,
  language,
  nowMs,
  refreshSignal = 0,
  scorers,
  onMatchDetailUpdate,
  onClose,
}) => {
  const t = STRINGS[language];
  const isRtl = language === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const [tab, setTab] = useState<MatchModalTab>(initialTab);
  const [detail, setDetail] = useState<MatchDetailApiResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null);
  const [selectedPlayerProfile, setSelectedPlayerProfile] = useState<PlayerSeasonProfile | null>(null);

  const handleOpenPlayer = (
    p: LineupPlayer | {name: string; photoUrl?: string},
    teamOverride?: string
  ) => {
    if (!p.name) return;
    const tName = teamOverride || match?.homeTeam?.name || 'الأهلي';
    const profile = resolvePlayerProfile(
      {
        name: p.name,
        teamName: tName,
        position: (p as LineupPlayer).position,
        number: (p as LineupPlayer).number,
        photoUrl: p.photoUrl,
        rating: (p as LineupPlayer).rating,
      },
      scorers
    );
    setSelectedPlayerProfile(profile);
  };

  useEffect(() => {
    setTab(initialTab);
    setPlayingVideoId(null);
  }, [match?.id, initialTab]);

  const fetchMatchDetail = (filgoalId: string, refresh: boolean, isCancelled?: () => boolean) => {
    if (!refresh) {
      setLoadingDetail(true);
      setDetailError(false);
    }
    fetch(`/api/match/${encodeURIComponent(filgoalId)}${refresh ? '?refresh=1' : ''}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: MatchDetailApiResponse | null) => {
        if (isCancelled && isCancelled()) return;
        if (data) {
          setDetail(data);
          setDetailError(false);
          if (match?.id && onMatchDetailUpdate) {
            onMatchDetailUpdate(match.id, data);
          }
        } else if (!refresh) {
          setDetailError(true);
        }
      })
      .catch(() => {
        if ((!isCancelled || !isCancelled()) && !refresh) {
          setDetailError(true);
        }
      })
      .finally(() => {
        if ((!isCancelled || !isCancelled()) && !refresh) setLoadingDetail(false);
      });
  };

  useEffect(() => {
    setDetail(null);
    if (!match?.filgoalId) {
      return;
    }
    let cancelled = false;
    const filgoalId = match.filgoalId;

    fetchMatchDetail(filgoalId, false, () => cancelled);

    // Poll every 5s if match is live or within active window (-120m to +185m of kickoff)
    const kickoffMs = match.isoDate ? new Date(match.isoDate).getTime() : NaN;
    const isNearLive =
      match.status === 'live' ||
      (Number.isFinite(kickoffMs) &&
        Date.now() >= kickoffMs - 120 * 60 * 1000 &&
        Date.now() <= kickoffMs + 185 * 60 * 1000);

    const pollId = isNearLive
      ? window.setInterval(() => fetchMatchDetail(filgoalId, true, () => cancelled), 5 * 1000)
      : undefined;

    return () => {
      cancelled = true;
      if (pollId) window.clearInterval(pollId);
    };
  }, [match?.filgoalId, match?.isoDate, match?.status]);

  useEffect(() => {
    if (!match?.filgoalId || refreshSignal === 0) return;
    fetchMatchDetail(match.filgoalId, true);
  }, [refreshSignal, match?.filgoalId]);

  useEffect(() => {
    if (!match) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [match, onClose]);

  if (!match) return null;

  const homeScore = detail?.homeScore ?? match.homeScore;
  const awayScore = detail?.awayScore ?? match.awayScore;
  const rawEvents = (detail?.events?.length ? detail.events : match.events) ?? [];
  const isMatchFinished =
    detail?.matchStatusIndicator === 3 ||
    match.status === 'finished' ||
    /انتهت|نهاية المباراة/i.test(detail?.matchStatusName || '') ||
    rawEvents.some((e) => e.type === 'half' && /انتهت|نهاية المباراة/i.test(e.player));
  const isLive =
    !isMatchFinished &&
    (detail?.matchStatusIndicator === 2 ||
      detail?.isLive === true ||
      match.status === 'live' ||
      Boolean(detail?.liveMinute && detail.liveMinute !== 'انتهت'));
  const isUpcoming = !isLive && !isMatchFinished;
  const countdown = isUpcoming ? getCountdownParts(match.isoDate, nowMs) : null;
  const liveClockLabel = (() => {
    const raw =
      detail?.liveMinute ||
      match.liveMinute ||
      detail?.matchStatusName ||
      match.statusText ||
      (language === 'ar' ? 'مباشر' : 'LIVE');
    if (raw === 'انتهت') return t.fullTime;
    return formatTextDigits(raw, numerals);
  })();
  const events = normalizeChronologicalTimeline(rawEvents, isMatchFinished, language);
  const keyHighlights = (detail?.highlights?.length ? detail.highlights : match.highlights) ?? [];
  const highlightVideo = detail?.highlightVideo ?? match.highlightVideo;
  const matchVideos: MatchHighlightVideo[] = (() => {
    const rawList: MatchHighlightVideo[] = [
      ...(highlightVideo
        ? [{...highlightVideo, category: highlightVideo.category || 'highlight'}]
        : []),
      ...(detail?.videos ?? match.videos ?? []),
    ];
    const seen = new Set<string>();
    const out: MatchHighlightVideo[] = [];
    for (const v of rawList) {
      if (!v?.videoId || seen.has(v.videoId)) continue;
      seen.add(v.videoId);
      out.push({
        ...v,
        watchUrl: v.watchUrl || `https://www.youtube.com/watch?v=${v.videoId}`,
        embeddable: v.embeddable ?? true,
      });
    }
    return out;
  })();
  const isDomesticComp = !/أبطال|افريقيا|أفريقيا|كونفدرالية|الكونفدرالية|كأس العالم|إنتركونتيننتال|انتركونتيننتال|سوبر أفريقي|سوبر افريقي|CAF|FIFA/i.test(
    match.competition || ''
  );
  const safeYoutubeUrl = (url?: string, videoId?: string): string => {
    if (url && /^https:\/\/(www\.)?youtube\.com\//i.test(url)) return url;
    if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
      return `https://www.youtube.com/watch?v=${videoId}`;
    }
    return 'https://www.youtube.com/';
  };
  const stats = (detail?.stats?.length ? detail.stats : match.stats) ?? [];
  const round = detail?.round ?? match.round;
  const referee = detail?.referee ?? match.referee;
  const stadium = detail?.stadium ?? match.stadium;
  const channel = detail?.channel ?? match.channel;
  const homeFormation = detail?.homeFormation ?? match.homeFormation;
  const awayFormation = detail?.awayFormation ?? match.awayFormation;
  const homeLineupPlayers: LineupPlayer[] =
    detail?.homeLineupPlayers?.length
      ? detail.homeLineupPlayers
      : match.homeLineupPlayers?.length
        ? match.homeLineupPlayers
        : (match.homeLineup ?? []).map((name) => ({name}));
  const awayLineupPlayers: LineupPlayer[] =
    detail?.awayLineupPlayers?.length
      ? detail.awayLineupPlayers
      : match.awayLineupPlayers?.length
        ? match.awayLineupPlayers
        : (match.awayLineup ?? []).map((name) => ({name}));
  const homeBenchPlayers: LineupPlayer[] =
    detail?.homeBenchPlayers?.length
      ? detail.homeBenchPlayers
      : match.homeBenchPlayers ?? [];
  const awayBenchPlayers: LineupPlayer[] =
    detail?.awayBenchPlayers?.length
      ? detail.awayBenchPlayers
      : match.awayBenchPlayers ?? [];
  const lineupStatus: 'official' | 'expected' | 'unavailable' =
    homeLineupPlayers.length === 0 && awayLineupPlayers.length === 0
      ? 'unavailable'
      : detail?.lineupStatus && detail.lineupStatus !== 'unavailable'
        ? detail.lineupStatus
        : match.lineupStatus && match.lineupStatus !== 'unavailable'
          ? match.lineupStatus
          : 'expected';

  return (
    <div className="animate-view-fade space-y-5 max-w-4xl mx-auto">
      {/* Top Page Navigation Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] text-sm font-semibold text-[#141418] dark:text-white hover:border-[#C1121F]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <BackIcon className="w-4 h-4" />
          <span>{isRtl ? 'رجوع' : 'Back'}</span>
        </button>

        <div className="text-xs font-medium text-[#646473] dark:text-[#9E9EAE] truncate text-center flex-1">
          {match.competition} · {formatTextDigits(round, numerals)}
        </div>

        <div className="w-10 shrink-0" />
      </div>

      {/* Full-Width Hero Scoreboard Band — Non-reversed scores pinned inside each team column */}
      <section className="relative rounded-2xl md:rounded-3xl overflow-hidden bg-gradient-to-br from-[#0A0A0D] via-[#1B080A] to-[#8C0D16] text-white px-5 py-7 md:px-10 md:py-10 shadow-lg border border-white/10">
        <div className="relative z-10 text-center text-xs font-semibold text-white/80 mb-5">
          {match.competition} · {formatTextDigits(round, numerals)}
        </div>

        <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] items-center gap-4 md:gap-8">
          <div className="flex flex-col items-center gap-3 text-center min-w-0">
            <ClubBadge team={match.homeTeam} size="lg" />
            <span className="font-display font-bold text-base md:text-xl leading-tight">
              {match.homeTeam.name}
            </span>
            {!isUpcoming && (
              <span className="font-display text-4xl md:text-5xl font-extrabold tabular-nums">
                {formatNum(homeScore ?? 0, numerals)}
              </span>
            )}
          </div>

          <div className="text-center px-2 shrink-0">
            {isUpcoming ? (
              <div className="space-y-1.5">
                <div className="font-display text-2xl md:text-3xl font-bold text-white/85">
                  {t.vs}
                </div>
                <div className="text-xs md:text-sm text-white/85 whitespace-nowrap">
                  {formatTextDigits(match.dateLabel, numerals)}
                </div>
                <div className="text-xs text-white/70 tabular-nums whitespace-nowrap">
                  {formatTextDigits(match.timeLabel, numerals)}
                </div>
              </div>
            ) : isLive ? (
              <div className="space-y-2 flex flex-col items-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C1121F] text-white text-xs font-bold shadow-sm whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                  <span className="tabular-nums">
                    {language === 'ar' ? `مباشر · ${liveClockLabel}` : `LIVE · ${liveClockLabel}`}
                  </span>
                </div>
                {detail?.matchStatusName &&
                  detail.matchStatusName !== detail.liveMinute &&
                  !/مباشر/.test(detail.matchStatusName) && (
                    <div className="text-[11px] font-medium text-white/80 whitespace-nowrap">
                      {detail.matchStatusName}
                    </div>
                  )}
                <div className="text-lg font-bold text-white/50">-</div>
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-lg font-bold text-white/50">-</div>
                <div className="text-xs font-semibold text-white/85 whitespace-nowrap">
                  {t.fullTime}
                </div>
                <div className="text-[11px] text-white/70 whitespace-nowrap">
                  {formatTextDigits(match.dateLabel, numerals)}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-3 text-center min-w-0">
            <ClubBadge team={match.awayTeam} size="lg" />
            <span className="font-display font-bold text-base md:text-xl leading-tight">
              {match.awayTeam.name}
            </span>
            {!isUpcoming && (
              <span className="font-display text-4xl md:text-5xl font-extrabold tabular-nums">
                {formatNum(awayScore ?? 0, numerals)}
              </span>
            )}
          </div>
        </div>

        {isUpcoming && countdown && !countdown.isPast && (
          <div className="relative z-10 mt-6 pt-5 border-t border-white/15 grid grid-cols-4 gap-3 text-center max-w-md mx-auto">
            {[
              {label: t.day, value: countdown.days},
              {label: t.hour, value: countdown.hours},
              {label: t.minute, value: countdown.minutes},
              {label: t.second, value: countdown.seconds},
            ].map((unit) => (
              <div key={unit.label}>
                <div className="font-display text-xl md:text-2xl font-bold tabular-nums text-white">
                  {formatNum(String(unit.value).padStart(2, '0'), numerals)}
                </div>
                <div className="text-[11px] text-white/65">{unit.label}</div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5 Dedicated Page Tabs: Details | Events | Videos | Lineup | Stats */}
      <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-[#EFEFF3] dark:bg-[#1E1E25] overflow-x-auto no-scrollbar">
        {[
          {id: 'details' as const, label: t.details},
          {id: 'events' as const, label: t.events},
          {id: 'videos' as const, label: t.videos},
          {id: 'lineup' as const, label: t.lineup},
          {id: 'stats' as const, label: t.stats},
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 min-h-[42px] px-3.5 text-xs sm:text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                : 'text-[#5A5A68] dark:text-[#B4B4C2] hover:text-[#141418] dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
        {loadingDetail && (
          <Loader2 className="w-4 h-4 text-[#C1121F] animate-spin mx-2 shrink-0" />
        )}
      </div>

      {/* Page Body Card */}
      <section className="bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] rounded-2xl p-5 md:p-7 space-y-6 shadow-xs">
        {detailError && match.filgoalId && (
          <div className="rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-red-900 dark:text-red-200">
            <span>
              {language === 'ar'
                ? 'تعذر تحميل تفاصيل المباراة حالياً.'
                : 'Could not load match details right now.'}
            </span>
            <button
              type="button"
              onClick={() => fetchMatchDetail(match.filgoalId!, true)}
              className="px-3 py-1.5 rounded-lg bg-[#C1121F] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            </button>
          </div>
        )}
        {/* 1. DETAILS */}
        {tab === 'details' && (
          <div className="space-y-5">
            {match.summary && (
              <p className="text-sm md:text-base leading-relaxed text-[#363640] dark:text-[#D4D4DC]">
                {formatTextDigits(match.summary, numerals)}
              </p>
            )}
            <div className="divide-y divide-[#ECECF0] dark:divide-white/[0.07] border-t border-b border-[#ECECF0] dark:border-white/[0.07] text-sm">
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <Info className="w-4 h-4" />
                  <span>{t.round}</span>
                </span>
                <span className="font-semibold text-end">{formatTextDigits(round, numerals)}</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <Calendar className="w-4 h-4" />
                  <span>{t.date}</span>
                </span>
                <span className="font-semibold">{formatTextDigits(match.dateLabel, numerals)}</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <Clock className="w-4 h-4" />
                  <span>{t.time}</span>
                </span>
                <span className="font-semibold tabular-nums">
                  {formatTextDigits(match.timeLabel, numerals)}
                </span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <MapPin className="w-4 h-4" />
                  <span>{t.stadium}</span>
                </span>
                <span className="font-semibold text-end">{stadium}</span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <Tv className="w-4 h-4" />
                  <span>{t.channel}</span>
                </span>
                <span className="font-semibold" dir="ltr">
                  {channel}
                </span>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-4">
                <span className="flex items-center gap-2 text-[#646473] dark:text-[#9E9EAE]">
                  <UserCheck className="w-4 h-4" />
                  <span>{t.referee}</span>
                </span>
                <span className="font-semibold">
                  {referee || (language === 'ar' ? 'يُحدد لاحقاً' : 'TBD')}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* 2. EVENTS CHRONOLOGICALLY */}
        {tab === 'events' && (
          <div className="space-y-4">
            <h3 className="font-display text-base font-bold mb-3 text-[#141418] dark:text-white">
              {t.events}
            </h3>
            {events.length === 0 ? (
              <div className="rounded-xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.07] p-8 text-center text-sm text-[#646473] dark:text-[#9E9EAE]">
                {t.noEvents}
              </div>
            ) : (
              <div className="divide-y divide-[#EFEFF2] dark:divide-white/[0.06]">
                {events.map((ev, i) => {
                  if (ev.type === 'half') {
                    return (
                      <div
                        key={i}
                        className="py-2.5 text-center text-xs font-bold text-[#6C6C7B] dark:text-[#A4A4B4] bg-[#F7F7FA] dark:bg-white/[0.03] rounded-lg my-2"
                      >
                        {ev.player}
                      </div>
                    );
                  }

                  const minuteText = ev.extraMinute
                    ? `${ev.minute}+${ev.extraMinute}'`
                    : `${ev.minute}'`;
                  const teamName =
                    ev.teamSide === 'home'
                      ? match.homeTeam.name
                      : ev.teamSide === 'away'
                        ? match.awayTeam.name
                        : '';

                  const fallbackLabelMap: Record<MatchEventType, string> = {
                    goal: language === 'ar' ? 'هدف' : 'Goal',
                    penalty: language === 'ar' ? 'ركلة جزاء' : 'Penalty Goal',
                    penalty_miss: language === 'ar' ? 'ضربة جزاء ضائعة' : 'Missed Penalty',
                    yellow: language === 'ar' ? 'بطاقة صفراء' : 'Yellow Card',
                    red: language === 'ar' ? 'بطاقة حمراء' : 'Red Card',
                    sub: language === 'ar' ? 'تبديل' : 'Substitution',
                    var_cancel: language === 'ar' ? 'هدف ملغي' : 'Disallowed Goal',
                    var_review: language === 'ar' ? 'مراجعة الفار' : 'VAR Review',
                    half: '',
                  };
                  const detailLabel = ev.detail || fallbackLabelMap[ev.type];

                  return (
                    <div key={i} className="py-3.5 flex items-center gap-3.5 text-sm">
                      <span
                        className="w-12 text-xs font-extrabold tabular-nums text-[#C1121F] shrink-0"
                        dir="ltr"
                      >
                        {formatTextDigits(minuteText, numerals)}
                      </span>
                      <EventBadgeIcon type={ev.type} />
                      <div className="min-w-0 flex-1">
                        {ev.type === 'sub' ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleOpenPlayer({name: ev.player}, teamName)}
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold cursor-pointer hover:underline text-start"
                                title={language === 'ar' ? 'عرض أرقام اللاعب' : 'View player stats'}
                              >
                                <ArrowUp className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                                <span>{ev.player}</span>
                              </button>
                              {ev.playerOut && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenPlayer({name: ev.playerOut!}, teamName)}
                                  className="inline-flex items-center gap-1 text-xs text-[#C1121F] dark:text-[#FF8A93] font-medium cursor-pointer hover:underline text-start"
                                  title={language === 'ar' ? 'عرض أرقام اللاعب' : 'View player stats'}
                                >
                                  <ArrowDown className="w-3.5 h-3.5 shrink-0" strokeWidth={2.75} />
                                  <span>{ev.playerOut}</span>
                                </button>
                              )}
                            </div>
                            <div className="text-xs text-[#6B6B7A] dark:text-[#9898A8]">
                              {teamName}
                              {detailLabel ? `${teamName ? ' · ' : ''}${detailLabel}` : ''}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleOpenPlayer({name: ev.player, photoUrl: ev.playerPhoto}, teamName)}
                                className="font-semibold text-[#141418] dark:text-[#F2F2F6] cursor-pointer hover:text-[#C1121F] transition-colors text-start"
                                title={language === 'ar' ? 'عرض أرقام اللاعب' : 'View player stats'}
                              >
                                {ev.player}
                              </button>
                            </div>
                            <div className="text-xs text-[#6B6B7A] dark:text-[#9898A8] mt-0.5">
                              {teamName}
                              {detailLabel ? `${teamName ? ' · ' : ''}${detailLabel}` : ''}
                            </div>
                          </>
                        )}
                      </div>
                      {ev.playerPhoto && ev.type !== 'sub' && (
                        <PlayerRowAvatar name={ev.player} photoUrl={ev.playerPhoto} />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 3. VIDEOS — Highlights, Full Match & Official Free Watch Links */}
        {tab === 'videos' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2 text-[#141418] dark:text-white">
                <Film className="w-4.5 h-4.5 text-[#C1121F]" />
                <span>{language === 'ar' ? 'فيديوهات وملخص المباراة' : 'Match Videos & Watch Links'}</span>
              </h3>
              <span className="text-[11px] font-medium text-[#646473] dark:text-[#9E9EAE]">
                {isDomesticComp
                  ? language === 'ar'
                    ? 'كورة بلس · أون سبورت'
                    : 'Kora Plus · ON Sport'
                  : language === 'ar'
                    ? 'beIN SPORTS · CAF TV'
                    : 'beIN SPORTS · CAF TV'}
              </span>
            </div>

            {matchVideos.length > 0 ? (
              <div className="space-y-5">
                {matchVideos.map((vid, idx) => {
                  const isPlaying = playingVideoId === vid.videoId;
                  const externalWatchUrl = safeYoutubeUrl(vid.watchUrl, vid.videoId);
                  const categoryBadge =
                    vid.category === 'live'
                      ? language === 'ar' ? 'بث مباشر' : 'LIVE'
                      : vid.category === 'full_match'
                        ? language === 'ar' ? 'المباراة كاملة' : 'Full Match'
                        : vid.category === 'highlight'
                          ? language === 'ar' ? 'ملخص وأهداف' : 'Highlights'
                          : language === 'ar' ? 'فيديو رسمي' : 'Official';

                  return (
                    <div
                      key={vid.videoId}
                      className="rounded-2xl overflow-hidden bg-[#101014] border border-[#E6E6EB] dark:border-white/[0.1] shadow-xs"
                    >
                      <div className="relative aspect-video w-full bg-black">
                        {isPlaying && vid.embeddable !== false ? (
                          <iframe
                            src={`${vid.embedUrl}${vid.embedUrl.includes('?') ? '&' : '?'}autoplay=1`}
                            title={vid.title}
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            allowFullScreen
                          />
                        ) : vid.embeddable !== false ? (
                          <button
                            type="button"
                            onClick={() => setPlayingVideoId(vid.videoId)}
                            className="group relative w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C1121F]"
                            aria-label={language === 'ar' ? 'تشغيل الفيديو داخل التطبيق' : 'Play video inside the app'}
                          >
                            <img
                              src={vid.thumbnailUrl}
                              alt={vid.title}
                              loading={idx === 0 ? 'eager' : 'lazy'}
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />
                            <span className="absolute top-3 start-3 z-10 px-2.5 py-1 rounded-lg bg-[#C1121F] text-white text-[11px] font-bold">
                              {categoryBadge}
                            </span>
                            <span className="relative z-10 w-16 h-16 rounded-full bg-[#C1121F] group-hover:bg-[#9E0E19] text-white flex items-center justify-center shadow-2xl ring-4 ring-white/25 transition-transform duration-200 group-hover:scale-105">
                              <Play className="w-7 h-7 fill-white ms-0.5" />
                            </span>
                            <span className="absolute bottom-3.5 inset-x-4 z-10 text-start text-xs font-semibold text-white/95 line-clamp-1">
                              {language === 'ar' ? 'اضغط للتشغيل داخل التطبيق' : 'Tap to play inside the app'}
                            </span>
                          </button>
                        ) : (
                          <a
                            href={externalWatchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group relative w-full h-full flex items-center justify-center"
                          >
                            <img
                              src={vid.thumbnailUrl}
                              alt={vid.title}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/20" />
                            <span className="absolute top-3 start-3 z-10 px-2.5 py-1 rounded-lg bg-[#C1121F] text-white text-[11px] font-bold">
                              {categoryBadge}
                            </span>
                            <span className="relative z-10 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#C1121F] text-white text-sm font-bold shadow-2xl">
                              <ExternalLink className="w-4 h-4" />
                              <span>{language === 'ar' ? 'مشاهدة على يوتيوب' : 'Watch on YouTube'}</span>
                            </span>
                          </a>
                        )}
                      </div>
                      <div className="px-4 py-3 bg-[#FAFAFC] dark:bg-[#1E1E25] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs md:text-sm font-semibold text-[#141418] dark:text-[#F4F4F6] leading-snug line-clamp-2">
                            {formatTextDigits(vid.title, numerals)}
                          </div>
                          {vid.sourceLabel && (
                            <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE]">
                              {vid.sourceLabel}
                            </div>
                          )}
                        </div>
                        <a
                          href={externalWatchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-[#C1121F] hover:bg-[#9E0E19] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{language === 'ar' ? 'فتح على يوتيوب' : 'Open on YouTube'}</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : loadingDetail ? (
              <div className="rounded-xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.07] p-8 flex items-center justify-center gap-2.5 text-sm text-[#646473] dark:text-[#9E9EAE]">
                <Loader2 className="w-4 h-4 animate-spin text-[#C1121F]" />
                <span>
                  {language === 'ar'
                    ? 'جاري جلب الفيديوهات الرسمية للمباراة تلقائياً...'
                    : 'Fetching official match videos automatically...'}
                </span>
              </div>
            ) : (
              <div className="rounded-xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.07] p-6 text-center space-y-2">
                <div className="font-display text-sm font-bold text-[#141418] dark:text-white">
                  {language === 'ar'
                    ? 'لا توجد روابط فيديو رسمية متاحة للمباراة حالياً'
                    : 'No official video links available for this match yet'}
                </div>
                <p className="text-xs text-[#646473] dark:text-[#9E9EAE] max-w-md mx-auto leading-relaxed">
                  {language === 'ar'
                    ? isDomesticComp
                      ? 'سيتم إضافة رابط مشاهدة المباراة أو الملخص تلقائياً فور توفره على قناة كورة بلس أو أون سبورت الرسمية على يوتيوب.'
                      : 'سيتم إضافة رابط الملخص أو البث المجاني الرسمي تلقائياً فور توفره على قناة beIN SPORTS أو CAF TV على يوتيوب.'
                    : isDomesticComp
                      ? 'Official Kora Plus / ON Sport YouTube links will appear here automatically once published.'
                      : 'Official free beIN SPORTS / CAF TV YouTube links will appear here automatically once published.'}
                </p>
              </div>
            )}

            {/* Key Match Highlights / Moments (أبرز اللقطات) */}
            {keyHighlights.length > 0 && (
              <div className="pt-4 border-t border-[#ECECF0] dark:border-white/[0.08] space-y-3">
                <h4 className="font-display text-sm font-bold text-[#141418] dark:text-white">
                  {language === 'ar' ? 'أبرز اللقطات والهايلايتس' : 'Key Highlights'}
                </h4>
                <div className="divide-y divide-[#EFEFF2] dark:divide-white/[0.06] rounded-xl bg-[#FAFAFC] dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.08] px-3.5">
                  {keyHighlights.map((hl) => (
                    <div key={hl.id} className="py-3 flex items-center gap-3 text-sm">
                      <span
                        className="w-12 text-xs font-extrabold tabular-nums text-[#C1121F] shrink-0"
                        dir="ltr"
                      >
                        {formatTextDigits(hl.minute, numerals)}
                      </span>
                      <EventBadgeIcon type={hl.type} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-xs sm:text-sm text-[#141418] dark:text-[#F4F4F6] truncate">
                          {formatTextDigits(hl.title, numerals)}
                        </div>
                        {hl.description && (
                          <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate mt-0.5">
                            {formatTextDigits(hl.description, numerals)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Official Free YouTube Channels Shortcut */}
            <div className="pt-4 border-t border-[#ECECF0] dark:border-white/[0.08] space-y-2.5">
              <div className="text-xs font-semibold text-[#646473] dark:text-[#9E9EAE]">
                {language === 'ar' ? 'القنوات الرسمية المجانية على يوتيوب' : 'Official Free YouTube Channels'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {isDomesticComp ? (
                  <>
                    <a
                      href={`https://www.youtube.com/@KoraPlusOfficial/streams`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FAFAFC] dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141418] dark:text-white truncate">
                          {language === 'ar' ? 'كورة بلس · البث المباشر الرسمي' : 'Kora Plus · Official Live'}
                        </div>
                        <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate">
                          {language === 'ar' ? 'البطولات المحلية على يوتيوب' : 'Domestic matches on YouTube'}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#C1121F] shrink-0" />
                    </a>
                    <a
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`كورة بلس ${match.homeTeam.name} ${match.awayTeam.name}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FAFAFC] dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141418] dark:text-white truncate">
                          {language === 'ar' ? 'بحث تلقائي عن الماتش في يوتيوب' : 'Search Match on YouTube'}
                        </div>
                        <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate">
                          {match.homeTeam.name} × {match.awayTeam.name}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#C1121F] shrink-0" />
                    </a>
                  </>
                ) : (
                  <>
                    <a
                      href="https://www.youtube.com/@beINSPORTS/streams"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FAFAFC] dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141418] dark:text-white truncate">
                          {language === 'ar' ? 'beIN SPORTS · البث المجاني الرسمي' : 'beIN SPORTS · Official YouTube'}
                        </div>
                        <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate">
                          {language === 'ar' ? 'مقاطع وبث مجاني على يوتيوب' : 'Official free streams & clips'}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#C1121F] shrink-0" />
                    </a>
                    <a
                      href="https://www.youtube.com/@CAF_Online"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#FAFAFC] dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#141418] dark:text-white truncate">
                          {language === 'ar' ? 'CAF TV · القناة الرسمية' : 'CAF TV · Official Channel'}
                        </div>
                        <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate">
                          {language === 'ar' ? 'ملخصات البطولات الأفريقية' : 'African competitions highlights'}
                        </div>
                      </div>
                      <ExternalLink className="w-4 h-4 text-[#C1121F] shrink-0" />
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. LINEUP (Official vs Expected from real sources, or Unavailable) */}
        {tab === 'lineup' && (
          <div className="space-y-5">
            {lineupStatus === 'unavailable' ||
            (homeLineupPlayers.length === 0 && awayLineupPlayers.length === 0) ? (
              <div className="rounded-2xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.08] p-8 text-center space-y-2">
                <div className="font-display text-base font-bold text-[#141418] dark:text-white">
                  {language === 'ar' ? 'التشكيلة غير متاحة حالياً' : 'Lineup Not Available Yet'}
                </div>
                <p className="text-xs md:text-sm text-[#646473] dark:text-[#9E9EAE] max-w-md mx-auto leading-relaxed">
                  {language === 'ar'
                    ? 'لم يصدر التشكيل المتوقع أو الرسمي لهذه المباراة بعد. سيظهر تشكيل الفريقين فور نشره.'
                    : 'Neither the expected nor official lineup for this match has been published yet.'}
                </p>
              </div>
            ) : (
              <>
                <div
                  className={`rounded-xl p-4 text-xs md:text-sm leading-relaxed border ${
                    lineupStatus === 'official'
                      ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <strong className="font-bold me-1.5">
                    {lineupStatus === 'official' ? t.officialLineup : t.expectedLineup}:
                  </strong>
                  <span>{lineupStatus === 'official' ? t.officialNote : t.expectedNote}</span>
                </div>

                <div className="space-y-8">
                  <div className="space-y-3">
                    {homeLineupPlayers.length > 0 ? (
                      <FootballPitch
                        teamName={match.homeTeam.name}
                        players={homeLineupPlayers}
                        formation={homeFormation}
                        badgeText={lineupStatus === 'official' ? t.officialLineup : t.expectedLineup}
                        numerals={numerals}
                        isAhly={match.homeTeam.isAhly}
                        onSelectPlayer={(p) => handleOpenPlayer(p, match.homeTeam.name)}
                      />
                    ) : (
                      <div className="rounded-xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.08] p-5 text-center text-xs md:text-sm text-[#646473] dark:text-[#9E9EAE]">
                        {language === 'ar'
                          ? `تشكيل ${match.homeTeam.name} غير متاح حالياً`
                          : `${match.homeTeam.name} lineup is currently unavailable`}
                      </div>
                    )}
                    <BenchList
                      teamName={match.homeTeam.name}
                      players={homeBenchPlayers}
                      numerals={numerals}
                      language={language}
                      onSelectPlayer={(p) => handleOpenPlayer(p, match.homeTeam.name)}
                    />
                  </div>

                  <div className="space-y-3">
                    {awayLineupPlayers.length > 0 ? (
                      <FootballPitch
                        teamName={match.awayTeam.name}
                        players={awayLineupPlayers}
                        formation={awayFormation}
                        badgeText={lineupStatus === 'official' ? t.officialLineup : t.expectedLineup}
                        numerals={numerals}
                        isAhly={match.awayTeam.isAhly}
                        onSelectPlayer={(p) => handleOpenPlayer(p, match.awayTeam.name)}
                      />
                    ) : (
                      <div className="rounded-xl bg-[#FAFAFC] dark:bg-white/[0.03] border border-[#ECECF0] dark:border-white/[0.08] p-5 text-center text-xs md:text-sm text-[#646473] dark:text-[#9E9EAE]">
                        {language === 'ar'
                          ? `تشكيل ${match.awayTeam.name} غير متاح حالياً`
                          : `${match.awayTeam.name} lineup is currently unavailable`}
                      </div>
                    )}
                    <BenchList
                      teamName={match.awayTeam.name}
                      players={awayBenchPlayers}
                      numerals={numerals}
                      language={language}
                      onSelectPlayer={(p) => handleOpenPlayer(p, match.awayTeam.name)}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 4. STATS ONLY (ratings live next to each player photo in Lineup) */}
        {tab === 'stats' && (
          <div className="space-y-6">
            {stats.length > 0 ? (
              <div className="space-y-4">
                <h3 className="font-display text-base font-bold text-[#141418] dark:text-white">
                  {t.stats}
                </h3>
                {stats.map((s) => {
                  const total = Math.max(s.homeValue + s.awayValue, 1);
                  const homePct = Math.round((s.homeValue / total) * 100);
                  return (
                    <div key={s.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
                        <span>
                          {formatNum(s.homeValue, numerals)}
                          {s.isPercent ? '%' : ''}
                        </span>
                        <span className="font-medium text-[#5E5E6D] dark:text-[#A4A4B4]">
                          {s.label}
                        </span>
                        <span>
                          {formatNum(s.awayValue, numerals)}
                          {s.isPercent ? '%' : ''}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#ECECF0] dark:bg-white/10 overflow-hidden flex">
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${homePct}%`,
                            backgroundColor: match.homeTeam.isAhly ? '#C1121F' : '#2C2C38',
                          }}
                        />
                        <div
                          className="h-full transition-all duration-300"
                          style={{
                            width: `${100 - homePct}%`,
                            backgroundColor: match.awayTeam.isAhly ? '#C1121F' : '#8A8A9A',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-[#646473] dark:text-[#9E9EAE]">
                {language === 'ar'
                  ? 'ستتوفر إحصائيات المباراة فور بدء اللعب وتحديث البيانات.'
                  : 'Match statistics will appear once live data is available.'}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Season Player Details Modal */}
      <PlayerModal
        player={selectedPlayerProfile}
        onClose={() => setSelectedPlayerProfile(null)}
        language={language}
        numerals={numerals}
      />
    </div>
  );
};
