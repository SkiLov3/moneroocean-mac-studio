# Multi-stage Dockerfile for MoneroOcean Mac Studio Suite
FROM node:20-alpine AS dashboard-build

WORKDIR /app

# Copy server and static web assets
COPY server.js ./
COPY public/ ./public/
COPY config.json ./

# Expose Web Dashboard Port
EXPOSE 3000

CMD ["node", "server.js"]
