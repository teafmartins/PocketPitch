# PocketPitch v0.1.2
Original mobile-first arcade football prototype. Portrait full-pitch 90-degree orthographic 3D view, tiny stylized players, local practice and private real-time matches. UI in Portuguese.

## Visual concepts

These original images show the intended visual direction, not screenshots of the current playable prototype. The smaller-player concept is the approved direction.

<table>
  <tr><th>Approved gameplay direction</th><th>Initial concept</th></tr>
  <tr>
    <td><img src="docs/images/gameplay-concept.webp" alt="PocketPitch visual concept with small players and full vertical pitch" width="300"></td>
    <td><img src="docs/images/initial-concept.webp" alt="Early PocketPitch visual concept" width="300"></td>
  </tr>
</table>

[Play the current prototype](https://pocketpitch.onrender.com/)

## Local setup (Node 22.12+ or 24, npm)
```sh
npm ci
npm test
npm run build
npm start
```
Open http://localhost:3001. Other phones on the same LAN can open http://<server-LAN-IP>:3001 (allow TCP 3001 through firewall). Create a private room on one device; join its six-character code on the others. The creator starts the match; bots fill remaining positions. Individual practice runs completely locally and does not need a connection.

For development: run npm run server and npm run dev in separate terminals. Vite proxies Socket.IO to port 3001.

## Render (free, all-in-one)
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/teafmartins/PocketPitch)

The included `render.yaml` Blueprint creates a single free Node.js web service in Frankfurt, serving the game and Socket.IO using the same domain. Review the selected plan before approving deployment. Render provides the port and HTTPS; no separate frontend URL or database is required. Automatic deployments follow commits to main when the repository is connected. Free service can sleep after inactivity and a restart clears in-memory rooms. This is a test deployment, not production.

## Vercel frontend + persistent Node backend
1. Create a GitHub repository and push these source files (not node_modules/dist).
2. On the backend host run npm ci and npm run build, then run node server/index.mjs as a persistent service. PORT defaults to 3001. Health endpoint: /health.
3. Put it behind HTTPS with a WebSocket-capable reverse proxy or Cloudflare Tunnel; e.g. https://game.example.net. Do not expose a bare unencrypted websocket from the HTTPS frontend.
4. Import repository into Vercel as a Vite project. Set frontend environment variable VITE_GAME_SERVER_URL=https://game.example.net before building. Redeploy after changing it.
5. On the backend set ALLOWED_ORIGINS to the exact Vercel frontend origin(s), comma-separated (no trailing slash). Restart backend. Same-origin connections are allowed by default. Configure preview origins explicitly if needed.
6. Verify health check, create/join from two devices, and check latency/FPS in the game via the gear icon. The Vercel deployment is frontend only, not a long-running game server.

Docker alternative: docker build -t pocketpitch . ; docker run --rm -p 3001:3001 -e ALLOWED_ORIGINS=https://your-project.vercel.app pocketpitch

## Controls
Touch joystick: move. A loose ball or pass is controlled on contact; the ball follows the player's feet until a pass, shot or successful opponent tackle. Near ball: pass / hold and release shot. Away from ball: hold sprint / attempt tackle. Keyboard: WASD or arrows, Shift sprint, J pass, K or Space hold to shoot. Each team sees its own goal at the bottom. Gear toggles diagnostics. Back button leaves the match.

## Visual update
V0.1.2 features a dark green pitch with 12 mowing stripes, four three-tier stands and a deterministic low-poly crowd. Static hardware instancing keeps crowd rendering efficient where supported, with a reduced-crowd fallback. The camera fits the whole stadium in portrait and landscape.

## Architecture / current limitations
Babylon.js WebGL rendering, client prediction and smoothing, Socket.IO transport, authoritative 60 Hz simulation and 30 Hz snapshots. Custom lightweight deterministic planar ball/player physics rather than Havok/Rapier at this stage. No jump/airborne ball yet. The initial prototype uses primitive 3D characters, not the concept-art models. No music, production character art, automatic reconnect into active matches, QR codes, persistent accounts, tournaments, or gamepad yet. When disconnected, a bot takes the place of a player in a running room. Room data is in memory; restart removes matches. No real-device FPS benchmark has been performed. Public production deployment needs additional load/security testing, rate limits and operational monitoring.

Tests: npm test verifies game logic and starts two actual WebSocket clients to confirm room creation, joining, starting and movement replication. The browser build is checked by npm run build.
