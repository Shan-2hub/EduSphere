FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY prisma ./prisma
RUN npx prisma generate
COPY src ./src
RUN chmod +x src/entrypoint.sh
EXPOSE 4000
CMD ["sh", "src/entrypoint.sh"]
