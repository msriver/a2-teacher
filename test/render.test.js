import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPoll, setVote } from '../src/poll.js';
import { buildPollMessage, buildResultText, buildVoteSelect } from '../src/render.js';

function embedLength(e) {
  const d = e.toJSON();
  return (
    (d.title?.length ?? 0) +
    (d.description?.length ?? 0) +
    (d.footer?.text.length ?? 0) +
    (d.fields ?? []).reduce((n, f) => n + f.name.length + f.value.length, 0)
  );
}

test('최다 득표 슬롯에 🏆 표시', () => {
  const poll = createPoll({ id: 'p', labels: ['A', 'B'], title: '성역', createdBy: 'u0' });
  setVote(poll, '1', ['s1']);
  poll.names['1'] = '철수';
  const { embeds, components } = buildPollMessage(poll);
  const fields = embeds[0].toJSON().fields;
  assert.equal(fields[0].name, 'A — 0명');
  assert.equal(fields[1].name, '🏆 B — 1명');
  assert.match(fields[1].value, /철수/);
  assert.equal(components.length, 1);
});

test('후보 25개 × 많은 인원이어도 임베드 6000자 제한을 지킨다', () => {
  const labels = Array.from({ length: 25 }, (_, i) => `${'긴 후보 이름 '.repeat(10)}${i}`.slice(0, 100));
  const poll = createPoll({ id: 'p', labels, title: 'x'.repeat(100), note: 'n'.repeat(1000), createdBy: 'u0' });
  for (let u = 0; u < 200; u++) {
    setVote(poll, `${u}`, poll.slots.map((s) => s.id));
    poll.names[`${u}`] = `레기온멤버닉네임${u}`;
  }
  const embed = buildPollMessage(poll).embeds[0];
  assert.ok(embedLength(embed) <= 6000, `length=${embedLength(embed)}`);
  for (const f of embed.toJSON().fields) assert.ok(f.value.length <= 1024);
});

test('개인 선택 메뉴에 기존 선택이 체크된다', () => {
  const poll = createPoll({ id: 'p', labels: ['A', 'B', 'C'], title: 't', createdBy: 'u0' });
  setVote(poll, '1', ['s0', 's2']);
  const menu = buildVoteSelect(poll, '1')[0].toJSON().components[0];
  assert.equal(menu.min_values, 0);
  assert.equal(menu.max_values, 3);
  assert.deepEqual(menu.options.map((o) => o.default), [true, false, true]);
});

test('마감 결과 문구', () => {
  const poll = createPoll({ id: 'p', labels: ['A', 'B'], title: '성역', createdBy: 'u0' });
  assert.match(buildResultText(poll), /투표한 사람이 없어요/);
  setVote(poll, '1', ['s0']);
  setVote(poll, '2', ['s0', 's1']);
  assert.match(buildResultText(poll), /\*\*A\*\* \(2명\)[\s\S]*<@1> <@2>/);
  setVote(poll, '3', ['s1']);
  assert.match(buildResultText(poll), /공동 1위/);
  poll.closed = true;
  assert.equal(buildPollMessage(poll).components.length, 0);
});
