export const DEFAULT_ORGANIZATION_ID = "default-authforest";

export function defaultOrganizationMembershipId(userId: string): string {
  return `default-${userId}`;
}

export function defaultOrganizationRoleId(roleId: string): string {
  return `default-${roleId}`;
}
