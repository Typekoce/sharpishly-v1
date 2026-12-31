FROM alpine:3.21

ENV CHECK_INTERVAL=30

RUN apk add --no-cache --virtual .runtime-deps procps curl \
    && addgroup -S monitor && adduser -S monitor -G monitor

WORKDIR /app
COPY --chown=monitor:monitor monitor.sh .
RUN chmod 0555 monitor.sh

USER monitor

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD pgrep -f monitor.sh >/dev/null || exit 1

ENTRYPOINT ["/bin/sh", "./monitor.sh"]
