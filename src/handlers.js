// 디스코드 상호작용 처리
import crypto from 'node:crypto';
import {
  ActionRowBuilder,
  MessageFlags,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  MAX_SLOTS,
  buildSlotsFromDatesAndTimes,
  createPoll,
  parseKstDateTime,
  parseSlotLines,
  setVote,
} from './poll.js';
import { buildPollMessage, buildResultText, buildVoteSelect, ids, ts } from './render.js';
import { isOfficer } from './permissions.js';

const DEFAULT_TITLE = '다음 성역 일정';
const EPHEMERAL = MessageFlags.Ephemeral;
const OFFICER_ONLY = '🚫 운영진만 사용할 수 있어요.';

function displayName(interaction) {
  const m = interaction.member;
  return m?.displayName ?? m?.nick ?? interaction.user.globalName ?? interaction.user.username;
}

export function createHandlers({ client, store, config }) {
  const officer = (interaction) => isOfficer(interaction.member, config.officerRoleIds);

  async function fetchPollMessage(poll) {
    const channel = await client.channels.fetch(poll.channelId);
    return channel.messages.fetch(poll.messageId);
  }

  async function refreshPollMessage(poll) {
    try {
      const message = await fetchPollMessage(poll);
      await message.edit(buildPollMessage(poll));
      return message;
    } catch (err) {
      console.error(`[${poll.id}] 투표 메시지 갱신 실패:`, err.message);
      return null;
    }
  }

  // 투표가 몰릴 때 메시지 수정이 너무 잦지 않도록 잠깐 모았다가 한 번에 갱신한다
  const pendingRefresh = new Map();
  function scheduleRefresh(poll, delayMs = 1500) {
    if (pendingRefresh.has(poll.id)) return;
    pendingRefresh.set(
      poll.id,
      setTimeout(() => {
        pendingRefresh.delete(poll.id);
        const latest = store.get(poll.id);
        if (latest && !latest.closed) refreshPollMessage(latest);
      }, delayMs),
    );
  }

  async function closePoll(poll) {
    if (poll.closed) return;
    poll.closed = true;
    poll.closedAt = Date.now();
    clearTimeout(pendingRefresh.get(poll.id));
    pendingRefresh.delete(poll.id);
    store.put(poll);
    const message = await refreshPollMessage(poll);
    const content = buildResultText(poll);
    // 단독 1위일 때 결과 문구에 들어간 참석 가능 인원만 멘션 알림을 보낸다
    const mentioned = [...content.matchAll(/<@(\d+)>/g)].map((m) => m[1]).slice(0, 100);
    const payload = { content, allowedMentions: { parse: [], users: mentioned } };
    try {
      if (message) await message.reply(payload);
      else await (await client.channels.fetch(poll.channelId)).send(payload);
    } catch (err) {
      console.error(`[${poll.id}] 마감 결과 전송 실패:`, err.message);
    }
  }

  /** 입력값 검증 후 투표 생성. 실패 시 오류 메시지 문자열 반환 */
  async function startPoll(interaction, { title, labels, deadlineText, note }) {
    if (labels.length === 0) return '후보 일정을 하나 이상 입력해주세요.';
    if (labels.length > MAX_SLOTS) {
      return `후보는 최대 ${MAX_SLOTS}개까지 가능해요. (지금 ${labels.length}개)`;
    }
    let deadline = null;
    if (deadlineText) {
      deadline = parseKstDateTime(deadlineText);
      if (!deadline) return `마감 시각을 이해하지 못했어요: \`${deadlineText}\` (예: 12/5 22:00)`;
      if (deadline.getTime() <= Date.now()) return `마감 시각이 이미 지났어요: ${ts(deadline.getTime())}`;
    }
    const poll = createPoll({
      id: crypto.randomBytes(4).toString('hex'),
      guildId: interaction.guildId,
      channelId: interaction.channelId,
      title: title || DEFAULT_TITLE,
      note,
      labels,
      deadline,
      createdBy: interaction.user.id,
    });
    const response = await interaction.reply({ ...buildPollMessage(poll), withResponse: true });
    poll.messageId = response.resource.message.id;
    store.put(poll);
    console.log(`[${poll.id}] 투표 생성: "${poll.title}" (${labels.length}개 후보) by ${interaction.user.tag}`);
    return null;
  }

  async function onCreateCommand(interaction) {
    if (!officer(interaction)) return interaction.reply({ content: OFFICER_ONLY, flags: EPHEMERAL });

    const dates = interaction.options.getString('날짜');
    const times = interaction.options.getString('시간');
    const title = interaction.options.getString('제목');
    const deadlineText = interaction.options.getString('마감');
    const note = interaction.options.getString('메모');

    if (dates) {
      const labels = buildSlotsFromDatesAndTimes(dates, times);
      const error = await startPoll(interaction, { title, labels, deadlineText, note });
      if (error) await interaction.reply({ content: `⚠️ ${error}`, flags: EPHEMERAL });
      return;
    }

    // 날짜를 안 적었으면 한 줄에 하나씩 자유롭게 적는 입력창을 연다
    const field = (id, label, style, opts = {}) => {
      const input = new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style);
      if (opts.placeholder) input.setPlaceholder(opts.placeholder);
      if (opts.value) input.setValue(opts.value);
      input.setRequired(opts.required ?? false);
      if (opts.max) input.setMaxLength(opts.max);
      return new ActionRowBuilder().addComponents(input);
    };
    const modal = new ModalBuilder()
      .setCustomId(ids.createModal)
      .setTitle('성역 일정 투표 만들기')
      .addComponents(
        field('title', '제목', TextInputStyle.Short, { value: title || DEFAULT_TITLE, max: 100 }),
        field('slots', '후보 일정 (한 줄에 하나씩, 최대 25개)', TextInputStyle.Paragraph, {
          placeholder: '12/6 21:00\n12/7 20:00\n12/7 22:00',
          required: true,
          max: 2500,
        }),
        field('deadline', '마감 시각 (선택, 한국 시간)', TextInputStyle.Short, {
          placeholder: '12/5 22:00',
          value: deadlineText,
          max: 30,
        }),
        field('note', '안내 문구 (선택)', TextInputStyle.Paragraph, { value: note, max: 1000 }),
      );
    await interaction.showModal(modal);
  }

  async function onCreateModal(interaction) {
    if (!officer(interaction)) return interaction.reply({ content: OFFICER_ONLY, flags: EPHEMERAL });
    const get = (id) => interaction.fields.getTextInputValue(id)?.trim() ?? '';
    const error = await startPoll(interaction, {
      title: get('title'),
      labels: parseSlotLines(get('slots')),
      deadlineText: get('deadline'),
      note: get('note'),
    });
    if (error) await interaction.reply({ content: `⚠️ ${error}`, flags: EPHEMERAL });
  }

  function findOpenPoll(interaction, pollId) {
    const poll = store.get(pollId);
    if (!poll) {
      interaction.reply({ content: '이 투표를 찾을 수 없어요. (삭제되었거나 오래된 투표)', flags: EPHEMERAL });
      return null;
    }
    if (poll.closed) {
      interaction.reply({ content: '🔒 이미 마감된 투표예요.', flags: EPHEMERAL });
      return null;
    }
    return poll;
  }

  async function onVoteButton(interaction, pollId) {
    const poll = findOpenPoll(interaction, pollId);
    if (!poll) return;
    const mine = poll.votes[interaction.user.id];
    await interaction.reply({
      content: `🏯 **${poll.title}**\n참여 가능한 시간을 모두 골라주세요.${mine ? ' (지금 선택이 체크되어 있어요)' : ''}`,
      components: buildVoteSelect(poll, interaction.user.id),
      flags: EPHEMERAL,
    });
  }

  async function onVoteSelect(interaction, pollId) {
    const poll = findOpenPoll(interaction, pollId);
    if (!poll) return;
    const picked = setVote(poll, interaction.user.id, interaction.values);
    if (picked.length) poll.names[interaction.user.id] = displayName(interaction);
    else delete poll.names[interaction.user.id];
    store.put(poll);

    const labels = poll.slots.filter((s) => picked.includes(s.id)).map((s) => `• ${s.label}`);
    await interaction.update({
      content: picked.length
        ? `✅ 저장했어요! 선택한 시간 ${picked.length}개:\n${labels.join('\n')}\n\n바꾸고 싶으면 아래에서 다시 고르면 돼요.`
        : '🗑️ 투표를 취소했어요. 다시 참여하려면 아래에서 골라주세요.',
      components: buildVoteSelect(poll, interaction.user.id),
    });
    scheduleRefresh(poll);
  }

  async function onCloseButton(interaction, pollId) {
    const poll = store.get(pollId);
    if (!poll || poll.closed) {
      return interaction.reply({ content: '🔒 이미 마감된 투표예요.', flags: EPHEMERAL });
    }
    if (!officer(interaction) && interaction.user.id !== poll.createdBy) {
      return interaction.reply({ content: OFFICER_ONLY, flags: EPHEMERAL });
    }
    await interaction.deferUpdate();
    console.log(`[${poll.id}] 수동 마감 by ${interaction.user.tag}`);
    await closePoll(poll);
  }

  async function handle(interaction) {
    try {
      if (interaction.isChatInputCommand() && interaction.commandName === '성역') {
        if (interaction.options.getSubcommand() === '생성') return await onCreateCommand(interaction);
      }
      if (interaction.isModalSubmit() && interaction.customId === ids.createModal) {
        return await onCreateModal(interaction);
      }
      if (interaction.isButton() || interaction.isStringSelectMenu()) {
        const [ns, action, pollId] = interaction.customId.split(':');
        if (ns !== 'sanctuary') return;
        if (action === 'vote') return await onVoteButton(interaction, pollId);
        if (action === 'select') return await onVoteSelect(interaction, pollId);
        if (action === 'close') return await onCloseButton(interaction, pollId);
      }
    } catch (err) {
      console.error('상호작용 처리 중 오류:', err);
      const msg = { content: '⚠️ 처리 중 문제가 생겼어요. 잠시 후 다시 시도해주세요.', flags: EPHEMERAL };
      try {
        if (interaction.replied || interaction.deferred) await interaction.followUp(msg);
        else if (interaction.isRepliable()) await interaction.reply(msg);
      } catch {
        // 응답 자체가 실패하면 무시
      }
    }
  }

  async function closeExpired() {
    for (const poll of store.expired()) {
      console.log(`[${poll.id}] 마감 시각 도달 → 자동 마감`);
      await closePoll(poll);
    }
  }

  return { handle, closeExpired, closePoll };
}
