# Beauty Chemistry Supabase CLI Installation and Authentication Preparation

## Environment

- Node.js: `v24.22.2`
- npm: `11.19.1`
- Operating system: Ubuntu 24.04.5 LTS
- Architecture: `x86_64`
- Docker: not required for CLI installation or authentication

## Official CLI compatibility

The official npm package `supabase` provides the Supabase CLI and an `supabase` binary.

The CLI package supports the following Linux architectures:

- Linux x64
- Linux arm64
- Linux x64 musl
- Linux arm64 musl

This Codespace uses Linux x64 with Node.js 24. Node.js 24 satisfies the CLI requirement of Node.js 20 or later.

The official project-local npm installation method is therefore supported:

```bash
npm install --save-dev supabase
```

For this repository, it was pinned to the tested stable package version:

```text
supabase 3.8.0
```

No arbitrary package or unrelated CLI package was used.

## Installation result

Supabase CLI was installed as a project dev dependency.

Verification:

```bash
npx supabase --version
```

Result:

```text
3.8.0
```

The package installation reported no npm vulnerabilities.

The repository package manifest now includes `supabase` under dev dependencies.

## Authentication preparation

The CLI login command is:

```bash
npx supabase login
```

In normal Codespaces use:

1. The owner runs `npx supabase login` privately in the terminal.
2. The CLI opens or prints a Supabase sign-in link.
3. The owner completes sign-in in their browser.
4. The browser/CLI flow stores the CLI session locally.
5. The owner returns to the terminal and waits for confirmation.

No access token or credential value was printed or requested by this preparation.

If a browser cannot open:

```bash
npx supabase login --no-browser
```

The owner follows the private link printed by the CLI and uses the verification session/code flow shown by the CLI.

Do not:

- Paste an access token into chat.
- Add an access token to `.env.example`.
- Add an access token to source code.
- Print the stored CLI credential.
- Run `supabase login --token` with a token written in shell history.

## Commands intentionally not run

The following remote operations were not performed:

- `npx supabase login`
- `npx supabase projects list`
- `npx supabase link`
- `npx supabase db push`
- Any migration or database command
- Any customer-data query

CLI authentication is intentionally left for the owner to complete interactively.

## Remote safety boundary

Before project linking or migration deployment:

1. The owner completes private CLI login.
2. Verify the account can access project `cmedsdequyetdoohlxed`.
3. Verify the project reference after linking.
4. Confirm migration history and remote schema read-only.
5. Obtain separate approval before any hosted write.

No remote project was linked or modified.

## Completion status

- CLI compatibility: PASS
- Project-local installation: PASS
- CLI version verification: PASS
- Login process prepared: PASS
- CLI authentication: NOT PERFORMED
- Project linking: NOT PERFORMED
- Remote operations: NOT PERFORMED

## Remote read-only preflight result

- CLI project-list command: FAILED
- Project `cmedsdequyetdoohlxed`: NOT VERIFIED
- CLI authentication: INVALID OR EXPIRED ACCESS SESSION
- Auth public settings: ACCESSIBLE
- Anonymous read-only public table check: 19 expected tables NOT FOUND
- Migration history: NOT VERIFIED
- Existing application structures: NOT VERIFIED BY CLI
- Database backup/recovery: NOT VERIFIED
- Local migration manifest comparison: NOT PERFORMED REMOTELY
- Remote writes: NONE
