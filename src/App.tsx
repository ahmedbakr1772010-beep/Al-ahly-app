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
  MATCHES_DATA,
  NEWS_DATA,
  STANDINGS_AFRICA,
  STANDINGS_LEAGUE,
  TOP_SCORERS,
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

const STORAGE_KEYS = {
  settings: 'ahly_portal_settings_v2',
  savedNews: 'ahly_portal_saved_news_v1',
  savedStories: 'ahly_portal_saved_stories_v1',
};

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

const AHLY_CREST_ICON = '/icons/icon-192.png';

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

  const [liveNews, setLiveNews] = useState<NewsArticle[]>([]);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState<string | null>(null);
  const [newsLoading, setNewsLoading] = useState(false);
  const [newsError, setNewsError] = useState<string | null>(null);

  const [liveStandings, setLiveStandings] = useState<StandingRow[]>([]);
  const [liveAfricaStandings, setLiveAfricaStandings] = useState<StandingRow[]>([]);
  const [liveAfricaGroups, setLiveAfricaGroups] = useState<StandingGroup[]>([]);
  const [liveMatches, setLiveMatches] = useState<MatchItem[]>([]);
  const [liveScorers, setLiveScorers] = useState<ScorerRow[]>([]);
  const [liveTeamLeaders, setLiveTeamLeaders] = useState<TeamLeaders | undefined>(undefined);
  const [liveAdvancedStats, setLiveAdvancedStats] = useState<AdvancedTeamStats | undefined>(undefined);
  const [leagueRoundLabel, setLeagueRoundLabel] = useState('جاري جلب أحدث جولة...');
  const [africaGroupLabel, setAfricaGroupLabel] = useState('كأس الكونفدرالية');
  const [clubLoading, setClubLoading] = useState(false);
  const [clubError, setClubError] = useState<string | null>(null);

  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const [selectedStory, setSelectedStory] = useState<ClubStory | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<MatchItem | null>(null);
  const [matchModalTab, setMatchModalTab] = useState<MatchModalTab>('details');

  const [alertBanner, setAlertBanner] = useState<MatchAlertBanner | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'));

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [matchRefreshSignal, setMatchRefreshSignal] = useState(0);
  const [pullDistance, setPullDistance] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const swRegRef = useRef<ServiceWorkerRegistration | null>(null);
  const pendingDeepLinkRef = useRef<{matchId: string; tab: MatchModalTab} | null>(null);
  const seenEventsRef = useRef<Record<string, Set<string>>>({});
  const seenScoreRef = useRef<Record<string, string>>({});
  const seenLineupRef = useRef<Record<string, 'official' | 'expected' | 'unavailable'>>({});
  const seenMatchStatusRef = useRef<Record<string, 'upcoming' | 'finished'>>({});
  const seenMatchPhaseRef = useRef<Record<string, 1 | 2 | 3>>({});
  const seenNewsIdsRef = useRef<Set<string> | null>(null);
  const pendingArticleIdRef = useRef<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Sync dark mode, lang & dir
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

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

  const activeNews = liveNews.length > 0 ? liveNews : NEWS_DATA;
  const activeStandings = liveStandings.length > 0 ? liveStandings : STANDINGS_LEAGUE;
  const activeAfricaStandings =
    liveAfricaStandings.length > 0 ? liveAfricaStandings : STANDINGS_AFRICA;
  const activeMatches = useMemo(
    () => (liveMatches.length > 0 ? liveMatches : MATCHES_DATA),
    [liveMatches]
  );
  const activeScorers = liveScorers.length > 0 ? liveScorers : TOP_SCORERS;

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
      setAlertBanner(null);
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
      setAlertBanner(null);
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
      pendingDeepLinkRef.current = {
        matchId: paramMatchId,
        tab: paramTab === 'events' || paramTab === 'lineup' || paramTab === 'stats' ? paramTab : 'events',
      };
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          swRegRef.current = reg;
        })
        .catch(() => {
          // Ignore SW registration failure in restricted environments
        });

      const handleSwMessage = (event: MessageEvent) => {
        if (event.data?.type === 'OPEN_ARTICLE' && event.data?.articleId) {
          openArticleById(String(event.data.articleId));
        } else if (event.data?.type === 'OPEN_MATCH_EVENTS' && event.data?.matchId) {
          const requestedTab = event.data?.matchTab === 'lineup' ? 'lineup' : 'events';
          openMatchOnTab(String(event.data.matchId), requestedTab);
        }
      };
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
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
    }
  }, [activeMatches]);

  // Resolve URL deep link for articles once news are loaded
  useEffect(() => {
    if (!pendingArticleIdRef.current || activeNews.length === 0) return;
    const target = activeNews.find((n) => n.id === pendingArticleIdRef.current);
    if (target) {
      setSelectedArticle(target);
      pendingArticleIdRef.current = null;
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
        setLiveNews(data.articles);
        setNewsUpdatedAt(data.updatedAt ?? new Date().toISOString());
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
      if (mapped.matches.length > 0) setLiveMatches(mapped.matches);
      if (mapped.topScorers.length > 0) setLiveScorers(mapped.topScorers);
      if (mapped.teamLeaders) setLiveTeamLeaders(mapped.teamLeaders);
      if (mapped.advancedStats) setLiveAdvancedStats(mapped.advancedStats);
      setLeagueRoundLabel(mapped.leagueRoundLabel);
      setAfricaGroupLabel(mapped.africaGroupLabel);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر جلب الترتيب والمباريات حالياً.';
      setClubError(msg);
      setLeagueRoundLabel((prev) =>
        prev === 'جاري جلب أحدث جولة...' ? 'أحدث بيانات محفوظة' : prev
      );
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

  const requestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      // Ignore
    }
  };

  const triggerMatchAlert = useCallback(
    (banner: MatchAlertBanner) => {
      setAlertBanner(banner);
      window.setTimeout(() => {
        setAlertBanner((curr) => (curr?.id === banner.id ? null : curr));
      }, 8000);

      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        const targetTab = banner.targetTab ?? 'events';
        const bodyParts = [banner.playerName, banner.scoreLabel, banner.body].filter(Boolean);
        const opts: NotificationOptions = {
          body: bodyParts.join(' · '),
          icon: banner.image || AHLY_CREST_ICON,
          badge: AHLY_CREST_ICON,
          data: banner.articleId
            ? {articleId: banner.articleId}
            : {matchId: banner.matchId, matchTab: targetTab},
        };
        if (swRegRef.current && 'showNotification' in swRegRef.current) {
          void swRegRef.current.showNotification(banner.title, opts);
        } else {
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
        }
      }
    },
    [openMatchOnTab, openArticleById]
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

  // Active-match real-time polling (every 12s) — patches scores/lineups/events live & emits instant notifications
  useEffect(() => {
    const patchMatchLive = (matchId: string, detail: MatchDetailApiResponse) => {
      const applyPatch = (prev: MatchItem): MatchItem => {
        if (prev.id !== matchId) return prev;
        const nextStatus: MatchItem['status'] =
          detail.matchStatusIndicator === 3 ? 'finished' : prev.status;
        return {
          ...prev,
          status: nextStatus,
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
          highlights: detail.highlights.length > 0 ? detail.highlights : prev.highlights,
          highlightVideo: detail.highlightVideo ?? prev.highlightVideo,
        };
      };

      setLiveMatches((prev) => prev.map(applyPatch));
      setSelectedMatch((curr) => (curr && curr.id === matchId ? applyPatch(curr) : curr));
    };

    interface YsLiveResponse {
      ysMatchId: string;
      source: 'yallashoot';
      homeScore?: number;
      awayScore?: number;
      statusText: string;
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
          triggerMatchAlert({
            id: `ev-${keyScope}-${key}`,
            matchId: m.id,
            targetTab: 'events',
            title: isAr ? `هدف! (${minLabel})` : `GOAL! (${minLabel})`,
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
          if (!m.isoDate) return false;
          const kickoff = new Date(m.isoDate).getTime();
          if (!Number.isFinite(kickoff)) return false;
          return now >= kickoff - 90 * 60 * 1000 && now <= kickoff + 150 * 60 * 1000;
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
            const ysUrl = `/api/yallashoot/live?home=${encodeURIComponent(m.homeTeam.name)}&away=${encodeURIComponent(m.awayTeam.name)}&status=${encodeURIComponent(m.status)}`;
            const ysRes = await fetch(ysUrl);
            if (ysRes.ok) {
              const ys = (await ysRes.json()) as YsLiveResponse;
              const ysEvents = ys.events ?? [];
              const liveHome = ys.homeScore ?? m.homeScore ?? 0;
              const liveAway = ys.awayScore ?? m.awayScore ?? 0;
              const scoreStr = `${liveHome}-${liveAway}`;
              const scoreDisplay = `${m.homeTeam.name} ${liveHome} - ${liveAway} ${m.awayTeam.name}`;

              // Immediately patch live score/status/events into the UI
              const applyYsPatch = (prev: MatchItem): MatchItem =>
                prev.id !== m.id
                  ? prev
                  : {
                      ...prev,
                      status: ys.matchStatusIndicator === 3 ? 'finished' : prev.status,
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
                  title: isAr ? 'التشكيل الرسمي نزل!' : 'Official Lineup Announced!',
                  body: isAr
                    ? `${m.homeTeam.name} ضد ${m.awayTeam.name} · اضغط لعرض الملعب`
                    : `${m.homeTeam.name} vs ${m.awayTeam.name} · Tap to view XI`,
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
    const scoreLabel =
      sampleMatch?.status === 'finished'
        ? `${sampleMatch.homeTeam.name} ${sampleMatch.homeScore ?? 0} - ${sampleMatch.awayScore ?? 0} ${sampleMatch.awayTeam.name}`
        : `${sampleMatch.homeTeam.name} ${t.vs} ${sampleMatch.awayTeam.name}`;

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

    triggerMatchAlert({
      id: `preview-${Date.now()}`,
      matchId: sampleMatch.id,
      targetTab: 'events',
      title: minuteLabel
        ? isAr
          ? `هدف للأهلي! (${minuteLabel})`
          : `GOAL for Al Ahly! (${minuteLabel})`
        : isAr
          ? 'هدف للأهلي!'
          : 'GOAL for Al Ahly!',
      playerName: scorerName,
      body: isAr ? 'اضغط لعرض أحداث المباراة' : 'Tap to open match events',
      scoreLabel,
      image: scorerPhoto || AHLY_CREST_ICON,
      isPlayerPhoto: Boolean(scorerPhoto),
      timestamp: new Date().toISOString(),
    });
  };

  const nextMatch = useMemo(
    () => activeMatches.find((m) => m.status === 'upcoming') ?? activeMatches[0],
    [activeMatches]
  );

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

  const currentStoryIndex = selectedStory
    ? CLUB_STORIES.findIndex((s) => s.id === selectedStory.id)
    : -1;

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen bg-[#F6F6F7] text-[#141418] dark:bg-[#0D0D10] dark:text-[#F4F4F6] flex flex-col overscroll-y-contain"
    >
      {/* Pull-to-refresh Indicator */}
      {(pullDistance > 0 || isPullRefreshing) && (
        <div
          className="fixed top-[58px] md:top-[74px] inset-x-0 z-40 flex justify-center pointer-events-none transition-transform duration-150"
          style={{transform: `translateY(${Math.min(pullDistance, 64)}px)`}}
        >
          <div className="w-10 h-10 rounded-full bg-white dark:bg-[#1E1E25] border border-[#E6E6EB] dark:border-white/[0.12] shadow-lg flex items-center justify-center text-[#C1121F]">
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
      {/* Rich Match Alert Toast — Clicking opens match directly on Events tab */}
      {alertBanner && (
        <div
          className="fixed top-4 inset-x-4 z-[60] max-w-md mx-auto animate-modal-reveal"
          role="alert"
        >
          <div className="rounded-2xl bg-[#140A0C] text-white border border-[#C1121F]/60 shadow-2xl overflow-hidden flex items-center gap-3 p-3">
            <button
              type="button"
              onClick={() => {
                if (alertBanner.articleId) {
                  openArticleById(alertBanner.articleId);
                } else {
                  openMatchOnTab(alertBanner.matchId, alertBanner.targetTab ?? 'events');
                }
              }}
              className="flex-1 flex items-center gap-3 text-start cursor-pointer min-w-0"
            >
              {alertBanner.image ? (
                <img
                  src={alertBanner.image}
                  alt={alertBanner.playerName || ''}
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.fallback) {
                      img.dataset.fallback = '1';
                      img.src = AHLY_CREST_ICON;
                      img.className = 'w-12 h-12 rounded-xl object-contain p-1 bg-white/10 shrink-0';
                    }
                  }}
                  className={
                    alertBanner.isPlayerPhoto
                      ? 'w-14 h-14 rounded-full object-cover object-top bg-[#241317] ring-2 ring-[#E2C275]/80 shrink-0'
                      : alertBanner.image === AHLY_CREST_ICON
                        ? 'w-12 h-12 rounded-xl object-contain p-1 bg-white/10 shrink-0'
                        : 'w-12 h-12 rounded-xl object-cover shrink-0'
                  }
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-[#C1121F] flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold text-[#E2C275] truncate">
                  {alertBanner.title}
                </div>
                {alertBanner.playerName && (
                  <div className="text-sm font-extrabold text-white truncate mt-0.5">
                    {alertBanner.playerName}
                  </div>
                )}
                {alertBanner.scoreLabel && (
                  <div className="text-xs font-bold text-white/90 truncate mt-0.5">
                    {alertBanner.scoreLabel}
                  </div>
                )}
                <div className="text-[11px] text-white/75 truncate mt-0.5">
                  {alertBanner.body} · {alertBanner.articleId ? t.openArticle : t.openEvents}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setAlertBanner(null)}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-white/70 hover:text-white rounded-lg shrink-0 cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-30 h-[52px] md:h-[68px] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-md border-b border-[#E5E5EB] dark:border-white/[0.08]">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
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
                      : 'text-[#4E4E5C] dark:text-[#B4B4C2] hover:text-[#141418] dark:hover:text-white'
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
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#3E3E4B] dark:text-[#DCDCE6] hover:bg-[#F2F2F6] dark:hover:bg-white/[0.08] cursor-pointer"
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
                  setMatchModalTab('details');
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
                  setMatchModalTab('details');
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
                />
              </div>
            )}

            {activeTab === 'more' && (
              <MoreView
                section={moreSection}
                stories={CLUB_STORIES}
                news={activeNews}
                trophies={TROPHIES_DATA}
                savedNewsIds={savedNewsIds}
                savedStoryIds={savedStoryIds}
                settings={settings}
                notificationPermission={notificationPermission}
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
      <footer className="hidden md:block border-t border-[#E6E6EB] dark:border-white/[0.08] bg-white dark:bg-[#111115]">
        <div className="max-w-7xl mx-auto px-6 py-6 flex items-center justify-between gap-4 text-xs text-[#6A6A79] dark:text-[#9898A8]">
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#121216]/95 backdrop-blur-md border-t border-[#E4E4EB] dark:border-white/[0.09] pb-safe"
        aria-label={t.brand}
      >
        <div className="grid grid-cols-6 h-[62px] items-center px-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`h-full min-h-[44px] px-0.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-[#C1121F]' : 'text-[#6A6A79] dark:text-[#9A9AAA]'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-[19px] h-[19px]" />
                <span
                  className={`text-[10.5px] sm:text-[11px] leading-none whitespace-nowrap ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
