# Qur'an listening companion (version 2)

Paste a YouTube recitation link and press Play. You hear each ayah, then its translation read by a human narrator, then the next ayah. English or Urdu, after every ayah or every 3 or 5. No setup.

## How it finds a recitation
The app reads the video's title to get the surah and reciter, then plays that reciter from an open recitation library. It does not play or download the YouTube video. That is what allows screen-off and offline listening.
- A short list of reciters is included. For most, the recording may differ from the one in the video.
- Hussein Al-Azzam, Surah Ibrahim (https://youtu.be/24UhuAWlowM) was timed by matching each phrase to the text with speech recognition. The recording is the same length as the video, to the second.
- If a reciter is missing, the app offers the same surah by another reciter.

## Publish on GitHub Pages
Plain static files, no build step. Push with index.html at the root, add an empty .nojekyll file, turn on Pages. It must be opened from a web address, not as a file.

## Files
- `index.html`, `style.css`, `app.js`: screens and playback
- `match.js`: works out surah and reciter from a title. `mp3.js`: cuts recordings into exact ayahs
- `sw.js`: lets the app open without a connection
- `data/text/N.json`: per ayah [Arabic, English, Urdu]. `data/reciters/*.json`: where the audio is and when each ayah starts

## Sources and rights
- Recitations stream from mp3quran.net, quranicaudio.com, tarteel.ai and way2quran.com. Narration streams from everyayah.com (English: Ibrahim Walk; Urdu: Shamshad Ali Khan). No audio is stored in this folder. EveryAyah states no usage terms, so ask before sharing the app publicly.
- Arabic: QuranEnc.com. English: Saheeh International via Tanzil.net (non-commercial). Both from the quran-json package (CC BY 4.0). Urdu: Fateh Muhammad Jalandhry, from fawazahmed0/quran-api.
- Timings: Quran Ayah Timestamps by Quranically / Sandala Labs, CC BY 4.0, https://github.com/wsyedr/quran-ayah-timestamps (reduced to start times; one recording added).
- Fonts: Amiri Quran, Noto Nastaliq Urdu, Figtree (SIL Open Font License).
