import {NumeralSystem} from '../types';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function formatNum(value: number | string, system: NumeralSystem): string {
  const str = String(value);
  if (system !== 'arabic') return str;
  return str.replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)] ?? digit);
}

export function formatTextDigits(text: string, system: NumeralSystem): string {
  if (system !== 'arabic') return text;
  return text.replace(/\d/g, (digit) => ARABIC_DIGITS[Number(digit)] ?? digit);
}

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

export function getCountdownParts(isoTarget: string, nowMs: number): CountdownParts {
  const targetMs = new Date(isoTarget).getTime();
  const diff = targetMs - nowMs;
  if (Number.isNaN(targetMs) || diff <= 0) {
    return {days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true};
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {days, hours, minutes, seconds, isPast: false};
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function formatClockTime(iso: string | null, system: NumeralSystem): string {
  if (!iso) return '';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const raw = new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(dt);
    return formatTextDigits(raw, system);
  } catch {
    return '';
  }
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export const DEFAULT_SETTINGS = {
  language: 'ar' as const,
  theme: 'light' as const,
  fontSize: 'medium' as const,
  numerals: 'western' as const,
  autoRefreshMinutes: 5 as const,
  notifications: {
    matchStartEnd: true,
    halves: true,
    goals: true,
    cards: true,
    penalties: true,
    disallowedGoal: true,
    varReview: true,
    officialLineup: true,
    newNews: true,
  },
};
