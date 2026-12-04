# Secure admin API — Studio Mahart

The admin panel remains hosted on GitHub Pages. This Worker is the only component allowed to write to `data/videos.json`.

## Deployed Worker

- Worker: `studio-mahart-api`
- Endpoint: https://studio-mahart-api.superjavad14.workers.dev
- Health check: https://studio-mahart-api.superjavad14.workers.dev/health
- Allowed browser origin: https://superjavad14-spec.github.io

## Required Worker secrets

In Cloudflare Dashboard → Workers & Pages → studio-mahart-api → Settings → Variables and Secrets, add these as **Secret** values:

- `GH_TOKEN`: Fine-grained GitHub PAT restricted to `superjavad14-spec/Studio-mahart`, with Contents: Read and write.
- `Panel_Password`: the existing admin password intended for the control room.
- `SESSION_SECRET`: already generated and stored as a Worker secret during deployment. Do not replace it unless you intend to invalidate active sessions.

The GitHub repository's Actions secrets are separate from Cloudflare Worker secrets. They cannot be read by the Worker, so `GH_TOKEN` and `Panel_Password` must also be added to the Worker itself. Never place either value in source code or browser JavaScript.

## API behavior

- `POST /api/login`: verifies `Panel_Password` and returns a six-hour signed session token.
- `GET /api/videos`: reads `data/videos.json` from the default branch.
- `PUT /api/videos`: validates the submitted list and commits the replacement JSON to `main`.

The browser stores the short-lived session token in sessionStorage. The GitHub token remains inside the Worker. Only the exact GitHub Pages origin is allowed by CORS.

## Notes

- Deleting a video removes its record from `data/videos.json`; it does not delete the video file from Google Drive, OneDrive, or another hosting provider.
- The public website's video catalog remains public, as expected for GitHub Pages.
- Before first use, add the two required Worker secrets above and verify the health endpoint.
