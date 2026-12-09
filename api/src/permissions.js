const rolePermissions = Object.freeze({
  superadmin: ['*'],
  noc_admin: [
    'companies:read',
    'clients:read',
    'clients:manage',
    'badgeowners:read',
    'badgeowners:create',
    'badgeowners:manage',
    'rooms:read',
    'room-access:manage'
  ],
  security: [
    'companies:read',
    'clients:read',
    'badgeowners:read',
    'rooms:read'
  ],
  client: ['badgeowners:read', 'badgeowners:create', 'rooms:read'],
  badgeowner: ['profile:read', 'profile:update']
});

export function hasPermission(role, permission) {
  const permissions = rolePermissions[role] ?? [];
  return permissions.includes('*') || permissions.includes(permission);
}
