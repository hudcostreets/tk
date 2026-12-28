# tk's movie runner, the image a site's `MovieService` runs as Batch jobs: `tk-movie-render` built from this commit,
# Playwright's Chromium, ffmpeg, and `run.py`. Built from the repo root by `.github/workflows/movie-runner.yml`, which
# passes Playwright's version from `js/pnpm-lock.yaml`, so the browsers match `playwright-core`.
ARG PLAYWRIGHT

FROM node:22-bookworm-slim AS build
RUN npm install -g pnpm@10.18.1
WORKDIR /tk/js
COPY js/ ./
RUN pnpm install --frozen-lockfile \
 && pnpm exec tsc -b packages/tk-movie \
 && cd packages/tk-movie \
 && pnpm pack --pack-destination /out \
 && mv /out/tk-movie-*.tgz /out/tk-movie.tgz

FROM mcr.microsoft.com/playwright:v${PLAYWRIGHT}-noble
ARG PLAYWRIGHT
LABEL org.opencontainers.image.source=https://github.com/hudcostreets/tk
LABEL org.opencontainers.image.description="tk's movie runner: renders a page in movie mode with tk-movie-render, for a site's MovieService"
LABEL org.opencontainers.image.licenses=MIT
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg python3 python3-boto3 \
 && rm -rf /var/lib/apt/lists/*
COPY --from=build /out/tk-movie.tgz /tmp/tk-movie.tgz
RUN npm install -g /tmp/tk-movie.tgz playwright-core@${PLAYWRIGHT} \
 && rm /tmp/tk-movie.tgz \
 && tk-movie-render --help > /dev/null
WORKDIR /app
COPY movie/runner/run.py ./
ENV PYTHONUNBUFFERED=1
ENTRYPOINT ["python3", "run.py"]
