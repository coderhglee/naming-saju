import { expect, test } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { firstWrite } from '../src/llm/claude-cli.js';

test('먼저 쓴 실행 기록을 따른다(동시 실행 때 서로 다른 LLM 응답이 섞이지 않게)', () => {
  const p = join(mkdtempSync(join(tmpdir(), 'fw-')), 'run.json');
  expect(firstWrite(p, { v: 1 })).toEqual({ v: 1 });
  expect(firstWrite(p, { v: 2 })).toEqual({ v: 1 });
  expect(JSON.parse(readFileSync(p, 'utf8'))).toEqual({ v: 1 });
});

import { existsSync } from 'node:fs';
import { loadRun, saveRun } from '../src/llm/claude-cli.js';
test('시크릿 모드(NAMER_INCOGNITO=1)에서는 실행 기록을 읽지도 쓰지도 않는다', () => {
  const p = join(mkdtempSync(join(tmpdir(), 'inc-')), 'run.json');
  saveRun(p, { v: 1 });
  expect(loadRun(p)).toEqual({ v: 1 });
  process.env.NAMER_INCOGNITO = '1';
  try {
    expect(loadRun(p)).toBeNull();
    const q = p.replace('run.json', 'run2.json');
    saveRun(q, { v: 2 });
    expect(existsSync(q)).toBe(false);
    expect(firstWrite(q, { v: 3 })).toEqual({ v: 3 });
    expect(existsSync(q)).toBe(false);
  } finally { delete process.env.NAMER_INCOGNITO; }
});
