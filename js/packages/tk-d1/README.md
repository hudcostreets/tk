# `tk-d1`

Make a [D1] table, or part of one, hold exactly the rows you give it, writing only the rows that differ. D1 bills rows written ($1 per million past 50M a month, and each index a write touches adds a row), so re-running a fill should cost what changed, not the whole fill again. No dependencies.

```ts
import { estimate, sync } from 'tk-d1'

// CREATE TABLE rgs (file TEXT NOT NULL, rg INTEGER NOT NULL, start INTEGER, n INTEGER, stats TEXT, UNIQUE (file, rg))
const table = { table: 'rgs', key: ['rg'], cols: ['start', 'n', 'stats'], scope: { file: 'tiles/x.pqt' } }
const rows = groups.map(g => [g.rg, g.start, g.n, JSON.stringify(g.stats)])

await estimate(env.DB, table, rows)            // { inserts: 0, updates: 2, deletes: 0 }, without writing
const { written } = await sync(env.DB, table, rows)  // 2
```

- **A scope** is the rows whose `scope` columns equal the given values (one file's row groups, one user's settings), or the whole table without one. Rows outside it are never read for comparison or deleted.
- **A row** is `[...key, ...cols]`. New rows are inserted, rows that differ are updated once, identical rows aren't written, and rows in the scope whose key isn't given are deleted. Columns not in `cols` keep their values (or defaults on insert).
- **One batch**, so one transaction: readers never see half a sync, and two syncs of one scope end in one of the two states. Replaying a sync writes nothing.
- **The comparison runs in SQL**, against what the table holds at that moment. Rows go as JSON parameters read through `json_each`, so any number of rows is a few statements. There's no copy of the table to keep in step.

Requirements: a UNIQUE index (or primary key) on exactly the scope and key columns, which the upsert's `ON CONFLICT` uses; key columns with the default BINARY collation; and values in each column's own type (text `'5'` and integer `5` differ). The sync compares after a column's type conversion and the estimate before it, so a value in another type makes the estimate count a change the sync doesn't write.

## When the scope is too big to send whole

`sync` sends every row each time. For a table of millions of rows where a few change, keep the prior state yourself (the last snapshot, or a mirror) and send only the difference:

```ts
import { deltaStatements, diffRows, runBatch } from 'tk-d1'

const delta = diffRows(table, prior, desired)  // { upserts, deletes }
await runBatch(env.DB, deltaStatements(table, delta))
```

The upserts go through the same guarded upsert, so a prior state that's out of date costs no extra writes, only a larger request.

## Values

`null`, numbers, `bigint`s (within 64 bits), strings, booleans (stored as 1 and 0) and `Uint8Array`s (BLOBs, sent as hex). Numbers go as JSON, which SQLite parses to the same double: checked on 400,000 random doubles with SQLite 3.55. An integral double past 2^53 goes in exponent form (`1.152921504606847e+18`): SQLite would read JavaScript's integer form as a different INTEGER, which an INTEGER or untyped column then stores, and a query bound with the same number doesn't find.

## Lower level

- `syncStatements(table, rows, { maxChunkBytes })` returns the statements without running them: per chunk an upsert and a delete, then a delete of rows with a NULL key column. Rows are sorted by key the way SQLite sorts them, so each chunk's delete covers its own key range and checks only its own keys. A chunk holds at most `maxChunkBytes` of JSON (default 500,000; D1 allows 2 MB per value).
- `estimateStatements` returns the same predicates as counts.
- `runBatch(db, statements)` runs statements in one batch and returns `{ written, perStatement }`, from D1's `meta.rows_written` (which counts index writes) or `changes` where that's absent.
- `compareValues(a, b)` is SQLite's order.

Each statement finds its rows through the unique index (checked with `EXPLAIN QUERY PLAN`). A delete's `NOT IN` puts its chunk's keys in a temporary list.

## Not yet measured on D1

The row counts in the tests come from SQLite's `total_changes()`. D1 may count more:
- an `ON CONFLICT DO UPDATE` whose `WHERE` is false (SQLite counts 0);
- the temporary list behind a delete's `NOT IN` (a forum report saw temporary tables counted as rows written);
- an index entry when a column is set to its current value.

Check `written` on a real D1 before relying on the numbers.

[D1]: https://developers.cloudflare.com/d1/
