
# merabox-api

Simple yt-dlp wrapper API for MeraBox app.

## Features
- `POST /download` -> returns direct downloadable URLs using `yt-dlp -g`
- `POST /info` -> returns yt-dlp JSON metadata (`yt-dlp -j`)
- Optional API_KEY protection via env var
- Basic rate-limiting

## Deploy on Render
1. Create a new **Web Service** on Render.
2. Connect your GitHub and import this repository.
3. Set:
   - Build Command: `npm install`
   - Start Command: `node server.js`
   - Environment Variables:
     - `API_KEY` (your secret key)
     - (optional) `YT_DLP_PATH` if you installed yt-dlp in custom location
4. Deploy.

## Local setup
1. Install `yt-dlp`:
   - Linux/macOS: `python3 -m pip install -U yt-dlp`
   - Or download binary from https://github.com/yt-dlp/yt-dlp/releases
2. Install Node dependencies:
   ```bash
   npm install
   ```
3. Start server:
   ```bash
   node server.js
   ```

## Usage
```bash
curl -X POST https://your-render-url/download \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: YOUR_API_KEY' \
  -d '{ "url": "https://www.youtube.com/watch?v=..." }'
```

## Notes
- yt-dlp supports 1000+ sites including YouTube, Xvideos, Telegram links, and many file hosts.
- Do not stream large files through the server in production unless you handle bandwidth and costs.
- Ensure you comply with legal and platform terms of service.
