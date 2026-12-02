FROM node:22.13.1-alpine3.21

ARG APP_VERSION=dev
ENV APP_VERSION=${APP_VERSION}
ENV DB_PATH=/data/app.db

WORKDIR /app

COPY --chown=node:node src ./src
COPY --chown=node:node migrations ./migrations

RUN mkdir -p /data && chown node:node /data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
