// Shared check + result tracking for contract suites.
// Each suite calls `check()`; the runner aggregates and prints a summary.
export const results = [];

export function check(name, cond, detail = '') {
  const pass = !!cond;
  results.push({ name, pass, detail: String(detail).slice(0, 300) });
  console.log(`${pass ? 'PASS' : 'FAIL'} - ${name}${detail ? ` :: ${detail}` : ''}`);
  return pass;
}

export function snapshot() {
  const copy = [...results];
  results.length = 0;
  return copy;
}

// Assert a response's status code matches; on mismatch, records the error body
// (sanitized — never includes auth headers or cookies).
export function checkStatus(name, res, expected, suite) {
  const exp = Array.isArray(expected) ? expected : [expected];
  const ok = exp.includes(res.status);
  suite(name, ok, `got ${res.status} want ${exp.join('|')} body=${JSON.stringify(res.json).slice(0, 180)}`);
  return ok;
}

// Assert a shape validator returns no problems.
export function checkShape(name, body, validator, suite) {
  const problems = validator(body);
  suite(name, problems.length === 0, problems.join('; ').slice(0, 300));
  return problems.length === 0;
}

// Assert the response is 200 AND its shape matches.
export function check200Shape(name, res, validator, suite) {
  const stOk = checkStatus(name, res, 200, suite);
  if (!stOk) return false;
  return checkShape(`${name} [shape]`, res.json, validator, suite);
}
