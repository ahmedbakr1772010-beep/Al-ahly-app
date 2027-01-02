import React, {useMemo, useState} from 'react';
import {AppLanguage, MatchItem, NumeralSystem} from '../types';
import {formatNum, formatTextDigits} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {ClubBadge} from './ClubBadge';

interface MatchesViewProps {
  matches: MatchItem[];
  error: string | null;
  onRefresh: () => void;
  numerals: NumeralSystem;
  language: AppLanguage;
  onSelectMatch: (match: MatchItem) => void;
}

type MatchFilterStatus = 'upcoming' | 'finished';

function formatMatchDayDate(match: MatchItem, language: AppLanguage): string {
  if (match.isoDate) {
    const dt = new Date(match.isoDate);
    if (Number.isFinite(dt.getTime())) {
      try {
        return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
          timeZone: 'Africa/Cairo',
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }).format(dt);
      } catch {
        // Fallback to dateLabel
      }
    }
  }
  return match.dateLabel;
}

export const MatchesView: React.FC<MatchesViewProps> = ({
  matches,
  error,
  onRefresh,
  numerals,
  language,
  onSelectMatch,
}) => {
  const t = STRINGS[language];
  const [statusTab, setStatusTab] = useState<MatchFilterStatus>('upcoming');

  const filtered = useMemo(() => {
    if (statusTab === 'upcoming') {
      return matches
        .filter((m) => m.status === 'live' || m.status === 'upcoming')
        .sort((a, b) => {
          if (a.status === 'live' && b.status !== 'live') return -1;
          if (b.status === 'live' && a.status !== 'live') return 1;
          return 0;
        });
    }
    return matches.filter((m) => m.status === 'finished');
  }, [matches, statusTab]);

  return (
    <div className="animate-view-fade space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[#141418] dark:text-white">
          {t.matchesTitle}
        </h1>

        <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl w-full md:w-auto">
          <button
            type="button"
            onClick={() => setStatusTab('upcoming')}
            className={`flex-1 md:flex-initial min-h-[40px] px-5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusTab === 'upcoming'
                ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                : 'text-[#6A5255] dark:text-[#C8B2B5] hover:text-[#1A1112] dark:hover:text-white'
            }`}
          >
            {t.upcoming}
          </button>
          <button
            type="button"
            onClick={() => setStatusTab('finished')}
            className={`flex-1 md:flex-initial min-h-[40px] px-5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              statusTab === 'finished'
                ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                : 'text-[#6A5255] dark:text-[#C8B2B5] hover:text-[#1A1112] dark:hover:text-white'
            }`}
          >
            {t.finished}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900 dark:text-red-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[38px] px-4 rounded-xl bg-[#C1121F] text-white text-xs font-semibold cursor-pointer"
          >
            {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-10 text-center">
          <p className="font-display font-bold text-base text-[#141418] dark:text-white">
            {language === 'ar' ? 'لا توجد مباريات حالياً' : 'No matches found'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((match) => {
            const isFinished = match.status === 'finished';
            const isLive = match.status === 'live';
            const showScore = isFinished || isLive;
            const dayDate = formatMatchDayDate(match, language);
            const cleanTime = match.timeLabel.replace(' بتوقيت القاهرة', '').trim();
            const liveLabel =
              match.liveMinute && match.liveMinute !== 'مباشر'
                ? language === 'ar'
                  ? `مباشر · ${match.liveMinute}`
                  : `LIVE · ${match.liveMinute}`
                : language === 'ar'
                  ? 'مباشر'
                  : 'LIVE';

            return (
              <article
                key={match.id}
                onClick={() => onSelectMatch(match)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectMatch(match);
                  }
                }}
                className={`group relative overflow-hidden bg-white dark:bg-[#170A0D] border rounded-2xl p-5 flex flex-col gap-4 cursor-pointer transition-colors ${
                  isLive
                    ? 'border-[#C49A3A]/70 ring-1 ring-[#C1121F]/35 dark:bg-gradient-to-br dark:from-[#2B080D] dark:to-[#170A0D] ahly-kit-stripe'
                    : 'border-[#E8DADA] dark:border-[#C1121F]/22 hover:border-[#C49A3A]/60 dark:hover:bg-[#200B10]'
                }`}
              >
                {/* ONLY: Competition + Day/Date + Time OR Live Minute */}
                <div className="flex items-center justify-between gap-3 text-xs text-[#646473] dark:text-[#9E9EAE]">
                  <span className="font-semibold text-[#1E1E26] dark:text-[#EAEAEF] truncate">
                    {match.round &&
                    match.round !== match.competition &&
                    match.round !== 'مباراة منتهية' &&
                    match.round !== 'مباراة قادمة'
                      ? `${match.competition} · ${formatTextDigits(match.round, numerals)}`
                      : match.competition}
                  </span>
                  {isLive ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C1121F] text-white text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                      <span>{formatTextDigits(liveLabel, numerals)}</span>
                    </span>
                  ) : (
                    <span className="font-medium text-[#C1121F] tabular-nums whitespace-nowrap shrink-0">
                      {formatTextDigits(
                        isFinished ? dayDate : `${dayDate}${cleanTime ? ` · ${cleanTime}` : ''}`,
                        numerals
                      )}
                    </span>
                  )}
                </div>

                {/* Teams & Non-Reversed Scores */}
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1">
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClubBadge team={match.homeTeam} size="md" />
                      <span
                        className={`font-display text-sm md:text-[15px] truncate ${
                          match.homeTeam.isAhly
                            ? 'font-bold text-[#141418] dark:text-white'
                            : 'font-semibold text-[#30303B] dark:text-[#DCDCE4]'
                        }`}
                      >
                        {match.homeTeam.name}
                      </span>
                    </div>
                    {showScore && (
                      <span className="font-display text-xl font-extrabold tabular-nums text-[#141418] dark:text-white shrink-0">
                        {formatNum(match.homeScore ?? 0, numerals)}
                      </span>
                    )}
                  </div>

                  <div className="px-1.5 text-center shrink-0">
                    {showScore ? (
                      <span className="text-xs font-bold text-[#9A9AA8]">-</span>
                    ) : (
                      <span className="text-xs font-bold text-[#C1121F]">{t.vs}</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 min-w-0">
                    {showScore ? (
                      <span className="font-display text-xl font-extrabold tabular-nums text-[#141418] dark:text-white shrink-0">
                        {formatNum(match.awayScore ?? 0, numerals)}
                      </span>
                    ) : (
                      <span />
                    )}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`font-display text-sm md:text-[15px] truncate ${
                          match.awayTeam.isAhly
                            ? 'font-bold text-[#141418] dark:text-white'
                            : 'font-semibold text-[#30303B] dark:text-[#DCDCE4]'
                        }`}
                      >
                        {match.awayTeam.name}
                      </span>
                      <ClubBadge team={match.awayTeam} size="md" />
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
