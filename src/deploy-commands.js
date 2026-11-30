// 슬래시 커맨드를 디스코드에 등록한다: npm run deploy
import { REST, Routes } from 'discord.js';
import { config, requireEnv } from './config.js';
import { commands } from './commands.js';

requireEnv('token', 'clientId');

const rest = new REST().setToken(config.token);
const body = commands.map((c) => c.toJSON());

const route = config.guildId
  ? Routes.applicationGuildCommands(config.clientId, config.guildId)
  : Routes.applicationCommands(config.clientId);

await rest.put(route, { body });
console.log(
  config.guildId
    ? `✅ 서버(${config.guildId})에 커맨드 ${body.length}개 등록 완료 (즉시 반영)`
    : `✅ 전역 커맨드 ${body.length}개 등록 완료 (반영까지 최대 1시간)`,
);
