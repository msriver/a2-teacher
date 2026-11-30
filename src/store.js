// 아주 단순한 JSON 파일 저장소. 레기온 규모(수십~수백 명)에는 충분하다.
import fs from 'node:fs';
import path from 'node:path';

export class PollStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.polls = new Map();
    this.load();
  }

  load() {
    if (!fs.existsSync(this.filePath)) return;
    const data = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
    for (const poll of data.polls ?? []) this.polls.set(poll.id, poll);
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ polls: [...this.polls.values()] }, null, 2));
    fs.renameSync(tmp, this.filePath);
  }

  get(id) {
    return this.polls.get(id);
  }

  put(poll) {
    this.polls.set(poll.id, poll);
    this.save();
  }

  /** 마감 시각이 지났는데 아직 열려 있는 투표 */
  expired(now = Date.now()) {
    return [...this.polls.values()].filter((p) => !p.closed && p.deadline && p.deadline <= now);
  }

  /** 오래된 마감 투표 정리 (기본 60일) */
  prune(maxAgeMs = 60 * 24 * 60 * 60 * 1000, now = Date.now()) {
    let removed = 0;
    for (const [id, p] of this.polls) {
      if (p.closed && now - (p.closedAt ?? p.createdAt) > maxAgeMs) {
        this.polls.delete(id);
        removed++;
      }
    }
    if (removed) this.save();
    return removed;
  }
}
