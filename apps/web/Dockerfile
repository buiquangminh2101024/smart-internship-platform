# AD-35 (Phase 14): image cho apps/web (Next.js, `next start`).
# Build từ gốc repo:
#   docker build -f apps/web/Dockerfile \
#     --build-arg NEXT_PUBLIC_API_URL=https://minhbq.internhub.top/api \
#     --build-arg NEXT_PUBLIC_GOOGLE_CLIENT_ID=... -t sip-web .
# NEXT_PUBLIC_* được inline lúc build: đổi tên miền thì phải build lại image này.

FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared-types/package.json packages/shared-types/
RUN npm ci --workspace=apps/web --no-audit --no-fund \
  && mkdir -p apps/web/node_modules

COPY tsconfig.base.json tsconfig.json ./
# Web import @sip/shared-types thẳng từ src qua `paths` trong tsconfig.
COPY packages/shared-types packages/shared-types
COPY apps/web apps/web

ARG NEXT_PUBLIC_API_URL=http://localhost/api
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=
# Turbopack chỉ inline NEXT_PUBLIC_* từ file .env nằm trong apps/web (xem scripts/sync-env.mjs);
# .env gốc không có trong image nên sync-env bỏ qua, file dưới đây là nguồn duy nhất.
RUN printf 'NEXT_PUBLIC_API_URL=%s\nNEXT_PUBLIC_GOOGLE_CLIENT_ID=%s\n' \
    "$NEXT_PUBLIC_API_URL" "$NEXT_PUBLIC_GOOGLE_CLIENT_ID" > apps/web/.env.local \
  && NEXT_TELEMETRY_DISABLED=1 npm run build --workspace=apps/web

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/apps/web apps/web
USER node
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["node", "../../node_modules/next/dist/bin/next", "start", "-p", "3000"]
