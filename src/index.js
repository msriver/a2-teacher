import { Client, Events, GatewayIntentBits } from 'discord.js';
import { config, requireEnv } from './config.js';
import { PollStore } from './store.js';
import { createHandlers } from './handlers.js';

requireEnv('token');

if (config.officerRoleIds.length === 0) {
  console.warn('⚠️ OFFICER_ROLE_IDS 가 비어 있어요. 지금은 "서버 관리" 권한이 있는 사람만 투표를 만들 수 있어요.');
}

const store = new PollStore(config.dataFile);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const handlers = createHandlers({ client, store, config });

client.once(Events.ClientReady, (c) => {
  console.log(`✅ ${c.user.tag} 로그인 완료. 저장된 투표 ${store.polls.size}개`);
  store.prune();
  handlers.closeExpired();
  setInterval(() => handlers.closeExpired(), 30_000);
});

client.on(Events.InteractionCreate, (interaction) => handlers.handle(interaction));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    console.log('종료합니다.');
    client.destroy();
    process.exit(0);
  });
}

client.login(config.token);
