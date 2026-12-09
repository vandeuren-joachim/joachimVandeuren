import { canAccessDashboardPage, getDashboardNavigation } from './dashboard-navigation';

describe('dashboard navigation', () => {
  it('only shows the profile workflow to badgeowners', () => {
    expect(getDashboardNavigation('badgeowner').map((item) => item.id)).toEqual([
      'overview',
      'profile'
    ]);
  });

  it('keeps administrative pages limited to authorized roles', () => {
    expect(canAccessDashboardPage('security', 'clients')).toBe(true);
    expect(canAccessDashboardPage('security', 'companies')).toBe(false);
    expect(canAccessDashboardPage('client', 'admin-accounts')).toBe(false);
    expect(canAccessDashboardPage('superadmin', 'companies')).toBe(true);
  });

  it('rejects unknown pages and missing roles', () => {
    expect(canAccessDashboardPage(undefined, 'overview')).toBe(false);
    expect(canAccessDashboardPage('badgeowner', 'not-a-page')).toBe(false);
  });
});
