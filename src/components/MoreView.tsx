import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Globe,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Star,
  Sun,
  Trophy,
  Users,
} from 'lucide-react';
import {
  AppSettings,
  AutoRefreshMinutes,
  ClubStory,
  FontSizeOption,
  LineupPlayer,
  MatchItem,
  MoreSection,
  NewsArticle,
  NumeralSystem,
  PlayerSeasonProfile,
  ScorerRow,
  StoryEra,
  TrophyItem,
} from '../types';
import {resolvePlayerProfile} from '../data/playerProfiles';
import {formatNum, formatTextDigits} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {AhlyEmblem} from './ClubBadge';
import {SafeImage} from './SafeImage';

interface MoreViewProps {
  section: MoreSection;
  stories: ClubStory[];
  news: NewsArticle[];
  trophies: TrophyItem[];
  scorers?: ScorerRow[];
  matches?: MatchItem[];
  savedNewsIds: string[];
  savedStoryIds: string[];
  settings: AppSettings;
  notificationPermission: NotificationPermission | 'unsupported';
  notificationStatus?: {tone: 'ok' | 'warn' | 'error'; message: string} | null;
  onChangeSection: (section: MoreSection) => void;
  onSelectStory: (story: ClubStory) => void;
  onSelectArticle: (article: NewsArticle) => void;
  onSelectPlayer?: (player: {
    name: string;
    teamName?: string;
    position?: string;
    number?: number;
    photoUrl?: string;
    rating?: number;
  }) => void;
  onToggleSaveStory: (id: string) => void;
  onToggleSaveNews: (id: string) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateNotification: (key: keyof AppSettings['notifications'], value: boolean) => void;
  onRequestNotificationPermission: () => void;
  onTestNotification: () => void;
  onResetAllData: () => void;
}

const STORY_ERAS: StoryEra[] = [
  'الكل',
  'التأسيس والهوية',
  'ملحمة أفريقيا',
  'ليالي العالمية',
  'النجوم والملعب',
];

type SquadPositionFilter = 'ALL' | 'GK' | 'DEF' | 'MID' | 'FWD';

function normalizePlayerName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u0640\u064B-\u065F]/g, '')
    .replace(/\s+/g, ' ');
}

const SquadPlayerAvatar: React.FC<{
  name: string;
  photoUrl?: string;
  number?: number;
  numerals: NumeralSystem;
}> = ({name, photoUrl, number, numerals}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-gradient-to-b from-[#F6EFEF] to-[#EBDADA] dark:from-[#2B0C11] dark:to-[#17090B] flex items-center justify-center">
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-1.5 text-[#707080] dark:text-white/40">
          <AhlyEmblem size={40} className="opacity-75" />
          <span className="text-[11px] font-bold truncate max-w-[90%] px-2">
            {name.split(' ')[0]}
          </span>
        </div>
      )}
      {typeof number === 'number' && number > 0 && (
        <span className="absolute top-2 end-2 min-w-[26px] h-[22px] px-1.5 rounded-lg bg-[#C1121F] text-white text-[11px] font-extrabold tabular-nums flex items-center justify-center shadow-sm">
          {formatNum(number, numerals)}
        </span>
      )}
    </div>
  );
};

export const MoreView: React.FC<MoreViewProps> = ({
  section,
  stories,
  news,
  trophies,
  scorers = [],
  matches = [],
  savedNewsIds,
  savedStoryIds,
  settings,
  notificationPermission,
  notificationStatus,
  onChangeSection,
  onSelectStory,
  onSelectArticle,
  onSelectPlayer,
  onToggleSaveStory,
  onToggleSaveNews,
  onUpdateSettings,
  onUpdateNotification,
  onRequestNotificationPermission,
  onTestNotification,
  onResetAllData,
}) => {
  const language = settings.language;
  const t = STRINGS[language];
  const numerals = settings.numerals;
  const isRtl = language === 'ar';
  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const ForwardChevron = isRtl ? ChevronLeft : ChevronRight;

  const [era, setEra] = useState<StoryEra>('الكل');
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [squadFilter, setSquadFilter] = useState<SquadPositionFilter>('ALL');
  const [squadSearch, setSquadSearch] = useState('');
  const [liveSquad, setLiveSquad] = useState<LineupPlayer[]>([]);
  const [squadLoading, setSquadLoading] = useState(false);
  const [squadFetchedOnce, setSquadFetchedOnce] = useState(false);

  const fetchLiveSquad = useCallback(async (force = false) => {
    setSquadLoading(true);
    try {
      const res = await fetch(force ? '/api/squad?refresh=1' : '/api/squad');
      if (res.ok) {
        const data = (await res.json()) as {players?: LineupPlayer[]};
        if (Array.isArray(data.players) && data.players.length > 0) {
          setLiveSquad(data.players);
        }
      }
    } catch {
      // Fall back gracefully to built-in catalog + match lineups
    } finally {
      setSquadLoading(false);
      setSquadFetchedOnce(true);
    }
  }, []);

  useEffect(() => {
    if (section === 'squad' && !squadFetchedOnce) {
      void fetchLiveSquad(false);
    }
  }, [section, squadFetchedOnce, fetchLiveSquad]);

  const squadPlayers = useMemo<PlayerSeasonProfile[]>(() => {
    const byName = new Map<string, PlayerSeasonProfile>();

    const upsert = (input: {
      name: string;
      position?: string;
      number?: number;
      photoUrl?: string;
      rating?: number;
    }) => {
      const cleanName = input.name?.trim();
      if (!cleanName) return;
      const key = normalizePlayerName(cleanName);
      const existing = byName.get(key);
      if (existing) {
        byName.set(key, {
          ...existing,
          photoUrl: existing.photoUrl || input.photoUrl,
          number: existing.number ?? input.number,
          rating: existing.rating ?? input.rating,
        });
        return;
      }
      const profile = resolvePlayerProfile(
        {
          name: cleanName,
          teamName: 'الأهلي',
          position: input.position,
          number: input.number,
          photoUrl: input.photoUrl,
          rating: input.rating,
        },
        scorers
      );
      byName.set(key, {
        ...profile,
        teamName: 'الأهلي',
        isAhly: true,
        photoUrl: input.photoUrl || profile.photoUrl,
      });
    };

    // 1. Live FilGoal roster first so current squad & authentic photos lead
    for (const p of liveSquad) {
      upsert(p);
    }

    // 2. Enrich photos/goals/assists strictly from live Al Ahly scorers
    for (const s of scorers) {
      if (s.isAhly) {
        const key = normalizePlayerName(s.player);
        const existing = byName.get(key);
        if (existing) {
          byName.set(key, {
            ...existing,
            photoUrl: existing.photoUrl || s.photoUrl,
            goals: s.goals,
            assists: s.assists > 0 ? s.assists : existing.assists,
            matchesPlayed: s.matches || existing.matchesPlayed,
          });
        } else if (liveSquad.length === 0) {
          upsert({name: s.player, photoUrl: s.photoUrl});
        }
      }
    }

    for (const m of matches) {
      const ahlyPlayers: LineupPlayer[] = [];
      if (m.homeTeam?.isAhly) {
        if (m.homeLineupPlayers) ahlyPlayers.push(...m.homeLineupPlayers);
        if (m.homeBenchPlayers) ahlyPlayers.push(...m.homeBenchPlayers);
      }
      if (m.awayTeam?.isAhly) {
        if (m.awayLineupPlayers) ahlyPlayers.push(...m.awayLineupPlayers);
        if (m.awayBenchPlayers) ahlyPlayers.push(...m.awayBenchPlayers);
      }
      for (const p of ahlyPlayers) {
        const key = normalizePlayerName(p.name);
        const existing = byName.get(key);
        if (existing) {
          byName.set(key, {
            ...existing,
            photoUrl: existing.photoUrl || p.photoUrl,
            number: existing.number ?? p.number,
          });
        }
      }
    }

    const posRank: Record<PlayerSeasonProfile['position'], number> = {
      GK: 0,
      DEF: 1,
      MID: 2,
      FWD: 3,
    };

    return Array.from(byName.values()).sort((a, b) => {
      const diff = (posRank[a.position] ?? 2) - (posRank[b.position] ?? 2);
      if (diff !== 0) return diff;
      const numA = a.number ?? 99;
      const numB = b.number ?? 99;
      if (numA !== numB) return numA - numB;
      return a.name.localeCompare(b.name, 'ar');
    });
  }, [liveSquad, scorers, matches]);

  const totalSaved = savedNewsIds.length + savedStoryIds.length;
  const totalTrophiesCount = useMemo(
    () => trophies.reduce((sum, item) => sum + item.count, 0),
    [trophies]
  );

  const filteredStories = useMemo(
    () => (era === 'الكل' ? stories : stories.filter((s) => s.era === era)),
    [stories, era]
  );

  const savedNewsList = useMemo(
    () => news.filter((n) => savedNewsIds.includes(n.id)),
    [news, savedNewsIds]
  );

  const savedStoriesList = useMemo(
    () => stories.filter((s) => savedStoryIds.includes(s.id)),
    [stories, savedStoryIds]
  );

  const BackHeader = ({title, subtitle}: {title: string; subtitle?: string}) => (
    <div className="flex items-start gap-3 pb-4 border-b border-[#E8DADA] dark:border-[#C1121F]/22">
      <button
        type="button"
        onClick={() => {
          setConfirmReset(false);
          setResetDone(false);
          onChangeSection('menu');
        }}
        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-[#1A1112] dark:text-white hover:border-[#C49A3A]/60 transition-colors shrink-0 cursor-pointer"
        aria-label={t.navMore}
      >
        <BackIcon className="w-5 h-5" />
      </button>
      <div className="min-w-0 pt-0.5">
        <h1 className="font-display text-2xl font-bold text-[#141418] dark:text-white leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">{subtitle}</p>
        )}
      </div>
    </div>
  );

  /* ========== MENU HUB ========== */
  if (section === 'menu') {
    const items = [
      {
        id: 'squad' as const,
        icon: Users,
        title: t.squadTitle,
        description: isRtl
          ? 'تشكيلة الفريق الأول بصورهم وأرقام الموسم وتفاصيل كل لاعب'
          : 'First-team players with portraits and full season stats',
        meta: formatNum(squadPlayers.length, numerals),
      },
      {
        id: 'stories' as const,
        icon: BookOpen,
        title: t.storiesTitle,
        description: isRtl
          ? `أرشيف وتاريخ القلعة الحمراء · ${formatNum(stories.length, numerals)} حكايات خالدة`
          : `Club heritage archive · ${formatNum(stories.length, numerals)} chapters`,
        meta: isRtl ? 'الأرشيف' : 'Archive',
      },
      {
        id: 'trophies' as const,
        icon: Trophy,
        title: t.trophiesTitle,
        description: isRtl
          ? 'السجل المحلي والعربي والقاري والعالمي منذ عام التأسيس'
          : 'Domestic, Arab, continental, and global honors since 1907',
        meta: formatNum(totalTrophiesCount, numerals),
      },
      {
        id: 'saved' as const,
        icon: Bookmark,
        title: t.saved,
        description: isRtl
          ? 'الأخبار وحكايات الأرشيف التي حفظتها للعودة إليها'
          : 'Bookmarked news articles and heritage stories',
        meta: formatNum(totalSaved, numerals),
      },
      {
        id: 'settings' as const,
        icon: Settings,
        title: t.settingsTitle,
        description: isRtl
          ? 'اللغة، المظهر، حجم الخط، وإشعارات المباريات'
          : 'Language, appearance, font size, and match alerts',
        meta: language === 'ar' ? 'العربية' : 'EN',
      },
    ];

    return (
      <div className="animate-view-fade space-y-6">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#141418] dark:text-white">
            {t.moreTitle}
          </h1>
          <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">
            {isRtl
              ? 'حكايات أرشيف النادي، خزانة البطولات، المحفوظات، وإعدادات التطبيق'
              : 'Club archive, trophy cabinet, saved items, and app settings'}
          </p>
        </div>

        {/* Heritage Identity Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-[#120406] via-[#3A070E] to-[#9E0C17] border border-[#C49A3A]/35 ahly-star-glow text-white rounded-2xl p-6 md:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="pointer-events-none absolute inset-0 ahly-kit-stripe" aria-hidden="true" />
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] ahly-gold-line" aria-hidden="true" />
          <div className="relative z-10 flex items-center gap-4">
            <AhlyEmblem size={56} />
            <div>
              <h2 className="font-display text-xl md:text-2xl font-bold leading-snug">
                {t.brandFull}
              </h2>
              <p className="text-xs md:text-sm text-[#E2C275] mt-1 tabular-nums">
                {isRtl
                  ? `تأسس عام ${formatNum(1907, numerals)} · نادي القرن الأفريقي`
                  : `Founded ${formatNum(1907, numerals)} · African Club of the Century`}
              </p>
            </div>
          </div>
          <div className="relative z-10 flex items-center gap-6 pt-4 sm:pt-0 border-t sm:border-t-0 sm:border-s border-white/15 sm:ps-6">
            <div>
              <div className="font-display text-2xl font-extrabold tabular-nums">
                {formatNum(45, numerals)}
              </div>
              <div className="text-[11px] text-white/70">
                {isRtl ? 'دوري مصري' : 'League Titles'}
              </div>
            </div>
            <div>
              <div className="font-display text-2xl font-extrabold tabular-nums text-[#E2C275]">
                {formatNum(12, numerals)}
              </div>
              <div className="text-[11px] text-white/70">
                {isRtl ? 'أبطال أفريقيا' : 'CAF CL Titles'}
              </div>
            </div>
          </div>
        </div>

        {/* Menu Rows */}
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#F2E9E9] dark:divide-white/[0.07] overflow-hidden shadow-xs">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeSection(item.id)}
                className="w-full min-h-[76px] p-5 flex items-center gap-4 text-start hover:bg-[#FAFAFC] dark:hover:bg-white/[0.025] transition-colors cursor-pointer"
              >
                <div className="w-11 h-11 rounded-xl bg-[#C1121F]/[0.08] dark:bg-[#C1121F]/[0.18] text-[#C1121F] dark:text-[#FF9AA2] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-display text-base font-bold text-[#141418] dark:text-white">
                    {item.title}
                  </div>
                  <div className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5 truncate">
                    {item.description}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-medium text-[#707080] dark:text-[#A4A4B4] tabular-nums">
                    {item.meta}
                  </span>
                  <ForwardChevron className="w-4 h-4 text-[#8E8E9E]" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ========== SQUAD LIST ========== */
  if (section === 'squad') {
    const queryNorm = normalizePlayerName(squadSearch);
    const filteredSquad = squadPlayers.filter((p) => {
      if (squadFilter !== 'ALL' && p.position !== squadFilter) return false;
      if (!queryNorm) return true;
      return (
        normalizePlayerName(p.name).includes(queryNorm) ||
        String(p.number ?? '').includes(squadSearch.trim()) ||
        normalizePlayerName(p.positionLabel).includes(queryNorm)
      );
    });

    const posFilters: Array<{id: SquadPositionFilter; label: string; count: number}> = [
      {id: 'ALL', label: t.allCompetitions, count: squadPlayers.length},
      {
        id: 'GK',
        label: isRtl ? 'حراس المرمى' : 'Goalkeepers',
        count: squadPlayers.filter((p) => p.position === 'GK').length,
      },
      {
        id: 'DEF',
        label: isRtl ? 'الدفاع' : 'Defenders',
        count: squadPlayers.filter((p) => p.position === 'DEF').length,
      },
      {
        id: 'MID',
        label: isRtl ? 'خط الوسط' : 'Midfielders',
        count: squadPlayers.filter((p) => p.position === 'MID').length,
      },
      {
        id: 'FWD',
        label: isRtl ? 'الهجوم' : 'Forwards',
        count: squadPlayers.filter((p) => p.position === 'FWD').length,
      },
    ];

    const groups: Array<{key: PlayerSeasonProfile['position']; title: string; players: PlayerSeasonProfile[]}> = (
      [
        {key: 'GK' as const, title: isRtl ? 'حراس المرمى' : 'Goalkeepers'},
        {key: 'DEF' as const, title: isRtl ? 'خط الدفاع' : 'Defenders'},
        {key: 'MID' as const, title: isRtl ? 'خط الوسط' : 'Midfielders'},
        {key: 'FWD' as const, title: isRtl ? 'خط الهجوم' : 'Forwards'},
      ]
    )
      .map((g) => ({
        ...g,
        players: filteredSquad.filter((p) => p.position === g.key),
      }))
      .filter((g) => g.players.length > 0);

    const renderCard = (player: PlayerSeasonProfile) => {
      const isGk = player.position === 'GK';
      return (
        <button
          key={`${player.position}-${player.name}`}
          type="button"
          onClick={() =>
            onSelectPlayer?.({
              name: player.name,
              teamName: player.teamName,
              position: player.position,
              number: player.number,
              photoUrl: player.photoUrl,
              rating: player.rating,
            })
          }
          className="group bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 hover:border-[#C1121F]/60 rounded-2xl p-2.5 sm:p-3 flex flex-col text-start transition-all hover:shadow-md cursor-pointer"
        >
          <SquadPlayerAvatar
            name={player.name}
            photoUrl={player.photoUrl}
            number={player.number}
            numerals={numerals}
          />
          <div className="pt-2.5 flex-1 flex flex-col justify-between gap-1.5">
            <div>
              <div className="font-display text-sm font-bold text-[#141418] dark:text-white leading-snug truncate group-hover:text-[#C1121F] transition-colors">
                {player.name}
              </div>
              <div className="text-[11px] text-[#646473] dark:text-[#9E9EAE] truncate mt-0.5">
                {player.positionLabel}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1 pt-2 border-t border-[#F1F1F5] dark:border-white/[0.06] text-[11px] tabular-nums">
              <span className="text-[#5A5A68] dark:text-[#B4B4C2] font-semibold truncate">
                {typeof player.goals === 'number' && !isGk
                  ? isRtl
                    ? typeof player.assists === 'number' && player.assists > 0
                      ? `${formatNum(player.goals, numerals)} هدف · ${formatNum(player.assists, numerals)} أ`
                      : `${formatNum(player.goals, numerals)} هدف (الدوري)`
                    : typeof player.assists === 'number' && player.assists > 0
                      ? `${formatNum(player.goals, numerals)}G · ${formatNum(player.assists, numerals)}A`
                      : `${formatNum(player.goals, numerals)}G (League)`
                  : isRtl
                    ? 'عرض الأرقام'
                    : 'View stats'}
              </span>
              {typeof player.rating === 'number' && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-300 font-bold shrink-0">
                  <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                  <span>{formatNum(player.rating.toFixed(1), numerals)}</span>
                </span>
              )}
            </div>
          </div>
        </button>
      );
    };

    return (
      <div className="animate-view-fade space-y-5">
        <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6E6EB] dark:border-white/[0.08]">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onChangeSection('menu')}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-[#141418] dark:text-white hover:border-[#C1121F]/50 transition-colors shrink-0 cursor-pointer"
              aria-label={t.navMore}
            >
              <BackIcon className="w-5 h-5" />
            </button>
            <div className="min-w-0 pt-0.5">
              <h1 className="font-display text-2xl font-bold text-[#141418] dark:text-white leading-tight">
                {t.squadTitle}
              </h1>
              <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">
                {isRtl
                  ? `قائمة لاعبي الأهلي (${formatNum(squadPlayers.length, numerals)} لاعب) · اضغط على أي لاعب لعرض أرقامه هذا الموسم`
                  : `Al Ahly first-team squad (${formatNum(squadPlayers.length, numerals)}) · Tap any player for season stats`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void fetchLiveSquad(true)}
            disabled={squadLoading}
            className="min-h-[40px] min-w-[40px] px-3 rounded-xl bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-[#141418] dark:text-white hover:border-[#C1121F]/50 inline-flex items-center justify-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-60"
            aria-label={isRtl ? 'تحديث القائمة' : 'Refresh squad'}
          >
            <RefreshCw className={`w-4 h-4 ${squadLoading ? 'animate-spin text-[#C1121F]' : ''}`} />
            <span className="hidden sm:inline">{isRtl ? 'تحديث' : 'Refresh'}</span>
          </button>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#808090] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
          <input
            type="search"
            value={squadSearch}
            onChange={(e) => setSquadSearch(e.target.value)}
            placeholder={
              isRtl ? 'ابحث باسم اللاعب أو رقم القميص...' : 'Search by player name or number...'
            }
            className="w-full min-h-[44px] ps-10 pe-4 rounded-xl bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-sm text-[#141418] dark:text-white placeholder:text-[#8E8E9E] focus:outline-none focus:border-[#C1121F]/60 transition-colors"
          />
        </div>

        {/* Position Filters */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {posFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSquadFilter(f.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                squadFilter === f.id
                  ? 'bg-[#C1121F] text-white'
                  : 'bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-[#4A4A57] dark:text-[#C4C4D0] hover:border-[#C1121F]/50'
              }`}
            >
              <span>{f.label}</span>
              <span
                className={`text-[10.5px] tabular-nums ${
                  squadFilter === f.id ? 'text-white/85' : 'text-[#808090] dark:text-[#9898A8]'
                }`}
              >
                {formatNum(f.count, numerals)}
              </span>
            </button>
          ))}
        </div>

        {groups.length === 0 ? (
          <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-10 text-center">
            <Users className="w-8 h-8 text-[#9E9EAE] mx-auto mb-3" />
            <p className="font-display font-bold text-base text-[#141418] dark:text-white">
              {isRtl ? 'لا يوجد لاعب مطابق للبحث' : 'No matching players found'}
            </p>
          </div>
        ) : (
          <div className="space-y-7">
            {groups.map((group) => (
              <section key={group.key} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base md:text-lg font-bold text-[#141418] dark:text-white flex items-center gap-2">
                    <span className="w-1.5 h-5 rounded-full bg-[#C1121F]" />
                    <span>{group.title}</span>
                  </h2>
                  <span className="text-xs font-medium text-[#707080] dark:text-[#9E9EAE] tabular-nums">
                    {formatNum(group.players.length, numerals)} {isRtl ? 'لاعب' : 'players'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                  {group.players.map(renderCard)}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ========== CLUB STORIES ========== */
  if (section === 'stories') {
    const spotlight = era === 'الكل' ? filteredStories[0] : null;
    const listStories = spotlight ? filteredStories.slice(1) : filteredStories;

    return (
      <div className="animate-view-fade space-y-6">
        <BackHeader
          title={t.storiesTitle}
          subtitle={
            isRtl
              ? 'فصول موثقة من ذاكرة الأهلي المصري وتاريخ القلعة الحمراء'
              : 'Curated chapters from Al Ahly SC history'
          }
        />

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {STORY_ERAS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setEra(item)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                era === item
                  ? 'bg-[#C1121F] text-white'
                  : 'bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/24 text-[#4A4A57] dark:text-[#C4C4D0] hover:border-[#C1121F]/50'
              }`}
            >
              {item === 'الكل' ? t.allCompetitions : item}
            </button>
          ))}
        </div>

        {spotlight && (
          <article
            onClick={() => onSelectStory(spotlight)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectStory(spotlight);
              }
            }}
            className="group relative rounded-2xl overflow-hidden bg-[#1D1611] text-white min-h-[270px] flex flex-col justify-end cursor-pointer"
          >
            <SafeImage
              src={spotlight.image}
              alt={spotlight.imageAlt || spotlight.title}
              fallbackLabel={spotlight.title}
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/52 to-black/20" />
            <div className="relative z-10 p-6 md:p-8 max-w-2xl">
              <div className="text-xs font-medium text-[#E2C275] mb-2 tabular-nums">
                {formatNum(spotlight.chapterNumber, numerals)} · {spotlight.era} ·{' '}
                {formatTextDigits(spotlight.year, numerals)}
              </div>
              <h2 className="font-display text-xl md:text-2xl font-bold leading-[1.4]">
                {formatTextDigits(spotlight.title, numerals)}
              </h2>
              <p className="text-sm text-white/80 leading-relaxed mt-2 line-clamp-2">
                {formatTextDigits(spotlight.subtitle, numerals)}
              </p>
            </div>
          </article>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {listStories.map((story) => {
            const saved = savedStoryIds.includes(story.id);
            return (
              <article
                key={story.id}
                onClick={() => onSelectStory(story)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectStory(story);
                  }
                }}
                className="group bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 hover:border-[#C49A3A]/60 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer transition-colors"
              >
                <div>
                  {story.image && (
                    <div className="aspect-[16/9] w-full overflow-hidden bg-[#18181D]">
                      <SafeImage
                        src={story.image}
                        alt={story.imageAlt || story.title}
                        fallbackLabel={story.title}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  )}
                  <div className="p-5 md:p-6">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#6E675C] dark:text-[#C8B99B] mb-2 tabular-nums">
                      <span>
                        {formatNum(story.chapterNumber, numerals)} ·{' '}
                        {formatTextDigits(story.year, numerals)} · {story.era}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSaveStory(story.id);
                        }}
                        className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg shrink-0 cursor-pointer ${
                          saved
                            ? 'text-[#C1121F]'
                            : 'text-[#80808F] hover:text-[#141418] dark:hover:text-white'
                        }`}
                        aria-label={saved ? 'إزالة من المحفوظات' : 'حفظ الحكاية'}
                      >
                        <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                    <h3 className="font-display text-lg font-bold leading-[1.45] text-[#141418] dark:text-white group-hover:text-[#C1121F] transition-colors">
                      {formatTextDigits(story.title, numerals)}
                    </h3>
                    <p className="text-sm text-[#565664] dark:text-[#AEAEBC] leading-relaxed mt-2 line-clamp-2">
                      {formatTextDigits(story.subtitle, numerals)}
                    </p>
                  </div>
                </div>
                <div className="px-5 md:px-6 py-3.5 border-t border-[#F1F1F5] dark:border-white/[0.06] flex items-center justify-between text-xs text-[#6A6A79] dark:text-[#9898A8]">
                  <span className="tabular-nums">
                    {formatNum(story.readTimeMinutes, numerals)} {isRtl ? 'د قراءة' : 'min'}
                  </span>
                  <span className="font-semibold text-[#C1121F]">{t.readStory}</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  /* ========== TROPHY CABINET ========== */
  if (section === 'trophies') {
    return (
      <div className="animate-view-fade space-y-6">
        <BackHeader
          title={t.trophiesTitle}
          subtitle={
            isRtl
              ? `سجل البطولات الرسمية للنادي الأهلي (${formatNum(totalTrophiesCount, numerals)} بطولة محلية وعربية وقارية وعالمية)`
              : `Al Ahly SC official honors (${formatNum(totalTrophiesCount, numerals)} titles across all eras)`
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {trophies.map((item) => (
            <div
              key={item.id}
              className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-[#6A6A79] dark:text-[#9898A8] mb-1 tabular-nums">
                    {formatNum(item.firstYear, numerals)} – {formatNum(item.latestYear, numerals)}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#141418] dark:text-white leading-snug">
                    {item.title}
                  </h3>
                </div>
                <div className="font-display text-3xl font-extrabold tabular-nums text-[#C1121F] leading-none shrink-0">
                  {formatNum(item.count, numerals)}
                </div>
              </div>
              <p className="text-xs text-[#5A5A68] dark:text-[#A4A4B4] leading-relaxed">
                {item.note}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ========== SAVED ITEMS ========== */
  if (section === 'saved') {
    return (
      <div className="animate-view-fade space-y-6">
        <BackHeader
          title={t.saved}
          subtitle={
            isRtl
              ? 'الأخبار والحكايات المحفوظة على هذا الجهاز'
              : 'News and stories saved locally on this device'
          }
        />

        {savedNewsList.length === 0 && savedStoriesList.length === 0 ? (
          <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl p-10 text-center">
            <Bookmark className="w-8 h-8 text-[#9E9EAE] mx-auto mb-3" />
            <p className="font-display font-bold text-base text-[#141418] dark:text-white">
              {isRtl ? 'لا توجد عناصر محفوظة بعد' : 'No saved items yet'}
            </p>
            <p className="text-sm text-[#646473] dark:text-[#9C9CAA] mt-1.5">
              {isRtl
                ? 'اضغط على أيقونة الحفظ في أي خبر أو حكاية للرجوع إليها لاحقاً.'
                : 'Tap the bookmark icon on any article or story to read it later.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {savedStoriesList.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
                  {t.storiesTitle} ({formatNum(savedStoriesList.length, numerals)})
                </h2>
                <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
                  {savedStoriesList.map((story) => (
                    <div
                      key={story.id}
                      onClick={() => onSelectStory(story)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectStory(story);
                        }
                      }}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.025] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#6E675C] dark:text-[#C8B99B] tabular-nums">
                          {story.era} · {formatTextDigits(story.year, numerals)}
                        </div>
                        <div className="font-display font-bold text-sm md:text-base text-[#141418] dark:text-white truncate mt-0.5">
                          {formatTextDigits(story.title, numerals)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSaveStory(story.id);
                        }}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#C1121F] rounded-xl cursor-pointer shrink-0"
                        aria-label="Remove bookmark"
                      >
                        <Bookmark className="w-4 h-4" fill="currentColor" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {savedNewsList.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
                  {t.navNews} ({formatNum(savedNewsList.length, numerals)})
                </h2>
                <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
                  {savedNewsList.map((article) => (
                    <div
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
                      className="p-4 flex items-center justify-between gap-3 hover:bg-[#FAFAFC] dark:hover:bg-white/[0.025] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs text-[#646473] dark:text-[#9E9EAE]">
                          <span className="text-[#C1121F] font-semibold">{article.category}</span> ·{' '}
                          {formatTextDigits(article.dateLabel, numerals)}
                        </div>
                        <div className="font-display font-bold text-sm md:text-base text-[#141418] dark:text-white truncate mt-0.5">
                          {formatTextDigits(article.title, numerals)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSaveNews(article.id);
                        }}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#C1121F] rounded-xl cursor-pointer shrink-0"
                        aria-label="Remove bookmark"
                      >
                        <Bookmark className="w-4 h-4" fill="currentColor" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  /* ========== SETTINGS ========== */
  const notificationItems: Array<{
    key: keyof AppSettings['notifications'];
    title: string;
    description: string;
  }> = [
    {
      key: 'matchStartEnd',
      title: t.matchStartEnd,
      description: isRtl
        ? 'إشعار فوري عند صافرة البداية ونهاية اللقاء'
        : 'Alert on kick-off and full-time whistle',
    },
    {
      key: 'halves',
      title: t.halves,
      description: isRtl
        ? 'نهاية الشوط الأول وبداية الشوط الثاني'
        : 'Half-time and start of second half',
    },
    {
      key: 'goals',
      title: t.goals,
      description: isRtl
        ? 'صورة واسم الهداف والنتيجة فور تسجيل الهدف'
        : 'Image, scorer name, and score immediately',
    },
    {
      key: 'cards',
      title: t.cards,
      description: isRtl
        ? 'الإنذارات وحالات الطرد داخل المباراة'
        : 'Yellow and red card alerts',
    },
    {
      key: 'penalties',
      title: t.penalties,
      description: isRtl
        ? 'احتساب ضربات الجزاء وتسجيلها أو إهدارها'
        : 'Penalty awards, conversions, and misses',
    },
    {
      key: 'disallowedGoal',
      title: t.disallowedGoal,
      description: isRtl
        ? 'تنبيه فوري عند إلغاء هدف بداعي التسلل أو VAR'
        : 'Instant alert when a goal is cancelled by VAR',
    },
    {
      key: 'varReview',
      title: t.varReview,
      description: isRtl
        ? 'تنبيه لحظة بلحظة عند مراجعة أي لقطة عبر تقنية الفيديو'
        : 'Real-time alert whenever a play is reviewed by VAR',
    },
    {
      key: 'officialLineup',
      title: t.officialLineupNotif,
      description: isRtl
        ? 'إشعار فور صدور التشكيل الرسمي قبل المباراة'
        : 'Alert as soon as the official XI is announced',
    },
    {
      key: 'newNews',
      title: t.newNewsNotif,
      description: isRtl
        ? 'إشعار فوري عند نزول أي خبر جديد عن الأهلي'
        : 'Instant alert whenever a new Al Ahly news article is published',
    },
  ];

  const fontSizeOptions: Array<{id: FontSizeOption; label: string}> = [
    {id: 'small', label: t.small},
    {id: 'medium', label: t.medium},
    {id: 'large', label: t.large},
  ];

  const numeralOptions: Array<{id: NumeralSystem; label: string}> = [
    {id: 'western', label: '123'},
    {id: 'arabic', label: '١٢٣'},
  ];

  const autoRefreshOptions: Array<{id: AutoRefreshMinutes; label: string}> = [
    {id: 5, label: t.every5},
    {id: 15, label: t.every15},
    {id: 0, label: t.manual},
  ];

  return (
    <div className="animate-view-fade space-y-6">
      <BackHeader
        title={t.settingsTitle}
        subtitle={
          isRtl
            ? 'تخصيص اللغة والمظهر والتنبيهات المباشرة'
            : 'Customize language, display, and match notifications'
        }
      />

      {/* Appearance & Language */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
        {/* Language Toggle */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#C1121F]" />
              <span>{t.language}</span>
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl ? 'بدّل بين العربية والإنجليزية داخل التطبيق' : 'Switch app language between Arabic and English'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onUpdateSettings({language: 'ar'})}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                settings.language === 'ar'
                  ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                  : 'text-[#5A5A68] dark:text-[#B4B4C2]'
              }`}
            >
              العربية
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({language: 'en'})}
              className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                settings.language === 'en'
                  ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                  : 'text-[#5A5A68] dark:text-[#B4B4C2]'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Theme */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {t.theme}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl ? 'اختر بين الوضع الفاتح أو الداكن' : 'Choose light or dark mode'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onUpdateSettings({theme: 'light'})}
              className={`min-h-[40px] px-4 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                settings.theme === 'light'
                  ? 'bg-white text-[#141418] shadow-xs'
                  : 'text-[#5A5A68] dark:text-[#B4B4C2]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{t.light}</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({theme: 'dark'})}
              className={`min-h-[40px] px-4 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                settings.theme === 'dark'
                  ? 'bg-[#25252D] text-white shadow-xs'
                  : 'text-[#5A5A68] dark:text-[#B4B4C2]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{t.dark}</span>
            </button>
          </div>
        </div>

        {/* Font size */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {t.fontSize}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl ? 'يُطبَّق داخل قارئ الأخبار وحكايات النادي' : 'Applied in article and story reader'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl self-start sm:self-auto">
            {fontSizeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({fontSize: opt.id})}
                className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.fontSize === opt.id
                    ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                    : 'text-[#5A5A68] dark:text-[#B4B4C2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Numerals */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {t.numerals}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl ? 'طريقة عرض النتائج والترتيب والتواريخ' : 'Display digits style across the app'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl self-start sm:self-auto">
            {numeralOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({numerals: opt.id})}
                className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.numerals === opt.id
                    ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                    : 'text-[#5A5A68] dark:text-[#B4B4C2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auto refresh */}
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {t.autoRefresh}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl ? 'تحديث الأخبار والمباريات في الخلفية تلقائياً' : 'Background refresh interval for live feeds'}
            </p>
          </div>
          <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl self-start sm:self-auto">
            {autoRefreshOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({autoRefreshMinutes: opt.id})}
                className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  settings.autoRefreshMinutes === opt.id
                    ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                    : 'text-[#5A5A68] dark:text-[#B4B4C2]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Granular Match Notifications */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
        <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#141418] dark:text-white">
              {t.notificationsTitle}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
              {isRtl
                ? 'الضغط على الإشعار يفتح المباراة مباشرة على تبويب الأحداث'
                : 'Tapping an alert opens the match directly on the Events tab'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRequestNotificationPermission}
              disabled={notificationPermission === 'unsupported'}
              className={`min-h-[40px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                notificationPermission === 'unsupported'
                  ? 'bg-emerald-600/80 cursor-default'
                  : notificationPermission === 'granted'
                    ? 'bg-emerald-600 hover:bg-emerald-700 cursor-pointer'
                    : 'bg-[#C1121F] hover:bg-[#9E0E19] cursor-pointer'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>
                {notificationPermission === 'granted'
                  ? isRtl
                    ? 'الإشعارات مفعّلة'
                    : 'Alerts Enabled'
                  : notificationPermission === 'denied'
                    ? isRtl
                      ? 'تم الرفض من المتصفح'
                      : 'Blocked in Browser'
                    : notificationPermission === 'unsupported'
                      ? isRtl
                        ? 'غير مدعوم بالمتصفح'
                        : 'Not Supported'
                      : t.enablePush}
              </span>
            </button>
            <button
              type="button"
              onClick={onTestNotification}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#D8D8E2] dark:border-white/[0.15] text-[#141418] dark:text-white hover:border-[#C1121F]/60 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              {t.testNotification}
            </button>
          </div>
        </div>

        {notificationStatus && (
          <div
            className={`px-5 py-2.5 text-xs font-medium ${
              notificationStatus.tone === 'ok'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : notificationStatus.tone === 'warn'
                  ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                  : 'bg-[#C1121F]/10 text-[#9E0E19] dark:text-[#FF9AA2]'
            }`}
            role="status"
          >
            {notificationStatus.message}
          </div>
        )}

        {notificationItems.map((item) => {
          const enabled = settings.notifications[item.key];
          return (
            <div
              key={item.key}
              className="px-5 py-4 flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-[#141418] dark:text-white">
                  {item.title}
                </div>
                <div className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5">
                  {item.description}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                aria-label={item.title}
                onClick={() => onUpdateNotification(item.key, !enabled)}
                className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C1121F] ${
                  enabled ? 'bg-[#C1121F]' : 'bg-[#D0D0DA] dark:bg-white/20'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                    isRtl
                      ? enabled
                        ? '-translate-x-6'
                        : '-translate-x-1'
                      : enabled
                        ? 'translate-x-6'
                        : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          );
        })}
      </section>

      {/* Reset & About */}
      <section className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl divide-y divide-[#EFEFF3] dark:divide-white/[0.07]">
        <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-[#141418] dark:text-white">
              {isRtl ? 'إدارة البيانات المحفوظة' : 'Manage Saved Data'}
            </h2>
            <p className="text-xs text-[#646473] dark:text-[#9E9EAE] mt-0.5 tabular-nums">
              {isRtl
                ? `لديك ${formatNum(totalSaved, numerals)} عنصر محفوظ على هذا الجهاز`
                : `${formatNum(totalSaved, numerals)} saved items on this device`}
            </p>
            {resetDone && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 mt-1.5">
                {isRtl
                  ? 'تمت إعادة ضبط الإعدادات ومسح المحفوظات بنجاح.'
                  : 'Settings reset and saved items cleared.'}
              </p>
            )}
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => {
                setResetDone(false);
                setConfirmReset(true);
              }}
              className="min-h-[42px] px-4 rounded-xl border border-[#E0E0E8] dark:border-white/[0.12] text-xs font-semibold text-[#C1121F] hover:bg-[#C1121F]/[0.06] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetData}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                  setResetDone(true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#C1121F] text-white text-xs font-semibold hover:bg-[#9E0E19] transition-colors cursor-pointer"
              >
                {t.confirmReset}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F0F0F4] dark:bg-white/[0.08] text-[#2C2C36] dark:text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          )}
        </div>

        <div className="p-5 text-xs text-[#666675] dark:text-[#9898A8] leading-relaxed">
          <strong className="text-[#141418] dark:text-white font-semibold">
            {isRtl ? 'عن التطبيق: ' : 'About: '}
          </strong>
          {isRtl
            ? 'بوابة جماهير غير رسمية للنادي الأهلي المصري (تطبيق ويب قابل للتثبيت على أندرويد كـ PWA). جميع الأخبار والمباريات والترتيب تُعرض بالكامل داخل التطبيق.'
            : 'Unofficial Al Ahly SC fan portal (installable Android PWA). All news, fixtures, standings, and match events are readable in-app.'}
        </div>
      </section>
    </div>
  );
};
