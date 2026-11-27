# AccessSpeak

AccessSpeak is a voice-first speech-practice prototype designed to make practice more visible for deaf and hard-of-hearing people who choose spoken communication.

## Run with Docker

```sh
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000). No API keys, `.env` file, or external backend are required. The container uses Python's built-in static file server.

## Try it

1. Pick a prompt or enter your own phrase.
2. Select a language for the prompt context.
3. Choose **Start speaking**, grant microphone access, and say the phrase. Choose **Finish practice** to see a visual check-in.
4. Open **My progress** to see locally stored practice sessions.

The microphone experience requires a secure browser context: HTTPS when hosted, or localhost for local development. If microphone access is unavailable, the rest of the prototype remains usable. Microphone audio is analysed in-browser and is not recorded, uploaded, or persisted. Progress is stored in this browser's local storage and can be cleared in Settings.

## What the prototype measures

The visual check-in uses basic Web Audio API measurements to illustrate voice activity, rough pitch movement, and detected pauses. It is not phoneme recognition, pronunciation scoring, or a clinical assessment. Pitch and rhythm estimates are intentionally presented as simple observations. The selected language currently changes the user's practice preference; prompts and interface copy remain primarily in English. A production version would require co-design with speech-language professionals and deaf and hard-of-hearing users, carefully validated language-specific speech models, and consent-led handling of voice data.

## Tech

- Semantic HTML, responsive CSS, and vanilla JavaScript
- Web Audio API microphone analysis (client-side)
- Browser local storage for opt-in practice history
- Docker Compose on port `3000`
