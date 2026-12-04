# The Tavern Shop (seller/), built from this repo. docker-compose.yml points it
# at the local chain and the seed step's shop address.
FROM node:22-slim

RUN npm install -g pnpm@11.21.0
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml biome.json ./
COPY client/package.json client/
COPY web/package.json web/
COPY seller/package.json seller/
COPY operator/package.json operator/
RUN pnpm install --frozen-lockfile --filter ./seller...

COPY seller seller
RUN cd seller && pnpm build

EXPOSE 8787
CMD ["sh", "-c", "set -a && . /keys/accounts.env && set +a && cd seller && SHOP_ADDRESS=$SHOP exec node dist/main.js"]
