// Shared config for the ZENOVA mobile API E2E suites.
// Every value can be overridden via env vars so CI can point the suite at a
// different backend or credentials without editing code.
const env = (k, d) => process.env[k] ?? d;

export const config = {
  baseUrl: env('E2E_BASE_URL', 'http://localhost:8000/api/v1'),
  password: env('E2E_PASSWORD', 'DryrunTest123!'),
  users: {
    parent: env('E2E_PARENT_EMAIL', 'roleparent@zenova.app'),
    student: env('E2E_STUDENT_EMAIL', 'rolestudent@zenova.app'),
    admin: env('E2E_ADMIN_EMAIL', 'roleadmin@zenova.app'),
    teacher: env('E2E_TEACHER_EMAIL', 'roleteacher@zenova.app'),
  },
};
