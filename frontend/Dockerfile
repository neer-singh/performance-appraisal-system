FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# password (v1 username + shared password sign-in), cloudflare (default, Cloudflare Access) or development (local user switcher)
ARG PAS_IDENTITY_MODE=cloudflare
ENV PAS_IDENTITY_MODE=$PAS_IDENTITY_MODE
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
# The base image already runs unprivileged; stated here so scanners can see it.
USER 101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
