# api 서버의 이미지. 빌드 맥락은 저장소의 뿌리다 (docker-compose.yml 참고).
#   docker build -f api/Dockerfile -t aidlc-dungeon-api .
#
# 빌드 순서: shared -> engine -> api. 실행할 때 마이그레이션을 적용한 뒤 서버를 띄운다.

FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
# better-sqlite3에 맞는 미리 빌드된 파일이 없을 때를 위한 도구
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY shared/package.json shared/
COPY engine/package.json engine/
COPY api/package.json api/
RUN pnpm install --frozen-lockfile

COPY shared shared
COPY engine engine
COPY api api
RUN pnpm prisma:generate && pnpm build

FROM node:24-bookworm-slim
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production \
    PORT=3000 \
    CONTENT_DIR=/app/content \
    DATABASE_URL=file:/app/api/data/app.db
COPY --from=build --chown=node:node /app /app
COPY --chown=node:node content content
RUN mkdir -p /app/api/data && chown node:node /app/api/data
USER node
WORKDIR /app/api
EXPOSE 3000
VOLUME ["/app/api/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# 마이그레이션을 적용하고 서버를 띄운다 (package.json의 start)
CMD ["pnpm", "start"]
