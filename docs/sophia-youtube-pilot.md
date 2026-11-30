# Sophia YouTube preview pilot
Stable preview: https://eyagencia-git-feat-sophia-podcast-gemini-tts-velo-delivery.vercel.app/api/sophia/youtube/status
Google callback: https://eyagencia-git-feat-sophia-podcast-gemini-tts-velo-delivery.vercel.app/api/sophia/youtube/callback
The status page identifies which existing client ID is being used in the Velo API GMB project. Register the exact callback on that client; no change to production redirect URIs.
Uses existing GOOGLE_GBP_CLIENT_ID and SECRET unless dedicated SOPHIA_YOUTUBE_CLIENT_ID and SECRET configured. State + PKCE, offline consent, exact channel verification, AES-256-GCM refresh-token encryption, short-lived HttpOnly session. No tokens returned to browser. Preview only.
SOPHIA_YOUTUBE_PILOT_ENABLED=true permits one user-approved public upload of the exact SHA-256 pilot file. If a matching approved Sanity file URL is configured in SOPHIA_YOUTUBE_PILOT_ASSET_URL, the callback automatically submits it. Otherwise the connected user can ingest the original MP4 once through the agent; all publishing is through YouTube API, not Studio. Actual response privacy and ID must be checked. Ambiguous responses require reconciliation, no automatic retry.
No recurring podcast publishing or production OAuth until reviewed. OAuth verification, actual channel access and potential platform restrictions remain to validate.
