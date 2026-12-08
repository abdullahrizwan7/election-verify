// Gives someone an admin ID (their email address) and a password, so they can use the
// "Admins" form on the sign-in page. Use it for the first admin; after that, admins can add
// each other on the People page.
//
// Usage: npm run admin:password
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env. The password is typed
// hidden, sent only to Supabase Auth, and never saved or printed.
import { existsSync } from "node:fs";
import readline from "node:readline";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env")) process.loadEnvFile(".env");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !secret) {
  console.error("Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to .env first.");
  process.exit(1);
}

function ask(question, { hidden = false } = {}) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  if (hidden) {
    rl._writeToOutput = (text) => {
      if (text.startsWith(question)) rl.output.write(question);
    };
  }
  return new Promise((resolve) =>
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    }),
  );
}

const email = (await ask("Admin ID (email address): ")).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("That doesn't look like an email address.");
  process.exit(1);
}
const name = await ask("Name (optional, press Enter to skip): ");
const password = await ask("Password (at least 10 characters, hidden): ", { hidden: true });
if (password.length < 10 || password.length > 72) {
  console.error("Use between 10 and 72 characters.");
  process.exit(1);
}
if ((await ask("Type the password again: ", { hidden: true })) !== password) {
  console.error("The two passwords don't match. Nothing was changed.");
  process.exit(1);
}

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

// Make sure their profile exists and has the Admin role.
const { data: existing, error: readError } = await supabase.from("Profile").select("id").eq("id", userId).maybeSingle();
if (readError) throw readError;
const { error: profileError } = existing
  ? await supabase.from("Profile").update({ role: "ADMIN" }).eq("id", userId)
  : await supabase.from("Profile").insert({ id: userId, email, name: name || null, role: "ADMIN" });
if (profileError) throw profileError;

console.log(`${email} is an admin. Sign in with the "Admins" form on the sign-in page.`);
