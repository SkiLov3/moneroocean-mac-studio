# Dockerfile for MoneroOcean Mac Studio Dashboard
FROM node:20-alpine

WORKDIR /app

# Run as non-root user for security
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

# Copy server and static web assets
COPY server.js ./
COPY public/ ./public/
COPY config.json* ./

# Switch to non-root user
USER appuser

# Expose Web Dashboard Port
EXPOSE 3000

CMD ["node", "server.js"]
