import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSlotsFromDatesAndTimes,
  createPoll,
  normalizeSlotLabel,
  parseKstDateTime,
  parseSlotLines,
  setVote,
  tally,
  topSlots,
} from '../src/poll.js';

// 2026-11-30(월) 14:00 KST
const NOW = new Date('2026-11-30T05:00:00Z');

test('날짜로 시작하는 후보에 요일을 붙인다', () => {
  assert.equal(normalizeSlotLabel('12/6 21:00', NOW), '12/6 (일) 21:00');
  assert.equal(normalizeSlotLabel('12.5  21시', NOW), '12/5 (토) 21시');
  assert.equal(normalizeSlotLabel('12월 5일 21:00', NOW), '12/5 (토) 21:00');
  // 잘못 적은 요일은 바로잡는다
  assert.equal(normalizeSlotLabel('12/6(토) 21:00', NOW), '12/6 (일) 21:00');
  assert.equal(normalizeSlotLabel('12/6 토요일 21:00', NOW), '12/6 (일) 21:00');
  // 해가 바뀌는 날짜
  assert.equal(normalizeSlotLabel('1/2 21:00', NOW), '1/2 (토) 21:00');
});

test('날짜가 아닌 후보는 그대로 둔다', () => {
  assert.equal(normalizeSlotLabel('  토요일   저녁 ', NOW), '토요일 저녁');
  assert.equal(normalizeSlotLabel('13/40 21:00', NOW), '13/40 21:00');
});

test('여러 줄 입력을 후보 목록으로 (빈 줄·중복 제거)', () => {
  assert.deepEqual(parseSlotLines('12/6 21:00\n\n12/6 (일) 21:00\n12/7 20:00\r\n', NOW), [
    '12/6 (일) 21:00',
    '12/7 (월) 20:00',
  ]);
});

test('날짜 × 시간 조합', () => {
  assert.deepEqual(buildSlotsFromDatesAndTimes('12/5, 12/6', '20:00,21:00', NOW), [
    '12/5 (토) 20:00',
    '12/5 (토) 21:00',
    '12/6 (일) 20:00',
    '12/6 (일) 21:00',
  ]);
  assert.deepEqual(buildSlotsFromDatesAndTimes('12/5', null, NOW), ['12/5 (토)']);
});

test('마감 시각 파싱 (KST)', () => {
  assert.equal(parseKstDateTime('12/5 22:00', NOW).toISOString(), '2026-12-05T13:00:00.000Z');
  assert.equal(parseKstDateTime('12.5 22시', NOW).toISOString(), '2026-12-05T13:00:00.000Z');
  assert.equal(parseKstDateTime('12/5 22시 30분', NOW).toISOString(), '2026-12-05T13:30:00.000Z');
  assert.equal(parseKstDateTime('12/5(토) 9:05', NOW).toISOString(), '2026-12-05T00:05:00.000Z');
  // 시간이 없으면 그날 23:59
  assert.equal(parseKstDateTime('12/5', NOW).toISOString(), '2026-12-05T14:59:00.000Z');
  assert.equal(parseKstDateTime('내일 저녁', NOW), null);
  assert.equal(parseKstDateTime('12/5 25:00', NOW), null);
});

test('투표·집계·최다 득표', () => {
  const poll = createPoll({ id: 'p', labels: ['A', 'B', 'C'], title: 't', createdBy: 'u0' });
  assert.deepEqual(topSlots(poll), []);

  setVote(poll, 'u1', ['s0', 's1']);
  setVote(poll, 'u2', ['s1', 's1', 'bogus']);
  setVote(poll, 'u3', ['s2']);
  assert.deepEqual(poll.votes.u2, ['s1']);
  assert.deepEqual(tally(poll).map((c) => c.voters.length), [1, 2, 1]);
  assert.deepEqual(topSlots(poll).map((s) => s.label), ['B']);

  // 투표 변경 / 취소
  setVote(poll, 'u2', ['s0']);
  assert.deepEqual(topSlots(poll).map((s) => s.label), ['A']);
  setVote(poll, 'u1', []);
  assert.equal(poll.votes.u1, undefined);
  assert.deepEqual(topSlots(poll).map((s) => s.label), ['A', 'C']);
});
