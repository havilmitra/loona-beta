FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-fund --no-audit
COPY . .
RUN npm run web

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/web-dist ./web-dist
COPY *.mjs package.json ./
ENV NODE_ENV=production LOONA_DATA=/data LOONA_LIVE_AI=qwen235 LOONA_BETA=1 LOONA_BETA_MANUAL_MAIL=1 LOONA_PREMIUM_TEST=0
CMD ["node","server.mjs"]
