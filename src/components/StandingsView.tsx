import React, {useState} from 'react';
import {
  AppLanguage,
  FormResult,
  NumeralSystem,
  ScorerRow,
  StandingGroup,
  StandingRow,
} from '../types';
import {formatNum} from '../utils/format';
import {STRINGS} from '../utils/i18n';
import {ClubBadge} from './ClubBadge';

interface StandingsViewProps {
  leagueRows: StandingRow[];
  africaRows: StandingRow[];
  africaGroups?: StandingGroup[];
  scorers: ScorerRow[];
  leagueRoundLabel: string;
  africaGroupLabel: string;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  numerals: NumeralSystem;
  language: AppLanguage;
  onSelectPlayer?: (player: {name: string; teamName?: string; photoUrl?: string}) => void;
}

type StandingsTab = 'league' | 'africa' | 'scorers';

function renderFormBadge(result: FormResult, idx: number, language: AppLanguage) {
  const label =
    language === 'ar'
      ? result === 'W'
        ? 'ف'
        : result === 'D'
          ? 'ت'
          : 'خ'
      : result;
  const title =
    language === 'ar'
      ? result === 'W'
        ? 'فوز'
        : result === 'D'
          ? 'تعادل'
          : 'خسارة'
      : result === 'W'
        ? 'Win'
        : result === 'D'
          ? 'Draw'
          : 'Loss';
  const colorClass =
    result === 'W'
      ? 'bg-emerald-600/12 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
      : result === 'D'
        ? 'bg-amber-600/12 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
        : 'bg-red-600/12 text-red-800 dark:bg-red-500/20 dark:text-red-300';
  return (
    <span
      key={idx}
      title={title}
      className={`w-5 h-5 inline-flex items-center justify-center rounded-md text-[10px] font-bold ${colorClass}`}
    >
      {label}
    </span>
  );
}

const PlayerAvatar: React.FC<{name: string; photoUrl?: string}> = ({name, photoUrl}) => {
  const [failed, setFailed] = useState(false);
  if (photoUrl && !failed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-10 h-10 rounded-full object-cover object-top bg-[#EAEAEF] dark:bg-white/10 ring-1 ring-black/5 dark:ring-white/10 shrink-0"
      />
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-[#C1121F]/12 text-[#C1121F] dark:bg-[#C1121F]/25 dark:text-[#FF9AA2] flex items-center justify-center font-display font-bold text-sm shrink-0">
      {name.slice(0, 1)}
    </div>
  );
};

interface StandingsTableProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  rows: StandingRow[];
  footerText: string;
  numerals: NumeralSystem;
  language: AppLanguage;
}

const StandingsTableCard: React.FC<StandingsTableProps> = ({
  title,
  subtitle,
  badgeText,
  rows,
  footerText,
  numerals,
  language,
}) => (
  <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl overflow-hidden shadow-xs">
    <div className="px-5 py-4 border-b border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F] flex items-center justify-between gap-3">
      <div>
        <h2 className="font-display text-base font-bold text-[#1A1112] dark:text-white flex items-center gap-2 flex-wrap">
          <span>{title}</span>
          {badgeText && (
            <span className="text-[11px] font-bold text-[#C1121F] dark:text-[#E2C275] bg-[#C1121F]/10 dark:bg-[#C49A3A]/18 border border-transparent dark:border-[#C49A3A]/30 px-2 py-0.5 rounded-md">
              {badgeText}
            </span>
          )}
        </h2>
        {subtitle && (
          <p className="text-xs text-[#755F61] dark:text-[#B49A9E] mt-0.5 tabular-nums">
            {subtitle}
          </p>
        )}
      </div>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-sm min-w-[600px]">
        <thead>
          <tr className="text-xs text-[#755F61] dark:text-[#B49A9E] border-b border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#1B090C]">
            <th className="py-3 px-4 text-start font-medium w-10">#</th>
            <th className="py-3 px-2 text-start font-medium">
              {language === 'ar' ? 'الفريق' : 'Team'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-12">
              {language === 'ar' ? 'لعب' : 'P'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-12">
              {language === 'ar' ? 'فوز' : 'W'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-12">
              {language === 'ar' ? 'تعادل' : 'D'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-12">
              {language === 'ar' ? 'خسارة' : 'L'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-14">
              {language === 'ar' ? 'له/عليه' : 'GF:GA'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-12">
              {language === 'ar' ? 'فرق' : 'GD'}
            </th>
            <th className="py-3 px-2 text-center font-medium w-14">
              {language === 'ar' ? 'نقاط' : 'Pts'}
            </th>
            <th className="py-3 px-4 text-center font-medium w-28">
              {language === 'ar' ? 'الشكل' : 'Form'}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#F3EAEA] dark:divide-white/[0.06]">
          {rows.map((row) => {
            const gd = row.goalsFor - row.goalsAgainst;
            return (
              <tr
                key={`${title}-${row.position}-${row.team.name}`}
                className={
                  row.team.isAhly
                    ? 'bg-gradient-to-l from-[#C1121F]/[0.12] via-[#C1121F]/[0.06] to-transparent dark:from-[#C1121F]/[0.30] dark:via-[#C1121F]/[0.14] dark:to-transparent'
                    : 'hover:bg-[#FCF7F7] dark:hover:bg-white/[0.025]'
                }
              >
                <td
                  className={`py-3.5 px-4 tabular-nums font-bold text-xs ${
                    row.team.isAhly
                      ? 'text-[#B88A1F] dark:text-[#E2C275]'
                      : 'text-[#6A5457] dark:text-[#C0A9AC]'
                  }`}
                >
                  {formatNum(row.position, numerals)}
                </td>
                <td className="py-3.5 px-2">
                  <div className="flex items-center gap-2.5">
                    <ClubBadge team={row.team} size="sm" />
                    <span
                      className={`whitespace-nowrap ${
                        row.team.isAhly
                          ? 'font-bold text-[#9E0E19] dark:text-[#FF9AA2]'
                          : 'font-medium text-[#1C1C24] dark:text-[#EAEAEF]'
                      }`}
                    >
                      {row.team.name}
                    </span>
                  </div>
                </td>
                <td className="py-3.5 px-2 text-center tabular-nums text-[#555563] dark:text-[#B4B4C2]">
                  {formatNum(row.played, numerals)}
                </td>
                <td className="py-3.5 px-2 text-center tabular-nums text-[#555563] dark:text-[#B4B4C2]">
                  {formatNum(row.won, numerals)}
                </td>
                <td className="py-3.5 px-2 text-center tabular-nums text-[#555563] dark:text-[#B4B4C2]">
                  {formatNum(row.drawn, numerals)}
                </td>
                <td className="py-3.5 px-2 text-center tabular-nums text-[#555563] dark:text-[#B4B4C2]">
                  {formatNum(row.lost, numerals)}
                </td>
                <td
                  className="py-3.5 px-2 text-center tabular-nums text-xs text-[#646473] dark:text-[#9E9EAE]"
                  dir="ltr"
                >
                  {formatNum(row.goalsFor, numerals)}:{formatNum(row.goalsAgainst, numerals)}
                </td>
                <td
                  className="py-3.5 px-2 text-center tabular-nums text-xs font-medium text-[#4A4A57] dark:text-[#C4C4D0]"
                  dir="ltr"
                >
                  {gd > 0 ? `+${formatNum(gd, numerals)}` : formatNum(gd, numerals)}
                </td>
                <td className="py-3.5 px-2 text-center tabular-nums font-display font-extrabold text-base text-[#141418] dark:text-white">
                  {formatNum(row.points, numerals)}
                </td>
                <td className="py-3.5 px-4">
                  <div className="flex items-center justify-center gap-1">
                    {row.form.length > 0 ? (
                      row.form.map((res, idx) => renderFormBadge(res, idx, language))
                    ) : (
                      <span className="text-xs text-[#9A9AA8]">—</span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>

    <div className="px-5 py-3.5 border-t border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7]/60 dark:bg-[#1B090C]/60 text-xs text-[#755F61] dark:text-[#B49A9E]">
      {footerText}
    </div>
  </div>
);

export const StandingsView: React.FC<StandingsViewProps> = ({
  leagueRows,
  africaRows,
  africaGroups,
  scorers,
  leagueRoundLabel,
  africaGroupLabel,
  loading,
  error,
  onRefresh,
  numerals,
  language,
  onSelectPlayer,
}) => {
  const t = STRINGS[language];
  const [tab, setTab] = useState<StandingsTab>('league');

  const groupsToRender: StandingGroup[] =
    africaGroups && africaGroups.length > 0
      ? africaGroups
      : [
          {
            name: africaGroupLabel || t.confedTab,
            hasAhly: africaRows.some((r) => r.team.isAhly),
            rows: africaRows,
          },
        ];

  return (
    <div className="animate-view-fade space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#141418] dark:text-white">
            {t.standingsHeader}
          </h1>
          <p className="text-sm text-[#60606F] dark:text-[#9E9EAE] mt-1">
            {leagueRoundLabel} ·{' '}
            {language === 'ar' ? 'تحديث مباشر داخل التطبيق' : 'Live updated in-app'}
          </p>
        </div>

        <div className="inline-flex p-1 bg-[#F2E9E9] dark:bg-[#230B10] border border-[#E5D4D4] dark:border-[#C1121F]/22 rounded-xl w-full md:w-auto overflow-x-auto no-scrollbar">
          {[
            {id: 'league' as const, label: t.leagueTab},
            {id: 'africa' as const, label: t.confedTab},
            {id: 'scorers' as const, label: t.scorersTab},
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 md:flex-initial min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? 'bg-white dark:bg-[#C1121F] text-[#C1121F] dark:text-white shadow-xs'
                  : 'text-[#6A5255] dark:text-[#C8B2B5] hover:text-[#1A1112] dark:hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900 dark:text-red-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[38px] px-4 rounded-xl bg-[#C1121F] text-white text-xs font-semibold cursor-pointer"
          >
            {language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {tab === 'scorers' ? (
        <div className="bg-white dark:bg-[#170A0D] border border-[#E8DADA] dark:border-[#C1121F]/22 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#200B0F]">
            <h2 className="font-display text-base font-bold text-[#1A1112] dark:text-white">
              {language === 'ar' ? 'قائمة هدافي الأهلي' : 'Al Ahly Top Scorers'}
            </h2>
            <p className="text-xs text-[#755F61] dark:text-[#B49A9E] mt-0.5">
              {language === 'ar'
                ? 'ترتيب لاعبي الأهلي الأكثر تسجيلاً وصناعة للأهداف هذا الموسم'
                : 'Al Ahly players ranked by goals and assists this season'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-[#755F61] dark:text-[#B49A9E] border-b border-[#EFE3E3] dark:border-[#C1121F]/16 bg-[#FCF7F7] dark:bg-[#1B090C]">
                  <th className="py-3.5 px-4 text-start font-medium w-14">
                    {language === 'ar' ? 'المركز' : '#'}
                  </th>
                  <th className="py-3.5 px-2 text-start font-medium">
                    {language === 'ar' ? 'اللاعب' : 'Player'}
                  </th>
                  <th className="py-3.5 px-2 text-center font-medium">
                    {language === 'ar' ? 'مباريات' : 'M'}
                  </th>
                  <th className="py-3.5 px-2 text-center font-medium">
                    {language === 'ar' ? 'صناعة' : 'A'}
                  </th>
                  <th className="py-3.5 px-4 text-center font-medium">
                    {language === 'ar' ? 'أهداف' : 'Goals'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F0F4] dark:divide-white/[0.06]">
                {scorers.map((s) => (
                  <tr
                    key={`${s.rank}-${s.player}`}
                    onClick={() =>
                      onSelectPlayer?.({
                        name: s.player,
                        teamName: s.team,
                        photoUrl: s.photoUrl,
                      })
                    }
                    className={`cursor-pointer transition-colors hover:bg-[#C1121F]/10 dark:hover:bg-[#C1121F]/20 ${
                      s.isAhly ? 'bg-[#C1121F]/[0.04] dark:bg-[#C1121F]/[0.10]' : ''
                    }`}
                    title={language === 'ar' ? 'اضغط لعرض أرقام وإحصائيات اللاعب' : 'Click to view player stats'}
                  >
                    <td className="py-3.5 px-4 tabular-nums font-semibold text-xs text-[#646473] dark:text-[#A4A4B4]">
                      {formatNum(s.rank, numerals)}
                    </td>
                    <td className="py-3.5 px-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar name={s.player} photoUrl={s.photoUrl} />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-[#141418] dark:text-white truncate">
                            {s.player}
                          </div>
                          <div className="text-xs text-[#C1121F] dark:text-[#FF9AA2] font-medium truncate">
                            {s.team}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-2 text-center tabular-nums text-[#555563] dark:text-[#B4B4C2]">
                      {s.matches > 0 ? formatNum(s.matches, numerals) : '—'}
                    </td>
                    <td
                      className={`py-3.5 px-2 text-center tabular-nums ${
                        s.assists > 0
                          ? 'font-bold text-[#B88A1F] dark:text-[#E2C275]'
                          : 'text-[#555563] dark:text-[#B4B4C2]'
                      }`}
                    >
                      {formatNum(s.assists, numerals)}
                    </td>
                    <td className="py-3.5 px-4 text-center tabular-nums font-display text-lg font-extrabold text-[#141418] dark:text-white">
                      {formatNum(s.goals, numerals)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'africa' ? (
        <div className="space-y-5">
          {groupsToRender.map((group) => (
            <StandingsTableCard
              key={group.name}
              title={group.name}
              subtitle={
                loading
                  ? language === 'ar'
                    ? 'جاري تحديث المجموعات...'
                    : 'Refreshing groups...'
                  : language === 'ar'
                    ? 'كأس الكونفدرالية الأفريقية'
                    : 'CAF Confederation Cup'
              }
              badgeText={
                group.hasAhly
                  ? language === 'ar'
                    ? 'مجموعة الأهلي'
                    : "Al Ahly's Group"
                  : undefined
              }
              rows={group.rows}
              footerText={
                language === 'ar'
                  ? 'أول فريقين يتأهلان إلى الدور ربع النهائي'
                  : 'Top 2 teams qualify for the Quarter-finals'
              }
              numerals={numerals}
              language={language}
            />
          ))}
        </div>
      ) : (
        <StandingsTableCard
          title={language === 'ar' ? 'الدوري المصري الممتاز' : 'Egyptian Premier League'}
          subtitle={
            loading
              ? language === 'ar'
                ? 'جاري تحديث الترتيب...'
                : 'Refreshing table...'
              : leagueRoundLabel
          }
          rows={leagueRows}
          footerText={
            language === 'ar'
              ? 'المركزان الأول والثاني يتأهلان إلى دوري أبطال أفريقيا'
              : 'Top 2 qualify for CAF Champions League'
          }
          numerals={numerals}
          language={language}
        />
      )}
    </div>
  );
};
