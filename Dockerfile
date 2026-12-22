# Step 1: build the website.
FROM node:24-slim AS web
WORKDIR /app/web
COPY web/package*.json ./
RUN npm ci
COPY web ./
COPY bugdrill ../bugdrill
COPY samples ../samples
RUN npm run build

# Step 2: the server. Node is left behind, so the final image is smaller.
FROM python:3.12-slim
WORKDIR /app
ENV PYTHONUNBUFFERED=1
COPY . .
RUN pip install --no-cache-dir -e .
COPY --from=web /app/web/dist ./web/dist
RUN useradd bugdrill
USER bugdrill
EXPOSE 8000
CMD ["sh", "-c", "exec python -m uvicorn bugdrill.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
