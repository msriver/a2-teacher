# a2-teacher

아이온2 레기온 디스코드에서 쓰는 **성역 일정 투표 봇**이에요.

운영진이 `/성역 생성`으로 후보 날짜·시간을 올리면, 멤버들이 가능한 시간을 **여러 개** 골라 투표하고,
봇이 실시간으로 인원을 집계해서 **가장 많이 모이는 시간에 🏆**를 붙여줘요.

## 기능

- **`/성역 생성`** (운영진 전용)
  - 빠른 생성: `날짜`(예: `12/6, 12/7`)와 `시간`(예: `20:00, 21:00`)을 넣으면 모든 조합이 후보가 돼요.
  - 자유 입력: `날짜`를 비우고 실행하면 입력창이 열리고, 후보를 한 줄에 하나씩 적을 수 있어요.
  - `12/6 21:00`처럼 날짜로 시작하면 요일을 자동으로 붙여요 → `12/6 (일) 21:00`
  - 선택 옵션: `제목`, `마감`(한국 시간, 예: `12/5 22:00`), `메모`
  - 후보는 최대 25개 (디스코드 선택 메뉴 제한)
- **🗳️ 투표하기** 버튼: 나에게만 보이는 선택 메뉴가 열려요. 여러 개 고를 수 있고, 다시 누르면 기존 선택이 체크된 상태로 수정할 수 있어요. 모두 해제하면 투표 취소.
- **현황 표시**: 후보마다 인원 수, 막대 그래프, 참여자 닉네임을 보여주고 최다 득표 후보에 🏆 표시.
- **🔒 마감** 버튼 (운영진 또는 투표를 만든 사람): 투표를 닫고 결과를 채널에 알려요. 단독 1위면 그 시간에 가능한 사람들을 멘션해요. 동률이면 공동 1위 목록을 보여줘요.
- **자동 마감**: `마감` 시각을 정하면 그 시각에 자동으로 마감돼요.
- 봇을 재시작해도 투표는 `data/polls.json`에 저장되어 그대로 이어져요.

## 설치 방법

### 1. 디스코드 봇 만들기

1. [디스코드 개발자 포털](https://discord.com/developers/applications)에서 **New Application**으로 앱을 만들어요.
2. **General Information**의 **Application ID**를 복사해 두세요 → `DISCORD_CLIENT_ID`
3. **Bot** 메뉴에서 **Reset Token**으로 토큰을 발급받아요 → `DISCORD_TOKEN` (절대 공유하지 마세요)
   - 이 봇은 특별한 Privileged Gateway Intent가 **필요 없어요** (전부 꺼둬도 돼요).

### 2. 서버에 봇 초대

아래 주소의 `<CLIENT_ID>`를 Application ID로 바꿔서 브라우저에서 열고, 레기온 서버를 선택하세요.

```
https://discord.com/oauth2/authorize?client_id=<CLIENT_ID>&scope=bot+applications.commands&permissions=84992
```

`permissions=84992`는 봇에게 필요한 최소 권한이에요:

| 권한 | 이유 |
| --- | --- |
| 채널 보기 (View Channels) | 투표 채널 접근 |
| 메시지 보내기 (Send Messages) | 마감 결과 알림 |
| 링크 첨부 (Embed Links) | 투표 현황 표시 |
| 메시지 기록 보기 (Read Message History) | 투표 메시지 현황 갱신 |

투표 채널에 권한 덮어쓰기가 있다면 봇 역할에도 위 권한이 허용되어 있는지 확인해 주세요.

### 3. 운영진 역할 ID 확인

1. 디스코드 **사용자 설정 > 고급 > 개발자 모드**를 켜요.
2. **서버 설정 > 역할**에서 단장/부단장 같은 운영진 역할을 우클릭 → **역할 ID 복사**
3. 여러 역할이면 쉼표로 이어서 `OFFICER_ROLE_IDS`에 넣어요. (예: `111111111111111111,222222222222222222`)

"서버 관리" 권한이 있는 사람은 역할과 상관없이 운영진으로 취급돼요.
서버 ID는 서버 이름 우클릭 → **서버 ID 복사**로 얻을 수 있어요 → `DISCORD_GUILD_ID`

### 4. 실행

Node.js 20 이상이 필요해요.

```bash
npm install
cp .env.example .env    # 그리고 .env 안의 값을 채워주세요
npm run deploy          # 슬래시 커맨드 등록 (커맨드 내용이 바뀔 때만 다시 실행)
npm start
```

`DISCORD_GUILD_ID`를 넣으면 커맨드가 그 서버에 바로 나타나요. 비워두면 전역 등록이라 최대 1시간 걸릴 수 있어요.

#### 오라클 클라우드 무료 VM에서 24시간 돌리기

VM 생성부터 자동 실행, 업데이트, 백업까지 정리한 배포 가이드는 별도 문서로 관리하고 있어요 (추후 GitHub Wiki로 옮길 예정). 저장소에는 그때 쓰는 `deploy/a2-teacher.service`(systemd)와 `deploy/update.sh`(업데이트 스크립트)가 들어 있어요.

#### Docker로 실행하기

```bash
docker build -t a2-teacher .
docker run -d --name a2-teacher --restart unless-stopped \
  --env-file .env -v a2-teacher-data:/app/data a2-teacher
```

커맨드 등록은 한 번만: `docker run --rm --env-file .env a2-teacher node src/deploy-commands.js`

## 사용 예시

```
/성역 생성 날짜:12/6, 12/7 시간:20:00, 21:00 마감:12/5 22:00 메모:이번 주 성역 일정 투표입니다!
```

→ `12/6 (일) 20:00`, `12/6 (일) 21:00`, `12/7 (월) 20:00`, `12/7 (월) 21:00` 네 개의 후보로 투표가 만들어져요.

## 개발

```bash
npm test
```

| 파일 | 내용 |
| --- | --- |
| `src/index.js` | 봇 시작, 자동 마감 타이머 |
| `src/commands.js` | 슬래시 커맨드 정의 |
| `src/deploy-commands.js` | 커맨드 등록 스크립트 |
| `src/handlers.js` | 커맨드·버튼·선택 메뉴·입력창 처리 |
| `src/poll.js` | 후보 파싱, 투표·집계 로직 (디스코드 의존성 없음) |
| `src/render.js` | 투표 메시지(임베드, 버튼) 만들기 |
| `src/store.js` | JSON 파일 저장소 |
| `deploy/` | systemd 서비스 파일, 업데이트 스크립트 |
