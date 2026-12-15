FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; npm ci --no-audit --no-fund
COPY src ./src
COPY demo/notices.js ./demo/notices.js
COPY public ./public
COPY vite.config.js ./
COPY scripts/assets.mjs ./scripts/assets.mjs
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package*.json ./
COPY server ./server
COPY src/places.js ./src/places.js
RUN chmod -R a+rX server dist src package*.json && mkdir -p data/images && chown -R node:node data
USER node
EXPOSE 3000
CMD ["node","server/index.js"]
