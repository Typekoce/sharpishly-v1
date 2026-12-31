FROM php:8.4-fpm-alpine

ENV PHP_OPCACHE_VALIDATE_TIMESTAMPS=0

WORKDIR /var/www/html

COPY --chown=www-data:www-data . .

USER www-data
EXPOSE 9000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=3 \
  CMD SCRIPT_NAME=/ping SCRIPT_FILENAME=/ping REQUEST_METHOD=GET cgi-fcgi -bind -connect 127.0.0.1:9000 || exit 1

CMD ["php-fpm"]
