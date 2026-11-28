
FROM node:22-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app


COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY . .


RUN mkdir -p logs && chown node:node logs
USER node



HEALTHCHECK --interval=30s --timeout=5s --start-period=120s --retries=3 \
	CMD find /tmp/megura-alive -mmin -2 | grep -q .


CMD ["node", "index.js"]
