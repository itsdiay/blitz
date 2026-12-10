# API / worker image. Build context is the repository root (Yarn workspaces).
# Railway: dockerfilePath apps/<app>/Dockerfile, root directory /.
# Do not set the service root to apps/<app>. Workspace installs need the root.
#
# The Node image does not ship the Infisical CLI. Pin it from the release
# tarball. App secrets are not build args and are not ENV. start.sh injects
# them at process start.

FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

ARG INFISICAL_VERSION=0.45.14
RUN curl -fsSL -o /tmp/infisical.tar.gz \
    "https://github.com/Infisical/cli/releases/download/v${INFISICAL_VERSION}/cli_${INFISICAL_VERSION}_linux_amd64.tar.gz" \
  && tar -xzf /tmp/infisical.tar.gz -C /usr/local/bin infisical \
  && chmod +x /usr/local/bin/infisical \
  && rm /tmp/infisical.tar.gz

ENV INFISICAL_DISABLE_UPDATE_CHECK=true
ENV INFISICAL_DISABLE_MIGRATION_NOTICE=true

WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/<app>/package.json apps/<app>/package.json
COPY packages/<pkg>/package.json packages/<pkg>/package.json
RUN corepack enable \
  && yarn install --immutable

COPY . .
RUN yarn workspace @<scope>/<app> build \
  && chmod +x apps/<app>/start.sh apps/<app>/migrate.sh

ENV NODE_ENV=production
CMD ["./apps/<app>/start.sh"]
