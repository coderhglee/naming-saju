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
