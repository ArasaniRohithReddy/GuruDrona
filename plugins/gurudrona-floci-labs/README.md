# GuruDrona · Floci labs

Part of [GuruDrona](https://github.com/ArasaniRohithReddy/GuruDrona), a fork of
[LearnHarness](https://github.com/amosblomqvist/learnharness) by Amos Blomqvist (AGPL-3.0).
Labs by Arasani Rohith Reddy; Floci itself is by the Floci project (MIT,
<https://github.com/floci-io>). This plugin is AGPL-3.0.

Interactive AWS / Azure / GCP labs against **local Floci emulators** — free, no
account, no subscription, no surprise bill:

| Lab | Covers | Checker |
|---|---|---|
| `aws-s3` | bucket create/upload/list/delete | `aws` CLI vs `:4566` |
| `aws-sqs` | queue create/send/receive/delete | `aws` CLI vs `:4566` |
| `aws-dynamodb` | table create/put/get/delete | `aws` CLI vs `:4566` |
| `azure-blob` | container create/upload/list/delete | `az` CLI vs `:4577` (connection string) |
| `azure-queue` | queue create/put/get/delete | `az` CLI vs `:4577` |
| `azure-rg` | `floci az setup` + resource group lifecycle | `az` CLI (isolated config) |
| `gcp-storage` | bucket create/upload/list/delete | `gcloud` vs `:4588` |
| `gcp-pubsub` | topic/subscription/publish/pull/cleanup | manual (base64 payload) + CLI |
| `gcp-secret` | secret create/version/read/delete | `gcloud` vs `:4588` |

## Running Floci — with or without Docker

Floci has one container per cloud. GuruDrona supports every way to run it:

| Mode | AWS :4566 | Azure :4577 | GCP :4588 |
|---|---|---|---|
| **Docker / Podman Compose** | `floci/floci:latest` | `floci/floci-az:latest` | `floci/floci-gcp:latest` |
| **Native binary (no Docker)** | ✅ `floci-aws-*` (`scripts/floci.ps1 native` / `scripts/floci.sh native`, checksum-verified) | ❌ none published upstream yet | ❌ none published upstream yet |
| **Endpoint-only** | point Settings → AWS endpoint at any running Floci | same | same |

```bash
docker compose -f docker-compose.floci.yml up -d        # all three
docker compose -f docker-compose.floci.yml up -d floci   # just AWS
```

Without Docker and without a reachable endpoint, labs still teach: each lab
opens with **predict** prompts, and steps can be marked *practised (manual)* —
labelled honestly, never recorded as a verified pass. Verified steps
(`checked ✓`) run their checker (endpoint probe or allow-listed
`aws`/`az`/`gcloud` argv, no shell) against your configured endpoint, so make
sure lab CLIs point at Floci — the check runner injects
`AWS_ENDPOINT_URL`, `AZURE_STORAGE_CONNECTION_STRING` and the GCP
`*_EMULATOR_HOST` vars for you.

Also gives the teaching agents `gurudrona_floci_status` and
`gurudrona_floci_check` tools. **Never run lab commands against real cloud
endpoints** — check `gurudrona_floci_status` first.

## Development

```bash
npm run sdk        # generate .sdk types from the host checkout
npm install
npm run build      # -> dist/
npm test
npm run typecheck
```
