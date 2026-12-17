FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.json ./
COPY src ./src
RUN npm install -g tsx
EXPOSE 2222
CMD ["tsx", "src/server.ts"]
