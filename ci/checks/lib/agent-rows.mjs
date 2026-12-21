// The AGENT.md rows only the owner can fill, each still holding its `<…>` placeholder, backticked or not: the one reader
// `pnpm status` lists them from and MS1 fails them from (D-065, #791). No package dependencies, no process.exit.
export const unfilledRows = (md) => [...md.matchAll(/^\|\s*(Product name|Issue repo|GitHub project|Timezone|Domain invariants doc)[^|]*\|\s*`?</gm)].map((m) => m[1]);
