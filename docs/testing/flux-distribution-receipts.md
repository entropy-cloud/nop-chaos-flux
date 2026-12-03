# Flux Distribution Receipts

Append-only record of actual manual distributions under the [release strategy](../architecture/release-strategy-decision.md#e-offline-upgrade-assessment-before-manual-distribution). Keep customer identities, credentials, raw application schemas and private evidence out of this ledger; use approved internal references where needed.

After a real distribution, append the UTC date, release owner, exact facade and private UI SHA-256 digests, both source revisions, approved report/lock digests, a summary of host contract and publication changes, approval evidence reference, and the complete rollback combination (including backend compatibility confirmation). Do not record synthesized pairs, CI smoke results or planned distributions as receipts.

## Receipts

No distributions recorded.
