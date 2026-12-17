# 웹 서버(Next.js)의 이미지. 빌드 맥락은 저장소의 뿌리다 (docker-compose.yml 참고).
#   docker build -f web/Dockerfile -t aidlc-dungeon-web .
#
# 빌드 순서: shared -> web. 결과물은 standalone이라 실행 이미지에 node_modules 전체를 담지 않는다.
# API 서버의 주소(API_ORIGIN)는 빌드에 굳지 않는다. 컨테이너가 뜰 때의 환경에서 읽는다.

FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN corepack enable
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY shared/package.json shared/
COPY engine/package.json engine/
COPY api/package.json api/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile --filter @aidlc-dungeon/web...

COPY shared shared
COPY web web
RUN pnpm exec tsc -b shared/tsconfig.build.json && pnpm --filter @aidlc-dungeon/web run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/web/.next/standalone ./
COPY --from=build --chown=node:node /app/web/.next/static ./web/.next/static
COPY --from=build --chown=node:node /app/web/forwarded-guard.mjs ./web/forwarded-guard.mjs
USER node
WORKDIR /app/web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
# 방문자가 꾸며 보낸 X-Forwarded-For를 버리는 보호 장치와 함께 띄운다 (WP-18)
CMD ["node", "--import", "./forwarded-guard.mjs", "server.js"]
