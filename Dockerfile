# syntax=docker/dockerfile:1
FROM debian:trixie-slim AS build-base
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates g++ cmake make pkg-config libdrogon-dev libjsoncpp-dev \
    libpq-dev libcurl4-openssl-dev libssl-dev libcatch2-dev uuid-dev libsqlite3-dev zlib1g-dev \
    default-libmysqlclient-dev libhiredis-dev libbrotli-dev libyaml-cpp-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src

FROM build-base AS backend-build
COPY backend backend
RUN cmake -S backend -B build -DCMAKE_BUILD_TYPE=Release \
    && cmake --build build -j2 && ctest --test-dir build --output-on-failure

FROM node:24-bookworm-slim AS frontend-build
WORKDIR /src/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend ./
RUN npm run build

FROM debian:trixie-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates tzdata libdrogon1t64 libpq5 libcurl4t64 \
    && rm -rf /var/lib/apt/lists/* && useradd --system --uid 10001 --user-group --create-home staffstudio
WORKDIR /app
COPY --from=backend-build /src/build/staff-server /app/staff-server
COPY --from=frontend-build /src/frontend/dist /app/public
COPY --chown=staffstudio:staffstudio backend/migrations /app/migrations
ENV PORT=9000 APP_ENV=production APP_TIMEZONE=Australia/Adelaide \
    STATIC_DIR=/app/public MIGRATIONS_DIR=/app/migrations
USER staffstudio
EXPOSE 9000
CMD ["/app/staff-server"]
