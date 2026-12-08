# AD-35 (Phase 14): image cho apps/server (Express + Socket.IO + cron + worker thread).
# Build từ gốc repo:  docker build -f apps/server/Dockerfile -t sip-server .
# Debian slim, không Alpine: Prisma engine và onnxruntime (@huggingface/transformers) cần glibc.

FROM node:24-bookworm-slim AS build
# Prisma engine cần OpenSSL để tự nhận đúng bản thư viện.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# npm ci cần package.json của mọi workspace để khớp package-lock.json.
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared-types/package.json packages/shared-types/
RUN npm ci --workspace=apps/server --workspace=packages/shared-types --no-audit --no-fund \
  && mkdir -p apps/server/node_modules

COPY tsconfig.base.json tsconfig.json ./
COPY packages/shared-types packages/shared-types
COPY apps/server apps/server
RUN npm run build --workspace=packages/shared-types \
  && npm run db:generate --workspace=apps/server \
  && npm run build --workspace=apps/server

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app

# Giữ cả devDependencies (prisma CLI): để chạy `prisma migrate status/deploy` ngay trong
# container trên EC2 (bước 3, bước 8). Đổi lại image to hơn, chấp nhận được cho demo.
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared-types/package.json packages/shared-types/
COPY --from=build /app/packages/shared-types/dist packages/shared-types/dist
COPY --from=build /app/apps/server/package.json apps/server/
COPY --from=build /app/apps/server/node_modules apps/server/node_modules
COPY --from=build /app/apps/server/dist apps/server/dist
COPY --from=build /app/apps/server/prisma apps/server/prisma
# Tài liệu FAQ của chatbot, đọc theo __dirname (dist/modules/support-chat → ../../../content).
COPY --from=build /app/apps/server/content apps/server/content

# Thư mục cache model embedding / traineddata Tesseract (gắn volume trong compose).
RUN mkdir -p /cache/models /cache/tesseract && chown -R node:node /cache
USER node
WORKDIR /app/apps/server
EXPOSE 4000
CMD ["node", "dist/main.js"]
