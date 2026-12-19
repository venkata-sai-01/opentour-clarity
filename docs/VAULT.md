# Report backups

[Open encrypted backups](https://opentour-clarity.vercel.app/vault.html) · [Try a sample](https://opentour-clarity.vercel.app/quick.html?sample=trees)

1. Choose **Download JSON with draft** in Quick review. This file contains your text in plain form. Keep it private.
2. Open Encrypted backups. Select the JSON and enter a unique passphrase of at least 14 characters. Store it in a password manager separately from the backup.
3. Choose **Encrypt and download**. Select the resulting .ot1 file and test **Decrypt and download JSON** before relying on the backup. The recovered JSON contains your text. Losing the passphrase prevents recovery.

The browser uses Web Crypto with a fresh 16-byte salt, PBKDF2-SHA256 (600,000 iterations), AES-256-GCM and a random 12-byte IV. The OT1 envelope contains the version, salt, IV and encrypted data. The server does not receive the backup passphrase. Use a trusted browser and device. Keep the account password different from the passphrase.

## Optional Supabase history

The local download does not require a Supabase account. The online controls appear only when the site has a project URL and publishable key. A configured key alone cannot create tables or prove the database policies are correct.

- Apply [the migration](../supabase/migrations/202612190001_report_vault.sql) once through the project SQL editor or Supabase migrations. It creates a new table, grants authenticated users limited operations and restricts reads, inserts and deletes to their own account. If the name already exists, inspect the table before proceeding.
- Enable email and password sign-in, configure your email confirmation URL and set the Site URL to the deployed vault page. Review email quotas, rate limits and storage usage before inviting a large audience. This pilot has no per-user storage quota.
- Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in Vercel and redeploy. Only a publishable key beginning with sb_publishable_ is accepted. Never enter a secret or service-role key.
- Sign up with a test email, confirm and sign in. Choose a test JSON and passphrase and press **Encrypt and save online**. Reload and sign in again. Download the encrypted file and restore it locally. Confirm another account sees no records. Delete the test backup.
- Account and timestamp metadata, encrypted sizes and record IDs are visible to the service. The page holds the access token in memory and lists the 50 most recent records. It does not sync drafts automatically. This account is separate from the Google comparison login.

[Supabase row security](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Publishable keys](https://supabase.com/docs/guides/getting-started/api-keys)
