FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ENV VITE_API_BASE_URL=/api/v1
# Public clinic details for the landing page (src/config/clinic.ts), passed
# in by compose from CLINIC_* in .env.production. Empty hides the block.
# Absolute site URL for link previews, canonical and structured data.
ARG VITE_SITE_URL=
# Management app on its own host (e.g. https://admin.gensmile.online); empty = same host.
ARG VITE_ADMIN_URL=
ARG VITE_CLINIC_NAME=
ARG VITE_CLINIC_TAGLINE=
ARG VITE_CLINIC_PHONE=
ARG VITE_CLINIC_ZALO=
ARG VITE_CLINIC_EMAIL=
ARG VITE_CLINIC_ADDRESS=
ARG VITE_CLINIC_MAP_URL=
ARG VITE_CLINIC_FACEBOOK_URL=
ARG VITE_CLINIC_HOURS=
ARG VITE_CLINIC_SUNDAY_HOURS=
RUN npm run build
FROM nginx:stable-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/ /etc/nginx/gensmile/
COPY docker-entrypoint.d/18-gensmile-site.sh /docker-entrypoint.d/18-gensmile-site.sh
RUN chmod 755 /docker-entrypoint.d/18-gensmile-site.sh
EXPOSE 80 443
