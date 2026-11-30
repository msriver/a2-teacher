// 디스코드 없이 가짜 상호작용으로 전체 흐름을 확인한다
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { PermissionsBitField } from 'discord.js';
import { createHandlers } from '../src/handlers.js';
import { PollStore } from '../src/store.js';
import { commands } from '../src/commands.js';

const OFFICER_ROLE = '999';
const tmpDirs = [];
after(() => tmpDirs.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'a2t-'));
  tmpDirs.push(dir);
  const store = new PollStore(path.join(dir, 'polls.json'));
  const messages = new Map();
  const sent = [];
  const channel = {
    messages: { fetch: async (id) => messages.get(id) },
    send: async (p) => sent.push(p),
  };
  const client = { channels: { fetch: async () => channel } };
  const handlers = createHandlers({ client, store, config: { officerRoleIds: [OFFICER_ROLE] } });
  return { store, messages, sent, handlers, dir };
}

function member(roles = [], perms = 0n, name = '멤버') {
  return { roles, permissions: new PermissionsBitField(perms), displayName: name };
}

function base(user, mem, extra) {
  const calls = { reply: [], update: [], modal: [] };
  const i = {
    user: { id: user, tag: user, username: user },
    member: mem,
    guildId: 'g',
    channelId: 'c',
    replied: false,
    deferred: false,
    isChatInputCommand: () => false,
    isModalSubmit: () => false,
    isButton: () => false,
    isStringSelectMenu: () => false,
    isRepliable: () => true,
    reply: async (p) => {
      i.replied = true;
      calls.reply.push(p);
      return { resource: { message: { id: `m${calls.reply.length}` } } };
    },
    update: async (p) => calls.update.push(p),
    deferUpdate: async () => (i.deferred = true),
    showModal: async (m) => calls.modal.push(m.toJSON()),
    followUp: async (p) => calls.reply.push(p),
    calls,
    ...extra,
  };
  return i;
}

function command(user, mem, opts) {
  return base(user, mem, {
    isChatInputCommand: () => true,
    commandName: '성역',
    options: { getSubcommand: () => '생성', getString: (k) => opts[k] ?? null },
  });
}

const button = (user, mem, customId) => base(user, mem, { isButton: () => true, customId });
const select = (user, mem, customId, values) =>
  base(user, mem, { isStringSelectMenu: () => true, customId, values });

test('커맨드 정의가 디스코드 형식 검증을 통과한다', () => {
  const json = commands.map((c) => c.toJSON());
  assert.equal(json[0].name, '성역');
  assert.equal(json[0].options[0].name, '생성');
});

test('일반 멤버는 투표를 만들 수 없다', async () => {
  const { handlers, store } = setup();
  const i = command('101', member(), { 날짜: '12/6' });
  await handlers.handle(i);
  assert.match(i.calls.reply[0].content, /운영진만/);
  assert.equal(store.polls.size, 0);
});

test('운영진: 투표 생성 → 멤버 투표 → 마감까지', async () => {
  const { handlers, store, messages } = setup();
  const officer = member([OFFICER_ROLE], 0n, '단장');

  const create = command('boss', officer, { 날짜: '12/5, 12/6', 시간: '21:00', 메모: '전원 참석 부탁' });
  await handlers.handle(create);
  assert.equal(store.polls.size, 1);
  const poll = [...store.polls.values()][0];
  assert.equal(poll.slots.length, 2);
  assert.equal(poll.messageId, 'm1');
  const edits = [];
  const replies = [];
  messages.set('m1', { edit: async (p) => edits.push(p), reply: async (p) => replies.push(p) });

  // 투표하기 버튼 → 개인 선택 메뉴
  const vb = button('101', member([], 0n, '철수'), `sanctuary:vote:${poll.id}`);
  await handlers.handle(vb);
  assert.equal(vb.calls.reply[0].components[0].toJSON().components[0].options.length, 2);

  // 복수 선택
  await handlers.handle(select('101', member([], 0n, '철수'), `sanctuary:select:${poll.id}`, ['s0', 's1']));
  await handlers.handle(select('102', member([], 0n, '영희'), `sanctuary:select:${poll.id}`, ['s1']));
  assert.deepEqual(store.get(poll.id).votes, { 101: ['s0', 's1'], 102: ['s1'] });
  assert.equal(store.get(poll.id).names['102'], '영희');

  // 다시 열면 기존 선택이 체크되어 있음
  const vb2 = button('102', member(), `sanctuary:vote:${poll.id}`);
  await handlers.handle(vb2);
  const opts = vb2.calls.reply[0].components[0].toJSON().components[0].options;
  assert.deepEqual(opts.map((o) => o.default), [false, true]);

  // 일반 멤버는 마감 불가
  const nope = button('101', member(), `sanctuary:close:${poll.id}`);
  await handlers.handle(nope);
  assert.match(nope.calls.reply[0].content, /운영진만/);

  // 운영진 마감 → 결과 안내 + 1위 인원 멘션
  await handlers.handle(button('boss', officer, `sanctuary:close:${poll.id}`));
  assert.equal(store.get(poll.id).closed, true);
  assert.match(replies[0].content, /12\/6 \(일\) 21:00\*\* \(2명\)/);
  assert.deepEqual(replies[0].allowedMentions.users, ['101', '102']);
  assert.equal(edits.at(-1).components.length, 0);

  // 마감 후 투표 시도
  const late = select('103', member(), `sanctuary:select:${poll.id}`, ['s0']);
  await handlers.handle(late);
  assert.match(late.calls.reply[0].content, /마감된/);

  // 재시작해도 저장소에서 복원
  const reloaded = new PollStore(store.filePath);
  assert.equal(reloaded.get(poll.id).closed, true);
});

test('서버 관리 권한이 있으면 날짜 없이 실행 시 입력창이 열린다', async () => {
  const { handlers } = setup();
  const admin = member([], PermissionsBitField.Flags.ManageGuild);
  const i = command('admin', admin, {});
  await handlers.handle(i);
  assert.equal(i.calls.modal[0].custom_id, 'sanctuary:create');
  assert.equal(i.calls.modal[0].components.length, 4);
});

test('입력창 제출로 투표 생성 + 잘못된 마감 시각 안내', async () => {
  const { handlers, store } = setup();
  const officer = member([OFFICER_ROLE]);
  const fields = (v) => ({ getTextInputValue: (k) => v[k] ?? '' });
  const modal = (v) =>
    base('boss', officer, { isModalSubmit: () => true, customId: 'sanctuary:create', fields: fields(v) });

  const bad = modal({ title: '성역', slots: '12/6 21:00', deadline: '언젠가' });
  await handlers.handle(bad);
  assert.match(bad.calls.reply[0].content, /마감 시각을 이해하지 못했어요/);
  assert.equal(store.polls.size, 0);

  const ok = modal({ title: '이번주 성역', slots: '12/6 21:00\n12/7 21:00\n토요일 오후', deadline: '' });
  await handlers.handle(ok);
  const poll = [...store.polls.values()][0];
  assert.deepEqual(poll.slots.map((s) => s.label), ['12/6 (일) 21:00', '12/7 (월) 21:00', '토요일 오후']);
});

test('마감 시각이 지나면 자동 마감', async () => {
  const { handlers, store, messages, sent } = setup();
  const create = command('boss', member([OFFICER_ROLE]), { 날짜: '12/6', 마감: '12/5 22:00' });
  await handlers.handle(create);
  const poll = [...store.polls.values()][0];
  messages.set(poll.messageId, { edit: async () => {}, reply: async (p) => sent.push(p) });
  poll.deadline = Date.now() - 1000;
  await handlers.closeExpired();
  assert.equal(store.get(poll.id).closed, true);
  assert.match(sent[0].content, /투표한 사람이 없어요/);
});
