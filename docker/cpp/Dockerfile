FROM alpine:3.21 AS build

RUN apk add --no-cache g++

WORKDIR /src
COPY main.cpp .
RUN g++ -O2 -Wall -Wextra -std=c++20 -o /out/server main.cpp

FROM alpine:3.21

WORKDIR /app
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

COPY --chown=appuser:appgroup --from=build /out/server ./server

USER appuser
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep -x server >/dev/null || exit 1

ENTRYPOINT ["./server"]
