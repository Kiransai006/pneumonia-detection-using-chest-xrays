# Stage 1: build the React app. Node, npm and node_modules stay in this stage only.
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# React reads the API URL at build time, so it is passed in as a build argument
ARG REACT_APP_API_BASE_URL=http://localhost:5001
ENV REACT_APP_API_BASE_URL=$REACT_APP_API_BASE_URL
RUN npm run build

# Stage 2: serve the built static files with nginx. No Node.js, npm or dev tools ship.
FROM nginx:stable-alpine
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80
