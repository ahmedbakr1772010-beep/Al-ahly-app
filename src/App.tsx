/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BarChart3,
  Bell,
  Bookmark,
  CalendarDays,
  Home,
  LayoutGrid,
  Newspaper,
  RefreshCw,
  Trophy,
  X,
} from 'lucide-react';
import {
  CLUB_STORIES,
  TROPHIES_DATA,
} from './data/clubData';
import {
  AdvancedTeamStats,
  AppSettings,
  ClubStory,
  MatchAlertBanner,
  MatchItem,
  MoreSection,
  NavTab,
  NewsArticle,
  PlayerSeasonProfile,
  ScorerRow,
  StandingGroup,
  StandingRow,
  TeamLeaders,
} from './types';
import {DEFAULT_SETTINGS} from './utils/format';
import {STRINGS} from './utils/i18n';
import {
  LiveNewsApiResponse,
  mapClubLiveResponse,
  MatchDetailApiResponse,
  RawClubLiveApiResponse,
} from './utils/liveData';
import {AhlyEmblem} from './components/ClubBadge';
import {HomeView} from './components/HomeView';
import {NewsView} from './components/NewsView';
import {MatchesView} from './components/MatchesView';
import {StandingsView} from './components/StandingsView';
import {MoreView} from './components/MoreView';
import {AnalyticsView} from './components/AnalyticsView';
import {ArticleModal} from './components/ArticleModal';
import {MatchModal, MatchModalTab} from './components/MatchModal';
import {PlayerModal} from './components/PlayerModal';
import {resolvePlayerProfile} from './data/playerProfiles';

const STORAGE_KEYS = {
  settings: 'ahly_portal_settings_v2',
  savedNews: 'ahly_portal_saved_news_v1',
  savedStories: 'ahly_portal_saved_stories_v1',
  liveNewsCache: 'ahly_live_news_cache_v1',
  liveClubCache: 'ahly_live_club_cache_v2',
};

interface CachedNewsSnapshot {
  articles: NewsArticle[];
  updatedAt: string | null;
}

interface CachedClubSnapshot {
  standings: StandingRow[];
  africaStandings: StandingRow[];
  africaGroups: StandingGroup[];
  matches: MatchItem[];
  topScorers: ScorerRow[];
  teamLeaders?: TeamLeaders;
  advancedStats?: AdvancedTeamStats;
  leagueRoundLabel: string;
  africaGroupLabel: string;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

const AHLY_CREST_ICON = '/icons/ahly-crest.png?v=9';
const AHLY_BADGE_ICON = '/icons/ahly-crest.png?v=9';
const EMPTY_NOTIFICATION_ICON = '/icons/empty-192.png?v=1';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    let existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) {
      existing = await navigator.serviceWorker.register('/sw.js', {scope: '/'});
    }
    const readyPromise = navigator.serviceWorker.ready;
    const timeoutPromise = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000));
    const ready = (await Promise.race([readyPromise, timeoutPromise])) as ServiceWorkerRegistration | null;
    return ready ?? existing ?? null;
  } catch {
    return null;
  }
}

function normalizeArabicName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

function resolvePlayerPhoto(
  playerName: string | undefined,
  directPhoto: string | undefined,
  lineups: Array<{name: string; photoUrl?: string}>,
  scorers: ScorerRow[]
): string | undefined {
  if (directPhoto && /^https?:\/\//i.test(directPhoto)) return directPhoto;
  const target = playerName ? normalizeArabicName(playerName) : '';
  if (!target) return undefined;

  const fromLineup = lineups.find((p) => {
    const candidate = normalizeArabicName(p.name);
    return (
      candidate &&
      (candidate === target || candidate.includes(target) || target.includes(candidate))
    );
  });
  if (fromLineup?.photoUrl && /^https?:\/\//i.test(fromLineup.photoUrl)) {
    return fromLineup.photoUrl;
  }

  const fromScorers = scorers.find((s) => {
    const candidate = normalizeArabicName(s.player);
    return (
      candidate &&
      (candidate === target || candidate.includes(target) || target.includes(candidate))
    );
  });
  if (fromScorers?.photoUrl && /^https?:\/\//i.test(fromScorers.photoUrl)) {
    return fromScorers.photoUrl;
  }

  return undefined;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [moreSection, setMoreSection] = useState<MoreSection>('menu');

  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = loadJson<Partial<AppSettings>>(STORAGE_KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      language: saved.language === 'en' ? 'en' : 'ar',
      autoRefreshMinutes:
        saved.autoRefreshMinutes === 0 ||
        saved.autoRefreshMinutes === 5 ||
        saved.autoRefreshMinutes === 15
          ? saved.autoRefreshMinutes
          : DEFAULT_SETTINGS.autoRefreshMinutes,
      notifications: {
        ...DEFAULT_SETTINGS.notifications,
        ...(saved.notifications ?? {}),
      },
    };
  });

  const t = STRINGS[settings.language];
  const isRtl = settings.language === 'ar';

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{className?: string}>;
  }> = useMemo(
    () => [
      {id: 'home', label: t.navHome, icon: Home},
      {id: 'news', label: t.navNews, icon: Newspaper},
      {id: 'matches', label: t.navMatches, icon: CalendarDays},
      {id: 'standings', label: t.navStandings, icon: Trophy},
      {id: 'stats', label: t.navStats, icon: BarChart3},
      {id: 'more', label: t.navMore, icon: LayoutGrid},
    ],
    [t]
  );

  const [savedNewsIds, setSavedNewsIds] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.savedNews, [])
  );
  const [savedStoryIds, setSavedStoryIds] = useState<string[]>(() =>
    loadJson<string[]>(STORAGE_KEYS.savedStories, [])
  );

  const initialNewsCache = useMemo(
    () => loadJson<CachedNewsSnapshot | null>(STORAGE_KEYS.liveNewsCache, null),
    []
  );
  const initialClubCache = useMemo(
    () => loadJson<CachedClubSnapshot | null>(STORAGE_KEYS.liveClubCache, null),
    []
  );

  const [liveNews, setLiveNews] = useState<NewsArticle[]>(() => initialNewsCache?.articles ?? []);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState<string | null>(
    () => initialNewsCache?.updatedAt ?? null
  );
  const [newsLoading, setNewsLoading] = useState(() => !(initialNewsCache?.articles?.length));
  const [newsError, setNewsError] = useState<string | null>(null);

  const [liveStandings, setLiveStandings] = useState<StandingRow[]>(
    () => initialClubCache?.standings ?? []
  );
  const [liveAfricaStandings, setLiveAfricaStandings] = useState<StandingRow[]>(
    () => initialClubCache?.africaStandings ?? []
  );
  const [liveAfricaGroups, setLiveAfricaGroups] = useState<StandingGroup[]>(
    () => initialClubCache?.africaGroups ?? []
  );
  const [liveMatches, setLiveMatches] = useState<MatchItem[]>(
    () => initialClubCache?.matches ?? []
  );
  const [liveScorers, setLiveScorers] = useState<ScorerRow[]>(
    () => initialClubCache?.topScorers ?? []
  );
  const [liveTeamLeaders, setLiveTeamLeaders] = useState<TeamLeaders | undefined>(
    () => initialClubCache?.teamLeaders
  );
  const [liveAdvancedStats, setLiveAdvancedStats] = useState<AdvancedTeamStats | undefined>(
    () => initialClubCache?.advancedStats
  );
  const [leagueRoundLabel, setLeagueRoundLabel] = useState(
    () => initialClubCache?.leagueRoundLabel ?? 'جاري جلب أحدث جولة...'
  );
  const [africaGroupLabel, setAfricaGroupLabel] = useState(
    () => initialClubCache?.africaGroupLabel ?? 'كأس الكونفدرالية'
  );
  const [clubLoading, setClubLoading] = useState(() => !(initialClubCache?.matches?.length));
  const [clubError, setClubError] = useState<string | null>(null);
  const [bootDataReady, setBootDataReady] = useState(
    () => Boolean(initialClubCache?.matches?.length && initialNewsCache?.articles?.length)
  );

  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [selectedStory, setSelectedStory] = useState<ClubStory | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [matchModalTab, setMatchModalTab] = useState<MatchModalTab>('details');
  const [selectedPlayerProfile, setSelectedPlayerProfile] = useState<PlayerSeasonProfile | null>(null);


  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'));
  const [notificationStatus, setNotificationStatus] = useState<{
    tone: 'ok' | 'warn' | 'error';
    message: string;
  } | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [matchRefreshSignal, setMatchRefreshSignal] = useState(0);
  const [pullDistance, setPullDistance] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const rootContainerRef = useRef<HTMLDivElement | null>(null);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const pushEndpointRef = useRef<string | null>(null);
  const pendingDeepLinkRef = useRef<{matchId: string; tab: MatchModalTab} | null>(null);
  const seenEventsRef = useRef<Record<string, Set<string>>>({});
  const seenScoreRef = useRef<Record<string, string>>({});
  const seenLineupRef = useRef<Record<string, 'official' | 'expected' | 'unavailable'>>({});
  const seenMatchStatusRef = useRef<Record<string, 'upcoming' | 'live' | 'finished'>>({});
  const seenMatchPhaseRef = useRef<Record<string, 1 | 2 | 3>>({});
  const seenNewsIdsRef = useRef<Set<string> | null>(null);
  const pendingArticleIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync dark mode, lang, dir, theme-color & document background
  useEffect(() => {
    const isDark = settings.theme === 'dark';
    const bg = isDark ? '#000000' : '#FFFFFF';
    const barBg = isDark ? '#000000' : '#FFFFFF';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.backgroundColor = bg;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', barBg);
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Dismiss boot splash quickly on mount without blocking up to 3.5s on network feeds
  useEffect(() => {
    const splash = document.getElementById('boot-splash');
    if (!splash) return;
    const hideSplash = () => {
      splash.classList.add('boot-splash-hide');
      window.setTimeout(() => {
        splash.remove();
      }, 220);
    };
    const timer = window.setTimeout(hideSplash, bootDataReady ? 40 : 180);
    return () => window.clearTimeout(timer);
  }, [bootDataReady]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.savedNews, JSON.stringify(savedNewsIds));
    } catch {
      // Ignore
    }
  }, [savedNewsIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.savedStories, JSON.stringify(savedStoryIds));
    } catch {
      // Ignore
    }
  }, [savedStoryIds]);

  const activeNews = liveNews;
  const activeStandings = liveStandings;
  const activeAfricaStandings = liveAfricaStandings;
  const activeMatches = liveMatches;
  const activeScorers = liveScorers;

  const handleOpenPlayer = useCallback(
    (player: {
      name: string;
      teamName?: string;
      photoUrl?: string;
      position?: string;
      number?: number;
      rating?: number;
    }) => {
      if (!player.name) return;
      setSelectedPlayerProfile(resolvePlayerProfile(player, activeScorers));
    },
    [activeScorers]
  );

  const openMatchOnTab = useCallback(
    (matchId: string, tab: MatchModalTab = 'events') => {
      const target =
        activeMatches.find((m) => m.id === matchId || m.filgoalId === matchId) ??
        activeMatches.find((m) => m.status === 'finished') ??
        activeMatches[0];
      if (!target) return;
      setSelectedArticle(null);
      setSelectedStory(null);
      setMatchModalTab(tab);
      setSelectedMatch(target);
      window.scrollTo({top: 0, behavior: 'auto'});
    },
    [activeMatches]
  );

  const openArticleById = useCallback(
    (articleId: string) => {
      const target = activeNews.find((n) => n.id === articleId);
      if (!target) return;
      setSelectedMatch(null);
      setSelectedStory(null);
      setSelectedArticle(target);
      window.scrollTo({top: 0, behavior: 'auto'});
    },
    [activeNews]
  );

  // Register Service Worker & listen for notification click deep links
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const paramMatchId = params.get('matchId');
    const paramArticleId = params.get('articleId');
    const paramTab = params.get('matchTab') as MatchModalTab | null;
    if (paramArticleId) {
      pendingArticleIdRef.current = paramArticleId;
    } else if (paramMatchId) {
      const validTab: MatchModalTab =
        paramTab === 'details' || paramTab === 'events' || paramTab === 'lineup' || paramTab === 'stats'
          ? paramTab
          : 'events';
      pendingDeepLinkRef.current = {
        matchId: paramMatchId,
        tab: validTab,
      };
    }

    if ('serviceWorker' in navigator) {
      let hadController = Boolean(navigator.serviceWorker.controller);
      let reloading = false;

      const checkSwUpdate = () => {
        swRegRef.current?.update().catch(() => {});
      };

      navigator.serviceWorker
        .register('/sw.js', {updateViaCache: 'none'})
        .then((reg) => {
          swRegRef.current = reg;
          reg.update().catch(() => {});
        })
        .catch(() => {
          // Ignore SW registration failure in restricted environments
        });

      const handleControllerChange = () => {
        if (!hadController) {
          hadController = true;
          return;
        }
        if (reloading) return;
        reloading = true;
        window.location.reload();
      };

      const handleVisibilityForUpdate = () => {
        if (document.visibilityState === 'visible') {
          checkSwUpdate();
        }
      };

      const handleSwMessage = (event: MessageEvent) => {
        if (event.data?.type === 'OPEN_ARTICLE' && event.data?.articleId) {
          openArticleById(String(event.data.articleId));
        } else if (event.data?.type === 'OPEN_MATCH_EVENTS' && event.data?.matchId) {
          const rawTab = event.data?.matchTab;
          const requestedTab: MatchModalTab =
            rawTab === 'details' || rawTab === 'events' || rawTab === 'lineup' || rawTab === 'stats'
              ? rawTab
              : 'events';
          openMatchOnTab(String(event.data.matchId), requestedTab);
        }
      };
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
      document.addEventListener('visibilitychange', handleVisibilityForUpdate);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
        navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
        document.removeEventListener('visibilitychange', handleVisibilityForUpdate);
      };
    }
    return undefined;
  }, [openMatchOnTab, openArticleById]);

  // Resolve URL deep link once matches are loaded
  useEffect(() => {
    if (!pendingDeepLinkRef.current || activeMatches.length === 0) return;
    const target = activeMatches.find(
      (m) =>
        m.id === pendingDeepLinkRef.current!.matchId ||
        m.filgoalId === pendingDeepLinkRef.current!.matchId
    );
    if (target) {
      setMatchModalTab(pendingDeepLinkRef.current.tab);
      setSelectedMatch(target);
      pendingDeepLinkRef.current = null;
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [activeMatches]);

  // Resolve URL deep link for articles once news are loaded
  useEffect(() => {
    if (!pendingArticleIdRef.current || activeNews.length === 0) return;
    const target = activeNews.find((n) => n.id === pendingArticleIdRef.current);
    if (target) {
      setSelectedArticle(target);
      pendingArticleIdRef.current = null;
      if (typeof window !== 'undefined' && window.location.search) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [activeNews]);

  const fetchLiveNews = useCallback(async (force = false) => {
    setNewsLoading(true);
    setNewsError(null);
    try {
      const res = await fetch(force ? '/api/news?refresh=1' : '/api/news');
      const data = (await res.json()) as LiveNewsApiResponse & {error?: string};
      if (!res.ok) {
        throw new Error(data.error || 'تعذر جلب الأخبار المباشرة الآن.');
      }
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        const updatedAt = data.updatedAt ?? new Date().toISOString();
        setLiveNews(data.articles);
        setNewsUpdatedAt(updatedAt);
        try {
          localStorage.setItem(
            STORAGE_KEYS.liveNewsCache,
            JSON.stringify({articles: data.articles, updatedAt} satisfies CachedNewsSnapshot)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر الاتصال بخادم الأخبار حالياً.';
      setNewsError(msg);
    } finally {
      setNewsLoading(false);
    }
  }, []);

  const fetchLiveClubData = useCallback(async (force = false) => {
    setClubLoading(true);
    setClubError(null);
    try {
      const res = await fetch(force ? '/api/club-live?refresh=1' : '/api/club-live');
      const data = (await res.json()) as RawClubLiveApiResponse & {error?: string};
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحديث الترتيب والمباريات الآن.');
      }
      const mapped = mapClubLiveResponse(data);
      if (mapped.standings.length > 0) setLiveStandings(mapped.standings);
      if (mapped.africaStandings.length > 0) setLiveAfricaStandings(mapped.africaStandings);
      if (mapped.africaGroups.length > 0) setLiveAfricaGroups(mapped.africaGroups);

      let mergedMatches = mapped.matches;
      if (mapped.matches.length > 0) {
        setLiveMatches((prev) => {
          const prevById = new Map<string, MatchItem>();
          for (const pm of prev) {
            prevById.set(pm.id, pm);
            if (pm.fotmobId) prevById.set(`fm-${pm.fotmobId}`, pm);
          }
          const enrichedIncoming = mapped.matches.map((m) => {
            const pm =
              prevById.get(m.id) ?? (m.fotmobId ? prevById.get(`fm-${m.fotmobId}`) : undefined);
            if (!pm) return m;
            return {
              ...m,
              filgoalId: m.filgoalId || pm.filgoalId,
              round:
                m.round && m.round !== m.competition
                  ? m.round
                  : pm.round || m.round,
              events: m.events?.length ? m.events : pm.events,
              stats: m.stats?.length ? m.stats : pm.stats,
              highlights: m.highlights?.length ? m.highlights : pm.highlights,
              highlightVideo: m.highlightVideo ?? pm.highlightVideo,
              videos: m.videos?.length ? m.videos : pm.videos,
              lineupStatus:
                m.lineupStatus && m.lineupStatus !== 'unavailable'
                  ? m.lineupStatus
                  : pm.lineupStatus,
              homeFormation: m.homeFormation ?? pm.homeFormation,
              awayFormation: m.awayFormation ?? pm.awayFormation,
              homeLineupPlayers: m.homeLineupPlayers?.length
                ? m.homeLineupPlayers
                : pm.homeLineupPlayers,
              awayLineupPlayers: m.awayLineupPlayers?.length
                ? m.awayLineupPlayers
                : pm.awayLineupPlayers,
              homeBenchPlayers: m.homeBenchPlayers?.length
                ? m.homeBenchPlayers
                : pm.homeBenchPlayers,
              awayBenchPlayers: m.awayBenchPlayers?.length
                ? m.awayBenchPlayers
                : pm.awayBenchPlayers,
            };
          });

          const hasUpcoming = enrichedIncoming.some((m) => m.status === 'upcoming');
          if (hasUpcoming) {
            mergedMatches = enrichedIncoming;
            return enrichedIncoming;
          }
          const now = Date.now();
          const seenKeys = new Set(enrichedIncoming.map((m) => m.filgoalId || m.id));
          const preservedUpcoming = prev.filter((m) => {
            if (m.status !== 'upcoming') return false;
            if (seenKeys.has(m.filgoalId || m.id)) return false;
            if (!m.isoDate) return true;
            const ts = new Date(m.isoDate).getTime();
            return !Number.isFinite(ts) || ts >= now - 4 * 60 * 60 * 1000;
          });
          mergedMatches = [...preservedUpcoming, ...enrichedIncoming];
          return mergedMatches;
        });
      }

      if (mapped.topScorers.length > 0) setLiveScorers(mapped.topScorers);
      if (mapped.teamLeaders) setLiveTeamLeaders(mapped.teamLeaders);
      if (mapped.advancedStats) setLiveAdvancedStats(mapped.advancedStats);
      setLeagueRoundLabel(mapped.leagueRoundLabel);
      setAfricaGroupLabel(mapped.africaGroupLabel);
      if (mapped.matches.length > 0 || mapped.standings.length > 0) {
        setBootDataReady(true);
        try {
          localStorage.setItem(
            STORAGE_KEYS.liveClubCache,
            JSON.stringify({
              standings: mapped.standings,
              africaStandings: mapped.africaStandings,
              africaGroups: mapped.africaGroups,
              matches: mergedMatches,
              topScorers: mapped.topScorers,
              teamLeaders: mapped.teamLeaders,
              advancedStats: mapped.advancedStats,
              leagueRoundLabel: mapped.leagueRoundLabel,
              africaGroupLabel: mapped.africaGroupLabel,
            } satisfies CachedClubSnapshot)
          );
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر جلب الترتيب والمباريات حالياً.';
      setClubError(msg);
      setLeagueRoundLabel((prev) =>
        prev === 'جاري جلب أحدث جولة...' ? 'تعذر تحميل الجولة حالياً' : prev
      );
      setBootDataReady(true);
    } finally {
      setClubLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLiveNews(false);
    void fetchLiveClubData(false);
  }, [fetchLiveNews, fetchLiveClubData]);

  // Continuous auto-refresh for EVERYTHING in the app (club data every 60s, news every 90s, plus instant sync on focus/online)
  useEffect(() => {
    const clubTimer = window.setInterval(() => {
      void fetchLiveClubData(false);
    }, 60 * 1000);

    const newsTimer = window.setInterval(() => {
      void fetchLiveNews(true);
    }, 90 * 1000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchLiveClubData(false);
        void fetchLiveNews(false);
        setMatchRefreshSignal((v) => v + 1);
      }
    };
    const onOnline = () => {
      void fetchLiveClubData(true);
      void fetchLiveNews(true);
      setMatchRefreshSignal((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);

    return () => {
      window.clearInterval(clubTimer);
      window.clearInterval(newsTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [fetchLiveNews, fetchLiveClubData]);

  useEffect(() => {
    if (settings.autoRefreshMinutes <= 0) return;
    const ms = settings.autoRefreshMinutes * 60 * 1000;
    const id = window.setInterval(() => {
      void fetchLiveNews(true);
      void fetchLiveClubData(true);
    }, ms);
    return () => window.clearInterval(id);
  }, [settings.autoRefreshMinutes, fetchLiveNews, fetchLiveClubData]);

  const syncPushSubscription = useCallback(
    async (
      prefs: AppSettings['notifications'],
      language: AppSettings['language'],
      options?: {silent?: boolean; assumeGranted?: boolean}
    ): Promise<{endpoint: string | null; error?: string}> => {
      const isAr = language === 'ar';
      if (typeof window === 'undefined' || !('Notification' in window)) {
        return {endpoint: null, error: isAr ? 'المتصفح لا يدعم الإشعارات.' : 'Notifications not supported.'};
      }
      if (!('serviceWorker' in navigator)) {
        return {endpoint: null, error: isAr ? 'الخدمة الخلفية (Service Worker) غير مدعومة هنا.' : 'Service Worker unsupported.'};
      }
      if (!('PushManager' in window)) {
        return {endpoint: null, error: isAr ? 'خدمة إشعارات الخلفية غير مدعومة في هذا المتصفح.' : 'PushManager unsupported.'};
      }

      let perm: NotificationPermission = options?.assumeGranted ? 'granted' : Notification.permission;
      if (perm === 'default' && navigator.permissions?.query) {
        try {
          const permStatus = await navigator.permissions.query({
            name: 'notifications' as PermissionName,
          });
          if (permStatus.state === 'granted') perm = 'granted';
          else if (permStatus.state === 'denied') perm = 'denied';
        } catch {
          // Ignore browsers that throw on Permissions API notifications query
        }
      }

      if (perm !== 'granted') {
        setNotificationPermission(perm);
        const msg =
          perm === 'denied'
            ? isAr
              ? 'الإشعارات محظورة من إعدادات المتصفح أو التطبيق في الهاتف.'
              : 'Notifications are blocked in browser or phone settings.'
            : isAr
              ? 'يرجى الضغط على زر تفعيل الإشعارات والموافقة على الإذن أولاً.'
              : 'Please tap Enable Alerts and allow notifications first.';
        if (!options?.silent) setNotificationStatus({tone: perm === 'denied' ? 'error' : 'warn', message: msg});
        return {endpoint: null, error: msg};
      }

      try {
        const reg = swRegRef.current ?? (await getActiveSwRegistration());
        if (!reg || !reg.pushManager) {
          return {
            endpoint: null,
            error: isAr ? 'تعذر تجهيز خدمة الإشعارات في المتصفح.' : 'Service Worker not ready.',
          };
        }
        swRegRef.current = reg;

        const keyRes = await fetch('/api/push/public-key');
        if (!keyRes.ok) {
          return {
            endpoint: null,
            error: isAr ? `تعذر الاتصال بخدمة الإشعارات (${keyRes.status}).` : `Push server error (${keyRes.status}).`,
          };
        }
        const {publicKey} = (await keyRes.json()) as {publicKey?: string};
        if (!publicKey) {
          return {endpoint: null, error: isAr ? 'مفتاح الإشعارات غير متاح على السيرفر.' : 'Missing server push key.'};
        }

        let subscription = await reg.pushManager.getSubscription();
        if (subscription) {
          const currentKeyBuf = subscription.options?.applicationServerKey;
          if (currentKeyBuf) {
            const currentKey = uint8ArrayToBase64Url(new Uint8Array(currentKeyBuf));
            if (currentKey !== publicKey) {
              await subscription.unsubscribe().catch(() => {});
              subscription = null;
            }
          }
        }

        if (!subscription) {
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey),
          });
        }

        const subJson = subscription.toJSON();
        const endpoint = subscription.endpoint;
        const saveRes = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            subscription: subJson,
            prefs,
            language,
          }),
        });
        if (!saveRes.ok) {
          const errText = isAr
            ? `تعذر تسجيل الجهاز في خدمة الإشعارات (${saveRes.status}).`
            : `Failed to register device (${saveRes.status}).`;
          if (!options?.silent) setNotificationStatus({tone: 'error', message: errText});
          return {endpoint: null, error: errText};
        }
        pushEndpointRef.current = endpoint;
        if (!options?.silent) {
          setNotificationStatus({
            tone: 'ok',
            message: isAr
              ? 'جهازك مسجّل بنجاح لإشعارات الخلفية حتى والتطبيق مقفول.'
              : 'Device registered for background notifications.',
          });
        }
        return {endpoint};
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        const detail = err instanceof Error ? err.message : '';
        const isPermissionDenied =
          errName === 'NotAllowedError' || /denied|permission/i.test(detail);
        if (isPermissionDenied && typeof window !== 'undefined' && 'Notification' in window) {
          setNotificationPermission(Notification.permission);
        }
        const msg = isPermissionDenied
          ? isAr
            ? 'المتصفح منع إشعارات الخلفية؛ تأكد من السماح بالإشعارات لتطبيق الأهلي والمتصفح في إعدادات الهاتف.'
            : 'Browser blocked background push; enable notifications for the app and browser in phone settings.'
          : isAr
            ? `تعذر تفعيل اشتراك الإشعارات${detail ? `: ${detail}` : '.'}`
            : `Push subscription failed${detail ? `: ${detail}` : '.'}`;
        if (!options?.silent) setNotificationStatus({tone: 'error', message: msg});
        return {endpoint: null, error: msg};
      }
    },
    []
  );

  // Silently sync & self-heal Web Push subscription whenever permission is granted, prefs change, or app returns to foreground
  useEffect(() => {
    if (notificationPermission !== 'granted') return;

    const verifyOrResync = async () => {
      const endpoint = pushEndpointRef.current;
      if (!endpoint) {
        await syncPushSubscription(settings.notifications, settings.language, {silent: true});
        return;
      }
      try {
        const res = await fetch('/api/push/status', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({endpoint}),
        });
        if (!res.ok) {
          const retry = await syncPushSubscription(settings.notifications, settings.language, {silent: true});
          if (!retry.endpoint) {
            setNotificationStatus({
              tone: 'warn',
              message:
                settings.language === 'ar'
                  ? 'الجهاز غير مسجّل حالياً في خدمة إشعارات الخلفية. اضغط تفعيل الإشعارات مجدداً.'
                  : 'Device is not currently registered for background push. Tap Enable Alerts again.',
            });
          }
          return;
        }
        const status = (await res.json()) as {registered?: boolean};
        if (!status.registered) {
          const retry = await syncPushSubscription(settings.notifications, settings.language, {silent: true});
          if (!retry.endpoint) {
            setNotificationStatus({
              tone: 'warn',
              message:
                settings.language === 'ar'
                  ? 'لم يتم تسجيل الجهاز في خادم الإشعارات بعد. اضغط تفعيل الإشعارات مجدداً.'
                  : 'Device could not re-register with push server. Tap Enable Alerts again.',
            });
          }
        }
      } catch {
        // Ignore transient offline error
      }
    };

    const endpoint = pushEndpointRef.current;
    if (endpoint) {
      void fetch('/api/push/prefs', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          endpoint,
          prefs: settings.notifications,
          language: settings.language,
        }),
      })
        .then((res) => {
          if (res.status === 404) {
            void syncPushSubscription(settings.notifications, settings.language, {silent: true});
          }
        })
        .catch(() => {});
    } else {
      void syncPushSubscription(settings.notifications, settings.language, {silent: true});
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (typeof window !== 'undefined' && 'Notification' in window) {
          setNotificationPermission(Notification.permission);
        }
        void verifyOrResync();
      }
    };
    const onOnline = () => {
      void verifyOrResync();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [notificationPermission, settings.notifications, settings.language, syncPushSubscription]);

  const requestNotificationPermission = async (): Promise<NotificationPermission | 'unsupported'> => {
    const isAr = settings.language === 'ar';
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const result =
        Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        await syncPushSubscription(settings.notifications, settings.language, {assumeGranted: true});
      } else {
        setNotificationStatus({
          tone: result === 'denied' ? 'error' : 'warn',
          message:
            result === 'denied'
              ? isAr
                ? 'تم رفض الإشعارات من المتصفح. اسمح بالإشعارات للموقع أو التطبيق من إعدادات الهاتف.'
                : 'Notifications are blocked. Allow them in phone/browser settings.'
              : isAr
                ? 'لم يتم السماح بالإشعارات بعد.'
                : 'Notification permission was not granted.',
        });
      }
      return result;
    } catch {
      return Notification.permission;
    }
  };

  const triggerMatchAlert = useCallback(
    (banner: MatchAlertBanner, options?: {skipOsNotification?: boolean}) => {
      if (
        !options?.skipOsNotification &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        const targetTab = banner.targetTab ?? 'events';
        const isAr = settings.language === 'ar';
        const actionLabel = banner.articleId
          ? isAr
            ? 'قراءة الخبر'
            : 'Read Article'
          : targetTab === 'lineup'
            ? isAr
              ? 'عرض التشكيل'
              : 'Open Lineup'
            : isAr
              ? 'عرض الأحداث'
              : 'Open Events';
        const bodyLines = [banner.playerName, banner.scoreLabel, banner.body].filter(Boolean);
        const hasDistinctImage =
          Boolean(banner.image) &&
          banner.image !== AHLY_CREST_ICON &&
          !/\/icons\//.test(banner.image || '');
        const opts: NotificationOptions & {
          renotify?: boolean;
          vibrate?: number[];
          image?: string;
          actions?: Array<{action: string; title: string}>;
        } = {
          body: bodyLines.join('\n'),
          badge: AHLY_BADGE_ICON,
          tag: banner.id,
          renotify: true,
          vibrate: [150, 80, 150],
          dir: isAr ? 'rtl' : 'ltr',
          lang: isAr ? 'ar' : 'en',
          data: banner.articleId
            ? {articleId: banner.articleId}
            : {matchId: banner.matchId, matchTab: targetTab},
        };
        opts.icon =
          hasDistinctImage && banner.isPlayerPhoto ? banner.image : EMPTY_NOTIFICATION_ICON;
        if (hasDistinctImage && banner.articleId) {
          opts.image = banner.image;
        }

        void (async () => {
          const reg = swRegRef.current ?? (await getActiveSwRegistration());
          if (reg && 'showNotification' in reg) {
            swRegRef.current = reg;
            try {
              await reg.showNotification(banner.title, {
                ...opts,
                actions: [{action: 'open', title: actionLabel}],
              } as NotificationOptions);
              return;
            } catch {
              // Fall through to constructor fallback for non-mobile browsers
            }
          }
          try {
            const n = new Notification(banner.title, opts);
            n.onclick = () => {
              window.focus();
              if (banner.articleId) {
                openArticleById(banner.articleId);
              } else {
                openMatchOnTab(banner.matchId, targetTab);
              }
              n.close();
            };
          } catch {
            // Ignore restricted browser constructor
          }
        })();
      }
    },
    [openMatchOnTab, openArticleById, settings.language]
  );

  // Detect newly arrived live news articles & emit instant notification (seeded silently on first fetch)
  useEffect(() => {
    if (liveNews.length === 0) return;
    if (!seenNewsIdsRef.current) {
      seenNewsIdsRef.current = new Set(liveNews.map((n) => n.id));
      return;
    }
    const fresh = liveNews.filter((n) => !seenNewsIdsRef.current!.has(n.id));
    if (fresh.length === 0) return;
    for (const art of fresh) {
      seenNewsIdsRef.current.add(art.id);
    }
    if (!settings.notifications.newNews) return;
    const isAr = settings.language === 'ar';
    const top = fresh[0];
    triggerMatchAlert({
      id: `news-${top.id}-${Date.now()}`,
      matchId: '',
      articleId: top.id,
      title:
        fresh.length > 1
          ? isAr
            ? `خبر جديد (+${fresh.length - 1} أخبار أخرى)`
            : `Breaking News (+${fresh.length - 1} more)`
          : isAr
            ? `خبر جديد · ${top.sourceName || 'الأهلي'}`
            : `New Article · ${top.sourceName || 'Al Ahly'}`,
      body: top.title,
      image: top.image || AHLY_CREST_ICON,
      timestamp: new Date().toISOString(),
    });
  }, [liveNews, settings.language, settings.notifications.newNews, triggerMatchAlert]);

  // Detect live match transitions (upcoming -> finished) & emit full-time alert
  useEffect(() => {
    const isFirstSeed = Object.keys(seenMatchStatusRef.current).length === 0;
    for (const m of activeMatches) {
      const prevStatus = seenMatchStatusRef.current[m.id];
      seenMatchStatusRef.current[m.id] = m.status;
      if (
        !isFirstSeed &&
        prevStatus === 'upcoming' &&
        m.status === 'finished' &&
        settings.notifications.matchStartEnd
      ) {
        triggerMatchAlert({
          id: `ft-${m.id}-${Date.now()}`,
          matchId: m.id,
          targetTab: 'events',
          title: settings.language === 'ar' ? 'نهاية المباراة' : 'Full Time',
          body:
            settings.language === 'ar'
              ? 'اضغط لعرض الأحداث والنتيجة النهائية'
              : 'Tap to view final events and stats',
          scoreLabel: `${m.homeTeam.name} ${m.homeScore ?? 0} - ${m.awayScore ?? 0} ${m.awayTeam.name}`,
          image: AHLY_CREST_ICON,
          timestamp: new Date().toISOString(),
        });
      }
    }
  }, [activeMatches, settings.language, settings.notifications.matchStartEnd, triggerMatchAlert]);

  const patchMatchLive = useCallback((matchId: string, detail: MatchDetailApiResponse) => {
    const applyPatch = (prev: MatchItem): MatchItem => {
      if (prev.id !== matchId) return prev;
      const nextStatus: MatchItem['status'] =
        detail.matchStatusIndicator === 3
          ? 'finished'
          : detail.matchStatusIndicator === 2 || detail.isLive
            ? 'live'
            : prev.status;
      return {
        ...prev,
        status: nextStatus,
        liveMinute:
          nextStatus === 'finished'
            ? undefined
            : detail.liveMinute || detail.matchStatusName || prev.liveMinute,
        statusText: detail.matchStatusName || prev.statusText,
        matchStatusIndicator: detail.matchStatusIndicator ?? prev.matchStatusIndicator,
        homeScore: detail.homeScore ?? prev.homeScore,
        awayScore: detail.awayScore ?? prev.awayScore,
        stadium: detail.stadium || prev.stadium,
        channel: detail.channel || prev.channel,
        referee: detail.referee || prev.referee,
        homeCoach: detail.homeCoach || prev.homeCoach,
        awayCoach: detail.awayCoach || prev.awayCoach,
        lineupStatus: detail.lineupStatus,
        homeFormation: detail.homeFormation ?? prev.homeFormation,
        awayFormation: detail.awayFormation ?? prev.awayFormation,
        homeLineupPlayers:
          detail.homeLineupPlayers.length > 0
            ? detail.homeLineupPlayers
            : prev.homeLineupPlayers,
        awayLineupPlayers:
          detail.awayLineupPlayers.length > 0
            ? detail.awayLineupPlayers
            : prev.awayLineupPlayers,
        homeBenchPlayers:
          detail.homeBenchPlayers && detail.homeBenchPlayers.length > 0
            ? detail.homeBenchPlayers
            : prev.homeBenchPlayers,
        awayBenchPlayers:
          detail.awayBenchPlayers && detail.awayBenchPlayers.length > 0
            ? detail.awayBenchPlayers
            : prev.awayBenchPlayers,
        events: detail.events.length > 0 ? detail.events : prev.events,
        stats: detail.stats && detail.stats.length > 0 ? detail.stats : prev.stats,
        highlights: detail.highlights.length > 0 ? detail.highlights : prev.highlights,
        highlightVideo: detail.highlightVideo ?? prev.highlightVideo,
        videos: detail.videos && detail.videos.length > 0 ? detail.videos : prev.videos,
      };
    };

    setLiveMatches((prev) => prev.map(applyPatch));
    setSelectedMatch((curr) => (curr && curr.id === matchId ? applyPatch(curr) : curr));
  }, []);

  // Active-match real-time polling (every 3s) — patches scores/live minute/lineups/events live & emits instant notifications
  useEffect(() => {
    interface YsLiveResponse {
      ysMatchId: string;
      source: 'yallashoot';
      homeScore?: number;
      awayScore?: number;
      statusText: string;
      liveMinute?: string;
      matchStatusIndicator: 1 | 2 | 3;
      events: MatchItem['events'];
      updatedAt: string;
    }

    let pollTick = 0;
    let pollInFlight = false;

    const makeEvKey = (ev: NonNullable<MatchItem['events']>[number]) =>
      `${ev.type}-${ev.minute}-${normalizeArabicName(ev.player)}-${ev.teamSide}`;

    const emitEventAlerts = (
      m: MatchItem,
      events: NonNullable<MatchItem['events']>,
      scoreDisplay: string,
      allLineupPlayers: Array<{name: string; photoUrl?: string}>,
      keyScope: string
    ): {changed: boolean; firedScoring: boolean} => {
      const isAr = settings.language === 'ar';
      let changed = false;
      let firedScoring = false;
      const prevEvents = seenEventsRef.current[keyScope];

      for (const ev of events) {
        const key = makeEvKey(ev);
        if (prevEvents.has(key)) continue;
        prevEvents.add(key);
        changed = true;

        const minLabel = ev.extraMinute ? `${ev.minute}+${ev.extraMinute}'` : `${ev.minute}'`;
        const resolvedPhoto = resolvePlayerPhoto(
          ev.player,
          ev.playerPhoto,
          allLineupPlayers,
          activeScorers
        );

        if (ev.type === 'goal' && settings.notifications.goals) {
          firedScoring = true;
          const eventIsAhly =
            ev.teamSide === 'home'
              ? Boolean(m.homeTeam.isAhly)
              : ev.teamSide === 'away'
                ? Boolean(m.awayTeam.isAhly)
                : false;
          const teamLabel =
            ev.teamSide === 'home'
              ? m.homeTeam.name
              : ev.teamSide === 'away'
                ? m.awayTeam.name
                : '';
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title: isAr
              ? eventIsAhly
                ? `هدف للأهلي! (${minLabel})`
                : `هدف${teamLabel ? ` · ${teamLabel}` : ''} (${minLabel})`
              : eventIsAhly
                ? `GOAL for Al Ahly! (${minLabel})`
                : `Goal${teamLabel ? ` · ${teamLabel}` : ''} (${minLabel})`,
            playerName: ev.player,
            body: isAr ? 'اضغط لعرض أحداث المباراة' : 'Tap to open match events',
            scoreLabel: scoreDisplay,
            image: resolvedPhoto || AHLY_CREST_ICON,
            isPlayerPhoto: Boolean(resolvedPhoto),
            timestamp: new Date().toISOString(),
          });
        } else if (
          (ev.type === 'penalty' || ev.type === 'penalty_miss') &&
          settings.notifications.penalties
        ) {
          if (ev.type === 'penalty') firedScoring = true;
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title:
              ev.type === 'penalty'
                ? isAr
                  ? `ركلة جزاء! (${minLabel})`
                  : `Penalty Goal! (${minLabel})`
                : isAr
                  ? `ركلة جزاء مهدرة (${minLabel})`
                  : `Missed Penalty (${minLabel})`,
            playerName: ev.player,
            body: isAr ? 'اضغط لعرض أحداث المباراة' : 'Tap to open match events',
            scoreLabel: scoreDisplay,
            image: resolvedPhoto || AHLY_CREST_ICON,
            isPlayerPhoto: Boolean(resolvedPhoto),
            timestamp: new Date().toISOString(),
          });
        } else if (ev.type === 'var_cancel' && settings.notifications.disallowedGoal) {
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title: isAr ? `إلغاء هدف (VAR) (${minLabel})` : `Goal Disallowed (VAR) (${minLabel})`,
            playerName: ev.player,
            body: isAr ? 'اضغط لفتح أحداث المباراة' : 'Tap to open match events',
            scoreLabel: scoreDisplay,
            image: resolvedPhoto || AHLY_CREST_ICON,
            isPlayerPhoto: Boolean(resolvedPhoto),
            timestamp: new Date().toISOString(),
          });
        } else if (ev.type === 'var_review' && settings.notifications.varReview) {
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title: isAr ? `مراجعة الفار (VAR) (${minLabel})` : `VAR Review (${minLabel})`,
            body: ev.detail || ev.player,
            scoreLabel: scoreDisplay,
            image: AHLY_CREST_ICON,
            timestamp: new Date().toISOString(),
          });
        } else if ((ev.type === 'yellow' || ev.type === 'red') && settings.notifications.cards) {
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title:
              ev.type === 'red'
                ? isAr
                  ? `طرد / بطاقة حمراء (${minLabel})`
                  : `Red Card (${minLabel})`
                : isAr
                  ? `بطاقة صفراء (${minLabel})`
                  : `Yellow Card (${minLabel})`,
            playerName: ev.player,
            body: isAr ? 'اضغط لعرض أحداث المباراة' : 'Tap to open match events',
            scoreLabel: scoreDisplay,
            image: resolvedPhoto || AHLY_CREST_ICON,
            isPlayerPhoto: Boolean(resolvedPhoto),
            timestamp: new Date().toISOString(),
          });
        } else if (ev.type === 'half' && settings.notifications.halves) {
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title: ev.player,
            body: isAr ? 'تحديث مباشر لأحداث المباراة' : 'Live match update',
            scoreLabel: scoreDisplay,
            image: AHLY_CREST_ICON,
            timestamp: new Date().toISOString(),
          });
        }
      }

      return {changed, firedScoring};
    };

    const checkActiveMatch = async () => {
      if (pollInFlight) return;
      pollInFlight = true;
      pollTick += 1;

      try {
        const now = Date.now();
        const activeWindowMatches = activeMatches.filter((m) => {
          if (m.status === 'live') return true;
          if (!m.isoDate) return false;
          const kickoff = new Date(m.isoDate).getTime();
          if (!Number.isFinite(kickoff)) return false;
          return now >= kickoff - 120 * 60 * 1000 && now <= kickoff + 185 * 60 * 1000;
        });

        if (activeWindowMatches.length === 0) return;

        for (const m of activeWindowMatches) {
          const scopeKey = m.filgoalId || m.id;
          const isAr = settings.language === 'ar';
          const checkFilgoalNow =
            Boolean(m.filgoalId) &&
            (pollTick === 1 || pollTick % 4 === 0 || seenLineupRef.current[scopeKey] !== 'official');

          // 1. Primary 3-second ultra-fast live feed from Yalla Shoot (ysscores.com)
          try {
            const ysParams = new URLSearchParams({
              home: m.homeTeam.name,
              away: m.awayTeam.name,
              status: m.status,
            });
            if (m.round) ysParams.set('round', m.round);
            if (m.competition) ysParams.set('competition', m.competition);
            if (m.fotmobId) ysParams.set('fotmobId', m.fotmobId);
            const ysRes = await fetch(`/api/yallashoot/live?${ysParams.toString()}`);
            if (ysRes.ok) {
              const ys = (await ysRes.json()) as YsLiveResponse;
              const ysEvents = ys.events ?? [];
              const liveHome = ys.homeScore ?? m.homeScore ?? 0;
              const liveAway = ys.awayScore ?? m.awayScore ?? 0;
              const scoreStr = `${liveHome}-${liveAway}`;
              const scoreDisplay = `${m.homeTeam.name} ${liveHome} - ${liveAway} ${m.awayTeam.name}`;

              // Immediately patch live score/status/minute/events into the UI
              const applyYsPatch = (prev: MatchItem): MatchItem =>
                prev.id !== m.id
                  ? prev
                  : {
                      ...prev,
                      status:
                        ys.matchStatusIndicator === 3
                          ? 'finished'
                          : ys.matchStatusIndicator === 2
                            ? 'live'
                            : prev.status,
                      liveMinute:
                        ys.matchStatusIndicator === 3
                          ? undefined
                          : ys.liveMinute || ys.statusText || prev.liveMinute,
                      statusText: ys.statusText || prev.statusText,
                      matchStatusIndicator: ys.matchStatusIndicator,
                      homeScore: ys.homeScore ?? prev.homeScore,
                      awayScore: ys.awayScore ?? prev.awayScore,
                      events: ysEvents.length > 0 ? ysEvents : prev.events,
                    };
              setLiveMatches((prev) => prev.map(applyYsPatch));
              setSelectedMatch((curr) => (curr && curr.id === m.id ? applyYsPatch(curr) : curr));

              if (!seenEventsRef.current[scopeKey]) {
                seenEventsRef.current[scopeKey] = new Set(ysEvents.map(makeEvKey));
                seenScoreRef.current[scopeKey] = scoreStr;
                seenMatchPhaseRef.current[scopeKey] = ys.matchStatusIndicator;
              } else {
                let somethingChanged = false;
                const prevPhase = seenMatchPhaseRef.current[scopeKey];
                seenMatchPhaseRef.current[scopeKey] = ys.matchStatusIndicator;

                if (prevPhase === 1 && ys.matchStatusIndicator === 2 && settings.notifications.matchStartEnd) {
                  somethingChanged = true;
                  triggerMatchAlert({
                    id: `ko-${scopeKey}-${Date.now()}`,
                    matchId: m.id,
                    targetTab: 'events',
                    title: isAr ? 'بداية المباراة!' : 'Kick-off!',
                    body: isAr ? `${m.homeTeam.name} ضد ${m.awayTeam.name}` : `${m.homeTeam.name} vs ${m.awayTeam.name}`,
                    scoreLabel: scoreDisplay,
                    image: AHLY_CREST_ICON,
                    timestamp: new Date().toISOString(),
                  });
                } else if (prevPhase === 2 && ys.matchStatusIndicator === 3 && settings.notifications.matchStartEnd) {
                  somethingChanged = true;
                  triggerMatchAlert({
                    id: `ft-live-${scopeKey}-${Date.now()}`,
                    matchId: m.id,
                    targetTab: 'events',
                    title: isAr ? 'نهاية المباراة!' : 'Full Time!',
                    body: isAr ? 'اضغط لعرض الأحداث والنتيجة النهائية' : 'Tap to view final events and score',
                    scoreLabel: scoreDisplay,
                    image: AHLY_CREST_ICON,
                    timestamp: new Date().toISOString(),
                  });
                }

                const allLineupPlayers = [
                  ...(m.homeLineupPlayers ?? []),
                  ...(m.awayLineupPlayers ?? []),
                ];
                const {changed, firedScoring} = emitEventAlerts(
                  m,
                  ysEvents,
                  scoreDisplay,
                  allLineupPlayers,
                  scopeKey
                );
                somethingChanged = somethingChanged || changed;

                const prevScore = seenScoreRef.current[scopeKey];
                seenScoreRef.current[scopeKey] = scoreStr;
                if (prevScore && prevScore !== scoreStr && !firedScoring && settings.notifications.goals) {
                  somethingChanged = true;
                  const latestGoal = [...ysEvents]
                    .reverse()
                    .find((ev) => ev.type === 'goal' || ev.type === 'penalty');
                  const latestGoalPhoto = latestGoal
                    ? resolvePlayerPhoto(
                        latestGoal.player,
                        latestGoal.playerPhoto,
                        allLineupPlayers,
                        activeScorers
                      )
                    : undefined;
                  triggerMatchAlert({
                    id: `score-${scopeKey}-${Date.now()}`,
                    matchId: m.id,
                    targetTab: 'events',
                    title: isAr ? 'تغيّر النتيجة!' : 'Score Update!',
                    playerName: latestGoal?.player,
                    body: isAr ? 'اضغط لمتابعة أحداث المباراة' : 'Tap to follow match events',
                    scoreLabel: scoreDisplay,
                    image: latestGoalPhoto || AHLY_CREST_ICON,
                    isPlayerPhoto: Boolean(latestGoalPhoto),
                    timestamp: new Date().toISOString(),
                  });
                }

                if (somethingChanged) {
                  setMatchRefreshSignal((v) => v + 1);
                }
              }
            }
          } catch {
            // Continue to FilGoal backup seamlessly
          }

          // 2. FilGoal sync every 4th tick (~12s) for Official Starting XI, stadium/referee & extra VAR commentary
          if (checkFilgoalNow && m.filgoalId) {
            try {
              const res = await fetch(`/api/match/${encodeURIComponent(m.filgoalId)}?refresh=1`);
              if (!res.ok) continue;
              const detail = (await res.json()) as MatchDetailApiResponse;
              patchMatchLive(m.id, detail);

              const liveHome = detail.homeScore ?? m.homeScore ?? 0;
              const liveAway = detail.awayScore ?? m.awayScore ?? 0;
              const scoreDisplay = `${m.homeTeam.name} ${liveHome} - ${liveAway} ${m.awayTeam.name}`;

              if (!seenEventsRef.current[scopeKey]) {
                seenEventsRef.current[scopeKey] = new Set((detail.events ?? []).map(makeEvKey));
                seenScoreRef.current[scopeKey] = `${liveHome}-${liveAway}`;
                seenLineupRef.current[scopeKey] = detail.lineupStatus;
                if (detail.matchStatusIndicator) {
                  seenMatchPhaseRef.current[scopeKey] = detail.matchStatusIndicator;
                }
                continue;
              }

              const prevLineup = seenLineupRef.current[scopeKey];
              seenLineupRef.current[scopeKey] = detail.lineupStatus;
              if (
                prevLineup !== 'official' &&
                detail.lineupStatus === 'official' &&
                settings.notifications.officialLineup
              ) {
                setMatchRefreshSignal((v) => v + 1);
                triggerMatchAlert({
                  id: `lineup-${scopeKey}-${Date.now()}`,
                  matchId: m.id,
                  targetTab: 'lineup',
                  title: isAr ? 'نزل التشكيل الرسمي!' : 'Official Lineup Announced!',
                  scoreLabel: `${m.homeTeam.name} × ${m.awayTeam.name}`,
                  body: isAr ? 'اضغط لعرض التشكيل الرسمي' : 'Tap to view starting XI',
                  image: AHLY_CREST_ICON,
                  timestamp: new Date().toISOString(),
                });
              }

              // Also catch any VAR review commentary or missed event from FilGoal
              const allLineupPlayers = [
                ...(detail.homeLineupPlayers ?? []),
                ...(detail.awayLineupPlayers ?? []),
                ...(m.homeLineupPlayers ?? []),
                ...(m.awayLineupPlayers ?? []),
              ];
              const {changed} = emitEventAlerts(
                m,
                detail.events ?? [],
                scoreDisplay,
                allLineupPlayers,
                scopeKey
              );
              if (changed) setMatchRefreshSignal((v) => v + 1);
            } catch {
              // Ignore transient errors
            }
          }
        }
      } finally {
        pollInFlight = false;
      }
    };

    void checkActiveMatch();
    const pollId = window.setInterval(() => {
      void checkActiveMatch();
    }, 3 * 1000);

    // Keep standings/match schedule synced quickly during live match windows (every 30s)
    const liveTableId = window.setInterval(() => {
      const now = Date.now();
      const hasLiveWindow = activeMatches.some((m) => {
        if (!m.isoDate) return false;
        const kickoff = new Date(m.isoDate).getTime();
        return Number.isFinite(kickoff) && now >= kickoff - 90 * 60 * 1000 && now <= kickoff + 150 * 60 * 1000;
      });
      if (hasLiveWindow) {
        void fetchLiveClubData(true);
      }
    }, 30 * 1000);

    return () => {
      window.clearInterval(pollId);
      window.clearInterval(liveTableId);
    };
  }, [activeMatches, activeScorers, fetchLiveClubData, settings.language, settings.notifications, triggerMatchAlert]);

  const handleTestNotification = async () => {
    const sampleMatch = activeMatches.find((m) => m.status === 'finished') ?? activeMatches[0];
    const isAr = settings.language === 'ar';
    const scoreLabel = sampleMatch
      ? sampleMatch.status === 'finished'
        ? `${sampleMatch.homeTeam.name} ${sampleMatch.homeScore ?? 0} - ${sampleMatch.awayScore ?? 0} ${sampleMatch.awayTeam.name}`
        : `${sampleMatch.homeTeam.name} ${t.vs} ${sampleMatch.awayTeam.name}`
      : isAr
        ? 'الأهلي'
        : 'Al Ahly';

    let scorerName: string | undefined;
    let scorerPhoto: string | undefined;
    let minuteLabel = '';

    const pickGoalEvent = (
      events: MatchItem['events'] | undefined,
      lineups: Array<{name: string; photoUrl?: string}>
    ) => {
      const goalEv = (events ?? []).find((e) => e.type === 'goal' || e.type === 'penalty');
      if (!goalEv) return false;
      scorerName = goalEv.player;
      scorerPhoto = resolvePlayerPhoto(goalEv.player, goalEv.playerPhoto, lineups, activeScorers);
      minuteLabel = goalEv.extraMinute ? `${goalEv.minute}+${goalEv.extraMinute}'` : `${goalEv.minute}'`;
      return true;
    };

    const existingLineups = [
      ...(sampleMatch?.homeLineupPlayers ?? []),
      ...(sampleMatch?.awayLineupPlayers ?? []),
    ];

    // 1. Try real live Yalla Shoot goal event + HD portrait first
    let found = false;
    if (sampleMatch) {
      try {
        const ysRes = await fetch(
          `/api/yallashoot/live?home=${encodeURIComponent(sampleMatch.homeTeam.name)}&away=${encodeURIComponent(sampleMatch.awayTeam.name)}&status=finished`
        );
        if (ysRes.ok) {
          const ys = (await ysRes.json()) as {events?: MatchItem['events']};
          found = pickGoalEvent(ys.events, existingLineups);
        }
      } catch {
        // Fall back below
      }
    }

    // 2. Fallback to FilGoal match events
    if (!found) {
      found = pickGoalEvent(sampleMatch?.events, existingLineups);
    }
    if ((!found || !scorerPhoto) && sampleMatch?.filgoalId) {
      try {
        const res = await fetch(`/api/match/${encodeURIComponent(sampleMatch.filgoalId)}`);
        if (res.ok) {
          const detail = (await res.json()) as MatchDetailApiResponse;
          const detailLineups = [
            ...(detail.homeLineupPlayers ?? []),
            ...(detail.awayLineupPlayers ?? []),
          ];
          found = pickGoalEvent(detail.events, detailLineups) || found;
        }
      } catch {
        // Fallback to top scorers list
      }
    }

    if (!scorerName) {
      const topScorer = activeScorers.find((s) => s.photoUrl) ?? activeScorers[0];
      if (topScorer) {
        scorerName = topScorer.player;
        scorerPhoto = topScorer.photoUrl;
      }
    }

    let effectivePermission: NotificationPermission | 'unsupported' =
      typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported';
    if (effectivePermission === 'default') {
      effectivePermission = await requestNotificationPermission();
    } else {
      setNotificationPermission(effectivePermission);
    }

    const title = minuteLabel
      ? isAr
        ? `هدف للأهلي! (${minuteLabel})`
        : `GOAL for Al Ahly! (${minuteLabel})`
      : isAr
        ? 'هدف للأهلي!'
        : 'GOAL for Al Ahly!';
    const bodyText = isAr ? 'اضغط لعرض أحداث المباراة' : 'Tap to open match events';
    const bannerPayload: MatchAlertBanner = {
      id: `preview-${Date.now()}`,
      matchId: sampleMatch?.id || '',
      targetTab: 'events',
      title,
      playerName: scorerName,
      body:
        effectivePermission === 'denied'
          ? isAr
            ? 'فعّل إذن الإشعارات من إعدادات التليفون عشان توصلك بره التطبيق'
            : 'Enable notification permission in phone settings to receive alerts'
          : bodyText,
      scoreLabel,
      image: scorerPhoto || AHLY_CREST_ICON,
      isPlayerPhoto: Boolean(scorerPhoto),
      timestamp: new Date().toISOString(),
    };

    if (effectivePermission === 'granted') {
      const subResult = pushEndpointRef.current
        ? {endpoint: pushEndpointRef.current}
        : await syncPushSubscription(settings.notifications, settings.language, {assumeGranted: true});
      let pushedFromServer = false;
      let serverError = subResult.error || '';
      if (subResult.endpoint) {
        const sendTest = async (endpoint: string) =>
          fetch('/api/push/test', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              endpoint,
              title,
              body: [scorerName, scoreLabel, bodyText].filter(Boolean).join('\n'),
              icon: scorerPhoto,
              actionLabel: isAr ? 'عرض الأحداث' : 'Open Events',
              matchId: sampleMatch?.id || '',
              matchTab: 'events',
            }),
          });
        try {
          let pushRes = await sendTest(subResult.endpoint);
          if (pushRes.status === 404 || pushRes.status === 410) {
            pushEndpointRef.current = null;
            const retrySub = await syncPushSubscription(settings.notifications, settings.language, {silent: true});
            if (retrySub.endpoint) {
              pushRes = await sendTest(retrySub.endpoint);
            }
          }
          if (pushRes.ok) {
            pushedFromServer = true;
            setNotificationStatus({
              tone: 'ok',
              message: isAr
                ? 'تم إرسال إشعار الخلفية من السيرفر لهاتفك بنجاح.'
                : 'Background push sent from server successfully.',
            });
          } else {
            const errJson = (await pushRes.json().catch(() => ({}))) as {error?: string};
            serverError = errJson.error || `HTTP ${pushRes.status}`;
          }
        } catch (err) {
          serverError = err instanceof Error ? err.message : 'Network error';
        }
      }

      if (!pushedFromServer) {
        setNotificationStatus({
          tone: 'warn',
          message: isAr
            ? `تعذر الإرسال عبر السيرفر (${serverError || 'غير متصل'}) — تم تجربة إشعار محلي مباشر.`
            : `Server push failed (${serverError || 'offline'}) — sending local alert.`,
        });
      }
      triggerMatchAlert(bannerPayload, {skipOsNotification: pushedFromServer});
    } else {
      setNotificationStatus({
        tone: effectivePermission === 'denied' ? 'error' : 'warn',
        message: isAr
          ? effectivePermission === 'denied'
            ? 'إذن الإشعارات مرفوض في إعدادات التليفون/المتصفح.'
            : 'يرجى السماح بالإشعارات أولاً عشان توصلك بره التطبيق.'
          : effectivePermission === 'denied'
            ? 'Notifications are blocked in browser/phone settings.'
            : 'Allow notifications first to receive OS alerts.',
      });
      triggerMatchAlert(bannerPayload, {skipOsNotification: true});
    }
  };

  const nextMatch = useMemo(() => {
    const live = activeMatches.find((m) => m.status === 'live');
    if (live) return live;
    const now = Date.now();
    const upcoming = activeMatches
      .filter((m) => m.status === 'upcoming')
      .slice()
      .sort((a, b) => {
        const ta = a.isoDate ? new Date(a.isoDate).getTime() : Number.MAX_SAFE_INTEGER;
        const tb = b.isoDate ? new Date(b.isoDate).getTime() : Number.MAX_SAFE_INTEGER;
        return ta - tb;
      });
    const freshUpcoming = upcoming.find((m) => {
      if (!m.isoDate) return true;
      const ts = new Date(m.isoDate).getTime();
      return !Number.isFinite(ts) || ts >= now - 3 * 60 * 60 * 1000;
    });
    return freshUpcoming ?? upcoming[0] ?? activeMatches[0];
  }, [activeMatches]);

  // Daily rotating archive story deterministic by day-of-year
  const dailyStory = useMemo(() => {
    const dayIdx = getDayOfYear(new Date());
    return CLUB_STORIES[dayIdx % CLUB_STORIES.length];
  }, []);

  const navigate = (tab: NavTab) => {
    setSelectedMatch(null);
    setSelectedArticle(null);
    setSelectedStory(null);
    setActiveTab(tab);
    if (tab !== 'more') setMoreSection('menu');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openStoriesInMore = () => {
    setSelectedMatch(null);
    setSelectedArticle(null);
    setSelectedStory(null);
    setActiveTab('more');
    setMoreSection('stories');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const openSavedInMore = () => {
    setSelectedMatch(null);
    setSelectedArticle(null);
    setSelectedStory(null);
    setActiveTab('more');
    setMoreSection('saved');
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const toggleSaveNews = (id: string) => {
    setSavedNewsIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSaveStory = (id: string) => {
    setSavedStoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const updateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({...prev, ...patch}));
  };

  const updateNotification = (key: keyof AppSettings['notifications'], value: boolean) => {
    setSettings((prev) => ({
      ...prev,
      notifications: {
        ...prev.notifications,
        [key]: value,
      },
    }));
  };

  const resetAllData = () => {
    setSettings(DEFAULT_SETTINGS);
    setSavedNewsIds([]);
    setSavedStoryIds([]);
  };

  const handleRefreshAll = useCallback(async () => {
    setMatchRefreshSignal((prev) => prev + 1);
    await Promise.allSettled([fetchLiveNews(true), fetchLiveClubData(true)]);
  }, [fetchLiveNews, fetchLiveClubData]);

  const PULL_THRESHOLD = 68;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isPullRefreshing || selectedArticle || selectedStory) return;
    if (window.scrollY <= 0) {
      touchStartYRef.current = e.touches[0].clientY;
    } else {
      touchStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || isPullRefreshing) return;
    if (window.scrollY > 0) {
      touchStartYRef.current = null;
      pullDistanceRef.current = 0;
      setPullDistance(0);
      return;
    }
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      const damped = Math.min(96, Math.round(delta * 0.5));
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    } else {
      pullDistanceRef.current = 0;
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (touchStartYRef.current === null) return;
    const distance = pullDistanceRef.current;
    touchStartYRef.current = null;
    if (distance >= PULL_THRESHOLD && !isPullRefreshing) {
      setIsPullRefreshing(true);
      setPullDistance(52);
      void handleRefreshAll().finally(() => {
        setIsPullRefreshing(false);
        pullDistanceRef.current = 0;
        setPullDistance(0);
      });
    } else {
      pullDistanceRef.current = 0;
      setPullDistance(0);
    }
  };

  useEffect(() => {
    const el = rootContainerRef.current;
    if (!el) return;
    const onNativeTouchMove = (e: TouchEvent) => {
      if (touchStartYRef.current === null || isPullRefreshing) return;
      if (window.scrollY > 0) return;
      const delta = e.touches[0].clientY - touchStartYRef.current;
      if (delta > 6 && e.cancelable) {
        e.preventDefault();
      }
    };
    el.addEventListener('touchmove', onNativeTouchMove, {passive: false});
    return () => el.removeEventListener('touchmove', onNativeTouchMove);
  }, [isPullRefreshing]);

  const currentStoryIndex = selectedStory
    ? CLUB_STORIES.findIndex((s) => s.id === selectedStory.id)
    : -1;

  return (
    <div
      ref={rootContainerRef}
      dir={isRtl ? 'rtl' : 'ltr'}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-dvh bg-[#F6F6F7] text-[#141418] dark:bg-[#000000] dark:text-[#F4F4F6] flex flex-col overscroll-y-none"
    >
      {/* Pull-to-refresh Indicator */}
      {(pullDistance > 0 || isPullRefreshing) && (
        <div
          className="fixed top-[58px] md:top-[74px] inset-x-0 z-40 flex justify-center pointer-events-none transition-transform duration-150"
          style={{transform: `translateY(${Math.min(pullDistance, 64)}px)`}}
        >
          <div className="w-10 h-10 rounded-full bg-white dark:bg-[#17171C] border border-[#E6E6EB] dark:border-white/[0.1] shadow-lg flex items-center justify-center text-[#C1121F]">
            <RefreshCw
              className={`w-5 h-5 transition-transform ${
                isPullRefreshing ? 'animate-spin' : ''
              }`}
              style={
                !isPullRefreshing
                  ? {transform: `rotate(${Math.min(pullDistance * 4, 300)}deg)`}
                  : undefined
              }
            />
          </div>
        </div>
      )}


      {/* Top Header */}
      <header className="sticky top-0 z-30 pt-safe bg-white dark:bg-[#121216] border-b border-[#E5E5EB] dark:border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-[52px] md:h-[68px] px-4 md:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C1121F] rounded-lg"
          >
            <AhlyEmblem size={32} />
            <span className="font-display text-lg md:text-xl font-extrabold tracking-tight text-[#141418] dark:text-white">
              {t.brand}
            </span>
          </button>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-semibold"
            aria-label={t.brand}
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#C1121F]'
                      : 'text-[#52525E] dark:text-[#B0B0BE] hover:text-[#141418] dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[20px] h-[2px] bg-[#C1121F]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={openSavedInMore}
              className="hidden md:inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-[#C1121F] hover:bg-[#9E0E19] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{t.saved}</span>
            </button>
            <button
              type="button"
              onClick={openSavedInMore}
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3E3E4A] dark:text-[#EAEAEF] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] cursor-pointer"
              aria-label={t.saved}
            >
              <Bookmark className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — Dedicated full-page reader for Match Center or Article/Story */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 md:pt-8 pb-24 md:pb-14">
        {selectedMatch ? (
          <MatchModal
            match={selectedMatch}
            initialTab={matchModalTab}
            numerals={settings.numerals}
            language={settings.language}
            nowMs={nowMs}
            refreshSignal={matchRefreshSignal}
            scorers={activeScorers}
            onMatchDetailUpdate={patchMatchLive}
            onClose={() => {
              setSelectedMatch(null);
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
          />
        ) : selectedArticle || selectedStory ? (
          <ArticleModal
            article={selectedArticle}
            story={selectedStory}
            isSaved={
              selectedArticle
                ? savedNewsIds.includes(selectedArticle.id)
                : selectedStory
                  ? savedStoryIds.includes(selectedStory.id)
                  : false
            }
            fontSize={settings.fontSize}
            numerals={settings.numerals}
            language={settings.language}
            onToggleSave={() => {
              if (selectedArticle) toggleSaveNews(selectedArticle.id);
              else if (selectedStory) toggleSaveStory(selectedStory.id);
            }}
            onClose={() => {
              setSelectedArticle(null);
              setSelectedStory(null);
              window.scrollTo({top: 0, behavior: 'smooth'});
            }}
            onPrevStory={
              selectedStory && currentStoryIndex > 0
                ? () => setSelectedStory(CLUB_STORIES[currentStoryIndex - 1])
                : undefined
            }
            onNextStory={
              selectedStory && currentStoryIndex >= 0 && currentStoryIndex < CLUB_STORIES.length - 1
                ? () => setSelectedStory(CLUB_STORIES[currentStoryIndex + 1])
                : undefined
            }
          />
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                nextMatch={nextMatch}
                standings={activeStandings}
                leagueRoundLabel={leagueRoundLabel}
                news={activeNews}
                newsUpdatedAt={newsUpdatedAt}
                dailyStory={dailyStory}
                savedNewsIds={savedNewsIds}
                numerals={settings.numerals}
                language={settings.language}
                nowMs={nowMs}
                onNavigate={navigate}
                onOpenStories={openStoriesInMore}
                onSelectMatch={(match) => {
                  setSelectedArticle(null);
                  setSelectedStory(null);
                  setMatchModalTab(match.status === 'upcoming' ? 'details' : 'events');
                  setSelectedMatch(match);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onSelectArticle={(article) => {
                  setSelectedMatch(null);
                  setSelectedStory(null);
                  setSelectedArticle(article);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onSelectStory={(story) => {
                  setSelectedMatch(null);
                  setSelectedArticle(null);
                  setSelectedStory(story);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onToggleSaveNews={toggleSaveNews}
              />
            )}

            {activeTab === 'news' && (
              <NewsView
                news={activeNews}
                newsUpdatedAt={newsUpdatedAt}
                newsError={newsError}
                savedNewsIds={savedNewsIds}
                numerals={settings.numerals}
                language={settings.language}
                onRefreshNews={() => void fetchLiveNews(true)}
                onSelectArticle={(article) => {
                  setSelectedMatch(null);
                  setSelectedStory(null);
                  setSelectedArticle(article);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onToggleSaveNews={toggleSaveNews}
              />
            )}

            {activeTab === 'matches' && (
              <MatchesView
                matches={activeMatches}
                error={clubError}
                onRefresh={() => void fetchLiveClubData(true)}
                numerals={settings.numerals}
                language={settings.language}
                onSelectMatch={(match) => {
                  setSelectedArticle(null);
                  setSelectedStory(null);
                  setMatchModalTab(match.status === 'upcoming' ? 'details' : 'events');
                  setSelectedMatch(match);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
              />
            )}

            {activeTab === 'standings' && (
              <StandingsView
                leagueRows={activeStandings}
                africaRows={activeAfricaStandings}
                africaGroups={liveAfricaGroups}
                scorers={activeScorers}
                leagueRoundLabel={leagueRoundLabel}
                africaGroupLabel={africaGroupLabel}
                loading={clubLoading}
                error={clubError}
                onRefresh={() => void fetchLiveClubData(true)}
                numerals={settings.numerals}
                language={settings.language}
                onSelectPlayer={handleOpenPlayer}
              />
            )}

            {activeTab === 'stats' && (
              <div className="animate-view-fade space-y-6">
                <div>
                  <h1 className="font-display text-2xl md:text-3xl font-bold text-[#141418] dark:text-white">
                    {t.analyticsTitle}
                  </h1>
                  <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">
                    {isRtl
                      ? 'إحصائيات موسم الأهلي الكاملة وتحليلات الأداء الهجومي والدفاعي والاستحواذ والأهداف المتوقعة'
                      : 'Comprehensive Al Ahly season analytics, possession, xG, and squad performance'}
                  </p>
                </div>
                <AnalyticsView
                  matches={activeMatches}
                  scorers={activeScorers}
                  standings={activeStandings}
                  teamLeaders={liveTeamLeaders}
                  advancedStats={liveAdvancedStats}
                  numerals={settings.numerals}
                  language={settings.language}
                  onSelectPlayer={handleOpenPlayer}
                />
              </div>
            )}

            {activeTab === 'more' && (
              <MoreView
                section={moreSection}
                stories={CLUB_STORIES}
                news={activeNews}
                trophies={TROPHIES_DATA}
                scorers={activeScorers}
                matches={activeMatches}
                savedNewsIds={savedNewsIds}
                savedStoryIds={savedStoryIds}
                settings={settings}
                notificationPermission={notificationPermission}
                notificationStatus={notificationStatus}
                onChangeSection={(sec) => {
                  setMoreSection(sec);
                  window.scrollTo({top: 0, behavior: 'smooth'});
                }}
                onSelectStory={(story) => {
                  setSelectedMatch(null);
                  setSelectedArticle(null);
                  setSelectedStory(story);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onSelectArticle={(article) => {
                  setSelectedMatch(null);
                  setSelectedStory(null);
                  setSelectedArticle(article);
                  window.scrollTo({top: 0, behavior: 'auto'});
                }}
                onSelectPlayer={handleOpenPlayer}
                onToggleSaveStory={toggleSaveStory}
                onToggleSaveNews={toggleSaveNews}
                onUpdateSettings={updateSettings}
                onUpdateNotification={updateNotification}
                onRequestNotificationPermission={() => void requestNotificationPermission()}
                onTestNotification={handleTestNotification}
                onResetAllData={resetAllData}
              />
            )}
          </>
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block bg-white dark:bg-[#111115] border-t border-[#E6E6EB] dark:border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between gap-4 text-xs text-[#646473] dark:text-[#9C9CAA]">
          <span>{t.footerNote}</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={openStoriesInMore}
              className="hover:text-[#C1121F] transition-colors cursor-pointer"
            >
              {t.storiesTitle}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedMatch(null);
                setSelectedArticle(null);
                setSelectedStory(null);
                setActiveTab('more');
                setMoreSection('settings');
                window.scrollTo({top: 0, behavior: 'smooth'});
              }}
              className="hover:text-[#C1121F] transition-colors cursor-pointer"
            >
              {t.settingsTitle}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-[#000000] border-t border-black/[0.08] dark:border-white/[0.12] pb-safe"
        aria-label={t.brand}
      >
        <div className="grid grid-cols-6 h-[64px] items-center px-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const renderTabIcon = (id: NavTab) => {
              switch (id) {
                case 'home':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden="true">
                      <path d="M12 3.2L3 10.6h2.6V20h5.1v-5.6h2.6V20h5.1v-9.4H21L12 3.2z" />
                    </svg>
                  );
                case 'news':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="currentColor" aria-hidden="true">
                      <path d="M4 4l1.5 1.4L7 4l1.5 1.4L10 4l1.5 1.4L13 4l1.5 1.4L16 4l1.5 1.4L19 4v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4zm3 5v2h10V9H7zm0 4v2h6v-2H7zm0 3v1.5h10V16H7z" />
                    </svg>
                  );
                case 'matches':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[20px] h-[20px]" fill="currentColor" aria-hidden="true">
                      <path d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm-2 8v9h14v-9H5zm2 2h2v2H7v-2zm4 0h2v2h-2v-2zm4 0h2v2h-2v-2zm-8 4h2v2H7v-2zm4 0h2v2h-2v-2zm4 0h2v2h-2v-2z" />
                    </svg>
                  );
                case 'standings':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden="true">
                      <path d="M3 5h2.2v1.6H4v1h1.2v.8H3v1h3.2V4H3v1zm0 5.5h3.2v1H4.4l1.8 2v1H3v-1h1.8l-1.8-2v-1zm0 6h2.2v1H3.6v1h1.6v1H3v1h3.2v-5H3v1zM8.5 6h12v2h-12V6zm0 5h12v2h-12v-2zm0 5h12v2h-12v-2z" />
                    </svg>
                  );
                case 'stats':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="currentColor" aria-hidden="true">
                      <path d="M4 11h4v9H4v-9zm6-7h4v16h-4V4zm6 4h4v12h-4V8z" />
                    </svg>
                  );
                case 'more':
                  return (
                    <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" aria-hidden="true">
                      <path d="M4.5 7h15M4.5 12h15M4.5 17h15" />
                    </svg>
                  );
              }
            };

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className="relative h-full min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                aria-current={active ? 'page' : undefined}
              >
                <span
                  className={`flex items-center justify-center w-[54px] h-[30px] rounded-full transition-colors ${
                    active
                      ? 'bg-[#CE0B2A] text-white'
                      : 'text-[#66666E] dark:text-[#96969C]'
                  }`}
                >
                  {renderTabIcon(item.id)}
                </span>
                <span
                  className={`text-[10.5px] leading-none whitespace-nowrap ${
                    active
                      ? 'font-bold text-[#CE0B2A]'
                      : 'font-medium text-[#66666E] dark:text-[#96969C]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <PlayerModal
        player={selectedPlayerProfile}
        onClose={() => setSelectedPlayerProfile(null)}
        language={settings.language}
        numerals={settings.numerals}
      />
    </div>
  );
}
