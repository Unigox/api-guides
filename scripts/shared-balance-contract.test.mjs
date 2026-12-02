import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const spec = readFileSync(new URL("../openapi/swagger.yaml", import.meta.url), "utf8");
const guide = readFileSync(new URL("../fiat-accounts.md", import.meta.url), "utf8");

for (const schema of ["WebhookTestRequest", "WebhookEventPayload"]) {
  test(`${schema} allows the shared account balance event`, () => {
    const start = spec.indexOf(`\n    ${schema}:\n`);
    assert.notEqual(start, -1);
    const block = spec.slice(start + 1).split(/\n    [\w-]+:\n/, 1)[0];
    const eventType = block.match(/\n        event_type:\n([\s\S]*?)(?=\n {0,8}\w|$)/)?.[1];
    const values = eventType?.match(/enum: \[([^\]]+)\]/)?.[1].split(",").map(value => value.trim());
    assert.ok(values?.includes("fiat_account.balance.changed"), "event_type must accept the live and sample event name");
  });
}

test("the shared account balance example is a complete JSON response fragment", () => {
  const section = guide.split("## When the customer also uses the account on UNIGOX\n")[1];
  const example = section.match(/```json\n([\s\S]*?)\n```/)[1];
  const { balances: [eur] } = JSON.parse(example);
  assert.equal(eur.currency, "EUR");
  assert.equal(Number(eur.spendable) + Number(eur.held) + Number(eur.reserved), Number(eur.available));
});
