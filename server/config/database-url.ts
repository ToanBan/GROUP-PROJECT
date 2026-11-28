export function getDatabaseUrl(environment: NodeJS.ProcessEnv = process.env): string {
  if (environment.DATABASE_URL) {
    return environment.DATABASE_URL;
  }

  if (environment.NODE_ENV === "production") {
    throw new Error("DATABASE_URL is required in production");
  }

  const host = environment.DB_HOST;
  const databasePort = environment.DB_PORT;
  const usernameValue = environment.DB_USERNAME;
  const passwordValue = environment.DB_PASSWORD;
  const databaseValue = environment.DB_NAME;
  const schemaValue = environment.DB_SCHEMA;
  if (!host || !databasePort || !usernameValue || !passwordValue || !databaseValue || !schemaValue) {
    throw new Error("Set DATABASE_URL or all DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME, and DB_SCHEMA variables");
  }

  const port = Number(databasePort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("DB_PORT must be an integer between 1 and 65535");
  }

  const username = encodeURIComponent(usernameValue);
  const password = encodeURIComponent(passwordValue);
  const database = encodeURIComponent(databaseValue);
  const schema = encodeURIComponent(schemaValue);
  return `postgresql://${username}:${password}@${host}:${port}/${database}?schema=${schema}`;
}
