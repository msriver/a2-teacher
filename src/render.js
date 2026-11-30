// 투표 메시지(임베드 + 버튼) 만들기
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  StringSelectMenuBuilder,
} from 'discord.js';
import { tally, topSlots } from './poll.js';

const COLOR_OPEN = 0xf1c40f;
const COLOR_CLOSED = 0x95a5a6;
const BAR_WIDTH = 10;

export const ids = {
  vote: (pollId) => `sanctuary:vote:${pollId}`,
  select: (pollId) => `sanctuary:select:${pollId}`,
  close: (pollId) => `sanctuary:close:${pollId}`,
  createModal: 'sanctuary:create',
};

function bar(count, max) {
  const filled = max === 0 ? 0 : Math.round((count / max) * BAR_WIDTH);
  return '█'.repeat(filled) + '░'.repeat(BAR_WIDTH - filled);
}

function truncate(text, max) {
  return text.length <= max ? text : text.slice(0, max - 1) + '…';
}

function names(poll, userIds, budget) {
  if (userIds.length === 0) return '아직 없음';
  return truncate(userIds.map((id) => poll.names[id] ?? `<@${id}>`).join(', '), budget);
}

export function ts(ms, style = 'F') {
  return `<t:${Math.floor(ms / 1000)}:${style}>`;
}

export function buildPollEmbed(poll) {
  const counts = tally(poll);
  const top = new Set(topSlots(poll).map((s) => s.id));
  const max = Math.max(0, ...counts.map((c) => c.voters.length));
  const voterCount = Object.keys(poll.votes).length;

  const lines = [];
  if (poll.note) lines.push(poll.note, '');
  if (poll.closed) {
    lines.push('🔒 **투표가 마감되었어요.**');
  } else {
    lines.push('아래 **🗳️ 투표하기** 버튼을 눌러 참여 가능한 시간을 **모두** 골라주세요.');
    lines.push('다시 누르면 언제든 수정할 수 있어요.');
  }
  if (poll.deadline) lines.push(`⏰ 마감: ${ts(poll.deadline)} (${ts(poll.deadline, 'R')})`);
  lines.push(`👥 참여 인원: **${voterCount}명**`);

  const embed = new EmbedBuilder()
    .setColor(poll.closed ? COLOR_CLOSED : COLOR_OPEN)
    .setTitle(`${poll.closed ? '[마감] ' : ''}🏯 ${poll.title}`)
    .setDescription(lines.join('\n'))
    .setFooter({ text: `투표 ID ${poll.id}` })
    .setTimestamp(poll.createdAt);

  // 임베드 전체 6000자 제한을 넘지 않도록 칸마다 이름 목록 길이를 나눠 쓴다
  const fieldNames = counts.map((c) =>
    truncate(`${top.has(c.id) ? '🏆 ' : ''}${c.label} — ${c.voters.length}명`, 256),
  );
  const used = embed.data.title.length + embed.data.description.length + 40 +
    fieldNames.reduce((n, f) => n + f.length + BAR_WIDTH + 4, 0);
  const budget = Math.max(30, Math.min(900, Math.floor((5800 - used) / Math.max(1, counts.length))));

  embed.addFields(
    counts.map((c, i) => ({
      name: fieldNames[i],
      value: `\`${bar(c.voters.length, max)}\`\n${names(poll, c.voters, budget)}`,
    })),
  );
  return embed;
}

export function buildPollComponents(poll) {
  if (poll.closed) return [];
  return [
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(ids.vote(poll.id)).setLabel('투표하기').setEmoji('🗳️').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId(ids.close(poll.id)).setLabel('마감 (운영진)').setEmoji('🔒').setStyle(ButtonStyle.Secondary),
    ),
  ];
}

export function buildPollMessage(poll) {
  return { embeds: [buildPollEmbed(poll)], components: buildPollComponents(poll) };
}

/** 개인에게만 보이는 선택 메뉴 (본인 기존 선택이 미리 체크됨) */
export function buildVoteSelect(poll, userId) {
  const mine = new Set(poll.votes[userId] ?? []);
  const menu = new StringSelectMenuBuilder()
    .setCustomId(ids.select(poll.id))
    .setPlaceholder('가능한 시간을 모두 선택하세요 (모두 해제하면 투표 취소)')
    .setMinValues(0)
    .setMaxValues(poll.slots.length)
    .addOptions(
      poll.slots.map((s) => ({ label: s.label, value: s.id, default: mine.has(s.id) })),
    );
  return [new ActionRowBuilder().addComponents(menu)];
}

/** 마감 결과 안내 문구 */
export function buildResultText(poll) {
  const top = topSlots(poll);
  if (top.length === 0) {
    return `📢 **${poll.title}** 투표가 마감됐어요. 아쉽게도 투표한 사람이 없어요.`;
  }
  const count = top[0].voters.length;
  if (top.length === 1) {
    const mentions = top[0].voters.map((id) => `<@${id}>`).join(' ');
    return truncate(
      `📢 **${poll.title}** 투표 마감!\n🏆 가장 많이 모이는 시간: **${top[0].label}** (${count}명)\n참석 가능: ${mentions}`,
      2000,
    );
  }
  const list = top.map((s) => `• **${s.label}**`).join('\n');
  return `📢 **${poll.title}** 투표 마감!\n🏆 ${count}명으로 공동 1위인 시간이 ${top.length}개 있어요. 운영진이 최종 확정해주세요.\n${list}`;
}
