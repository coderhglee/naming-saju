/*
 * 만세력 래퍼 (Task 2)
 * - 주력: manseryeok@2.0.0 (yhj1024). calculateFourPillars({ ..., trueSolarTime: { longitude, applyEquationOfTime, applyHistoricalDst },
 *   dayBoundary: 'jasi' }) — 'jasi' = 정자시(23:00에 다음 날 일주). 결과는 dayHanja 등 한자 문자열.
 *   보정 시각은 반환하지 않는다.
 * - 교차검증: @fullstackfamily/manseryeok@1.3.0 (urstory). calculateSaju(y,m,d,h,mi,{ clock:'korea-legal', longitude, equationOfTime:true })
 *   → correctedTime, *PillarHanja. 자시 옵션이 없어 일주 경계 처리가 다를 수 있으므로 연·월·시주는 항상, 일주는 보정 시각이 23시대가 아닐 때만 비교한다.
 * - 보정 시각(correctedTime)은 urstory 값을 쓴다.
 */
import { calculateFourPillars, lunarToSolar, getSolarTermsOfYear } from 'manseryeok';
import { calculateSaju } from '@fullstackfamily/manseryeok';
import type { Branch, Note, Pillar, Pillars, Stem } from '../types.js';

export interface BirthInput {
  calendar: 'solar' | 'lunar'; year: number; month: number; day: number; hour: number; minute: number;
  isLeapMonth?: boolean; longitude?: number;
}
export interface PillarResult { pillars: Pillars; correctedTime: { hour: number; minute: number }; solar: { year: number; month: number; day: number }; notes: Note[] }

export const DEFAULT_LONGITUDE = 127.0;
const toPillar = (s: string): Pillar => ({ stem: s[0] as Stem, branch: s[1] as Branch });
export const fromStrings = (a: string[]): Pillars => ({ year: toPillar(a[0]), month: toPillar(a[1]), day: toPillar(a[2]), hour: toPillar(a[3]) });
export const toStrings = (p: Pillars): string[] => [p.year, p.month, p.day, p.hour].map(x => x.stem + x.branch);

export function computePillars(b: BirthInput): PillarResult {
  const longitude = b.longitude ?? DEFAULT_LONGITUDE;
  const solar = b.calendar === 'lunar' ? lunarToSolar(b.year, b.month, b.day, !!b.isLeapMonth) : { year: b.year, month: b.month, day: b.day };
  const main = calculateFourPillars({
    year: solar.year, month: solar.month, day: solar.day, hour: b.hour, minute: b.minute,
    trueSolarTime: { longitude, applyEquationOfTime: true, applyHistoricalDst: true }, dayBoundary: 'jasi',
  });
  const pillars: Pillars = { year: toPillar(main.yearHanja), month: toPillar(main.monthHanja), day: toPillar(main.dayHanja), hour: toPillar(main.hourHanja) };
  const alt = calculateSaju(solar.year, solar.month, solar.day, b.hour, b.minute, { clock: 'korea-legal', longitude, equationOfTime: true });
  const correctedTime = alt.correctedTime ?? { hour: b.hour, minute: b.minute };
  const notes: Note[] = [];

  const altP = [alt.yearPillarHanja, alt.monthPillarHanja, alt.dayPillarHanja, alt.hourPillarHanja ?? ''];
  const mainP = toStrings(pillars);
  // 23시대: 정자시로 일주(따라서 시간)가 바뀌므로 연·월주와 시지만 비교
  const diff = correctedTime.hour === 23
    ? altP[0] !== mainP[0] || altP[1] !== mainP[1] || altP[3][1] !== mainP[3][1]
    : [0, 1, 2, 3].some(i => altP[i] !== mainP[i]);
  if (diff) {
    notes.push({ code: 'MANSE_MISMATCH', message: `만세력 불일치: 주력 ${mainP.join(' ')} / 교차검증 ${altP.join(' ')}`, source: 'manseryeok 2.0.0 vs @fullstackfamily/manseryeok 1.3.0' });
  }
  if (correctedTime.hour === 23) {
    notes.push({ code: 'JASI_NOTE', message: '자시 출생: 정자시 적용(야자시 학설을 쓰면 일주가 달라짐)', source: '정자시, 설계 9장', interpretive: true });
  }
  // 절입 경계: 12절(입춘·경칩·…, 짝수 index) 기준 ±2시간
  const birthUtc = seoulLocalToUtc(solar.year, solar.month, solar.day, b.hour, b.minute);
  for (const y of [solar.year - 1, solar.year, solar.year + 1]) {
    getSolarTermsOfYear(y).forEach((t: any, i: number) => {
      if (i % 2 !== 0) return;
      const diff = Math.abs(t.date.getTime() - birthUtc);
      if (diff <= 2 * 3600_000) notes.push({ code: 'JEOLIP_BOUNDARY', message: `절입 시각(${t.name ?? i}) ±2시간 이내 출생`, source: '설계 7.1', interpretive: true });
    });
  }
  return { pillars, correctedTime, solar, notes };
}

/** 서울 법정 시각 → UTC (IANA tz: 1954–61 UTC+8:30, 1948–51·1955–60·1987–88 서머타임 포함) */
export function seoulLocalToUtc(y: number, m: number, d: number, h: number, mi: number): number {
  const local = Date.UTC(y, m - 1, d, h, mi);
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
  const offsetAt = (utc: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(utc)).map(x => [x.type, x.value]));
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - utc;
  };
  let utc = local - 9 * 3600_000;
  for (let i = 0; i < 3; i++) utc = local - offsetAt(utc);
  return utc;
}
