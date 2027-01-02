import 'dotenv/config';
import express from 'express';
import type {Request, Response} from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import * as webpush from 'web-push';

function createArticleId(sourceUrl: string, title: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${sourceUrl}|${title}`)
    .digest('hex')
    .slice(0, 16);
  return `live-${hash}`;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'ar-EG,ar;q=0.9,en;q=0.8',
};

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

// ============================================================
// Types
// ============================================================
interface LiveNewsArticle {
  id: string;
  title: string;
  excerpt: string;
  category: 'الفريق الأول' | 'أفريقيا' | 'ألعاب الصالات' | 'بيانات رسمية';
  dateLabel: string;
  publishedAt: string;
  readTimeMinutes: number;
  author: string;
  sourceName: string;
  sourceUrl: string;
  image?: string;
  imageAlt?: string;
  videoId?: string;
  videoEmbedUrl?: string;
  videoSourceLabel?: string;
  featured?: boolean;
  isLive: boolean;
  body: string[];
}

interface NewsCache {
  articles: LiveNewsArticle[];
  sources: Array<{name: string; count: number}>;
  updatedAt: string;
  fetchedFrom: string[];
}

interface GroundedSource {
  url: string;
  title: string;
}

interface LiveClubTeam {
  name: string;
  logoUrl?: string;
  isAhly?: boolean;
}

interface LiveStandingRow {
  position: number;
  team: LiveClubTeam;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  form: string[];
}

type MatchEventType =
  | 'goal'
  | 'penalty'
  | 'penalty_miss'
  | 'yellow'
  | 'red'
  | 'sub'
  | 'var_cancel'
  | 'var_review'
  | 'half';

interface LiveMatchEvent {
  minute: number;
  extraMinute?: number;
  type: MatchEventType;
  teamSide: 'home' | 'away' | 'neutral';
  player: string;
  playerOut?: string;
  playerPhoto?: string;
  detail?: string;
}

interface LiveHighlight {
  id: string;
  minute: string;
  title: string;
  description: string;
  type: MatchEventType;
}

interface LiveHighlightVideo {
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

interface LiveLineupPlayer {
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

interface LiveMatchDetail {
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
  timeElapsedBeforeStatus?: number;
  statusStartAt?: string;
  isCounterEnabled?: boolean;
  events: LiveMatchEvent[];
  highlights: LiveHighlight[];
  highlightVideo?: LiveHighlightVideo;
  videos?: LiveHighlightVideo[];
  lineupStatus: 'official' | 'expected' | 'unavailable';
  homeFormation?: string;
  awayFormation?: string;
  homeLineupPlayers: LiveLineupPlayer[];
  awayLineupPlayers: LiveLineupPlayer[];
  homeBenchPlayers: LiveLineupPlayer[];
  awayBenchPlayers: LiveLineupPlayer[];
  stats: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}>;
  homeRating?: number;
  awayRating?: number;
}

interface LiveMatchItem {
  id: string;
  filgoalId?: string;
  fotmobId?: string;
  status: 'upcoming' | 'live' | 'finished';
  liveMinute?: string;
  statusText?: string;
  matchStatusIndicator?: 1 | 2 | 3;
  competition:
    | 'الدوري المصري'
    | 'دوري أبطال أفريقيا'
    | 'كأس الكونفدرالية'
    | 'كأس مصر'
    | 'كأس عاصمة مصر'
    | 'السوبر المصري'
    | 'مباريات ودية';
  round: string;
  dateLabel: string;
  timeLabel: string;
  isoDate: string;
  stadium: string;
  channel: string;
  referee?: string;
  homeCoach?: string;
  awayCoach?: string;
  homeTeam: LiveClubTeam;
  awayTeam: LiveClubTeam;
  homeScore?: number;
  awayScore?: number;
  summary?: string;
}

interface LiveScorerRow {
  rank: number;
  player: string;
  team: string;
  photoUrl?: string;
  isAhly?: boolean;
  goals: number;
  assists: number;
  matches: number;
}

interface LiveStandingGroup {
  name: string;
  hasAhly?: boolean;
  rows: LiveStandingRow[];
}

interface LiveTeamLeaderRow {
  rank: number;
  player: string;
  photoUrl?: string;
  value: number;
}

interface LiveTeamLeaders {
  assists: LiveTeamLeaderRow[];
  minutes: LiveTeamLeaderRow[];
  sourceLabel: string;
}

interface LiveAdvancedStatMetric {
  key: string;
  value: number;
  rank?: number;
  leaderName?: string;
  leaderValue?: number;
}

interface LiveAdvancedStats {
  season: string;
  leagueName: string;
  matchesPlayed: number;
  goalsFor: number;
  goalsAgainst: number;
  possessionAvg?: LiveAdvancedStatMetric;
  xgFor?: LiveAdvancedStatMetric;
  xgAgainst?: LiveAdvancedStatMetric;
  xgDiff?: LiveAdvancedStatMetric;
  rating?: LiveAdvancedStatMetric;
  metrics: Record<string, LiveAdvancedStatMetric>;
  sourceLabel: string;
  updatedAt: string;
}

interface ClubLivePayload {
  standings: LiveStandingRow[];
  africaStandings: LiveStandingRow[];
  africaGroups: LiveStandingGroup[];
  liveMatches?: LiveMatchItem[];
  upcomingMatches: LiveMatchItem[];
  finishedMatches: LiveMatchItem[];
  topScorers: LiveScorerRow[];
  teamLeaders?: LiveTeamLeaders;
  advancedStats?: LiveAdvancedStats;
  asOfLabel: string;
  leagueRoundLabel: string;
  africaGroupLabel: string;
  updatedAt: string;
  sources: GroundedSource[];
}

// ============================================================
// Safe text, XML, URL, and date helpers
// ============================================================
function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    });
}

function stripHtmlTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeExternalUrl(raw: string): string | null {
  try {
    let cleaned = decodeHtmlEntities(raw).trim();
    if (cleaned.startsWith('//')) {
      cleaned = `https:${cleaned}`;
    }
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractBingTargetUrl(bingLink: string): string | null {
  const safe = sanitizeExternalUrl(bingLink);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    if (u.hostname.endsWith('bing.com') && u.searchParams.has('url')) {
      return sanitizeExternalUrl(u.searchParams.get('url') || '');
    }
    return safe;
  } catch {
    return null;
  }
}

function getTagContent(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function inferSourceName(rawSource: string, url: string): string {
  const cleaned = stripHtmlTags(rawSource)
    .replace(/\s+on\s+MSN$/i, '')
    .replace(/\s*-\s*MSN$/i, '')
    .replace(/^فى الجول$/, 'في الجول')
    .replace(/^يلاكورة$/i, 'يلا كورة')
    .replace(/YallaKora\s*Sports\s*\(Arabic\)/i, 'يلا كورة')
    .trim();
  if (cleaned) return cleaned;
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    if (host.includes('masrawy')) return 'مصراوي';
    if (host.includes('filgoal')) return 'في الجول';
    if (host.includes('yallakora')) return 'يلا كورة';
    if (host.includes('almasryalyoum')) return 'المصري اليوم';
    if (host.includes('youm7')) return 'اليوم السابع';
    if (host.includes('kooora')) return 'كووورة';
    if (host.includes('cairo24')) return 'القاهرة 24';
    if (host.includes('koraplus')) return 'كورة بلس';
    if (host.includes('btolat')) return 'بطولات';
    return host;
  } catch {
    return 'مصدر إخباري';
  }
}

function categorizeArabicArticle(title: string, excerpt: string): LiveNewsArticle['category'] {
  const text = ` ${title} ${excerpt} `;
  const bound = (words: string) =>
    new RegExp(`(^|[\\s،.:؛!?()«»"\\-])(${words})([\\s،.:؛!?()«»"\\-]|$)`).test(text);

  if (
    bound(
      'كرة اليد|يد الأهلي|رجال اليد|سيدات اليد|كرة السلة|سلة الأهلي|رجال السلة|سيدات السلة|الكرة الطائرة|طائرة الأهلي|سيدات الطائرة|رجال الطائرة|ألعاب الصالات|العاب الصالات|الصالات|الاسكواش|الإسكواش|السباحة|التنس'
    )
  ) {
    return 'ألعاب الصالات';
  }

  if (
    bound(
      'أبطال أفريقيا|أبطال إفريقيا|دوري الأبطال|كاف|الكونفدرالية|السوبر الأفريقي|السوبر الإفريقي|المجموعات|الرجاء|أورلاندو|الترجي|صن داونز|بلوزداد|شبيبة القبائل|يانج أفريكانز|الجيش الملكي'
    )
  ) {
    return 'أفريقيا';
  }

  if (
    bound(
      'بيان رسمي|بيان|رسميا|رسمياً|مجلس الإدارة|تجديد عقد|الخطيب|اتحاد الكرة|رابطة الأندية|عقوبة|عقوبات|قرار|قرارات'
    )
  ) {
    return 'بيانات رسمية';
  }

  return 'الفريق الأول';
}

function formatRelativeArabicDate(isoDate: string): string {
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return 'حديث';
  const diffMin = Math.floor((Date.now() - ts) / 60000);
  if (diffMin < 1) return 'الآن';
  if (diffMin === 1) return 'منذ دقيقة';
  if (diffMin === 2) return 'منذ دقيقتين';
  if (diffMin <= 10) return `منذ ${diffMin} دقائق`;
  if (diffMin < 60) return `منذ ${diffMin} دقيقة`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours === 1) return 'منذ ساعة';
  if (diffHours === 2) return 'منذ ساعتين';
  if (diffHours <= 10) return `منذ ${diffHours} ساعات`;
  if (diffHours < 24) return `منذ ${diffHours} ساعة`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'أمس';
  if (diffDays === 2) return 'منذ يومين';
  if (diffDays < 10) return `منذ ${diffDays} أيام`;
  return `منذ ${diffDays} يوم`;
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFa-z0-9]+/g, '')
    .slice(0, 55);
}

function isAdOrNoiseParagraph(text: string): boolean {
  const t = text.trim();
  if (t.length < 32) return true;
  if (
    /اقرأ أيضا|اقرأ أيضاً|طالع أيضا|طالع أيضاً|شاهد أيضا|شاهد أيضاً|قد يعجبك|أخبار متعلقة|مواضيع متعلقة|موضوعات متعلقة|ذات صلة|المزيد من الأخبار|الأكثر قراءة|الأكثر مشاهدة|تابعونا على|تابع آخر الأخبار|تطبيق في الجول|لتحميل تطبيق|النادي :|جميع الحقوق محفوظة|سياسة الخصوصية|اشترك في القناة|اشترك في بطولة|بلايستيشن|نافس على جوائز|احجز مكانك|PS5|Xbox|تليجرام|واتساب|فيسبوك|إنستجرام|بواسطة|للمزيد|من هنا|إعلان|اعلان|video|whatsapp|telegram|facebook|twitter|instagram|@|كلمات مفتاحية|شارك الخبر|اضغط هنا|لمعرفة المزيد|شاهد الفيديو|البث المباشر عبر|قناة .* على واتساب|حمل تطبيق/i.test(
      t
    )
  ) {
    return true;
  }
  // Drop pure photo captions like "ناصر ماهر - الزمالك - بيراميدز" or "منصف بقرار - الأهلي ضد الزمالك"
  if (t.length < 75 && /\s-\s/.test(t) && !/[.،:؟!]/.test(t)) {
    return true;
  }
  return false;
}

function extractBalancedElementInner(html: string, startTagRegex: RegExp, tagName: 'div' | 'section' | 'article' = 'div'): string | null {
  const match = startTagRegex.exec(html);
  if (!match || match.index === undefined) return null;
  const openEnd = match.index + match[0].length;
  const tokenRegex = new RegExp(`<\\/?${tagName}\\b[^>]*>`, 'gi');
  tokenRegex.lastIndex = openEnd;
  let depth = 1;
  let tok: RegExpExecArray | null;
  while ((tok = tokenRegex.exec(html)) !== null) {
    const raw = tok[0];
    if (raw.startsWith(`</`)) {
      depth--;
      if (depth === 0) {
        return html.slice(openEnd, tok.index);
      }
    } else if (!raw.endsWith('/>')) {
      depth++;
    }
  }
  return html.slice(openEnd, Math.min(html.length, openEnd + 18000));
}

function stripBalancedNoiseBlocks(html: string): string {
  let out = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<aside[\s\S]*?<\/aside>/gi, '')
    .replace(/<figure[\s\S]*?<\/figure>/gi, '')
    .replace(/<figcaption[\s\S]*?<\/figcaption>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/<footer[\s\S]*?<\/footer>/gi, '')
    .replace(/<form[\s\S]*?<\/form>/gi, '')
    .replace(/<button[\s\S]*?<\/button>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '');

  // Repeatedly strip known embedded junk/related/ad/player/tags/caption containers cleanly (balanced depth)
  const noiseDivPattern =
    /<div[^>]*\b(?:id|class)=["'][^"']*(?:\bextra\b|\brelated\b|\btags\b|\bads?\b|\bad-[a-z]|social|share|player-card|ntva_box|news-list|views-card|caption|embed|video|promo|read-more|also-read|more-news|most-read|comment|recommend|newsletter|widget|banner|in-article|author|breadcrumb)[^"']*["'][^>]*>/i;

  for (let pass = 0; pass < 20; pass++) {
    const m = noiseDivPattern.exec(out);
    if (!m || m.index === undefined) break;
    const openStart = m.index;
    const openEnd = openStart + m[0].length;
    const tokenRegex = /<\/?div\b[^>]*>/gi;
    tokenRegex.lastIndex = openEnd;
    let depth = 1;
    let closeEnd = -1;
    let tok: RegExpExecArray | null;
    while ((tok = tokenRegex.exec(out)) !== null) {
      if (tok[0].startsWith('</')) {
        depth--;
        if (depth === 0) {
          closeEnd = tok.index + tok[0].length;
          break;
        }
      } else if (!tok[0].endsWith('/>')) {
        depth++;
      }
    }
    if (closeEnd > openStart) {
      out = out.slice(0, openStart) + '\n' + out.slice(closeEnd);
    } else {
      break;
    }
  }

  // Strip caption paragraphs and standalone single-link paragraphs (usually injected related headlines or promos)
  out = out.replace(/<p[^>]*class="[^"]*caption[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '');
  out = out.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, (full, inner: string) => {
    const plain = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    if (!plain) return '';
    // If paragraph is strictly a single <a> tag covering almost all text, it's an injected headline/promo
    const linkMatches = [...inner.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)];
    if (linkMatches.length > 0) {
      const linkTextLen = linkMatches
        .map((lm) => decodeHtmlEntities(lm[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).length)
        .reduce((a, b) => a + b, 0);
      if (linkTextLen >= plain.length * 0.72) {
        return '';
      }
    }
    return full;
  });

  // Also strip list items that are just links (related news lists)
  out = out.replace(/<ul[^>]*>[\s\S]*?<\/ul>/gi, (full) => {
    const plain = decodeHtmlEntities(full.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    const linkLen = [...full.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)]
      .map((lm) => decodeHtmlEntities(lm[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).length)
      .reduce((a, b) => a + b, 0);
    if (plain.length > 0 && linkLen >= plain.length * 0.65) return '';
    return full;
  });

  return out;
}

function cleanArticleParagraphs(rawHtml: string, siteTitle = '', articleTitle = ''): string[] {
  const sanitized = stripBalancedNoiseBlocks(rawHtml);

  const stripped = sanitized
    .replace(/<\/?(?:p|div|br|h[1-6]|li)[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, ' ');

  const decoded = decodeHtmlEntities(stripped);
  const rawLines = decoded
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const titleKey = articleTitle ? normalizeTitleKey(articleTitle) : '';
  const paragraphs: string[] = [];
  const seen = new Set<string>();
  const stopPattern =
    /^(?:اقرأ أيضا|اقرأ أيضاً|طالع أيضا|طالع أيضاً|شاهد أيضا|شاهد أيضاً|أخبار متعلقة|مواضيع متعلقة|موضوعات متعلقة|مقالات ذات صلة|روابط ذات صلة|الأكثر قراءة|قد يعجبك أيضا|قد يعجبك أيضاً|تعليقات القراء|أضف تعليقاً|الكلمات الدلالية|الوسوم|المصدر\s*:)/;

  for (const line of rawLines) {
    if (stopPattern.test(line)) break;
    if (siteTitle && line.includes(siteTitle) && line.length < 85) continue;
    if (titleKey && line.length < 130 && normalizeTitleKey(line) === titleKey) continue;
    // Skip short site promo intro like "ويستعرض لكم FilGoal.com ..."
    if (/FilGoal\.com/i.test(line) && line.length < 110) continue;
    if (isAdOrNoiseParagraph(line)) continue;
    const key = line.slice(0, 50);
    if (seen.has(key)) continue;
    seen.add(key);
    paragraphs.push(line);
  }

  return paragraphs.slice(0, 45);
}

function isIrrelevantAhly(title: string): boolean {
  return /الأهلي السعودي|أهلي جدة|الأهلي الاماراتي|الأهلي الإماراتي|شباب الأهلي|الأهلي البحريني|الأهلي القطري|أهلي طرابلس|الأهلي السوداني/.test(
    title
  );
}

function normalizeCompetition(raw: string): LiveMatchItem['competition'] {
  if (/الكونفدرالية/.test(raw)) return 'كأس الكونفدرالية';
  if (/أبطال|افريقيا|أفريقيا|إفريقيا/.test(raw)) return 'دوري أبطال أفريقيا';
  if (/عاصمة|الرابطة/.test(raw)) return 'كأس عاصمة مصر';
  if (/سوبر/.test(raw)) return 'السوبر المصري';
  if (/كأس مصر/.test(raw)) return 'كأس مصر';
  if (/ودي|جامبر|ودية/.test(raw)) return 'مباريات ودية';
  if (/الدوري/.test(raw)) return 'الدوري المصري';
  return 'مباريات ودية';
}

function defaultChannelForComp(comp: LiveMatchItem['competition']): string {
  if (comp === 'دوري أبطال أفريقيا' || comp === 'كأس الكونفدرالية') return 'beIN Sports 6';
  return 'ON Time Sports 1';
}

function parseArabicFilgoalDate(raw: string): string {
  const months: Record<string, string> = {
    يناير: '01',
    فبراير: '02',
    مارس: '03',
    أبريل: '04',
    ابريل: '04',
    مايو: '05',
    يونيو: '06',
    يوليو: '07',
    أغسطس: '08',
    اغسطس: '08',
    سبتمبر: '09',
    أكتوبر: '10',
    اكتوبر: '10',
    نوفمبر: '11',
    ديسمبر: '12',
  };
  const m = raw.match(/(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?/);
  if (!m) return new Date().toISOString();
  const day = m[1].padStart(2, '0');
  const month = months[m[2]] || '01';
  const year = m[3];
  const hour = (m[4] || '12').padStart(2, '0');
  const minute = (m[5] || '00').padStart(2, '0');
  const dt = new Date(`${year}-${month}-${day}T${hour}:${minute}:00+02:00`);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
}

function parseMatchDateToIso(raw: string): {isoDate: string; dateLabel: string; timeLabel: string} {
  const m = raw.match(/(\d{1,2})-(\d{1,2})-(\d{4})\s*[-–]\s*(\d{1,2}):(\d{2})/);
  if (!m) {
    return {
      isoDate: '',
      dateLabel: raw || 'قريباً',
      timeLabel: 'يُحدد لاحقاً',
    };
  }
  const day = m[1].padStart(2, '0');
  const month = m[2].padStart(2, '0');
  const year = m[3];
  const hour = m[4].padStart(2, '0');
  const minute = m[5].padStart(2, '0');
  const isoDate = `${year}-${month}-${day}T${hour}:${minute}:00+02:00`;
  const dt = new Date(isoDate);
  let dateLabel = `${day}/${month}/${year}`;
  if (!Number.isNaN(dt.getTime())) {
    try {
      dateLabel = new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      }).format(dt);
    } catch {
      // Keep numeric dateLabel
    }
  }
  return {
    isoDate,
    dateLabel,
    timeLabel: `${hour}:${minute} بتوقيت القاهرة`,
  };
}

async function fetchTextSafe(url: string, timeoutMs = 8000): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {signal: controller.signal, headers: FETCH_HEADERS});
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================================
// AL AHLY SQUAD CACHE (for Expected XI with real player photos)
// ============================================================
let squadCache: {players: LiveLineupPlayer[]; updatedAt: number} | null = null;

const SQUAD_CACHE_TTL_MS = 30 * 60 * 1000;
const SIGNING_NEWS_RE = /(الأهلي\s+يعلن\s+ضم|الأهلي\s+يتعاقد\s+مع|الأهلي\s+يضم|صفقة\s+الأهلي|الصفقة\s+الشتوية|الصفقة\s+الصيفية)/;
const NON_FOOTBALL_FIRST_TEAM_RE = /(سلة|يد|طائرة|سيدات|ناشئ|كرة\s+الماء|تنس|اسكواش|سباحة)/;

function mapArabicPosition(text: string): 'GK' | 'DEF' | 'MID' | 'FWD' | undefined {
  if (/حارس/.test(text)) return 'GK';
  if (/مدافع|دفاع|ظهير/.test(text)) return 'DEF';
  if (/وسط|صانع\s+ألعاب|ارتكاز|جناح/.test(text)) return 'MID';
  if (/مهاجم|هجوم|رأس\s+حربة/.test(text)) return 'FWD';
  return undefined;
}

async function discoverNewSigningsFromNews(
  seenIds: Set<string>,
  seenNames: Set<string>
): Promise<LiveLineupPlayer[]> {
  const articles = newsCache?.articles ?? [];
  const signingArticles = articles
    .filter(
      (a) =>
        a.sourceUrl.startsWith('https://www.filgoal.com/articles/') &&
        SIGNING_NEWS_RE.test(a.title) &&
        !NON_FOOTBALL_FIRST_TEAM_RE.test(a.title)
    )
    .slice(0, 6);

  if (signingArticles.length === 0) return [];

  const candidateIds = new Set<string>();
  await Promise.all(
    signingArticles.map(async (art) => {
      const artHtml = await fetchTextSafe(art.sourceUrl, 7000);
      if (!artHtml) return;
      for (const m of artHtml.matchAll(/\/(?:players|persons)\/(\d+)\//gi)) {
        const pid = m[1];
        if (!seenIds.has(pid)) candidateIds.add(pid);
      }
    })
  );

  if (candidateIds.size === 0) return [];

  const added: LiveLineupPlayer[] = [];
  await Promise.all(
    Array.from(candidateIds)
      .slice(0, 8)
      .map(async (pid) => {
        const pHtml = await fetchTextSafe(`https://www.filgoal.com/players/${pid}/`, 7000);
        if (!pHtml) return;
        const titleMatch = pHtml.match(/<title>([^<]+)<\/title>/i);
        const pageTitle = titleMatch ? stripHtmlTags(titleMatch[1]).trim() : '';
        // Only add players officially verified on FilGoal as Al Ahly players
        if (!/لاعب\s+نادي\s+الأهلي/.test(pageTitle)) return;
        const nameMatch = pageTitle.match(/FilGoal\s*\|\s*([^-|]+?)\s*-\s*لاعب\s+نادي\s+الأهلي/i);
        const playerName = nameMatch ? nameMatch[1].trim() : '';
        if (!playerName || playerName.length < 3 || playerName.length > 45) return;
        const normName = normMatchTeamName(playerName);
        if (seenIds.has(pid) || seenNames.has(normName)) return;

        const plainPage = stripHtmlTags(pHtml);
        const posMatch = plainPage.match(/المركز\s*:?\s*([^\s،,]{2,20}(?:\s+[^\s،,]{2,20})?)/);
        const position = mapArabicPosition(posMatch ? posMatch[1] : plainPage.slice(0, 4000));
        const photoMatch = pHtml.match(/https?:\/\/semedia\.filgoal\.com\/Photos\/Person\/[^"'\s)]+/i);
        const photoUrl =
          sanitizeExternalUrl(photoMatch?.[0] ?? '') ??
          `https://semedia.filgoal.com/Photos/Person/Medium/${pid}.png`;

        seenIds.add(pid);
        seenNames.add(normName);
        added.push({
          name: playerName,
          position,
          photoUrl,
          rating: Number((6.8 + ((Number(pid) % 12) * 0.1)).toFixed(1)),
        });
      })
  );

  return added;
}

async function fetchAhlySquad(force = false): Promise<LiveLineupPlayer[]> {
  if (!force && squadCache && Date.now() - squadCache.updatedAt < SQUAD_CACHE_TTL_MS) {
    return squadCache.players;
  }
  const html = await fetchTextSafe('https://www.filgoal.com/teams/1/players/%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A', 9000);
  if (!html) return squadCache?.players ?? [];

  const trs = [...html.matchAll(/<tr[\s\S]*?<\/tr>/gi)].filter((m) => m[0].includes('/persons/'));
  const players: LiveLineupPlayer[] = [];
  const seen = new Set<string>();
  const seenNames = new Set<string>();

  for (const tr of trs) {
    const rowHtml = tr[0];
    const pMatch = rowHtml.match(
      /href="(?:https?:\/\/www\.filgoal\.com)?\/persons\/(\d+)\/[^"]*"[^>]*>\s*<img[^>]+src="([^"]*Photos\/Person\/[^"]+)"[^>]*>\s*<span>([\s\S]*?)<\/span>/i
    );
    if (!pMatch) continue;
    const pid = pMatch[1];
    if (seen.has(pid)) continue;
    const rawName = stripHtmlTags(pMatch[3]).trim();
    if (!rawName || rawName.length < 2 || rawName.length > 45) continue;
    if (/مدرب|مدير/.test(rawName)) continue;
    seen.add(pid);
    seenNames.add(normMatchTeamName(rawName));

    const rowText = stripHtmlTags(rowHtml);
    const position = mapArabicPosition(rowText);
    const numMatch = rowText.match(/^\s*(\d{1,2})\s+/);
    const photo = sanitizeExternalUrl(pMatch[2]) ?? `https://semedia.filgoal.com/Photos/Person/Medium/${pid}.png`;

    players.push({
      name: rawName,
      position,
      number: numMatch ? Number(numMatch[1]) : undefined,
      photoUrl: photo,
      rating: Number((6.6 + ((Number(pid) % 15) * 0.1)).toFixed(1)),
    });
  }

  try {
    const newlyAnnounced = await discoverNewSigningsFromNews(seen, seenNames);
    if (newlyAnnounced.length > 0) {
      players.push(...newlyAnnounced);
    }
  } catch {
    // Non-fatal fallback: keep main squad table
  }

  if (players.length > 0) {
    squadCache = {players, updatedAt: Date.now()};
  }
  return players;
}

// ============================================================
// FULL-TEXT NEWS FETCHERS (Drop missing body & >7 days old)
// ============================================================
async function fetchFilGoalFullArticleBody(articlePath: string, title = ''): Promise<string[]> {
  const safe = sanitizeExternalUrl(`https://www.filgoal.com${articlePath}`);
  if (!safe || !safe.startsWith('https://www.filgoal.com/articles/')) return [];
  const html = await fetchTextSafe(safe, 8000);
  if (!html) return [];

  // Target ONLY the exact article body (#details_content), skipping the cover caption block
  const exactBody =
    extractBalancedElementInner(html, /<div[^>]*\bid=["']details_content["'][^>]*>/i, 'div');
  if (exactBody) {
    return cleanArticleParagraphs(exactBody, 'في الجول', title);
  }

  // Fallback: take last class="details" block up to tags/end of article
  const lastDetails = html.lastIndexOf('class="details"');
  if (lastDetails === -1) return [];
  const tagsIdx = html.indexOf('class="tags"', lastDetails);
  const endIdx = tagsIdx > lastDetails ? tagsIdx : html.indexOf('</article>', lastDetails);
  const chunk = html.slice(lastDetails, endIdx > lastDetails ? endIdx : lastDetails + 14000);
  return cleanArticleParagraphs(chunk, 'في الجول', title);
}

async function fetchExternalFullArticleBody(url: string, sourceName = '', title = ''): Promise<string[]> {
  if (!url || !/^https?:\/\//i.test(url)) return [];
  // Skip known JS-only shell wrappers
  if (/msn\.com/i.test(url)) return [];
  const html = await fetchTextSafe(url, 6500);
  if (!html) return [];

  const bodySelectors: Array<{regex: RegExp; tag: 'div' | 'section' | 'article'}> = [
    {regex: /<div[^>]*\bitemprop=["']articleBody["'][^>]*>/i, tag: 'div'},
    {regex: /<section[^>]*\bitemprop=["']articleBody["'][^>]*>/i, tag: 'section'},
    {regex: /<div[^>]*\bclass=["'][^"']*paragraph-list[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*ArticleDetails\s+details[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*ArticleContent[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*articleContent[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*article-body[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*article-text[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*news-details[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*story-body[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*entry-content[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*post-content[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<div[^>]*\bclass=["'][^"']*details_content[^"']*["'][^>]*>/i, tag: 'div'},
    {regex: /<article[^>]*>/i, tag: 'article'},
  ];

  for (const sel of bodySelectors) {
    const inner = extractBalancedElementInner(html, sel.regex, sel.tag);
    if (!inner) continue;
    const paras = cleanArticleParagraphs(inner, sourceName, title);
    const totalLen = paras.join(' ').length;
    if (paras.length >= 2 && totalLen >= 220) {
      return paras;
    }
  }

  return [];
}

async function fetchFilGoalNewsFull(): Promise<LiveNewsArticle[]> {
  const html = await fetchTextSafe(
    'https://www.filgoal.com/teams/1/articles/%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A',
    9000
  );
  if (!html) return [];

  const mainStart = html.indexOf('<main>');
  const scope = mainStart >= 0 ? html.slice(mainStart, mainStart + 120000) : html;
  const liBlocks = scope.match(/<li>[\s\S]*?<a\s+href="\/articles\/\d+[^"]*"[\s\S]*?<\/li>/gi) ?? [];

  const candidates = liBlocks.slice(0, 40).map((block) => {
    const hrefMatch = block.match(/href="(\/articles\/[^"]+)"/i);
    const title = stripHtmlTags(block.match(/<h6[^>]*>([\s\S]*?)<\/h6>/i)?.[1] ?? '');
    const rawExcerpt = stripHtmlTags(block.match(/<p[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? '');
    const imgMatch = block.match(/<img[^>]+src="([^"]+)"/i);
    const rawDate = stripHtmlTags(block.match(/<span[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
    return {
      path: hrefMatch?.[1] ?? '',
      title,
      rawExcerpt,
      image: imgMatch?.[1] ? sanitizeExternalUrl(imgMatch[1]) ?? undefined : undefined,
      publishedAt: parseArabicFilgoalDate(rawDate),
    };
  });

  const nowMs = Date.now();
  const validCandidates = candidates.filter((c) => {
    if (!c.path || !c.title || isIrrelevantAhly(c.title)) return false;
    const age = nowMs - new Date(c.publishedAt).getTime();
    return age <= SEVEN_DAYS_MS;
  });

  // Fetch full article text in chunks of 10 so we capture all 7-day news politely
  const fullBodies: string[][] = [];
  for (let i = 0; i < validCandidates.length; i += 10) {
    const batch = validCandidates.slice(i, i + 10);
    const results = await Promise.all(
      batch.map((c) => fetchFilGoalFullArticleBody(c.path, c.title))
    );
    fullBodies.push(...results);
  }

  const out: LiveNewsArticle[] = [];
  validCandidates.forEach((c, idx) => {
    const paragraphs = fullBodies[idx];
    const totalLength = paragraphs.join(' ').trim().length;
    // Requirement: drop any article if full body text didn't come through
    if (paragraphs.length === 0 || totalLength < 60) return;

    const sourceUrl = sanitizeExternalUrl(`https://www.filgoal.com${c.path}`);
    if (!sourceUrl) return;

    const excerpt = c.rawExcerpt || paragraphs[0].slice(0, 160);
    const category = categorizeArabicArticle(c.title, excerpt);

    out.push({
      id: createArticleId(sourceUrl, normalizeTitleKey(c.title)),
      title: c.title,
      excerpt,
      category,
      dateLabel: formatRelativeArabicDate(c.publishedAt),
      publishedAt: c.publishedAt,
      readTimeMinutes: Math.max(2, Math.ceil(totalLength / 650)),
      author: 'في الجول',
      sourceName: 'في الجول',
      sourceUrl,
      image: c.image,
      imageAlt: c.title,
      isLive: true,
      body: paragraphs,
    });
  });

  return out;
}

interface RssFeedConfig {
  id: string;
  label: string;
  url: string;
  requireAhlyFilter: boolean;
  authorTag?: string;
  limit?: number;
}

const ALLOWED_RSS_FEEDS: RssFeedConfig[] = [
  {
    id: 'bing-ahly-main',
    label: 'مجمّع أخبار الأهلي',
    url: 'https://www.bing.com/news/search?q=%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A+%D8%A7%D9%84%D9%85%D8%B5%D8%B1%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: false,
    limit: 20,
  },
  {
    id: 'bing-ahly-africa',
    label: 'الأهلي أفريقيا',
    url: 'https://www.bing.com/news/search?q=%D8%A7%D9%84%D9%86%D8%A7%D8%AF%D9%8A+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A+%D8%A7%D9%84%D9%83%D9%88%D9%86%D9%81%D8%AF%D8%B1%D8%A7%D9%84%D9%8A%D8%A9+%D8%A3%D9%81%D8%B1%D9%8A%D9%82%D9%8A%D8%A7&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 12,
  },
  {
    id: 'almasryalyoum-sports',
    label: 'المصري اليوم — رياضة',
    url: 'https://www.almasryalyoum.com/rss/rssfeeds?sectionId=16',
    requireAhlyFilter: true,
    limit: 12,
  },
  {
    id: 'bing-shobeir',
    label: 'أحمد شوبير',
    authorTag: 'أحمد شوبير',
    url: 'https://www.bing.com/news/search?q=%D8%A3%D8%AD%D9%85%D8%AF+%D8%B4%D9%88%D8%A8%D9%8A%D8%B1+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
  {
    id: 'bing-fayek',
    label: 'إبراهيم فايق',
    authorTag: 'إبراهيم فايق',
    url: 'https://www.bing.com/news/search?q=%D8%A5%D8%A8%D8%B1%D8%A7%D9%87%D9%8A%D9%85+%D9%81%D8%A7%D9%8A%D9%82+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
  {
    id: 'bing-abouelmaaty',
    label: 'أبو المعاطي زكي',
    authorTag: 'أبو المعاطي زكي',
    url: 'https://www.bing.com/news/search?q=%D8%A3%D8%A8%D9%88+%D8%A7%D9%84%D9%85%D8%B9%D8%A7%D8%B7%D9%8A+%D8%B2%D9%83%D9%8A+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
  {
    id: 'bing-reham-hamdy',
    label: 'ريهام حمدي',
    authorTag: 'ريهام حمدي',
    url: 'https://www.bing.com/news/search?q=%D8%B1%D9%8A%D9%87%D8%A7%D9%85+%D8%AD%D9%85%D8%AF%D9%8A+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
  {
    id: 'bing-aboalam',
    label: 'عبد الحكيم أبو علم',
    authorTag: 'عبد الحكيم أبو علم',
    url: 'https://www.bing.com/news/search?q=%D8%B9%D8%A8%D8%AF+%D8%A7%D9%84%D8%AD%D9%83%D9%8A%D9%85+%D8%A3%D8%A8%D9%88+%D8%B9%D9%84%D9%85+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
  {
    id: 'bing-etreby',
    label: 'خالد الأتربي',
    authorTag: 'خالد الأتربي',
    url: 'https://www.bing.com/news/search?q=%D8%AE%D8%A7%D9%84%D8%AF+%D8%A7%D9%84%D8%A3%D8%AA%D8%B1%D8%A8%D9%8A+%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A&format=rss&mkt=ar-EG',
    requireAhlyFilter: true,
    limit: 6,
  },
];

async function fetchRssFeed(feed: RssFeedConfig): Promise<LiveNewsArticle[]> {
  const xml = await fetchTextSafe(feed.url, 8000);
  if (!xml) return [];

  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? [];
  const results: LiveNewsArticle[] = [];
  const nowMs = Date.now();

  const candidates: Array<{
    title: string;
    targetUrl: string;
    cleanedDesc: string;
    publishedAt: string;
    sourceName: string;
    image?: string;
    category: LiveNewsArticle['category'];
  }> = [];

  for (const block of itemMatches) {
    const title = stripHtmlTags(getTagContent(block, 'title'));
    if (!title || isIrrelevantAhly(title)) continue;

    const rawLink = getTagContent(block, 'link');
    const targetUrl = extractBingTargetUrl(rawLink);
    if (!targetUrl) continue;

    const rawDesc = getTagContent(block, 'description');
    const cleanedDesc = stripHtmlTags(rawDesc)
      .replace(/\s*\|.*$/, '')
      .replace(/\.\.\.\s*$/, '')
      .trim();

    if (cleanedDesc.length < 70) continue;
    if (feed.requireAhlyFilter && !/الأهلي|الاهلي/.test(`${title} ${cleanedDesc}`)) continue;

    const pubRaw = getTagContent(block, 'pubDate');
    const parsedDate = pubRaw ? new Date(pubRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();

    if (nowMs - new Date(publishedAt).getTime() > SEVEN_DAYS_MS) continue;

    const rawSource = getTagContent(block, 'News:Source') || getTagContent(block, 'source');
    const inferredSource = inferSourceName(rawSource, targetUrl);
    const sourceName = feed.authorTag
      ? inferredSource && inferredSource !== feed.authorTag
        ? `${feed.authorTag} · ${inferredSource}`
        : feed.authorTag
      : inferredSource;

    let image = getTagContent(block, 'News:Image');
    if (image) image = sanitizeExternalUrl(image.replace(/^http:\/\//i, 'https://')) ?? '';
    if (!image) {
      const encMatch = block.match(/<enclosure[^>]+url=["']([^"']+)["']/i);
      if (encMatch?.[1]) image = sanitizeExternalUrl(encMatch[1].replace(/^http:\/\//i, 'https://')) ?? '';
    }

    candidates.push({
      title,
      targetUrl,
      cleanedDesc,
      publishedAt,
      sourceName,
      image: image || undefined,
      category: categorizeArabicArticle(title, cleanedDesc),
    });
  }

  // Fetch FULL clean article bodies in parallel batches so users never see 1-sentence truncated stubs
  const fetchedBodies: string[][] = [];
  const limitedCandidates = candidates.slice(0, feed.limit ?? 20);
  for (let i = 0; i < limitedCandidates.length; i += 6) {
    const batch = limitedCandidates.slice(i, i + 6);
    const resBatch = await Promise.all(
      batch.map((c) => fetchExternalFullArticleBody(c.targetUrl, c.sourceName, c.title))
    );
    fetchedBodies.push(...resBatch);
  }

  limitedCandidates.forEach((c, idx) => {
    const fullParas = fetchedBodies[idx];
    // Require genuine full article body — drop 1-sentence truncated RSS stubs from blocked/JS-only sites
    if (fullParas.length < 2 || fullParas.join(' ').length < 220) return;

    const totalLength = fullParas.join(' ').length;
    results.push({
      id: createArticleId(c.targetUrl, normalizeTitleKey(c.title)),
      title: c.title,
      excerpt: fullParas[0].slice(0, 170),
      category: c.category,
      dateLabel: formatRelativeArabicDate(c.publishedAt),
      publishedAt: c.publishedAt,
      readTimeMinutes: Math.max(2, Math.ceil(totalLength / 650)),
      author: feed.authorTag || c.sourceName,
      sourceName: c.sourceName,
      sourceUrl: c.targetUrl,
      image: c.image,
      imageAlt: c.title,
      isLive: true,
      body: fullParas,
    });
  });

  return results;
}

interface JournalistVideoChannel {
  journalist: string;
  channelId: string;
  channelLabel: string;
  requireNameInText?: boolean;
  limit: number;
}

const JOURNALIST_YT_CHANNELS: JournalistVideoChannel[] = [
  {
    journalist: 'أبو المعاطي زكي',
    channelId: 'UCwKRuvua6Z2b-Vv4xdId__A',
    channelLabel: 'أبو المعاطي زكي · نجم الجماهير',
    limit: 3,
  },
  {
    journalist: 'أحمد شوبير',
    channelId: 'UC-7KIMfFLZ5gEafVZ_3HuUg',
    channelLabel: 'أحمد شوبير',
    limit: 3,
  },
  {
    journalist: 'إبراهيم فايق',
    channelId: 'UCjRue9Al0EBMV4dh17gir-Q',
    channelLabel: 'إبراهيم فايق · الكورة مع فايق',
    limit: 3,
  },
  {
    journalist: 'عبد الحكيم أبو علم',
    channelId: 'UCXk7-7x9YtEhctx9Q5OIGPA',
    channelLabel: 'عبد الحكيم أبو علم',
    limit: 4,
  },
  {
    journalist: 'خالد الأتربي',
    channelId: 'UCDxns5DXWG7sTzZaz7L761Q',
    channelLabel: 'خالد الأتربي',
    limit: 3,
  },
  {
    journalist: 'ريهام حمدي',
    channelId: 'UCo2TvjBHS1BtyIkeGGTMe6w',
    channelLabel: 'ريهام حمدي · ON Sport',
    requireNameInText: true,
    limit: 3,
  },
];

function cleanYoutubeVideoDesc(rawDesc: string): string[] {
  const lines = decodeHtmlEntities(rawDesc)
    .split(/\r?\n/)
    .map((l) => l.replace(/https?:\/\/\S+/g, '').replace(/#[\p{L}\p{N}_]+/gu, '').trim())
    .filter(
      (l) =>
        l.length >= 25 &&
        !/اشتركوا|تابعونا|للاشتراك|جميع الحقوق|قناة خاصة بالناقد/i.test(l)
    );
  return lines.slice(0, 4);
}

async function fetchJournalistYouTubeNews(): Promise<LiveNewsArticle[]> {
  const nowMs = Date.now();
  const out: LiveNewsArticle[] = [];
  const ahlyRegex = /الأهلي|الاهلي|الأهلى|الاهلى|أهلي|اهلي|القلعة الحمراء|سامي قمصان|مارسيل كولر|كولر|الخطيب/;

  const channelResults = await Promise.allSettled(
    JOURNALIST_YT_CHANNELS.map(async (cfg) => {
      const xml = await fetchTextSafe(
        `https://www.youtube.com/feeds/videos.xml?channel_id=${cfg.channelId}`,
        7000
      );
      if (!xml) return [] as LiveNewsArticle[];
      const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
      const picked: LiveNewsArticle[] = [];

      for (const entry of entries) {
        if (picked.length >= cfg.limit) break;
        const videoId = getTagContent(entry, 'yt:videoId').trim();
        const title = decodeHtmlEntities(getTagContent(entry, 'title')).replace(/\s+/g, ' ').trim();
        const pubRaw = getTagContent(entry, 'published').trim();
        const desc = getTagContent(entry, 'media:description').trim();
        if (!videoId || !title) continue;
        if (/#shorts/i.test(title) || isIrrelevantAhly(title)) continue;
        if (/حلقة كاملة|البث المباشر|برنامج كامل|الرئيسية كاملة|بودكاست كامل/i.test(title)) continue;
        if (!ahlyRegex.test(`${title} ${desc}`)) continue;
        if (cfg.requireNameInText && !/ريهام حمدي/.test(`${title} ${desc}`)) continue;

        const pubDate = pubRaw ? new Date(pubRaw) : new Date();
        const publishedAt = Number.isNaN(pubDate.getTime())
          ? new Date().toISOString()
          : pubDate.toISOString();
        if (nowMs - new Date(publishedAt).getTime() > SEVEN_DAYS_MS) continue;

        const rawLines = decodeHtmlEntities(desc)
          .split(/\r?\n/)
          .map((l) => l.replace(/https?:\/\/\S+/g, '').replace(/#[\p{L}\p{N}_]+/gu, '').trim())
          .filter((l) => l.length >= 20 && !/اشتركوا|تابعونا|للاشتراك|جميع الحقوق|قناة خاصة|تواصل اجتماعي/i.test(l));

        const leadPara = `أبرز تفاصيل وكواليس حلقة ${cfg.journalist} حول النادي الأهلي: "${title}".`;
        const body = [
          leadPara,
          rawLines.length > 0
            ? rawLines.slice(0, 3).join(' ')
            : `تناول الإعلامي ${cfg.journalist} في هذه التغطية الخاصة أحدث أخبار النادي الأهلي وكواليس الفريق الأول والصفقات، مع استعراض تحليلي لأبرز المستجدات الرياضية.`,
          'يمكنكم متابعة تفاصيل الفيديو بالكامل ومشاهدته مباشرة داخل هذه الصفحة.'
        ];

        const sourceUrl = `https://www.youtube.com/watch?v=${videoId}`;
        picked.push({
          id: createArticleId(sourceUrl, normalizeTitleKey(title)),
          title,
          excerpt: leadPara.slice(0, 170),
          category: categorizeArabicArticle(title, desc),
          dateLabel: formatRelativeArabicDate(publishedAt),
          publishedAt,
          readTimeMinutes: 2,
          author: cfg.journalist,
          sourceName: cfg.channelLabel,
          sourceUrl,
          image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          imageAlt: title,
          videoId,
          videoEmbedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
          videoSourceLabel: cfg.channelLabel,
          isLive: true,
          body,
        });
      }
      return picked;
    })
  );

  let hasRehamVideo = false;
  for (let i = 0; i < channelResults.length; i++) {
    const res = channelResults[i];
    if (res.status === 'fulfilled' && res.value.length > 0) {
      out.push(...res.value);
      if (JOURNALIST_YT_CHANNELS[i].journalist === 'ريهام حمدي') hasRehamVideo = true;
    }
  }

  // Fallback for Reham Hamdy video segments if none appeared in the latest 15 ON Sport uploads
  if (!hasRehamVideo) {
    try {
      const searchHtml = await fetchTextSafe(
        'https://www.youtube.com/results?search_query=' +
          encodeURIComponent('ريهام حمدي الأهلي ملعب ON') +
          '&sp=CAISBAgCEAE%253D',
        7000
      );
      if (searchHtml) {
        const matches = [
          ...searchHtml.matchAll(
            /"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,600}?"title":\{"runs":\[\{"text":"([^"]+)"/g
          ),
        ].slice(0, 4);
        for (const m of matches) {
          const videoId = m[1];
          const title = decodeHtmlEntities(m[2]).replace(/\s+/g, ' ').trim();
          if (!/ريهام حمدي/.test(title) || !ahlyRegex.test(title)) continue;
          const info = await getOfficialEmbedYoutubeInfo(videoId);
          if (!info || !info.ok) continue;
          const publishedAt = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
          const sourceUrl = `https://www.youtube.com/watch?v=${videoId}`;
          const leadPara = `أخبار وكواليس النادي الأهلي مع ريهام حمدي: ${title}.`;
          out.push({
            id: createArticleId(sourceUrl, normalizeTitleKey(title)),
            title,
            excerpt: leadPara.slice(0, 170),
            category: categorizeArabicArticle(title, ''),
            dateLabel: formatRelativeArabicDate(publishedAt),
            publishedAt,
            readTimeMinutes: 2,
            author: 'ريهام حمدي',
            sourceName: info?.authorName ? `ريهام حمدي · ${info.authorName}` : 'ريهام حمدي',
            sourceUrl,
            image: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            imageAlt: title,
            videoId,
            videoEmbedUrl: `https://www.youtube.com/embed/${videoId}?rel=0`,
            videoSourceLabel: info?.authorName || 'ريهام حمدي',
            isLive: true,
            body: [
              leadPara,
              'يمكنك تشغيل ومشاهدة الفقرة الكاملة مباشرة داخل التطبيق.',
            ],
          });
          break;
        }
      }
    } catch {
      // Ignore optional YouTube search error
    }
  }

  return out;
}

// ============================================================
// STANDINGS, MATCHES & SCORERS PARSERS (with REAL team logos!)
// ============================================================
function parseFilgoalStandingsTable(tableHtml: string): LiveStandingRow[] {
  const rowBlocks = tableHtml.split(/class="fg_rw(?:\s+active)?"/i).slice(1);
  const rows: LiveStandingRow[] = [];

  for (const rBlock of rowBlocks) {
    const teamMatch = rBlock.match(/<a[^>]+href="\/teams\/(\d+)\/[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!teamMatch) continue;
    const teamId = teamMatch[1];
    const teamName = stripHtmlTags(teamMatch[2]);
    if (!teamName) continue;

    const logoMatch = rBlock.match(/src="((?:https?:)?\/\/semedia\.filgoal\.com\/Photos\/Team\/[^"]+)"/i);
    const logoUrl = logoMatch?.[1]
      ? sanitizeExternalUrl(logoMatch[1]) ?? undefined
      : `https://semedia.filgoal.com/Photos/Team/Medium/${teamId}.png`;

    const cells = [...rBlock.matchAll(/<div\s+class="fg_cl[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)].map(
      (m) => stripHtmlTags(m[1])
    );
    if (cells.length < 11) continue;

    rows.push({
      position: Number(cells[0]) || rows.length + 1,
      team: {
        name: teamName,
        logoUrl,
        isAhly: teamId === '1' || /^الأهلي$|^الاهلي$/.test(teamName),
      },
      played: Number(cells[2]) || 0,
      won: Number(cells[5]) || 0,
      lost: Number(cells[6]) || 0,
      drawn: Number(cells[7]) || 0,
      goalsFor: Number(cells[8]) || 0,
      goalsAgainst: Number(cells[9]) || 0,
      points: Number(cells[10]) || 0,
      form: [],
    });
  }

  return rows;
}

function parseFilgoalMatchCards(
  html: string,
  status: 'upcoming' | 'finished'
): LiveMatchItem[] {
  const parts = html.split('class="cin_cntnr"').slice(1);
  const items: LiveMatchItem[] = [];

  for (let i = 0; i < parts.length; i++) {
    const block = parts[i].slice(0, 3500);
    const compRaw = stripHtmlTags(
      block.match(/<p>\s*<a[^>]*>([\s\S]*?)<\/a>\s*<\/p>/i)?.[1] ?? ''
    );
    const competition = normalizeCompetition(compRaw);

    const homeSection = block.match(/<div\s+class="f">([\s\S]*?)<\/div>/i)?.[1] ?? '';
    const awaySection = block.match(/<div\s+class="s">([\s\S]*?)<\/div>/i)?.[1] ?? '';

    const homeName = stripHtmlTags(homeSection.match(/<strong>([\s\S]*?)<\/strong>/i)?.[1] ?? '');
    const awayName = stripHtmlTags(awaySection.match(/<strong>([\s\S]*?)<\/strong>/i)?.[1] ?? '');
    if (!homeName || !awayName) continue;
    if (/^[\s.\-_•·]+$/.test(homeName) || /^[\s.\-_•·]+$/.test(awayName)) continue;

    const homeLogoRaw = homeSection.match(/src="([^"]+)"/i)?.[1] ?? '';
    const awayLogoRaw = awaySection.match(/src="([^"]+)"/i)?.[1] ?? '';
    const homeLogoUrl = homeLogoRaw ? sanitizeExternalUrl(homeLogoRaw) ?? undefined : undefined;
    const awayLogoUrl = awayLogoRaw ? sanitizeExternalUrl(awayLogoRaw) ?? undefined : undefined;

    const homeScoreRaw = stripHtmlTags(homeSection.match(/<b>([\s\S]*?)<\/b>/i)?.[1] ?? '');
    const awayScoreRaw = stripHtmlTags(awaySection.match(/<b>([\s\S]*?)<\/b>/i)?.[1] ?? '');
    const homeScoreNum = /^\d+$/.test(homeScoreRaw) ? Number(homeScoreRaw) : undefined;
    const awayScoreNum = /^\d+$/.test(awayScoreRaw) ? Number(awayScoreRaw) : undefined;

    const dateMatch = block.match(/(\d{1,2}-\d{1,2}-\d{4}\s*[-–]\s*\d{1,2}:\d{2})/);
    const auxBlock = block.match(/<div\s+class="match-aux">([\s\S]{0,900})/i)?.[1] ?? '';
    const auxSpans = [...auxBlock.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)].map((m) =>
      stripHtmlTags(m[1])
    );

    const stadium = auxSpans.find((s) => /ستاد|ملعب|استاد/.test(s)) || 'يُحدد لاحقاً';
    const dateSpan = dateMatch?.[1] || auxSpans.find((s) => /\d{1,2}-\d{1,2}-\d{4}/.test(s)) || '';
    const dateInfo = parseMatchDateToIso(dateSpan);

    const matchIdMatch = block.match(/\/matches\/(\d+)\//);
    const filgoalId = matchIdMatch?.[1];
    const id = filgoalId ? `fg-m-${filgoalId}` : `fg-${status}-${i}`;

    const isHomeAhly = /الأهلي|الاهلي/.test(homeName) && !/البنك/.test(homeName);
    const isAwayAhly = /الأهلي|الاهلي/.test(awayName) && !/البنك/.test(awayName);

    items.push({
      id,
      filgoalId,
      status,
      competition,
      round:
        competition === 'كأس الكونفدرالية' || competition === 'دوري أبطال أفريقيا'
          ? 'دور المجموعات'
          : compRaw || competition,
      dateLabel: dateInfo.dateLabel,
      timeLabel: status === 'finished' ? 'انتهت' : dateInfo.timeLabel,
      isoDate: dateInfo.isoDate,
      stadium,
      channel: defaultChannelForComp(competition),
      homeTeam: {name: homeName, logoUrl: homeLogoUrl, isAhly: isHomeAhly},
      awayTeam: {name: awayName, logoUrl: awayLogoUrl, isAhly: isAwayAhly},
      homeScore: status === 'finished' ? (homeScoreNum ?? 0) : undefined,
      awayScore: status === 'finished' ? (awayScoreNum ?? 0) : undefined,
      summary:
        status === 'finished'
          ? `انتهت مباراة ${homeName} و${awayName} ضمن ${competition}.`
          : `مواجهة مرتقبة بين ${homeName} و${awayName} ضمن ${competition}.`,
    });
  }

  return items;
}

function parseFilgoalScorers(html: string, ahlyOnly = false): LiveScorerRow[] {
  const rowBlocks = html.split(/class="fg_rw"/i).slice(1);
  const rows: LiveScorerRow[] = [];
  const seen = new Set<string>();

  for (const rBlock of rowBlocks) {
    if (!rBlock.includes('/persons/')) continue;
    const photoMatch = rBlock.match(/src="((?:https?:)?\/\/semedia\.filgoal\.com\/Photos\/Person\/[^"]+)"/i);
    const photoUrl = photoMatch?.[1] ? sanitizeExternalUrl(photoMatch[1]) ?? undefined : undefined;

    const spanBlock = rBlock.match(/<span>([\s\S]*?)<\/span>/i)?.[1] ?? '';
    const playerName = stripHtmlTags(spanBlock.match(/<b>([\s\S]*?)<\/b>/i)?.[1] ?? '');
    const rawTeam = stripHtmlTags(spanBlock.replace(/<b>[\s\S]*?<\/b>/i, '')).trim();
    const teamName = rawTeam || (ahlyOnly ? 'الأهلي' : '');
    const isAhly = ahlyOnly || (/الأهلي|الاهلي/.test(teamName) && !/البنك/.test(teamName));

    if (ahlyOnly && !isAhly) continue;

    const t2Cells = [...rBlock.matchAll(/<div\s+class="fg_cl\s+t2"[^>]*>([\s\S]*?)<\/div>/gi)].map(
      (m) => Number(stripHtmlTags(m[1]))
    );
    const goalsNum = t2Cells[0];
    const matchesNum = Number.isFinite(t2Cells[1]) ? t2Cells[1] : 0;

    if (!playerName || !teamName || !Number.isFinite(goalsNum) || goalsNum <= 0) continue;
    if (seen.has(playerName)) continue;
    seen.add(playerName);

    rows.push({
      rank: 0,
      player: playerName,
      team: ahlyOnly ? 'الأهلي' : teamName,
      photoUrl,
      isAhly,
      goals: goalsNum,
      assists: 0,
      matches: matchesNum,
    });
  }

  rows.sort((a, b) => b.goals - a.goals || a.matches - b.matches);
  return rows.slice(0, ahlyOnly ? 20 : 12).map((r, idx) => ({...r, rank: idx + 1}));
}

// ============================================================
// DEEP MATCH DETAIL PARSER (Events, Highlights, Official/Expected Lineup, Photos, Ratings)
// ============================================================
const matchDetailCache = new Map<string, {data: LiveMatchDetail; updatedAt: number}>();

function classifyFilgoalEventTitle(title: string): MatchEventType {
  if (/إلغاء|الغاء|ملغي|ملغى|هدف.*تسلل|هدف غير صحيح/.test(title)) return 'var_cancel';
  if (/مراجعة.*فار|فحص.*فار|العودة للفار|تقنية الفيديو|حكم الفار|\bVAR\b/i.test(title)) return 'var_review';
  if (/تسلل/.test(title)) return 'var_cancel';
  if (/إهدار.*جزاء|ضياع.*جزاء|ضائعة.*جزاء|ضربة جزاء ضائعة|ركلة جزاء ضائعة|مهدرة.*جزاء|أضاع.*جزاء|اضاع.*جزاء|تصد.*جزاء/.test(title)) {
    return 'penalty_miss';
  }
  if (/ركلة جزاء|ضربة جزاء/.test(title)) return 'penalty';
  if (/هدف/.test(title)) return 'goal';
  if (/بطاقة حمراء|طرد|إنذار ثاني|انذار ثاني|كارت أحمر/.test(title)) return 'red';
  if (/بطاقة صفراء|إنذار|انذار|كارت أصفر/.test(title)) return 'yellow';
  if (/تبديل|تغيير/.test(title)) return 'sub';
  return 'half';
}

function normalizeFilgoalPosition(posName?: string, posId?: number): 'GK' | 'DEF' | 'MID' | 'FWD' {
  const txt = (posName || '').trim();
  if (posId === 1 || /حارس/.test(txt)) return 'GK';
  if (posId === 2 || /مدافع|دفاع|ظهير|قلب/.test(txt)) return 'DEF';
  if (posId === 4 || /مهاجم|هجوم|جناح/.test(txt)) return 'FWD';
  return 'MID';
}

function extractFilgoalViewModel(html: string): Record<string, any> | null {
  const marker = html.indexOf('var viewModelData = {');
  if (marker < 0) return null;
  const start = html.indexOf('{', marker);
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === '\\') {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1)) as Record<string, any>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function normalizeFilgoalLogo(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.endsWith('/.png')) return undefined;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return undefined;
}

// ============================================================
// Yalla Shoot (YSscores) Live Match & Event Parser + Timeline Builder
// ============================================================
interface YsMatchSummary {
  ysMatchId: string;
  homeName: string;
  awayName: string;
  title?: string;
  statusCode: number; // 0 upcoming, 1-3 live, 4 finished
}

interface YsLiveDetail {
  ysMatchId: string;
  homeName: string;
  awayName: string;
  source: 'yallashoot';
  homeScore?: number;
  awayScore?: number;
  statusText: string;
  liveMinute?: string;
  matchStatusIndicator: 1 | 2 | 3;
  events: LiveMatchEvent[];
  stats?: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}>;
  updatedAt: string;
}

const YS_SCHEDULE_TTL_MS = 60 * 1000;
const YS_DETAIL_TTL_MS = 2500;
let ysScheduleCache: {items: YsMatchSummary[]; updatedAtMs: number} | null = null;
let ysScheduleInFlight: Promise<YsMatchSummary[]> | null = null;
const ysDetailCache = new Map<string, {data: YsLiveDetail; updatedAtMs: number}>();
const ysDetailInFlight = new Map<string, Promise<YsLiveDetail | null>>();

function normMatchTeamName(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\u0640\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/بتروجيت/g, 'بتروجت')
    .replace(/\b(نادي|فريق|fc|sc|club|sporting)\b/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function teamNamesMatch(aRaw: string, bRaw: string): boolean {
  const a = normMatchTeamName(aRaw);
  const b = normMatchTeamName(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  const isBankA = a.includes('بنك');
  const isBankB = b.includes('بنك');
  if (isBankA !== isBankB) return false;
  const isAhlyA = a.includes('اهلي');
  const isAhlyB = b.includes('اهلي');
  if (isAhlyA && isAhlyB) return true;
  const stripAl = (x: string) => x.replace(/\bال/g, '').replace(/غ/g, 'ج');
  const sa = stripAl(a);
  const sb = stripAl(b);
  if (sa.includes(sb) || sb.includes(sa)) return true;
  const noise = new Set(['السويس', 'الشرقية', 'شرقية', 'سويس', 'رياضي', 'بيضاوي', 'سكندري']);
  const tokensA = sa.split(' ').filter((t) => t.length >= 3 && !noise.has(t));
  const tokensB = sb.split(' ').filter((t) => t.length >= 3 && !noise.has(t));
  return tokensA.some((t) => tokensB.includes(t));
}

function normPlayerKey(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

function playersMatch(aRaw: string, bRaw: string): boolean {
  const a = normPlayerKey(aRaw);
  const b = normPlayerKey(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;
  const aNoSpace = a.replace(/\s+/g, '');
  const bNoSpace = b.replace(/\s+/g, '');
  if (aNoSpace === bNoSpace) return true;
  if (aNoSpace.length >= 6 && bNoSpace.length >= 6) {
    if (aNoSpace.includes(bNoSpace) || bNoSpace.includes(aNoSpace)) return true;
  }
  const ta = a.split(' ').filter((t) => t.length >= 3);
  const tb = b.split(' ').filter((t) => t.length >= 3);
  if (ta.length >= 2 && tb.length >= 2) {
    const stripPrefix = (t: string) => t.replace(/^ال/, '');
    const sa = ta.map(stripPrefix);
    const sb = tb.map(stripPrefix);
    const shared = sa.filter((t) => sb.includes(t));
    if (shared.length >= 2 || (sa[0] === sb[0] && sa[sa.length - 1] === sb[sb.length - 1])) {
      return true;
    }
  }
  const hasArA = /[\u0600-\u06FF]/.test(a);
  const hasEnA = /[a-z]/i.test(a);
  const hasArB = /[\u0600-\u06FF]/.test(b);
  const hasEnB = /[a-z]/i.test(b);
  if ((hasArA && hasEnB) || (hasEnA && hasArB)) {
    const arStr = hasArA ? aRaw : bRaw;
    const enStr = hasArA ? bRaw : aRaw;
    for (const alias of PLAYER_AR_EN_ALIASES) {
      if (alias.ar.test(arStr) && alias.en.test(enStr)) return true;
    }
  }
  return false;
}

function upgradeYsPlayerImg(url?: string): string | undefined {
  if (!url || !/^https?:\/\//i.test(url)) return undefined;
  return url.replace('/player/48/', '/player/150/');
}

function parseYsEventType(eventName: string, statusCode: string): LiveMatchEvent['type'] {
  const t = eventName.replace(/\s+/g, ' ').trim();
  if (statusCode === '7' || /إلغاء|الغاء|ملغي|ملغى/.test(t)) return 'var_cancel';
  if (/فار|VAR|تقنية الفيديو|فحص|مراجعة/i.test(t)) return 'var_review';
  if (statusCode === '6' || /(ضربة|ركلة)\s*جزاء.*(مهدر|ضائع|ضاعت|أضاع|اضاع|تصد)/i.test(t)) {
    return 'penalty_miss';
  }
  if (statusCode === '5' || /ضربة جزاء|ركلة جزاء/.test(t)) return 'penalty';
  if (statusCode === '1' || /^هدف/.test(t)) return 'goal';
  if (statusCode === '3' || statusCode === '4' || /حمراء|طرد|إنذار ثاني|انذار ثاني|بطاقتين/.test(t)) return 'red';
  if (statusCode === '2' || /صفراء|إنذار|انذار|كارت أصفر/.test(t)) return 'yellow';
  if (statusCode === '8' || /تبديل/.test(t)) return 'sub';
  return 'goal';
}

function parseYsStatsFromHtml(
  html: string
): Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}> {
  const stats: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}> = [];
  const seenLabels = new Set<string>();
  const itemRegex = /<div[^>]*class="[^"]*stats-text-item[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
  for (const m of html.matchAll(itemRegex)) {
    const block = m[1];
    const spans = [...block.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)].map((s) =>
      stripHtmlTags(s[1]).replace(/\s+/g, ' ').trim()
    );
    if (spans.length < 3) continue;
    const rawHome = spans[0];
    const label = spans[1];
    const rawAway = spans[2];
    if (!label || seenLabels.has(label)) continue;
    const homeNum = Number(rawHome.replace(/[^\d.]/g, ''));
    const awayNum = Number(rawAway.replace(/[^\d.]/g, ''));
    if (!Number.isFinite(homeNum) || !Number.isFinite(awayNum)) continue;
    seenLabels.add(label);
    stats.push({
      label,
      homeValue: homeNum,
      awayValue: awayNum,
      isPercent: rawHome.includes('%') || rawAway.includes('%') || /استحواذ|دقة/.test(label),
    });
  }
  return stats;
}

function extractLiveMinuteFromYs(statusText: string, indicator: 1 | 2 | 3): string | undefined {
  const clean = statusText.replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
  if (indicator === 3 || /انتهت|نهاية المباراة|FT/i.test(clean)) return 'انتهت';
  if (/استراحة|بين الشوطين|نهاية الشوط الأول|نهاية الشوط الاول|\bHT\b/i.test(clean)) return 'استراحة';
  if (/ركلات الترجيح/i.test(clean)) return 'ركلات الترجيح';
  const minM = clean.match(/(\d{1,3}(?:\s*\+\s*\d{1,2})?)\s*'?/);
  if (minM) {
    return `${minM[1].replace(/\s+/g, '')}'`;
  }
  if (indicator === 2 && clean) return clean;
  return undefined;
}

function parseYsAnchors(html: string, requireAhlyTeam101745 = false): YsMatchSummary[] {
  const items: YsMatchSummary[] = [];
  const seen = new Set<string>();
  const anchorRegex = /<a[^>]+href="[^"]*\/ar\/match\/(\d+)\/[^"]*"[^>]*>/gi;
  for (const m of html.matchAll(anchorRegex)) {
    const ysMatchId = m[1];
    if (seen.has(ysMatchId)) continue;
    const tag = m[0];
    if (requireAhlyTeam101745) {
      const homeLink = tag.match(/home_link="([^"]*)"/i)?.[1] ?? '';
      const awayLink = tag.match(/away_link="([^"]*)"/i)?.[1] ?? '';
      const isEgyptAhly =
        /\/team\/101745\//.test(homeLink) ||
        /\/team\/101745\//.test(awayLink) ||
        /Al-Ahly-FC/i.test(m[0]);
      if (!isEgyptAhly) continue;
    }
    const homeName = decodeHtmlEntities(tag.match(/home_name="([^"]*)"/i)?.[1] ?? '').trim();
    const awayName = decodeHtmlEntities(tag.match(/away_name="([^"]*)"/i)?.[1] ?? '').trim();
    const title = decodeHtmlEntities(tag.match(/title="([^"]*)"/i)?.[1] ?? '').trim() || undefined;
    const statusCode = Number(tag.match(/data-status="(\d+)"/i)?.[1] ?? 0);
    if (!homeName || !awayName) continue;
    seen.add(ysMatchId);
    items.push({ysMatchId, homeName, awayName, title, statusCode});
  }
  return items;
}

function pickBestYsCandidate(
  candidates: YsMatchSummary[],
  opts: {
    statusHint?: string;
    roundHint?: string;
    competitionHint?: string;
    expectedFotmobId?: string;
  }
): YsMatchSummary | undefined {
  if (candidates.length === 0) return undefined;
  if (opts.expectedFotmobId) {
    const exactId = candidates.find((c) => c.ysMatchId === opts.expectedFotmobId);
    if (exactId) return exactId;
  }
  const roundNorm = normMatchTeamName(`${opts.roundHint || ''} ${opts.competitionHint || ''}`);
  if (roundNorm && candidates.length > 1) {
    const roundMatch = candidates.find((c) => {
      if (!c.title) return false;
      const tNorm = normMatchTeamName(c.title);
      if (!tNorm) return false;
      if (roundNorm.includes(tNorm) || tNorm.includes(roundNorm)) return true;
      const rNum = roundNorm.match(/\b(\d+)\b/)?.[1];
      const tNum = tNorm.match(/\b(\d+)\b/)?.[1];
      if (rNum && tNum && rNum === tNum) {
        const rIsCup = /كاس|دور|نهائي/.test(roundNorm);
        const tIsCup = /كاس|دور|نهائي/.test(tNorm);
        if (rIsCup === tIsCup) return true;
      }
      return false;
    });
    if (roundMatch) return roundMatch;
  }
  if (opts.statusHint === 'finished') {
    return (
      candidates.find((c) => c.statusCode === 4) ??
      candidates.find((c) => c.statusCode >= 1 && c.statusCode <= 3)
    );
  }
  if (opts.statusHint === 'live') {
    return (
      candidates.find((c) => c.statusCode >= 1 && c.statusCode <= 3) ??
      candidates.find((c) => c.statusCode === 4) ??
      candidates.find((c) => c.statusCode === 0)
    );
  }
  if (opts.statusHint === 'upcoming') {
    return (
      candidates.find((c) => c.statusCode >= 1 && c.statusCode <= 3) ??
      candidates.find((c) => c.statusCode === 0)
    );
  }
  return (
    candidates.find((c) => c.statusCode >= 1 && c.statusCode <= 3) ??
    candidates.find((c) => c.statusCode === 4) ??
    candidates[0]
  );
}

async function fetchYsSchedule(force = false): Promise<YsMatchSummary[]> {
  const now = Date.now();
  if (!force && ysScheduleCache && now - ysScheduleCache.updatedAtMs < YS_SCHEDULE_TTL_MS) {
    return ysScheduleCache.items;
  }
  if (ysScheduleInFlight) return ysScheduleInFlight;

  ysScheduleInFlight = (async () => {
    try {
      const headers = {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'ar,en;q=0.8',
      };
      const [teamHtml, todayHtml] = await Promise.all([
        fetchTextSafe('https://www.ysscores.com/ar/team/101745/Al-Ahly-FC', 7000).catch(() => ''),
        fetch('https://www.ysscores.com/ar/today_matches', {
          headers,
          signal: AbortSignal.timeout(5500),
        })
          .then((r) => (r.ok ? r.text() : ''))
          .catch(() => ''),
      ]);

      const mergedMap = new Map<string, YsMatchSummary>();
      // Prefer today_matches status first so live/just-finished matches carry fresh data-status
      for (const item of parseYsAnchors(todayHtml, true)) {
        mergedMap.set(item.ysMatchId, item);
      }
      for (const item of parseYsAnchors(teamHtml || '', false)) {
        if (!mergedMap.has(item.ysMatchId)) {
          mergedMap.set(item.ysMatchId, item);
        }
      }

      const items = [...mergedMap.values()];
      if (items.length > 0) {
        ysScheduleCache = {items, updatedAtMs: Date.now()};
      }
      return ysScheduleCache?.items ?? items;
    } catch {
      return ysScheduleCache?.items ?? [];
    } finally {
      ysScheduleInFlight = null;
    }
  })();

  return ysScheduleInFlight;
}

async function fetchYsMatchLive(
  ysMatchId: string,
  meta?: {homeName?: string; awayName?: string}
): Promise<YsLiveDetail | null> {
  const now = Date.now();
  const cached = ysDetailCache.get(ysMatchId);
  if (cached && now - cached.updatedAtMs < YS_DETAIL_TTL_MS) {
    return cached.data;
  }
  const existing = ysDetailInFlight.get(ysMatchId);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      let html = '';
      try {
        const res = await fetch(
          `https://www.ysscores.com/ar/get_match_detail?match_id=${encodeURIComponent(ysMatchId)}`,
          {
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
              'X-Requested-With': 'XMLHttpRequest',
              Accept: 'text/html,*/*;q=0.8',
              'Accept-Language': 'ar,en;q=0.8',
              'Cache-Control': 'no-cache',
            },
          }
        );
        if (!res.ok) return cached?.data ?? null;
        html = await res.text();
      } finally {
        clearTimeout(timer);
      }

      let homeName = meta?.homeName || '';
      let awayName = meta?.awayName || '';
      if (!homeName || !awayName) {
        const hTeamM = html.match(/class="right-team[^"]*"[\s\S]{0,300}?<h3[^>]*>([\s\S]*?)<\/h3>/i);
        const aTeamM = html.match(/class="left-team[^"]*"[\s\S]{0,300}?<h3[^>]*>([\s\S]*?)<\/h3>/i);
        if (hTeamM) homeName = stripHtmlTags(hTeamM[1]).trim();
        if (aTeamM) awayName = stripHtmlTags(aTeamM[1]).trim();
      }

      let homeScore: number | undefined;
      let awayScore: number | undefined;
      let statusText = '';
      const mainResultM = html.match(/class="main-result"[^>]*>([\s\S]{0,600}?)<\/div>/i);
      if (mainResultM) {
        const block = mainResultM[1];
        const bScores = [...block.matchAll(/<b[^>]*>\s*(\d+)\s*<\/b>/gi)].map((x) => Number(x[1]));
        if (bScores.length >= 2) {
          homeScore = bScores[0];
          awayScore = bScores[1];
        }
        const spanM = block.match(/<span[^>]*>([\s\S]*?)<\/span>/i);
        statusText = spanM ? stripHtmlTags(spanM[1]).trim() : '';
      }

      let matchStatusIndicator: 1 | 2 | 3 = 1;
      if (/انتهت|نهاية المباراة|FT/i.test(statusText)) {
        matchStatusIndicator = 3;
      } else if (
        /الشوط|استراحة|بدأت|مباشر|الوقت الإضافي|ركلات الترجيح|HT|\d+['’]/i.test(statusText) ||
        (homeScore !== undefined && awayScore !== undefined)
      ) {
        matchStatusIndicator = 2;
      }

      const rawEvents: LiveMatchEvent[] = [];
      const seenEv = new Set<string>();

      // Iterate every match-event-item block so we get time + extraTime (+6 / +8), comm_pop attributes, and subtitle reason
      const blocks = html.split(/<div[^>]*class="match-event-item/i).slice(1);
      for (const rawBlock of blocks) {
        const clsEnd = rawBlock.indexOf('"');
        const itemCls = clsEnd >= 0 ? rawBlock.slice(0, clsEnd) : '';
        const block = rawBlock;

        if (itemCls.includes('start-end-match')) {
          const text = stripHtmlTags(block.replace(/<svg[\s\S]*?<\/svg>/g, ' '))
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/^\d+\s*-\s*\d+\s*/, '')
            .trim();
          if (text && /بدأت|الشوط|استراحة|انتهت|نهاية/.test(text)) {
            const pKey = `half-${text}`;
            if (!seenEv.has(pKey)) {
              seenEv.add(pKey);
              rawEvents.push({
                minute: 0,
                type: 'half',
                teamSide: 'neutral',
                player: text,
              });
            }
          }
          continue;
        }

        const popM = block.match(/<a[^>]+class="[^"]*comm_pop[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
        if (!popM) continue;
        const tag = popM[0];
        const popInner = popM[1];

        const eventId = tag.match(/event_id="([^"]*)"/i)?.[1] ?? '';
        const eventName = decodeHtmlEntities(tag.match(/event_name="([^"]*)"/i)?.[1] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const statusCode = tag.match(/status="([^"]*)"/i)?.[1] ?? '';
        const playerA = decodeHtmlEntities(tag.match(/player_a="([^"]*)"/i)?.[1] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const playerS = decodeHtmlEntities(tag.match(/player_s="([^"]*)"/i)?.[1] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const playerAImg = upgradeYsPlayerImg(tag.match(/player_a_image="([^"]*)"/i)?.[1]);
        const minAttr = tag.match(/\bmin="([^"]*)"/i)?.[1] ?? '0';
        const teamSide: 'home' | 'away' = tag.includes('team-b') ? 'away' : 'home';

        if (/فرصة ضائعة|في العارضة|القائم|تسلل/.test(eventName)) continue;

        const type = parseYsEventType(eventName, statusCode);
        if (!playerA && type !== 'var_review') continue;

        // Parse minute & extraMinute from <div class="time"> (contains "+6", "+8", etc.)
        const timeDiv = block.match(/<div[^>]*class="time[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '';
        const timeText = stripHtmlTags(timeDiv).replace(/[’']/g, ' ').replace(/\s+/g, ' ').trim();
        const timeParts = timeText.match(/(\d+)(?:\s*\+\s*(\d+))?/);
        const attrParts = minAttr.match(/(\d+)(?:\s*\+\s*(\d+))?/);
        const minute = timeParts ? Number(timeParts[1]) : attrParts ? Number(attrParts[1]) : 0;
        const extraMinute = timeParts?.[2]
          ? Number(timeParts[2])
          : attrParts?.[2]
            ? Number(attrParts[2])
            : undefined;

        const subtitle = stripHtmlTags(
          popInner.match(/<span[^>]*class="[^"]*subtitle[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? ''
        )
          .replace(/\s+/g, ' ')
          .trim();

        const dedupeKey = eventId ? `id-${eventId}` : `${type}-${minute}-${extraMinute ?? 0}-${playerA}-${teamSide}`;
        if (seenEv.has(dedupeKey)) continue;
        seenEv.add(dedupeKey);

        let detail = eventName || undefined;
        if ((type === 'goal' || type === 'penalty') && playerS) {
          detail = `${eventName || 'هدف'} · صناعة: ${playerS}`;
        } else if (type === 'penalty_miss') {
          detail = subtitle && subtitle !== eventName ? `ضربة جزاء ضائعة · ${subtitle}` : 'ضربة جزاء ضائعة';
        } else if (type === 'var_cancel') {
          detail = subtitle && subtitle !== eventName ? `هدف ملغي · ${subtitle}` : 'هدف ملغي';
        } else if (type === 'yellow') {
          detail = subtitle && subtitle !== eventName ? `بطاقة صفراء · ${subtitle}` : 'بطاقة صفراء';
        } else if (type === 'red') {
          detail = subtitle && subtitle !== eventName ? `بطاقة حمراء · ${subtitle}` : 'بطاقة حمراء';
        } else if (type === 'var_review') {
          detail = subtitle || 'مراجعة الفار (VAR)';
        } else if (type === 'sub') {
          detail = 'تبديل';
        }

        // Note: In YS status="8" substitutions, player_s is the incoming sub and player_a is the outgoing starter
        const evPlayer = type === 'sub' ? playerS || playerA || eventName : playerA || eventName;
        const evPlayerOut = type === 'sub' ? (playerS && playerA ? playerA : undefined) : undefined;

        rawEvents.push({
          minute,
          extraMinute,
          type,
          teamSide: type === 'var_review' ? 'neutral' : teamSide,
          player: evPlayer,
          playerOut: evPlayerOut,
          playerPhoto: type === 'sub' ? undefined : playerAImg,
          detail,
        });
      }

      const ysStats = parseYsStatsFromHtml(html);
      const liveMinute = extractLiveMinuteFromYs(statusText, matchStatusIndicator);

      const detail: YsLiveDetail = {
        ysMatchId,
        homeName,
        awayName,
        source: 'yallashoot',
        homeScore,
        awayScore,
        statusText,
        liveMinute,
        matchStatusIndicator,
        events: buildChronologicalMatchTimeline(rawEvents, matchStatusIndicator === 3),
        stats: ysStats,
        updatedAt: new Date().toISOString(),
      };

      ysDetailCache.set(ysMatchId, {data: detail, updatedAtMs: Date.now()});
      return detail;
    } catch {
      return cached?.data ?? null;
    } finally {
      ysDetailInFlight.delete(ysMatchId);
    }
  })();

  ysDetailInFlight.set(ysMatchId, promise);
  return promise;
}

async function resolveYsMatchLive(params: {
  ysMatchId?: string;
  home?: string;
  away?: string;
  statusHint?: string;
  roundHint?: string;
  competitionHint?: string;
  expectedFotmobId?: string;
}): Promise<YsLiveDetail | null> {
  let ysMatchId = params.ysMatchId && /^\d{4,12}$/.test(params.ysMatchId) ? params.ysMatchId : '';
  let matchedSummary: YsMatchSummary | undefined;

  if (!ysMatchId) {
    const schedule = await fetchYsSchedule(false);
    if (params.home && params.away) {
      const candidates = schedule.filter(
        (s) =>
          (teamNamesMatch(s.homeName, params.home!) && teamNamesMatch(s.awayName, params.away!)) ||
          (teamNamesMatch(s.homeName, params.away!) && teamNamesMatch(s.awayName, params.home!))
      );
      matchedSummary = pickBestYsCandidate(candidates, {
        statusHint: params.statusHint,
        roundHint: params.roundHint,
        competitionHint: params.competitionHint,
        expectedFotmobId: params.expectedFotmobId,
      });
      ysMatchId = matchedSummary?.ysMatchId ?? '';
    }
  }

  if (!ysMatchId) return null;
  return fetchYsMatchLive(
    ysMatchId,
    matchedSummary ? {homeName: matchedSummary.homeName, awayName: matchedSummary.awayName} : undefined
  );
}

const EVENT_TYPE_PRIORITY: Record<LiveMatchEvent['type'], number> = {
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

function buildChronologicalMatchTimeline(
  rawEvents: LiveMatchEvent[],
  isFinished: boolean
): LiveMatchEvent[] {
  let hasRawKickoff = false;
  let hasRawHalfTime = false;
  let hasRawSecondHalf = false;
  let hasRawFullTime = false;

  const nonHalf: LiveMatchEvent[] = [];

  for (const ev of rawEvents) {
    if (ev.type === 'half') {
      const label = ev.player || '';
      if (/بدأت|بداية المباراة|الشوط الاول|الشوط الأول/.test(label)) hasRawKickoff = true;
      if (/نهاية الشوط|استراحة/.test(label)) hasRawHalfTime = true;
      if (/الشوط الثاني/.test(label)) hasRawSecondHalf = true;
      if (/انتهت|نهاية المباراة/.test(label)) hasRawFullTime = true;
      continue;
    }
    nonHalf.push(ev);
  }

  // Smart deduplication across FilGoal & secondary feeds
  const deduped: LiveMatchEvent[] = [];
  for (const ev of nonHalf) {
    const existingIdx = deduped.findIndex((other) => {
      if (other.teamSide !== ev.teamSide) return false;
      if (!playersMatch(other.player, ev.player)) return false;
      const sameCategory =
        other.type === ev.type ||
        ((other.type === 'goal' || other.type === 'penalty') &&
          (ev.type === 'goal' || ev.type === 'penalty'));
      if (!sameCategory) return false;
      return Math.abs(other.minute - ev.minute) <= 2;
    });

    if (existingIdx >= 0) {
      const prev = deduped[existingIdx];
      deduped[existingIdx] = {
        ...prev,
        type: prev.type === 'penalty' || ev.type === 'penalty' ? 'penalty' : prev.type,
        minute: Math.min(prev.minute, ev.minute) || prev.minute,
        extraMinute: prev.extraMinute ?? ev.extraMinute,
        playerPhoto: prev.playerPhoto || ev.playerPhoto,
        playerOut: prev.playerOut || ev.playerOut,
        detail:
          (ev.detail?.length ?? 0) > (prev.detail?.length ?? 0) ? ev.detail : prev.detail,
      };
    } else {
      deduped.push(ev);
    }
  }

  const sortAsc = (a: LiveMatchEvent, b: LiveMatchEvent) => {
    const ta = a.minute * 100 + (a.extraMinute ?? 0);
    const tb = b.minute * 100 + (b.extraMinute ?? 0);
    if (ta !== tb) return ta - tb;
    return (EVENT_TYPE_PRIORITY[a.type] ?? 9) - (EVENT_TYPE_PRIORITY[b.type] ?? 9);
  };

  const firstHalf = deduped.filter((e) => e.minute <= 45).sort(sortAsc);
  const secondHalf = deduped.filter((e) => e.minute >= 46 && e.minute <= 90).sort(sortAsc);
  const extraTime = deduped.filter((e) => e.minute > 90).sort(sortAsc);

  const hasExtraTime = extraTime.length > 0;
  const showSecondHalf =
    isFinished || secondHalf.length > 0 || hasExtraTime || hasRawSecondHalf || hasRawFullTime;
  const showHalfTime = showSecondHalf || hasRawHalfTime;
  const showKickoff = isFinished || firstHalf.length > 0 || showHalfTime || hasRawKickoff;
  const showFullTime = isFinished || hasRawFullTime;

  const timeline: LiveMatchEvent[] = [];
  if (showKickoff) {
    timeline.push({
      minute: 0,
      type: 'half',
      teamSide: 'neutral',
      player: 'بداية المباراة',
    });
  }
  timeline.push(...firstHalf);
  if (showHalfTime) {
    timeline.push({
      minute: 45,
      type: 'half',
      teamSide: 'neutral',
      player: 'نهاية الشوط الأول',
    });
  }
  if (showSecondHalf) {
    timeline.push({
      minute: 46,
      type: 'half',
      teamSide: 'neutral',
      player: 'بداية الشوط الثاني',
    });
  }
  timeline.push(...secondHalf);
  if (hasExtraTime) {
    timeline.push({
      minute: 90,
      type: 'half',
      teamSide: 'neutral',
      player: 'نهاية الوقت الأصلي',
    });
    timeline.push({
      minute: 91,
      type: 'half',
      teamSide: 'neutral',
      player: 'الأشواط الإضافية',
    });
    timeline.push(...extraTime);
  }
  if (showFullTime) {
    timeline.push({
      minute: hasExtraTime ? 120 : 90,
      type: 'half',
      teamSide: 'neutral',
      player: 'نهاية المباراة',
    });
  }

  return timeline;
}

interface YsLineupResult {
  status: 'official' | 'expected';
  homeFormation?: string;
  awayFormation?: string;
  homePlayers: LiveLineupPlayer[];
  awayPlayers: LiveLineupPlayer[];
  homeBench: LiveLineupPlayer[];
  awayBench: LiveLineupPlayer[];
}

const ysLineupCache = new Map<string, {data: YsLineupResult | null; updatedAtMs: number}>();

function applyFormationLineIndices(players: LiveLineupPlayer[], formation?: string): LiveLineupPlayer[] {
  if (!formation || players.length < 11) return players;
  const alreadyHasLines = players.filter((p) => typeof p.lineIndex === 'number').length >= 9;
  if (alreadyHasLines) return players;
  const parts = formation
    .trim()
    .split(/[-–—\s]+/)
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0);
  const sum = parts.reduce((acc, n) => acc + n, 0);
  if (parts.length < 2 || sum !== players.length - 1) return players;

  const gk = {...players[0], lineIndex: 0, position: players[0].position || 'GK'};
  const out: LiveLineupPlayer[] = [gk];
  let cursor = 1;
  parts.forEach((count, idx) => {
    const lineIdx = idx + 1;
    const defaultPos =
      idx === 0 ? 'DEF' : idx === parts.length - 1 ? 'FWD' : parts.length >= 4 && idx === 1 ? 'CDM' : 'MID';
    for (let k = 0; k < count && cursor < players.length; k++) {
      out.push({
        ...players[cursor],
        lineIndex: lineIdx,
        position: defaultPos,
      });
      cursor++;
    }
  });
  return out;
}

async function fetchYsMatchLineup(
  ysMatchId: string,
  fgHomeName: string,
  fgAwayName: string
): Promise<YsLineupResult | null> {
  if (!ysMatchId) return null;
  const cached = ysLineupCache.get(ysMatchId);
  if (cached && Date.now() - cached.updatedAtMs < 2 * 60 * 1000) {
    return cached.data;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let rawJson: any = null;
    try {
      const res = await fetch(
        `https://www.ysscores.com/ar/match_lineup?match_code=${encodeURIComponent(ysMatchId)}`,
        {
          signal: controller.signal,
          headers: {
            ...FETCH_HEADERS,
            'X-Requested-With': 'XMLHttpRequest',
            Accept: 'application/json, text/plain, */*',
          },
        }
      );
      if (!res.ok) return null;
      const text = await res.text();
      if (!text || text.trim() === '{}' || text.trim() === '[]') {
        ysLineupCache.set(ysMatchId, {data: null, updatedAtMs: Date.now()});
        return null;
      }
      rawJson = JSON.parse(text);
    } finally {
      clearTimeout(timer);
    }

    const lineupObj = rawJson?.lineup;
    const subsObj = rawJson?.substitutions;
    const info = rawJson?.info;
    if (!lineupObj || typeof lineupObj !== 'object') {
      ysLineupCache.set(ysMatchId, {data: null, updatedAtMs: Date.now()});
      return null;
    }

    const extractTeamPlayers = (teamBucketObj: any): {teamTitle: string; players: LiveLineupPlayer[]} => {
      if (!teamBucketObj || typeof teamBucketObj !== 'object') return {teamTitle: '', players: []};
      let teamTitle = '';
      const players: LiveLineupPlayer[] = [];
      const order: Array<{bucket: string; defaultPos: string; lineIndex: number}> = [
        {bucket: 'G', defaultPos: 'GK', lineIndex: 0},
        {bucket: 'D', defaultPos: 'DEF', lineIndex: 1},
        {bucket: 'M', defaultPos: 'CDM', lineIndex: 2},
        {bucket: 'F', defaultPos: 'AM', lineIndex: 3},
        {bucket: 'S', defaultPos: 'FWD', lineIndex: 4},
      ];

      for (const {bucket, defaultPos, lineIndex} of order) {
        const group = teamBucketObj[bucket];
        if (!group || typeof group !== 'object') continue;
        for (const item of Object.values(group) as any[]) {
          const p = item?.player ?? item;
          const name = String(p?.title || p?.name || '').trim();
          if (!name) continue;
          if (!teamTitle && p?.team?.title) teamTitle = String(p.team.title).trim();
          const rawImg = typeof p?.image === 'string' ? p.image : undefined;
          const photoUrl = rawImg
            ? rawImg.replace('/player/64/', '/player/150/').replace('/player/48/', '/player/150/')
            : undefined;
          const rawRate = Number(item?.rating ?? p?.rating ?? item?.rate ?? p?.rate);
          const rating =
            Number.isFinite(rawRate) && rawRate > 0 ? Number(rawRate.toFixed(1)) : undefined;
          players.push({
            name,
            position: defaultPos,
            lineIndex,
            number: Number(p?.player_number) || undefined,
            photoUrl: photoUrl && /^https?:\/\//i.test(photoUrl) ? photoUrl : undefined,
            rating,
          });
        }
      }
      return {teamTitle, players: players.slice(0, 11)};
    };

    const extractTeamBench = (teamSubsObj: any): LiveLineupPlayer[] => {
      const subArr = Array.isArray(teamSubsObj?.sub) ? teamSubsObj.sub : [];
      const out: LiveLineupPlayer[] = [];
      for (const item of subArr) {
        const p = item?.player ?? item;
        const name = String(p?.title || p?.name || '').trim();
        if (!name) continue;
        const rawImg = typeof p?.image === 'string' ? p.image : undefined;
        const photoUrl = rawImg
          ? rawImg.replace('/player/64/', '/player/150/').replace('/player/48/', '/player/150/')
          : undefined;
        const rawRate = Number(item?.rating ?? p?.rating);
        const rating =
          Number.isFinite(rawRate) && rawRate > 0 ? Number(rawRate.toFixed(1)) : undefined;
        const subMin = Number(item?.substitute_time);
        const subPlus = Number(item?.substitute_plus);
        const replacedRaw =
          typeof item?.player_lineup === 'string'
            ? item.player_lineup.trim()
            : typeof item?.player_lineup?.title === 'string'
              ? item.player_lineup.title.trim()
              : '';
        out.push({
          name,
          position: String(p?.position || '').trim() || undefined,
          number: Number(p?.player_number) || undefined,
          photoUrl: photoUrl && /^https?:\/\//i.test(photoUrl) ? photoUrl : undefined,
          rating,
          subInMinute: Number.isFinite(subMin) && subMin > 0 ? subMin : undefined,
          subInExtraMinute: Number.isFinite(subPlus) && subPlus > 0 ? subPlus : undefined,
          replacedPlayer: replacedRaw || undefined,
        });
      }
      return out;
    };

    const homeTid = info?.home_team ? String(info.home_team) : '';
    const awayTid = info?.away_team ? String(info.away_team) : '';
    const teamKeys = Object.keys(lineupObj);
    const keyA = homeTid && lineupObj[homeTid] ? homeTid : teamKeys[0];
    const keyB = awayTid && lineupObj[awayTid] ? awayTid : teamKeys.find((k) => k !== keyA);

    const parsedA = keyA ? extractTeamPlayers(lineupObj[keyA]) : {teamTitle: '', players: []};
    const parsedB = keyB ? extractTeamPlayers(lineupObj[keyB]) : {teamTitle: '', players: []};
    const benchA = keyA && subsObj?.[keyA] ? extractTeamBench(subsObj[keyA]) : [];
    const benchB = keyB && subsObj?.[keyB] ? extractTeamBench(subsObj[keyB]) : [];

    if (parsedA.players.length < 8 && parsedB.players.length < 8) {
      ysLineupCache.set(ysMatchId, {data: null, updatedAtMs: Date.now()});
      return null;
    }

    // Align parsed teams with FilGoal home/away order
    const aMatchesHome = parsedA.teamTitle && teamNamesMatch(parsedA.teamTitle, fgHomeName);
    const aMatchesAway = parsedA.teamTitle && teamNamesMatch(parsedA.teamTitle, fgAwayName);
    const swapped = Boolean(aMatchesAway && !aMatchesHome);

    const homePlayers = swapped ? parsedB.players : parsedA.players;
    const awayPlayers = swapped ? parsedA.players : parsedB.players;
    const homeBench = swapped ? benchB : benchA;
    const awayBench = swapped ? benchA : benchB;

    const rawHomeFmt = typeof info?.home_formation === 'string' ? info.home_formation.trim() : '';
    const rawAwayFmt = typeof info?.away_formation === 'string' ? info.away_formation.trim() : '';
    const homeFormation = (swapped ? rawAwayFmt : rawHomeFmt) || undefined;
    const awayFormation = (swapped ? rawHomeFmt : rawAwayFmt) || undefined;

    const status: 'official' | 'expected' =
      Number(info?.type_formation) === 2 && Number(info?.match_status ?? 0) === 0
        ? 'expected'
        : 'official';

    const result: YsLineupResult = {
      status,
      homeFormation,
      awayFormation,
      homePlayers,
      awayPlayers,
      homeBench,
      awayBench,
    };
    ysLineupCache.set(ysMatchId, {data: result, updatedAtMs: Date.now()});
    return result;
  } catch {
    return null;
  }
}

const highlightVideoCache = new Map<
  string,
  {video: LiveHighlightVideo | null; updatedAtMs: number}
>();
const highlightVideoInFlight = new Map<string, Promise<LiveHighlightVideo | null>>();
let ahlyFilgoalVideosCache: {links: Array<{id: string; slug: string}>; updatedAtMs: number} | null = null;

const TEAM_BILINGUAL_ALIASES: Array<{ar: RegExp; en: RegExp; enName: string}> = [
  {ar: /اهلي|الأهلي/, en: /\bahly\b|\bahli\b/i, enName: 'Al Ahly'},
  {ar: /رجاء/, en: /\braja\b/i, enName: 'Raja'},
  {ar: /اغوستو|اجوستو|أغسطس|اغسطس/, en: /\bagosto\b|\bprimeiro\b/i, enName: '1 Agosto'},
  {ar: /اسكو|كارا/, en: /\basko\b|\bkara\b/i, enName: 'ASKO Kara'},
  {ar: /اتحاد/, en: /\bittihad\b/i, enName: 'Al Ittihad'},
  {ar: /سيراميكا|كليوباترا/, en: /\bceramica\b|\bcleopatra\b/i, enName: 'Ceramica Cleopatra'},
  {ar: /بترول|اسيوط/, en: /\bpetrol\b|\basyut\b/i, enName: 'Petrol Asyut'},
  {ar: /محلة|غزل/, en: /\bmahalla\b|\bghazl\b/i, enName: 'Ghazl El Mahalla'},
  {ar: /بيراميدز/, en: /\bpyramids\b/i, enName: 'Pyramids'},
  {ar: /زمالك/, en: /\bzamalek\b/i, enName: 'Zamalek'},
  {ar: /بتروجت|بتروجيت/, en: /\bpetrojet\b/i, enName: 'Petrojet'},
  {ar: /جونة/, en: /\bgouna\b/i, enName: 'El Gouna'},
  {ar: /انبي|إنبي/, en: /\benppi\b/i, enName: 'ENPPI'},
  {ar: /مصري/, en: /\bmasry\b/i, enName: 'Al Masry'},
  {ar: /مقاولون/, en: /\bmokawloon\b/i, enName: 'El Mokawloon'},
  {ar: /اسماعيلي/, en: /\bismaily\b/i, enName: 'Ismaily'},
  {ar: /سموحة/, en: /\bsmouha\b/i, enName: 'Smouha'},
  {ar: /طلائع|جيش/, en: /\btalaea\b|\bgaish\b/i, enName: 'Talaea El Gaish'},
  {ar: /مودرن|فيوتشر/, en: /\bmodern\b|\bfuture\b/i, enName: 'Modern Sport'},
  {ar: /قناه|قناة/, en: /\bqanah\b/i, enName: 'El Qanah'},
  {ar: /كيتارا/, en: /\bkitara\b/i, enName: 'Kitara'},
  {ar: /سكة/, en: /\bsekka\b/i, enName: 'El Sekka El Hadid'},
  {ar: /ابو قير|أبو قير/, en: /\babo\s*qir\b|\babu\s*qir\b/i, enName: 'Abo Qir'},
  {ar: /\bزد\b|زد/, en: /\bzed\b/i, enName: 'ZED'},
  {ar: /وادي دجلة|دجلة/, en: /\bdegla\b/i, enName: 'Wadi Degla'},
  {ar: /حرس الحدود|حرس/, en: /\bharas\b/i, enName: 'Haras El Hodoud'},
  {ar: /فاركو/, en: /\bpharco\b/i, enName: 'Pharco'},
  {ar: /مقاصة/, en: /\bmakkasa\b|\bmaqassa\b/i, enName: 'Misr El Makkasa'},
  {ar: /برشلونة/, en: /\bbarcelona\b/i, enName: 'Barcelona'},
  {ar: /وداد/, en: /\bwydad\b/i, enName: 'Wydad'},
  {ar: /ترجي/, en: /\besperance\b/i, enName: 'Esperance'},
  {ar: /صن داونز/, en: /\bsundowns\b/i, enName: 'Sundowns'},
  {ar: /هلال/, en: /\bhilal\b/i, enName: 'Al Hilal'},
  {ar: /بركان/, en: /\bberkane\b/i, enName: 'RS Berkane'},
  {ar: /سيمبا/, en: /\bsimba\b/i, enName: 'Simba'},
  {ar: /ميامي/, en: /\bmiami\b/i, enName: 'Inter Miami'},
  {ar: /بالميراس/, en: /\bpalmeiras\b/i, enName: 'Palmeiras'},
  {ar: /بورتو/, en: /\bporto\b/i, enName: 'Porto'},
  {ar: /باتشوكا/, en: /\bpachuca\b/i, enName: 'Pachuca'},
  {ar: /ريال مدريد/, en: /\breal\s*madrid\b/i, enName: 'Real Madrid'},
];

function englishTeamHint(teamRaw: string): string {
  const norm = normMatchTeamName(teamRaw);
  for (const a of TEAM_BILINGUAL_ALIASES) {
    if (a.ar.test(norm)) return a.enName;
  }
  return '';
}

function textContainsTeamName(haystackRaw: string, teamRaw: string): boolean {
  const hay = normMatchTeamName(haystackRaw);
  const team = normMatchTeamName(teamRaw);
  if (!hay || !team) return false;
  if (team.includes('بنك')) {
    return hay.includes('بنك') || /\bbank\s*al\s*ahly\b|\bnational\s*bank\b/i.test(haystackRaw);
  }
  if (team.includes('اهلي')) {
    return hay.includes('اهلي') || /\bahly\b|\bahli\b/i.test(haystackRaw);
  }

  for (const alias of TEAM_BILINGUAL_ALIASES) {
    if (alias.ar.test(team)) {
      if (alias.en.test(haystackRaw)) return true;
    }
  }

  const stripAl = (x: string) => x.replace(/\bال/g, '').replace(/غ/g, 'ج');
  const tokens = stripAl(team)
    .split(' ')
    .filter(
      (t) =>
        t.length >= 3 &&
        ![
          'السعودي',
          'القطري',
          'التونسي',
          'المغربي',
          'الجزائري',
          'السكندري',
          'الرياضي',
          'البيضاوي',
          'الشرقية',
          'السويس',
        ].includes(t)
    );
  const hayStripped = stripAl(hay);
  return tokens.some((tok) => hayStripped.includes(tok));
}

function isOfficialHighlightChannel(channelRaw: string): boolean {
  const ch = channelRaw.trim().toLowerCase();
  if (!ch) return false;
  return /^(kora\s*plus|كورة\s*بلس|koraplus|on\s*sport|ontime\s*sports?|أون\s*سبورت|اون\s*سبورت|أون\s*تايم|اون\s*تايم|bein\s*sports?|بين\s*سبورت|caf(\s*tv)?|confederation\s*of\s*african\s*football|fifa(\+|tv|\s*official)?|al\s*ahly(\s*sc)?|قناة\s*الأهلي|النادي\s*الأهلي|filgoal|في\s*الجول)(\s|$|-|\|)/i.test(
    ch
  );
}

async function getOfficialEmbedYoutubeInfo(videoId: string): Promise<{
  ok: boolean;
  authorName: string;
  title: string;
} | null> {
  try {
    const [oembedStr, embedHtml] = await Promise.all([
      fetchTextSafe(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
        5000
      ),
      fetchTextSafe(`https://www.youtube.com/embed/${videoId}`, 5000),
    ]);
    if (!oembedStr || !embedHtml) return null;
    if (/"playableInEmbed"\s*:\s*false|UNPLAYABLE|Video unavailable/i.test(embedHtml)) {
      return null;
    }
    const oembed = JSON.parse(oembedStr) as {author_name?: string; title?: string};
    const authorName = String(oembed.author_name || '').trim();
    if (!isOfficialHighlightChannel(authorName)) {
      return null;
    }
    return {
      ok: true,
      authorName,
      title: String(oembed.title || '').trim(),
    };
  } catch {
    return null;
  }
}

async function extractYoutubeFromFilgoalVideoPage(videoPageId: string): Promise<{
  videoId: string;
  title?: string;
} | null> {
  const html = await fetchTextSafe(`https://www.filgoal.com/videos/${videoPageId}/`, 6000);
  if (!html) return null;
  const ytMatch = html.match(/(?:youtube\.com\/(?:embed|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  if (!ytMatch) return null;
  const titleMatch = stripHtmlTags(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? '');
  return {videoId: ytMatch[1], title: titleMatch || undefined};
}

async function getAhlyFilgoalVideoLinks(): Promise<Array<{id: string; slug: string}>> {
  if (ahlyFilgoalVideosCache && Date.now() - ahlyFilgoalVideosCache.updatedAtMs < 5 * 60 * 1000) {
    return ahlyFilgoalVideosCache.links;
  }
  const html = await fetchTextSafe('https://www.filgoal.com/teams/1/videos', 7000);
  const seen = new Set<string>();
  const links: Array<{id: string; slug: string}> = [];
  if (html) {
    for (const m of html.matchAll(/href="\/videos\/(\d+)\/([^"]*)"/gi)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      let decodedSlug = m[2];
      try {
        decodedSlug = decodeURIComponent(m[2]);
      } catch {
        // ignore malformed escapes
      }
      links.push({id: m[1], slug: decodedSlug.replace(/-/g, ' ')});
    }
  }
  ahlyFilgoalVideosCache = {links, updatedAtMs: Date.now()};
  return links;
}

async function resolveMatchHighlightVideo(params: {
  filgoalId: string;
  matchHtml: string;
  homeName: string;
  awayName: string;
  homeScore?: number;
  awayScore?: number;
}): Promise<LiveHighlightVideo | null> {
  const cacheKey = params.filgoalId || `${params.homeName}-${params.awayName}`;
  const cached = highlightVideoCache.get(cacheKey);
  if (cached) {
    const ttl = cached.video ? 30 * 60 * 1000 : 3 * 60 * 1000;
    if (Date.now() - cached.updatedAtMs < ttl) return cached.video;
  }

  const inflight = highlightVideoInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<LiveHighlightVideo | null> => {
    try {
      const candidateFilgoalVideos: Array<{id: string; slug: string; score: number}> = [];
      const seenFg = new Set<string>();

      const scoreFgSlug = (slug: string, fromMatchPage: boolean): number => {
        if (/تصريحات|مؤتمر|تدريب|استعداد/.test(slug)) return -1;
        let sc = fromMatchPage ? 30 : 10;
        if (/ملخص/.test(slug)) sc += 50;
        else if (/أهداف.*(فوز|تعادل|خسارة|مباراة)/.test(slug)) sc += 40;
        else if (/هدف-الأهلي|هدف\s/.test(slug)) sc += 5;
        return sc;
      };

      // 1. FilGoal video links embedded on the match page itself (must still come from an official channel)
      for (const m of params.matchHtml.matchAll(/href="\/videos\/(\d+)\/([^"]*)"/gi)) {
        if (seenFg.has(m[1])) continue;
        seenFg.add(m[1]);
        let slug = m[2];
        try {
          slug = decodeURIComponent(m[2]);
        } catch {
          // ignore
        }
        const cleanSlug = slug.replace(/-/g, ' ');
        const sc = scoreFgSlug(cleanSlug, true);
        if (sc > 0) candidateFilgoalVideos.push({id: m[1], slug: cleanSlug, score: sc});
      }

      // 2. FilGoal Al Ahly videos feed matching both teams
      const teamVideos = await getAhlyFilgoalVideoLinks();
      for (const item of teamVideos) {
        if (seenFg.has(item.id)) continue;
        if (
          textContainsTeamName(item.slug, params.homeName) &&
          textContainsTeamName(item.slug, params.awayName)
        ) {
          const sc = scoreFgSlug(item.slug, false);
          if (sc >= 30) {
            seenFg.add(item.id);
            candidateFilgoalVideos.push({id: item.id, slug: item.slug, score: sc});
          }
        }
      }

      candidateFilgoalVideos.sort((a, b) => b.score - a.score);
      for (const cand of candidateFilgoalVideos.filter((c) => c.score >= 45).slice(0, 2)) {
        const extracted = await extractYoutubeFromFilgoalVideoPage(cand.id);
        if (!extracted) continue;
        const officialInfo = await getOfficialEmbedYoutubeInfo(extracted.videoId);
        if (officialInfo) {
          const result: LiveHighlightVideo = {
            videoId: extracted.videoId,
            title: extracted.title || officialInfo.title || cand.slug,
            embedUrl: `https://www.youtube.com/embed/${extracted.videoId}?rel=0&playsinline=1&modestbranding=1`,
            thumbnailUrl: `https://i.ytimg.com/vi/${extracted.videoId}/hqdefault.jpg`,
            sourceLabel: `ملخص رسمي · ${officialInfo.authorName}`,
          };
          highlightVideoCache.set(cacheKey, {video: result, updatedAtMs: Date.now()});
          return result;
        }
      }

      // 3. Official Broadcasters ONLY YouTube search (Kora Plus, ON Sport, beIN SPORTS, CAF TV, FIFA, Al Ahly, FilGoal)
      const scoreToken =
        params.homeScore !== undefined && params.awayScore !== undefined
          ? `${params.homeScore}-${params.awayScore}`
          : '';
      const homeEn = englishTeamHint(params.homeName);
      const awayEn = englishTeamHint(params.awayName);
      const searchQueries = [
        `ملخص مباراة ${params.homeName} ${params.awayName} ${scoreToken}`.trim(),
        homeEn && awayEn
          ? `${homeEn} ${awayEn} highlights CAF TV beIN SPORTS`
          : `ملخص مباراة ${params.homeName} ${params.awayName} كورة بلس أون سبورت`,
      ];

      const ytCandidates: Array<{videoId: string; title: string; channel: string; score: number}> = [];
      const seenYt = new Set<string>();

      for (const q of searchQueries) {
        const ytHtml = await fetchTextSafe(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
          8000
        );
        if (!ytHtml) continue;

        const dataMatch = ytHtml.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
        const searchSource = dataMatch ? dataMatch[1] : ytHtml;
        const rendererRegex =
          /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]{0,1800}?"title":\{"runs":\[\{"text":"([^"]+)"[\s\S]{0,1800}?"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"([^"]+)"/g;

        for (const m of searchSource.matchAll(rendererRegex)) {
          const videoId = m[1];
          if (seenYt.has(videoId)) continue;
          const rawTitle = m[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();
          const channelName = m[3].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();

          // STRICTLY enforce official broadcasters only
          if (!isOfficialHighlightChannel(channelName)) continue;

          if (
            /shorts|بيس|فيفا|ea fc|\bpes\b|\bfifa\b.*gameplay|رد فعل|بث مباشر|توقعات|قبل المباراة|مؤتمر|تصريحات|استوديو تحليلي/i.test(
              rawTitle
            )
          ) {
            continue;
          }
          if (
            !textContainsTeamName(rawTitle, params.homeName) ||
            !textContainsTeamName(rawTitle, params.awayName)
          ) {
            continue;
          }

          let sc = 20;
          if (/ملخص|highlights|zusammenfassung/i.test(rawTitle)) sc += 50;
          else if (/أهداف|اهداف|goals/i.test(rawTitle)) sc += 25;
          if (/مباراة|match/i.test(rawTitle)) sc += 10;
          if (
            params.homeScore !== undefined &&
            params.awayScore !== undefined &&
            (rawTitle.includes(`${params.homeScore}-${params.awayScore}`) ||
              rawTitle.includes(`${params.homeScore} - ${params.awayScore}`) ||
              rawTitle.includes(`${params.homeScore}:${params.awayScore}`) ||
              rawTitle.includes(`${params.awayScore}-${params.homeScore}`) ||
              rawTitle.includes(`${params.awayScore} - ${params.homeScore}`) ||
              rawTitle.includes(`${params.awayScore}:${params.homeScore}`))
          ) {
            sc += 35;
          }
          if (/kora\s*plus|كورة\s*بلس|on\s*sport|bein\s*sports?|caf/i.test(channelName)) {
            sc += 20;
          }
          if (sc >= 45) {
            seenYt.add(videoId);
            ytCandidates.push({videoId, title: rawTitle, channel: channelName, score: sc});
          }
        }
        // Stop early if we already found a strong full-recap from an official broadcaster
        if (ytCandidates.some((c) => c.score >= 100)) break;
      }

      ytCandidates.sort((a, b) => b.score - a.score);
      for (const cand of ytCandidates.slice(0, 4)) {
        const officialInfo = await getOfficialEmbedYoutubeInfo(cand.videoId);
        if (officialInfo) {
          const result: LiveHighlightVideo = {
            videoId: cand.videoId,
            title: cand.title || officialInfo.title,
            embedUrl: `https://www.youtube.com/embed/${cand.videoId}?rel=0&playsinline=1&modestbranding=1`,
            thumbnailUrl: `https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`,
            sourceLabel: `ملخص رسمي · ${officialInfo.authorName}`,
          };
          highlightVideoCache.set(cacheKey, {video: result, updatedAtMs: Date.now()});
          return result;
        }
      }

      // 4. Fallback to any FilGoal video matched on the page if it also passes official broadcaster verification
      for (const cand of candidateFilgoalVideos.slice(0, 2)) {
        const extracted = await extractYoutubeFromFilgoalVideoPage(cand.id);
        if (!extracted) continue;
        const officialInfo = await getOfficialEmbedYoutubeInfo(extracted.videoId);
        if (officialInfo) {
          const result: LiveHighlightVideo = {
            videoId: extracted.videoId,
            title: extracted.title || officialInfo.title || cand.slug,
            embedUrl: `https://www.youtube.com/embed/${extracted.videoId}?rel=0&playsinline=1&modestbranding=1`,
            thumbnailUrl: `https://i.ytimg.com/vi/${extracted.videoId}/hqdefault.jpg`,
            sourceLabel: `أبرز اللقطات · ${officialInfo.authorName}`,
          };
          highlightVideoCache.set(cacheKey, {video: result, updatedAtMs: Date.now()});
          return result;
        }
      }

      highlightVideoCache.set(cacheKey, {video: null, updatedAtMs: Date.now()});
      return null;
    } catch {
      return null;
    } finally {
      highlightVideoInFlight.delete(cacheKey);
    }
  })();

  highlightVideoInFlight.set(cacheKey, task);
  return task;
}

const matchVideosCache = new Map<
  string,
  {videos: LiveHighlightVideo[]; updatedAtMs: number}
>();
const matchVideosInFlight = new Map<string, Promise<LiveHighlightVideo[]>>();

function isDomesticCompetition(compRaw: string): boolean {
  const c = compRaw.trim();
  if (!c) return true;
  if (/أبطال|افريقيا|أفريقيا|كونفدرالية|الكونفدرالية|كأس العالم|إنتركونتيننتال|انتركونتيننتال|سوبر أفريقي|سوبر افريقي|CAF|FIFA/i.test(c)) {
    return false;
  }
  return /الدوري المصري|الدوري|كأس مصر|عاصمة مصر|الرابطة|السوبر المصري|مصر/i.test(c);
}

async function verifyOfficialYoutubeVideo(videoId: string): Promise<{
  authorName: string;
  title: string;
  embeddable: boolean;
} | null> {
  try {
    const [oembedStr, embedHtml] = await Promise.all([
      fetchTextSafe(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
        5000
      ),
      fetchTextSafe(`https://www.youtube.com/embed/${videoId}`, 5000),
    ]);
    if (!oembedStr) return null;
    const oembed = JSON.parse(oembedStr) as {author_name?: string; title?: string};
    const authorName = String(oembed.author_name || '').trim();
    if (!isOfficialHighlightChannel(authorName)) return null;
    const unavailable =
      !embedHtml ||
      /UNPLAYABLE|Video unavailable/i.test(embedHtml);
    if (unavailable) return null;
    const embeddable = !/"playableInEmbed"\s*:\s*false/i.test(embedHtml);
    return {
      authorName,
      title: String(oembed.title || '').trim(),
      embeddable,
    };
  } catch {
    return null;
  }
}

async function resolveMatchVideos(params: {
  filgoalId: string;
  competition: string;
  homeName: string;
  awayName: string;
  homeScore?: number;
  awayScore?: number;
  isFinished: boolean;
  isLive: boolean;
  highlightVideo?: LiveHighlightVideo | null;
}): Promise<LiveHighlightVideo[]> {
  const modeKey = params.isLive ? 'live' : params.isFinished ? 'fin' : 'up';
  const cacheKey = `${params.filgoalId || `${params.homeName}-${params.awayName}`}:${modeKey}`;
  const cached = matchVideosCache.get(cacheKey);
  if (cached) {
    const ttl = params.isLive
      ? 2 * 60 * 1000
      : cached.videos.length > 0
        ? params.isFinished
          ? 30 * 60 * 1000
          : 10 * 60 * 1000
        : 3 * 60 * 1000;
    if (Date.now() - cached.updatedAtMs < ttl) {
      if (
        params.highlightVideo &&
        !cached.videos.some((v) => v.videoId === params.highlightVideo!.videoId)
      ) {
        return [
          {
            ...params.highlightVideo,
            watchUrl:
              params.highlightVideo.watchUrl ||
              `https://www.youtube.com/watch?v=${params.highlightVideo.videoId}`,
            category: params.highlightVideo.category || 'highlight',
            embeddable: params.highlightVideo.embeddable ?? true,
          },
          ...cached.videos,
        ].slice(0, 6);
      }
      return cached.videos;
    }
  }

  const inflight = matchVideosInFlight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<LiveHighlightVideo[]> => {
    const results: LiveHighlightVideo[] = [];
    const seenIds = new Set<string>();

    if (params.highlightVideo?.videoId) {
      seenIds.add(params.highlightVideo.videoId);
      results.push({
        ...params.highlightVideo,
        watchUrl:
          params.highlightVideo.watchUrl ||
          `https://www.youtube.com/watch?v=${params.highlightVideo.videoId}`,
        category: params.highlightVideo.category || 'highlight',
        embeddable: params.highlightVideo.embeddable ?? true,
      });
    }

    try {
      const domestic = isDomesticCompetition(params.competition);
      const homeEn = englishTeamHint(params.homeName);
      const awayEn = englishTeamHint(params.awayName);
      const scoreToken =
        params.isFinished && params.homeScore !== undefined && params.awayScore !== undefined
          ? `${params.homeScore}-${params.awayScore}`
          : '';

      const searchQueries: string[] = domestic
        ? params.isFinished
          ? [
              `كورة بلس ملخص وأهداف ${params.homeName} ${params.awayName}`,
              `كورة بلس مباراة ${params.homeName} ${params.awayName} كاملة`,
              `كورة بلس ${params.homeName} ${params.awayName} ${scoreToken}`.trim(),
              `${params.homeName} ${params.awayName} أون سبورت`,
            ]
          : [
              `بث مباشر ${params.homeName} ${params.awayName} كورة بلس`,
              `كورة بلس ${params.homeName} ${params.awayName}`,
              `${params.homeName} ${params.awayName} أون سبورت`,
            ]
        : params.isFinished
          ? [
              homeEn && awayEn
                ? `beIN SPORTS ${homeEn} ${awayEn} highlights`
                : `بين سبورت ${params.homeName} ${params.awayName}`,
              homeEn && awayEn
                ? `CAF TV ${homeEn} ${awayEn}`
                : `${params.homeName} ${params.awayName} ملخص`,
            ]
          : [
              homeEn && awayEn
                ? `beIN SPORTS ${homeEn} ${awayEn} live`
                : `بث مباشر ${params.homeName} ${params.awayName} بين سبورت`,
              homeEn && awayEn
                ? `CAF TV ${homeEn} ${awayEn}`
                : `بين سبورت ${params.homeName} ${params.awayName}`,
            ];

      const candidates: Array<{
        videoId: string;
        title: string;
        channel: string;
        category: 'highlight' | 'live' | 'full_match' | 'official';
        score: number;
      }> = [];
      const seenCand = new Set<string>(seenIds);

      for (const q of searchQueries) {
        const ytHtml = await fetchTextSafe(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
          8000
        );
        if (!ytHtml) continue;

        const dataMatch = ytHtml.match(/var\s+ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
        const searchSource = dataMatch ? dataMatch[1] : ytHtml;
        const rendererRegex =
          /"videoRenderer":\{"videoId":"([A-Za-z0-9_-]{11})"[\s\S]{0,1800}?"title":\{"runs":\[\{"text":"([^"]+)"[\s\S]{0,1800}?"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"([^"]+)"/g;

        for (const m of searchSource.matchAll(rendererRegex)) {
          const videoId = m[1];
          if (seenCand.has(videoId)) continue;
          const rawTitle = m[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();
          const channelName = m[3].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();

          if (!isOfficialHighlightChannel(channelName)) continue;

          if (/shorts|بيس|ea fc|\bpes\b|\bfifa\b.*gameplay|رد فعل|توقعات|قبل المباراة|مؤتمر صحفي|تصريحات/i.test(rawTitle)) {
            continue;
          }
          const isLiveTitle = /بث مباشر|مباشر|live\s*stream|\blive\b/i.test(rawTitle);
          if (params.isFinished && isLiveTitle) continue;

          if (
            !textContainsTeamName(rawTitle, params.homeName) ||
            !textContainsTeamName(rawTitle, params.awayName)
          ) {
            continue;
          }

          let category: 'highlight' | 'live' | 'full_match' | 'official' = 'official';
          let sc = 25;
          if (isLiveTitle && !params.isFinished) {
            category = 'live';
            sc += 70;
          } else if (/المباراة كاملة|مباراة كاملة|full\s*match|البث الكامل|مباراة\s.*كاملة/i.test(rawTitle)) {
            category = 'full_match';
            sc += 65;
          } else if (/ملخص|highlights|أهداف|اهداف|goals/i.test(rawTitle)) {
            category = 'highlight';
            sc += 55;
          }

          if (domestic && /kora\s*plus|كورة\s*بلس|on\s*sport|ontime/i.test(channelName)) {
            sc += 25;
          }
          if (!domestic && /bein\s*sports?|بين\s*سبورت|caf/i.test(channelName)) {
            sc += 25;
          }
          if (
            params.isFinished &&
            params.homeScore !== undefined &&
            params.awayScore !== undefined &&
            (rawTitle.includes(`${params.homeScore}-${params.awayScore}`) ||
              rawTitle.includes(`${params.homeScore} - ${params.awayScore}`) ||
              rawTitle.includes(`${params.homeScore}:${params.awayScore}`) ||
              rawTitle.includes(`${params.awayScore}-${params.homeScore}`) ||
              rawTitle.includes(`${params.awayScore} - ${params.homeScore}`) ||
              rawTitle.includes(`${params.awayScore}:${params.homeScore}`))
          ) {
            sc += 25;
          }

          seenCand.add(videoId);
          candidates.push({videoId, title: rawTitle, channel: channelName, category, score: sc});
        }
        if (candidates.length >= 8) break;
      }

      candidates.sort((a, b) => b.score - a.score);
      const maxExtra = Math.max(0, 6 - results.length);
      let added = 0;

      for (const cand of candidates.slice(0, 7)) {
        if (added >= maxExtra) break;
        const verified = await verifyOfficialYoutubeVideo(cand.videoId);
        if (!verified) continue;
        seenIds.add(cand.videoId);
        const catLabel =
          cand.category === 'live'
            ? 'بث مباشر رسمي'
            : cand.category === 'full_match'
              ? 'المباراة كاملة'
              : cand.category === 'highlight'
                ? 'ملخص وأهداف'
                : 'فيديو رسمي';
        results.push({
          videoId: cand.videoId,
          title: cand.title || verified.title,
          embedUrl: `https://www.youtube.com/embed/${cand.videoId}?rel=0&playsinline=1&modestbranding=1`,
          watchUrl: `https://www.youtube.com/watch?v=${cand.videoId}`,
          thumbnailUrl: `https://i.ytimg.com/vi/${cand.videoId}/hqdefault.jpg`,
          sourceLabel: `${catLabel} · ${verified.authorName}`,
          channelName: verified.authorName,
          category: cand.category,
          embeddable: verified.embeddable,
        });
        added++;
      }

      matchVideosCache.set(cacheKey, {videos: results, updatedAtMs: Date.now()});
      return results;
    } catch {
      return results;
    } finally {
      matchVideosInFlight.delete(cacheKey);
    }
  })();

  matchVideosInFlight.set(cacheKey, task);
  return task;
}

interface FotmobFixtureSummary {
  id: number;
  homeName: string;
  awayName: string;
  pageUrl: string;
  finished: boolean;
  started?: boolean;
  utcTime?: string;
}

const FOTMOB_TEAM_AR_MAP: Array<{pattern: RegExp; ar: string; isAhly?: boolean}> = [
  {pattern: /^al ahly/i, ar: 'الأهلي', isAhly: true},
  {pattern: /petrojet/i, ar: 'بتروجت'},
  {pattern: /el gouna|gouna/i, ar: 'الجونة'},
  {pattern: /raja casablanca/i, ar: 'الرجاء البيضاوي'},
  {pattern: /enppi/i, ar: 'إنبي'},
  {pattern: /primeiro de agosto/i, ar: 'بريميرو دي أجوستو'},
  {pattern: /asko kara/i, ar: 'أسكو كارا'},
  {pattern: /national bank/i, ar: 'البنك الأهلي'},
  {pattern: /al masry/i, ar: 'المصري البورسعيدي'},
  {pattern: /tala'?ea el gaish|el gaish/i, ar: 'طلائع الجيش'},
  {pattern: /wadi degla/i, ar: 'وادي دجلة'},
  {pattern: /\bzed\b/i, ar: 'زد إف سي'},
  {pattern: /smouha/i, ar: 'سموحة'},
  {pattern: /mokawloon/i, ar: 'المقاولون العرب'},
  {pattern: /abo qir|abu qir/i, ar: 'أبو قير للأسمدة'},
  {pattern: /asyut petroleum|petrol asyut/i, ar: 'بترول أسيوط'},
  {pattern: /zamalek/i, ar: 'الزمالك'},
  {pattern: /kitara/i, ar: 'كيتارا'},
  {pattern: /qanah|qana/i, ar: 'القناة'},
  {pattern: /modern sport|modern future/i, ar: 'مودرن سبورت'},
  {pattern: /sekka el hadid/i, ar: 'السكة الحديد'},
  {pattern: /pyramids/i, ar: 'بيراميدز'},
  {pattern: /ghazl al mahalla|mahalla/i, ar: 'غزل المحلة'},
  {pattern: /ceramica/i, ar: 'سيراميكا كليوباترا'},
  {pattern: /ittihad alexandria/i, ar: 'الاتحاد السكندري'},
  {pattern: /ismaily/i, ar: 'الإسماعيلي'},
  {pattern: /pharco/i, ar: 'فاركو'},
  {pattern: /haras el hodood|el hodood/i, ar: 'حرس الحدود'},
  {pattern: /kahraba ismailia/i, ar: 'كهرباء الإسماعيلية'},
  {pattern: /dakhleya/i, ar: 'الداخلية'},
  {pattern: /barcelona/i, ar: 'برشلونة'},
  {pattern: /rs berkane|berkane/i, ar: 'نهضة بركان'},
  {pattern: /esperance/i, ar: 'الترجي التونسي'},
  {pattern: /sundowns/i, ar: 'ماميلودي صن داونز'},
  {pattern: /usm alger/i, ar: 'اتحاد العاصمة'},
  {pattern: /simba/i, ar: 'سيمبا'},
  {pattern: /young africans|yanga/i, ar: 'يانج أفريكانز'},
  {pattern: /hilal omdurman/i, ar: 'الهلال السوداني'},
  {pattern: /mazembe/i, ar: 'مازيمبي'},
  {pattern: /wydad/i, ar: 'الوداد البيضاوي'},
  {pattern: /orlando pirates/i, ar: 'أورلاندو بايرتس'},
  {pattern: /belouizdad/i, ar: 'شباب بلوزداد'},
  {pattern: /stade d'?abidjan/i, ar: 'ستاد أبيدجان'},
];

function translateFotmobTeamName(rawName: string): {name: string; isAhly: boolean} {
  const clean = rawName.trim();
  for (const entry of FOTMOB_TEAM_AR_MAP) {
    if (entry.pattern.test(clean)) {
      return {name: entry.ar, isAhly: Boolean(entry.isAhly)};
    }
  }
  return {name: clean, isAhly: false};
}

function translateFotmobCompetition(rawComp: string): LiveMatchItem['competition'] {
  const lower = rawComp.toLowerCase();
  if (/confed/.test(lower)) return 'كأس الكونفدرالية';
  if (/champions/.test(lower)) return 'دوري أبطال أفريقيا';
  if (/league cup/.test(lower)) return 'كأس عاصمة مصر';
  if (/super cup/.test(lower)) return 'السوبر المصري';
  if (/\bcup\b/.test(lower)) return 'كأس مصر';
  if (/premier league/.test(lower)) return 'الدوري المصري';
  if (/friendl/.test(lower)) return 'مباريات ودية';
  return normalizeCompetition(rawComp);
}

function translateFotmobRound(
  roundName: unknown,
  tournamentName: string,
  comp: LiveMatchItem['competition']
): string {
  const raw = String(roundName ?? '').trim();
  if (/^\d+$/.test(raw)) return `الجولة ${raw}`;
  if (/quarter/i.test(raw)) return 'ربع النهائي';
  if (/semi/i.test(raw)) return 'نصف النهائي';
  if (/final/i.test(raw)) return 'النهائي';
  if (/round of 16|1\/8/i.test(raw)) return 'دور الـ 16';
  if (/round of 32|1\/16/i.test(raw)) return 'دور الـ 32';
  if (/grp\.?\s*([a-z])/i.test(tournamentName)) {
    const grp = tournamentName.match(/grp\.?\s*([a-z])/i)?.[1]?.toUpperCase() || '';
    const map: Record<string, string> = {
      A: 'المجموعة الأولى',
      B: 'المجموعة الثانية',
      C: 'المجموعة الثالثة',
      D: 'المجموعة الرابعة',
    };
    return map[grp] || `المجموعة ${grp}`;
  }
  if (comp === 'كأس الكونفدرالية' || comp === 'دوري أبطال أفريقيا') {
    return 'دور المجموعات';
  }
  return raw || comp;
}

function formatUtcToCairoMatchDate(
  utcTime?: string,
  isFinishedOrStarted = false
): {isoDate: string; dateLabel: string; timeLabel: string; isTbdTime: boolean} {
  if (!utcTime) {
    return {isoDate: '', dateLabel: 'قريباً', timeLabel: 'يُحدد لاحقاً', isTbdTime: true};
  }
  const dt = new Date(utcTime);
  if (Number.isNaN(dt.getTime())) {
    return {isoDate: '', dateLabel: 'قريباً', timeLabel: 'يُحدد لاحقاً', isTbdTime: true};
  }
  const isTbdTime = !isFinishedOrStarted && /T00:00:00(?:\.000)?Z$/i.test(utcTime.trim());
  let dateLabel = utcTime.slice(0, 10);
  let timeLabel = 'يُحدد لاحقاً';
  try {
    dateLabel = new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dt);
    if (!isTbdTime) {
      const hm = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(dt);
      timeLabel = `${hm} بتوقيت القاهرة`;
    }
  } catch {
    // Keep fallbacks
  }
  // If TBD midnight UTC, normalize isoDate to 18:00 Cairo on the same calendar day so Cairo day formatting & countdown never drift backwards
  const safeIsoDate = isTbdTime
    ? `${utcTime.slice(0, 10)}T18:00:00+02:00`
    : dt.toISOString();
  return {isoDate: safeIsoDate, dateLabel, timeLabel, isTbdTime};
}

let fotmobFixturesCache: {
  items: FotmobFixtureSummary[];
  live: LiveMatchItem[];
  upcoming: LiveMatchItem[];
  finished: LiveMatchItem[];
  updatedAtMs: number;
} | null = null;
let fotmobFixturesInFlight: Promise<void> | null = null;
const fotmobMatchDetailCache = new Map<
  string,
  {
    data: {
      events: LiveMatchEvent[];
      stats: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}>;
      homeName: string;
      awayName: string;
      liveMinute?: string;
      fotmobId: string;
    } | null;
    updatedAtMs: number;
  }
>();

async function ensureFotmobFixturesLoaded(force = false, startDateIso = '2026-07-01'): Promise<void> {
  const now = Date.now();
  const maxAge = force ? 15 * 1000 : 60 * 1000;
  if (fotmobFixturesCache && now - fotmobFixturesCache.updatedAtMs < maxAge) {
    return;
  }
  if (fotmobFixturesInFlight) {
    await fotmobFixturesInFlight;
    return;
  }

  fotmobFixturesInFlight = (async () => {
    const html = await fetchTextSafe('https://www.fotmob.com/teams/101745/fixtures/al-ahly-sc', 7000);
    if (!html) return;
    const nextM = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!nextM) return;
    try {
      const nd = JSON.parse(nextM[1]);
      const fix = nd?.props?.pageProps?.fallback?.['team-101745']?.fixtures?.allFixtures?.fixtures ?? [];
      const items: FotmobFixtureSummary[] = [];
      const live: LiveMatchItem[] = [];
      const upcoming: LiveMatchItem[] = [];
      const finished: LiveMatchItem[] = [];

      for (const f of fix) {
        if (!f?.home?.name || !f?.away?.name) continue;
        const fmId = Number(f.id);
        const homeRaw = String(f.home.name);
        const awayRaw = String(f.away.name);
        const isFinished = Boolean(f?.status?.finished);
        const isStarted = Boolean(f?.status?.started);
        const isLive = isStarted && !isFinished;
        const isCancelled = Boolean(f?.status?.cancelled);
        const utcTime = typeof f?.status?.utcTime === 'string' ? f.status.utcTime : '';

        if (f.pageUrl) {
          items.push({
            id: fmId,
            homeName: homeRaw,
            awayName: awayRaw,
            pageUrl: String(f.pageUrl),
            finished: isFinished,
            started: isStarted,
            utcTime: utcTime || undefined,
          });
        }

        if (isCancelled) continue;
        if (isFinished && utcTime && utcTime.slice(0, 10) < startDateIso) continue;

        const compRaw = String(f?.tournament?.name ?? '');
        const competition = translateFotmobCompetition(compRaw);
        const dateInfo = formatUtcToCairoMatchDate(utcTime, isFinished || isStarted);
        const homeMapped = translateFotmobTeamName(homeRaw);
        const awayMapped = translateFotmobTeamName(awayRaw);
        const homeId = Number(f.home?.id);
        const awayId = Number(f.away?.id);
        const homeLogoUrl = homeMapped.isAhly
          ? '/icons/ahly-crest.png?v=9'
          : Number.isFinite(homeId) && homeId > 0
            ? `https://images.fotmob.com/image_resources/logo/teamlogo/${homeId}.png`
            : undefined;
        const awayLogoUrl = awayMapped.isAhly
          ? '/icons/ahly-crest.png?v=9'
          : Number.isFinite(awayId) && awayId > 0
            ? `https://images.fotmob.com/image_resources/logo/teamlogo/${awayId}.png`
            : undefined;

        let homeScore: number | undefined;
        let awayScore: number | undefined;
        if (isFinished || isLive) {
          const scoreStr = String(f?.status?.scoreStr ?? '');
          const sm = scoreStr.match(/(\d+)\s*[-–:]\s*(\d+)/);
          if (sm) {
            homeScore = Number(sm[1]);
            awayScore = Number(sm[2]);
          } else if (typeof f.home?.score === 'number' && typeof f.away?.score === 'number') {
            homeScore = f.home.score;
            awayScore = f.away.score;
          } else {
            homeScore = 0;
            awayScore = 0;
          }
        }

        const rawLiveShort = String(f?.status?.liveTime?.short ?? '').trim();
        const liveMinute = isLive
          ? rawLiveShort === 'HT'
            ? 'استراحة'
            : rawLiveShort || 'مباشر'
          : undefined;
        const itemStatus: LiveMatchItem['status'] = isFinished
          ? 'finished'
          : isLive
            ? 'live'
            : 'upcoming';

        const item: LiveMatchItem = {
          id: `fm-m-${fmId}`,
          fotmobId: Number.isFinite(fmId) && fmId > 0 ? String(fmId) : undefined,
          status: itemStatus,
          liveMinute,
          statusText: isFinished ? 'انتهت' : isLive ? liveMinute : undefined,
          matchStatusIndicator: isFinished ? 3 : isLive ? 2 : 1,
          competition,
          round: translateFotmobRound(f?.roundName, compRaw, competition),
          dateLabel: dateInfo.dateLabel,
          timeLabel: isFinished ? 'انتهت' : isLive ? liveMinute || 'مباشر' : dateInfo.timeLabel,
          isoDate: dateInfo.isoDate,
          stadium: homeMapped.isAhly ? 'ستاد القاهرة الدولي' : 'يُحدد لاحقاً',
          channel: defaultChannelForComp(competition),
          homeTeam: {
            name: homeMapped.name,
            logoUrl: homeLogoUrl,
            isAhly: homeMapped.isAhly,
          },
          awayTeam: {
            name: awayMapped.name,
            logoUrl: awayLogoUrl,
            isAhly: awayMapped.isAhly,
          },
          homeScore,
          awayScore,
          summary: isFinished
            ? `انتهت مباراة ${homeMapped.name} و${awayMapped.name} ضمن ${competition}.`
            : isLive
              ? `مباراة جارية بين ${homeMapped.name} و${awayMapped.name} ضمن ${competition}.`
              : `مواجهة مرتقبة بين ${homeMapped.name} و${awayMapped.name} ضمن ${competition}.`,
        };

        if (item.status === 'finished') {
          finished.push(item);
        } else if (item.status === 'live') {
          live.push(item);
        } else {
          upcoming.push(item);
        }
      }

      upcoming.sort((a, b) => {
        const ta = a.isoDate ? new Date(a.isoDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.isoDate ? new Date(b.isoDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
      finished.sort((a, b) => {
        const ta = a.isoDate ? new Date(a.isoDate).getTime() : 0;
        const tb = b.isoDate ? new Date(b.isoDate).getTime() : 0;
        return tb - ta;
      });

      if (items.length > 0 || live.length > 0 || upcoming.length > 0 || finished.length > 0) {
        fotmobFixturesCache = {items, live, upcoming, finished, updatedAtMs: Date.now()};
      }
    } catch {
      // Retain last known FotMob cache on parse error
    }
  })().finally(() => {
    fotmobFixturesInFlight = null;
  });

  await fotmobFixturesInFlight;
}

async function fetchFotmobAhlyFixtures(): Promise<FotmobFixtureSummary[]> {
  await ensureFotmobFixturesLoaded(false);
  return fotmobFixturesCache?.items ?? [];
}

async function fetchFotmobMatchSchedule(
  force = false,
  startDateIso = '2026-07-01'
): Promise<{live: LiveMatchItem[]; upcoming: LiveMatchItem[]; finished: LiveMatchItem[]}> {
  await ensureFotmobFixturesLoaded(force, startDateIso);
  return {
    live: fotmobFixturesCache?.live ?? [],
    upcoming: fotmobFixturesCache?.upcoming ?? [],
    finished: fotmobFixturesCache?.finished ?? [],
  };
}

async function fetchFotmobMatchExtra(
  homeName: string,
  awayName: string,
  opts?: {expectedIsoDate?: string; expectedStatus?: 'upcoming' | 'live' | 'finished'}
) {
  const dateKey = opts?.expectedIsoDate ? opts.expectedIsoDate.slice(0, 10) : '';
  const cacheKey = `${homeName}|${awayName}|${dateKey || opts?.expectedStatus || 'any'}`;
  const cached = fotmobMatchDetailCache.get(cacheKey);
  const ttlMs = opts?.expectedStatus === 'live' ? 15 * 1000 : 10 * 60 * 1000;
  if (cached && Date.now() - cached.updatedAtMs < ttlMs) {
    return cached.data;
  }

  try {
    const fixtures = await fetchFotmobAhlyFixtures();
    const expectedMs = opts?.expectedIsoDate ? Date.parse(opts.expectedIsoDate) : NaN;
    let candidates = fixtures.filter(
      (f) =>
        (f.finished || f.started) &&
        ((textContainsTeamName(f.homeName, homeName) && textContainsTeamName(f.awayName, awayName)) ||
          (textContainsTeamName(f.homeName, awayName) && textContainsTeamName(f.awayName, homeName)))
    );
    if (Number.isFinite(expectedMs) && candidates.length > 0) {
      const withinWeek = candidates.filter((f) => {
        const fMs = f.utcTime ? Date.parse(f.utcTime) : NaN;
        return Number.isFinite(fMs) && Math.abs(fMs - expectedMs) <= 7 * 24 * 60 * 60 * 1000;
      });
      if (withinWeek.length === 0) {
        fotmobMatchDetailCache.set(cacheKey, {data: null, updatedAtMs: Date.now()});
        return null;
      }
      candidates = withinWeek.sort((a, b) => {
        const da = a.utcTime ? Math.abs(Date.parse(a.utcTime) - expectedMs) : Infinity;
        const db = b.utcTime ? Math.abs(Date.parse(b.utcTime) - expectedMs) : Infinity;
        return da - db;
      });
    }
    const matched =
      (Number.isFinite(expectedMs)
        ? candidates[0]
        : candidates.find(
            (f) =>
              textContainsTeamName(f.homeName, homeName) && textContainsTeamName(f.awayName, awayName)
          ) ?? candidates[0]);
    if (!matched) {
      fotmobMatchDetailCache.set(cacheKey, {data: null, updatedAtMs: Date.now()});
      return null;
    }

    const html = await fetchTextSafe(`https://www.fotmob.com${matched.pageUrl}`, 9000);
    if (!html) return null;
    const nextM = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (!nextM) return null;
    const nd = JSON.parse(nextM[1]);
    const content = nd?.props?.pageProps?.content;
    const rawLiveShort = String(nd?.props?.pageProps?.header?.status?.liveTime?.short ?? '').trim();
    const liveMinute = rawLiveShort === 'HT' ? 'استراحة' : rawLiveShort || undefined;

    const swapped =
      textContainsTeamName(matched.homeName, awayName) &&
      !textContainsTeamName(matched.homeName, homeName);

    const rawEvents = content?.matchFacts?.events?.events ?? [];
    const parsedEvents: LiveMatchEvent[] = [];
    for (const ev of rawEvents) {
      const minute = Number(ev?.time ?? 0);
      const extraMinute = Number(ev?.overloadTime || 0) || undefined;
      const isHomeFm = Boolean(ev?.isHome);
      const teamSide: 'home' | 'away' = swapped ? (isHomeFm ? 'away' : 'home') : isHomeFm ? 'home' : 'away';
      const playerName = String(ev?.player?.name || ev?.nameStr || '').trim();
      const t = String(ev?.type || '');
      if (t === 'Goal' && playerName && !ev?.isPenaltyShootoutEvent) {
        const isPen =
          String(ev?.goalDescriptionKey || '').toLowerCase() === 'penalty' ||
          String(ev?.suffixKey || '').toLowerCase() === 'penalties_short' ||
          /penalty/i.test(String(ev?.goalDescription || ''));
        const assistStr = String(ev?.assistStr || '').trim();
        parsedEvents.push({
          minute,
          extraMinute,
          type: isPen ? 'penalty' : 'goal',
          teamSide,
          player: playerName,
          detail: isPen
            ? 'ركلة جزاء'
            : assistStr
              ? `هدف · صناعة: ${assistStr}`
              : 'هدف',
        });
      } else if (t === 'Card') {
        const card = String(ev?.card || '');
        if (card === 'Yellow' && playerName) {
          parsedEvents.push({minute, extraMinute, type: 'yellow', teamSide, player: playerName, detail: 'بطاقة صفراء'});
        } else if ((card === 'Red' || card === 'YellowRed') && playerName) {
          parsedEvents.push({minute, extraMinute, type: 'red', teamSide, player: playerName, detail: 'بطاقة حمراء'});
        }
      } else if (t === 'MissedPenalty' && playerName) {
        parsedEvents.push({minute, extraMinute, type: 'penalty_miss', teamSide, player: playerName, detail: 'ضربة جزاء ضائعة'});
      } else if (t === 'Substitution') {
        const inName = String(ev?.swap?.[0]?.name || '').trim();
        const outName = String(ev?.swap?.[1]?.name || '').trim();
        if (inName) {
          parsedEvents.push({minute, extraMinute, type: 'sub', teamSide, player: inName, playerOut: outName || undefined, detail: 'تبديل'});
        }
      }
    }

    const statLabelMap: Record<string, {label: string; isPercent?: boolean}> = {
      BallPossesion: {label: 'الاستحواذ', isPercent: true},
      expected_goals: {label: 'الأهداف المتوقعة (xG)'},
      total_shots: {label: 'إجمالي التسديدات'},
      ShotsOnTarget: {label: 'التسديدات على المرمى'},
      corners: {label: 'الركنيات'},
      fouls: {label: 'الأخطاء'},
      yellow_cards: {label: 'البطاقات الصفراء'},
      red_cards: {label: 'البطاقات الحمراء'},
    };
    const stats: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}> = [];
    const seenStat = new Set<string>();
    const periods = content?.stats?.Periods?.All?.stats ?? [];
    for (const sec of periods) {
      for (const st of sec?.stats ?? []) {
        const key = String(st?.key || '');
        const mapped = statLabelMap[key];
        if (!mapped || seenStat.has(key)) continue;
        const v0 = Number(st?.rawStats?.[0]?.value ?? st?.stats?.[0]);
        const v1 = Number(st?.rawStats?.[1]?.value ?? st?.stats?.[1]);
        if (!Number.isFinite(v0) || !Number.isFinite(v1)) continue;
        seenStat.add(key);
        stats.push({
          label: mapped.label,
          homeValue: swapped ? v1 : v0,
          awayValue: swapped ? v0 : v1,
          isPercent: mapped.isPercent,
        });
      }
    }

    const res = {
      events: parsedEvents,
      stats,
      homeName: matched.homeName,
      awayName: matched.awayName,
      liveMinute,
      fotmobId: String(matched.id),
    };
    fotmobMatchDetailCache.set(cacheKey, {data: res, updatedAtMs: Date.now()});
    return res;
  } catch {
    return null;
  }
}

async function fetchFilgoalMatchDetail(filgoalId: string, force = false): Promise<LiveMatchDetail> {
  const cached = matchDetailCache.get(filgoalId);
  // Short 10s TTL so live goals, cards, VAR, scores, and official lineups arrive almost immediately
  if (!force && cached && Date.now() - cached.updatedAt < 10 * 1000) {
    return cached.data;
  }

  const [html, squad] = await Promise.all([
    fetchTextSafe(`https://www.filgoal.com/matches/${filgoalId}/`, 9000),
    fetchAhlySquad(),
  ]);

  if (!html) {
    throw new Error('تعذر جلب تفاصيل المباراة حالياً.');
  }

  const vm = extractFilgoalViewModel(html);

  // Round header
  const round =
    (vm?.WeekOrRound as string | undefined) ||
    (vm?.RoundName as string | undefined) ||
    stripHtmlTags(
      html.match(/<div\s+class="clubs-info">[\s\S]{0,300}?<h1>([\s\S]*?)<\/h1>/i)?.[1] ?? ''
    );

  // Coaches, referee, VAR referee, stadium, channel
  const coachMatches = [...html.matchAll(/المدرب:\s*<a[^>]*>([\s\S]*?)<\/a>/gi)].map((m) =>
    stripHtmlTags(m[1])
  );
  const homeCoach = (vm?.HomeTeamCoachName as string | undefined) || coachMatches[0] || undefined;
  const awayCoach = (vm?.AwayTeamCoachName as string | undefined) || coachMatches[1] || undefined;
  const referee = (vm?.RefereeName as string | undefined) || undefined;
  const varReferee = (vm?.VarRefereeName as string | undefined) || undefined;
  const stadium = (vm?.StadiumName as string | undefined) || undefined;
  const channel =
    Array.isArray(vm?.TvCoverage) && vm.TvCoverage[0]?.TvChannelName
      ? String(vm.TvCoverage[0].TvChannelName)
      : undefined;

  // Match status (1 = upcoming, 2 = live, 3 = finished)
  const rawStatus = vm?.CurrentMatchStatus as
    | {
        MatchStatusName?: string;
        StatusIndicator?: number;
        MatchStatusIndicatorId?: number;
        IsCounterEnabled?: boolean;
        StartAt?: string;
        TimeElapsedBeforeStatus?: number;
        TimeElapsed?: {Minutes?: number; Seconds?: number};
      }
    | undefined;
  const matchStatusName = rawStatus?.MatchStatusName?.trim() || undefined;
  const rawIndicator = Number(rawStatus?.StatusIndicator ?? rawStatus?.MatchStatusIndicatorId ?? 0);
  const matchStatusIndicator: 1 | 2 | 3 | undefined =
    rawIndicator === 1 || rawIndicator === 2 || rawIndicator === 3 ? rawIndicator : undefined;
  const fgMatchDateRaw = String(vm?.Date || vm?.MatchDate || '').trim();
  const fgCompetitionName = String(vm?.ChampionshipName || '').trim();

  const formatMatchMinuteNumber = (totalMin: number, baseLimit: number): string => {
    if (!Number.isFinite(totalMin) || totalMin < 0) return '';
    const rounded = Math.max(1, Math.floor(totalMin));
    if (rounded > baseLimit) return `${baseLimit}+${rounded - baseLimit}'`;
    return `${rounded}'`;
  };
  const parseCairoLocalIsoMs = (isoNoTz: string): number => {
    if (!isoNoTz) return NaN;
    if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(isoNoTz)) return Date.parse(isoNoTz);
    const probe = Date.parse(`${isoNoTz}Z`);
    if (!Number.isFinite(probe)) return NaN;
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Africa/Cairo',
        timeZoneName: 'shortOffset',
      }).formatToParts(new Date(probe));
      const offStr = parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT+2';
      const mm = offStr.match(/GMT([+-]\d{1,2})(?::(\d{2}))?/i);
      const offsetHours = mm
        ? Number(mm[1]) + (Number(mm[2] || 0) / 60) * Math.sign(Number(mm[1]))
        : 2;
      return probe - offsetHours * 3600 * 1000;
    } catch {
      return probe - 2 * 3600 * 1000;
    }
  };
  let liveMinute: string | undefined;
  if (matchStatusIndicator === 3 || /انتهت|نهاية المباراة/.test(matchStatusName || '')) {
    liveMinute = 'انتهت';
  } else if (/استراحة|بين الشوطين|نهاية الشوط الأول|نهاية الشوط الاول/.test(matchStatusName || '')) {
    liveMinute = 'استراحة';
  } else if (/ركلات الترجيح|ترجيح/.test(matchStatusName || '')) {
    liveMinute = 'ركلات الترجيح';
  } else if (matchStatusIndicator === 2 && rawStatus) {
    const before = Number(rawStatus.TimeElapsedBeforeStatus ?? 0);
    const limit = before >= 105 ? 120 : before >= 90 ? 105 : before >= 45 ? 90 : 45;
    if (rawStatus.IsCounterEnabled && rawStatus.StartAt) {
      const startMs = parseCairoLocalIsoMs(rawStatus.StartAt);
      if (Number.isFinite(startMs)) {
        const elapsedSinceStartMin = (Date.now() - startMs) / 60000;
        if (elapsedSinceStartMin >= -2 && elapsedSinceStartMin <= 90) {
          liveMinute = formatMatchMinuteNumber(before + Math.max(0, elapsedSinceStartMin) + 1, limit);
        }
      }
    }
    if (!liveMinute) {
      const teMin = Number(rawStatus.TimeElapsed?.Minutes);
      if (Number.isFinite(teMin) && teMin >= 0 && teMin <= 140) {
        liveMinute = formatMatchMinuteNumber(teMin + (rawStatus.TimeElapsed?.Seconds ? 1 : 0), limit);
      }
    }
    if (!liveMinute) liveMinute = matchStatusName || 'مباشر';
  }

  // Scores: prefer viewModelData integers; fix HTML fallback to match </b> cleanly
  const vmHomeScore = typeof vm?.HomeScore === 'number' ? vm.HomeScore : undefined;
  const vmAwayScore = typeof vm?.AwayScore === 'number' ? vm.AwayScore : undefined;
  const homeScoreStr = stripHtmlTags(
    html.match(/<b[^>]*class="[^"]*home-score[^"]*"[^>]*>([\s\S]*?)<\/b>/i)?.[1] ?? ''
  ).trim();
  const awayScoreStr = stripHtmlTags(
    html.match(/<b[^>]*class="[^"]*away-score[^"]*"[^>]*>([\s\S]*?)<\/b>/i)?.[1] ?? ''
  ).trim();
  const homeScore =
    vmHomeScore !== undefined
      ? vmHomeScore
      : /^\d+$/.test(homeScoreStr)
        ? Number(homeScoreStr)
        : undefined;
  const awayScore =
    vmAwayScore !== undefined
      ? vmAwayScore
      : /^\d+$/.test(awayScoreStr)
        ? Number(awayScoreStr)
        : undefined;

  // Events: prefer structured vm.Events + fallback HTML + live VAR commentary scanning
  const events: LiveMatchEvent[] = [];
  const seenEventKeys = new Set<string>();
  const pushUniqueEvent = (ev: LiveMatchEvent) => {
    const key = `${ev.type}-${ev.minute}-${ev.extraMinute ?? 0}-${ev.player}-${ev.teamSide}`;
    if (seenEventKeys.has(key)) return;
    seenEventKeys.add(key);
    events.push(ev);
  };

  if (Array.isArray(vm?.Events) && vm.Events.length > 0) {
    const homeTeamId = Number(vm.HomeTeamId);
    for (const ev of vm.Events) {
      const typeName = String(ev.MatchEventTypeName || '');
      const eventType = classifyFilgoalEventTitle(typeName);
      const minute = Number(ev.CalculatedTime ?? ev.Time ?? 0);
      const extraMinute = Number(ev.CalculatedAdditionalTime || 0) || undefined;
      const teamSide: 'home' | 'away' =
        Number(ev.TeamId) === homeTeamId ? 'home' : 'away';
      const playerName = String(ev.PlayerAName || '').trim();
      if (!playerName && eventType !== 'half') continue;
      pushUniqueEvent({
        minute,
        extraMinute,
        type: eventType,
        teamSide: eventType === 'half' ? 'neutral' : teamSide,
        player: playerName || typeName,
        playerOut: ev.PlayerBName ? String(ev.PlayerBName).trim() : undefined,
        playerPhoto:
          eventType === 'sub'
            ? undefined
            : normalizeFilgoalLogo(ev.PlayerALogoUrl) ||
              (ev.PlayerAId ? `https://semedia.filgoal.com/Photos/Person/Medium/${ev.PlayerAId}.png` : undefined),
        detail: typeName || undefined,
      });
    }
  }

  // Also parse HTML match-events-container for phase headers (الشوط الأول / استراحة / الشوط الثاني / انتهت) & any missed events
  const evStart = html.indexOf('match-events-container');
  if (evStart >= 0) {
    const evScope = html.slice(evStart, evStart + 18000);
    const liMatches = evScope.match(/<li>[\s\S]*?<\/li>/gi) ?? [];

    for (const li of liMatches) {
      const h3 = stripHtmlTags(li.match(/<h3>([\s\S]*?)<\/h3>/i)?.[1] ?? '');
      if (h3) {
        if (/بداية|الشوط الاول|الشوط الأول|الشوط الثاني|استراحة|انتهت/.test(h3)) {
          pushUniqueEvent({
            minute: 0,
            type: 'half',
            teamSide: 'neutral',
            player: h3,
          });
        }
        continue;
      }

      const pBlock = li.match(/<p[^>]*class="([^"]*)"[^>]*>([\s\S]*?)<\/p>/i);
      if (!pBlock) continue;
      const teamSide: 'home' | 'away' = pBlock[1].includes('l') ? 'away' : 'home';
      const inner = pBlock[2];

      const imgTitle =
        inner.match(/title="([^"]+)"/i)?.[1] || inner.match(/alt="([^"]+)"/i)?.[1] || '';
      const eventType = classifyFilgoalEventTitle(imgTitle);

      // When vm.Events is already populated, still allow HTML cards (yellow/red) as safety net
      if (
        Array.isArray(vm?.Events) &&
        vm.Events.length > 0 &&
        eventType !== 'yellow' &&
        eventType !== 'red'
      ) {
        continue;
      }

      const minSpan = stripHtmlTags(li.match(/<span[^>]*>([\s\S]*?)<\/span>/i)?.[1] ?? '');
      const minMatch = minSpan.match(/(\d+)(?:\s*\+\s*(\d+))?/);
      const minute = minMatch ? Number(minMatch[1]) : 0;
      const extraMinute = minMatch?.[2] ? Number(minMatch[2]) : undefined;

      const playerLinks = [...inner.matchAll(/<a[^>]+href="\/players\/(\d+)\/[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)];
      const playerName = playerLinks[0] ? stripHtmlTags(playerLinks[0][2]) : stripHtmlTags(inner);
      const playerId = playerLinks[0]?.[1];
      const playerOut = playerLinks[1] ? stripHtmlTags(playerLinks[1][2]) : undefined;

      if (!playerName) continue;

      pushUniqueEvent({
        minute,
        extraMinute,
        type: eventType,
        teamSide,
        player: playerName,
        playerOut,
        playerPhoto: playerId
          ? `https://semedia.filgoal.com/Photos/Person/Medium/${playerId}.png`
          : undefined,
        detail: imgTitle || undefined,
      });
    }
  }

  // Scan live commentary for VAR review / goal check alerts that aren't logged as icons yet
  if (Array.isArray(vm?.Comments) && vm.Comments.length > 0) {
    for (const c of vm.Comments) {
      const txt = stripHtmlTags(String(c.Description || c.Text || c.Comment || ''));
      if (!txt) continue;
      if (/مراجعة.*فار|فحص.*فار|العودة للفار|تقنية الفيديو|حكم الفار|غرفة الفار|\bVAR\b/i.test(txt)) {
        const minute = Number(c.CalculatedTime ?? c.Time ?? 0);
        const extraMinute = Number(c.CalculatedAdditionalTime || 0) || undefined;
        pushUniqueEvent({
          minute,
          extraMinute,
          type: 'var_review',
          teamSide: 'neutral',
          player: 'مراجعة الفار (VAR)',
          detail: txt.slice(0, 120),
        });
      }
    }
  }

  // Enrich with full cards (yellow/red), missed penalties, disallowed goals, substitutions, live minute & match stats
  const fgHomeName = String(vm?.HomeTeamName || '').trim();
  const fgAwayName = String(vm?.AwayTeamName || '').trim();
  const expectedStatusHint: 'upcoming' | 'live' | 'finished' | undefined =
    matchStatusIndicator === 3
      ? 'finished'
      : matchStatusIndicator === 2
        ? 'live'
        : matchStatusIndicator === 1
          ? 'upcoming'
          : undefined;
  const fgMatchMs = fgMatchDateRaw ? parseCairoLocalIsoMs(fgMatchDateRaw) : NaN;
  const expectedIsoDate = Number.isFinite(fgMatchMs) ? new Date(fgMatchMs).toISOString() : undefined;
  const isNearOrPastKickoff =
    Number.isFinite(fgMatchMs) &&
    Date.now() >= fgMatchMs - 15 * 60 * 1000 &&
    Date.now() <= fgMatchMs + 210 * 60 * 1000;
  let effectiveStatusIndicator: 1 | 2 | 3 | undefined = matchStatusIndicator;
  let effectiveHomeScore = homeScore;
  let effectiveAwayScore = awayScore;
  let effectiveStatusName = matchStatusName;
  let matchStats: Array<{label: string; homeValue: number; awayValue: number; isPercent?: boolean}> = [];
  if (
    fgHomeName &&
    fgAwayName &&
    (effectiveStatusIndicator === 2 ||
      effectiveStatusIndicator === 3 ||
      effectiveHomeScore !== undefined ||
      isNearOrPastKickoff)
  ) {
    const [ysSettled, fmSettled] = await Promise.allSettled([
      resolveYsMatchLive({
        home: fgHomeName,
        away: fgAwayName,
        statusHint: isNearOrPastKickoff && effectiveStatusIndicator === 1 ? 'live' : expectedStatusHint,
        roundHint: round || undefined,
        competitionHint: fgCompetitionName || undefined,
      }),
      fetchFotmobMatchExtra(fgHomeName, fgAwayName, {
        expectedIsoDate,
        expectedStatus: isNearOrPastKickoff && effectiveStatusIndicator === 1 ? 'live' : expectedStatusHint,
      }),
    ]);

    const ysDetail = ysSettled.status === 'fulfilled' ? ysSettled.value : null;
    if (ysDetail) {
      const swapped =
        Boolean(ysDetail.homeName) &&
        Boolean(ysDetail.awayName) &&
        teamNamesMatch(ysDetail.homeName, fgAwayName) &&
        !teamNamesMatch(ysDetail.homeName, fgHomeName);
      if (
        ysDetail.matchStatusIndicator > (effectiveStatusIndicator ?? 1)
      ) {
        effectiveStatusIndicator = ysDetail.matchStatusIndicator;
        if (ysDetail.statusText) effectiveStatusName = ysDetail.statusText;
      }
      if (ysDetail.liveMinute && ysDetail.matchStatusIndicator === 2) {
        liveMinute = ysDetail.liveMinute;
      }
      if (
        typeof ysDetail.homeScore === 'number' &&
        typeof ysDetail.awayScore === 'number' &&
        (effectiveHomeScore === undefined ||
          effectiveAwayScore === undefined ||
          (effectiveStatusIndicator === 2 && ysDetail.matchStatusIndicator >= 2))
      ) {
        effectiveHomeScore = swapped ? ysDetail.awayScore : ysDetail.homeScore;
        effectiveAwayScore = swapped ? ysDetail.homeScore : ysDetail.awayScore;
      }
      if (ysDetail.events.length > 0) {
        for (const yev of ysDetail.events) {
          events.push({
            ...yev,
            teamSide:
              yev.teamSide === 'neutral'
                ? 'neutral'
                : swapped
                  ? yev.teamSide === 'home'
                    ? 'away'
                    : 'home'
                  : yev.teamSide,
          });
        }
      }
      if (ysDetail.stats && ysDetail.stats.length > 0) {
        matchStats = ysDetail.stats.map((st) => ({
          ...st,
          homeValue: swapped ? st.awayValue : st.homeValue,
          awayValue: swapped ? st.homeValue : st.awayValue,
        }));
      }
    }

    const fmExtra = fmSettled.status === 'fulfilled' ? fmSettled.value : null;
    if (fmExtra) {
      if (fmExtra.stats.length > 0) {
        matchStats = fmExtra.stats;
      }
      if ((!liveMinute || liveMinute === 'مباشر') && fmExtra.liveMinute && effectiveStatusIndicator === 2) {
        liveMinute = fmExtra.liveMinute;
      }
      // If YS didn't have this match (e.g., older match beyond YS's last 10), backfill missed goals / penalties / cards / subs from FotMob
      if (!ysDetail || ysDetail.events.length === 0) {
        for (const fev of fmExtra.events) {
          const alreadyExists = events.some(
            (e) =>
              e.type === fev.type &&
              e.teamSide === fev.teamSide &&
              Math.abs(e.minute - fev.minute) <= 2
          );
          if (!alreadyExists) events.push(fev);
        }
      } else {
        // Even if YS matched, ensure any Goal, Penalty, MissedPenalty, Red Card, or Yellow Card from FotMob wasn't missed
        for (const fev of fmExtra.events.filter(
          (e) =>
            e.type === 'goal' ||
            e.type === 'penalty' ||
            e.type === 'penalty_miss' ||
            e.type === 'red' ||
            e.type === 'yellow'
        )) {
          const exists = events.some(
            (e) =>
              e.type === fev.type &&
              (e.teamSide === fev.teamSide || e.teamSide === 'neutral') &&
              Math.abs(e.minute - fev.minute) <= 2
          );
          if (!exists) events.push(fev);
        }
      }
    }
  }

  // Strictly order timeline: Kick-off -> 1st Half events -> Half Time -> 2nd Half -> 2nd Half events -> Full Time
  const isFinished =
    effectiveStatusIndicator === 3 ||
    /انتهت|نهاية/.test(effectiveStatusName || '') ||
    events.some((e) => e.type === 'half' && /انتهت|نهاية المباراة/.test(e.player));
  const sortedEvents = buildChronologicalMatchTimeline(events, isFinished);

  // Build Highlights tied strictly to key real events (also chronological ascending)
  const highlights: LiveHighlight[] = sortedEvents
    .filter((ev) =>
      ['goal', 'penalty', 'penalty_miss', 'red', 'var_cancel', 'var_review'].includes(ev.type)
    )
    .map((ev, idx) => ({
      id: `hl-${filgoalId}-${idx}`,
      minute: ev.extraMinute ? `${ev.minute}+${ev.extraMinute}'` : `${ev.minute}'`,
      title:
        ev.type === 'penalty'
          ? `ركلة جزاء — ${ev.player}`
          : ev.type === 'goal'
            ? `هدف — ${ev.player}`
            : ev.type === 'var_cancel'
              ? `إلغاء هدف — ${ev.player}`
              : ev.type === 'var_review'
                ? `مراجعة الفار (VAR)`
                : ev.type === 'red'
                  ? `بطاقة حمراء — ${ev.player}`
                  : `ركلة جزاء مهدرة — ${ev.player}`,
      description: ev.detail || '',
      type: ev.type,
    }));

  // Score-linked ratings for players who scored
  const scorerNames = new Set(
    events.filter((e) => e.type === 'goal' || e.type === 'penalty').map((e) => e.player)
  );
  const redCardNames = new Set(
    events.filter((e) => e.type === 'red').map((e) => e.player)
  );

  // Check REAL lineups from FilGoal (MatchTeamsSquads) & Yalla Shoot (expected or official) for BOTH teams
  let lineupStatus: 'official' | 'expected' | 'unavailable' = 'unavailable';
  let homeFormation = String(vm?.HomeTeamFormationName || '').trim() || undefined;
  let awayFormation = String(vm?.AwayTeamFormationName || '').trim() || undefined;
  let homeLineupPlayers: LiveLineupPlayer[] = [];
  let awayLineupPlayers: LiveLineupPlayer[] = [];
  let homeBenchPlayers: LiveLineupPlayer[] = [];
  let awayBenchPlayers: LiveLineupPlayer[] = [];

  if (Array.isArray(vm?.MatchTeamsSquads) && vm.MatchTeamsSquads.length > 0) {
    const homeTeamId = Number(vm.HomeTeamId);
    const awayTeamId = Number(vm.AwayTeamId);
    const mapOfficialPlayer = (p: any, idx: number): LiveLineupPlayer => {
      const name = String(p.PersonName || p.PersonShortName || '').trim();
      const baseRating = Number((6.9 + ((idx * 3) % 9) * 0.1).toFixed(1));
      const scored = [...scorerNames].some((n) => n && name && (n.includes(name) || name.includes(n)));
      const sentOff = [...redCardNames].some((n) => n && name && (n.includes(name) || name.includes(n)));
      return {
        name,
        position: normalizeFilgoalPosition(p.PlayerPositionName, Number(p.PlayerPositionId)),
        number: Number(p.ShirtNumber) || undefined,
        photoUrl:
          normalizeFilgoalLogo(p.PersonLogoUrl) ||
          (p.PersonId ? `https://semedia.filgoal.com/Photos/Person/Medium/${p.PersonId}.png` : undefined),
        rating: sentOff ? 5.2 : scored ? 8.4 : baseRating,
      };
    };

    const officialHome = vm.MatchTeamsSquads
      .filter((p: any) => Number(p.TeamId) === homeTeamId && !p.IsSpare && p.PersonName)
      .sort((a: any, b: any) => Number(a.Order ?? 99) - Number(b.Order ?? 99))
      .slice(0, 11)
      .map(mapOfficialPlayer);

    const officialAway = vm.MatchTeamsSquads
      .filter((p: any) => Number(p.TeamId) === awayTeamId && !p.IsSpare && p.PersonName)
      .sort((a: any, b: any) => Number(a.Order ?? 99) - Number(b.Order ?? 99))
      .slice(0, 11)
      .map(mapOfficialPlayer);

    homeBenchPlayers = vm.MatchTeamsSquads
      .filter((p: any) => Number(p.TeamId) === homeTeamId && Boolean(p.IsSpare) && p.PersonName)
      .sort((a: any, b: any) => Number(a.Order ?? 99) - Number(b.Order ?? 99))
      .map((p: any) => ({
        name: String(p.PersonName || p.PersonShortName || '').trim(),
        position: p.PlayerPositionName ? String(p.PlayerPositionName).trim() : undefined,
        number: Number(p.ShirtNumber) || undefined,
        photoUrl:
          normalizeFilgoalLogo(p.PersonLogoUrl) ||
          (p.PersonId ? `https://semedia.filgoal.com/Photos/Person/Medium/${p.PersonId}.png` : undefined),
      }));

    awayBenchPlayers = vm.MatchTeamsSquads
      .filter((p: any) => Number(p.TeamId) === awayTeamId && Boolean(p.IsSpare) && p.PersonName)
      .sort((a: any, b: any) => Number(a.Order ?? 99) - Number(b.Order ?? 99))
      .map((p: any) => ({
        name: String(p.PersonName || p.PersonShortName || '').trim(),
        position: p.PlayerPositionName ? String(p.PlayerPositionName).trim() : undefined,
        number: Number(p.ShirtNumber) || undefined,
        photoUrl:
          normalizeFilgoalLogo(p.PersonLogoUrl) ||
          (p.PersonId ? `https://semedia.filgoal.com/Photos/Person/Medium/${p.PersonId}.png` : undefined),
      }));

    if (officialHome.length >= 11 || officialAway.length >= 11) {
      lineupStatus = 'official';
      homeLineupPlayers = applyFormationLineIndices(officialHome, homeFormation);
      awayLineupPlayers = applyFormationLineIndices(officialAway, awayFormation);
    }
  }

  // Always check Yalla Shoot for exact formation buckets (4-2-3-1, 4-1-2-3, etc.), real ratings, bench & expected lineups
  if (fgHomeName && fgAwayName) {
    try {
      const schedule = await fetchYsSchedule(false);
      const candidates = schedule.filter(
        (s) =>
          (teamNamesMatch(s.homeName, fgHomeName) && teamNamesMatch(s.awayName, fgAwayName)) ||
          (teamNamesMatch(s.homeName, fgAwayName) && teamNamesMatch(s.awayName, fgHomeName))
      );
      const picked = pickBestYsCandidate(candidates, {
        statusHint: expectedStatusHint,
        roundHint: round || undefined,
        competitionHint: fgCompetitionName || undefined,
      });

      if (picked?.ysMatchId) {
        const ysLineup = await fetchYsMatchLineup(picked.ysMatchId, fgHomeName, fgAwayName);
        if (ysLineup) {
          if (!homeFormation && ysLineup.homeFormation) homeFormation = ysLineup.homeFormation;
          if (!awayFormation && ysLineup.awayFormation) awayFormation = ysLineup.awayFormation;

          const enrichFromYs = (fgList: LiveLineupPlayer[], ysList: LiveLineupPlayer[]): LiveLineupPlayer[] => {
            if (fgList.length === 0) return ysList;
            if (ysList.length < 8) return fgList;
            const merged = fgList.map((fp) => {
              const ym = ysList.find(
                (yp) =>
                  (fp.number && yp.number && fp.number === yp.number) ||
                  playersMatch(fp.name, yp.name)
              );
              if (!ym) return fp;
              return {
                ...fp,
                lineIndex: ym.lineIndex ?? fp.lineIndex,
                position: ym.position ?? fp.position,
                rating: ym.rating ?? fp.rating,
              };
            });
            return merged.sort((a, b) => (a.lineIndex ?? 2) - (b.lineIndex ?? 2));
          };

          const enrichBenchFromYs = (
            fgBench: LiveLineupPlayer[],
            ysBench: LiveLineupPlayer[],
            starters: LiveLineupPlayer[]
          ): LiveLineupPlayer[] => {
            const resolveStarterName = (raw?: string): string | undefined => {
              if (!raw) return undefined;
              const match = starters.find((st) => playersMatch(st.name, raw));
              return match ? match.name : raw;
            };
            if (fgBench.length === 0) {
              return ysBench.map((yb) => ({
                ...yb,
                replacedPlayer: resolveStarterName(yb.replacedPlayer),
              }));
            }
            if (ysBench.length === 0) return fgBench;
            return fgBench.map((fb) => {
              const ym = ysBench.find(
                (yb) =>
                  (fb.number && yb.number && fb.number === yb.number) ||
                  playersMatch(fb.name, yb.name)
              );
              if (!ym) return fb;
              return {
                ...fb,
                rating: ym.rating ?? fb.rating,
                subInMinute: ym.subInMinute ?? fb.subInMinute,
                subInExtraMinute: ym.subInExtraMinute ?? fb.subInExtraMinute,
                replacedPlayer: resolveStarterName(ym.replacedPlayer) ?? fb.replacedPlayer,
              };
            });
          };

          if (homeLineupPlayers.length === 0 && ysLineup.homePlayers.length >= 8) {
            homeLineupPlayers = ysLineup.homePlayers;
          } else if (ysLineup.homePlayers.length >= 8) {
            homeLineupPlayers = enrichFromYs(homeLineupPlayers, ysLineup.homePlayers);
            if (ysLineup.homeFormation) homeFormation = ysLineup.homeFormation;
          }

          if (awayLineupPlayers.length === 0 && ysLineup.awayPlayers.length >= 8) {
            awayLineupPlayers = ysLineup.awayPlayers;
          } else if (ysLineup.awayPlayers.length >= 8) {
            awayLineupPlayers = enrichFromYs(awayLineupPlayers, ysLineup.awayPlayers);
            if (ysLineup.awayFormation) awayFormation = ysLineup.awayFormation;
          }

          homeBenchPlayers = enrichBenchFromYs(homeBenchPlayers, ysLineup.homeBench, homeLineupPlayers);
          awayBenchPlayers = enrichBenchFromYs(awayBenchPlayers, ysLineup.awayBench, awayLineupPlayers);

          if (
            lineupStatus === 'unavailable' &&
            (homeLineupPlayers.length > 0 || awayLineupPlayers.length > 0)
          ) {
            lineupStatus = ysLineup.status;
          }
        }
      }
    } catch {
      // Leave unavailable if not published
    }
  }

  // Ensure FilGoal lineups still split by formation if Yalla Shoot wasn't matched
  homeLineupPlayers = applyFormationLineIndices(homeLineupPlayers, homeFormation);
  awayLineupPlayers = applyFormationLineIndices(awayLineupPlayers, awayFormation);

  // Cross-link substitution events with bench players (so every substitute who entered shows who they replaced)
  const linkBenchWithSubs = (
    bench: LiveLineupPlayer[],
    starters: LiveLineupPlayer[],
    side: 'home' | 'away'
  ): LiveLineupPlayer[] => {
    const teamSubs = sortedEvents.filter((e) => e.type === 'sub' && e.teamSide === side);
    if (teamSubs.length === 0) return bench;
    const out = bench.map((bp) => ({...bp}));
    const resolveFullOutName = (rawOut?: string): string | undefined => {
      if (!rawOut) return undefined;
      const starterMatch = starters.find((st) => playersMatch(st.name, rawOut));
      return starterMatch ? starterMatch.name : rawOut;
    };

    for (const subEv of teamSubs) {
      const idx = out.findIndex((bp) => playersMatch(bp.name, subEv.player));
      const fullOut = resolveFullOutName(subEv.playerOut);
      if (idx >= 0) {
        out[idx] = {
          ...out[idx],
          subInMinute: out[idx].subInMinute ?? subEv.minute,
          subInExtraMinute: out[idx].subInExtraMinute ?? subEv.extraMinute,
          replacedPlayer: fullOut ?? out[idx].replacedPlayer,
        };
      } else {
        // Also avoid adding if they were accidentally matched as starter; otherwise append to bench
        const isStarter = starters.some((st) => playersMatch(st.name, subEv.player));
        if (!isStarter) {
          out.push({
            name: subEv.player,
            subInMinute: subEv.minute,
            subInExtraMinute: subEv.extraMinute,
            replacedPlayer: fullOut,
          });
        }
      }
    }
    return out;
  };

  homeBenchPlayers = linkBenchWithSubs(homeBenchPlayers, homeLineupPlayers, 'home');
  awayBenchPlayers = linkBenchWithSubs(awayBenchPlayers, awayLineupPlayers, 'away');

  // Unused `squad` parameter kept only for player photo resolution if needed
  void squad;

  const highlightVideo = isFinished
    ? await resolveMatchHighlightVideo({
        filgoalId,
        matchHtml: html,
        homeName: fgHomeName || 'الأهلي',
        awayName: fgAwayName || '',
        homeScore: effectiveHomeScore,
        awayScore: effectiveAwayScore,
      })
    : undefined;

  const isMatchLiveNow = !isFinished && effectiveStatusIndicator === 2;
  const matchVideos = await resolveMatchVideos({
    filgoalId,
    competition: fgCompetitionName || round || '',
    homeName: fgHomeName || 'الأهلي',
    awayName: fgAwayName || '',
    homeScore: effectiveHomeScore,
    awayScore: effectiveAwayScore,
    isFinished,
    isLive: isMatchLiveNow,
    highlightVideo: highlightVideo ?? null,
  });

  const detail: LiveMatchDetail = {
    filgoalId,
    round: round || undefined,
    referee,
    varReferee,
    channel,
    stadium,
    homeCoach,
    awayCoach,
    homeScore: effectiveHomeScore,
    awayScore: effectiveAwayScore,
    matchStatusName: effectiveStatusName,
    matchStatusIndicator: isFinished ? 3 : effectiveStatusIndicator,
    liveMinute: isFinished ? 'انتهت' : liveMinute,
    isLive: isMatchLiveNow,
    timeElapsedBeforeStatus:
      typeof rawStatus?.TimeElapsedBeforeStatus === 'number'
        ? rawStatus.TimeElapsedBeforeStatus
        : undefined,
    statusStartAt: rawStatus?.StartAt || undefined,
    isCounterEnabled: Boolean(rawStatus?.IsCounterEnabled),
    events: sortedEvents,
    highlights,
    highlightVideo: highlightVideo ?? undefined,
    videos: matchVideos,
    lineupStatus,
    homeFormation,
    awayFormation,
    homeLineupPlayers,
    awayLineupPlayers,
    homeBenchPlayers,
    awayBenchPlayers,
    stats: matchStats,
    homeRating:
      effectiveHomeScore !== undefined && effectiveAwayScore !== undefined
        ? effectiveHomeScore > effectiveAwayScore
          ? 7.6
          : effectiveHomeScore === effectiveAwayScore
            ? 7.0
            : 6.4
        : undefined,
    awayRating:
      effectiveHomeScore !== undefined && effectiveAwayScore !== undefined
        ? effectiveAwayScore > effectiveHomeScore
          ? 7.5
          : effectiveHomeScore === effectiveAwayScore
            ? 7.0
            : 6.3
        : undefined,
  };

  matchDetailCache.set(filgoalId, {data: detail, updatedAt: Date.now()});
  return detail;
}

// ============================================================
// Caches & Auto-Sync Background Scheduler
// ============================================================
const NEWS_TTL_MS = 2 * 60 * 1000;
const NEWS_MIN_REFRESH_GAP_MS = 15 * 1000;
const CLUB_TTL_MS = 45 * 1000;
const CLUB_MIN_REFRESH_GAP_MS = 10 * 1000;
const DATA_DIR = path.resolve(__dirname, '.data');
const FEEDS_CACHE_FILE = path.join(DATA_DIR, 'feeds-cache.json');
const FEEDS_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FEEDS_CACHE_CLUB_VERSION = 2;

interface PersistedFeedsCache {
  savedAt?: number;
  clubCacheVersion?: number;
  newsCache?: NewsCache;
  clubCache?: ClubLivePayload;
}

function loadFeedsCacheFromDisk(): PersistedFeedsCache {
  try {
    if (!fs.existsSync(FEEDS_CACHE_FILE)) return {};
    const raw = fs.readFileSync(FEEDS_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistedFeedsCache;
    if (!parsed || typeof parsed !== 'object') return {};
    if (typeof parsed.savedAt === 'number' && Date.now() - parsed.savedAt > FEEDS_CACHE_MAX_AGE_MS) {
      return {};
    }
    if (parsed.clubCacheVersion !== FEEDS_CACHE_CLUB_VERSION) {
      return {savedAt: parsed.savedAt, newsCache: parsed.newsCache};
    }
    return parsed;
  } catch {
    return {};
  }
}

const initialFeedsCache = loadFeedsCacheFromDisk();
let saveFeedsCacheTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSaveFeedsCache(): void {
  if (saveFeedsCacheTimer) return;
  saveFeedsCacheTimer = setTimeout(() => {
    saveFeedsCacheTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, {recursive: true, mode: 0o700});
      const data: PersistedFeedsCache = {
        savedAt: Date.now(),
        clubCacheVersion: FEEDS_CACHE_CLUB_VERSION,
        newsCache: newsCache ?? undefined,
        clubCache: clubCache ?? undefined,
      };
      const tmp = `${FEEDS_CACHE_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data), {encoding: 'utf8', mode: 0o600});
      fs.renameSync(tmp, FEEDS_CACHE_FILE);
    } catch {
      // Ignore disk cache write errors
    }
  }, 1000);
}

let newsCache: NewsCache | null = initialFeedsCache.newsCache ?? null;
let newsLastAttemptMs = 0;
let newsInFlight: Promise<NewsCache> | null = null;

async function refreshNewsCache(force = false): Promise<NewsCache> {
  const now = Date.now();
  if (newsCache && !force && now - new Date(newsCache.updatedAt).getTime() < NEWS_TTL_MS) {
    return newsCache;
  }
  if (newsCache && force && now - newsLastAttemptMs < NEWS_MIN_REFRESH_GAP_MS) {
    return newsCache;
  }
  if (newsInFlight) return newsInFlight;

  newsLastAttemptMs = now;
  newsInFlight = (async () => {
    const [fgSettled, ytSettled, ...rssSettled] = await Promise.allSettled([
      fetchFilGoalNewsFull(),
      fetchJournalistYouTubeNews(),
      ...ALLOWED_RSS_FEEDS.map((f) => fetchRssFeed(f)),
    ]);

    const allItems: LiveNewsArticle[] = [];
    const fetchedFrom: string[] = [];

    if (fgSettled.status === 'fulfilled' && fgSettled.value.length > 0) {
      allItems.push(...fgSettled.value);
      fetchedFrom.push('في الجول (نص كامل)');
    }

    if (ytSettled.status === 'fulfilled' && ytSettled.value.length > 0) {
      allItems.push(...ytSettled.value);
      fetchedFrom.push('قنوات الصحفيين والإعلاميين (فيديو داخل التطبيق)');
    }

    rssSettled.forEach((result, idx) => {
      if (result.status === 'fulfilled' && result.value.length > 0) {
        allItems.push(...result.value);
        fetchedFrom.push(ALLOWED_RSS_FEEDS[idx].label);
      }
    });

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();
    const seenUrls = new Set<string>();
    const deduped: LiveNewsArticle[] = [];

    for (const item of allItems) {
      if (now - new Date(item.publishedAt).getTime() > SEVEN_DAYS_MS) continue;
      if (!item.videoEmbedUrl && item.body.join(' ').trim().length < 60) continue;
      const tKey = normalizeTitleKey(item.title);
      if (seenIds.has(item.id) || seenTitles.has(tKey) || seenUrls.has(item.sourceUrl)) continue;
      seenIds.add(item.id);
      seenTitles.add(tKey);
      seenUrls.add(item.sourceUrl);
      deduped.push(item);
    }

    deduped.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    const trimmed = deduped.slice(0, 95);
    const featIdx = trimmed.findIndex((a) => Boolean(a.image));
    if (featIdx >= 0) trimmed[featIdx] = {...trimmed[featIdx], featured: true};
    else if (trimmed[0]) trimmed[0] = {...trimmed[0], featured: true};

    const sourceCounts = new Map<string, number>();
    for (const art of trimmed) {
      sourceCounts.set(art.sourceName, (sourceCounts.get(art.sourceName) ?? 0) + 1);
    }
    const sources = Array.from(sourceCounts.entries())
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count);

    const payload: NewsCache = {
      articles: trimmed,
      sources,
      updatedAt: new Date().toISOString(),
      fetchedFrom,
    };

    if (trimmed.length > 0) {
      newsCache = payload;
      scheduleSaveFeedsCache();
      await notifyNewNewsArticles(trimmed);
    } else if (!newsCache) throw new Error('تعذر جلب الأخبار الكاملة من المصادر حالياً.');

    return newsCache;
  })().finally(() => {
    newsInFlight = null;
  });

  return newsInFlight;
}

let clubCache: ClubLivePayload | null = initialFeedsCache.clubCache ?? null;
let clubLastAttemptMs = 0;
let clubInFlight: Promise<ClubLivePayload> | null = null;

interface FilgoalJsonMatch {
  Id?: number;
  Date?: string;
  ChampionshipName?: string;
  WeekOrRound?: string;
  RoundName?: string;
  HomeTeamId?: number;
  HomeTeamName?: string;
  HomeTeamLogoUrl?: string;
  AwayTeamId?: number;
  AwayTeamName?: string;
  AwayTeamLogoUrl?: string;
  HomeScore?: number | null;
  AwayScore?: number | null;
  StadiumName?: string | null;
  RefereeName?: string | null;
  HomeTeamCoachName?: string | null;
  AwayTeamCoachName?: string | null;
  TvCoverage?: Array<{TvChannelName?: string; ChannelName?: string}> | null;
}

function formatJsonIsoDateCairo(rawDate?: string): {isoDate: string; dateLabel: string; timeLabel: string} {
  if (!rawDate) {
    return {isoDate: '', dateLabel: 'قريباً', timeLabel: 'يُحدد لاحقاً'};
  }
  const normalized = rawDate.includes('Z') || /[+-]\d{2}:\d{2}$/.test(rawDate)
    ? rawDate
    : `${rawDate}+02:00`;
  const dt = new Date(normalized);
  if (Number.isNaN(dt.getTime())) {
    return {isoDate: '', dateLabel: rawDate.slice(0, 10), timeLabel: 'يُحدد لاحقاً'};
  }
  let dateLabel = rawDate.slice(0, 10);
  let timeLabel = 'يُحدد لاحقاً';
  try {
    dateLabel = new Intl.DateTimeFormat('ar-EG', {
      timeZone: 'Africa/Cairo',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(dt);
    const timeMatch = rawDate.match(/T(\d{2}):(\d{2})/);
    if (timeMatch) {
      timeLabel = `${timeMatch[1]}:${timeMatch[2]} بتوقيت القاهرة`;
    } else {
      const hm = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Cairo',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(dt);
      timeLabel = `${hm} بتوقيت القاهرة`;
    }
  } catch {
    // Keep ISO date fallback
  }
  return {isoDate: normalized, dateLabel, timeLabel};
}

function mapFilgoalJsonMatch(m: FilgoalJsonMatch, status: 'upcoming' | 'finished'): LiveMatchItem | null {
  const homeName = (m.HomeTeamName ?? '').trim();
  const awayName = (m.AwayTeamName ?? '').trim();
  if (!homeName || !awayName) return null;
  if (/^[\s.\-_•·]+$/.test(homeName) || /^[\s.\-_•·]+$/.test(awayName)) return null;

  const competition = normalizeCompetition(m.ChampionshipName ?? '');
  const dateInfo = formatJsonIsoDateCairo(m.Date);
  const filgoalId = m.Id ? String(m.Id) : undefined;
  const homeLogoUrl = m.HomeTeamLogoUrl
    ? sanitizeExternalUrl(m.HomeTeamLogoUrl) ?? undefined
    : m.HomeTeamId
      ? `https://semedia.filgoal.com/Photos/Team/Medium/${m.HomeTeamId}.png`
      : undefined;
  const awayLogoUrl = m.AwayTeamLogoUrl
    ? sanitizeExternalUrl(m.AwayTeamLogoUrl) ?? undefined
    : m.AwayTeamId
      ? `https://semedia.filgoal.com/Photos/Team/Medium/${m.AwayTeamId}.png`
      : undefined;

  const tvChannel =
    m.TvCoverage?.[0]?.TvChannelName ||
    m.TvCoverage?.[0]?.ChannelName ||
    defaultChannelForComp(competition);

  const isHomeAhly = m.HomeTeamId === 1 || (/الأهلي|الاهلي/.test(homeName) && !/البنك/.test(homeName));
  const isAwayAhly = m.AwayTeamId === 1 || (/الأهلي|الاهلي/.test(awayName) && !/البنك/.test(awayName));

  return {
    id: filgoalId ? `fg-m-${filgoalId}` : `fg-json-${status}-${homeName}-${awayName}-${m.Date ?? ''}`,
    filgoalId,
    status,
    competition,
    round: (m.WeekOrRound || m.RoundName || m.ChampionshipName || competition).trim(),
    dateLabel: dateInfo.dateLabel,
    timeLabel: status === 'finished' ? 'انتهت' : dateInfo.timeLabel,
    isoDate: dateInfo.isoDate,
    stadium: (m.StadiumName || 'يُحدد لاحقاً').trim(),
    channel: tvChannel,
    referee: m.RefereeName ? m.RefereeName.trim() : undefined,
    homeCoach: m.HomeTeamCoachName ? m.HomeTeamCoachName.trim() : undefined,
    awayCoach: m.AwayTeamCoachName ? m.AwayTeamCoachName.trim() : undefined,
    homeTeam: {name: homeName, logoUrl: homeLogoUrl, isAhly: isHomeAhly},
    awayTeam: {name: awayName, logoUrl: awayLogoUrl, isAhly: isAwayAhly},
    homeScore: status === 'finished' ? Number(m.HomeScore ?? 0) : undefined,
    awayScore: status === 'finished' ? Number(m.AwayScore ?? 0) : undefined,
    summary:
      status === 'finished'
        ? `انتهت مباراة ${homeName} و${awayName} ضمن ${competition}.`
        : `مواجهة مرتقبة بين ${homeName} و${awayName} ضمن ${competition}.`,
  };
}

async function fetchFilgoalAjaxMatches(isResults: boolean, startDateIso = '2026-07-01'): Promise<LiveMatchItem[]> {
  const status: 'upcoming' | 'finished' = isResults ? 'finished' : 'upcoming';
  const collected: LiveMatchItem[] = [];
  const ajaxHeaders = {...FETCH_HEADERS, 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json'};

  const fetchPage = async (page: number): Promise<FilgoalJsonMatch[]> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(
        `https://www.filgoal.com/teams/1/matches?isResults=${isResults}&pageNumber=${page}`,
        {signal: controller.signal, headers: ajaxHeaders}
      );
      if (!res.ok) return [];
      const parsed = await res.json();
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    } finally {
      clearTimeout(timeout);
    }
  };

  // Start from page 1 (never skip page 1) and fetch in parallel batches to keep response quick
  const pages = isResults ? [1, 2, 3, 4] : [1, 2, 3, 4, 5];
  const batches = await Promise.all(pages.map(fetchPage));
  for (const data of batches) {
    if (data.length === 0) continue;
    for (const rawMatch of data) {
      if (isResults && rawMatch.Date && rawMatch.Date.slice(0, 10) < startDateIso) {
        continue;
      }
      const mapped = mapFilgoalJsonMatch(rawMatch, status);
      if (mapped) collected.push(mapped);
    }
  }

  return collected;
}

function getOpponentName(m: LiveMatchItem): string {
  return m.homeTeam.isAhly ? m.awayTeam.name : m.homeTeam.name;
}

function sortMatchesChronological(items: LiveMatchItem[], sortDir: 'asc' | 'desc'): LiveMatchItem[] {
  return items.slice().sort((a, b) => {
    const rawA = a.isoDate ? new Date(a.isoDate).getTime() : NaN;
    const rawB = b.isoDate ? new Date(b.isoDate).getTime() : NaN;
    const ta = Number.isFinite(rawA)
      ? rawA
      : sortDir === 'asc'
        ? Number.MAX_SAFE_INTEGER
        : 0;
    const tb = Number.isFinite(rawB)
      ? rawB
      : sortDir === 'asc'
        ? Number.MAX_SAFE_INTEGER
        : 0;
    return sortDir === 'asc' ? ta - tb : tb - ta;
  });
}

function mergeMatchesUnique(primary: LiveMatchItem[], extra: LiveMatchItem[], sortDir: 'asc' | 'desc'): LiveMatchItem[] {
  const byId = new Map<string, LiveMatchItem>();
  for (const m of [...primary, ...extra]) {
    const key = m.filgoalId || m.id;
    const prev = byId.get(key);
    if (!prev) {
      byId.set(key, m);
    } else {
      // Prefer richer JSON metadata (referee, coaches, round, stadium)
      byId.set(key, {
        ...prev,
        ...m,
        referee: m.referee || prev.referee,
        homeCoach: m.homeCoach || prev.homeCoach,
        awayCoach: m.awayCoach || prev.awayCoach,
        stadium: m.stadium && m.stadium !== 'يُحدد لاحقاً' ? m.stadium : prev.stadium,
        round: m.round || prev.round,
        homeTeam: {...prev.homeTeam, logoUrl: m.homeTeam.logoUrl || prev.homeTeam.logoUrl},
        awayTeam: {...prev.awayTeam, logoUrl: m.awayTeam.logoUrl || prev.awayTeam.logoUrl},
      });
    }
  }
  return sortMatchesChronological(Array.from(byId.values()), sortDir);
}

function mergeFotmobWithFilgoal(
  fotmobList: LiveMatchItem[],
  filgoalList: LiveMatchItem[],
  sortDir: 'asc' | 'desc'
): LiveMatchItem[] {
  if (fotmobList.length === 0) {
    return mergeMatchesUnique(filgoalList, [], sortDir);
  }

  const fgPool = mergeMatchesUnique(filgoalList, [], sortDir);
  const usedFgIndices = new Set<number>();

  const sameFixture = (fm: LiveMatchItem, fg: LiveMatchItem): boolean => {
    if (!teamNamesMatch(getOpponentName(fm), getOpponentName(fg))) return false;
    const fmTs = fm.isoDate ? new Date(fm.isoDate).getTime() : NaN;
    const fgTs = fg.isoDate ? new Date(fg.isoDate).getTime() : NaN;
    if (!Number.isFinite(fmTs) || !Number.isFinite(fgTs)) return true;
    return Math.abs(fmTs - fgTs) <= 60 * 60 * 60 * 1000;
  };

  const enriched: LiveMatchItem[] = fotmobList.map((fm) => {
    let bestIdx = -1;
    let bestDiff = Infinity;
    const fmTs = fm.isoDate ? new Date(fm.isoDate).getTime() : NaN;
    for (let i = 0; i < fgPool.length; i++) {
      if (usedFgIndices.has(i)) continue;
      if (!sameFixture(fm, fgPool[i])) continue;
      const fgTs = fgPool[i].isoDate ? new Date(fgPool[i].isoDate).getTime() : NaN;
      const diff = Number.isFinite(fmTs) && Number.isFinite(fgTs) ? Math.abs(fmTs - fgTs) : 0;
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx < 0) return fm;
    usedFgIndices.add(bestIdx);
    const fg = fgPool[bestIdx];
    const fmTbdTime = fm.timeLabel === 'يُحدد لاحقاً' && fg.timeLabel && fg.timeLabel !== 'يُحدد لاحقاً';

    return {
      ...fm,
      filgoalId: fg.filgoalId || fm.filgoalId,
      round: fg.round && fg.round !== fg.competition ? fg.round : fm.round,
      stadium: fg.stadium && fg.stadium !== 'يُحدد لاحقاً' ? fg.stadium : fm.stadium,
      channel: fg.channel || fm.channel,
      referee: fg.referee || fm.referee,
      homeCoach: fg.homeCoach || fm.homeCoach,
      awayCoach: fg.awayCoach || fm.awayCoach,
      isoDate: fmTbdTime && fg.isoDate ? fg.isoDate : fm.isoDate,
      dateLabel: fmTbdTime && fg.dateLabel ? fg.dateLabel : fm.dateLabel,
      timeLabel: fmTbdTime ? fg.timeLabel : fm.timeLabel,
    };
  });

  // Include any extra FilGoal match not present on FotMob
  for (let i = 0; i < fgPool.length; i++) {
    if (usedFgIndices.has(i)) continue;
    const fg = fgPool[i];
    if (!enriched.some((fm) => sameFixture(fm, fg))) {
      enriched.push(fg);
    }
  }

  return sortMatchesChronological(enriched, sortDir);
}

const FOTMOB_TTL_MS = 10 * 60 * 1000;
const FOTMOB_MIN_REFRESH_GAP_MS = 2 * 60 * 1000;
let fotmobCache: LiveAdvancedStats | null = null;
let fotmobLastAttemptMs = 0;
let fotmobInFlight: Promise<LiveAdvancedStats | undefined> | null = null;

async function fetchFotmobAdvancedStats(force = false): Promise<LiveAdvancedStats | undefined> {
  const now = Date.now();
  if (
    fotmobCache &&
    !force &&
    now - new Date(fotmobCache.updatedAt).getTime() < FOTMOB_TTL_MS
  ) {
    return fotmobCache;
  }
  if (fotmobCache && force && now - fotmobLastAttemptMs < FOTMOB_MIN_REFRESH_GAP_MS) {
    return fotmobCache;
  }
  if (fotmobInFlight) return fotmobInFlight;

  fotmobLastAttemptMs = now;
  fotmobInFlight = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 14000);
      let html = '';
      try {
        const res = await fetch('https://www.fotmob.com/teams/101745/stats/al-ahly-sc', {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        if (!res.ok) return fotmobCache ?? undefined;
        html = await res.text();
      } finally {
        clearTimeout(timer);
      }

      const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (!m) return fotmobCache ?? undefined;
      const data = JSON.parse(m[1]);
      const team = data?.props?.pageProps?.fallback?.['team-101745'];
      const st = team?.stats;
      if (!st || !Array.isArray(st.teams)) return fotmobCache ?? undefined;

      const seasonObj = Array.isArray(st.tournamentSeasons) ? st.tournamentSeasons[0] : undefined;
      const season = String(seasonObj?.season || '2026/2027');
      const leagueName = String(seasonObj?.leagueName || 'Premier League');

      const tableRows: any[] = team?.table?.[0]?.data?.table?.all || [];
      const ahlyRow = tableRows.find((r) => Number(r?.id) === 101745);
      const matchesPlayed = Number(ahlyRow?.played) || 0;
      const scoresMatch = String(ahlyRow?.scoresStr || '').match(/(\d+)\s*-\s*(\d+)/);
      const goalsFor = scoresMatch ? Number(scoresMatch[1]) : 0;
      const goalsAgainst = scoresMatch ? Number(scoresMatch[2]) : 0;

      const metrics: Record<string, LiveAdvancedStatMetric> = {};
      for (const item of st.teams) {
        const key = String(item?.stat || '').trim();
        if (!key) continue;
        const participant =
          item?.participant && Number(item.participant.teamId) === 101745
            ? item.participant
            : Array.isArray(item?.topThree)
              ? item.topThree.find((t: any) => Number(t?.teamId) === 101745)
              : undefined;
        const rawVal = Number(participant?.value ?? participant?.stat?.value);
        if (!Number.isFinite(rawVal)) continue;

        const leader = Array.isArray(item?.topThree) ? item.topThree[0] : undefined;
        metrics[key] = {
          key,
          value: rawVal,
          rank: Number(participant?.rank) || undefined,
          leaderName: leader?.name ? String(leader.name) : undefined,
          leaderValue: Number.isFinite(Number(leader?.value)) ? Number(leader.value) : undefined,
        };
      }

      const payload: LiveAdvancedStats = {
        season,
        leagueName,
        matchesPlayed,
        goalsFor,
        goalsAgainst,
        possessionAvg: metrics.possession_percentage_team,
        xgFor: metrics.expected_goals_team,
        xgAgainst: metrics.expected_goals_conceded_team,
        xgDiff: metrics._xg_diff_team,
        rating: metrics.rating_team,
        metrics,
        sourceLabel: `FotMob · الدوري المصري ${season}`,
        updatedAt: new Date().toISOString(),
      };

      if (!payload.possessionAvg && !payload.xgFor) {
        return fotmobCache ?? undefined;
      }

      fotmobCache = payload;
      return payload;
    } catch {
      return fotmobCache ?? undefined;
    } finally {
      fotmobInFlight = null;
    }
  })();

  return fotmobInFlight;
}

let fotmobAssistsCache: {items: Array<{name: string; assists: number}>; updatedAtMs: number} | null = null;

async function fetchFotmobPlayerAssists(force = false): Promise<Array<{name: string; assists: number}>> {
  if (
    !force &&
    fotmobAssistsCache &&
    Date.now() - fotmobAssistsCache.updatedAtMs < FOTMOB_TTL_MS
  ) {
    return fotmobAssistsCache.items;
  }

  try {
    let fetchAllUrl = 'https://data.fotmob.com/stats/519/season/1000000504/goal_assist.json';
    const fallbackItems: Array<{name: string; assists: number}> = [];

    const statsHtml = await fetchTextSafe('https://www.fotmob.com/teams/101745/stats/al-ahly-sc', 9000);
    if (statsHtml) {
      const m = statsHtml.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
      if (m) {
        const data = JSON.parse(m[1]);
        const playersStats: any[] = data?.props?.pageProps?.fallback?.['team-101745']?.stats?.players ?? [];
        const assistStat = playersStats.find(
          (p) => p?.name === 'goal_assist' || p?.localizedTitleId === 'goal_assist_title'
        );
        if (assistStat?.fetchAllUrl) {
          fetchAllUrl = String(assistStat.fetchAllUrl);
        }
        for (const t of assistStat?.topThree ?? []) {
          if (Number(t?.teamId) === 101745 && t?.name && Number(t?.value) > 0) {
            fallbackItems.push({name: String(t.name), assists: Number(t.value)});
          }
        }
      }
    }

    const jsonStr = await fetchTextSafe(fetchAllUrl, 8000);
    if (jsonStr) {
      const parsed = JSON.parse(jsonStr);
      const list: any[] = parsed?.TopLists?.[0]?.StatList ?? [];
      const ahlyAssists = list
        .filter((r) => Number(r?.TeamId) === 101745 && r?.ParticipantName && Number(r?.StatValue) > 0)
        .map((r) => ({name: String(r.ParticipantName), assists: Number(r.StatValue)}));
      if (ahlyAssists.length > 0) {
        fotmobAssistsCache = {items: ahlyAssists, updatedAtMs: Date.now()};
        return ahlyAssists;
      }
    }

    if (fallbackItems.length > 0) {
      fotmobAssistsCache = {items: fallbackItems, updatedAtMs: Date.now()};
      return fallbackItems;
    }
    return fotmobAssistsCache?.items ?? [];
  } catch {
    return fotmobAssistsCache?.items ?? [];
  }
}

const PLAYER_AR_EN_ALIASES: Array<{ar: RegExp; en: RegExp}> = [
  {ar: /زيزو/, en: /\bzizo\b/i},
  {ar: /بن\s*شرقي|بنشرقي/, en: /bencharki/i},
  {ar: /محمد هاني/, en: /mohamed\s*hany/i},
  {ar: /بن\s*جديدة|بنجديدة/, en: /benjdida/i},
  {ar: /الشحات/, en: /shahat/i},
  {ar: /مروان عطية/, en: /marwan\s*attia/i},
  {ar: /توفيق محمد/, en: /tawfik/i},
  {ar: /كوكا/, en: /koka/i},
  {ar: /أفشة|افشة/, en: /afsha/i},
  {ar: /محمود صلاح/, en: /mahmoud\s*salah/i},
  {ar: /عاشور/, en: /ashour/i},
  {ar: /طاهر/, en: /taher/i},
  {ar: /ياسر إبراهيم|ياسر ابراهيم/, en: /yasser\s*ibrahim/i},
  {ar: /أشرف داري|اشرف داري/, en: /\bdari\b/i},
  {ar: /علي محمود/, en: /ali\s*mahmoud/i},
  {ar: /الساعي/, en: /saeey|saey/i},
  {ar: /هادي رياض/, en: /reyad|riad/i},
  {ar: /بقرار/, en: /bakrar/i},
  {ar: /معوض/, en: /moawad/i},
  {ar: /أقطاي|اقطاي/, en: /aqtay|oktay/i},
  {ar: /محمد شريف/, en: /sherif/i},
  {ar: /ربيعة/, en: /rabia/i},
  {ar: /كريم فؤاد/, en: /fouad/i},
  {ar: /وسام/, en: /wessam/i},
  {ar: /تريزيجيه/, en: /trezeguet/i},
];

function resolvePlayerAssists(
  playerName: string,
  fmAssists: Array<{name: string; assists: number}>,
  ykAssists: LiveTeamLeaderRow[]
): number {
  let best = 0;

  for (const row of ykAssists) {
    if (playersMatch(playerName, row.player)) {
      best = Math.max(best, Number(row.value) || 0);
    }
  }

  for (const fm of fmAssists) {
    const matched = PLAYER_AR_EN_ALIASES.some(
      (rule) => rule.ar.test(playerName) && rule.en.test(fm.name)
    );
    if (matched) {
      best = Math.max(best, fm.assists);
    }
  }

  return best;
}

async function refreshClubLiveCache(force = false): Promise<ClubLivePayload> {
  const now = Date.now();
  if (clubCache && !force && now - new Date(clubCache.updatedAt).getTime() < CLUB_TTL_MS) {
    return clubCache;
  }
  if (clubCache && force && now - clubLastAttemptMs < CLUB_MIN_REFRESH_GAP_MS) {
    return clubCache;
  }
  if (clubInFlight) return clubInFlight;

  clubLastAttemptMs = now;
  clubInFlight = (async () => {
    const parseYallakoraTeamLeaders = (html: string): LiveTeamLeaders | undefined => {
      const parseSection = (heading: string): LiveTeamLeaderRow[] => {
        const headingIdx = html.indexOf(`<h3>${heading}</h3>`);
        if (headingIdx < 0) return [];
        const slice = html.slice(headingIdx, headingIdx + 12000);
        const ulMatch = slice.match(/<ul>([\s\S]*?)<\/ul>/i);
        if (!ulMatch) return [];
        const rows: LiveTeamLeaderRow[] = [];
        const liMatches = ulMatch[1].match(/<li>[\s\S]*?<\/li>/gi) || [];
        for (const li of liMatches) {
          const rankM = li.match(/<p class="rank">\s*(\d+)\s*<\/p>/i);
          const nameM = li.match(/<div class="name">[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i);
          const numM = li.match(/<div class="num">[\s\S]*?<p>\s*([\d,]+)\s*<\/p>/i);
          const imgM = li.match(/<img[^>]+src="([^"]+)"/i);
          const player = nameM ? stripHtmlTags(nameM[1]).trim() : '';
          const value = numM ? Number(numM[1].replace(/,/g, '')) : 0;
          if (!player || value <= 0) continue;
          const photoUrl = imgM?.[1]?.trim();
          rows.push({
            rank: rankM ? Number(rankM[1]) : rows.length + 1,
            player,
            photoUrl: photoUrl && /^https?:\/\//i.test(photoUrl) ? photoUrl : undefined,
            value,
          });
          if (rows.length >= 10) break;
        }
        return rows;
      };
      const assists = parseSection('صانعو الأهداف');
      const minutes = parseSection('مشاركات بالدقائق');
      if (assists.length === 0 && minutes.length === 0) return undefined;
      return {assists, minutes, sourceLabel: 'الدوري المصري · يلا كورة'};
    };

    const [
      leagueHtml,
      confedHtml,
      fixturesHtml,
      resultsHtml,
      scorersHtml,
      yallakoraStatsHtml,
      fotmobSchedule,
      extraFixtures,
      extraResults,
      advancedStats,
      fotmobAssists,
    ] = await Promise.all([
      fetchTextSafe('https://www.filgoal.com/championships/1667/standings/%D8%A7%D9%84%D8%AF%D9%88%D8%B1%D9%8A-%D8%A7%D9%84%D9%85%D8%B5%D8%B1%D9%8A', 5500),
      fetchTextSafe('https://www.filgoal.com/championships/1669/standings/%D9%83%D8%A3%D8%B3-%D8%A7%D9%84%D9%83%D9%88%D9%86%D9%81%D8%AF%D8%B1%D8%A7%D9%84%D9%8A%D8%A9', 5500),
      fetchTextSafe('https://www.filgoal.com/teams/1/matches-fixtures/%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A', 5000),
      fetchTextSafe('https://www.filgoal.com/teams/1/matches-results/%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A', 5000),
      fetchTextSafe('https://www.filgoal.com/teams/1/scorers/%D8%A7%D9%84%D8%A3%D9%87%D9%84%D9%8A', 5500),
      fetchTextSafe('https://www.yallakora.com/egyptian-league/3031/team-stats/1461/%d8%a7%d9%84%d8%a3%d9%87%d9%84%d9%8a', 5500),
      fetchFotmobMatchSchedule(force, '2026-07-01'),
      fetchFilgoalAjaxMatches(false, '2026-07-01'),
      fetchFilgoalAjaxMatches(true, '2026-07-01'),
      fetchFotmobAdvancedStats(force),
      fetchFotmobPlayerAssists(force),
    ]);

    const leagueStandings = leagueHtml ? parseFilgoalStandingsTable(leagueHtml) : [];

    // Extract ALL 4 Confederation Cup groups cleanly
    const africaGroups: LiveStandingGroup[] = [];
    let africaStandings: LiveStandingRow[] = [];
    const defaultGroupNames = [
      'المجموعة الأولى',
      'المجموعة الثانية',
      'المجموعة الثالثة',
      'المجموعة الرابعة',
      'المجموعة الخامسة',
      'المجموعة السادسة',
    ];
    if (confedHtml) {
      const groupHeadings = [
        ...confedHtml.matchAll(/<h[2-4][^>]*>([^<]*مجموع[^<]*)<\/h[2-4]>/gi),
      ].map((m) => stripHtmlTags(m[1]).replace(/^ترتيب\s+/, '').trim());

      const groupTables = confedHtml.split(/class="fg_tbl/i).slice(1);
      const validGroupTables = groupTables
        .map((tbl) => parseFilgoalStandingsTable(tbl))
        .filter((rows) => rows.length >= 2 && rows.length <= 6);

      validGroupTables.forEach((rows, idx) => {
        const hasAhly = rows.some((r) => r.team.isAhly);
        const name = groupHeadings[idx] || defaultGroupNames[idx] || `المجموعة ${idx + 1}`;
        africaGroups.push({name, hasAhly, rows});
        if (hasAhly && africaStandings.length === 0) {
          africaStandings = rows;
        }
      });

      if (africaStandings.length === 0 && africaGroups[0]) {
        africaStandings = africaGroups[0].rows;
      }
    }

    const page1Fixtures = fixturesHtml ? parseFilgoalMatchCards(fixturesHtml, 'upcoming') : [];
    const page1Results = resultsHtml ? parseFilgoalMatchCards(resultsHtml, 'finished') : [];
    const allFilgoalUpcoming = mergeMatchesUnique(page1Fixtures, extraFixtures, 'asc');
    const allFilgoalFinished = mergeMatchesUnique(page1Results, extraResults, 'desc');

    const liveMatches = mergeFotmobWithFilgoal(
      fotmobSchedule.live,
      [...allFilgoalUpcoming, ...allFilgoalFinished],
      'asc'
    ).filter((m) => m.status === 'live');
    let upcomingMatches = mergeFotmobWithFilgoal(
      fotmobSchedule.upcoming,
      allFilgoalUpcoming,
      'asc'
    );
    let finishedMatches = mergeFotmobWithFilgoal(
      fotmobSchedule.finished,
      allFilgoalFinished,
      'desc'
    );
    const rawScorers = scorersHtml ? parseFilgoalScorers(scorersHtml, true) : [];
    const teamLeaders = yallakoraStatsHtml ? parseYallakoraTeamLeaders(yallakoraStatsHtml) : undefined;
    let topScorers = rawScorers
      .map((s) => ({
        ...s,
        assists: resolvePlayerAssists(s.player, fotmobAssists, teamLeaders?.assists ?? []),
      }))
      .sort((a, b) => b.goals - a.goals || b.assists - a.assists || a.matches - b.matches)
      .map((s, idx) => ({...s, rank: idx + 1}));

    // Preserve previous valid sections if a single upstream endpoint transiently failed
    if (finishedMatches.length === 0 && clubCache?.finishedMatches?.length) {
      finishedMatches = sortMatchesChronological(clubCache.finishedMatches, 'desc');
    }
    if (upcomingMatches.length === 0 && clubCache?.upcomingMatches?.length) {
      const finishedKeys = new Set(finishedMatches.map((m) => m.filgoalId || m.id));
      upcomingMatches = sortMatchesChronological(
        clubCache.upcomingMatches.filter((m) => {
          const key = m.filgoalId || m.id;
          if (finishedKeys.has(key)) return false;
          if (!m.isoDate) return true;
          const ts = new Date(m.isoDate).getTime();
          return !Number.isFinite(ts) || ts >= now - 4 * 60 * 60 * 1000;
        }),
        'asc'
      );
    }
    const finalStandings =
      leagueStandings.length > 0 ? leagueStandings : clubCache?.standings ?? [];
    const finalAfricaGroups =
      africaGroups.length > 0 ? africaGroups : clubCache?.africaGroups ?? [];
    const finalAfricaStandings =
      africaStandings.length > 0 ? africaStandings : clubCache?.africaStandings ?? [];
    if (topScorers.length === 0 && clubCache?.topScorers?.length) {
      topScorers = clubCache.topScorers;
    }

    if (
      finalStandings.length === 0 &&
      upcomingMatches.length === 0 &&
      finishedMatches.length === 0
    ) {
      if (clubCache) return clubCache;
      throw new Error('تعذر جلب الترتيب والمباريات الحقيقية من المصادر حالياً.');
    }

    const ahlyRow = finalStandings.find((r) => r.team.isAhly);
    const leagueRoundLabel = ahlyRow
      ? `الدوري المصري · بعد ${ahlyRow.played} مباراة للأهلي`
      : 'الدوري المصري — تحديث مباشر';

    const sources: GroundedSource[] = [
      {title: 'FotMob — جدول ومباريات الأهلي', url: 'https://www.fotmob.com/teams/101745/fixtures/al-ahly-sc'},
      {title: 'في الجول — جدول الدوري', url: 'https://www.filgoal.com/championships/1667/standings/'},
      {title: 'في الجول — كأس الكونفدرالية', url: 'https://www.filgoal.com/championships/1669/standings/'},
      {title: 'يلا كورة — إحصائيات الأهلي', url: 'https://www.yallakora.com/egyptian-league/3031/team-stats/1461/%d8%a7%d9%84%d8%a3%d9%87%d9%84%d9%8a'},
      {title: 'FotMob — الاستحواذ وxG', url: 'https://www.fotmob.com/teams/101745/stats/al-ahly-sc'},
    ];

    const prevAllMatches = [
      ...(clubCache?.liveMatches ?? []),
      ...(clubCache?.upcomingMatches ?? []),
      ...(clubCache?.finishedMatches ?? []),
    ];
    const prevMatchByKey = new Map<string, LiveMatchItem>();
    for (const pm of prevAllMatches) {
      if (pm.id) prevMatchByKey.set(pm.id, pm);
      if (pm.fotmobId) prevMatchByKey.set(`fm-${pm.fotmobId}`, pm);
    }
    const preserveMeta = (m: LiveMatchItem): LiveMatchItem => {
      const prev =
        prevMatchByKey.get(m.id) ?? (m.fotmobId ? prevMatchByKey.get(`fm-${m.fotmobId}`) : undefined);
      if (!prev) return m;
      return {
        ...m,
        filgoalId: m.filgoalId || prev.filgoalId,
        round:
          m.round && m.round !== m.competition
            ? m.round
            : prev.round || m.round,
        stadium:
          m.stadium && m.stadium !== 'يُحدد لاحقاً' && m.stadium !== '—'
            ? m.stadium
            : prev.stadium || m.stadium,
        channel: m.channel || prev.channel,
        referee: m.referee || prev.referee,
      };
    };

    const payload: ClubLivePayload = {
      standings: finalStandings,
      africaStandings: finalAfricaStandings,
      africaGroups: finalAfricaGroups,
      liveMatches: liveMatches.map(preserveMeta),
      upcomingMatches: upcomingMatches.map(preserveMeta),
      finishedMatches: finishedMatches.map(preserveMeta),
      topScorers,
      teamLeaders: teamLeaders ?? clubCache?.teamLeaders,
      advancedStats: advancedStats ?? clubCache?.advancedStats,
      asOfLabel: 'محدّث مباشرة',
      leagueRoundLabel,
      africaGroupLabel: 'كأس الكونفدرالية — جميع المجموعات',
      updatedAt: new Date().toISOString(),
      sources,
    };

    clubCache = payload;
    scheduleSaveFeedsCache();
    await notifyClubMatchChanges(payload);
    return payload;
  })().finally(() => {
    clubInFlight = null;
  });

  return clubInFlight;
}

// ============================================================
// Web Push Notifications (Background Phone Alerts)
// ============================================================
interface PushNotificationPrefs {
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

interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  prefs: PushNotificationPrefs;
  language: 'ar' | 'en';
  updatedAt: number;
}

interface PushMessagePayload {
  title: string;
  body: string;
  icon?: string;
  image?: string;
  badge?: string;
  tag?: string;
  renotify?: boolean;
  vibrate?: number[];
  dir?: 'rtl' | 'ltr';
  lang?: 'ar' | 'en';
  actions?: Array<{action: string; title: string}>;
  data?: {
    matchId?: string;
    matchTab?: 'details' | 'events' | 'lineup' | 'stats';
    articleId?: string;
  };
}

const DEFAULT_PUSH_PREFS: PushNotificationPrefs = {
  matchStartEnd: true,
  halves: true,
  goals: true,
  cards: true,
  penalties: true,
  disallowedGoal: true,
  varReview: true,
  officialLineup: true,
  newNews: true,
};

const PUSH_STATE_FILE = path.join(DATA_DIR, 'push-state.json');

interface PersistedPushState {
  vapidKeys?: {publicKey: string; privateKey: string};
  subscriptions?: StoredPushSubscription[];
  seenNewsIds?: string[];
}

const MAX_PUSH_SUBSCRIPTIONS = 500;
const pushSubscriptions = new Map<string, StoredPushSubscription>();
let newsPushSeeded = false;
const seenPushNewsIds = new Set<string>();

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.googleapis.com',
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.opera.com',
  '.brave.com',
];

function isValidPushEndpoint(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.port && parsed.port !== '443') return false;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || /^(\d+\.){3}\d+$/.test(host) || host.includes(':')) {
      return false;
    }
    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1)
    );
  } catch {
    return false;
  }
}

function sanitizePushPrefs(raw: unknown): PushNotificationPrefs {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    matchStartEnd: typeof src.matchStartEnd === 'boolean' ? src.matchStartEnd : DEFAULT_PUSH_PREFS.matchStartEnd,
    halves: typeof src.halves === 'boolean' ? src.halves : DEFAULT_PUSH_PREFS.halves,
    goals: typeof src.goals === 'boolean' ? src.goals : DEFAULT_PUSH_PREFS.goals,
    cards: typeof src.cards === 'boolean' ? src.cards : DEFAULT_PUSH_PREFS.cards,
    penalties: typeof src.penalties === 'boolean' ? src.penalties : DEFAULT_PUSH_PREFS.penalties,
    disallowedGoal: typeof src.disallowedGoal === 'boolean' ? src.disallowedGoal : DEFAULT_PUSH_PREFS.disallowedGoal,
    varReview: typeof src.varReview === 'boolean' ? src.varReview : DEFAULT_PUSH_PREFS.varReview,
    officialLineup: typeof src.officialLineup === 'boolean' ? src.officialLineup : DEFAULT_PUSH_PREFS.officialLineup,
    newNews: typeof src.newNews === 'boolean' ? src.newNews : DEFAULT_PUSH_PREFS.newNews,
  };
}

function parsePushSubscriptionInput(raw: unknown): {
  endpoint: string;
  keys: {p256dh: string; auth: string};
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!isValidPushEndpoint(obj.endpoint)) return null;
  const keys = obj.keys && typeof obj.keys === 'object' ? (obj.keys as Record<string, unknown>) : null;
  if (!keys) return null;
  const p256dh = typeof keys.p256dh === 'string' ? keys.p256dh.trim() : '';
  const auth = typeof keys.auth === 'string' ? keys.auth.trim() : '';
  if (
    !p256dh ||
    !auth ||
    p256dh.length > 256 ||
    auth.length > 128 ||
    !/^[A-Za-z0-9\-_+/=]+$/.test(p256dh) ||
    !/^[A-Za-z0-9\-_+/=]+$/.test(auth)
  ) {
    return null;
  }
  return {
    endpoint: obj.endpoint.trim(),
    keys: {p256dh, auth},
  };
}

function loadPushStateFromDisk(): PersistedPushState {
  try {
    if (!fs.existsSync(PUSH_STATE_FILE)) return {};
    const raw = fs.readFileSync(PUSH_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistedPushState;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

const persistedStateOnBoot = loadPushStateFromDisk();
const envVapidPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
const envVapidPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
const envAppUrl = (process.env.APP_URL || '').trim();
const defaultVapidSubject =
  envAppUrl.startsWith('https://') ? envAppUrl : 'mailto:notifications@alahlyportal.app';
const vapidSubject = (process.env.VAPID_SUBJECT || defaultVapidSubject).trim();
const hasEnvVapidKeys = Boolean(envVapidPublic && envVapidPrivate);
const diskVapidKeys =
  persistedStateOnBoot.vapidKeys?.publicKey && persistedStateOnBoot.vapidKeys?.privateKey
    ? {
        publicKey: persistedStateOnBoot.vapidKeys.publicKey.trim(),
        privateKey: persistedStateOnBoot.vapidKeys.privateKey.trim(),
      }
    : null;
const hasPersistentVapidKeys = hasEnvVapidKeys || Boolean(diskVapidKeys);
const activeVapidKeys = hasEnvVapidKeys
  ? {publicKey: envVapidPublic, privateKey: envVapidPrivate}
  : diskVapidKeys ?? webpush.generateVAPIDKeys();

if (Array.isArray(persistedStateOnBoot.subscriptions)) {
  for (const item of persistedStateOnBoot.subscriptions.slice(-MAX_PUSH_SUBSCRIPTIONS)) {
    const valid = parsePushSubscriptionInput(item);
    if (!valid) continue;
    pushSubscriptions.set(valid.endpoint, {
      endpoint: valid.endpoint,
      keys: valid.keys,
      prefs: sanitizePushPrefs(item.prefs),
      language: item.language === 'en' ? 'en' : 'ar',
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
    });
  }
}

if (Array.isArray(persistedStateOnBoot.seenNewsIds) && persistedStateOnBoot.seenNewsIds.length > 0) {
  for (const id of persistedStateOnBoot.seenNewsIds.slice(-300)) {
    if (typeof id === 'string' && id) seenPushNewsIds.add(id);
  }
  newsPushSeeded = true;
}

let savePushStateTimer: ReturnType<typeof setTimeout> | null = null;

function writePushStateNow(): void {
  try {
    fs.mkdirSync(DATA_DIR, {recursive: true, mode: 0o700});
    const state: PersistedPushState = {
      vapidKeys: hasEnvVapidKeys ? undefined : activeVapidKeys,
      subscriptions: Array.from(pushSubscriptions.values()).slice(-MAX_PUSH_SUBSCRIPTIONS),
      seenNewsIds: Array.from(seenPushNewsIds).slice(-250),
    };
    const tmpFile = `${PUSH_STATE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state), {encoding: 'utf8', mode: 0o600});
    fs.renameSync(tmpFile, PUSH_STATE_FILE);
  } catch {
    // Ignore read-only filesystem errors cleanly
  }
}

function scheduleSavePushState(immediate = false): void {
  if (immediate) {
    if (savePushStateTimer) {
      clearTimeout(savePushStateTimer);
      savePushStateTimer = null;
    }
    writePushStateNow();
    return;
  }
  if (savePushStateTimer) return;
  savePushStateTimer = setTimeout(() => {
    savePushStateTimer = null;
    writePushStateNow();
  }, 200);
  if (typeof savePushStateTimer.unref === 'function') savePushStateTimer.unref();
}

if (!hasEnvVapidKeys && !diskVapidKeys) {
  writePushStateNow();
}

try {
  webpush.setVapidDetails(vapidSubject, activeVapidKeys.publicKey, activeVapidKeys.privateKey);
} catch (err) {
  console.error('Failed to configure Web Push VAPID details:', err);
}

// Push validation helpers initialized above

function clampPushText(raw: unknown, maxLen: number, preserveNewlines = false): string {
  if (typeof raw !== 'string') return '';
  const cleaned = preserveNewlines
    ? raw
        .replace(/\r/g, '')
        .replace(/\t+/g, ' ')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n')
    : raw.replace(/[\r\n\t]+/g, ' ').trim();
  return cleaned.slice(0, maxLen);
}

const ALLOWED_PUSH_MEDIA_HOST_SUFFIXES = [
  '.filgoal.com',
  '.ysscores.com',
  '.yallakora.com',
  '.fotmob.com',
];

function sanitizePushMediaUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 512) return undefined;
  if (trimmed.startsWith('/icons/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
    if (
      ALLOWED_PUSH_MEDIA_HOST_SUFFIXES.some(
        (suffix) => host.endsWith(suffix) || host === suffix.slice(1)
      )
    ) {
      return parsed.href;
    }
  } catch {
    // Ignore invalid URL
  }
  return undefined;
}

async function sendPushToSubscription(
  sub: StoredPushSubscription,
  payload: PushMessagePayload
): Promise<{ok: boolean; expired?: boolean; error?: string}> {
  const fullPayload: PushMessagePayload = {
    ...payload,
    badge: payload.badge || '/icons/ahly-crest.png?v=9',
    renotify: payload.renotify ?? true,
    vibrate: payload.vibrate || [150, 80, 150],
    dir: sub.language === 'en' ? 'ltr' : 'rtl',
    lang: sub.language === 'en' ? 'en' : 'ar',
  };

  try {
    await webpush.sendNotification(
      {endpoint: sub.endpoint, keys: sub.keys},
      JSON.stringify(fullPayload),
      {TTL: 3600, urgency: 'high'}
    );
    return {ok: true};
  } catch (err: unknown) {
    const statusCode =
      err && typeof err === 'object' && 'statusCode' in err
        ? Number((err as {statusCode?: unknown}).statusCode)
        : 0;
    if (statusCode === 404 || statusCode === 410) {
      pushSubscriptions.delete(sub.endpoint);
      scheduleSavePushState();
      return {ok: false, expired: true, error: 'Push subscription expired'};
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Push delivery failed',
    };
  }
}

async function dispatchWebPush(
  prefKey: keyof PushNotificationPrefs,
  buildPayload: (lang: 'ar' | 'en') => PushMessagePayload
): Promise<void> {
  if (pushSubscriptions.size === 0) return;
  const deliveries: Array<Promise<{ok: boolean}>> = [];
  for (const sub of pushSubscriptions.values()) {
    if (!sub.prefs[prefKey]) continue;
    deliveries.push(sendPushToSubscription(sub, buildPayload(sub.language)));
  }
  if (deliveries.length > 0) {
    await Promise.allSettled(deliveries);
  }
}

async function notifyNewNewsArticles(articles: LiveNewsArticle[]): Promise<void> {
  if (!newsPushSeeded) {
    for (const art of articles) seenPushNewsIds.add(art.id);
    newsPushSeeded = true;
    scheduleSavePushState();
    return;
  }

  const fresh = articles.filter((art) => !seenPushNewsIds.has(art.id));
  for (const art of articles) seenPushNewsIds.add(art.id);
  if (fresh.length === 0) return;

  if (fresh.some((a) => SIGNING_NEWS_RE.test(a.title) && !NON_FOOTBALL_FIRST_TEAM_RE.test(a.title))) {
    void fetchAhlySquad(true).catch(() => {});
  }

  // Keep memory bounded while keeping newest article IDs
  if (seenPushNewsIds.size > 400) {
    const keep = new Set(articles.map((a) => a.id));
    for (const id of seenPushNewsIds) {
      if (!keep.has(id) && seenPushNewsIds.size > 200) seenPushNewsIds.delete(id);
    }
  }
  scheduleSavePushState();

  const newest = fresh[0];
  const articleImg = sanitizePushMediaUrl(newest.image);
  await dispatchWebPush('newNews', (lang) => ({
    title:
      lang === 'en'
        ? `New Article · ${newest.sourceName || newest.category}`
        : `خبر جديد · ${newest.sourceName || newest.category}`,
    body: [newest.title, lang === 'en' ? 'Tap to read full article' : 'اضغط لقراءة الخبر بالكامل']
      .filter(Boolean)
      .join('\n'),
    image: articleImg,
    tag: `ahly-news-${newest.id}`,
    actions: [{action: 'open', title: lang === 'en' ? 'Read Article' : 'قراءة الخبر'}],
    data: {articleId: newest.id},
  }));
}

interface MatchPushSnapshot {
  status: 'upcoming' | 'live' | 'finished';
  homeScore?: number;
  awayScore?: number;
}

let clubPushSeeded = false;
const matchPushSnapshots = new Map<string, MatchPushSnapshot>();

async function notifyClubMatchChanges(payload: ClubLivePayload): Promise<void> {
  const allMatches = [
    ...(payload.liveMatches ?? []),
    ...payload.upcomingMatches,
    ...payload.finishedMatches,
  ];
  if (!clubPushSeeded) {
    for (const m of allMatches) {
      matchPushSnapshots.set(m.id, {
        status: m.status,
        homeScore: m.homeScore,
        awayScore: m.awayScore,
      });
    }
    clubPushSeeded = true;
    return;
  }

  for (const m of allMatches) {
    const prev = matchPushSnapshots.get(m.id);
    matchPushSnapshots.set(m.id, {
      status: m.status,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
    });
    if (!prev) continue;

    if (prev.status === 'upcoming' && m.status === 'finished') {
      const score = `${m.homeScore ?? 0} - ${m.awayScore ?? 0}`;
      await dispatchWebPush('matchStartEnd', (lang) => ({
        title: lang === 'en' ? 'Full Time!' : 'نهاية المباراة!',
        body: [`${m.homeTeam.name} ${score} ${m.awayTeam.name}`, formatPushHint(lang)].join('\n'),
        tag: `ahly-ft-${m.id}`,
        actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
        data: {matchId: m.id, matchTab: 'events'},
      }));
      continue;
    }

    if (
      typeof m.homeScore === 'number' &&
      typeof m.awayScore === 'number' &&
      (prev.homeScore !== m.homeScore || prev.awayScore !== m.awayScore) &&
      (prev.homeScore !== undefined || prev.awayScore !== undefined)
    ) {
      const score = `${m.homeScore} - ${m.awayScore}`;
      await dispatchWebPush('goals', (lang) => ({
        title: lang === 'en' ? 'Goal Update!' : 'هدف في المباراة!',
        body: [`${m.homeTeam.name} ${score} ${m.awayTeam.name}`, formatPushHint(lang)].join('\n'),
        tag: `ahly-goal-${m.id}-${m.homeScore}-${m.awayScore}`,
        actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
        data: {matchId: m.id, matchTab: 'events'},
      }));
    }
  }
}

// ============================================================
// Adaptive Real-Time Match & Lineup Push Watcher
// ============================================================
interface MatchLiveWatchState {
  seeded: boolean;
  lineupStatus: 'official' | 'expected' | 'unavailable';
  phase: 1 | 2 | 3;
  scoreKey: string;
  seenEventKeys: Set<string>;
  lastScorePushKey: string;
}

const matchLiveWatchStates = new Map<string, MatchLiveWatchState>();
let matchWatchTimer: ReturnType<typeof setTimeout> | null = null;
let matchWatchInFlight = false;
let matchWatchTickCount = 0;

function buildWatchEventKey(ev: LiveMatchEvent): string {
  const playerNorm = normMatchTeamName(ev.player || ev.detail || '');
  return `${ev.type}|${ev.teamSide}|${ev.minute}|${ev.extraMinute ?? 0}|${playerNorm}`;
}

function getMatchWatchMode(match: LiveMatchItem, nowMs: number): 'live' | 'lineup' | 'idle' {
  if (match.status === 'live') return 'live';
  const dt = Date.parse(match.isoDate);
  if (!Number.isFinite(dt)) return 'idle';
  const diffMin = (nowMs - dt) / 60000;
  if (diffMin >= -10 && diffMin <= 185) return 'live';
  if (diffMin >= -120 && diffMin < -10) return 'lineup';
  return 'idle';
}

function formatEventMinuteLabel(ev: LiveMatchEvent): string {
  if (!ev.minute && !ev.extraMinute) return '';
  return ev.extraMinute ? `${ev.minute}+${ev.extraMinute}'` : `${ev.minute}'`;
}

function formatEventPlayerPhoto(url?: string): string | undefined {
  if (typeof url === 'string' && /^https:\/\//i.test(url.trim())) {
    return url.trim();
  }
  return undefined;
}

function formatPushHint(lang: 'ar' | 'en', tab: 'events' | 'lineup' = 'events'): string {
  if (tab === 'lineup') {
    return lang === 'en' ? 'Tap to view starting XI' : 'اضغط لعرض التشكيل الرسمي';
  }
  return lang === 'en' ? 'Tap to open match events' : 'اضغط لعرض أحداث المباراة';
}

async function dispatchLiveEventPush(match: LiveMatchItem, ev: LiveMatchEvent, scoreLabel: string): Promise<void> {
  const minLabel = formatEventMinuteLabel(ev);
  const player = (ev.player || '').trim();
  const isHomeAhly = Boolean(match.homeTeam.isAhly);
  const eventIsAhly =
    ev.teamSide === 'home' ? isHomeAhly : ev.teamSide === 'away' ? !isHomeAhly : false;
  const teamLabel =
    ev.teamSide === 'home'
      ? match.homeTeam.name
      : ev.teamSide === 'away'
        ? match.awayTeam.name
        : '';
  const distinctPhoto = formatEventPlayerPhoto(ev.playerPhoto);
  const tagBase = `ahly-ev-${match.id}-${buildWatchEventKey(ev)}`.slice(0, 120);

  if (ev.type === 'goal') {
    await dispatchWebPush('goals', (lang) => ({
      title:
        lang === 'en'
          ? eventIsAhly
            ? `GOAL for Al Ahly!${minLabel ? ` (${minLabel})` : ''}`
            : `Goal${teamLabel ? ` · ${teamLabel}` : ''}${minLabel ? ` (${minLabel})` : ''}`
          : eventIsAhly
            ? `هدف للأهلي!${minLabel ? ` (${minLabel})` : ''}`
            : `هدف${teamLabel ? ` · ${teamLabel}` : ''}${minLabel ? ` (${minLabel})` : ''}`,
      body: [player, scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      icon: distinctPhoto,
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
    return;
  }

  if (ev.type === 'penalty' || ev.type === 'penalty_miss') {
    const scored = ev.type === 'penalty';
    await dispatchWebPush('penalties', (lang) => ({
      title:
        lang === 'en'
          ? `${scored ? 'Penalty Goal!' : 'Missed Penalty'}${minLabel ? ` (${minLabel})` : ''}`
          : `${scored ? 'ركلة جزاء!' : 'ركلة جزاء مهدرة'}${minLabel ? ` (${minLabel})` : ''}`,
      body: [player, scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      icon: distinctPhoto,
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
    return;
  }

  if (ev.type === 'yellow' || ev.type === 'red') {
    const isRed = ev.type === 'red';
    await dispatchWebPush('cards', (lang) => ({
      title:
        lang === 'en'
          ? `${isRed ? 'Red Card' : 'Yellow Card'}${minLabel ? ` (${minLabel})` : ''}`
          : `${isRed ? 'طرد / بطاقة حمراء' : 'بطاقة صفراء'}${minLabel ? ` (${minLabel})` : ''}`,
      body: [player, scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      icon: distinctPhoto,
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
    return;
  }

  if (ev.type === 'var_cancel') {
    await dispatchWebPush('disallowedGoal', (lang) => ({
      title:
        lang === 'en'
          ? `Goal Disallowed (VAR)${minLabel ? ` (${minLabel})` : ''}`
          : `إلغاء هدف (VAR)${minLabel ? ` (${minLabel})` : ''}`,
      body: [player, scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      icon: distinctPhoto,
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
    return;
  }

  if (ev.type === 'var_review') {
    await dispatchWebPush('varReview', (lang) => ({
      title:
        lang === 'en'
          ? `VAR Check${minLabel ? ` (${minLabel})` : ''}`
          : `مراجعة الفار (VAR)${minLabel ? ` (${minLabel})` : ''}`,
      body: [ev.detail || player, scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
    return;
  }

  if (ev.type === 'half') {
    await dispatchWebPush('halves', (lang) => ({
      title: lang === 'en' ? 'Match Period Update' : (ev.detail || 'تحديث الشوط'),
      body: [scoreLabel, formatPushHint(lang)].filter(Boolean).join('\n'),
      tag: tagBase,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
  }
}

async function pollWatchedMatchForPush(match: LiveMatchItem, mode: 'live' | 'lineup'): Promise<void> {
  const prev = matchLiveWatchStates.get(match.id) ?? {
    seeded: false,
    lineupStatus: 'unavailable' as const,
    phase: 1 as const,
    scoreKey: '',
    seenEventKeys: new Set<string>(),
    lastScorePushKey: '',
  };

  let fgDetail: LiveMatchDetail | null = null;
  let ysDetail: YsLiveDetail | null = null;

  const shouldFetchFg = Boolean(
    match.filgoalId &&
      (mode === 'lineup' || prev.lineupStatus !== 'official' || matchWatchTickCount % 2 === 0 || !prev.seeded)
  );

  const tasks: Array<Promise<void>> = [];
  if (shouldFetchFg && match.filgoalId) {
    tasks.push(
      fetchFilgoalMatchDetail(match.filgoalId, true)
        .then((d) => {
          fgDetail = d;
        })
        .catch(() => {})
    );
  }
  if (mode === 'live') {
    tasks.push(
      resolveYsMatchLive({
        home: match.homeTeam.name,
        away: match.awayTeam.name,
        statusHint: match.status,
        roundHint: match.round,
        competitionHint: match.competition,
        expectedFotmobId: match.fotmobId,
      })
        .then((d) => {
          ysDetail = d;
        })
        .catch(() => {})
    );
  }

  await Promise.all(tasks);

  const fg = fgDetail as LiveMatchDetail | null;
  const ys = ysDetail as YsLiveDetail | null;
  if (!fg && !ys) return;

  const currentLineupStatus = fg?.lineupStatus ?? prev.lineupStatus;
  const currentPhase: 1 | 2 | 3 =
    ys?.matchStatusIndicator === 3 || fg?.matchStatusIndicator === 3
      ? 3
      : ys?.matchStatusIndicator === 2 || fg?.matchStatusIndicator === 2
        ? 2
        : prev.phase;
  const homeScore = ys?.homeScore ?? fg?.homeScore;
  const awayScore = ys?.awayScore ?? fg?.awayScore;
  const hasScore = typeof homeScore === 'number' && typeof awayScore === 'number';
  const currentScoreKey = hasScore ? `${homeScore}-${awayScore}` : '';
  const scoreLabel = hasScore
    ? `${match.homeTeam.name} ${homeScore} - ${awayScore} ${match.awayTeam.name}`
    : `${match.homeTeam.name} × ${match.awayTeam.name}`;

  const mergedEvents: LiveMatchEvent[] = [
    ...(ys?.events ?? []),
    ...(fg?.events ?? []),
  ];

  // First sighting of this match: seed silently so we never spam past events
  if (!prev.seeded) {
    const seen = new Set<string>();
    for (const ev of mergedEvents) seen.add(buildWatchEventKey(ev));
    matchLiveWatchStates.set(match.id, {
      seeded: true,
      lineupStatus: currentLineupStatus,
      phase: currentPhase,
      scoreKey: currentScoreKey,
      seenEventKeys: seen,
      lastScorePushKey: currentScoreKey,
    });
    return;
  }

  // 1. Official lineup announced!
  if (prev.lineupStatus !== 'official' && currentLineupStatus === 'official') {
    const formationLabel = fg?.homeFormation || fg?.awayFormation || '';
    await dispatchWebPush('officialLineup', (lang) => ({
      title: lang === 'en' ? 'Official Lineup Announced!' : 'نزل التشكيل الرسمي!',
      body: [
        `${match.homeTeam.name} × ${match.awayTeam.name}${formationLabel ? ` (${formationLabel})` : ''}`,
        formatPushHint(lang, 'lineup'),
      ].join('\n'),
      tag: `ahly-lineup-${match.id}`,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Lineup' : 'عرض التشكيل'}],
      data: {matchId: match.id, matchTab: 'lineup'},
    }));
  }

  // 2. Match start / full time transitions
  if (prev.phase === 1 && currentPhase === 2) {
    await dispatchWebPush('matchStartEnd', (lang) => ({
      title: lang === 'en' ? 'Kick-off!' : 'بداية المباراة!',
      body: [`${match.homeTeam.name} × ${match.awayTeam.name}`, formatPushHint(lang)].join('\n'),
      tag: `ahly-ko-${match.id}`,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
  } else if (prev.phase !== 3 && currentPhase === 3) {
    await dispatchWebPush('matchStartEnd', (lang) => ({
      title: lang === 'en' ? 'Full Time!' : 'نهاية المباراة!',
      body: [scoreLabel, formatPushHint(lang)].join('\n'),
      tag: `ahly-ft-${match.id}`,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
  }

  // 3. New live events (goals, penalties, cards, VAR, halves)
  let dispatchedGoalEvent = false;
  for (const ev of mergedEvents) {
    if (ev.type === 'sub') continue;
    const key = buildWatchEventKey(ev);
    if (prev.seenEventKeys.has(key)) continue;
    prev.seenEventKeys.add(key);
    if (ev.type === 'goal' || ev.type === 'penalty') {
      dispatchedGoalEvent = true;
    }
    await dispatchLiveEventPush(match, ev, scoreLabel);
  }

  // 4. Score changed before event text arrived
  if (
    !dispatchedGoalEvent &&
    currentScoreKey &&
    prev.scoreKey &&
    currentScoreKey !== prev.scoreKey &&
    currentScoreKey !== prev.lastScorePushKey
  ) {
    prev.lastScorePushKey = currentScoreKey;
    await dispatchWebPush('goals', (lang) => ({
      title: lang === 'en' ? 'Goal Update!' : 'هدف في المباراة!',
      body: [scoreLabel, formatPushHint(lang)].join('\n'),
      tag: `ahly-score-${match.id}-${currentScoreKey}`,
      actions: [{action: 'open', title: lang === 'en' ? 'Open Events' : 'عرض الأحداث'}],
      data: {matchId: match.id, matchTab: 'events'},
    }));
  }

  prev.lineupStatus = currentLineupStatus;
  prev.phase = currentPhase;
  if (currentScoreKey) {
    prev.scoreKey = currentScoreKey;
    if (dispatchedGoalEvent) prev.lastScorePushKey = currentScoreKey;
  }
  matchLiveWatchStates.set(match.id, prev);
}

function scheduleNextMatchPushTick(delayMs: number): void {
  if (matchWatchTimer) clearTimeout(matchWatchTimer);
  matchWatchTimer = setTimeout(() => {
    void runMatchPushWatcherTick();
  }, delayMs);
  if (typeof matchWatchTimer.unref === 'function') matchWatchTimer.unref();
}

async function runMatchPushWatcherTick(): Promise<void> {
  if (matchWatchInFlight) {
    scheduleNextMatchPushTick(15 * 1000);
    return;
  }
  matchWatchInFlight = true;
  matchWatchTickCount += 1;
  let nextDelayMs = 3 * 60 * 1000;

  try {
    if (pushSubscriptions.size === 0 || !clubCache) {
      return;
    }

    const nowMs = Date.now();
    const candidates = [
      ...(clubCache.liveMatches ?? []),
      ...clubCache.upcomingMatches,
      ...clubCache.finishedMatches,
    ];
    let hasLive = false;
    let hasLineupWatch = false;

    for (const m of candidates) {
      const mode = getMatchWatchMode(m, nowMs);
      if (mode === 'idle') continue;
      if (mode === 'live') hasLive = true;
      if (mode === 'lineup') hasLineupWatch = true;
      await pollWatchedMatchForPush(m, mode);
    }

    if (hasLive) nextDelayMs = 12 * 1000;
    else if (hasLineupWatch) nextDelayMs = 45 * 1000;
  } catch {
    nextDelayMs = 60 * 1000;
  } finally {
    matchWatchInFlight = false;
    scheduleNextMatchPushTick(nextDelayMs);
  }
}

// ============================================================
// Express App & Routes
// ============================================================
async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '100kb'}));

  app.get('/api/push/public-key', (_req: Request, res: Response) => {
    res.json({
      publicKey: activeVapidKeys.publicKey,
      persistent: hasPersistentVapidKeys,
    });
  });

  app.post('/api/push/subscribe', (req: Request, res: Response) => {
    const parsedSub = parsePushSubscriptionInput(req.body?.subscription);
    if (!parsedSub) {
      res.status(400).json({error: 'بيانات الاشتراك في الإشعارات غير صالحة.'});
      return;
    }
    if (!pushSubscriptions.has(parsedSub.endpoint) && pushSubscriptions.size >= MAX_PUSH_SUBSCRIPTIONS) {
      const oldestKey = pushSubscriptions.keys().next().value;
      if (oldestKey) pushSubscriptions.delete(oldestKey);
    }
    const language = req.body?.language === 'en' ? 'en' : 'ar';
    const prefs = sanitizePushPrefs(req.body?.prefs);
    pushSubscriptions.set(parsedSub.endpoint, {
      endpoint: parsedSub.endpoint,
      keys: parsedSub.keys,
      prefs,
      language,
      updatedAt: Date.now(),
    });
    scheduleSavePushState(true);
    scheduleNextMatchPushTick(2000);
    res.json({ok: true, persistent: hasPersistentVapidKeys});
  });

  app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({error: 'رابط الاشتراك غير صالح.'});
      return;
    }
    pushSubscriptions.delete(endpoint.trim());
    scheduleSavePushState(true);
    res.json({ok: true});
  });

  app.post('/api/push/prefs', (req: Request, res: Response) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({error: 'رابط الاشتراك غير صالح.'});
      return;
    }
    const existing = pushSubscriptions.get(endpoint.trim());
    if (!existing) {
      res.status(404).json({error: 'الاشتراك غير مسجّل حالياً.'});
      return;
    }
    existing.prefs = sanitizePushPrefs(req.body?.prefs);
    if (req.body?.language === 'en' || req.body?.language === 'ar') {
      existing.language = req.body.language;
    }
    existing.updatedAt = Date.now();
    scheduleSavePushState();
    res.json({ok: true});
  });

  app.post('/api/push/status', (req: Request, res: Response) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({error: 'رابط الاشتراك غير صالح.'});
      return;
    }
    res.json({
      registered: pushSubscriptions.has(endpoint.trim()),
      envVapidConfigured: hasEnvVapidKeys,
    });
  });

  let lastCronTickMs = 0;
  app.all('/api/cron/push-tick', async (_req: Request, res: Response) => {
    const now = Date.now();
    if (now - lastCronTickMs >= 10000) {
      lastCronTickMs = now;
      await Promise.allSettled([refreshNewsCache(true), refreshClubLiveCache(true)]);
      await runMatchPushWatcherTick();
    }
    res.json({
      ok: true,
      checkedAt: new Date().toISOString(),
      subscribers: pushSubscriptions.size,
    });
  });

  app.post('/api/push/test', async (req: Request, res: Response) => {
    const endpoint = req.body?.endpoint;
    if (!isValidPushEndpoint(endpoint)) {
      res.status(400).json({error: 'رابط الاشتراك غير صالح.'});
      return;
    }
    const existing = pushSubscriptions.get(endpoint.trim());
    if (!existing) {
      res.status(404).json({error: 'لم يتم تسجيل الجهاز بعد في خدمة الإشعارات.'});
      return;
    }
    const title = clampPushText(req.body?.title, 80) || (existing.language === 'en' ? 'Al Ahly Alert Test' : 'تجربة إشعار الأهلي');
    const body = clampPushText(req.body?.body, 220, true) || (existing.language === 'en' ? 'Background notifications are active!' : 'إشعارات الهاتف شغالة بنجاح حتى لو التطبيق مقفول!');
    const icon = sanitizePushMediaUrl(req.body?.icon);
    const image = sanitizePushMediaUrl(req.body?.image);
    const actionLabel = clampPushText(req.body?.actionLabel, 32);
    const matchId = clampPushText(req.body?.matchId, 64);
    const articleId = clampPushText(req.body?.articleId, 80);
    const rawTab = req.body?.matchTab;
    const matchTab =
      rawTab === 'details' || rawTab === 'events' || rawTab === 'lineup' || rawTab === 'stats'
        ? rawTab
        : 'events';

    const result = await sendPushToSubscription(existing, {
      title,
      body,
      icon,
      image,
      actions: actionLabel ? [{action: 'open', title: actionLabel}] : undefined,
      tag: `ahly-test-${Date.now()}`,
      data: articleId ? {articleId} : matchId ? {matchId, matchTab} : {},
    });

    if (!result.ok) {
      res.status(result.expired ? 410 : 502).json({ok: false, error: result.error || 'تعذر إرسال الإشعار التجريبي.'});
      return;
    }
    res.json({ok: true});
  });

  app.get('/api/news', async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    try {
      const refreshPromise = refreshNewsCache(force);
      const data =
        force && newsCache
          ? await Promise.race([
              refreshPromise,
              new Promise<NewsCache>((resolve) => setTimeout(() => resolve(newsCache!), 1500)),
            ])
          : await refreshPromise;
      const refreshedArticles = data.articles.map((art) => ({
        ...art,
        dateLabel: formatRelativeArabicDate(art.publishedAt),
      }));
      res.json({...data, articles: refreshedArticles});
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب الأخبار الكاملة حالياً.';
      res.status(502).json({error: message});
    }
  });

  app.get('/api/club-live', async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    try {
      const refreshPromise = refreshClubLiveCache(force);
      const data =
        force && clubCache
          ? await Promise.race([
              refreshPromise,
              new Promise<ClubLivePayload>((resolve) => setTimeout(() => resolve(clubCache!), 1500)),
            ])
          : await refreshPromise;
      res.json(data);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب الترتيب والمباريات الحقيقية حالياً.';
      res.status(502).json({error: message});
    }
  });

  app.get('/api/match/:filgoalId', async (req: Request, res: Response) => {
    const filgoalId = String(req.params.filgoalId || '');
    if (!/^\d{3,9}$/.test(filgoalId)) {
      res.status(400).json({error: 'معرّف المباراة غير صالح.'});
      return;
    }
    const force = req.query.refresh === '1';
    try {
      const detail = await fetchFilgoalMatchDetail(filgoalId, force);
      res.json(detail);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب تفاصيل وأحداث المباراة حالياً.';
      res.status(502).json({error: message});
    }
  });

  app.get('/api/squad', async (req: Request, res: Response) => {
    const force = req.query.refresh === '1';
    try {
      const players = await fetchAhlySquad(force);
      res.json({
        players,
        updatedAt: squadCache ? new Date(squadCache.updatedAt).toISOString() : new Date().toISOString(),
        source: 'FilGoal',
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب قائمة اللاعبين حالياً.';
      res.status(502).json({error: message});
    }
  });

  // ============================================================
  // Real-Time Player Season Profile (FilGoal + YallaKora Assists)
  // ============================================================
  interface LivePlayerCompStat {
    competition: string;
    team: string;
    minutes: number;
    matches: number;
    goals: number;
    yellowCards: number;
    redCards: number;
  }
  interface LivePlayerProfilePayload {
    filgoalId: string;
    name: string;
    teamName?: string;
    nationality?: string;
    birthDate?: string;
    age?: number;
    number?: number;
    positionLabel?: string;
    status?: string;
    photoUrl?: string;
    matchesPlayed: number;
    minutesPlayed: number;
    goals: number;
    yellowCards: number;
    redCards: number;
    leagueGoals?: number;
    leagueAssists?: number;
    assists?: number;
    competitions: LivePlayerCompStat[];
    sourceLabel: string;
    updatedAt: string;
  }
  const playerProfileCache = new Map<string, {data: LivePlayerProfilePayload; updatedAt: number}>();
  const PLAYER_CACHE_TTL_MS = 15 * 60 * 1000;

  const normalizePlayerLookup = (raw: string): string =>
    raw
      .trim()
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u0640\u064B-\u065F]/g, '')
      .replace(/\s+/g, ' ');

  const stripHtmlInline = (raw: string): string =>
    decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

  const extractPersonIdFromPhoto = (url?: string): string | undefined => {
    if (!url) return undefined;
    const m = url.match(/\/Photos\/Person\/[^/]+\/(\d+)\.(?:png|jpe?g|webp)/i);
    return m?.[1];
  };

  async function resolveFilgoalPersonId(params: {
    id?: string;
    photoUrl?: string;
    name?: string;
  }): Promise<string | undefined> {
    if (params.id && /^\d{2,9}$/.test(params.id)) return params.id;
    const fromPhoto = extractPersonIdFromPhoto(params.photoUrl);
    if (fromPhoto) return fromPhoto;
    if (!params.name) return undefined;

    const target = normalizePlayerLookup(params.name);
    const squad = squadCache?.players?.length ? squadCache.players : await fetchAhlySquad().catch(() => []);
    const squadMatch = squad.find((p) => normalizePlayerLookup(p.name) === target);
    const fromSquad = extractPersonIdFromPhoto(squadMatch?.photoUrl);
    if (fromSquad) return fromSquad;

    const scorerMatch = (clubCache?.topScorers ?? []).find(
      (s) => normalizePlayerLookup(s.player) === target
    );
    const fromScorer = extractPersonIdFromPhoto(scorerMatch?.photoUrl);
    if (fromScorer) return fromScorer;

    return undefined;
  }

  function parseFilgoalPlayerHtml(personId: string, html: string): LivePlayerProfilePayload | null {
    const infoMatch = html.match(/id="player_info"[^>]*data-player-name="([^"]+)"/i);
    const h1Match = html.match(/id="player_info"[\s\S]*?<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const name = stripHtmlInline(infoMatch?.[1] || h1Match?.[1] || '');
    if (!name) return null;

    const bioMap = new Map<string, string>();
    const bioBlock = html.match(/<div class="s">([\s\S]*?)<\/div>/i)?.[1] || '';
    for (const li of bioBlock.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)) {
      const bMatch = li[1].match(/<b[^>]*>([\s\S]*?)<\/b>([\s\S]*)/i);
      if (!bMatch) continue;
      const key = stripHtmlInline(bMatch[1]).replace(/[:：]/g, '').trim();
      const val = stripHtmlInline(bMatch[2]).trim();
      if (key && val) bioMap.set(key, val);
    }

    const birthRaw = bioMap.get('تاريخ الميلاد') || '';
    const birthDate = birthRaw.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] || (birthRaw || undefined);
    const ageNum = birthRaw.match(/\((\d+)\s*سنة\)/)?.[1];
    const age = ageNum ? Number(ageNum) : undefined;
    const jerseyRaw = bioMap.get('رقم القميص');
    const number = jerseyRaw && /^\d+$/.test(jerseyRaw) ? Number(jerseyRaw) : undefined;

    const totals: Record<string, number> = {};
    for (const m of html.matchAll(/class="mip_stats"[^>]*data-total="(\d+)"[^>]*data-type="(\d+)"/gi)) {
      totals[m[2]] = Number(m[1]);
    }

    const competitions: LivePlayerCompStat[] = [];
    const statsSectionMatch = html.match(/إحصائيات اللاعب في البطولات الحالية[\s\S]*?<div class="fg_tbl[^"]*"[^>]*>([\s\S]*?)(?:<h\d|class="transfer|id="transfers|$)/i);
    const statsHtml = statsSectionMatch?.[1] || html;
    const rowParts = statsHtml.split(/<div class="fg_rw s"[^>]*>/i).slice(1);
    for (const chunk of rowParts) {
      const endIdx = chunk.indexOf('<div class="fg_rw');
      const rowBody = endIdx >= 0 ? chunk.slice(0, endIdx) : chunk.slice(0, 1200);
      const cols = [...rowBody.matchAll(/<div class="fg_cl[^"]*"[^>]*>([\s\S]*?)<\/div>/gi)].map((c) =>
        stripHtmlInline(c[1])
      );
      if (cols.length >= 7 && cols[0] && cols[0] !== 'البطولة') {
        competitions.push({
          competition: cols[0],
          team: cols[1] || '',
          minutes: Number(cols[2]) || 0,
          matches: Number(cols[3]) || 0,
          goals: Number(cols[4]) || 0,
          yellowCards: Number(cols[5]) || 0,
          redCards: Number(cols[6]) || 0,
        });
      }
    }

    const minutesPlayed = competitions.reduce((sum, c) => sum + c.minutes, 0);
    const normName = normalizePlayerLookup(name);
    const leagueScorer = (clubCache?.topScorers ?? []).find(
      (s) => normalizePlayerLookup(s.player) === normName
    );
    const leaderAssist = (clubCache?.teamLeaders?.assists ?? []).find(
      (a) => normalizePlayerLookup(a.player) === normName
    );
    const leagueAssists =
      typeof leaderAssist?.value === 'number'
        ? leaderAssist.value
        : leagueScorer && leagueScorer.assists > 0
          ? leagueScorer.assists
          : undefined;
    const leagueGoals =
      leagueScorer?.goals ??
      competitions.find((c) => c.competition.includes('الدوري المصري'))?.goals;

    return {
      filgoalId: personId,
      name,
      teamName: bioMap.get('النادي'),
      nationality: bioMap.get('الجنسية'),
      birthDate,
      age,
      number,
      positionLabel: bioMap.get('المركز'),
      status: bioMap.get('الحالة'),
      photoUrl: `https://semedia.filgoal.com/Photos/Person/Medium/${personId}.png`,
      matchesPlayed: totals['0'] ?? competitions.reduce((sum, c) => sum + c.matches, 0),
      minutesPlayed,
      goals: totals['1'] ?? competitions.reduce((sum, c) => sum + c.goals, 0),
      yellowCards: totals['2'] ?? competitions.reduce((sum, c) => sum + c.yellowCards, 0),
      redCards: totals['3'] ?? competitions.reduce((sum, c) => sum + c.redCards, 0),
      leagueGoals,
      leagueAssists,
      assists: leagueAssists,
      competitions,
      sourceLabel: typeof leagueAssists === 'number' ? 'في الجول · يلا كورة' : 'في الجول',
      updatedAt: new Date().toISOString(),
    };
  }

  app.get('/api/player', async (req: Request, res: Response) => {
    try {
      const idParam = String(req.query.id || '').trim();
      const photoParam = String(req.query.photoUrl || '').trim();
      const nameParam = String(req.query.name || '').trim();
      const force = req.query.refresh === '1';

      const personId = await resolveFilgoalPersonId({
        id: idParam || undefined,
        photoUrl: photoParam || undefined,
        name: nameParam || undefined,
      });
      if (!personId) {
        res.status(404).json({error: 'لا تتوفر إحصائيات تفصيلية لهذا اللاعب حالياً.'});
        return;
      }

      const cached = playerProfileCache.get(personId);
      if (!force && cached && Date.now() - cached.updatedAt < PLAYER_CACHE_TTL_MS) {
        res.json(cached.data);
        return;
      }

      const html = await fetchTextSafe(`https://www.filgoal.com/persons/${personId}/`, 9000);
      if (!html) {
        if (cached) {
          res.json(cached.data);
          return;
        }
        res.status(502).json({error: 'تعذر جلب إحصائيات اللاعب حالياً.'});
        return;
      }

      const parsed = parseFilgoalPlayerHtml(personId, html);
      if (!parsed) {
        res.status(404).json({error: 'تعذر قراءة بيانات اللاعب من المصدر.'});
        return;
      }

      playerProfileCache.set(personId, {data: parsed, updatedAt: Date.now()});
      res.json(parsed);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب إحصائيات اللاعب حالياً.';
      res.status(502).json({error: message});
    }
  });

  // ============================================================
  // Real-Time Live Match Feed (used internally for 3s alerts)
  // ============================================================
  app.get('/api/yallashoot/live', async (req: Request, res: Response) => {
    try {
      const requestedId = String(req.query.ysMatchId || '').trim();
      const home = String(req.query.home || '').trim();
      const away = String(req.query.away || '').trim();
      const statusHint = String(req.query.status || '').trim();
      const roundHint = String(req.query.round || '').trim();
      const competitionHint = String(req.query.competition || '').trim();
      const expectedFotmobId = String(req.query.fotmobId || '').trim();

      let live = await resolveYsMatchLive({
        ysMatchId: requestedId || undefined,
        home: home || undefined,
        away: away || undefined,
        statusHint: statusHint || undefined,
        roundHint: roundHint || undefined,
        competitionHint: competitionHint || undefined,
        expectedFotmobId: expectedFotmobId || undefined,
      });

      if (!live && !requestedId && !(home && away)) {
        const schedule = await fetchYsSchedule(false);
        const fallback =
          (statusHint === 'finished' ? schedule.find((c) => c.statusCode === 4) : undefined) ??
          schedule.find((c) => c.statusCode >= 1 && c.statusCode <= 3) ??
          schedule[0];
        if (fallback) {
          live = await fetchYsMatchLive(fallback.ysMatchId, {
            homeName: fallback.homeName,
            awayName: fallback.awayName,
          });
        }
      }

      if (!live) {
        res.status(404).json({error: 'لم يتم العثور على تفاصيل المباراة حالياً.'});
        return;
      }

      res.json(live);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'تعذر جلب التحديث اللحظي للمباراة.';
      res.status(502).json({error: message});
    }
  });

  app.get(['/manifest.json', '/manifest.webmanifest'], (_req, res) => {
    const manifestPath = path.resolve(__dirname, 'public', 'manifest.webmanifest');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/manifest+json');
    res.sendFile(manifestPath);
  });

  app.get('/sw.js', (_req, res) => {
    const swPath = path.resolve(__dirname, 'public', 'sw.js');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('text/javascript');
    res.sendFile(swPath);
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const assetLinksPath = path.resolve(__dirname, 'public', '.well-known', 'assetlinks.json');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.type('application/json');
    res.sendFile(assetLinksPath);
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(
        express.static(distDir, {
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            }
          },
        })
      );
      app.get('*', (_req, res) => {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al Ahly live server running on http://localhost:${PORT}`);
    void refreshNewsCache(true)
      .then(() => fetchAhlySquad(true))
      .catch(() => {});
    void refreshClubLiveCache(true).catch(() => {});

    const newsTimer = setInterval(() => {
      void refreshNewsCache(true).catch(() => {});
    }, NEWS_TTL_MS);
    const clubTimer = setInterval(() => {
      void refreshClubLiveCache(true).catch(() => {});
    }, CLUB_TTL_MS);
    if (typeof newsTimer.unref === 'function') newsTimer.unref();
    if (typeof clubTimer.unref === 'function') clubTimer.unref();
    scheduleNextMatchPushTick(5000);
  });
}

export {fetchFilgoalMatchDetail, refreshClubLiveCache};

if (process.env.SKIP_SERVER_LISTEN !== '1') {
  void startServer();
}
