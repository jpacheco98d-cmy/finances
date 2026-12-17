FROM node:22-slim

WORKDIR /app
COPY package.json index.html manifest.json sw.js server.js ./
COPY icons ./icons
COPY vendor ./vendor

ENV PORT=8080
EXPOSE 8080
CMD ["node", "server.js"]
