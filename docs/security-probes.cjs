// Local-only security probes. No real Supabase client, network, accounts or secrets.
// Run from repository root: node docs/security-probes.cjs
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const crypto = require('node:crypto').webcrypto;
const ts = require('typescript');
const root = path.resolve(__dirname, '..');

function builder(table, respond) {
  const state = { table, operation: 'select', filters: {}, payload: undefined };
  const b = {};
  for (const method of ['select', 'insert', 'upsert', 'update', 'delete', 'eq', 'limit', 'single', 'maybeSingle']) {
    b[method] = (...args) => {
      if (['insert', 'upsert', 'update', 'delete'].includes(method)) {
        state.operation = method;
        state.payload = args[0];
      }
      if (method === 'eq') state.filters[args[0]] = args[1];
      return b;
    };
  }
  b.then = (resolve, reject) => Promise.resolve().then(() => respond(state)).then(resolve, reject);
  return b;
}

async function invoke(name, body, scenario = {}, authenticated = false) {
  let handler;
  const mutations = [];
  const auth = {
    getUser: async () => ({ data: { user: { id: 'caller' } }, error: null }),
    signInWithPassword: async () => ({ data: { session: { access_token: 'mock-only' } }, error: null }),
    admin: {
      listUsers: async () => ({ data: { users: scenario.users || [] }, error: null }),
      createUser: async () => { mutations.push('auth.create'); return { data: { user: { id: 'mock-created' } }, error: null }; },
      updateUserById: async () => { mutations.push('auth.password.update'); return { data: {}, error: null }; },
      deleteUser: async () => { mutations.push('auth.delete'); return { error: null }; },
    },
  };
  const client = {
    auth,
    from: table => builder(table, state => {
      if (state.operation !== 'select') mutations.push(`${state.table}.${state.operation}`);
      const custom = scenario.respond?.(state);
      if (custom !== undefined) return custom;
      if (state.table === 'schools') return { data: { id: 'school-a', name: 'Mock School', code: 'MOCK', school_level: 'high' }, error: null };
      return { data: null, error: null };
    }),
  };
  let source = fs.readFileSync(path.join(root, 'supabase/functions', name, 'index.ts'), 'utf8');
  source = source.replace(/^import .*createClient.*\r?\n/m, '');
  // Never use even the literal credential from the repository during this probe.
  source = source.replace(/const wkrohPass\s*=\s*[^\r\n]+/, "const wkrohPass = 'mock-credential-only'");
  const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const env = { SCHOOL_REGISTER_PASSWORD: 'mock-gate', SUPABASE_URL: 'https://invalid.example', SUPABASE_SERVICE_ROLE_KEY: 'mock-service', SUPABASE_ANON_KEY: 'mock-anon' };
  vm.runInNewContext(compiled, {
    Deno: { serve: fn => { handler = fn; }, env: { get: key => env[key] } },
    createClient: () => client,
    Request, Response, TextEncoder, Uint8Array, crypto,
    console: { log() {}, warn() {}, error() {} },
    exports: {},
    fetch: () => { throw new Error('Network is forbidden in security probes'); },
  }, { timeout: 5000 });
  const request = new Request('https://invalid.example/local-probe', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(authenticated ? { Authorization: 'Bearer mock-only' } : {}) }, body: JSON.stringify(body),
  });
  const response = await handler(request);
  return { status: response.status, mutations, body: await response.json() };
}

async function main() {
  const results = [];
  const record = (name, r, expectedStatus, expectedPasswordMutation) => {
    assert.equal(r.status, expectedStatus, name);
    assert.equal(r.mutations.includes('auth.password.update'), expectedPasswordMutation, name);
    results.push({ name, status: r.status, privilegedPasswordMutationReached: expectedPasswordMutation, mutationCount: r.mutations.length, reproduced: true });
  };
  record('bootstrap rejects absent gate and absent bypass action', await invoke('admin-bootstrap', {}), 401, false);
  for (const action of ['sync_admin', 'sync_wkroh']) {
    record(`bootstrap ${action} accepts no authorization and no gate`, await invoke('admin-bootstrap', { action }, {
      users: [{ id: 'mock-admin', email: 'wkrohisalwaysright@kashof.app' }],
    }), 200, true);
  }
  const registration = { username: 'mockprincipal', password: 'mock-password-only', school_name: 'Mock School', school_level: 'high' };
  const users = [{ id: 'existing', email: 'mockprincipal@kashof.app' }];
  record('school registration rejects ordinary existing role', await invoke('register-school', registration, {
    users, respond: s => s.table === 'user_roles' && s.operation === 'select' ? { data: { role: 'principal' }, error: null } : undefined,
  }), 409, false);
  record('school registration resets existing account when role query errors', await invoke('register-school', registration, {
    users, respond: s => s.table === 'user_roles' && s.operation === 'select' ? { data: null, error: { code: 'PGRST116', message: 'multiple rows' } } : undefined,
  }), 200, true);
  record('school registration special account bypasses existing role rejection', await invoke('register-school', { ...registration, username: 'wkrohisalwaysright' }, {
    users: [{ id: 'mock-admin', email: 'wkrohisalwaysright@kashof.app' }],
    respond: s => s.table === 'user_roles' && s.operation === 'select' ? { data: { role: 'admin' }, error: null } : undefined,
  }), 200, true);
  const resetScenario = position => ({ respond: s => {
    if (s.operation !== 'select') return undefined;
    if (s.table === 'user_roles') return { data: [{ role: 'teacher', school_id: 'school-a' }], error: null };
    if (s.table === 'profiles') return { data: { national_id: 'mock-nid' }, error: null };
    if (s.table === 'teachers') return { data: { position, is_approved: false, school_id: 'school-a' }, error: null };
    if (s.table === 'students') return { data: { id: 'student-a', user_id: 'student-user', school_id: 'school-a' }, error: null };
  } });
  const resetBody = { target_type: 'student', target_id: 'student-a', new_password: 'mock-password-only' };
  record('ordinary teacher rejected by Edge reset', await invoke('reset-user-password', resetBody, resetScenario('teacher'), true), 403, false);
  record('unapproved counselor accepted by Edge reset', await invoke('reset-user-password', resetBody, resetScenario('counselor'), true), 200, true);
  const login = { national_id: '1000000000', full_name: 'Mock Student' };
  const loginScenario = credentialError => ({ respond: s => {
    if (s.operation !== 'select') return undefined;
    if (s.table === 'students') return { data: [{ id: 'student-a', user_id: 'student-user', national_id: login.national_id, full_name: login.full_name, school_id: 'school-a' }], error: null };
    if (s.table === 'student_credentials') return credentialError
      ? { data: null, error: { code: 'MOCK_DB_ERROR' } }
      : { data: { password_hash: 'mock-existing-hash' }, error: null };
  } });
  const normalLogin = await invoke('student-login', login, loginScenario(false));
  assert.equal(normalLogin.body.requires_password, true);
  record('student with credential requires password', normalLogin, 200, false);
  const errorLogin = await invoke('student-login', login, loginScenario(true));
  assert.equal(errorLogin.body.session.access_token, 'mock-only');
  record('student credential lookup error falls back to name and returns session', errorLogin, 200, true);
  const output = { executedAt: new Date().toISOString(), scope: 'Local source execution with fully mocked Supabase; no network and no PostgreSQL execution', passed: results.length, results };
  fs.writeFileSync(path.join(__dirname, 'security-probes.json'), JSON.stringify(output, null, 2) + '\n');
  console.log(JSON.stringify(output, null, 2));
}
main().catch(() => { console.error('Security probe assertion failed; source may have changed. No secret values logged.'); process.exitCode = 1; });
