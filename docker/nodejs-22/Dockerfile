FROM node:22-alpine AS build

WORKDIR /app
COPY package*.json ./
COPY . .
RUN if [ -f package-lock.json ]; then npm ci; \
    elif [ -f package.json ]; then npm install --no-audit --no-fund; fi \
    && if node -e "const p=require('./package.json'); process.exit(p.scripts&&p.scripts.build?0:1)" 2>/dev/null; then npm run build; fi

FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY --chown=node:node package*.json ./
COPY --chown=node:node . .
RUN if [ -f package-lock.json ]; then npm ci --omit=dev && npm cache clean --force; \
    elif [ -f package.json ]; then npm install --omit=dev --no-audit --no-fund && npm cache clean --force; fi

# Copy built output only if the build stage produced /app/dist.
RUN mkdir -p /app/dist
COPY --chown=node:node --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]