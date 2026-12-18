# Etapa 1: compila o TypeScript
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Etapa 2: imagem final, só com o necessário para rodar
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY empresa.md cliente.json ./
# Configurações de outros clientes (uma pasta por cliente; escolha com ARQUIVO_CLIENTE e ARQUIVO_EMPRESA)
COPY clientes ./clientes
# Os protocolos e o consumo da IA ficam em /app/data (monte um Volume da Railway nesse caminho)
RUN mkdir -p /app/data
CMD ["node", "dist/index.js"]
