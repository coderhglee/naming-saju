import { test, expect } from 'vitest';
import { jawonOf } from '../../src/name/jawon.js';

test.each([
  ['甲', '木', 1.0, 'ganji'], ['未', '土', 1.0, 'ganji'], ['子', '水', 1.0, 'ganji'], ['辰', '土', 1.0, 'ganji'],
  ['華', '木', 1.0, 'radical'], ['勳', '土', 0.2, 'radical'], ['洪', '水', 1.0, 'radical'],
  ['孝', '火', 0.4, 'conditional'], ['農', '金', 0.7, 'conditional'],
  ['彬', null, 0, 'unknown'], ['𠀀', null, 0, 'unknown'],
])('%s → %s', (ch, el, w, via) => expect(jawonOf(ch as string)).toMatchObject({ el, weight: w, via }));
test('勳은 약함 경고', () => expect(jawonOf('勳').notes.map(n => n.code)).toContain('JAWON_WEAK'));
test('華는 경고 없음', () => expect(jawonOf('華').notes).toEqual([]));
