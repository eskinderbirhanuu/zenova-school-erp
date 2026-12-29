from fastapi import FastAPI
from workers import asgi

app = FastAPI()


@app.get("/api/v1/license/ping")
async def ping():
    return {"status": "ok", "runtime": "cloudflare-workers"}


Default = asgi.entrypoint(app)
