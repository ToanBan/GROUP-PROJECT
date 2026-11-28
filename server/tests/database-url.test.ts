import { describe, expect, it } from "vitest";
import { getDatabaseUrl } from "../config/database-url";

describe("getDatabaseUrl", () => {
  it("builds a PostgreSQL URL from DB_* variables and encodes credentials", () => {
    const databaseUrl = getDatabaseUrl({
      DB_HOST: "127.0.0.1",
      DB_PORT: "5433",
      DB_USERNAME: "group_project",
      DB_PASSWORD: "safe:p@ss",
      DB_NAME: "group_project",
      DB_SCHEMA: "public",
    });
    const parsedUrl = new URL(databaseUrl);

    expect(parsedUrl.protocol).toBe("postgresql:");
    expect(decodeURIComponent(parsedUrl.username)).toBe("group_project");
    expect(decodeURIComponent(parsedUrl.password)).toBe("safe:p@ss");
    expect(parsedUrl.hostname).toBe("127.0.0.1");
    expect(parsedUrl.port).toBe("5433");
    expect(parsedUrl.pathname).toBe("/group_project");
    expect(parsedUrl.searchParams.get("schema")).toBe("public");
  });

  it("prefers an explicit DATABASE_URL in production", () => {
    expect(getDatabaseUrl({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://db.example/group_project",
    })).toBe("postgresql://db.example/group_project");
  });

  it("requires DATABASE_URL in production", () => {
    expect(() => getDatabaseUrl({ NODE_ENV: "production" })).toThrow(
      "DATABASE_URL is required in production",
    );
  });

  it("rejects an invalid local database port", () => {
    expect(() => getDatabaseUrl({
      DB_HOST: "127.0.0.1",
      DB_PORT: "70000",
      DB_USERNAME: "group_project",
      DB_PASSWORD: "password",
      DB_NAME: "group_project",
      DB_SCHEMA: "public",
    })).toThrow("DB_PORT must be an integer");
  });
});
