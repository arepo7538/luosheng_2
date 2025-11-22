FROM node:10-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install --only=production

COPY . .

ENV NODE_ENV=production
ENV PORT=3000
ENV CLIENT_ORIGIN=http://localhost:5173

EXPOSE 3000

CMD ["node", "src/index.js"]
