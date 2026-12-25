FROM node:22-bookworm-slim AS frontend-build
RUN apt-get update -qq && apt-get install -y -qq openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --maxsockets=2 --fetch-retries=5
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update -qq && apt-get install -y -qq openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --maxsockets=2 --fetch-retries=5
COPY backend/ ./
RUN DATABASE_URL=postgresql://generate:generate@localhost:5432/generate npx prisma generate
COPY --from=frontend-build /build/dist ./frontend/dist
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && node app.js"]
