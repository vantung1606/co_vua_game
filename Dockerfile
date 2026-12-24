# ==========================================
# STAGE 1: Build Vite 3D Chess App
# ==========================================
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci || npm install

COPY . .
RUN npm run build

# ==========================================
# STAGE 2: Production Nginx Static Server
# ==========================================
FROM nginx:alpine

RUN rm -rf /usr/share/nginx/html/*
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf.template /etc/nginx/templates/default.conf.template

# Railway injects $PORT dynamically; default to 80 locally
ENV PORT=80
EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
