import fs from "node:fs";
import path from "node:path";
import { hashPassword, isAdminConfigured } from "@/lib/auth";
import { getAdminAccount, getPool, mutateDb } from "@/lib/db";

const MIN_IDENTIFIER_LENGTH = 3;
const MAX_IDENTIFIER_LENGTH = 254;
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 1024;

function loadEnv() {
  const values: Record<string, string> = {};
  for (const file of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      let value = match[2];
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      values[match[1]] = value;
    }
  }
  for (const [key, value] of Object.entries(values)) {
    if (!process.env[key]) process.env[key] = value;
  }
}

function printHelp() {
  console.log(`Create the initial administrator account.

Usage:
  bun run admin:create -- --identifier <email-or-username>
  bun run admin:create -- --identifier <email-or-username> --password-stdin
  bun run admin:create

Options:
  --identifier <value>   Admin email or username (3-254 chars)
  --password-stdin       Read the password from stdin
  --help                 Show this help

Environment alternatives:
  ADMIN_IDENTIFIER, ADMIN_PASSWORD

Examples:
  bun run admin:create -- --identifier admin@example.com
  printf '%s' "$ADMIN_PASSWORD" | bun run admin:create -- --identifier admin@example.com --password-stdin`);
}

function parseArgs(argv: string[]) {
  const result: {
    identifier?: string;
    password?: string;
    passwordStdin: boolean;
    help: boolean;
  } = { passwordStdin: false, help: false };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "--help" || arg === "-h") {
      result.help = true;
    } else if (arg === "--identifier" || arg === "--email") {
      result.identifier = argv[++i] ?? "";
    } else if (arg.startsWith("--identifier=")) {
      result.identifier = arg.slice("--identifier=".length);
    } else if (arg === "--password-stdin") {
      result.passwordStdin = true;
    } else if (arg === "--password") {
      result.password = argv[++i] ?? "";
    } else if (arg.startsWith("--password=")) {
      result.password = arg.slice("--password=".length);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return result;
}

function readLine(promptText: string, hidden: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    if (!stdin.isTTY) {
      reject(new Error("Interactive prompt requires a TTY. Pass the values via flags/env or use --password-stdin."));
      return;
    }

    stdout.write(promptText);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");

    let value = "";
    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
    };

    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\u0003") {
          cleanup();
          stdout.write("\n");
          reject(new Error("Cancelled."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          stdout.write("\n");
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          if (value.length > 0) {
            value = value.slice(0, -1);
            if (!hidden) stdout.write("\b \b");
          }
          continue;
        }
        if (char === "\u001b") continue;
        if (char < " ") continue;
        value += char;
        if (!hidden) stdout.write(char);
      }
    };
    stdin.on("data", onData);
  });
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks)
    .toString("utf8")
    .replace(/\r?\n$/, "");
}

async function main() {
  loadEnv();
  process.env.DATABASE_URL =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set. Configure .env.local or the environment first.");
  }

  const existing = await getAdminAccount();
  if (isAdminConfigured(existing)) {
    console.error("Admin account is already configured. Use the admin console to change credentials.");
    process.exitCode = 1;
    return;
  }

  let identifier = (
    args.identifier ??
    process.env.ADMIN_IDENTIFIER ??
    ""
  )
    .trim()
    .toLowerCase();
  let password =
    args.password ??
    process.env.ADMIN_PASSWORD ??
    "";

  if (!identifier) {
    identifier = (await readLine("Admin email or username: ", false))
      .trim()
      .toLowerCase();
  }

  if (!password) {
    if (args.passwordStdin) {
      password = await readStdin();
    } else {
      password = await readLine("Password (min 10 characters): ", true);
      const confirm = await readLine("Confirm password: ", true);
      if (password !== confirm) {
        throw new Error("Passwords do not match.");
      }
    }
  }

  if (
    identifier.length < MIN_IDENTIFIER_LENGTH ||
    identifier.length > MAX_IDENTIFIER_LENGTH
  ) {
    throw new Error(
      `Identifier must be between ${MIN_IDENTIFIER_LENGTH} and ${MAX_IDENTIFIER_LENGTH} characters.`
    );
  }
  if (
    password.length < MIN_PASSWORD_LENGTH ||
    password.length > MAX_PASSWORD_LENGTH
  ) {
    throw new Error(
      `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`
    );
  }

  const { hash, salt } = hashPassword(password);

  await mutateDb((db) => {
    if (isAdminConfigured(db.admin)) {
      throw new Error("Admin account is already configured.");
    }
    db.admin = {
      identifier,
      passwordHash: hash,
      salt,
    };
  });

  console.log(`Admin account configured for "${identifier}". Sign in at /admin/login.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPool()
      .end()
      .catch(() => {});
  });
