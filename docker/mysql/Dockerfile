FROM mysql:8.0

COPY --chown=mysql:mysql custom.cnf /etc/mysql/conf.d/custom.cnf
COPY --chown=mysql:mysql init.sql /docker-entrypoint-initdb.d/

USER mysql
EXPOSE 3306

HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 \
  CMD mysqladmin ping -h 127.0.0.1 --silent || exit 1
