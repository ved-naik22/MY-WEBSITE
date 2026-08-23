const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

const ffmpegPath = "ffmpeg";
const ytDlpPath = "yt-dlp";

const clipsRoot = path.join(__dirname, "clips");

if (!fs.existsSync(clipsRoot)) {
  fs.mkdirSync(clipsRoot, { recursive: true });
}

function runCommand(command, args) {
  return new Promise((resolve, reject) => {
    console.log("\nRunning:");
    console.log(command, args.join(" "));

    execFile(
      command,
      args,
      {
        windowsHide: true,
        maxBuffer: 1024 * 1024 * 20,
      },
      (error, stdout, stderr) => {
        if (error) {
          console.error(stderr || error.message);
          reject(new Error(stderr || error.message));
          return;
        }

        resolve(stdout);
      }
    );
  });
}

/* =========================================
   HEALTH CHECK
========================================= */

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "ClipForge backend is running",
  });
});

/* =========================================
   VIDEO INFORMATION
========================================= */

app.post("/api/video-info", async (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({
      error: "Video URL is required.",
    });
  }

  try {
    console.log("\nGetting video information...");

    const output = await runCommand(ytDlpPath, [
      "--dump-single-json",
      "--no-playlist",
      "--no-warnings",
      url,
    ]);

    const info = JSON.parse(output);

    res.json({
      title: info.title || "Video",
      duration: Number(info.duration || 0),
      thumbnail: info.thumbnail || "",
    });
  } catch (error) {
    console.error("VIDEO INFO ERROR:", error);

    res.status(500).json({
      error: "Could not load video information.",
    });
  }
});

/* =========================================
   GENERATE SEQUENTIAL CLIPS
========================================= */

app.post("/api/generate-clips", async (req, res) => {
  const {
    url,
    clipCount,
    clipDuration,
    ratio = "16:9",
  } = req.body;

  if (!url) {
    return res.status(400).json({
      error: "Video URL is required.",
    });
  }

  const count = Number(clipCount);
  const duration = Number(clipDuration);

  if (!Number.isInteger(count) || count < 1 || count > 100) {
    return res.status(400).json({
      error: "Clip count must be between 1 and 100.",
    });
  }

  if (!Number.isFinite(duration) || duration <= 0) {
    return res.status(400).json({
      error: "Clip duration must be greater than 0.",
    });
  }

  const validRatios = ["16:9", "9:16", "1:1", "4:5"];

  if (!validRatios.includes(ratio)) {
    return res.status(400).json({
      error: "Invalid frame ratio.",
    });
  }

  const jobId = `${Date.now()}-${Math.random()
    .toString(36)
    .substring(2, 8)}`;

  const jobDir = path.join(clipsRoot, jobId);

  fs.mkdirSync(jobDir, { recursive: true });

  console.log("\n======================================");
  console.log("CLIPFORGE GENERATION STARTED");
  console.log("URL:", url);
  console.log("JOB:", jobId);
  console.log("CLIPS:", count);
  console.log("DURATION:", duration);
  console.log("RATIO:", ratio);
  console.log("======================================");

  try {
    /* -------------------------------
       Get video information
    -------------------------------- */

    console.log("\nGetting video information...");

    const infoOutput = await runCommand(ytDlpPath, [
      "--dump-single-json",
      "--no-playlist",
      "--no-warnings",
      url,
    ]);

    const info = JSON.parse(infoOutput);

    const videoDuration = Number(info.duration || 0);

    console.log("Title:", info.title);
    console.log("Video duration:", videoDuration);

    if (!videoDuration) {
      throw new Error("Could not determine video duration.");
    }

    /* -------------------------------
       Make sure requested clips fit
    -------------------------------- */

    const totalRequested = count * duration;

    if (totalRequested > videoDuration) {
      return res.status(400).json({
        error: `The requested clips need ${totalRequested} seconds, but the video is only ${videoDuration} seconds long.`,
      });
    }

    /* -------------------------------
       Download source
    -------------------------------- */

    const sourceBase = path.join(jobDir, "source");

    console.log("\nDownloading source video...");

    await runCommand(ytDlpPath, [
      "--no-playlist",
      "--no-warnings",

      // Let yt-dlp choose a compatible format.
      "-f",
      "bv*+ba/b",

      "--merge-output-format",
      "mp4",

      "-o",
      `${sourceBase}.%(ext)s`,

      url,
    ]);

    const sourceFiles = fs
      .readdirSync(jobDir)
      .filter(
        (file) =>
          file.startsWith("source.") &&
          !file.endsWith(".part")
      );

    if (sourceFiles.length === 0) {
      throw new Error("Downloaded source video was not found.");
    }

    const sourceFile = path.join(jobDir, sourceFiles[0]);

    console.log("Source:", sourceFile);

    /* -------------------------------
       Create clips
       SEQUENTIAL - NOT RANDOM
    -------------------------------- */

    const clips = [];

    console.log("\nCreating sequential clips...");

    for (let i = 0; i < count; i++) {
      const start = i * duration;

      const clipNumber = i + 1;

      const outputFile = path.join(
        jobDir,
        `clip-${String(clipNumber).padStart(2, "0")}.mp4`
      );

      console.log(
        `Creating clip ${clipNumber}: ${start}s -> ${
          start + duration
        }s`
      );

      const videoFilters = [];

      /* -------------------------------
         Frame ratios
      -------------------------------- */

      if (ratio === "9:16") {
        videoFilters.push(
          "crop=ih*9/16:ih"
        );
      }

      if (ratio === "1:1") {
        videoFilters.push(
          "crop=ih:ih"
        );
      }

      if (ratio === "4:5") {
        videoFilters.push(
          "crop=ih*4/5:ih"
        );
      }

      const args = [
        "-y",

        "-ss",
        String(start),

        "-i",
        sourceFile,

        "-t",
        String(duration),
      ];

      if (videoFilters.length > 0) {
        args.push(
          "-vf",
          videoFilters.join(",")
        );
      }

      args.push(
        "-c:v",
        "libx264",

        "-preset",
        "veryfast",

        "-crf",
        "23",

        "-c:a",
        "aac",

        "-movflags",
        "+faststart",

        outputFile
      );

      await runCommand(ffmpegPath, args);

      clips.push({
        number: clipNumber,
        start,
        end: start + duration,
        file: `/api/clip/${jobId}/${path.basename(
          outputFile
        )}`,
      });
    }

    /* -------------------------------
       Delete source
    -------------------------------- */

    try {
      fs.unlinkSync(sourceFile);
    } catch (e) {
      console.log("Could not delete source:", e.message);
    }

    console.log("\n======================================");
    console.log("CLIP GENERATION COMPLETE");
    console.log("CLIPS:", clips.length);
    console.log("======================================");

    res.json({
      success: true,
      jobId,
      title: info.title || "Video",
      duration: videoDuration,
      ratio,
      clips,
    });
  } catch (error) {
    console.error("\n======================================");
    console.error("CLIP GENERATION ERROR");
    console.error(error);
    console.error("======================================");

    try {
      if (fs.existsSync(jobDir)) {
        fs.rmSync(jobDir, {
          recursive: true,
          force: true,
        });
      }
    } catch (cleanupError) {
      console.error(
        "Cleanup error:",
        cleanupError.message
      );
    }

    res.status(500).json({
      error:
        "Could not generate clips. Check the backend terminal for details.",
    });
  }
});

/* =========================================
   DOWNLOAD INDIVIDUAL CLIP
========================================= */

app.get("/api/clip/:jobId/:filename", (req, res) => {
  const { jobId, filename } = req.params;

  const safeFilename = path.basename(filename);

  const filePath = path.join(
    clipsRoot,
    jobId,
    safeFilename
  );

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({
      error: "Clip not found.",
    });
  }

  res.download(
    filePath,
    safeFilename,
    (error) => {
      if (error) {
        console.error(
          "Download error:",
          error.message
        );
      }
    }
  );
});

/* =========================================
   DOWNLOAD ALL CLIPS AS ZIP
========================================= */

app.get("/api/download-all/:jobId", async (req, res) => {
  const { jobId } = req.params;

  const jobDir = path.join(
    clipsRoot,
    path.basename(jobId)
  );

  if (!fs.existsSync(jobDir)) {
    return res.status(404).json({
      error: "Job not found.",
    });
  }

  const zipFile = path.join(
    clipsRoot,
    `${jobId}.zip`
  );

  try {
    await runCommand("powershell.exe", [
      "-NoProfile",
      "-Command",
      `Compress-Archive -Path '${jobDir}\\*.mp4' -DestinationPath '${zipFile}' -Force`,
    ]);

    res.download(
      zipFile,
      "ClipForge-Clips.zip",
      (error) => {
        if (error) {
          console.error(
            "ZIP download error:",
            error.message
          );
        }
      }
    );
  } catch (error) {
    console.error("ZIP ERROR:", error);

    res.status(500).json({
      error: "Could not create ZIP file.",
    });
  }
});

/* =========================================
   ROOT
========================================= */

app.get("/", (req, res) => {
  res.send("ClipForge backend is running.");
});

/* =========================================
   START SERVER
========================================= */

app.listen(PORT, () => {
  console.log("\n======================================");
  console.log("ClipForge backend running at:");
  console.log(`http://localhost:${PORT}`);
  console.log("======================================\n");
});