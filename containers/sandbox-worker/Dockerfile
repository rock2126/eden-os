# EdenOS Heavy Bounty Sandbox Image
# Aligned with @cloudflare/sandbox@next (1.0 preview line)
FROM cloudflare/sandbox:next

USER root

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    jq \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Pre-create clean workspace directory; live secrets are NEVER injected into container env
RUN mkdir -p /workspace/bounties
WORKDIR /workspace/bounties
