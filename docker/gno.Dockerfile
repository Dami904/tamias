# gnodev and gnokey from the gno release Onyx runs, checksum-verified, plus the
# stdlibs and examples (GNOROOT) of the same tag. Used by docker-compose.yml.
FROM debian:bookworm-slim

ARG GNO_VERSION=v1.8.0
ARG TARGETARCH

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl git \
  && rm -rf /var/lib/apt/lists/*

RUN set -eu; \
  arch="${TARGETARCH:-amd64}"; \
  base="https://github.com/gnolang/gno/releases/download/${GNO_VERSION}"; \
  cd /usr/local/bin; \
  for b in gnodev gnokey; do curl -fsSLO "$base/${b}_linux_${arch}"; done; \
  curl -fsSL "$base/CHECKSUMS.txt" | grep -E " (gnodev|gnokey)_linux_${arch}$" | sha256sum -c -; \
  for b in gnodev gnokey; do mv "${b}_linux_${arch}" "$b"; chmod +x "$b"; done

RUN git clone --quiet --depth 1 --branch "$GNO_VERSION" --filter=blob:none --sparse \
    https://github.com/gnolang/gno.git /gno \
  && cd /gno && git sparse-checkout set examples gnovm \
  && rm -rf /gno/.git

ENV GNOROOT=/gno
WORKDIR /tmp
