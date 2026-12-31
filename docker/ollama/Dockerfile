FROM ollama/ollama:latest

ENV OLLAMA_HOST=0.0.0.0:11434 \
    OLLAMA_KEEP_ALIVE=5m

EXPOSE 11434

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD ollama list >/dev/null 2>&1 || exit 1

ENTRYPOINT ["ollama"]
CMD ["serve"]
