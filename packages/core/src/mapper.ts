import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CssSyntaxError } from "postcss";
import { ConfigError, loadConfig, nearestConfigFile } from "./config.js";
import { analyzeCss } from "./css.js";
import { virtualModule } from "./virtual.js";

interface OpenProjectParams {
  configFileName: string;
  projectHandle: string;
}

interface TransformParams {
  fileName: string;
  content: string;
  projectHandle: string;
}

const CONFIG_ERROR = 1;
const EMPTY = { exportNames: [], classes: [], identifiers: [] };

const projects = new Map<string, { namedExports: boolean }>();

const handlers: Record<string, (params: never) => unknown> = {
  initialize: () => ({ positionEncoding: "utf-16", diagnosticSource: "better-css-modules" }),

  openProject: async ({ configFileName, projectHandle }: OpenProjectParams) => {
    const file = nearestConfigFile(configFileName ? path.dirname(configFileName) : process.cwd());
    if (file === null) {
      projects.set(projectHandle, { namedExports: false });
      return { configIdentity: "defaults", watchedFiles: [] };
    }
    const identity = createHash("sha256").update(file).update(fs.readFileSync(file)).digest("hex");
    try {
      const { namedExports } = await loadConfig({ config: file });
      projects.set(projectHandle, { namedExports });
      return { configIdentity: identity, watchedFiles: [file] };
    } catch (error) {
      if (!(error instanceof ConfigError)) throw error;
      projects.set(projectHandle, { namedExports: false });
      return {
        configIdentity: identity,
        watchedFiles: [file],
        optionDiagnostics: [{ path: [], messageText: error.message, code: CONFIG_ERROR }],
      };
    }
  },

  closeProject: ({ projectHandle }: { projectHandle: string }) => {
    projects.delete(projectHandle);
    return null;
  },

  transform: ({ fileName, content, projectHandle }: TransformParams) => {
    let analysis;
    try {
      analysis = analyzeCss(content, fileName);
    } catch (error) {
      if (!(error instanceof CssSyntaxError)) throw error;
      // A diagnostic here would stop TypeScript from reporting any type error in
      // the program; check and the bundlers report the syntax error instead.
      analysis = EMPTY;
    }
    const { text, mappings } = virtualModule(analysis, content, projects.get(projectHandle)!);
    return { text, extension: ".ts", mappings };
  },
};

interface Request {
  id?: number | string;
  method: string;
  params: never;
}

async function dispatch({ id, method, params }: Request): Promise<void> {
  if (id === undefined) return;
  const handler = handlers[method];
  if (handler === undefined) {
    send({ jsonrpc: "2.0", id, error: { code: -32601, message: `unknown method ${method}` } });
    return;
  }
  try {
    send({ jsonrpc: "2.0", id, result: await handler(params) });
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    send({ jsonrpc: "2.0", id, error: { code: -32603, message } });
  }
}

function send(message: object): void {
  const body = Buffer.from(JSON.stringify(message), "utf-8");
  process.stdout.write(`Content-Length: ${body.length}\r\n\r\n`);
  process.stdout.write(body);
}

let buffer = Buffer.alloc(0);
process.stdin.on("data", (chunk: Buffer) => {
  buffer = Buffer.concat([buffer, chunk]);
  for (;;) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd === -1) return;
    const length = Number(
      /content-length: *(\d+)/i.exec(buffer.subarray(0, headerEnd).toString())?.[1],
    );
    const bodyStart = headerEnd + 4;
    if (buffer.length < bodyStart + length) return;
    const request = JSON.parse(buffer.subarray(bodyStart, bodyStart + length).toString("utf-8"));
    buffer = buffer.subarray(bodyStart + length);
    void dispatch(request);
  }
});
