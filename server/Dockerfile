# syntax=docker/dockerfile:1
# Build context is the REPO ROOT (npm workspaces):  docker build -f server/Dockerfile .

FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY mobile/package.json mobile/
# Only install the two workspaces the server needs; --ignore-scripts skips husky (no .git here).
RUN npm ci -w @hackrift/shared -w @hackrift/server --ignore-scripts
COPY shared shared
COPY server server
RUN npm run build -w @hackrift/shared && npm run build -w @hackrift/server
RUN npm prune --omit=dev -w @hackrift/shared -w @hackrift/server --ignore-scripts

FROM node:20-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/shared/package.json shared/package.json
COPY --from=build --chown=node:node /app/shared/dist shared/dist
COPY --from=build --chown=node:node /app/server/package.json server/package.json
COPY --from=build --chown=node:node /app/server/dist server/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server/dist/index.js"]
