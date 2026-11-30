import 'dotenv/config';
import path from 'node:path';

function list(value) {
  return (value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.DISCORD_CLIENT_ID,
  // 비워두면 전역 커맨드로 등록 (반영까지 최대 1시간). 서버 ID를 넣으면 즉시 반영.
  guildId: process.env.DISCORD_GUILD_ID || null,
  // 성역 투표를 만들고 마감할 수 있는 역할 ID 목록 (쉼표 구분)
  officerRoleIds: list(process.env.OFFICER_ROLE_IDS),
  dataFile: path.resolve(process.env.DATA_FILE || 'data/polls.json'),
};

export function requireEnv(...keys) {
  const missing = keys.filter((k) => !config[k]);
  if (missing.length) {
    const names = { token: 'DISCORD_TOKEN', clientId: 'DISCORD_CLIENT_ID' };
    console.error(`환경변수가 비어 있어요: ${missing.map((k) => names[k] ?? k).join(', ')} (.env 파일을 확인해주세요)`);
    process.exit(1);
  }
}
