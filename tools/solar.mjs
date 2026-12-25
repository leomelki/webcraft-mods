import { readFileSync } from "node:fs";
import { transform } from "esbuild";

// Preserve decorator arguments, hook parameter names and types imported by hooks.
const typed = new Set(["feature", "catalog", "theme"].map(name => "src/client/core/" + name + ".ts"));
const modules = JSON.parse(readFileSync(0, "utf8"));
const output = {};
for (const [path, source] of Object.entries(modules)) {
    if (typed.has(path) || source.includes("@")) continue;
    const { code } = await transform(source, {
        sourcefile: path, loader: "ts", format: "esm", target: "es2022", minify: true,
        tsconfigRaw: { compilerOptions: { useDefineForClassFields: false } }
    });
    output[path] = code;
}
process.stdout.write(JSON.stringify(output));
