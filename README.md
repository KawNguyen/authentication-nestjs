<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ bun install
```

## Compile and run the project

```bash
# development
$ bun run start

# watch mode
$ bun run start:dev

# production mode
$ bun run start:prod
```

## Run tests

```bash
# unit tests
$ bun run test

# e2e tests
$ bun run test:e2e

# test coverage
$ bun run test:cov
```

## Realtime chat

Socket.IO uses the `/ws` namespace. Conversation, message, friend, and online
presence gateways are in `src/modules/real-time`. Call signaling and the
LiveKit token endpoint are owned by `src/modules/call`; call events use the same
`/ws` namespace. Existing conversation, message, and friend event names are
unchanged.

Clients can emit `online.friends` to get the current accepted friends' presence:

```json
[{ "userId": "friend-uuid", "online": true }]
```

The server emits `online.status` to accepted friends when a user's presence
changes, with payload `{ "userId": "user-uuid", "online": true }`. A user is
considered offline only after their last connected socket disconnects.

## One-to-one audio and video calls

The chat header starts a peer-to-peer WebRTC voice or video call in direct
conversations.
The `/ws` Socket.IO namespace relays `call.invite`, `call.answer`, `call.ice`,
`call.reject`, and `call.end` signaling events; the server verifies direct-chat
membership before relaying them. These calls remain separate from group calls.

Voice calls request microphone access only. Video calls request camera and
microphone access and show camera controls. Both use Google's public STUN server
for ICE discovery. Production deployments should configure a TURN service for
users whose networks block direct peer connections. Calls require a secure
context (HTTPS, or localhost during development).

Incoming calls do not change the current route. Conversation members see an
active-call indicator in the conversation list and can open that conversation
to answer or join. Completed, declined, and missed calls are saved as call
messages in the conversation history.

## Group audio and video calls

Group calls use LiveKit Cloud as the SFU. Create a LiveKit Cloud project and
configure these backend environment variables:

```text
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-api-key
LIVEKIT_API_SECRET=your-api-secret
```

The API secret must remain on the backend. The authenticated
`POST /api/v1/conversations/:conversationId/calls/token` endpoint verifies
group membership before issuing a room-scoped token. Group call signaling is
managed in backend memory, so run one backend instance unless the signaling
state is moved to a shared store. LiveKit Cloud's free-plan limits and pricing
can change; check [LiveKit pricing](https://livekit.com/pricing) for current
quotas.

## Conversation preferences

Authenticated members can update their own pin and mute preferences with
`PATCH /api/v1/conversations/:conversationId/preferences`:

```json
{ "isMuted": true, "isPinned": false }
```

The endpoint only changes the requesting member's preferences and returns the
updated conversation-member record. Pinned conversations appear before
unpinned conversations in the chat sidebar.

## Image uploads

Images are saved on the backend disk under `uploads/` by default. Set
`UPLOAD_DIR` to a persistent writable directory when deploying the backend.
Uploads accept JPEG, PNG, WebP, or GIF files up to 10 MB.

- `PATCH /api/v1/user/me/profile` accepts multipart fields `username` and/or
  `file` to update the signed-in user's name, avatar, or both in one request.
  The response contains the updated user.
- `POST /api/v1/user/me/avatar` with multipart field `file` saves the signed-in
  user's avatar and returns the updated user.
- `POST /api/v1/conversations/:conversationId/images` with multipart field
  `file` saves an image for a conversation and returns `content`, `type`, and
  `fileName` fields suitable for creating an image message.
- `POST /api/v1/conversations/:conversationId/avatar` with multipart field
  `file` updates a group avatar. Owners and admins can change it; only the
  group owner can promote or demote members through the conversation role API.

User avatar URLs are public. Group avatar and conversation image URLs require
an authenticated conversation member.

## Google sign-in

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the backend environment.
In Google Cloud Console, add this authorized redirect URI to the OAuth client:

```text
<BASE_URL>/api/v1/auth/oidc/google/callback
```

`BASE_URL` must be the public backend URL, and `FRONTEND_URL` must be the
frontend origin. The frontend's `VITE_BE_URL` must point to the same backend.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ bun install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

To add it to this project:

```bash
$ bun install @nestjs/observe
```

Then follow the [setup guide](https://docs.nestjs.com/observability/overview) - it takes a single import and an app key.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
