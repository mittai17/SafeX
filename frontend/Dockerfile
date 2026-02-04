# Build Stage
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
# Install dependencies (use ci for reproducible builds)
RUN npm ci
COPY . .
# Build Next.js application
RUN npm run build

# Production Runner Stage
FROM node:18-alpine AS runner
WORKDIR /app
ENV NODE_ENV production

# Create strict non-root user
RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Copy necessary artifacts
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

ENV PORT 3000
CMD ["node", "server.js"]
