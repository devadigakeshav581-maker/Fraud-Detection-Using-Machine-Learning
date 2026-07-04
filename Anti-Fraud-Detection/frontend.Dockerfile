# Stage 1: Build the Vite frontend
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: Serve the frontend with Nginx
FROM nginx:alpine
# Vite usually builds to the 'dist' folder
COPY --from=build /app/dist /usr/share/nginx/html
COPY --from=build /app/static/dist /usr/share/nginx/html/static/dist
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]