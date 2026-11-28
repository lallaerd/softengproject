// Boolean tag query: AND, OR, NOT, parentheses, "quoted tags". Returns predicate(Set<lowercase tag>).
export class QueryError extends Error { constructor(m) { super(m); this.name = "QueryError"; } }

function tokenize(q) {
  if ((q.match(/"/g) || []).length % 2) throw new QueryError("Unmatched quote");
  const out = [];
  for (const m of q.matchAll(/"([^"]*)"|\(|\)|[^\s()"]+/g)) {
    if (m[1] !== undefined) out.push({ t: "tag", v: m[1].trim().toLowerCase() });
    else if (m[0] === "(") out.push({ t: "l" });
    else if (m[0] === ")") out.push({ t: "r" });
    else if (["AND", "OR", "NOT"].includes(m[0])) out.push({ t: "op", v: m[0] });
    else out.push({ t: "tag", v: m[0].toLowerCase() });
  }
  return out;
}

export function parseQuery(query) {
  if (typeof query !== "string") throw new QueryError("Query must be a string");
  if (!query.trim()) return () => true;
  const tk = tokenize(query);
  let pos = 0;
  const isOp = v => tk[pos]?.t === "op" && tk[pos].v === v;
  const or = () => { let a = and(); while (isOp("OR")) { pos++; const l = a, r = and(); a = s => l(s) || r(s); } return a; };
  const and = () => { let a = not(); while (isOp("AND")) { pos++; const l = a, r = not(); a = s => l(s) && r(s); } return a; };
  const not = () => { if (isOp("NOT")) { pos++; const i = not(); return s => !i(s); } return prim(); };
  const prim = () => {
    const x = tk[pos];
    if (!x) throw new QueryError("Unexpected end of query");
    if (x.t === "tag") { pos++; return s => s.has(x.v); }
    if (x.t === "l") {
      pos++; const i = or();
      if (tk[pos]?.t !== "r") throw new QueryError("Unmatched parenthesis");
      pos++; return i;
    }
    throw new QueryError("Unexpected token");
  };
  const p = or();
  if (pos < tk.length) throw new QueryError("Unexpected token");
  return p;
}
