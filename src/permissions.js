import { PermissionFlagsBits } from 'discord.js';

/**
 * 운영진 판별: OFFICER_ROLE_IDS 중 하나를 가졌거나, 서버 관리 권한이 있으면 운영진.
 */
export function isOfficer(member, officerRoleIds) {
  if (!member) return false;
  const perms = member.permissions;
  if (perms && typeof perms !== 'string' && perms.has(PermissionFlagsBits.ManageGuild)) return true;
  const roles = member.roles;
  // 캐시된 GuildMember 면 roles.cache, API 원본 데이터면 roles 는 문자열 배열
  const roleIds = Array.isArray(roles) ? roles : [...(roles?.cache?.keys() ?? [])];
  return roleIds.some((id) => officerRoleIds.includes(id));
}
