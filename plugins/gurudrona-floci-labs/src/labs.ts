/**
 * GuruDrona Floci labs — pure data, imported by both the browser view and
 * the Node backend. No Node built-ins in this module.
 *
 * Floci (https://floci.io, MIT) emulates AWS :4566, Azure :4577, GCP :4588
 * locally with no account and no bill. How it runs is the learner's choice:
 *  - Docker/Podman: `docker compose -f docker-compose.floci.yml up -d`
 *  - Native binary: AWS ships floci-aws-* binaries (scripts/floci.ps1|sh);
 *    floci-az / floci-gcp publish Docker images only today.
 *  - Endpoint-only: point the settings at any running Floci (remote/CI/shared).
 * When no emulator is reachable, steps still teach via "predict" prompts and
 * honest manual marking — never a fake pass.
 */

export type CloudId = "aws" | "azure" | "gcp";

export interface CloudInfo {
  id: CloudId;
  label: string;
  port: number;
  defaultEndpoint: string;
  dockerImage: string;
  consolePath: string;
  nativeNote: string;
}

export const CLOUDS: Record<CloudId, CloudInfo> = {
  aws: {
    id: "aws",
    label: "AWS",
    port: 4566,
    defaultEndpoint: "http://localhost:4566",
    dockerImage: "floci/floci:latest",
    consolePath: "/_floci/ui",
    nativeNote: "Native binary available: floci-aws-windows-amd64.exe / floci-aws-linux-* / floci-aws-darwin-* (scripts/floci.ps1|sh native).",
  },
  azure: {
    id: "azure",
    label: "Azure",
    port: 4577,
    defaultEndpoint: "http://localhost:4577",
    dockerImage: "floci/floci-az:latest",
    consolePath: "/_floci/ui",
    nativeNote: "No native binary published upstream yet — use Docker/Podman, or point the endpoint setting at any running floci-az.",
  },
  gcp: {
    id: "gcp",
    label: "GCP",
    port: 4588,
    defaultEndpoint: "http://localhost:4588",
    dockerImage: "floci/floci-gcp:latest",
    consolePath: "/_floci/ui",
    nativeNote: "No native binary published upstream yet — use Docker/Podman, or point the endpoint setting at any running floci-gcp.",
  },
};

export const CLOUD_IDS = Object.keys(CLOUDS) as CloudId[];

export interface StepCheck {
  kind: "cli" | "endpoint" | "manual";
  /** Argument vector (no shell). Tokens: {endpoint}, {azureConnectionString}. */
  argv?: string[];
  env?: Record<string, string>;
  expectIncludes?: string;
  expectExcludes?: string;
  note?: string;
}

export interface LabStep {
  id: string;
  title: string;
  explain: string;
  commands: string[];
  check: StepCheck;
  predict?: { question: string; hint: string };
}

export interface Lab {
  id: string;
  cloud: CloudId;
  title: string;
  goal: string;
  estMinutes: number;
  steps: LabStep[];
}

const AZURE_CONN_DISPLAY = "DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=Eby8vdM02xNOcqFlqUwJPLlmEtlCDXJ1OUzFT50uSRZ6IFsuFq2UVErCz4I6tq/K1SZFPTOtr/KBHBeksoGMGw==;BlobEndpoint=http://127.0.0.1:4577/devstoreaccount1;QueueEndpoint=http://127.0.0.1:4577/devstoreaccount1-queue;TableEndpoint=http://127.0.0.1:4577/devstoreaccount1-table;";

const AWS_ENV_LINES = [
  "export AWS_ENDPOINT_URL=http://localhost:4566 AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1",
  "# PowerShell: $env:AWS_ENDPOINT_URL=\"http://localhost:4566\"; $env:AWS_ACCESS_KEY_ID=\"test\"; $env:AWS_SECRET_ACCESS_KEY=\"test\"; $env:AWS_DEFAULT_REGION=\"us-east-1\"",
];

const GCP_ENV_LINES = [
  "export STORAGE_EMULATOR_HOST=http://localhost:4588 PUBSUB_EMULATOR_HOST=localhost:4588 SECRET_MANAGER_EMULATOR_HOST=localhost:4588 GOOGLE_CLOUD_PROJECT=floci-local",
  "# PowerShell: $env:STORAGE_EMULATOR_HOST=\"http://localhost:4588\"; $env:PUBSUB_EMULATOR_HOST=\"localhost:4588\"; $env:SECRET_MANAGER_EMULATOR_HOST=\"localhost:4588\"; $env:GOOGLE_CLOUD_PROJECT=\"floci-local\"",
];

export const LABS: Lab[] = [
  {
    id: "aws-s3",
    cloud: "aws",
    title: "AWS · S3 bucket lifecycle",
    goal: "Create a bucket, upload an object, list it, and delete the bucket — against local Floci, with any credentials.",
    estMinutes: 5,
    steps: [
      {
        id: "env",
        title: "Point the AWS CLI at Floci",
        explain: "Floci speaks the real AWS wire protocol on `http://localhost:4566`. The CLI only needs the endpoint plus any non-empty credentials. Start Floci first (Docker Compose, the native binary via `scripts/floci.ps1 native`, or any running endpoint), then run these, then `aws s3 ls` should answer instead of touching real AWS.",
        commands: [...AWS_ENV_LINES, "aws s3 ls"],
        check: { kind: "cli", argv: ["aws", "s3", "ls"], note: "Exit 0 (empty list is fine on first run)." },
        predict: { question: "Why does `aws s3 ls` work here with fake credentials `test`/`test`?", hint: "Floci does not validate credentials by default — it emulates the API locally, so no account or bill exists." },
      },
      {
        id: "create",
        title: "Create the bucket",
        explain: "`mb` = make bucket. Bucket names are global inside the emulator, just like real S3.",
        commands: ["aws s3 mb s3://gurudrona-lab"],
        check: { kind: "cli", argv: ["aws", "s3", "ls"], expectIncludes: "gurudrona-lab" },
      },
      {
        id: "upload",
        title: "Upload an object",
        explain: "`s3 cp` up/downloads between local disk and a bucket. The checker lists the bucket, so the object must really be there.",
        commands: [
          "echo \"hello gurudrona\" > hello.txt   # PowerShell: Set-Content hello.txt \"hello gurudrona\"",
          "aws s3 cp hello.txt s3://gurudrona-lab/hello.txt",
        ],
        check: { kind: "cli", argv: ["aws", "s3", "ls", "s3://gurudrona-lab"], expectIncludes: "hello.txt" },
      },
      {
        id: "cleanup",
        title: "Delete the bucket (cleanup)",
        explain: "`rb` removes a bucket; `--force` also deletes its objects. Always clean up lab resources — here it is free, in real AWS it matters.",
        commands: ["aws s3 rb s3://gurudrona-lab --force"],
        check: { kind: "cli", argv: ["aws", "s3", "ls"], expectExcludes: "gurudrona-lab" },
      },
    ],
  },
  {
    id: "aws-sqs",
    cloud: "aws",
    title: "AWS · SQS queue send/receive",
    goal: "Create a queue, send a message, receive it, and delete the queue. Feel visibility and at-least-once delivery locally.",
    estMinutes: 5,
    steps: [
      {
        id: "create",
        title: "Create the queue",
        explain: "Queues are addressed by URL: `{endpoint}/{account-id}/{queue-name}`. Floci's default account is `000000000000`, so the URL below is predictable.",
        commands: [...AWS_ENV_LINES, "aws sqs create-queue --queue-name gurudrona-queue"],
        check: { kind: "cli", argv: ["aws", "sqs", "list-queues"], expectIncludes: "gurudrona-queue" },
        predict: { question: "What two things identify an SQS queue in API calls — name alone, or something else?", hint: "Its QueueUrl (endpoint + account id + name). Name alone is not an address." },
      },
      {
        id: "send-receive",
        title: "Send, then receive",
        explain: "Send a message, then receive it. Received messages become invisible for a visibility timeout, then reappear if not deleted — that is the at-least-once model.",
        commands: [
          "aws sqs send-message --queue-url http://localhost:4566/000000000000/gurudrona-queue --message-body \"hello gurudrona\"",
          "aws sqs receive-message --queue-url http://localhost:4566/000000000000/gurudrona-queue --wait-time-seconds 5",
        ],
        check: { kind: "cli", argv: ["aws", "sqs", "receive-message", "--queue-url", "{endpoint}/000000000000/gurudrona-queue", "--wait-time-seconds", "5"], expectIncludes: "hello gurudrona", note: "If the earlier manual receive already consumed it, send again, then check." },
      },
      {
        id: "cleanup",
        title: "Delete the queue",
        explain: "Cleanup step: delete the queue so the lab is repeatable.",
        commands: ["aws sqs delete-queue --queue-url http://localhost:4566/000000000000/gurudrona-queue"],
        check: { kind: "cli", argv: ["aws", "sqs", "list-queues"], expectExcludes: "gurudrona-queue" },
      },
    ],
  },
  {
    id: "aws-dynamodb",
    cloud: "aws",
    title: "AWS · DynamoDB table put/get",
    goal: "Create a PAY_PER_REQUEST table with a string partition key, put an item, read it back, delete the table.",
    estMinutes: 5,
    steps: [
      {
        id: "create",
        title: "Create the table",
        explain: "DynamoDB needs a key schema up front: `pk` (HASH) is the partition key. `PAY_PER_REQUEST` means no capacity planning — fine for learning.",
        commands: [
          ...AWS_ENV_LINES,
          "aws dynamodb create-table --table-name gurudrona-users --attribute-definitions AttributeName=pk,AttributeType=S --key-schema AttributeName=pk,KeyType=HASH --billing-mode PAY_PER_REQUEST",
        ],
        check: { kind: "cli", argv: ["aws", "dynamodb", "list-tables"], expectIncludes: "gurudrona-users" },
        predict: { question: "In DynamoDB, what makes two items land on different partitions?", hint: "The hash of the partition-key value. The key schema decides data placement before any item exists." },
      },
      {
        id: "put-get",
        title: "Put an item and read it back",
        explain: "`put-item` writes a whole item; `get-item` needs the full primary key. The checker reads `user-1` and looks for our greeting attribute.",
        commands: [
          "aws dynamodb put-item --table-name gurudrona-users --item '{\"pk\":{\"S\":\"user-1\"},\"greeting\":{\"S\":\"hello gurudrona\"}}'",
          "aws dynamodb get-item --table-name gurudrona-users --key '{\"pk\":{\"S\":\"user-1\"}}'",
        ],
        check: { kind: "cli", argv: ["aws", "dynamodb", "get-item", "--table-name", "gurudrona-users", "--key", "{\"pk\":{\"S\":\"user-1\"}}"], expectIncludes: "hello gurudrona" },
      },
      {
        id: "cleanup",
        title: "Delete the table",
        explain: "Cleanup: delete the table. In real AWS, deletion is async; Floci answers quickly.",
        commands: ["aws dynamodb delete-table --table-name gurudrona-users"],
        check: { kind: "cli", argv: ["aws", "dynamodb", "list-tables"], expectExcludes: "gurudrona-users" },
      },
    ],
  },
  {
    id: "azure-blob",
    cloud: "azure",
    title: "Azure · Blob container + upload",
    goal: "Create a storage container, upload a blob, list it, delete the container — via the Azurite-compatible connection string.",
    estMinutes: 5,
    steps: [
      {
        id: "env",
        title: "Set the connection string",
        explain: "floci-az accepts the standard development storage connection string on `http://127.0.0.1:4577` (note `127.0.0.1`, not `localhost` — the .NET SDK takes the account name from the path only for IP hosts). Any account key works; credentials are not validated.",
        commands: [
          `export AZURE_STORAGE_CONNECTION_STRING="${AZURE_CONN_DISPLAY}"`,
          "# PowerShell: $env:AZURE_STORAGE_CONNECTION_STRING=\"<same value>\"",
        ],
        check: { kind: "endpoint", note: "Floci Azure answers on :4577." },
        predict: { question: "Why 127.0.0.1 instead of localhost in these endpoints?", hint: "Azure SDKs use path-style routing (/{account}/…). With `localhost:4577` some SDKs mistake the host for the account name." },
      },
      {
        id: "create",
        title: "Create the container",
        explain: "A container is the blob equivalent of a bucket. `--connection-string` makes every command self-contained.",
        commands: [`az storage container create --name gurudrona-lab --connection-string "${AZURE_CONN_DISPLAY}"`],
        check: { kind: "cli", argv: ["az", "storage", "container", "list", "--connection-string", "{azureConnectionString}"], expectIncludes: "gurudrona-lab" },
      },
      {
        id: "upload",
        title: "Upload a blob",
        explain: "Upload a local file as `hello.txt`, then list. The checker lists the container and expects the blob name.",
        commands: [
          "echo \"hello gurudrona\" > hello.txt   # PowerShell: Set-Content hello.txt \"hello gurudrona\"",
          `az storage blob upload --container-name gurudrona-lab --name hello.txt --file hello.txt --connection-string "${AZURE_CONN_DISPLAY}"`,
        ],
        check: { kind: "cli", argv: ["az", "storage", "blob", "list", "--container-name", "gurudrona-lab", "--connection-string", "{azureConnectionString}"], expectIncludes: "hello.txt" },
      },
      {
        id: "cleanup",
        title: "Delete the container",
        explain: "Cleanup: delete the container and its blobs.",
        commands: [`az storage container delete --name gurudrona-lab --connection-string "${AZURE_CONN_DISPLAY}"`],
        check: { kind: "cli", argv: ["az", "storage", "container", "list", "--connection-string", "{azureConnectionString}"], expectExcludes: "gurudrona-lab" },
      },
    ],
  },
  {
    id: "azure-queue",
    cloud: "azure",
    title: "Azure · Queue Storage messages",
    goal: "Create a queue, put a message, get it back, delete the queue — the Azure cousin of SQS.",
    estMinutes: 5,
    steps: [
      {
        id: "create",
        title: "Create the queue",
        explain: "Queue Storage queues live under `/{account}-queue` on the same :4577 port. Reuse the connection string from the Blob lab.",
        commands: [
          `export AZURE_STORAGE_CONNECTION_STRING="${AZURE_CONN_DISPLAY}"`,
          `az storage queue create --name gurudrona-queue --connection-string "${AZURE_CONN_DISPLAY}"`,
        ],
        check: { kind: "cli", argv: ["az", "storage", "queue", "list", "--connection-string", "{azureConnectionString}"], expectIncludes: "gurudrona-queue" },
        predict: { question: "SQS vs Azure Queue: what does `get` do to a message that `put` does not?", hint: "Receiving hides the message for a visibility timeout; it reappears unless deleted. Both systems are at-least-once." },
      },
      {
        id: "send-receive",
        title: "Put a message, then get it",
        explain: "`message put` enqueues; `message get` dequeues (and hides) the next message. The checker expects our greeting in the output — if you already got it manually, put it again first.",
        commands: [
          `az storage message put --queue-name gurudrona-queue --content "hello gurudrona" --connection-string "${AZURE_CONN_DISPLAY}"`,
          `az storage message get --queue-name gurudrona-queue --connection-string "${AZURE_CONN_DISPLAY}"`,
        ],
        check: { kind: "cli", argv: ["az", "storage", "message", "get", "--queue-name", "gurudrona-queue", "--connection-string", "{azureConnectionString}"], expectIncludes: "hello gurudrona" },
      },
      {
        id: "cleanup",
        title: "Delete the queue",
        explain: "Cleanup: delete the queue so the message storage is gone and the lab is repeatable from scratch.",
        commands: [`az storage queue delete --name gurudrona-queue --connection-string "${AZURE_CONN_DISPLAY}"`],
        check: { kind: "cli", argv: ["az", "storage", "queue", "list", "--connection-string", "{azureConnectionString}"], expectExcludes: "gurudrona-queue" },
      },
    ],
  },
  {
    id: "azure-rg",
    cloud: "azure",
    title: "Azure · Resource group via floci az setup",
    goal: "Use `floci az setup` to point the real `az` CLI (cloud registration + dev login) at floci-az, then create/list/delete a resource group.",
    estMinutes: 8,
    steps: [
      {
        id: "setup",
        title: "Start floci-az and run `floci az setup`",
        explain: "Control-plane commands (`az group …`) go to real Azure unless `az` is told otherwise. `floci az setup` does it in one step: fetches the emulator cert, registers a cloud pointing at `https://localhost:4577`, and logs in with the dev identity — into an isolated config under `~/.floci/az/floci-az/` (your real `~/.azure` is untouched). Start the emulator first (Docker Compose service `floci-az`, or `floci az start` if you installed floci-cli).",
        commands: ["floci az start        # or: docker compose -f docker-compose.floci.yml up -d floci-az", "floci az setup", "eval $(floci az env)   # PowerShell: Invoke-Expression (floci az env --shell powershell)"],
        check: { kind: "endpoint", note: "Floci Azure answers on :4577 (setup also needs the floci CLI, see the environment card)." },
        predict: { question: "Why does `az group create` need setup at all, when storage commands did not?", hint: "Storage commands carry a connection string naming the endpoint. Control-plane commands have no endpoint argument — they follow the active az cloud + login." },
      },
      {
        id: "create",
        title: "Create the resource group",
        explain: "A resource group is Azure's deployment boundary (lifecycle + RBAC scope). Create `gurudrona-rg` in westeurope; the checker looks through the isolated floci az config.",
        commands: ["az group create -n gurudrona-rg -l westeurope"],
        check: { kind: "cli", argv: ["az", "group", "list"], env: { AZURE_CONFIG_DIR: "~/.floci/az/floci-az/azure-config" }, expectIncludes: "gurudrona-rg" },
      },
      {
        id: "cleanup",
        title: "Delete the resource group",
        explain: "Cleanup: delete the group (`--no-wait` returns immediately; deletion proceeds locally).",
        commands: ["az group delete -n gurudrona-rg --yes --no-wait"],
        check: { kind: "cli", argv: ["az", "group", "list"], env: { AZURE_CONFIG_DIR: "~/.floci/az/floci-az/azure-config" }, expectExcludes: "gurudrona-rg" },
      },
    ],
  },
  {
    id: "gcp-storage",
    cloud: "gcp",
    title: "GCP · Cloud Storage bucket + object",
    goal: "Create a GCS bucket, upload an object, list it, delete the bucket — with the emulator host env vars gcloud/SDKs already understand.",
    estMinutes: 5,
    steps: [
      {
        id: "env",
        title: "Point gcloud at floci-gcp",
        explain: "GCP clients check `*_EMULATOR_HOST` variables and skip real credentials when they are set. Project `floci-local` is the emulator's default. Start floci-gcp (Docker Compose service `floci-gcp`), export the vars, and `gcloud storage buckets list` answers locally.",
        commands: [...GCP_ENV_LINES, "gcloud storage buckets list"],
        check: { kind: "cli", argv: ["gcloud", "storage", "buckets", "list"], note: "Exit 0 (empty list is fine on first run)." },
        predict: { question: "Which env var tells the Storage client to use the emulator, and what happens to auth when it is set?", hint: "`STORAGE_EMULATOR_HOST` — clients skip credential checks against an emulator host." },
      },
      {
        id: "create",
        title: "Create the bucket",
        explain: "`gs://` URLs mirror the real GCS CLI; the emulator is a drop-in at :4588.",
        commands: ["gcloud storage buckets create gs://gurudrona-lab"],
        check: { kind: "cli", argv: ["gcloud", "storage", "buckets", "list"], expectIncludes: "gurudrona-lab" },
      },
      {
        id: "upload",
        title: "Upload an object",
        explain: "Upload `hello.txt`, then list the bucket. The checker expects the object name in the listing.",
        commands: [
          "echo \"hello gurudrona\" > hello.txt   # PowerShell: Set-Content hello.txt \"hello gurudrona\"",
          "gcloud storage cp hello.txt gs://gurudrona-lab/hello.txt",
        ],
        check: { kind: "cli", argv: ["gcloud", "storage", "ls", "gs://gurudrona-lab"], expectIncludes: "hello.txt" },
      },
      {
        id: "cleanup",
        title: "Delete the bucket (cleanup)",
        explain: "Cleanup: recursively delete the bucket and its objects.",
        commands: ["gcloud storage rm --recursive gs://gurudrona-lab"],
        check: { kind: "cli", argv: ["gcloud", "storage", "buckets", "list"], expectExcludes: "gurudrona-lab" },
      },
    ],
  },
  {
    id: "gcp-pubsub",
    cloud: "gcp",
    title: "GCP · Pub/Sub topic publish/pull",
    goal: "Create a topic + subscription, publish a message, pull it (base64!), and clean up. Pub/Sub's pull model is the GCP cousin of SQS.",
    estMinutes: 6,
    steps: [
      {
        id: "create",
        title: "Create topic and subscription",
        explain: "Pub/Sub is fan-out: publishers write to a **topic**, each **subscription** gets its own copy stream. Create both; the checker lists topics.",
        commands: [
          ...GCP_ENV_LINES,
          "gcloud pubsub topics create gurudrona-topic",
          "gcloud pubsub subscriptions create gurudrona-sub --topic=gurudrona-topic",
        ],
        check: { kind: "cli", argv: ["gcloud", "pubsub", "topics", "list"], expectIncludes: "gurudrona-topic" },
        predict: { question: "Two subscriptions on one topic: does a message go to one of them, or both?", hint: "Both — each subscription is an independent copy. (Competing consumers split work within one subscription.)" },
      },
      {
        id: "publish-pull",
        title: "Publish, then pull",
        explain: "Publish `hello gurudrona`, then pull from the subscription with `--auto-ack`. **Watch the output: `data:` is base64** (`aGVsbG8gZ3VydWRyb25h`) — that is why this step is marked manually: decode it yourself (`echo aGVsbG8gZ3VydWRyb25h | base64 -d`) and confirm it says hello.",
        commands: [
          "gcloud pubsub topics publish gurudrona-topic --message=\"hello gurudrona\"",
          "gcloud pubsub subscriptions pull gurudrona-sub --auto-ack",
        ],
        check: { kind: "manual", note: "Mark practised after you decode the base64 payload and see \"hello gurudrona\"." },
      },
      {
        id: "cleanup",
        title: "Delete subscription and topic",
        explain: "Cleanup: delete the subscription first, then the topic.",
        commands: [
          "gcloud pubsub subscriptions delete gurudrona-sub",
          "gcloud pubsub topics delete gurudrona-topic",
        ],
        check: { kind: "cli", argv: ["gcloud", "pubsub", "topics", "list"], expectExcludes: "gurudrona-topic" },
      },
    ],
  },
  {
    id: "gcp-secret",
    cloud: "gcp",
    title: "GCP · Secret Manager round-trip",
    goal: "Create a secret, add a version from stdin, read `latest` back, delete it — secrets without a GCP project.",
    estMinutes: 5,
    steps: [
      {
        id: "create",
        title: "Create the secret",
        explain: "A Secret Manager secret is a versioned container; payloads live in versions. Automatic replication is the simple learning choice.",
        commands: [...GCP_ENV_LINES, "gcloud secrets create gurudrona-secret --replication-policy=automatic"],
        check: { kind: "cli", argv: ["gcloud", "secrets", "list"], expectIncludes: "gurudrona-secret" },
        predict: { question: "Why version secrets at all, instead of one mutable value?", hint: "Rotation + rollback: `latest` can move to a new version while old versions stay auditable/disablable." },
      },
      {
        id: "add-access",
        title: "Add a version and read it back",
        explain: "Pipe the payload on stdin (`--data-file=-`) so the secret never lands in shell history or a file. The checker reads `latest` and expects the exact value.",
        commands: [
          "printf %s \"s3cr3t-lab-value\" | gcloud secrets versions add gurudrona-secret --data-file=-",
          "gcloud secrets versions access latest --secret=gurudrona-secret",
        ],
        check: { kind: "cli", argv: ["gcloud", "secrets", "versions", "access", "latest", "--secret=gurudrona-secret"], expectIncludes: "s3cr3t-lab-value" },
      },
      {
        id: "cleanup",
        title: "Delete the secret",
        explain: "Cleanup: delete the secret (all versions).",
        commands: ["gcloud secrets delete gurudrona-secret"],
        check: { kind: "cli", argv: ["gcloud", "secrets", "list"], expectExcludes: "gurudrona-secret" },
      },
    ],
  },
];

export function findLab(labId: string): Lab | undefined {
  return LABS.find((lab) => lab.id === labId);
}

export function findStep(labId: string, stepId: string): LabStep | undefined {
  return findLab(labId)?.steps.find((step) => step.id === stepId);
}

/** Quote one argv token for display purposes only (never executed). */
export function quoteArg(arg: string): string {
  if (/^[A-Za-z0-9_@%+=:,./~{}-]+$/.test(arg)) return arg;
  return `"${arg.replace(/"/g, '\\"')}"`;
}

export function formatArgv(argv: string[]): string {
  return argv.map(quoteArg).join(" ");
}
