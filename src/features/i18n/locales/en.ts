// English is the source of every string. To translate: copy this file to ar.ts / ha.ts / yo.ts, translate the
// values (never the keys), and register it in useT.ts. Missing keys fall back to English one by one.
export const en = {
  "welcome.title": "Before you record",
  "welcome.intro":
    "Five quick tips for clear recordings. You can read them again any time in Settings.",
  "tip.placement.title": "Put the phone near the speaker",
  "tip.placement.body":
    "About one to two metres away, microphone facing the speaker, on something steady. Do not hold it.",
  "tip.noise.title": "Stay away from fans and loudspeakers",
  "tip.noise.body":
    "Fans, air conditioners and traffic fill a recording with noise. A loudspeaker right next to the phone can cause a howl.",
  "tip.mic.title": "A clip-on or USB microphone is better",
  "tip.mic.body":
    "If you have one, plug it in before you start. The app shows which microphone is in use.",
  "tip.battery.title": "Allow background recording",
  "tip.battery.body":
    "Many phones stop apps to save battery. Follow the steps in Settings, Keep recording reliable, once.",
  "tip.check.title": "Do a 10-second sound check",
  "tip.check.body":
    "Record a few seconds, listen back, and see whether the level is right before the lecture starts.",
  "welcome.soundCheck": "Do a sound check",
  "welcome.start": "Start recording",

  "soundcheck.title": "Sound check",
  "soundcheck.intro":
    "Speak, or let the speaker talk, for 10 seconds. Then listen back.",
  "soundcheck.start": "Start the 10-second check",
  "soundcheck.recording": "Recording... keep talking",
  "soundcheck.again": "Check again",
  "soundcheck.play": "Play it back",
  "soundcheck.stop": "Stop playback",
  "soundcheck.busy":
    "A recording is running. Finish it before doing a sound check.",
  "soundcheck.noMic":
    "The microphone is blocked. Open Android Settings, Apps, Da'wahTube Recorder, Permissions, and allow Microphone.",
  "soundcheck.tooShort": "Not enough sound to judge. Try again.",
  "soundcheck.verdict.good": "The level looks good.",
  "soundcheck.verdict.silent":
    "No sound was picked up. Is the microphone covered, muted or blocked?",
  "soundcheck.verdict.tooQuiet":
    "Too quiet. Move the phone closer to the speaker.",
  "soundcheck.verdict.tooLoud":
    "Too loud and distorted. Move the phone further from the speaker or loudspeaker.",
  "soundcheck.verdict.noisy":
    "A lot of background noise. Move away from fans, traffic or humming equipment.",

  "share.title": "Shared with Da'wahTube Recorder",
  "share.none": "Nothing to import.",
  "share.import_one": "Import {count} audio file",
  "share.import_other": "Import {count} audio files",
  "share.resolving": "Reading what was shared...",
  "share.done": "Open the library",
  "share.waiting": "A shared audio file is waiting to be imported.",
  "share.review": "Review shared files",

  "import.button": "Import audio file",
  "import.summary_one": "Imported {count} recording.",
  "import.summary_other": "Imported {count} recordings.",
  "import.noUpload":
    "Saved on this phone. Uploading this type of file needs a server update first.",
  "import.badFormat":
    "This file is not a supported audio format. You can import AAC, M4A and WhatsApp or Telegram voice notes.",
  "import.empty": "The file is empty or could not be read.",
  "import.storage": "Not enough free storage to import this file.",
  "import.length": "Could not read the length of this file.",

  "pin.enter": "Enter your PIN",
  "pin.choose": "Choose a 4-digit PIN",
  "pin.again": "Enter the PIN again",
  "pin.mismatch": "The two PINs did not match. Try again.",
  "pin.wrong": "Wrong PIN.",
  "pin.locked": "Too many wrong tries. Wait {seconds} seconds.",
  "pin.explain":
    "A PIN keeps other people on a shared phone out of Settings. It does not protect your recordings if someone has your phone and password.",
} as const;
