# CalTracker

Snap a photo of a meal, get AI-estimated calories and macros, and build a daily logging habit. Built with Expo (SDK 57), Expo Router and the Explabs API (`gpt-6-luna`). Runs on iOS, Android and web.

## Setup

```bash
npm install
cp .env.example .env.local   # then set EXPLABS_API_KEY
npx expo start               # i = iOS, a = Android, w = web
```

The key is read only by the server-side API route (`src/app/api/analyze+api.ts`). It is never bundled into the app. In development, the native app's `fetch('/api/analyze')` goes to the dev server automatically.

## How it's organized

| Framework step | Where |
| --- | --- |
| **Core function**: photo → AI calories + macros | `capture.tsx` → `review.tsx` → `api/analyze+api.ts` (Explabs `gpt-6-luna` vision with structured output) |
| **Core loop**: log → progress fills → reward | `store/app-store.tsx` (`addEntry` works out what was unlocked), `components/celebration.tsx` |
| **Accessory features**: chart, calendar, log | `(tabs)/progress.tsx`, `components/charts.tsx` |
| **Surface area**: 6 screens | Welcome, Home, Progress, Settings, Capture, Review |
| **Retention hook**: reminders + streaks | `lib/notifications.ts` |

Screens are in `src/app/` (Expo Router: each file is a screen). Shared code is in `src/components`, `src/lib` and `src/store`.

### Rewards and streaks
- **Streak**: consecutive days with at least one logged meal. It stays alive until midnight.
- **Goal day**: calories within 85–110% of the target. **Protein goal**: at least 90% of the target.
- Every log shows a confetti card with haptics. Hitting a goal or a streak milestone (3, 7, 14, 30… days) gets a bigger celebration.

### Notifications
Local only, so no push server is needed. Every time data changes, the app re-plans the next 7 days: breakfast, lunch and dinner reminders (skipped once that meal is logged), an 8:30 PM "streak at risk" alert, and a morning "N-day streak!" message. Local notifications work in Expo Go. They aren't available on web.

### Data
Everything is stored on the device with AsyncStorage behind the `Repository` interface in `src/lib/storage.ts`. To move to a database, write another implementation of that interface. Meal thumbnails are saved to the document directory on native, and as small data URIs on web.

## Production notes
- Deploy the API route (for example with [EAS Hosting](https://docs.expo.dev/eas/hosting/introduction/)), and set the `origin` option on the `expo-router` plugin in `app.json` so native builds can reach it.
- The analyze route uses `claude-opus-5-5` with `effort: "medium"` and server-side refusal fallbacks.

## Checks

```bash
npx tsc --noEmit && npx expo lint && npx expo-doctor
```
