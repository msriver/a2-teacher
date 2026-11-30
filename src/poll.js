// 투표 로직 (Discord 의존성 없음 → 단위 테스트 가능)

export const MAX_SLOTS = 25; // Discord 선택 메뉴 옵션 최대 개수
export const MAX_LABEL = 100; // 선택 메뉴 옵션 라벨 최대 길이

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 현재 시각을 KST 기준의 { year, month, day } 로 */
function kstToday(now = new Date()) {
  const k = new Date(now.getTime() + KST_OFFSET_MS);
  return { year: k.getUTCFullYear(), month: k.getUTCMonth() + 1, day: k.getUTCDate() };
}

/**
 * 연도가 빠진 월/일에 연도를 붙인다.
 * 오늘보다 60일 넘게 과거인 날짜는 내년으로 본다 (예: 12월에 "1/3" 입력).
 */
function resolveYear(month, day, now = new Date()) {
  const t = kstToday(now);
  const todayUtc = Date.UTC(t.year, t.month - 1, t.day);
  const candidate = Date.UTC(t.year, month - 1, day);
  if (candidate < todayUtc - 60 * 24 * 60 * 60 * 1000) return t.year + 1;
  return t.year;
}

function isValidDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function weekdayOf(year, month, day) {
  return WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

const DATE_PREFIX = /^(\d{1,2})\s*[/.\-월]\s*(\d{1,2})\s*일?\.?/;

/**
 * 후보 한 줄을 다듬는다. "12/6 21:00" → "12/6 (토) 21:00"
 * 날짜로 시작하지 않으면 입력 그대로 사용한다.
 */
export function normalizeSlotLabel(raw, now = new Date()) {
  let line = raw.replace(/\s+/g, ' ').trim();
  if (!line) return '';
  const m = line.match(DATE_PREFIX);
  if (m) {
    const month = Number(m[1]);
    const day = Number(m[2]);
    const year = resolveYear(month, day, now);
    if (isValidDate(year, month, day)) {
      let rest = line.slice(m[0].length).trim();
      // 이미 요일을 적었다면 제거하고 다시 붙인다 (오타 방지)
      rest = rest.replace(/^(\(\s*[일월화수목금토](요일)?\s*\)|[일월화수목금토]요일)/, '').trim();
      line = `${month}/${day} (${weekdayOf(year, month, day)})${rest ? ' ' + rest : ''}`;
    }
  }
  return line.slice(0, MAX_LABEL);
}

/** 여러 줄(또는 쉼표) 텍스트 → 후보 라벨 목록. 중복 제거. */
export function parseSlotLines(text, now = new Date()) {
  const seen = new Set();
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const label = normalizeSlotLabel(raw, now);
    if (!label || seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out;
}

function splitList(text) {
  return (text ?? '')
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 날짜 목록 × 시간 목록 → 후보 라벨 목록 */
export function buildSlotsFromDatesAndTimes(datesText, timesText, now = new Date()) {
  const dates = splitList(datesText);
  const times = splitList(timesText);
  const lines = [];
  for (const d of dates) {
    if (times.length === 0) lines.push(d);
    else for (const t of times) lines.push(`${d} ${t}`);
  }
  return parseSlotLines(lines.join('\n'), now);
}

/**
 * "12/5 22:00", "12.5 22시", "12/5 22시 30분" 같은 KST 시각을 Date 로.
 * 실패하면 null.
 */
export function parseKstDateTime(text, now = new Date()) {
  if (!text) return null;
  const s = text.trim();
  const m = s.match(/^(\d{1,2})\s*[/.\-월]\s*(\d{1,2})\s*일?\s*(?:\([^)]*\))?\s*(?:(\d{1,2})\s*(?::|시)\s*(\d{1,2})?\s*분?)?$/);
  if (!m) return null;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const hour = m[3] !== undefined ? Number(m[3]) : 23;
  const minute = m[4] !== undefined ? Number(m[4]) : m[3] !== undefined ? 0 : 59;
  const year = resolveYear(month, day, now);
  if (!isValidDate(year, month, day) || hour > 23 || minute > 59) return null;
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - KST_OFFSET_MS);
}

/** 슬롯별 득표 집계. 결과는 slots 순서를 유지한다. */
export function tally(poll) {
  const counts = poll.slots.map((slot) => ({ ...slot, voters: [] }));
  const index = new Map(counts.map((c) => [c.id, c]));
  for (const [userId, slotIds] of Object.entries(poll.votes)) {
    for (const id of slotIds) index.get(id)?.voters.push(userId);
  }
  return counts;
}

/** 가장 많은 사람이 고른 슬롯들 (동률이면 여러 개, 아무도 안 골랐으면 빈 배열) */
export function topSlots(poll) {
  const counts = tally(poll);
  const max = Math.max(0, ...counts.map((c) => c.voters.length));
  if (max === 0) return [];
  return counts.filter((c) => c.voters.length === max);
}

/** 한 명의 투표를 교체한다 (빈 배열이면 투표 취소). 존재하지 않는 슬롯 id 는 버린다. */
export function setVote(poll, userId, slotIds) {
  const valid = new Set(poll.slots.map((s) => s.id));
  const picked = [...new Set(slotIds)].filter((id) => valid.has(id));
  if (picked.length === 0) delete poll.votes[userId];
  else poll.votes[userId] = picked;
  return picked;
}

export function createPoll({ id, guildId, channelId, title, note, labels, deadline, createdBy }) {
  return {
    id,
    guildId,
    channelId,
    messageId: null,
    title,
    note: note || '',
    slots: labels.map((label, i) => ({ id: `s${i}`, label })),
    votes: {},
    names: {},
    deadline: deadline ? deadline.getTime() : null,
    createdBy,
    createdAt: Date.now(),
    closed: false,
  };
}
