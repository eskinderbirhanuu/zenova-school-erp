FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# SECURITY (F-09): run as a non-root user. Only the data directory is writable by it
# (replaces the former world-writable chmod 777).
RUN groupadd -r zenova && useradd -r -g zenova -d /app -s /sbin/nologin zenova \
    && mkdir -p /app/data && chown -R zenova:zenova /app/data

USER zenova

EXPOSE 8000

CMD ["sh", "-c", "mkdir -p /app/data && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
