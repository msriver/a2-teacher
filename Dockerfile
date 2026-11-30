FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV DATA_FILE=/app/data/polls.json
VOLUME ["/app/data"]
CMD ["node", "src/index.js"]
