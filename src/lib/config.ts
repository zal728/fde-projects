export type AppConfig = {
  env: string;
  commit: string;
};

/**
 * The only module that reads process.env.
 * Everything else imports from here so configuration has one entry point.
 *
 * On Vercel both values are set at build time and at runtime.
 * Locally they are absent, so the page still renders with "local".
 */
const env = process.env.VERCEL_ENV ?? "local";
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";

export const config: AppConfig = { env, commit };
