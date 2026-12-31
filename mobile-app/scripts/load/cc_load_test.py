#!/usr/bin/env python3
"""Load test for the Control Center endpoints the mobile app calls.

Usage:
    python scripts/load/cc_load_test.py --base http://CC-HOST:8001 \
        --endpoint /api/v1/public/config --concurrency 200 --requests 2000

It prints p50/p95/p99 latency, the error rate and requests per second. No
third-party packages: the point is that the owner can run it on the same
modest machine the Control Center runs on.
"""
from __future__ import annotations

import argparse
import asyncio
import statistics
import time
import urllib.error
import urllib.request


async def one_request(url: str, timeout: float) -> tuple[float, int]:
    started = time.perf_counter()
    try:
        status = await asyncio.to_thread(_blocking_get, url, timeout)
    except (urllib.error.URLError, TimeoutError, OSError):
        status = 0
    return (time.perf_counter() - started) * 1000.0, status


def _blocking_get(url: str, timeout: float) -> int:
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as response:  # noqa: S310
        response.read()
        return int(response.status)


async def run(base: str, endpoint: str, concurrency: int, total: int, timeout: float) -> int:
    url = base.rstrip("/") + endpoint
    latencies: list[float] = []
    errors = 0
    lock = asyncio.Lock()

    async def worker(count: int) -> None:
        nonlocal errors
        for _ in range(count):
            latency, status = await one_request(url, timeout)
            async with lock:
                latencies.append(latency)
                if status != 200:
                    errors += 1

    per_worker = max(1, total // concurrency)
    started = time.perf_counter()
    await asyncio.gather(*(worker(per_worker) for _ in range(concurrency)))
    elapsed = time.perf_counter() - started

    if not latencies:
        print("no requests were made")
        return 1

    latencies.sort()
    p50 = statistics.median(latencies)

    def pct(p: float) -> float:
        return latencies[min(len(latencies) - 1, int(round((p / 100) * (len(latencies) - 1))))]

    print(f"url           {url}")
    print(f"requests      {len(latencies)} ({concurrency} concurrent)")
    print(f"elapsed       {elapsed:.2f}s  ({len(latencies) / elapsed:.0f} req/s)")
    print(f"p50           {p50:.1f} ms")
    print(f"p95           {pct(95):.1f} ms")
    print(f"p99           {pct(99):.1f} ms")
    print(f"errors        {errors} ({errors / len(latencies) * 100:.1f}%)")
    return 0 if errors == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description="Control Center load test")
    parser.add_argument("--base", required=True, help="Control Center base URL")
    parser.add_argument("--endpoint", default="/api/v1/public/config")
    parser.add_argument("--concurrency", type=int, default=200)
    parser.add_argument("--requests", type=int, default=1000)
    parser.add_argument("--timeout", type=float, default=10.0)
    args = parser.parse_args()
    return asyncio.run(run(args.base, args.endpoint, args.concurrency, args.requests, args.timeout))


if __name__ == "__main__":
    raise SystemExit(main())
