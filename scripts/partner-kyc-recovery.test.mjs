import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const spec = readFileSync(new URL('../openapi/swagger.yaml', import.meta.url), 'utf8');

test('all KYC webhook examples identify the partner customer by public user_id', () => {
  const section = spec.split('**Payload shape — `user.kyc.updated`**')[1].split('`kyc_status` values')[0];
  const events = [...section.matchAll(/```json\n([\s\S]*?)```/g)].map(match => JSON.parse(match[1]));
  assert.deepEqual(events.map(event => event.data.kyc_status), ['VERIFIED', 'REJECTED', 'UNDER_REVIEW']);
  for (const { data } of events) {
    assert.match(data.user_id, /^[0-9a-f-]{36}$/);
    assert.equal(data.user_uuid, undefined);
  }
  assert.deepEqual(events[1].data.document_roles, ['identity_document_back']);
  assert.equal(events[1].data.next_action, 'resubmit_documents');
});

test('Indian PAN example selects the supported image path', () => {
  const example = spec.split('              direct_data_india_pan:\n')[1].split('              direct_data_nin_bvn:\n')[0];
  assert.match(example, /country_code: IN\b/);
  assert.match(example, /id_type: PAN_CARD\b/);
  assert.doesNotMatch(example, /id_number:/);
  const schema = spec.split('    KYCSubmitDirectData:\n')[1].split('    KYCSubmitExternalToken:\n')[0];
  assert.match(schema, /id_type:[\s\S]*?enum: \[[^\]]*\bPAN_CARD\b/);
});
