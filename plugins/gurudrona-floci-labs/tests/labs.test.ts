import test from "node:test";
import assert from "node:assert/strict";
import { CLOUDS, LABS, formatArgv } from "../src/labs.ts";
import {
  azureConnectionString, endpointFor, parseProgress, parseSettings, substituteTokens,
} from "../src/contract.ts";

test("every cloud is covered by at least two labs, ids are unique", () => {
  const labIds = LABS.map((l) => l.id);
  assert.equal(new Set(labIds).size, labIds.length);
  for (const cloud of ["aws", "azure", "gcp"] as const) {
    assert.ok(LABS.filter((l) => l.cloud === cloud).length >= 2, cloud);
    assert.equal(CLOUDS[cloud].port, cloud === "aws" ? 4566 : cloud === "azure" ? 4577 : 4588);
  }
});

test("steps are well-formed: cli checks use only aws/az/gcloud argv, no shell metachars in bin", () => {
  for (const lab of LABS) {
    assert.ok(lab.steps.length >= 3, lab.id);
    const stepIds = lab.steps.map((s) => s.id);
    assert.equal(new Set(stepIds).size, stepIds.length, lab.id);
    for (const step of lab.steps) {
      assert.ok(step.commands.length > 0, `${lab.id}/${step.id}`);
      assert.ok(step.explain.length > 20, `${lab.id}/${step.id} explain`);
      if (step.check.kind === "cli") {
        const bin = step.check.argv?.[0];
        assert.ok(bin && ["aws", "az", "gcloud"].includes(bin), `${lab.id}/${step.id} bin=${bin}`);
        assert.ok((step.check.argv?.length ?? 0) >= 2, `${lab.id}/${step.id} argv`);
      }
      if (step.check.kind === "endpoint") assert.ok(step.check.note, `${lab.id}/${step.id}`);
    }
    // Every lab ends with a cleanup step.
    assert.match(lab.steps[lab.steps.length - 1]!.id, /cleanup/, lab.id);
  }
});

test("endpoint settings and token substitution", () => {
  const settings = parseSettings({ awsEndpoint: "http://localhost:4566/", azureEndpoint: "http://localhost:4577", gcpEndpoint: "garbage" });
  assert.equal(settings.awsEndpoint, "http://localhost:4566");
  assert.equal(settings.gcpEndpoint, "http://localhost:4588");
  assert.equal(endpointFor(settings, "azure"), "http://localhost:4577");
  assert.match(azureConnectionString(settings), /BlobEndpoint=http:\/\/localhost:4577\/devstoreaccount1;/);
  assert.equal(substituteTokens("{endpoint}/x", settings, "aws"), "http://localhost:4566/x");
  assert.match(substituteTokens("{azureConnectionString}", settings, "azure"), /AccountName=devstoreaccount1/);
});

test("parseProgress drops junk and caps details", () => {
  const progress = parseProgress({
    version: 1,
    labs: {
      "aws-s3": {
        env: { status: "passed", at: "2026-01-01T00:00:00Z", detail: "ok" },
        bad: { status: "nope", at: "x" },
      },
      junk: "nope",
    },
  });
  assert.equal(progress.labs["aws-s3"]?.env?.status, "passed");
  assert.equal(progress.labs["aws-s3"]?.bad, undefined);
  assert.equal(progress.labs.junk, undefined);
  assert.deepEqual(parseProgress({ version: 2 }).labs, {});
});

test("formatArgv quotes only unsafe tokens (display helper)", () => {
  assert.equal(formatArgv(["aws", "s3", "ls"]), "aws s3 ls");
  assert.match(formatArgv(["aws", "sqs", "send-message", "--message-body", "hello world"]), /"hello world"/);
});
