import { test, expect } from 'vitest';
import { HIDDEN, groupOf, elementOf, generates, controls } from '../../src/saju/elements.js';

test('지장간과 십성', () => {
  expect(HIDDEN['申']).toEqual(['戊', '壬', '庚']);
  expect(HIDDEN['子']).toEqual(['壬', '癸']);
  expect(groupOf('水', '金')).toBe('인성');
  expect(elementOf('木', '관성')).toBe('金');
  expect(generates('木')).toBe('火');
  expect(controls('木')).toBe('土');
});
