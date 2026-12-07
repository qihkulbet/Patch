# QIHZZ PATCHER

Static HTML/CSS/JavaScript video-processing website.

## Run locally
Open `index.html` in a modern browser while connected to the internet. The FFmpeg engine is loaded from a CDN on first use.

## Deploy to Vercel
1. Upload the contents of this folder to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import that repository.
3. Framework Preset: **Other**.
4. Build Command: leave empty.
5. Output Directory: `.` (root).
6. Deploy.

## Features
- PATCH MODE: re-encodes selected video as MP4 (H.264/AAC) for playback compatibility.
- FPS SCALE MODE: outputs 30, 60, or 120 FPS using FFmpeg's `fps` filter.
- Video files are processed in the browser; they are not uploaded to an application server.

## Important limitations
- Processing depends on the device, browser memory, codec support, and video size. A phone may struggle with long or large videos; start with a short test clip.
- The first processing run downloads the FFmpeg engine from the CDN, so an internet connection is required.
- FPS conversion duplicates or drops frames; it does not create new motion like AI frame interpolation.
- This tool does not bypass platform moderation, copyright checks, or upload restrictions.
- Keep the page open until processing and download are complete.
