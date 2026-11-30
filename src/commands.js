import { SlashCommandBuilder } from 'discord.js';

export const sanctuaryCommand = new SlashCommandBuilder()
  .setName('성역')
  .setDescription('성역 일정 투표')
  .setDMPermission(false)
  .addSubcommand((sub) =>
    sub
      .setName('생성')
      .setDescription('다음 성역 일정 투표를 만들어요 (운영진 전용). 날짜를 비우면 입력창이 열려요.')
      .addStringOption((o) =>
        o.setName('날짜').setDescription('후보 날짜, 쉼표로 구분 (예: 12/6, 12/7, 12/8)').setMaxLength(300),
      )
      .addStringOption((o) =>
        o.setName('시간').setDescription('후보 시간, 쉼표로 구분 (예: 20:00, 21:00) — 날짜마다 조합돼요').setMaxLength(200),
      )
      .addStringOption((o) =>
        o.setName('제목').setDescription('투표 제목 (기본: 다음 성역 일정)').setMaxLength(100),
      )
      .addStringOption((o) =>
        o.setName('마감').setDescription('투표 마감 시각, 한국 시간 (예: 12/5 22:00)').setMaxLength(30),
      )
      .addStringOption((o) =>
        o.setName('메모').setDescription('투표에 함께 보여줄 안내 문구').setMaxLength(500),
      ),
  );

export const commands = [sanctuaryCommand];
