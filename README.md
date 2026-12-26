# ModacoutureERP

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.0.4.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## API and access

For local development, `apiBaseUrl` in `src/environments/environment.ts` matches the documented gateway origin, `http://localhost:5000`. Start the User Service, Sampling Service, and gateway with their Development HTTP profiles. The gateway must allow the Angular frontend origin through CORS. For deployment, set `apiBaseUrl` to the deployed gateway origin and use HTTPS.

Access and refresh tokens are stored in browser session storage until sign-out, tab closure, or refresh failure. JavaScript running on the page can access them, so protect the application against XSS. Existing sessions without a refresh token must sign in again. Access tokens are refreshed automatically and refresh tokens are rotated; if refresh fails or its response is lost, sign in again. Refreshes are coordinated within a tab; duplicating a tab can copy its single-use token and require one tab to sign in again. Signing out clears the local session immediately and attempts to revoke the current refresh token; the access token remains valid until it expires. The user-management screen is shown for `ADMIN` and `SUPER ADMIN`; Sampling is available to `ADMIN`, `SUPER ADMIN`, and `EXECUTIVES`. The backend must independently enforce authorization on every protected endpoint; client-side checks are not a security boundary.

## Application structure

The shared page layout is in `src/app/layout`, with separate `header` and `footer` folders; login and user management are in `src/app/features`, each with its own template and styles. Authentication and user-management services are in `src/app/services`. Shared styles are in `src/styles.css`.

The UI uses NG-ZORRO components. Their shared and component styles are configured in `angular.json`; add the corresponding component stylesheet there when introducing another NG-ZORRO component.

The Sampling feature has separate folders for Master Data CRUD, Samples, Bulk Orders, and the Tracker under `src/app/features/sampling`.

Sampling tables search and page through the API. Open a sample's History / decisions / images to view its history and upload or view JPEG/PNG images (up to 10 MiB); administrators can also delete images. Approved or archived samples cannot have images added or removed.

Feedback uses dismissible NG-ZORRO notifications in the top-right corner; their styles are imported in `src/styles.css`.

Administrators can use the User Management menu to access Users (including role assignment), Roles, and User Register. Registration uses the existing API without changing the administrator's session. The backend must enforce administrator-only registration and role management.

The header displays the full name from the user list for administrators when available, and otherwise displays the account email.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
