import React, {useEffect} from 'react';
import {createPortal} from 'react-dom';
import {Activity, Star, X} from 'lucide-react';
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

  if (!player || typeof document === 'undefined') return null;

  const isGk = player.position === 'GK';

  return createPortal(
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={player.name}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-[#0F0F13] text-white border border-white/10 shadow-2xl overflow-hidden animate-slide-up flex flex-col max-h-[88dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header / Hero with Player Photo & Jersey */}
        <div className="relative bg-gradient-to-b from-[#C1121F]/30 via-[#16161D] to-[#0F0F13] p-5 sm:p-6 border-b border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 end-4 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white/80 hover:text-white flex items-center justify-center transition-colors cursor-pointer z-10"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-gradient-to-br from-[#1E1E26] to-[#121218] border-2 border-[#C1121F]/60 overflow-hidden flex items-center justify-center shrink-0 shadow-xl">
              {player.photoUrl ? (
                <img
                  src={player.photoUrl}
                  alt={player.name}
                  className="w-full h-full object-cover object-top"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              ) : (
                <div className="font-display text-2xl font-black text-white/40">
                  {player.number ? `#${player.number}` : player.name.slice(0, 2)}
                </div>
              )}
              {typeof player.number === 'number' && (
                <span className="absolute bottom-1 end-1 px-1.5 py-0.5 rounded-md bg-[#C1121F] text-white font-extrabold text-[11px] tabular-nums shadow-sm">
                  #{formatNum(player.number, numerals)}
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="px-2 py-0.5 rounded-md bg-[#C1121F]/20 text-[#FF6B6B] border border-[#C1121F]/30 text-xs font-bold">
                  {player.positionLabel}
                </span>
                {typeof player.rating === 'number' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-black tabular-nums">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>{formatNum(player.rating.toFixed(1), numerals)}</span>
                  </span>
                )}
              </div>

              <h3 className="font-display text-lg sm:text-xl font-black text-white truncate">
                {player.name}
              </h3>

              <div className="flex items-center gap-2 text-xs text-white/70 mt-1">
                <span className="font-medium">{player.teamName}</span>
                <span>•</span>
                <span>{isAr ? 'موسم 2024 / 2025' : '2024/2025 Season'}</span>
              </div>
            </div>
          </div>

          {/* Quick Bio Attributes Row */}
          <div className="grid grid-cols-4 gap-2 mt-4 pt-3 border-t border-white/10 text-center text-xs">
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'العمر' : 'Age'}
              </span>
              <span className="font-bold text-white tabular-nums">
                {formatNum(player.age, numerals)} {isAr ? 'سنة' : 'yrs'}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'الجنسية' : 'Nation'}
              </span>
              <span className="font-bold text-white truncate block">
                {player.nationalityFlag} {player.nationality}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'القدم' : 'Foot'}
              </span>
              <span className="font-bold text-white">
                {player.preferredFoot || (isAr ? 'يمنى' : 'Right')}
              </span>
            </div>
            <div className="rounded-xl bg-white/[0.04] p-2">
              <span className="text-[10px] text-white/50 block mb-0.5">
                {isAr ? 'الطول' : 'Height'}
              </span>
              <span className="font-bold text-white tabular-nums">
                {player.height ? formatTextDigits(player.height, numerals) : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Scrollable Content — Detailed Season Stats */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          <div>
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-white/50 mb-3 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#C1121F]" />
              <span>
                {isAr
                  ? isGk
                    ? 'أرقام حراسة المرمى هذا الموسم'
                    : 'أرقام وإحصائيات اللاعب هذا الموسم'
                  : 'Season Performance Metrics'}
              </span>
            </h4>

            {/* 4 Big Primary Stat Cards */}
            {isGk ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-emerald-400 block mb-1">
                    {isAr ? 'شباك نظيفة (كلين شيت)' : 'Clean Sheets'}
                  </span>
                  <div className="font-display text-2xl font-black text-emerald-300 tabular-nums">
                    {formatNum(player.cleanSheets ?? 0, numerals)}
                  </div>
                  <span className="text-[10px] text-emerald-400/80 mt-0.5 block tabular-nums">
                    {formatNum(player.cleanSheetPercentage ?? 0, numerals)}% {isAr ? 'من المباريات' : 'rate'}
                  </span>
                </div>

                <div className="rounded-2xl bg-blue-500/10 border border-blue-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-blue-400 block mb-1">
                    {isAr ? 'مباريات لعبها' : 'Matches Played'}
                  </span>
                  <div className="font-display text-2xl font-black text-blue-300 tabular-nums">
                    {formatNum(player.matchesPlayed, numerals)}
                  </div>
                  <span className="text-[10px] text-blue-400/80 mt-0.5 block tabular-nums">
                    {formatNum(player.minutesPlayed, numerals)} {isAr ? 'دقيقة' : 'mins'}
                  </span>
                </div>

                <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-amber-400 block mb-1">
                    {isAr ? 'أهداف استقبلها' : 'Goals Conceded'}
                  </span>
                  <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
                    {formatNum(player.goalsConceded ?? 0, numerals)}
                  </div>
                  <span className="text-[10px] text-amber-400/80 mt-0.5 block tabular-nums">
                    {player.matchesPlayed > 0
                      ? formatNum(
                          ((player.goalsConceded ?? 0) / player.matchesPlayed).toFixed(2),
                          numerals
                        )
                      : '0'}{' '}
                    {isAr ? 'هدف / ماتش' : '/ match'}
                  </span>
                </div>

                <div className="rounded-2xl bg-purple-500/10 border border-purple-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-purple-400 block mb-1">
                    {isAr ? 'تصديات ناجحة' : 'Total Saves'}
                  </span>
                  <div className="font-display text-2xl font-black text-purple-300 tabular-nums">
                    {formatNum(player.saves ?? 0, numerals)}
                  </div>
                  <span className="text-[10px] text-purple-400/80 mt-0.5 block tabular-nums">
                    {formatNum(player.savePercentage ?? 78, numerals)}% {isAr ? 'دقة التصدي' : 'accuracy'}
                  </span>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-[#C1121F]/15 border border-[#C1121F]/40 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-[#FF8585] block mb-1">
                    {isAr ? 'الأهداف المسجلة' : 'Goals'}
                  </span>
                  <div className="font-display text-2xl font-black text-white tabular-nums">
                    {formatNum(player.goals ?? 0, numerals)}
                  </div>
                  {typeof player.expectedGoals === 'number' && (
                    <span className="text-[10px] text-white/60 mt-0.5 block tabular-nums">
                      xG: {formatNum(player.expectedGoals.toFixed(1), numerals)}
                    </span>
                  )}
                </div>

                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-emerald-400 block mb-1">
                    {isAr ? 'صناعة الأهداف (أسيست)' : 'Assists'}
                  </span>
                  <div className="font-display text-2xl font-black text-emerald-300 tabular-nums">
                    {formatNum(player.assists ?? 0, numerals)}
                  </div>
                  {typeof player.expectedAssists === 'number' && (
                    <span className="text-[10px] text-emerald-400/80 mt-0.5 block tabular-nums">
                      xA: {formatNum(player.expectedAssists.toFixed(1), numerals)}
                    </span>
                  )}
                </div>

                <div className="rounded-2xl bg-blue-500/10 border border-blue-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-blue-400 block mb-1">
                    {isAr ? 'مباريات لعبها' : 'Matches'}
                  </span>
                  <div className="font-display text-2xl font-black text-blue-300 tabular-nums">
                    {formatNum(player.matchesPlayed, numerals)}
                  </div>
                  <span className="text-[10px] text-blue-400/80 mt-0.5 block tabular-nums">
                    {formatNum(player.starts, numerals)} {isAr ? 'أساسي' : 'starts'}
                  </span>
                </div>

                <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-center">
                  <span className="text-[11px] font-semibold text-amber-400 block mb-1">
                    {isAr ? 'دقائق اللعب' : 'Minutes'}
                  </span>
                  <div className="font-display text-2xl font-black text-amber-300 tabular-nums">
                    {formatNum(player.minutesPlayed, numerals)}
                  </div>
                  <span className="text-[10px] text-amber-400/80 mt-0.5 block tabular-nums">
                    {formatNum(player.yellowCards, numerals)} {isAr ? 'إنذارات' : 'yellows'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Secondary Details Table */}
          <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-3">
            <h5 className="text-xs font-bold text-white/80 flex items-center justify-between">
              <span>{isAr ? 'تفاصيل إضافية للموسم' : 'Additional Season Stats'}</span>
              <span className="text-[10px] font-normal text-white/40">
                {isAr ? 'بطولات الموسم الحالي' : 'Current Season'}
              </span>
            </h5>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {isGk ? (
                <>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'ركلات جزاء تصدى لها' : 'Penalties Saved'}</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(player.penaltiesSaved ?? 0, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'البطاقات الصفراء' : 'Yellow Cards'}</span>
                    <span className="font-bold text-amber-400 tabular-nums">
                      {formatNum(player.yellowCards, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'البطاقات الحمراء' : 'Red Cards'}</span>
                    <span className="font-bold text-red-400 tabular-nums">
                      {formatNum(player.redCards, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'تاريخ الميلاد' : 'Birth Date'}</span>
                    <span className="font-bold text-white/90 tabular-nums">
                      {player.birthDate ? formatTextDigits(player.birthDate, numerals) : '—'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'تمريرات مفتاحية' : 'Key Passes'}</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(player.keyPasses ?? 0, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'دقة التمرير' : 'Pass Accuracy'}</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(player.passAccuracy ?? 82, numerals)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'تسديدات على المرمى' : 'Shots on Target'}</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(player.shotsOnTarget ?? 0, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'استخلاص الكرة والتدخلات' : 'Tackles'}</span>
                    <span className="font-bold text-white tabular-nums">
                      {formatNum(player.tackles ?? 0, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'البطاقات الصفراء' : 'Yellow Cards'}</span>
                    <span className="font-bold text-amber-400 tabular-nums">
                      {formatNum(player.yellowCards, numerals)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-2 rounded-lg bg-white/[0.02]">
                    <span className="text-white/60">{isAr ? 'البطاقات الحمراء' : 'Red Cards'}</span>
                    <span className="font-bold text-red-400 tabular-nums">
                      {formatNum(player.redCards, numerals)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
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
