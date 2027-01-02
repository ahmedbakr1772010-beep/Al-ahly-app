import {PlayerSeasonProfile, ScorerRow} from '../types';

function normalizeName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\u0640\u064B-\u065F]/g, '')
    .replace(/\s+/g, ' ');
}

export function extractFilgoalPersonId(photoUrl?: string): string | undefined {
  if (!photoUrl) return undefined;
  const match = photoUrl.match(/\/Photos\/Person\/[^/]+\/(\d+)\.(?:png|jpe?g|webp)/i);
  return match?.[1];
}

function positionLabelFromRaw(rawPos?: string, isGk?: boolean): string {
  const pos = (rawPos || '').trim();
  const upper = pos.toUpperCase();
  if (isGk || upper === 'GK' || /حارس/.test(pos)) return 'حارس مرمى';
  if (upper === 'DEF' || /مدافع|دفاع|ظهير/.test(pos)) return 'مدافع';
  if (upper === 'CDM') return 'وسط دفاعي';
  if (upper === 'AM') return 'وسط هجومي';
  if (upper === 'MID' || /وسط/.test(pos)) return 'وسط';
  if (upper === 'FWD' || /مهاجم|هجوم|جناح|حربة/.test(pos)) return 'مهاجم';
  return pos || 'لاعب';
}

function positionCodeFromRaw(rawPos?: string): 'GK' | 'DEF' | 'MID' | 'FWD' {
  const pos = (rawPos || '').trim();
  const upper = pos.toUpperCase();
  if (upper === 'GK' || /حارس/.test(pos)) return 'GK';
  if (upper === 'DEF' || /مدافع|دفاع|ظهير/.test(pos)) return 'DEF';
  if (upper === 'FWD' || /مهاجم|هجوم|جناح|حربة/.test(pos)) return 'FWD';
  return 'MID';
}

/**
 * Builds a strictly factual initial player profile from live match/squad/scorer context only.
 * Never fabricates stats, ages, nationalities, goals, assists, or cards.
 * Full current-season details are fetched live from /api/player inside PlayerModal.
 */
export function resolvePlayerProfile(
  player: {
    name: string;
    teamName?: string;
    position?: string;
    number?: number;
    photoUrl?: string;
    rating?: number;
  },
  scorersContext: ScorerRow[] = []
): PlayerSeasonProfile {
  const rawName = player.name.trim();
  const norm = normalizeName(rawName);
  const posCode = positionCodeFromRaw(player.position);
  const isGk = posCode === 'GK';

  const scorerItem = scorersContext.find((s) => {
    const sNorm = normalizeName(s.player);
    return sNorm === norm;
  });

  const teamName = player.teamName || scorerItem?.team || 'الأهلي';
  const photoUrl = player.photoUrl || scorerItem?.photoUrl;
  const filgoalId = extractFilgoalPersonId(photoUrl);

  return {
    filgoalId,
    name: rawName,
    number: player.number,
    position: posCode,
    positionLabel: positionLabelFromRaw(player.position, isGk),
    teamName,
    isAhly: /الأهلي|الاهلي/.test(teamName) && !/البنك/.test(teamName),
    photoUrl,
    rating: player.rating,
    matchesPlayed: scorerItem?.matches,
    goals: scorerItem?.goals,
    assists: scorerItem && scorerItem.assists > 0 ? scorerItem.assists : undefined,
    leagueGoals: scorerItem?.goals,
    leagueAssists: scorerItem && scorerItem.assists > 0 ? scorerItem.assists : undefined,
  };
}
