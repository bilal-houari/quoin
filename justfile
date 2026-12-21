# Quoin Development Justfile

default: build

[working-directory: 'web']
install-web:
    bun install --frozen-lockfile

[working-directory: 'web']
build-web: install-web
    bun run build

# Start the hot-reloading frontend; run `just dev` for the local API.
[working-directory: 'web']
frontend: install-web
    bun run dev

# Run the backend (builds if necessary)
run:
    cargo run -- server --port 3232

# Run the backend with watch mode (auto-reloads on Rust OR Frontend changes)
watch:
    cargo watch -w src -w web/dist -x 'run -- server --port 3232'

# Build everything (convenience)
build: build-web
    cargo build

# Build the production Docker image
docker-image port="3232":
    docker build -f Dockerfile.prod -t quoin --build-arg PORT={{port}} .

# Run the production image as a server (ephemeral, local-only by default)
docker-run:
    docker run -it --init --rm -p 3232:3232 quoin server --allow-external

# Run the production image as a CLI tool (mounts current dir to /data)
docker-cli *args:
    docker run -it --init --rm -v {{invocation_directory()}}:/data quoin {{args}}

# Full iterative flow: build web then run backend
dev: build-web run
