# Starter for a Yarn workspace app on Railway.
# Build context is the repo root (do not set rootDirectory to apps/<app>
# when this app imports packages/*). Copy the workspace package.json lines
# for every package this app depends on before `yarn install`.
# The process must listen on 0.0.0.0:$PORT. Railway sets PORT.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/<app>/package.json apps/<app>/package.json
COPY packages/<pkg>/package.json packages/<pkg>/package.json
RUN yarn install --immutable

FROM node:24-bookworm-slim AS runner
WORKDIR /app
RUN corepack enable
ENV NODE_ENV=production
COPY --from=deps /app /app
COPY . .
RUN yarn workspace @<scope>/<app> build
EXPOSE 8080
USER node
CMD ["yarn", "workspace", "@<scope>/<app>", "start"]
