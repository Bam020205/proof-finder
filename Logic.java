import java.util.*;
import java.util.function.Consumer;

final class Logic {
    record Expr(String op, Expr left, Expr right) {
        int size() { return 1 + (left == null ? 0 : left.size()) + (right == null ? 0 : right.size()); }
        public String toString() {
            if (left == null) return op;
            if (right == null) return "¬" + left;
            return "(" + left + " " + op + " " + right + ")";
        }
        void collect(Set<Expr> set) {
            if (!set.add(this)) return;
            if (left != null) left.collect(set);
            if (right != null) right.collect(set);
        }
        boolean evaluate(Map<String, Boolean> values) {
            return switch (op) {
                case "¬" -> !left.evaluate(values);
                case "∧" -> left.evaluate(values) && right.evaluate(values);
                case "∨" -> left.evaluate(values) || right.evaluate(values);
                case "→" -> !left.evaluate(values) || right.evaluate(values);
                case "↔" -> left.evaluate(values) == right.evaluate(values);
                default -> values.get(op);
            };
        }
    }

    static Expr parse(String input) {
        if (input.length() > 240) throw new IllegalArgumentException("Formula exceeds 240 characters.");
        return new Parser(input.replace("<->", "↔").replace("->", "→")
                .replace("!", "¬").replace("~", "¬").replace("&", "∧").replace("|", "∨")).parse();
    }

    static final class Parser {
        final String s;
        int i;
        Parser(String s) { this.s = s; }
        Expr parse() {
            Expr result = expression(0);
            skip();
            if (i != s.length()) throw error("Unexpected character");
            return result;
        }
        void skip() { while (i < s.length() && Character.isWhitespace(s.charAt(i))) i++; }
        boolean take(char c) {
            skip();
            if (i == s.length() || s.charAt(i) != c) return false;
            i++;
            return true;
        }
        IllegalArgumentException error(String message) {
            return new IllegalArgumentException(message + " at position " + (i + 1) + ".");
        }
        Expr expression(int min) {
            Expr left;
            if (take('¬')) left = new Expr("¬", expression(5), null);
            else if (take('(')) {
                left = expression(0);
                if (!take(')')) throw error("Expected ')'");
            } else {
                skip();
                int start = i;
                if (i == s.length() || !Character.isLetter(s.charAt(i))) throw error("Expected a variable");
                i++;
                while (i < s.length() && Character.isLetterOrDigit(s.charAt(i))) i++;
                left = new Expr(s.substring(start, i), null, null);
            }
            while (true) {
                skip();
                if (i == s.length()) return left;
                char op = s.charAt(i);
                int precedence = switch (op) {
                    case '↔' -> 1; case '→' -> 2; case '∨' -> 3; case '∧' -> 4; default -> -1;
                };
                if (precedence < min) return left;
                i++;
                left = new Expr(String.valueOf(op), left, expression(precedence + (op == '→' ? 0 : 1)));
            }
        }
    }

    record Rule(String name, List<Expr> inputs, Expr output, boolean replacement) {}
    record Move(Expr result, Rule rule, List<Expr> inputs) {}
    record State(Set<Expr> known, State parent, Move move, int depth) {}
    record Result(List<Move> proof, String status) {}
    static final List<Rule> RULES = rules();

    static List<Rule> rules() {
        List<Rule> list = new ArrayList<>();
        inference(list, "Modus Ponens", "B", "A→B", "A");
        inference(list, "Modus Tollens", "¬A", "A→B", "¬B");
        inference(list, "Hypothetical Syllogism", "A→C", "A→B", "B→C");
        inference(list, "Disjunctive Syllogism", "B", "A∨B", "¬A");
        inference(list, "Disjunctive Syllogism", "A", "A∨B", "¬B");
        inference(list, "Constructive Dilemma", "B∨D", "(A→B)∧(C→D)", "A∨C");
        inference(list, "Destructive Dilemma", "¬A∨¬C", "(A→B)∧(C→D)", "¬B∨¬D");
        inference(list, "Simplification", "A", "A∧B");
        inference(list, "Simplification", "B", "A∧B");
        inference(list, "Conjunction", "A∧B", "A", "B");
        inference(list, "Addition", "A∨B", "A");
        inference(list, "Addition", "B∨A", "A");
        replace(list, "De Morgan", "¬(A∨B)", "¬A∧¬B");
        replace(list, "De Morgan", "¬(A∧B)", "¬A∨¬B");
        replace(list, "Commutation", "A∨B", "B∨A");
        replace(list, "Commutation", "A∧B", "B∧A");
        replace(list, "Association", "(A∨B)∨C", "A∨(B∨C)");
        replace(list, "Association", "(A∧B)∧C", "A∧(B∧C)");
        replace(list, "Distribution", "A∧(B∨C)", "(A∧B)∨(A∧C)");
        replace(list, "Distribution", "A∨(B∧C)", "(A∨B)∧(A∨C)");
        replace(list, "Double Negation", "A", "¬¬A");
        replace(list, "Transposition", "A→B", "¬B→¬A");
        replace(list, "Material Implication", "A→B", "¬A∨B");
        replace(list, "Material Equivalence", "A↔B", "(A→B)∧(B→A)");
        replace(list, "Material Equivalence", "A↔B", "(A∧B)∨(¬A∧¬B)");
        replace(list, "Exportation", "(A∧B)→C", "A→(B→C)");
        replace(list, "Tautology", "A", "A∨A");
        replace(list, "Tautology", "A", "A∧A");
        return List.copyOf(list);
    }

    static void inference(List<Rule> rules, String name, String out, String... in) {
        rules.add(new Rule(name, Arrays.stream(in).map(Logic::parse).toList(), parse(out), false));
    }
    static void replace(List<Rule> rules, String name, String a, String b) {
        rules.add(new Rule(name, List.of(parse(a)), parse(b), true));
        rules.add(new Rule(name, List.of(parse(b)), parse(a), true));
    }
    static boolean match(Expr pattern, Expr expr, Map<String, Expr> bindings) {
        if (pattern.left == null) {
            Expr previous = bindings.putIfAbsent(pattern.op, expr);
            return previous == null || previous.equals(expr);
        }
        return pattern.op.equals(expr.op) && match(pattern.left, expr.left, bindings)
                && (pattern.right == null || match(pattern.right, expr.right, bindings));
    }
    static Expr build(Expr pattern, Map<String, Expr> bindings) {
        if (pattern.left == null) return bindings.get(pattern.op);
        return new Expr(pattern.op, build(pattern.left, bindings),
                pattern.right == null ? null : build(pattern.right, bindings));
    }
    static boolean rewriteMatches(Expr from, Expr to, Rule rule) {
        Map<String, Expr> bindings = new HashMap<>();
        if (match(rule.inputs.getFirst(), from, bindings) && match(rule.output, to, bindings)) return true;
        if (!from.op.equals(to.op) || from.left == null || to.left == null) return false;
        return (Objects.equals(from.right, to.right) && rewriteMatches(from.left, to.left, rule))
                || (from.right != null && to.right != null && from.left.equals(to.left)
                && rewriteMatches(from.right, to.right, rule));
    }
    static boolean check(Move move) {
        Rule rule = move.rule;
        if (rule.replacement) return rewriteMatches(move.inputs.getFirst(), move.result, rule);
        Map<String, Expr> bindings = new HashMap<>();
        for (int i = 0; i < rule.inputs.size(); i++) {
            if (!match(rule.inputs.get(i), move.inputs.get(i), bindings)) return false;
        }
        return match(rule.output, move.result, bindings);
    }
    static void rewrites(Expr expr, Rule rule, Consumer<Expr> emit) {
        Map<String, Expr> bindings = new HashMap<>();
        if (match(rule.inputs.getFirst(), expr, bindings)) emit.accept(build(rule.output, bindings));
        if (expr.left != null) rewrites(expr.left, rule, part -> emit.accept(new Expr(expr.op, part, expr.right)));
        if (expr.right != null) rewrites(expr.right, rule, part -> emit.accept(new Expr(expr.op, expr.left, part)));
    }
    static void apply(Rule rule, Set<Expr> known, Set<Expr> pool, List<Expr> sources,
                      Map<String, Expr> bindings, Consumer<Move> emit) {
        if (sources.size() == rule.inputs.size()) {
            if (rule.name.equals("Addition")) {
                for (Expr extra : pool) {
                    bindings.put("B", extra);
                    emit.accept(new Move(build(rule.output, bindings), rule, List.copyOf(sources)));
                }
            } else emit.accept(new Move(build(rule.output, bindings), rule, List.copyOf(sources)));
            return;
        }
        for (Expr expr : known) {
            Map<String, Expr> next = new HashMap<>(bindings);
            if (!match(rule.inputs.get(sources.size()), expr, next)) continue;
            sources.add(expr);
            apply(rule, known, pool, sources, next, emit);
            sources.removeLast();
        }
    }
    static Result find(List<Expr> premises, Expr goal) {
        Set<Expr> pool = new LinkedHashSet<>();
        premises.forEach(expr -> expr.collect(pool));
        goal.collect(pool);
        List<String> vars = pool.stream().filter(e -> e.left == null).map(Expr::op).toList();
        if (vars.size() <= 12) {
            for (int mask = 0; mask < (1 << vars.size()); mask++) {
                Map<String, Boolean> values = new LinkedHashMap<>();
                for (int i = 0; i < vars.size(); i++) values.put(vars.get(i), (mask & (1 << i)) != 0);
                if (!goal.evaluate(values) && premises.stream().allMatch(p -> p.evaluate(values))) {
                    return new Result(null, "Invalid argument. Counterexample: " + values);
                }
            }
        }
        Set<Expr> start = new LinkedHashSet<>(premises);
        if (start.contains(goal)) return new Result(List.of(), "Conclusion is already a premise.");
        int sizeLimit = Math.max(13, pool.stream().mapToInt(Expr::size).max().orElse(13));
        Deque<State> queue = new ArrayDeque<>();
        Set<Set<Expr>> seen = new HashSet<>();
        queue.add(new State(start, null, null, 0));
        seen.add(start);
        long deadline = System.nanoTime() + 2_000_000_000L;
        int cutoffDepth = 6;
        while (!queue.isEmpty() && System.nanoTime() < deadline) {
            State state = queue.removeFirst();
            if (state.depth >= cutoffDepth) break;
            Map<Expr, Move> moves = new LinkedHashMap<>();
            Consumer<Move> emit = move -> {
                if (move.result.size() <= sizeLimit && !state.known.contains(move.result))
                    moves.putIfAbsent(move.result, move);
            };
            for (Rule rule : RULES) {
                if (rule.replacement) {
                    for (Expr expr : state.known)
                        rewrites(expr, rule, result -> emit.accept(new Move(result, rule, List.of(expr))));
                } else apply(rule, state.known, pool, new ArrayList<>(), new HashMap<>(), emit);
            }
            Move last = moves.get(goal);
            if (last != null) {
                List<Move> proof = new ArrayList<>();
                proof.add(last);
                for (State path = state; path.move != null; path = path.parent) proof.add(path.move);
                Collections.reverse(proof);
                Set<Expr> available = new HashSet<>(start);
                for (Move move : proof) {
                    if (!available.containsAll(move.inputs) || !check(move)) throw new IllegalStateException();
                    available.add(move.result);
                }
                return new Result(proof, "Shortest proof within the configured search space.");
            }
            for (Move move : moves.values()) {
                if (seen.size() >= 45_000) {
                    cutoffDepth = state.depth + 1;
                    break;
                }
                Set<Expr> next = new LinkedHashSet<>(state.known);
                next.add(move.result);
                if (seen.add(next)) queue.addLast(new State(next, state, move, state.depth + 1));
            }
        }
        return new Result(null, "No proof found within the search limits.");
    }
}


