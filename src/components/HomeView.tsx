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
            className="group relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#0A0A0D] via-[#1B080A] to-[#8C0D16] text-white cursor-pointer shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C1121F] border border-white/10"
          >
            {/* Subtle stadium backdrop blended in dark/red */}
            <SafeImage
              src={CLUB_IMAGES.heroStadium}
              alt="ستاد القاهرة الدولي ليلاً"
              fallbackLabel={t.nextMatch}
              className="absolute inset-0 w-full h-full object-cover opacity-22 mix-blend-luminosity transition-transform duration-500 ease-out group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-[#9E0E19]/35" />

            {/* Top line ONLY: Competition · Weekday Day Month · Time */}
            <div className="relative z-10 px-4 pt-3.5 pb-1 md:px-6 md:pt-4 text-center">
              <div className="text-[11px] md:text-xs font-semibold text-white/80 tabular-nums truncate">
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
                    <div className="font-display text-lg md:text-xl font-extrabold text-white/85">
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
          <div className="h-[172px] rounded-2xl bg-[#17171C] border border-white/[0.08] animate-pulse" />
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

        <div className="bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] rounded-2xl overflow-hidden shadow-xs">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-[11px] font-medium text-[#6C6C7B] dark:text-[#9C9CAA] border-b border-[#EFEFF3] dark:border-white/[0.07] bg-[#FAFAFC] dark:bg-[#1E1E25]">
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
            <tbody className="divide-y divide-[#EFEFF3] dark:divide-white/[0.06]">
              {topStandings.length > 0 ? (
                topStandings.map((row) => {
                  const gd = row.goalsFor - row.goalsAgainst;
                  return (
                    <tr
                      key={`${row.position}-${row.team.name}`}
                      className={
                        row.team.isAhly
                          ? 'bg-[#C1121F]/[0.07] dark:bg-[#C1121F]/[0.14] font-semibold'
                          : ''
                      }
                    >
                      <td
                        className={`py-2 ps-3.5 pe-1 text-start tabular-nums text-[11px] ${
                          row.team.isAhly
                            ? 'font-extrabold text-[#C1121F]'
                            : 'font-medium text-[#6C6C7B] dark:text-[#9C9CAA]'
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
                                ? 'text-[#C1121F] dark:text-[#FF8A93] font-bold'
                                : 'text-[#1E1E26] dark:text-[#EAEAEF] font-medium'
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
          className="group bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/50 rounded-2xl p-3 flex items-center gap-3.5 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#C1121F]"
        >
          <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-[#1E1E25] shrink-0">
            <SafeImage
              src={dailyStory.image}
              alt={dailyStory.imageAlt || dailyStory.title}
              fallbackLabel={dailyStory.title}
              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-semibold text-[#C1121F] truncate tabular-nums">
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
        <div className="flex items-end justify-between gap-4 border-b border-[#E6E6EB] dark:border-white/[0.08] pb-3.5">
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
              className="lg:col-span-6 group bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/50 rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#C1121F]"
            >
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#1E1E25]">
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

          <div className="lg:col-span-6 bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07] flex flex-col justify-between overflow-hidden">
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
                  className="group p-4 md:p-5 flex items-center gap-4 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.03] transition-colors cursor-pointer flex-1"
                >
                  {article.image && (
                    <div className="w-24 h-20 rounded-xl overflow-hidden bg-[#1E1E25] shrink-0">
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
