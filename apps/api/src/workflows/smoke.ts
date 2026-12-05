import { toStandardJsonSchema } from "@valibot/to-json-schema";
import * as v from "valibot";
import { createStep, createWorkflow } from "@mastra/core/workflows";

const normalize = createStep({
  id: "normalize",
  inputSchema: toStandardJsonSchema(v.object({ message: v.string() })),
  outputSchema: toStandardJsonSchema(v.object({ normalized: v.string() })),
  execute: async ({ inputData }) => ({
    normalized: inputData.message.trim().toUpperCase(),
  }),
});

const addPunctuation = createStep({
  id: "add-punctuation",
  inputSchema: toStandardJsonSchema(v.object({ normalized: v.string() })),
  outputSchema: toStandardJsonSchema(v.object({ result: v.string() })),
  execute: async ({ inputData }) => ({ result: `${inputData.normalized}!` }),
});

const smokeWorkflow = createWorkflow({
  id: "deterministic-smoke",
  inputSchema: toStandardJsonSchema(v.object({ message: v.string() })),
  outputSchema: toStandardJsonSchema(v.object({ result: v.string() })),
})
  .then(normalize)
  .then(addPunctuation)
  .commit();

const run = await smokeWorkflow.createRun();
const result = await run.start({ inputData: { message: "  hello, mastra  " } });

if (result.status !== "success") {
  throw new Error(`Workflow did not succeed: ${result.status}`);
}

const expected = { result: "HELLO, MASTRA!" };
if (JSON.stringify(result.result) !== JSON.stringify(expected)) {
  throw new Error(`Unexpected workflow output: ${JSON.stringify(result.result)}`);
}

console.log(JSON.stringify(result.result));
