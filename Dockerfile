# ==========================================
# STAGE 1: Build Vite 3D Chess Frontend
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY . .
RUN npm run build

# ==========================================
# STAGE 2: Node.js Fullstack Server (Static + REST + WebSocket + PostgreSQL)
# ==========================================
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=80

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev

COPY --from=builder /app/dist ./dist
COPY server ./server

EXPOSE 80
CMD ["node", "server/index.js"]
