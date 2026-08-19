export enum UserRole {
  SUPER_ADMIN = 'superadmin',
  TENANT_OWNER = 'tenant_owner',
  TENANT_ADMIN = 'tenant_admin',
  STAFF = 'staff',
  CUSTOMER = 'customer',
}

// Higher index = more permissions
export const ROLE_HIERARCHY: UserRole[] = [
  UserRole.CUSTOMER,
  UserRole.STAFF,
  UserRole.TENANT_ADMIN,
  UserRole.TENANT_OWNER,
  UserRole.SUPER_ADMIN,
];

export const hasMinimumRole = (userRole: UserRole, minimumRole: UserRole): boolean => {
  return ROLE_HIERARCHY.indexOf(userRole) >= ROLE_HIERARCHY.indexOf(minimumRole);
};
