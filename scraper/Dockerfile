FROM mcr.microsoft.com/playwright:v1.50.0-noble

WORKDIR /app

COPY package.json ./
RUN npm install && npx playwright install chromium

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

EXPOSE 3333
CMD ["sh", "-c", "npx prisma db push --skip-generate && node server.js"]