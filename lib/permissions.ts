// Точечные права поверх фиксированных ролей (OWNER/ADMIN/AGENT) — не полноценный
// конструктор произвольных групп как в amoCRM (это отдельная, гораздо более
// крупная система), а лёгкий флаг isTeamLead ("РОП") на пользователе, дающий
// отдельные права без создания новой роли. Централизовано здесь, чтобы точки
// проверки было легко расширять по мере появления новых правил.
type PermissionUser = { role: string; isTeamLead: boolean }

export function canManageTemplates(user: PermissionUser): boolean {
  return user.role === 'OWNER' || user.role === 'ADMIN' || user.isTeamLead
}

export function canDeleteDeals(user: PermissionUser): boolean {
  return user.role === 'OWNER' || user.role === 'ADMIN'
}

export function canManageSchedules(user: PermissionUser): boolean {
  return user.role === 'OWNER' || user.role === 'ADMIN'
}

export function canViewBilling(user: PermissionUser): boolean {
  return user.role === 'OWNER' || user.role === 'ADMIN'
}
