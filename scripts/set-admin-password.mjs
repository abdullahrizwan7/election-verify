// Gives someone an admin ID (their email address) and a password, so they can use the
// "Admins" form on the sign-in page. Use it for the first admin; after that, admins can add
// each other on the People page.
//
// Usage: npm run admin:password
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env. The password is typed
// hidden, sent only to Supabase Auth, and never saved or printed.
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secret) {
  console.error("Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to .env first.");
  process.exit(1);
}

// One reader for every question. Opening a new reader per question loses input on Windows
// (the Enter after one answer became an empty next answer), so all input goes through here.
const tty = Boolean(process.stdin.isTTY && process.stdin.setRawMode);
let buffer = "";
let waiting = null; // { hidden, resolve }
const ready = []; // lines that arrived before their question was asked
let skipLineFeed = false;

if (tty) process.stdin.setRawMode(true);
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  for (const char of chunk) {
    if (char === "\u0003") {
      if (tty) process.stdin.setRawMode(false);
      process.stdout.write("\nCancelled. Nothing was changed.\n");
      process.exit(130);
    }
    if (char === "\n" && skipLineFeed) {
      skipLineFeed = false;
      continue;
    }
    skipLineFeed = char === "\r";
    if (char === "\r" || char === "\n") {
      const line = buffer;
      buffer = "";
      if (tty) process.stdout.write("\n");
      const current = waiting;
      waiting = null;
      if (current) current.resolve(line.trim());
      else ready.push(line.trim());
      continue;
    }
    if (char === "\u0008" || char === "\u007f") {
      if (buffer && tty && !waiting?.hidden) process.stdout.write("\b \b");
      buffer = buffer.slice(0, -1);
      continue;
    }
    if (char < " ") continue;
    buffer += char;
    if (tty && !waiting?.hidden) process.stdout.write(char);
  }
});
process.stdin.on("end", () => waiting?.resolve(buffer.trim()));

function ask(question, { hidden = false } = {}) {
  process.stdout.write(question);
  if (ready.length) {
    if (!tty) process.stdout.write("\n");
    return Promise.resolve(ready.shift());
  }
  return new Promise((resolve) => {
    waiting = { hidden, resolve };
  });
}

function done() {
  if (tty) process.stdin.setRawMode(false);
  process.stdin.pause();
}

function stop(message) {
  done();
  console.error(message);
  process.exit(1);
}

const email = (await ask("Admin ID (email address): ")).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  stop("That doesn't look like an email address. It needs an @, for example name@gmail.com.");
}
const name = await ask("Name (optional, press Enter to skip): ");
const password = await ask("Password (at least 8 characters, hidden): ", { hidden: true });
if (password.length < 8 || password.length > 72) {
  stop(`Use between 8 and 72 characters (that was ${password.length}). Nothing was changed.`);
}
if ((await ask("Type the password again: ", { hidden: true })) !== password) {
  stop("The two passwords don't match. Nothing was changed.");
}
done();

const supabase = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

async function findUserId() {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((user) => user.email?.toLowerCase() === email);
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

let userId = await findUserId();
if (userId) {
  const { error } = await supabase.auth.admin.updateUserById(userId, { password, email_confirm: true });
  if (error) throw error;
  console.log(`New password set for ${email}.`);
} else {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: name ? { full_name: name } : undefined,
  });
  if (error) throw error;
  userId = data.user.id;
  console.log(`Account created for ${email}.`);
}

// Make sure their profile exists and has the Admin role. A profile can already exist under the
// same email but an old account id (when the old sign-in account was deleted in Supabase): then it
// is moved to the new account, together with its activity log entries.
const { data: existing, error: readError } = await supabase.from("Profile").select("id").eq("email", email).maybeSingle();
if (readError) throw readError;
let profileError;
if (!existing) {
  ({ error: profileError } = await supabase.from("Profile").insert({ id: userId, email, name: name || null, role: "ADMIN" }));
} else if (existing.id === userId) {
  ({ error: profileError } = await supabase.from("Profile").update({ role: "ADMIN" }).eq("id", userId));
} else {
  ({ error: profileError } = await supabase.from("Profile").update({ id: userId, role: "ADMIN" }).eq("id", existing.id));
  if (!profileError) await supabase.from("AuditLog").update({ actorId: userId }).eq("actorId", existing.id);
}
if (profileError) throw profileError;

console.log(`${email} is an admin. Sign in with the "Admins" form on the sign-in page.`);
