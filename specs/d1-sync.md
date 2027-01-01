# `tk-d1`: make a D1 table (or part of one) hold given rows, writing only what differs

**Status:** built 2027-01-01 (`js/packages/tk-d1`), tested on Node's SQLite 3.55. Not yet measured on a real D1 (see "Open").

## Context

D1 bills rows written, $1 per million past 50M a month, and every index a write touches adds a row. Three HCCS-related projects have each built a way to write only what changed:

| | crashes `api/scripts/d1-diff.py` | odo `scripts/hub_mirror.py` | pyrmts `D1RowGroupIndex.put` (`specs/d1-rg-index-diff-put.md`) |
|---|---|---|---|
| Org | HCCS | OA (`Open-Athena/transcripts`) | RAC |
| Language | Python | Python | TS (in a Worker) and Python |
| Prior state | the previous `.db` file | a local SQLite mirror of the D1, with a hash per row | D1 itself, inside the write batch |
| Match rows by | natural key columns (the tables have no declared key) | stable keys | the index's keys |
| Writes for a changed row | delete + insert (2) | upsert | `ON CONFLICT … DO UPDATE … WHERE` a column differs (1) |
| Deletes | keys in prior, not in current | from the diff | ranges specific to its schema |

Ryan (2027-01-01): "In general I want inc-updates to D1s". Where a factored version lives is open; more independent implementations give more to compare when factoring. This is a fourth, general one, built so the other three could use it.

Prior art checked: `sqldiff` (crashes rejected it: it keys on rowid or a declared primary key, and replaces whole tables on a schema change); smugglr (a Rust CLI keyed on primary keys that reads every row of both sides; 2 stars). Neither fits a Worker that wants a minimal write inside its own batch.

## Design

A sync covers a **scope**: rows of one table whose scope columns equal given values (e.g. one file's row groups), or the whole table. It takes the rows the scope should hold and returns SQL statements that, run in one batch:

1. **Upsert** each chunk of rows, passed as one JSON parameter through `json_each`: `INSERT … SELECT … FROM json_each(?) WHERE true ON CONFLICT (scope, key) DO UPDATE SET … WHERE` any column `IS NOT` the new value. New rows are inserted, changed rows updated once, identical rows not written. Needs a UNIQUE index (or primary key) on the scope and key columns.
2. **Delete** rows in the scope whose key isn't among the rows. Rows are sorted by key in SQLite's order, so each chunk owns a key range, and its delete compares only against its own keys (`NOT IN` a `json_each` of them). A last statement deletes stored rows with a NULL key column, since the given rows may not have NULL keys.

Replaying a sync writes nothing. The prior state is what D1 holds at that moment, so there's no mirror to keep in step and no race with a concurrent sync of the same scope (a batch is a transaction).

When a scope is too big to send whole each time (crashes' 7.1M-row tables), the caller diffs against a prior state it keeps (a snapshot or mirror) and sends only the difference: `diffRows` computes it, and `deltaStatements` writes it through the same guarded upsert (so a stale prior never causes a needless write) plus deletes by key.

An **estimate** runs the same predicates as `SELECT count(*)`s: inserts, updates and deletes, without writing. That's the dry run for a backfill.

### API

```ts
syncStatements(t: SyncTable, rows: Row[], opts?): Statement[]
deltaStatements(t: SyncTable, delta: { upserts: Row[]; deletes: Row[] }, opts?): Statement[]
estimateStatements(t: SyncTable, rows: Row[], opts?): Statement[]   // each returns one { inserts, updates, deletes } row
diffRows(t: SyncTable, prior: Row[], desired: Row[]): { upserts: Row[]; deletes: Row[] }
runBatch(db: D1Like, stmts: Statement[]): Promise<{ written: number; perStatement: number[] }>
```

`SyncTable` is `{ table, key, cols, scope? }`. A `Row` is `[...key, ...cols]`. Values: null, number, bigint, string, boolean (stored as 1/0), `Uint8Array` (sent as hex, stored through `unhex`).

### Limits and assumptions

- Key columns use the default BINARY collation, and values come in the column's own type: text `'5'` and integer `5` are different values to `IS NOT`. The upsert compares after the column's type conversion and the estimate before it, so with a value in another type the estimate counts a change the sync doesn't write.
- A chunk's JSON is at most `maxChunkBytes` (default 500 kB; D1 allows 2 MB per value). A single row larger than that gets a chunk of its own.
- One batch is one transaction. Past D1's per-batch limits, a caller splits the statements into several batches and loses atomicity across them.

## As built

- **Numbers:** JavaScript prints an integral double past 2^53 as an integer (`-76825466132366690`), which SQLite's JSON reads as that exact INTEGER, not the double it came from (`…688`). Against a value a binding wrote: in a REAL column the upsert still compares equal (the column converts it) but the estimate counted a change; in an INTEGER, NUMERIC or untyped column the sync wrote once, storing the integer, which a query bound with the same JS number then doesn't find. Such values now go in exponent form (`v.toExponential()`), which SQLite reads as the same double: estimate 0, written 0 and found, in all four column types (`test/sync.test.ts`). pyrmts prints them as integers on purpose, consistently in what it stores and queries with, which works while nothing else writes or queries those columns. 400,000 random doubles (random magnitudes and random bit patterns, subnormals included) read back equal.
- **NULL keys:** their delete is its own statement. Folded into the first chunk's delete, the `OR … IS NULL` kept SQLite from using the key range, so that delete read the whole scope.
- **Query plans** (`EXPLAIN QUERY PLAN`): the upsert scans the chunk's JSON and checks conflicts through the unique index; each delete searches the index by scope and key range; the estimate's update count looks stored rows up by key (`CROSS JOIN`, so SQLite doesn't loop over the scope and re-scan the JSON per row). The deletes' `NOT IN` builds a temporary list (`LIST SUBQUERY`, with a Bloom filter): the open question below.

## Open: what D1 counts

D1's docs say an index adds a written row when a write includes the indexed column. Not documented, and to be measured on a real D1 before relying on the numbers:
- whether an `ON CONFLICT DO UPDATE` whose `WHERE` is false counts as a write (SQLite's `changes()` says no; pyrmts' prototype measured 0 on SQLite, not D1);
- whether the temporary index SQLite builds for `NOT IN (SELECT … FROM json_each(?))` counts (a forum report saw temporary tables counted as rows written);
- whether an `UPDATE` that sets an indexed column to the same value writes the index row.

ctbk's first measured re-fill in prod (pyrmts' version) answers the first. The others need a scratch D1, with Ryan's OK.

## Acceptance

Tests on Node's SQLite (`node:sqlite`), counting rows written with `total_changes()`, for n stored rows:

| sync | rows written |
|---|---|
| first, into an empty scope | n |
| identical | 0 |
| k rows changed | k |
| m rows added | m |
| last m rows gone | m |
| replayed | 0 |

After each, the scope holds exactly the given rows and other scopes are untouched. Also: chunks small enough to force many statements give the same results, including keys whose SQLite order differs from JS's default string order; floats, bigints, NULLs and blobs round-trip without spurious updates; the estimate equals what the sync then writes; a stale prior in `deltaStatements` still writes only real changes; duplicate or NULL keys throw.
