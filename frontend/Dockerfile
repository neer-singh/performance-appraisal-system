FROM node:22-alpine AS build
WORKDIR /app
ARG VITE_SSO_PROVIDER=keycloak
ARG VITE_ENTRA_TENANT_ID=
ARG VITE_OIDC_CLIENT_ID=appraisal-web
ARG VITE_OIDC_AUTHORITY=http://localhost:8080/realms/appraisal
ARG VITE_AUTH_MODE=dev
ENV VITE_SSO_PROVIDER=$VITE_SSO_PROVIDER
ENV VITE_ENTRA_TENANT_ID=$VITE_ENTRA_TENANT_ID
ENV VITE_OIDC_CLIENT_ID=$VITE_OIDC_CLIENT_ID
ENV VITE_OIDC_AUTHORITY=$VITE_OIDC_AUTHORITY
ENV VITE_AUTH_MODE=$VITE_AUTH_MODE
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
