# FROM node:22-alpine
# WORKDIR /opt/ts
# RUN npm install typescript @types/node
FROM node:22-alpine

WORKDIR /opt/ts
RUN npm install --no-audit --no-fund typescript@5 @types/node \
  && chmod -R a+rX /opt/ts