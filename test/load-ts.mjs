import fs from 'node:fs';
import ts from 'typescript';

// Imports a TypeScript file that has no imports of its own (types aside). Some Linux
// builds of Node can't import .ts files directly.
export async function loadTs(relative) {
    const source = fs.readFileSync(new URL(relative, import.meta.url), 'utf-8');
    const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    return import(`data:text/javascript,${encodeURIComponent(outputText)}`);
}
