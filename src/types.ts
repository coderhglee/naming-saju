export type Element = '木' | '火' | '土' | '金' | '水';
export type Stem = '甲' | '乙' | '丙' | '丁' | '戊' | '己' | '庚' | '辛' | '壬' | '癸';
export type Branch = '子' | '丑' | '寅' | '卯' | '辰' | '巳' | '午' | '未' | '申' | '酉' | '戌' | '亥';
export interface Pillar { stem: Stem; branch: Branch }
export interface Pillars { year: Pillar; month: Pillar; day: Pillar; hour: Pillar }
export type Group = '비겁' | '인성' | '식상' | '재성' | '관성';
export type Role = '용신' | '희신' | '길신' | '한신' | '구신' | '기신';
export interface Note { code: string; message: string; source?: string; interpretive?: boolean }
export interface YongsinSet { id: string; label: string; roles: Record<Element, Role>; basis: Note[] }
export interface InmyeongEntry { hanja: string; readings: string[]; status: 'ok' | 'court_db_nonstandard_code' }
export interface RadicalEntry { no: number; ohaeng: Element[]; strength: string; status: string }
export interface UnihanEntry { radical: number; residual: number; total: number }
export const ELEMENTS: Element[] = ['木', '火', '土', '金', '水'];
