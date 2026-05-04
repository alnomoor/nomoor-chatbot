# ================================
#  Stage 1: Build frontend (Vite → dist/)
# ================================
FROM node:20-alpine AS builder

WORKDIR /app

# تثبيت كل الحزم (بما فيها dev) للبناء
COPY package.json package-lock.json ./
RUN npm ci

# نسخ المصدر وبناء الفرونت
COPY . .
RUN npm run build

# ================================
#  Stage 2: Runtime (Express + static dist/)
# ================================
FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# حزم الإنتاج فقط (express, cors, dotenv و react/react-dom للـ SSR-less serving)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# الكود المطلوب وقت التشغيل
COPY server ./server
COPY src ./src
COPY --from=builder /app/dist ./dist

# ملف البيانات يُكتب على volume خارجي (يُحدد بـ DATA_FILE env)
ENV DATA_FILE=/data/data.json
RUN mkdir -p /data

# مستخدم غير-جذر للأمان
RUN addgroup -S nomoor && adduser -S nomoor -G nomoor && \
    chown -R nomoor:nomoor /app /data
USER nomoor

EXPOSE 3001

# Healthcheck (Docker يتأكد إن السيرفر شغال — يستخدم node fetch المضمّن)
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:3001/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
