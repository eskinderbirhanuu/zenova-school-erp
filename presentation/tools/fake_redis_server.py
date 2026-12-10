"""Temporary in-memory Redis (fakeredis TcpFakeServer) for local presentation capture.

The real stack normally runs Redis in Docker (backend-redis-1); with Docker Desktop
stopped this script provides a throwaway Redis-compatible listener on 127.0.0.1:6379
so the ZENOVA backend's fail-closed auth rate limits work during screenshot capture.

Run:  ./.venv312/Scripts/python.exe presentation/tools/fake_redis_server.py
Stop: kill the process, or close the terminal running it. Nothing is persisted.
"""
from fakeredis import TcpFakeServer

if __name__ == "__main__":
    server = TcpFakeServer(("127.0.0.1", 6379))
    print("fakeredis listening on 127.0.0.1:6379 (ephemeral, in-memory)")
    server.serve_forever()
