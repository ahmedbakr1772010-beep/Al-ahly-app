import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
} from 'lucide-react';
import {
  AppLanguage,
  ClubStory,
  MatchItem,
  NavTab,
  NewsArticle,
  NumeralSystem,
  StandingRow,
} from '../types';
import {formatClockTime, formatNum, formatTextDigits, getCountdownParts} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {ClubBadge} from './ClubBadge';
import {SafeImage} from './SafeImage';
import {CLUB_IMAGES} from '../data/clubData';

interface HomeViewProps {
  nextMatch?: MatchItem;
  standings: StandingRow[];
  leagueRoundLabel: string;
  news: NewsArticle[];
  newsUpdatedAt: string | null;
  dailyStory: ClubStory;
  savedNewsIds: string[];
  numerals: NumeralSystem;
  language: AppLanguage;
  nowMs: number;
  onNavigate: (tab: NavTab) => void;
  onOpenStories: () => void;
  onSelectMatch: (match: MatchItem) => void;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectStory: (story: ClubStory) => void;
  onToggleSaveNews: (id: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  nextMatch,
  standings,
  leagueRoundLabel,
  news,
  newsUpdatedAt,
  dailyStory,
  savedNewsIds,
  numerals,
  language,
  nowMs,
  onNavigate,
  onOpenStories,
  onSelectMatch,
  onSelectArticle,
  onSelectStory,
  onToggleSaveNews,
}) => {
  const t = STRINGS[language];
  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;
  const countdown = nextMatch
    ? getCountdownParts(nextMatch.isoDate, nowMs)
    : {days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true};
  const topStandings = standings.slice(0, 5);
  const leadNews = news[0];
  const secondaryNews = news.slice(1, 5);

  const matchMetaTop = (() => {
    if (!nextMatch) return '';
    const cleanTime = nextMatch.timeLabel.replace(' بتوقيت القاهرة', '').trim();
    if (nextMatch.isoDate) {
      const dt = new Date(nextMatch.isoDate);
      if (Number.isFinite(dt.getTime())) {
        try {
          const dayMonth = new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', {
            timeZone: 'Africa/Cairo',
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }).format(dt);
          return `${nextMatch.competition} · ${dayMonth}${cleanTime ? ` · ${cleanTime}` : ''}`;
        } catch {
          // Fallback below
        }
      }
    }
    return `${nextMatch.competition} · ${nextMatch.dateLabel}${cleanTime ? ` · ${cleanTime}` : ''}`;
  })();

  return (
    <div className="animate-view-fade space-y-6 md:space-y-8">
      {/* 1. COMPACT NEXT MATCH HERO CARD — Black in Crimson Red at the VERY TOP */}
      <section aria-label={t.nextMatch}>
        {nextMatch ? (
          <article
            onClick={() => onSelectMatch(nextMatch)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectMatch(nextMatch);
              }
            }}
            className="group relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#120406] via-[#3A070E] to-[#9E0C17] text-white cursor-pointer ahly-star-glow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C49A3A] border border-[#C49A3A]/35"
          >
            {/* Subtle stadium backdrop blended in crimson/black */}
            <SafeImage
              src={CLUB_IMAGES.heroStadium}
              alt="ستاد القاهرة الدولي ليلاً"
              fallbackLabel={t.nextMatch}
              className="absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-luminosity transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#120406]/92 via-[#33060C]/65 to-[#A80D1A]/42" />
            <div className="pointer-events-none absolute inset-0 ahly-kit-stripe" aria-hidden="true" />
            <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] ahly-gold-line" aria-hidden="true" />

            {/* Top line ONLY: Competition · Weekday Day Month · Time */}
            <div className="relative z-10 px-4 pt-3.5 pb-1 md:px-6 md:pt-4 text-center">
              <div className="text-[11px] md:text-xs font-semibold text-[#E2C275] tabular-nums truncate">
                {formatTextDigits(matchMetaTop, numerals)}
              </div>
            </div>

            {/* Matchup Row — Compact, accurate non-reversed team alignment */}
            <div className="relative z-10 px-4 md:px-6 pt-3 pb-4 md:pt-3.5 md:pb-5">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 md:gap-6">
                <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                  <ClubBadge team={nextMatch.homeTeam} size="md" />
                  <span className="font-display text-sm md:text-base font-bold leading-tight truncate max-w-full">
                    {nextMatch.homeTeam.name}
                  </span>
                </div>

                <div className="text-center px-1 shrink-0">
                  {nextMatch.status === 'live' ? (
                    <div className="flex flex-col items-center gap-1.5">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#C1121F] text-white text-[10px] font-bold whitespace-nowrap shadow-xs">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        <span className="tabular-nums">
                          {formatTextDigits(
                            nextMatch.liveMinute && nextMatch.liveMinute !== 'مباشر'
                              ? language === 'ar'
                                ? `مباشر · ${nextMatch.liveMinute}`
                                : `LIVE · ${nextMatch.liveMinute}`
                              : language === 'ar'
                                ? 'مباشر الآن'
                                : 'LIVE',
                            numerals
                          )}
                        </span>
                      </span>
                      <div className="flex items-center justify-center gap-2 font-display text-2xl md:text-3xl font-extrabold tabular-nums">
                        <span>{formatNum(nextMatch.homeScore ?? 0, numerals)}</span>
                        <span className="text-white/40">-</span>
                        <span>{formatNum(nextMatch.awayScore ?? 0, numerals)}</span>
                      </div>
                    </div>
                  ) : nextMatch.status === 'finished' ? (
                    <div className="flex items-center justify-center gap-2 font-display text-2xl md:text-3xl font-extrabold tabular-nums">
                      <span>{formatNum(nextMatch.homeScore ?? 0, numerals)}</span>
                      <span className="text-white/40">-</span>
                      <span>{formatNum(nextMatch.awayScore ?? 0, numerals)}</span>
                    </div>
                  ) : (
                    <div className="font-display text-lg md:text-xl font-extrabold text-[#E2C275]">
                      {t.vs}
                    </div>
                  )}
                </div>

                <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
                  <ClubBadge team={nextMatch.awayTeam} size="md" />
                  <span className="font-display text-sm md:text-base font-bold leading-tight truncate max-w-full">
                    {nextMatch.awayTeam.name}
                  </span>
                </div>
              </div>

              {/* Compact Live Countdown Strip */}
              {nextMatch.status === 'upcoming' && !countdown.isPast && (
                <div className="mt-3.5 pt-3 border-t border-white/15 grid grid-cols-4 gap-2 max-w-xs mx-auto text-center">
                  {[
                    {label: t.day, value: countdown.days},
                    {label: t.hour, value: countdown.hours},
                    {label: t.minute, value: countdown.minutes},
                    {label: t.second, value: countdown.seconds},
                  ].map((unit) => (
                    <div key={unit.label}>
                      <div className="font-display text-base md:text-lg font-bold tabular-nums leading-none">
                        {formatNum(String(unit.value).padStart(2, '0'), numerals)}
                      </div>
                      <div className="text-[10px] text-white/65 mt-0.5">{unit.label}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        ) : (
          <div className="h-[172px] rounded-2xl bg-[#1D090D] border border-[#C1121F]/25 animate-pulse" />
        )}
      </section>

      {/* 2. COMPACT LEAGUE STANDINGS SUMMARY */}
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base md:text-lg font-bold text-[#141418] dark:text-white">
            {t.standingsTitle}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="min-h-[32px] px-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#C1121F] hover:text-[#930C16] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t.fullTable}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-[11px] font-medium text-[#7A6365] dark:text-[#B49A9E] border-b border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#210C10]">
                <th className="py-2 ps-3.5 pe-1 text-start font-medium w-7">#</th>
                <th className="py-2 px-1 text-start font-medium">
                  {language === 'ar' ? 'الفريق' : 'Team'}
                </th>
                <th className="py-2 px-1 text-center font-medium w-10">
                  {language === 'ar' ? 'لعب' : 'P'}
                </th>
                <th className="py-2 px-1 text-center font-medium w-11">
                  +/-
                </th>
                <th className="py-2 ps-1 pe-3.5 text-center font-medium w-12">
                  {language === 'ar' ? 'نقاط' : 'Pts'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EAEA] dark:divide-white/[0.06]">
              {topStandings.length > 0 ? (
                topStandings.map((row) => {
                  const gd = row.goalsFor - row.goalsAgainst;
                  return (
                    <tr
                      key={`${row.position}-${row.team.name}`}
                      className={
                        row.team.isAhly
                          ? 'bg-gradient-to-l from-[#C1121F]/[0.12] via-[#C1121F]/[0.06] to-transparent dark:from-[#C1121F]/[0.30] dark:via-[#C1121F]/[0.14] dark:to-transparent font-semibold'
                          : ''
                      }
                    >
                      <td
                        className={`py-2 ps-3.5 pe-1 text-start tabular-nums text-[11px] ${
                          row.team.isAhly
                            ? 'font-extrabold text-[#B88A1F] dark:text-[#E2C275]'
                            : 'font-medium text-[#705B5E] dark:text-[#AC9699]'
                        }`}
                      >
                        {formatNum(row.position, numerals)}
                      </td>
                      <td className="py-2 px-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <ClubBadge team={row.team} size="xs" />
                          <span
                            className={`truncate text-[13px] leading-tight ${
                              row.team.isAhly
                                ? 'text-[#9E0E19] dark:text-[#FFB0B6] font-bold'
                                : 'text-[#241618] dark:text-[#F2E6E7] font-medium'
                            }`}
                          >
                            {row.team.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-2 px-1 text-center tabular-nums text-xs text-[#555563] dark:text-[#B4B4C2]">
                        {formatNum(row.played, numerals)}
                      </td>
                      <td
                        className="py-2 px-1 text-center tabular-nums text-xs text-[#555563] dark:text-[#B4B4C2]"
                        dir="ltr"
                      >
                        {gd > 0 ? `+${formatNum(gd, numerals)}` : formatNum(gd, numerals)}
                      </td>
                      <td className="py-2 ps-1 pe-3.5 text-center tabular-nums font-bold text-[13px] text-[#141418] dark:text-white">
                        {formatNum(row.points, numerals)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                [0, 1, 2, 3, 4].map((idx) => (
                  <tr key={idx}>
                    <td colSpan={5} className="px-3.5 py-2.5">
                      <div className="h-4 rounded bg-black/[0.06] dark:bg-white/[0.06] animate-pulse" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. DAILY ROTATING CLUB ARCHIVE STORY — Compact Horizontal Card */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base md:text-lg font-bold text-[#141418] dark:text-white">
            {t.dailyStory}
          </h2>
          <button
            type="button"
            onClick={onOpenStories}
            className="min-h-[34px] px-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#C1121F] hover:text-[#930C16] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t.allStories}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <article
          onClick={() => onSelectStory(dailyStory)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSelectStory(dailyStory);
            }
          }}
          className="group bg-gradient-to-l from-[#FFFBF3] to-white dark:from-[#23140A] dark:to-[#170A0D] border border-[#E7D6B9] dark:border-[#C49A3A]/32 hover:border-[#C49A3A]/70 rounded-2xl p-3 flex items-center gap-3.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#C49A3A]"
        >
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#210C0E] ring-1 ring-[#C49A3A]/30 shrink-0">
            <SafeImage
              src={dailyStory.image}
              alt={dailyStory.imageAlt || dailyStory.title}
              fallbackLabel={dailyStory.title}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-semibold text-[#B88A1F] dark:text-[#E2C275] truncate tabular-nums">
              <span>{language === 'ar' ? 'من أرشيف النادي' : 'Club Archive'}</span>
              <span className="mx-1.5 text-[#C0C0CC] dark:text-white/25" aria-hidden="true">·</span>
              <span>{formatTextDigits(dailyStory.year, numerals)}</span>
            </div>
            <h3 className="font-display text-sm sm:text-[15.5px] font-bold leading-snug text-[#141418] dark:text-white line-clamp-2 group-hover:text-[#C1121F] transition-colors">
              {formatTextDigits(dailyStory.title, numerals)}
            </h3>
            <p className="text-xs text-[#646473] dark:text-[#9C9CAA] line-clamp-1">
              {formatTextDigits(dailyStory.subtitle, numerals)}
            </p>
          </div>

          <span className="w-8 h-8 rounded-full bg-[#C1121F]/[0.08] dark:bg-[#C1121F]/[0.16] text-[#C1121F] dark:text-[#FF9AA2] flex items-center justify-center shrink-0 group-hover:bg-[#C1121F] group-hover:text-white transition-colors">
            <ArrowIcon className="w-4 h-4" />
          </span>
        </article>
      </section>

      {/* 4. LATEST NEWS — LAST SECTION ON HOME PAGE */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4 border-b border-[#E8DADA] dark:border-[#C1121F]/22 pb-3.5">
          <div>
            <h2 className="font-display text-xl md:text-2xl font-bold text-[#141418] dark:text-white">
              {t.latestNews}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9C9CAA] mt-0.5">
              {newsUpdatedAt
                ? language === 'ar'
                  ? `تحديث تلقائي · أخبار آخر 7 أيام · ${formatClockTime(newsUpdatedAt, numerals)}`
                  : `Auto-updated · Last 7 days · ${formatClockTime(newsUpdatedAt, numerals)}`
                : language === 'ar'
                  ? 'نقل تلقائي مباشر لأخبار الأهلي داخل التطبيق'
                  : 'Automatic full-text Al Ahly news inside the app'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('news')}
            className="min-h-[40px] px-2 inline-flex items-center gap-1 text-xs font-semibold text-[#C1121F] hover:text-[#930C16] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t.allNews}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {leadNews && (
            <article
              onClick={() => onSelectArticle(leadNews)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArticle(leadNews);
                }
              }}
              className="lg:col-span-6 group bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 hover:border-[#C1121F]/50 rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#C1121F]"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#1D0B0E]">
                <SafeImage
                  src={leadNews.image}
                  alt={leadNews.imageAlt || leadNews.title}
                  fallbackLabel={leadNews.title}
                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5 md:p-6 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#646473] dark:text-[#9C9CAA] mb-2">
                    <span className="truncate">
                      <span className="font-semibold text-[#C1121F]">{leadNews.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatTextDigits(leadNews.dateLabel, numerals)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSaveNews(leadNews.id);
                      }}
                      className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg transition-colors cursor-pointer ${
                        savedNewsIds.includes(leadNews.id)
                          ? 'text-[#C1121F]'
                          : 'text-[#707080] hover:text-[#141418] dark:hover:text-white'
                      }`}
                      aria-label={
                        savedNewsIds.includes(leadNews.id) ? 'إزالة من المحفوظات' : 'حفظ الخبر'
                      }
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={savedNewsIds.includes(leadNews.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                  <h3 className="font-display text-lg md:text-xl font-bold leading-[1.45] text-[#141418] dark:text-white group-hover:text-[#C1121F] transition-colors">
                    {formatTextDigits(leadNews.title, numerals)}
                  </h3>
                  <p className="text-sm text-[#545462] dark:text-[#AEAEBC] leading-relaxed mt-2 line-clamp-2">
                    {formatTextDigits(leadNews.excerpt, numerals)}
                  </p>
                </div>
                <div className="text-xs text-[#6C6C7B] dark:text-[#9292A2] tabular-nums">
                  {leadNews.sourceName || leadNews.author} · {formatNum(leadNews.readTimeMinutes, numerals)}{' '}
                  {language === 'ar' ? 'د قراءة' : 'min read'}
                </div>
              </div>
            </article>
          )}

          <div className="lg:col-span-6 bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#F2E9E9] dark:divide-white/[0.07] flex flex-col justify-between overflow-hidden">
            {secondaryNews.map((article) => {
              const saved = savedNewsIds.includes(article.id);
              return (
                <article
                  key={article.id}
                  onClick={() => onSelectArticle(article)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectArticle(article);
                    }
                  }}
                  className="group p-4 md:p-5 flex items-center gap-4 hover:bg-[#FCF6F6] dark:hover:bg-[#C1121F]/[0.08] transition-colors cursor-pointer flex-1"
                >
                  {article.image && (
                    <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#1D0B0E] shrink-0">
                      <SafeImage
                        src={article.image}
                        alt={article.imageAlt || article.title}
                        fallbackLabel={article.category}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] text-[#6A6A7A] dark:text-[#9898A8] mb-1 truncate">
                      <span className="font-semibold text-[#C1121F]">{article.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatTextDigits(article.dateLabel, numerals)}</span>
                    </div>
                    <h3 className="font-display text-sm md:text-[15.5px] font-bold leading-[1.45] text-[#141418] dark:text-white line-clamp-2 group-hover:text-[#C1121F] transition-colors">
                      {formatTextDigits(article.title, numerals)}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSaveNews(article.id);
                    }}
                    className={`min-h-[44px] min-w-[40px] flex items-center justify-center rounded-xl shrink-0 transition-colors cursor-pointer ${
                      saved
                        ? 'text-[#C1121F]'
                        : 'text-[#80808F] hover:text-[#141418] dark:hover:text-white'
                    }`}
                    aria-label={saved ? 'إزالة من المحفوظات' : 'حفظ الخبر'}
                  >
                    <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
