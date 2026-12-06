const rules = [["inference","Modus Ponens","B","A→B","A"],["inference","Modus Tollens","¬A","A→B","¬B"],["inference","Hypothetical Syllogism","A→C","A→B","B→C"],["inference","Disjunctive Syllogism","B","A∨B","¬A"],["inference","Disjunctive Syllogism","A","A∨B","¬B"],["inference","Constructive Dilemma","B∨D","(A→B)∧(C→D)","A∨C"],["inference","Destructive Dilemma","¬A∨¬C","(A→B)∧(C→D)","¬B∨¬D"],["inference","Simplification","A","A∧B"],["inference","Simplification","B","A∧B"],["inference","Conjunction","A∧B","A","B"],["inference","Addition","A∨B","A"],["inference","Addition","B∨A","A"],["replace","De Morgan","¬(A∨B)","¬A∧¬B"],["replace","De Morgan","¬(A∧B)","¬A∨¬B"],["replace","Commutation","A∨B","B∨A"],["replace","Commutation","A∧B","B∧A"],["replace","Association","(A∨B)∨C","A∨(B∨C)"],["replace","Association","(A∧B)∧C","A∧(B∧C)"],["replace","Distribution","A∧(B∨C)","(A∧B)∨(A∧C)"],["replace","Distribution","A∨(B∧C)","(A∨B)∧(A∨C)"],["replace","Double Negation","A","¬¬A"],["replace","Transposition","A→B","¬B→¬A"],["replace","Material Implication","A→B","¬A∨B"],["replace","Material Equivalence","A↔B","(A→B)∧(B→A)"],["replace","Material Equivalence","A↔B","(A∧B)∨(¬A∧¬B)"],["replace","Exportation","(A∧B)→C","A→(B→C)"],["replace","Tautology","A","A∨A"],["replace","Tautology","A","A∧A"]].map(([kind, name, a, ...b]) => kind === "replace"
  ? [[name, [parse(a)], parse(b[0]), true], [name, [parse(b[0])], parse(a), true]]
  : [[name, b.map(parse), parse(a), false]]).flat();

function parse(raw) {
  if (raw.length > 240) throw Error("Formula exceeds 240 characters.");
  const s = raw.replaceAll("<->", "↔").replaceAll("->", "→").replace(/[!~]/g, "¬").replaceAll("&", "∧").replaceAll("|", "∨");
  let i = 0;
  const precedence = {"↔": 1, "→": 2, "∨": 3, "∧": 4};
  const skip = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  function expression(min) {
    skip();
    let result;
    if (s[i] === "¬") { i++; result = node("¬", expression(5)); }
    else if (s[i] === "(") {
      i++;
      result = expression(1);
      skip();
      if (s[i++] !== ")") throw Error("Expected a closing parenthesis.");
    } else {
      const variable = s.slice(i).match(/^\p{L}[\p{L}\p{N}]*/u)?.[0];
      if (!variable) throw Error("Expected a variable at position " + (i + 1) + ".");
      i += variable.length;
      result = node(variable);
    }
    skip();
    while ((precedence[s[i]] ?? 0) >= min) {
      const op = s[i++];
      result = node(op, result, expression(precedence[op] + (op === "→" ? 0 : 1)));
      skip();
    }
    return result;
  }
  const result = expression(1);
  if (i !== s.length) throw Error("Unexpected character at position " + (i + 1) + ".");
  return result;
}
function node(op, left, right) {
  return {op, left, right, size: 1 + (left?.size ?? 0) + (right?.size ?? 0),
    key: right ? "(" + left.key + " " + op + " " + right.key + ")" : left ? op + left.key : op};
}
function match(pattern, expr, bindings) {
  if (!pattern.left) {
    if (bindings.has(pattern.op)) return bindings.get(pattern.op).key === expr.key;
    bindings.set(pattern.op, expr);
    return true;
  }
  return pattern.op === expr.op && match(pattern.left, expr.left, bindings)
    && (!pattern.right || match(pattern.right, expr.right, bindings));
}
function build(pattern, bindings) {
  return pattern.left ? node(pattern.op, build(pattern.left, bindings),
    pattern.right && build(pattern.right, bindings)) : bindings.get(pattern.op);
}
function rewriteMatch(from, to, pattern, output) {
  const bindings = new Map();
  if (match(pattern, from, bindings) && match(output, to, bindings)) return true;
  return from.op === to.op && from.left && to.left && (
    (from.right?.key === to.right?.key && rewriteMatch(from.left, to.left, pattern, output)) ||
    (from.right && to.right && from.left.key === to.left.key && rewriteMatch(from.right, to.right, pattern, output)));
}
function verify(result, sources, [, inputs, output, replacement]) {
  if (sources.length !== inputs.length) return false;
  if (replacement) return rewriteMatch(sources[0], result, inputs[0], output);
  const bindings = new Map();
  return inputs.every((pattern, i) => match(pattern, sources[i], bindings)) && match(output, result, bindings);
}
function rewrites(expr, pattern, output, emit) {
  const bindings = new Map();
  if (match(pattern, expr, bindings)) emit(build(output, bindings));
  if (expr.left) rewrites(expr.left, pattern, output, left => emit(node(expr.op, left, expr.right)));
  if (expr.right) rewrites(expr.right, pattern, output, right => emit(node(expr.op, expr.left, right)));
}
function evaluate(expr, values) {
  const {op, left, right} = expr;
  switch (op) {
    case "¬": return !evaluate(left, values);
    case "∧": return evaluate(left, values) && evaluate(right, values);
    case "∨": return evaluate(left, values) || evaluate(right, values);
    case "→": return !evaluate(left, values) || evaluate(right, values);
    case "↔": return evaluate(left, values) === evaluate(right, values);
    default: return values.get(op);
  }
}
function find(premises, goal) {
  const pool = new Map();
  function collect(expr) {
    if (!expr || pool.has(expr.key)) return;
    pool.set(expr.key, expr);
    collect(expr.left);
    collect(expr.right);
  }
  [...premises, goal].forEach(collect);
  const variables = [...pool.values()].filter(expr => !expr.left).map(expr => expr.op);
  if (variables.length <= 12) {
    for (let mask = 0; mask < 2 ** variables.length; mask++) {
      const values = new Map(variables.map((v, i) => [v, Boolean(mask & (1 << i))]));
      if (!evaluate(goal, values) && premises.every(expr => evaluate(expr, values))) {
        return {status: "Invalid argument. Counterexample: " + [...values].map(([v, b]) => v + " = " + b).join(", ")};
      }
    }
  }
  const initial = [...new Map(premises.map(expr => [expr.key, expr])).values()];
  if (initial.some(expr => expr.key === goal.key)) return {status: "Conclusion is already a premise.", proof: []};
  const size = Math.max(13, ...[...pool.values()].map(expr => expr.size));
  const stateKey = known => JSON.stringify(known.map(expr => expr.key).sort());
  const queue = [{known: initial, depth: 0}];
  const seen = new Set([stateKey(initial)]);
  const deadline = performance.now() + 2000;
  let cutoff = 6;
  for (let head = 0; head < queue.length; head++) {
    const state = queue[head];
    if (state.depth >= cutoff || performance.now() >= deadline) break;
    const existing = new Set(state.known.map(expr => expr.key));
    const moves = new Map();
    for (const rule of rules) {
      const [name, inputs, output, replacement] = rule;
      function emit(result, sources) {
        if (result.size <= size && !existing.has(result.key) && !moves.has(result.key))
          moves.set(result.key, {result, sources, name, rule});
      }
      function apply(sources, bindings) {
        if (sources.length === inputs.length) {
          if (name === "Addition") {
            for (const extra of pool.values()) {
              bindings.set("B", extra);
              emit(build(output, bindings), sources);
            }
          } else emit(build(output, bindings), sources);
          return;
        }
        for (const expr of state.known) {
          const next = new Map(bindings);
          if (match(inputs[sources.length], expr, next)) apply([...sources, expr], next);
        }
      }
      if (replacement) {
        for (const expr of state.known) rewrites(expr, inputs[0], output, result => emit(result, [expr]));
      } else apply([], new Map());
    }
    if (moves.has(goal.key)) {
      const proof = [moves.get(goal.key)];
      for (let path = state; path.move; path = path.parent) proof.push(path.move);
      proof.reverse();
      const available = new Set(initial.map(expr => expr.key));
      for (const {result, sources, rule} of proof) {
        if (!sources.every(expr => available.has(expr.key)) || !verify(result, sources, rule))
          throw Error("The generated proof could not be verified.");
        available.add(result.key);
      }
      return {status: "Shortest proof within the configured search space.", proof};
    }
    if (state.depth + 1 >= cutoff) continue;
    for (const move of moves.values()) {
      if (seen.size >= 45000) { cutoff = state.depth + 1; break; }
      const known = [...state.known, move.result];
      const key = stateKey(known);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({known, depth: state.depth + 1, move, parent: state});
    }
  }
  return {status: "No proof found within the search limits."};
}
function checkProof(premises, goal, steps) {
  const known = [...premises];
  const proof = [];
  for (const line of lines(steps)) {
    const number = known.length + 1;
    const parts = line.split(";");
    if (parts.length !== 2) throw Error("Line " + number + ": use formula ; cited lines.");
    const result = labeledParse(parts[0], "Line " + number);
    const refs = parts[1].split(",").map(s => Number(s.trim()));
    if (refs.some(n => !Number.isInteger(n) || n < 1 || n > known.length))
      throw Error("Line " + number + ": cite earlier line numbers.");
    const sources = refs.map(n => known[n - 1]);
    const orders = sources.length === 2 ? [sources, [...sources].reverse()] : [sources];
    let move;
    for (const rule of rules) {
      const valid = orders.find(order => verify(result, order, rule));
      if (valid) { move = {result, sources: valid, name: rule[0]}; break; }
    }
    if (!move) throw Error("Line " + number + ": no rule matches the cited lines.");
    if (known.some(expr => expr.key === result.key)) throw Error("Line " + number + ": this formula is already available.");
    known.push(result);
    proof.push(move);
  }
  return {proof, status: known.some(expr => expr.key === goal.key)
    ? "Proof verified. The conclusion is available." : "The entered steps are valid. The conclusion has yet to be derived."};
}
function lines(value) { return value.split(/\r?\n/).filter(line => line.trim()); }
function labeledParse(value, label) {
  try { return parse(value); }
  catch (error) { throw Error(label + ": " + error.message); }
}
self.onmessage = ({data}) => {
  try {
    const rows = lines(data.premises);
    if (!rows.length || rows.length > 10) throw Error("Enter 1 to 10 premises.");
    const premises = rows.map((line, i) => labeledParse(line, "Premise " + (i + 1)));
    const goal = labeledParse(data.goal, "Conclusion");
    const result = data.mode === "check" ? checkProof(premises, goal, data.steps) : find(premises, goal);
    const throughGoal = result.proof?.findIndex(move => move.result.key === goal.key) ?? -1;
    const output = {status: result.status, goalLength: premises.some(expr => expr.key === goal.key)
      ? 0 : throughGoal < 0 ? null : throughGoal + 1};
    if (result.proof) {
      const numbers = new Map();
      const row = (expr, note) => ({formula: expr.key, note, goal: expr.key === goal.key});
      output.rows = premises.map((expr, i) => {
        if (!numbers.has(expr.key)) numbers.set(expr.key, i + 1);
        return row(expr, "Premise");
      });
      for (const move of result.proof) {
        output.rows.push(row(move.result, move.name + " · " + move.sources.map(expr => numbers.get(expr.key)).join(", ")));
        numbers.set(move.result.key, output.rows.length);
      }
      output.derived = result.proof.length;
    }
    self.postMessage(output);
  } catch (error) { self.postMessage({status: error.message}); }
};


