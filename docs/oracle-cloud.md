# 오라클 클라우드 무료 VM에 배포하기

오라클 클라우드 **Always Free** VM 하나로 봇을 24시간 돌리는 방법이에요.
이 봇은 디스코드에 **나가는 연결만** 쓰기 때문에 포트를 열거나 도메인을 준비할 필요가 없어요.

## 1. VM 만들기

1. [오라클 클라우드](https://www.oracle.com/kr/cloud/free/)에 가입하고 콘솔에 로그인해요.
2. **컴퓨트 > 인스턴스 > 인스턴스 생성**
   - **이미지**: Canonical Ubuntu 22.04 또는 24.04
   - **Shape**: 둘 중 아무거나 (둘 다 Always Free)
     - `VM.Standard.A1.Flex` (Ampere ARM, OCPU 1 / 메모리 6GB 정도면 충분) — 권장
     - `VM.Standard.E2.1.Micro` (AMD, 메모리 1GB) — 이 봇에는 이것도 충분해요
   - A1이 "용량 부족(Out of capacity)"으로 안 만들어지면 다른 가용 도메인을 고르거나 E2.1.Micro로 만들어요.
   - **SSH 키**: "키 쌍 생성"으로 개인 키를 내려받아 두세요.
3. 만들어지면 **공용 IP 주소**를 확인해요.

보안 목록(인그레스 규칙)은 건드릴 필요 없어요. 기본으로 열려 있는 SSH(22)만 있으면 돼요.

## 2. 접속

```bash
chmod 600 ~/Downloads/ssh-key-*.key
ssh -i ~/Downloads/ssh-key-*.key ubuntu@<공용 IP>
```

## 3. Node.js와 Git 설치

```bash
sudo apt update && sudo apt -y upgrade
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs git
node -v   # v22.x 확인
```

시간대도 한국으로 맞춰두면 로그 보기 편해요 (봇 동작에는 영향 없음).

```bash
sudo timedatectl set-timezone Asia/Seoul
```

## 4. 봇 설치

```bash
cd ~
git clone https://github.com/msriver/a2-teacher.git
cd a2-teacher
npm ci --omit=dev
cp .env.example .env
nano .env          # DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID, OFFICER_ROLE_IDS 입력
chmod 600 .env     # 토큰이 들어있으니 본인만 읽을 수 있게
npm run deploy     # 슬래시 커맨드 등록
```

저장소가 비공개라면 `git clone` 할 때 GitHub 개인 액세스 토큰(PAT)이나 VM의 SSH 키를 GitHub에 등록해서 사용하세요.

잘 되는지 먼저 직접 실행해 봐요. `✅ ... 로그인 완료`가 나오면 `Ctrl+C`로 끄세요.

```bash
npm start
```

## 5. 자동 실행 (systemd)

VM이 재부팅되거나 봇이 죽어도 자동으로 다시 켜지게 등록해요.

```bash
sudo cp deploy/a2-teacher.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now a2-teacher
systemctl status a2-teacher
```

사용자 이름이나 설치 경로가 `ubuntu`, `/home/ubuntu/a2-teacher`가 아니면 서비스 파일의 `User`, `WorkingDirectory`를 고친 뒤 복사하세요.

### 자주 쓰는 명령

| 하고 싶은 일 | 명령 |
| --- | --- |
| 실시간 로그 보기 | `journalctl -u a2-teacher -f` |
| 최근 로그 100줄 | `journalctl -u a2-teacher -n 100` |
| 재시작 | `sudo systemctl restart a2-teacher` |
| 중지 | `sudo systemctl stop a2-teacher` |

## 6. 업데이트

새 버전이 올라오면 VM에서 한 줄이면 돼요.

```bash
~/a2-teacher/deploy/update.sh
```

`git pull` → 패키지 설치 → 커맨드 재등록 → 봇 재시작 순서로 진행돼요.

## 7. 데이터와 백업

- 투표 데이터는 `~/a2-teacher/data/polls.json` 파일 하나에 저장돼요. 업데이트(`git pull`)해도 지워지지 않아요.
- 다른 위치에 두고 싶으면 `.env`에 `DATA_FILE=/home/ubuntu/a2-teacher-data/polls.json`처럼 지정하세요.
- 백업은 이 파일만 복사하면 돼요. 예를 들어 매일 새벽 4시에 7일치를 남기려면 `crontab -e`에 아래를 추가해요.

```cron
0 4 * * * mkdir -p ~/backups && cp ~/a2-teacher/data/polls.json ~/backups/polls-$(date +\%a).json
```

## 무료 VM 유의사항

- 오라클은 **유휴 상태가 오래 지속되는 Always Free 인스턴스를 회수**할 수 있다고 안내해요 (주로 A1 Shape, CPU·네트워크·메모리 사용률이 7일간 매우 낮을 때). 봇은 가벼워서 사용률이 낮게 나올 수 있으니, 걱정되면 계정을 **종량제(Pay As You Go)로 업그레이드**해 두세요. Always Free 범위 안에서 쓰면 요금은 나오지 않고, 회수 대상에서도 빠져요.
- 회수되더라도 위 백업 파일과 `.env`만 있으면 새 VM에서 4~5단계를 다시 하면 그대로 복구돼요.
