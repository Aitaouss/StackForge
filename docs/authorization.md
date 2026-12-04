# User-management authorization

This policy applies to newly generated applications from the planned v1.7.0 release. See the [remediation guide](security-remediation.md) for existing applications.

StackForge generates two roles, USER and ADMIN. Public registration and accounts created through the management API start as USER. Dashboard and API-only projects support local administrator provisioning. Minimal has the same role field and USER default, while omitting user management, profile and password update routes, and the provisioning command.

The NestJS JWT guard authenticates the request and loads the account’s current database role. The role guard requires ADMIN for management operations. Changing the database role takes effect on the next request, including with a token issued before the change. Login, session retrieval, and profile update responses include the role; public registration, profile and management input contracts do not allow role assignment.

| Endpoint | Unauthenticated or invalid JWT | USER | ADMIN |
| --- | --- | --- | --- |
| `POST /auth/register` | Public | Creates a USER | Creates a USER |
| `POST /auth/login` | Public | Returns a token for valid credentials | Returns a token for valid credentials |
| `GET /auth/me` | 401 | Own session | Own session |
| `PATCH /auth/profile` | 401 | Own name or email | Own name or email |
| `PATCH /auth/password` | 401 | Own password with current-password verification | Own password with current-password verification |
| `GET /users` | 401 | 403 | List accounts |
| `POST /users` | 401 | 403 | Create a USER |
| `GET /users/:id` | 401 | 403 | Read an account |
| `PATCH /users/:id` | 401 | 403 | Change an account’s name, email or password |
| `DELETE /users/:id` | 401 | 403 | Delete another account. Self-deletion returns 400. |

Invalid login credentials return 401. Management requests with valid USER credentials return 403, and the frontend keeps the session signed in. Minimal exposes only register, login and session retrieval from this table. Generic generated resource endpoints require authentication and allow authenticated users to share records. They do not enforce tenant isolation or per-record ownership.

## Create your first administrator

From your generated workspace root, point the API’s `DATABASE_URL` at the intended database and apply migrations. For development, run `pnpm run db:setup`. For deployment, apply reviewed migrations with `pnpm --filter @my-app/api run db:deploy` and generate the Prisma client with `pnpm --filter @my-app/api run db:generate`. Replace `@my-app/api` with the API package’s `name` from `apps/api/package.json`.

Then run:

```bash
pnpm --filter @my-app/api admin:create
```

Use an interactive terminal. The command prompts for a name, unused email address, and hidden password. It hashes the password before storing it. It rejects duplicate addresses and does not promote existing users. There are no default administrator credentials or automatic first-user promotion.

In the Dashboard, ADMIN accounts see User management in the desktop navigation and mobile account menu. Regular accounts keep access to the dashboard and permitted resources but see an access-denied state at `/dashboard/users`. The API independently enforces the role requirement.
