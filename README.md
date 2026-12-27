# Two Strangers Chapainawabganj

A starter MVP for global random one-to-one text and video chat.

## Run locally
1. Install Node.js 18 or newer.
2. In this folder run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000`

## Deploy
Deploy as a Node.js web service on Render, Railway, Fly.io, or a VPS. Set `PORT` if your host requires it. Use HTTPS in production: browsers require a secure context for camera/microphone access.

## Important limitations before public launch
This is a prototype, not a production-ready public chat service.
- Matching is in-memory and only works within one server process. Use Redis for multi-instance deployments and persistent queues.
- The demo has basic report/block events but no moderator dashboard, durable report storage, rate limits, account bans, or abuse detection.
- Video uses browser WebRTC and a public STUN server. For reliable global connectivity, configure TURN (for example coturn or a managed TURN provider), monitor bandwidth and costs.
- The video signaling example is intentionally minimal and should be load-tested and hardened before launch.
- Add a real age gate, privacy policy, terms, cookie notice if applicable, and a documented safety/moderation process. The 18+ checkbox/modal is not age verification.
- Add CAPTCHA, spam throttling, IP/session abuse controls, report review, block persistence, and emergency shutdown controls.
- Do not advertise anonymity or end-to-end security guarantees without a security review.
- Use a database/Redis and secure operational logging. Do not store message contents unless there is a clear need and disclosed retention policy.
- Configure `ALLOWED_ORIGIN` to your production domain instead of `*`.

## Architecture
- Express serves the frontend.
- Socket.IO pairs waiting users and relays chat messages / WebRTC signaling.
- Media flows peer-to-peer where network conditions allow.

## Brand
Display name: Two Strangers Chapainawabganj.
