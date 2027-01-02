import React, {useEffect, useState} from 'react';
import {createPortal} from 'react-dom';
import {Activity, Loader2, Star, X} from 'lucide-react';
import {AppLanguage, NumeralSystem, PlayerSeasonProfile} from '../types';
import {formatNum, formatTextDigits} from '../utils/format';

interface PlayerModalProps {
  player: PlayerSeasonProfile | null;
  onClose: () => void;
  language: AppLanguage;
  numerals: NumeralSystem;
}

export const PlayerModal: React.FC<PlayerModalProps> = ({
  player,
  onClose,
  language,
  numerals,
}) => {
  const isAr = language === 'ar';
  const [liveProfile, setLiveProfile] = useState<Partial<PlayerSeasonProfile> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!player) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [player, onClose]);

  useEffect(() => {
    setLiveProfile(null);
    setLoadError(false);
    if (!player) return;

    const params = new URLSearchParams();
    if (player.filgoalId) params.set('id', player.filgoalId);
    if (player.photoUrl) params.set('photoUrl', player.photoUrl);
    if (player.name) params.set('name', player.name);

    let cancelled = false;
    setLoading(true);
    fetch(`/api/player?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<PlayerSeasonProfile> | null) => {
        if (cancelled) return;
        if (data) {
          setLiveProfile(data);
        } else {
          setLoadError(true);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [player?.name, player?.filgoalId, player?.photoUrl]);

  if (!player || typeof document === 'undefined') return null;

  const merged: PlayerSeasonProfile = {
    ...player,
    ...(liveProfile ?? {}),
    name: player.name || liveProfile?.name || '',
    number: liveProfile?.number ?? player.number,
    photoUrl: player.photoUrl || liveProfile?.photoUrl,
    positionLabel: liveProfile?.positionLabel || player.positionLabel,
    teamName: liveProfile?.teamName || player.teamName,
    rating: player.rating ?? liveProfile?.rating,
  };

  const hasAssists = typeof merged.leagueAssists === 'number' || typeof merged.assists === 'number';
  const assistsValue = merged.leagueAssists ?? merged.assists;
  const competitions = merged.competitions ?? [];
  const hasAnyStats =
    typeof merged.matchesPlayed === 'number' ||
    typeof merged.goals === 'number' ||
    competitions.length > 0;

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={merged.name}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[#130709] text-white border border-[#C49A3A]/30 shadow-2xl overflow-hidden animate-slide-up flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header / Hero with Real Player Photo & Jersey */}
        <div className="relative bg-gradient-to-b from-[#6B0B14]/75 via-[#26090D] to-[#130709] p-5 sm:p-6 border-b border-[#C1121F]/25">
          <div className="pointer-events-none absolute inset-0 ahly-kit-stripe opacity-60" aria-hidden="true" />
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[2px] ahly-gold-line" aria-hidden="true" />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 end-4 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer z-10"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 flex items-center gap-4">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-[#2B0C11] to-[#140709] border-2 border-[#C49A3A]/55 overflow-hidden flex items-center justify-center shrink-0 shadow-xl">
              {merged.photoUrl ? (
                <img
                  src={merged.photoUrl}
                  alt={merged.name}
                  className="w-full h-full object-cover object-top"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="font-display text-2xl font-black text-white/40">
                  {typeof merged.number === 'number'
                    ? `#${merged.number}`
                    : merged.name.slice(0, 2)}
                </div>
              )}
              {typeof merged.number === 'number' && (
                <span className="absolute bottom-1 end-1 px-1.5 py-0.5 rounded-md bg-[#C1121F] text-white font-extrabold text-[11px] tabular-nums shadow-sm">
                  #{formatNum(merged.number, numerals)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                {merged.positionLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-[#C1121F]/20 text-[#FF6B6B] border border-[#C1121F]/30 text-xs font-bold">
                    {merged.positionLabel}
                  </span>
                )}
                {typeof merged.rating === 'number' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-black tabular-nums">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>{formatNum(merged.rating.toFixed(1), numerals)}</span>
                  </span>
                )}
              </div>

              <h3 className="font-display text-lg sm:text-xl font-black text-white truncate">
                {merged.name}
              </h3>

              <div className="flex items-center gap-2 text-xs text-white/70 mt-1 flex-wrap">
                <span className="font-medium">{merged.teamName}</span>
                <span>•</span>
                <span>{isAr ? 'إحصائيات الموسم الحالي' : 'Current Season'}</span>
              </div>
            </div>
          </div>

          {/* Real Bio Attributes Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-white/10 text-center text-xs">
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'العمر' : 'Age'}
              </span>
              <span className="font-bold text-white tabular-nums">
                {typeof merged.age === 'number'
                  ? `${formatNum(merged.age, numerals)} ${isAr ? 'سنة' : 'yrs'}`
                  : '—'}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'الجنسية' : 'Nation'}
              </span>
              <span className="font-bold text-white truncate block">
                {merged.nationality || '—'}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'تاريخ الميلاد' : 'Birth Date'}
              </span>
              <span className="font-bold text-white tabular-nums truncate block">
                {merged.birthDate ? formatTextDigits(merged.birthDate, numerals) : '—'}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'الحالة' : 'Status'}
              </span>
              <span className="font-bold text-white truncate block">
                {merged.status || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Content — Real Current-Season Stats */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {loading && !hasAnyStats ? (
            <div className="py-8 flex flex-col items-center justify-center gap-2.5 text-sm text-white/70">
              <Loader2 className="w-6 h-6 animate-spin text-[#C1121F]" />
              <span>{isAr ? 'جاري جلب الأرقام الحقيقية للاعب...' : 'Loading live player stats...'}</span>
            </div>
          ) : (
            <>
              <div>
                <h4 className="font-display text-xs font-bold text-white/60 mb-3 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-[#C1121F]" />
                    <span>
                      {isAr ? 'أرقام الموسم الحالي (جميع البطولات)' : 'Current Season Totals'}
                    </span>
                  </span>
                  {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C1121F]" />}
                </h4>

                {hasAnyStats ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-2xl bg-blue-500/10 border border-blue-500/30 p-3 text-center">
                      <span className="text-[11px] font-semibold text-blue-400 block mb-1">
                        {isAr ? 'المشاركات' : 'Matches'}
                      </span>
                      <div className="font-display text-2xl font-black text-blue-300 tabular-nums">
                        {typeof merged.matchesPlayed === 'number'
                          ? formatNum(merged.matchesPlayed, numerals)
                          : '—'}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-[#C1121F]/15 border border-[#C1121F]/40 p-3 text-center">
                      <span className="text-[11px] font-semibold text-[#FF8585] block mb-1">
                        {isAr ? 'الأهداف' : 'Goals'}
                      </span>
                      <div className="font-display text-2xl font-black text-white tabular-nums">
                        {typeof merged.goals === 'number' ? formatNum(merged.goals, numerals) : '—'}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-center">
                      <span className="text-[11px] font-semibold text-emerald-400 block mb-1">
                        {isAr ? 'صناعة (الدوري)' : 'Assists (League)'}
                      </span>
                      <div className="font-display text-2xl font-black text-emerald-300 tabular-nums">
                        {hasAssists && typeof assistsValue === 'number'
                          ? formatNum(assistsValue, numerals)
                          : '—'}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 text-center">
                      <span className="text-[11px] font-semibold text-white/70 block mb-1">
                        {isAr ? 'دقائق اللعب' : 'Minutes'}
                      </span>
                      <div className="font-display text-2xl font-black text-white tabular-nums">
                        {typeof merged.minutesPlayed === 'number'
                          ? formatNum(merged.minutesPlayed, numerals)
                          : '—'}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3 text-center">
                      <span className="text-[11px] font-semibold text-amber-400 block mb-1">
                        {isAr ? 'بطاقات صفراء' : 'Yellow Cards'}
                      </span>
                      <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
                        {typeof merged.yellowCards === 'number'
                          ? formatNum(merged.yellowCards, numerals)
                          : '—'}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-3 text-center">
                      <span className="text-[11px] font-semibold text-red-400 block mb-1">
                        {isAr ? 'بطاقات حمراء' : 'Red Cards'}
                      </span>
                      <div className="font-display text-2xl font-black text-red-300 tabular-nums">
                        {typeof merged.redCards === 'number'
                          ? formatNum(merged.redCards, numerals)
                          : '—'}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-5 text-center text-xs sm:text-sm text-white/65">
                    {loadError
                      ? isAr
                        ? 'لا تتوفر إحصائيات تفصيلية لهذا اللاعب حالياً من المصدر.'
                        : 'Detailed live statistics are not available for this player yet.'
                      : isAr
                        ? 'جاري تحميل بيانات اللاعب...'
                        : 'Loading player data...'}
                  </div>
                )}
              </div>

              {/* Per-Competition Breakdown Table */}
              {competitions.length > 0 && (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                    <h5 className="text-xs font-bold text-white/90">
                      {isAr ? 'تفاصيل البطولات الحالية' : 'Current Competitions'}
                    </h5>
                    {merged.sourceLabel && (
                      <span className="text-[10px] text-white/50">{merged.sourceLabel}</span>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] sm:text-xs border-collapse">
                      <thead>
                        <tr className="text-white/50 border-b border-white/[0.07]">
                          <th className="py-2 px-3 text-start font-medium">
                            {isAr ? 'البطولة' : 'Comp'}
                          </th>
                          <th className="py-2 px-2 text-center font-medium">
                            {isAr ? 'دقائق' : 'Min'}
                          </th>
                          <th className="py-2 px-2 text-center font-medium">
                            {isAr ? 'لعب' : 'MP'}
                          </th>
                          <th className="py-2 px-2 text-center font-medium">
                            {isAr ? 'أهداف' : 'G'}
                          </th>
                          <th className="py-2 px-2 text-center font-medium">
                            {isAr ? 'صفراء' : 'Y'}
                          </th>
                          <th className="py-2 px-2 text-center font-medium">
                            {isAr ? 'حمراء' : 'R'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.05] tabular-nums">
                        {competitions.map((row, idx) => (
                          <tr key={`${row.competition}-${idx}`}>
                            <td className="py-2.5 px-3 text-start font-medium text-white/90">
                              <div className="truncate max-w-[140px] sm:max-w-[180px]">
                                {row.competition}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center text-white/75">
                              {formatNum(row.minutes, numerals)}
                            </td>
                            <td className="py-2.5 px-2 text-center font-semibold text-white">
                              {formatNum(row.matches, numerals)}
                            </td>
                            <td className="py-2.5 px-2 text-center font-bold text-[#FF8585]">
                              {formatNum(row.goals, numerals)}
                            </td>
                            <td className="py-2.5 px-2 text-center text-amber-300">
                              {formatNum(row.yellowCards, numerals)}
                            </td>
                            <td className="py-2.5 px-2 text-center text-red-400">
                              {formatNum(row.redCards, numerals)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {merged.sourceLabel && competitions.length === 0 && (
                <div className="text-center text-[11px] text-white/45">
                  {isAr ? `المصدر: ${merged.sourceLabel}` : `Source: ${merged.sourceLabel}`}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Close Button */}
        <div className="p-4 bg-black/40 border-t border-white/10 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#C1121F] hover:bg-[#A30F1A] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {isAr ? 'إغلاق نافذة اللاعب' : 'Close Profile'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
