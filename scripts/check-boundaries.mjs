import { ESLint } from 'eslint';
const eslint = new ESLint();
const cases = [
  [
    'src/simulation/probe.ts',
    "import { Scene } from 'three'; void Scene;",
    'no-restricted-imports',
  ],
  [
    'src/simulation/probe.ts',
    'document.createElement("p");',
    'no-restricted-globals',
  ],
  ['src/render/probe.ts', 'console.log("no");', 'no-restricted-syntax'],
  ['src/simulation/probe.ts', 'Math.random();', 'no-restricted-syntax'],
  ['src/simulation/probe.ts', 'performance.now();', 'no-restricted-syntax'],
  ['src/render/probe.ts', "import '../ui/probe';", 'no-restricted-imports'],
  ['src/render/probe.ts', 'localStorage.clear();', 'no-restricted-syntax'],
];
for (const [filePath, source, rule] of cases) {
  const result = await eslint.lintText(source, { filePath });
  if (
    !result.some((file) =>
      file.messages.some((message) => message.ruleId === rule),
    )
  )
    throw new Error(`Boundary did not reject ${source}`);
}
console.info(`Verified ${cases.length} planted architecture violations.`);
