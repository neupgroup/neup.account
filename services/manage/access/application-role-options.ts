export const APPLICATION_ACCESS_ROLE_OPTIONS = [
  'administrator', 'manager', 'developerAdministrator', 'developerManager', 'developer', 'analyst', 'reporter',
  'userAdministrator', 'userManager', 'userReporter', 'planAdministrator', 'planManager', 'planReporter',
  'financeAdministrator', 'financeManager', 'financeReporter', 'viewer',
].map((id) => ({ id, name: id, description: null }));
