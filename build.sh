#!/bin/sh
# Rebuilds assets/app.min.js from src/. The site itself has no build step: Vercel serves the repo as-is.
# Usage: ./build.sh          one-off build
#        ./build.sh --watch  rebuild on change while editing
cd "$(dirname "$0")" && npx --yes esbuild src/main.js --bundle --minify --format=esm --target=es2020 \
  --alias:three=./src/vendor/three.module.js --legal-comments=linked --outfile=assets/app.min.js "$@"
