import com.sun.net.httpserver.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class App {
    static String template;

    public static void main(String[] args) throws Exception {
        int port = args.length == 0 ? 8765 : Integer.parseInt(args[0]);
        template = Files.readString(Path.of("index.html"));
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);
        server.createContext("/", App::handle);
        server.start();
        System.out.println("http://127.0.0.1:" + port);
    }
    static void handle(HttpExchange exchange) throws java.io.IOException {
        try (exchange) {
            String path = exchange.getRequestURI().getPath();
            if (path.equals("/style.css") || path.equals("/symbols.js")) {
                send(exchange, 200, path.endsWith(".css") ? "text/css" : "text/javascript",
                        Files.readString(Path.of(path.substring(1))));
                return;
            }
            if (!path.equals("/")) {
                send(exchange, 404, "text/plain", "Page not found.");
                return;
            }
            Map<String, String> fields = new HashMap<>();
            String result = "<p class='muted'>Enter an argument and select Find shortest proof.</p>";
            if (exchange.getRequestMethod().equals("POST")) {
                byte[] bytes = exchange.getRequestBody().readNBytes(16_385);
                if (bytes.length > 16_384) {
                    send(exchange, 413, "text/plain", "Form is too large.");
                    return;
                }
                try {
                    for (String pair : new String(bytes, StandardCharsets.UTF_8).split("&")) {
                        String[] parts = pair.split("=", 2);
                        if (parts.length == 2) fields.put(parts[0], URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
                    }
                    result = solve(fields);
                } catch (IllegalArgumentException e) {
                    result = "<p class='warning'>" + escape(e.getMessage()) + "</p>";
                }
            }
            String rows = fields.getOrDefault("premises", "¬(P ∨ Q)\n¬P → R");
            String goal = fields.getOrDefault("goal", "R");
            String steps = fields.getOrDefault("steps", "");
            String page = template.replace("@@RESULT@@", result)
                    .replace("@@PREMISES@@", escape(rows)).replace("@@GOAL@@", escape(goal))
                    .replace("@@STEPS@@", escape(steps));
            send(exchange, 200, "text/html", page);
        }
    }
    static String solve(Map<String, String> fields) {
        List<String> rows = fields.getOrDefault("premises", "").lines().filter(s -> !s.isBlank()).toList();
        if (rows.isEmpty() || rows.size() > 10) throw new IllegalArgumentException("Enter 1 to 10 premises.");
        List<Logic.Expr> premises = new ArrayList<>();
        for (int i = 0; i < rows.size(); i++) premises.add(parse(rows.get(i), "Premise " + (i + 1)));
        Logic.Expr goal = parse(fields.getOrDefault("goal", ""), "Conclusion");
        Logic.Result result = "check".equals(fields.get("mode"))
                ? checkProof(premises, goal, fields.getOrDefault("steps", "")) : Logic.find(premises, goal);
        String status = "<p class='" + (result.proof() == null ? "warning" : "success") + "'>"
                + escape(result.status()) + "</p>";
        if (result.proof() == null) return status;
        StringBuilder html = new StringBuilder(status);
        html.append("<p>Derived lines: ").append(result.proof().size())
            .append("</p><table><thead><tr><th>Line</th><th>Statement</th><th>Justification</th></tr></thead><tbody>");
        Map<Logic.Expr, Integer> numbers = new HashMap<>();
        int n = 1;
        for (Logic.Expr expr : premises) {
            numbers.putIfAbsent(expr, n);
            row(html, n++, expr, "Premise", expr.equals(goal));
        }
        for (Logic.Move move : result.proof()) {
            String refs = String.join(", ", move.inputs().stream().map(e -> numbers.get(e).toString()).toList());
            row(html, n, move.result(), move.rule().name() + " · " + refs, move.result().equals(goal));
            numbers.putIfAbsent(move.result(), n++);
        }
        return html.append("</tbody></table>").toString();
    }
    static Logic.Result checkProof(List<Logic.Expr> premises, Logic.Expr goal, String steps) {
        List<Logic.Expr> known = new ArrayList<>(premises);
        List<Logic.Move> proof = new ArrayList<>();
        for (String line : steps.lines().filter(s -> !s.isBlank()).toList()) {
            int number = known.size() + 1;
            String[] parts = line.split(";", -1);
            if (parts.length != 2) throw new IllegalArgumentException("Line " + number + ": use formula ; line numbers.");
            Logic.Expr expr = parse(parts[0], "Line " + number);
            List<Logic.Expr> sources = new ArrayList<>();
            for (String token : parts[1].split(",", -1)) {
                try {
                    int ref = Integer.parseInt(token.trim());
                    sources.add(known.get(ref - 1));
                } catch (NumberFormatException | IndexOutOfBoundsException e) {
                    throw new IllegalArgumentException("Line " + number + ": cite earlier line numbers.");
                }
            }
            Logic.Move verified = null;
            for (Logic.Rule rule : Logic.RULES) {
                if (rule.inputs().size() != sources.size()) continue;
                Logic.Move candidate = new Logic.Move(expr, rule, List.copyOf(sources));
                if (!Logic.check(candidate) && sources.size() == 2)
                    candidate = new Logic.Move(expr, rule, List.of(sources.get(1), sources.get(0)));
                if (Logic.check(candidate)) {
                    verified = candidate;
                    break;
                }
            }
            if (verified == null) throw new IllegalArgumentException("Line " + number + ": no rule matches the cited lines.");
            if (known.contains(expr)) throw new IllegalArgumentException("Line " + number + ": this formula is already available.");
            known.add(expr);
            proof.add(verified);
        }
        return new Logic.Result(proof, known.contains(goal)
                ? "Proof verified. The conclusion is available." : "The entered steps are valid. The conclusion has yet to be derived.");
    }
    static Logic.Expr parse(String text, String label) {
        try { return Logic.parse(text); }
        catch (IllegalArgumentException e) { throw new IllegalArgumentException(label + ": " + e.getMessage()); }
    }
    static void row(StringBuilder html, int n, Logic.Expr expr, String note, boolean goal) {
        html.append(goal ? "<tr class='goal'>" : "<tr>").append("<td>").append(n)
            .append("</td><td>").append(escape(expr.toString())).append("</td><td>")
            .append(escape(note)).append("</td></tr>");
    }
    static String escape(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&#39;").replace("@", "&#64;");
    }
    static void send(HttpExchange exchange, int status, String type, String body) throws java.io.IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", type + "; charset=utf-8");
        exchange.sendResponseHeaders(status, bytes.length);
        exchange.getResponseBody().write(bytes);
    }
}

