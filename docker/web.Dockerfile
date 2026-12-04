# The web app, built at start-up against the local chain (docker-compose.yml):
# its RPC, demo job and demo addresses come from the seed step's web.env.
FROM node:22-slim

RUN npm install -g pnpm@11.21.0
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml biome.json ./
COPY client/package.json client/
COPY web/package.json web/
COPY seller/package.json seller/
COPY operator/package.json operator/
RUN pnpm install --frozen-lockfile --filter ./web...

COPY client client
COPY web web

EXPOSE 4173
CMD ["sh", "-c", "set -a && . /keys/web.env && set +a && pnpm --filter ./web exec vite build && exec pnpm --filter ./web exec vite preview --host 0.0.0.0 --port 4173 --strictPort"]
