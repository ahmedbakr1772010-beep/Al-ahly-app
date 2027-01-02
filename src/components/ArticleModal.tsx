import React, {useEffect, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Film,
  Play,
  Share2,
} from 'lucide-react';
import {AppLanguage, ClubStory, FontSizeOption, NewsArticle, NumeralSystem} from '../types';
import {copyTextSafely, formatNum, formatTextDigits} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {SafeImage} from './SafeImage';

interface ArticleModalProps {
  article?: NewsArticle | null;
  story?: ClubStory | null;
  isSaved: boolean;
  fontSize: FontSizeOption;
  numerals: NumeralSystem;
  language: AppLanguage;
  onToggleSave: () => void;
  onClose: () => void;
  onPrevStory?: () => void;
  onNextStory?: () => void;
}

export const ArticleModal: React.FC<ArticleModalProps> = ({
  article,
  story,
  isSaved,
  fontSize,
  numerals,
  language,
  onToggleSave,
  onClose,
  onPrevStory,
  onNextStory,
}) => {
  const t = STRINGS[language];
  const isRtl = language === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const [copied, setCopied] = useState(false);
  const [playVideo, setPlayVideo] = useState(false);

  const isOpen = Boolean(article || story);

  useEffect(() => {
    if (!isOpen) return;
    setPlayVideo(false);
    window.scrollTo({top: 0, behavior: 'auto'});
  }, [isOpen, article?.id, story?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!article && !story) return null;

  const title = article ? article.title : story!.title;
  const body = article ? article.body : story!.body;
  const image = article ? article.image : story!.image;
  const imageAlt = article ? article.imageAlt || article.title : story!.imageAlt || story!.title;
  const readTime = article ? article.readTimeMinutes : story!.readTimeMinutes;

  const proseClass =
    fontSize === 'small'
      ? 'text-[14.5px] leading-[1.9]'
      : fontSize === 'large'
        ? 'text-[18px] leading-[2.05]'
        : 'text-[16px] leading-[1.95]';

  const handleShare = async () => {
    const ok = await copyTextSafely(`${title} — ${t.brand}`);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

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

        <div className="text-xs font-medium text-[#5F5F6D] dark:text-[#A4A4B2] truncate text-center flex-1">
          {article
            ? article.category
            : language === 'ar'
              ? `أرشيف النادي · الفصل ${formatNum(story!.chapterNumber, numerals)}`
              : `Club Archive · Chapter ${formatNum(story!.chapterNumber, numerals)}`}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleSave}
            className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              isSaved
                ? 'text-[#C1121F] bg-[#C1121F]/8 border-[#C1121F]/30'
                : 'bg-white dark:bg-[#17171C] border-[#E6E6EB] dark:border-white/[0.08] text-[#52525E] dark:text-[#B4B4C2] hover:border-[#C1121F]/50'
            }`}
            aria-label={isSaved ? 'إزالة من المحفوظات' : 'حفظ للمفضلة'}
          >
            <Bookmark className="w-4.5 h-4.5" fill={isSaved ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.08] text-[#52525E] dark:text-[#B4B4C2] hover:border-[#C1121F]/50 transition-colors cursor-pointer"
            aria-label={language === 'ar' ? 'نسخ العنوان' : 'Copy title'}
          >
            {copied ? <Check className="w-4.5 h-4.5 text-emerald-600" /> : <Share2 className="w-4.5 h-4.5" />}
          </button>
        </div>
      </div>

      {/* Dedicated Full-Page Article / Story Card */}
      <article className="bg-white dark:bg-[#17171C] text-[#141418] dark:text-[#F4F4F6] border border-[#E6E6EB] dark:border-white/[0.08] rounded-2xl md:rounded-3xl overflow-hidden shadow-xs">
        {image && (
          <div className="relative aspect-[16/9] w-full bg-[#1E1E25] overflow-hidden">
            <SafeImage
              src={image}
              alt={imageAlt}
              fallbackLabel={title}
              className="w-full h-full object-cover"
            />
            {story && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-5 md:p-7">
                <span className="text-xs font-medium text-white/85 tabular-nums">
                  {formatTextDigits(story.year, numerals)}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="px-5 py-6 md:px-9 md:py-8">
          <h1 className="font-display text-2xl md:text-3xl font-bold leading-[1.45] text-[#141418] dark:text-[#F4F4F6] mb-3">
            {formatTextDigits(title, numerals)}
          </h1>

          {story && (
            <p className="text-sm md:text-base text-[#565664] dark:text-[#B0B0BD] leading-relaxed mb-4">
              {formatTextDigits(story.subtitle, numerals)}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#666675] dark:text-[#9898A8] pb-5 mb-6 border-b border-[#ECECF0] dark:border-white/[0.08]">
            {article ? (
              <>
                <span>{article.sourceName || article.author}</span>
                <span aria-hidden="true">·</span>
                <span>{formatTextDigits(article.dateLabel, numerals)}</span>
              </>
            ) : (
              <>
                <span>{story!.era}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{formatTextDigits(story!.year, numerals)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {formatNum(readTime, numerals)} {language === 'ar' ? 'د قراءة' : 'min read'}
            </span>
            {copied && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {language === 'ar' ? 'تم النسخ' : 'Copied'}
                </span>
              </>
            )}
          </div>

          {story?.quote && (
            <blockquote className="my-6 p-5 rounded-xl bg-[#FAFAFC] dark:bg-white/[0.04] border border-[#E6E6EB] dark:border-white/[0.08]">
              <p className="font-display text-[17px] font-semibold leading-[1.7] text-[#1A1A1F] dark:text-[#F2F2F5] mb-2">
                «{story.quote.text}»
              </p>
              <footer className="text-xs text-[#646473] dark:text-[#9E9EAE]">
                {story.quote.author}
              </footer>
            </blockquote>
          )}

          {article?.videoEmbedUrl && (
            <div className="my-6 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm md:text-base font-bold flex items-center gap-2 text-[#141418] dark:text-white">
                  <Film className="w-4 h-4 text-[#C1121F]" />
                  <span>{language === 'ar' ? 'شاهد الفيديو داخل التطبيق' : 'Watch Video In-App'}</span>
                </h2>
                {article.videoSourceLabel && (
                  <span className="text-[11px] font-medium text-[#6A6A79] dark:text-[#9E9EAE]">
                    {article.videoSourceLabel}
                  </span>
                )}
              </div>
              <div className="rounded-2xl overflow-hidden bg-[#101014] border border-[#E6E6EB] dark:border-white/[0.1] shadow-xs">
                <div className="relative aspect-video w-full bg-black">
                  {playVideo ? (
                    <iframe
                      src={`${article.videoEmbedUrl}${
                        article.videoEmbedUrl.includes('?') ? '&' : '?'
                      }autoplay=1`}
                      title={title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPlayVideo(true)}
                      className="group relative w-full h-full flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C1121F]"
                      aria-label={language === 'ar' ? 'تشغيل الفيديو داخل التطبيق' : 'Play video in-app'}
                    >
                      {image && (
                        <img
                          src={image}
                          alt={imageAlt}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/20" />
                      <span className="relative z-10 w-16 h-16 rounded-full bg-[#C1121F] group-hover:bg-[#9E0E19] text-white flex items-center justify-center shadow-2xl ring-4 ring-white/25 transition-transform duration-200 group-hover:scale-105">
                        <Play className="w-7 h-7 fill-white ms-0.5" />
                      </span>
                      <span className="absolute bottom-3.5 inset-x-4 z-10 text-start text-xs font-semibold text-white/95 line-clamp-1">
                        {language === 'ar'
                          ? 'اضغط لتشغيل الفيديو داخل التطبيق'
                          : 'Tap to watch video inside the app'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Multi-paragraph full in-page reading */}
          <div className={`space-y-4 text-[#26262E] dark:text-[#E2E2E8] ${proseClass}`}>
            {body.map((paragraph, idx) => (
              <p key={idx}>{formatTextDigits(paragraph, numerals)}</p>
            ))}
          </div>

          {article && (
            <div className="mt-7 pt-4 border-t border-[#ECECF0] dark:border-white/[0.08] text-xs text-[#6A6A79] dark:text-[#9898A8]">
              {language === 'ar'
                ? 'تم إعداد وعرض الخبر بالكامل داخل التطبيق · المصدر: '
                : 'Full text displayed in-app · Source: '}
              <strong className="font-semibold text-[#141418] dark:text-white">
                {article.sourceName || article.author}
              </strong>
            </div>
          )}
        </div>

        {/* Bottom navigation for club stories */}
        {story && (onPrevStory || onNextStory) && (
          <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-[#ECECF0] dark:border-white/[0.08] bg-[#FAFAFC] dark:bg-[#1E1E25]">
            <button
              type="button"
              onClick={onPrevStory}
              disabled={!onPrevStory}
              className="min-h-[44px] px-3 flex items-center gap-1.5 text-sm font-medium rounded-xl text-[#2C2C36] dark:text-[#E2E2EA] hover:bg-white dark:hover:bg-white/[0.06] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
              <span>{language === 'ar' ? 'الحكاية السابقة' : 'Previous'}</span>
            </button>
            <button
              type="button"
              onClick={onNextStory}
              disabled={!onNextStory}
              className="min-h-[44px] px-3 flex items-center gap-1.5 text-sm font-medium rounded-xl text-[#C1121F] hover:bg-[#C1121F]/8 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{language === 'ar' ? 'الحكاية التالية' : 'Next'}</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        )}
      </article>
    </div>
  );
};
