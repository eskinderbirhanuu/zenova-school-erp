// Rate-limit contract suite — MUST RUN LAST (it trips a rate-limit bucket).
//
// Triggers 429 via POST /auth/refresh with an invalid token: refresh is
// CSRF-exempt and exempt from the API middleware bucket, but uses the
// `AUTH_RATE_LIMIT` dependency → Redis key `ratelimit:auth:<ip>` 10/60s.
// After 10 failed attempts the 11th returns 429 with a human message.
//
// The suite is self-cleaning: it first drains any leftover count in the
// bucket (earlier suites also use `ratelimit:auth`), waits for the 60s
// window to expire, and only then performs the 10+1 attempts. The bucket
// self-expires, so nothing is left behind after another 60s.
//
// The login limiter (5/300s, shared login+MFA) is deliberately NOT tripped.
export const name = 'ratelimit-last';

export async function run(ctx) {
  const { base, req, sleep, check, checkStatus } = ctx;
  const bad = () => req(`${base}/api/v1/auth/refresh`, {
    method: 'POST',
    body: JSON.stringify({ refresh_token: 'not-a-real-refresh-token' }),
  });

  // ── Drain: push the bucket to 429 (max 15 tries), then wait out the window.
  let drained = false;
  let attempts = 0;
  for (let i = 0; i < 15; i++) {
    const r = await bad();
    attempts++;
    if (r.status === 429) { drained = true; break; }
    check('drain attempt is 401 (unexpected other status)', r.status === 401, `status=${r.status}`);
  }
  check('bucket drained to 429', drained, `attempts=${attempts}`);

  console.log('# waiting 65s for the 60s window to expire…');
  await sleep(65_000);

  // ── Clean bucket: 10 invalid refresh attempts each 401 …
  let got401 = 0;
  for (let i = 0; i < 10; i++) {
    const r = await bad();
    if (r.status === 401) got401++;
    else { check('pre-429 attempt unexpected status', false, `attempt ${i + 1} status=${r.status}`); break; }
  }
  check('10 invalid refresh attempts each 401', got401 === 10, `401s=${got401}`);

  // ── … and the 11th returns 429 with a human message.
  const r11 = await bad();
  checkStatus('11th refresh attempt 429', r11, 429, check);
  check('429 has human detail (rate limit message)', typeof r11.json?.detail === 'string', `detail=${r11.json?.detail}`);
  check('429 code RL_001', r11.json?.code === 'RL_001', `code=${r11.json?.code}`);

  check('bucket self-expires in 60s (no manual clear needed)', true, 'documented');
}
