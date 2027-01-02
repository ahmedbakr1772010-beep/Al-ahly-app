import React from 'react';
import {Bookmark, Play} from 'lucide-react';
import {AppLanguage, NewsArticle, NumeralSystem} from '../types';
import {formatClockTime, formatNum, formatTextDigits} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {SafeImage} from './SafeImage';

interface NewsViewProps {
  news: NewsArticle[];
  newsUpdatedAt: string | null;
  newsError: string | null;
  savedNewsIds: string[];
  numerals: NumeralSystem;
  language: AppLanguage;
  onRefreshNews: () => void;
  onSelectArticle: (article: NewsArticle) => void;
  onToggleSaveNews: (id: string) => void;
}

export const NewsView: React.FC<NewsViewProps> = ({
  news,
  newsUpdatedAt,
  newsError,
  savedNewsIds,
  numerals,
  language,
  onRefreshNews,
  onSelectArticle,
  onToggleSaveNews,
}) => {
  const t = STRINGS[language];
  const lead = news[0] ?? null;
  const gridItems = lead ? news.slice(1) : news;

  return (
    <div className="animate-view-fade space-y-6">
      <div>
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[#141418] dark:text-white">
          {t.newsTitle}
        </h1>
        <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">
          {newsUpdatedAt
            ? language === 'ar'
              ? `جميع أخبار آخر 7 أيام داخل التطبيق · آخر تحديث ${formatClockTime(newsUpdatedAt, numerals)}`
              : `All news from the last 7 days in-app · Updated ${formatClockTime(newsUpdatedAt, numerals)}`
            : language === 'ar'
              ? 'جاري جلب آخر أخبار الأهلي الكاملة...'
              : 'Fetching full-text Al Ahly news...'}
        </p>
      </div>

      {newsError && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900 dark:text-red-200">
          <span>{newsError}</span>
          <button
            type="button"
            onClick={onRefreshNews}
            className="min-h-[38px] px-4 rounded-xl bg-[#C1121F] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {news.length === 0 ? (
        <div className="bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] rounded-2xl p-10 text-center">
          <p className="font-display font-bold text-base text-[#141418] dark:text-white">
            {language === 'ar' ? 'لا توجد أخبار متاحة حالياً' : 'No news articles available right now'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {lead && (
            <article
              onClick={() => onSelectArticle(lead)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectArticle(lead);
                }
              }}
              className="group bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/50 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch cursor-pointer transition-colors"
            >
              <div className="relative lg:col-span-6 aspect-[16/10] lg:aspect-auto bg-[#1E1E25] overflow-hidden">
                <SafeImage
                  src={lead.image}
                  alt={lead.imageAlt || lead.title}
                  fallbackLabel={lead.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
                {lead.videoEmbedUrl && (
                  <span className="absolute bottom-3 start-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/80 text-white text-[11px] font-bold">
                    <Play className="w-3 h-3 fill-white text-white" />
                    <span>{language === 'ar' ? 'فيديو' : 'Video'}</span>
                  </span>
                )}
              </div>
              <div className="lg:col-span-6 p-6 md:p-8 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#646473] dark:text-[#9C9CAA] mb-3">
                    <span>
                      <span className="font-semibold text-[#C1121F]">{lead.category}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{formatTextDigits(lead.dateLabel, numerals)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSaveNews(lead.id);
                      }}
                      className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                        savedNewsIds.includes(lead.id)
                          ? 'text-[#C1121F]'
                          : 'text-[#787888] hover:text-[#141418] dark:hover:text-white'
                      }`}
                      aria-label={savedNewsIds.includes(lead.id) ? 'إزالة من المحفوظات' : 'حفظ الخبر'}
                    >
                      <Bookmark
                        className="w-4 h-4"
                        fill={savedNewsIds.includes(lead.id) ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>
                  <h2 className="font-display text-xl md:text-2xl font-bold leading-[1.42] text-[#141418] dark:text-white group-hover:text-[#C1121F] transition-colors">
                    {formatTextDigits(lead.title, numerals)}
                  </h2>
                  <p className="text-sm text-[#565664] dark:text-[#AEAEBC] leading-relaxed mt-3">
                    {formatTextDigits(lead.excerpt, numerals)}
                  </p>
                </div>
                <div className="text-xs text-[#6C6C7B] dark:text-[#9494A4] tabular-nums">
                  {lead.sourceName || lead.author} · {formatNum(lead.readTimeMinutes, numerals)}{' '}
                  {language === 'ar' ? 'د قراءة' : 'min read'}
                </div>
              </div>
            </article>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {gridItems.map((article) => {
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
                  className="group bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] hover:border-[#C1121F]/50 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-colors"
                >
                  <div>
                    {article.image && (
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#1E1E25]">
                        <SafeImage
                          src={article.image}
                          alt={article.imageAlt || article.title}
                          fallbackLabel={article.category}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                        {article.videoEmbedUrl && (
                          <span className="absolute bottom-2.5 start-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/80 text-white text-[10px] font-bold">
                            <Play className="w-2.5 h-2.5 fill-white text-white" />
                            <span>{language === 'ar' ? 'فيديو' : 'Video'}</span>
                          </span>
                        )}
                      </div>
                    )}
                    <div className="p-5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#666675] dark:text-[#9C9CAA] mb-2">
                        <span className="truncate">
                          <span className="font-semibold text-[#C1121F]">{article.category}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatTextDigits(article.dateLabel, numerals)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleSaveNews(article.id);
                          }}
                          className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg shrink-0 cursor-pointer ${
                            saved
                              ? 'text-[#C1121F]'
                              : 'text-[#80808F] hover:text-[#141418] dark:hover:text-white'
                          }`}
                          aria-label={saved ? 'إزالة من المحفوظات' : 'حفظ الخبر'}
                        >
                          <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                        </button>
                      </div>
                      <h3 className="font-display text-base font-bold leading-[1.48] text-[#141418] dark:text-white group-hover:text-[#C1121F] transition-colors">
                        {formatTextDigits(article.title, numerals)}
                      </h3>
                      <p className="text-xs md:text-sm text-[#585866] dark:text-[#A8A8B6] leading-relaxed mt-2 line-clamp-2">
                        {formatTextDigits(article.excerpt, numerals)}
                      </p>
                    </div>
                  </div>
                  <div className="px-5 py-3.5 border-t border-[#EFEFF3] dark:border-white/[0.07] flex items-center justify-between text-xs text-[#6A6A79] dark:text-[#9898A8]">
                    <span>{article.sourceName || article.author}</span>
                    <span className="tabular-nums">
                      {formatNum(article.readTimeMinutes, numerals)} {language === 'ar' ? 'د قراءة' : 'min'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
