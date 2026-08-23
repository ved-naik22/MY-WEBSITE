import { useState } from "react";
import "./App.css";

const API_URL = "http://localhost:3001";

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(
    2,
    "0"
  )}`;
}

function App() {
  // -----------------------------------------
  // STATE
  // -----------------------------------------

  const [url, setUrl] = useState("");

  const [videoInfo, setVideoInfo] = useState(null);

  const [clipCount, setClipCount] = useState(5);
  const [clipDuration, setClipDuration] = useState(30);

  const [aspectRatio, setAspectRatio] = useState("9:16");

  const [clips, setClips] = useState([]);
  const [jobId, setJobId] = useState("");

  const [loadingInfo, setLoadingInfo] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const [error, setError] = useState("");

  // -----------------------------------------
  // LOAD VIDEO INFORMATION
  // -----------------------------------------

  const loadVideo = async () => {
    if (!url.trim()) {
      setError("Please paste a video URL.");
      return;
    }

    setError("");
    setVideoInfo(null);
    setClips([]);
    setJobId("");

    setLoadingInfo(true);

    try {
      const response = await fetch(`${API_URL}/api/video-info`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: url.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not load video information."
        );
      }

      setVideoInfo(data);
    } catch (err) {
      console.error("VIDEO INFO ERROR:", err);

      setError(
        err.message ||
          "Could not load video information. Check the URL and try again."
      );
    } finally {
      setLoadingInfo(false);
    }
  };

  // -----------------------------------------
  // GENERATE CLIPS
  // -----------------------------------------

  const generateClips = async () => {
    if (!url.trim()) {
      setError("Please paste a video URL.");
      return;
    }

    if (!videoInfo) {
      setError("Please load the video first.");
      return;
    }

    const count = Number(clipCount);
    const duration = Number(clipDuration);

    if (!Number.isInteger(count) || count < 1) {
      setError("Number of clips must be at least 1.");
      return;
    }

    if (!Number.isFinite(duration) || duration <= 0) {
      setError("Clip duration must be greater than 0.");
      return;
    }

    const totalRequested = count * duration;

    if (totalRequested > Number(videoInfo.duration)) {
      setError(
        `The requested clips need ${formatTime(
          totalRequested
        )}, but the video is only ${formatTime(
          videoInfo.duration
        )} long.`
      );
      return;
    }

    setError("");
    setClips([]);
    setJobId("");
    setGenerating(true);

    try {
      const response = await fetch(
        `${API_URL}/api/generate-clips`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },

          // IMPORTANT:
          // Backend expects "ratio", not "aspectRatio"
          body: JSON.stringify({
            url: url.trim(),
            clipCount: count,
            clipDuration: duration,
            ratio: aspectRatio,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Could not generate clips."
        );
      }

      // Save backend job ID.
      setJobId(data.jobId || "");

      // Convert backend clip format into frontend format.
      const formattedClips = (data.clips || []).map(
        (clip, index) => ({
          id: `${data.jobId}-${index + 1}`,

          number: clip.number || index + 1,

          start: Number(clip.start || 0),

          end: Number(
            clip.end || Number(clip.start || 0) + duration
          ),

          duration:
            Number(clip.end || 0) -
              Number(clip.start || 0) ||
            duration,

          file: clip.file,

          downloadUrl: clip.file,
        })
      );

      setClips(formattedClips);
    } catch (err) {
      console.error("CLIP GENERATION ERROR:", err);

      setError(
        err.message ||
          "Could not generate clips. Check the backend terminal."
      );
    } finally {
      setGenerating(false);
    }
  };

  // -----------------------------------------
  // DOWNLOAD ONE CLIP
  // -----------------------------------------

  const downloadClip = (clip, index) => {
    if (!clip.downloadUrl) {
      setError("Clip download URL is missing.");
      return;
    }

    setError("");

    const link = document.createElement("a");

    link.href = `${API_URL}${clip.downloadUrl}`;

    link.download = `ClipForge-Clip-${index + 1}.mp4`;

    document.body.appendChild(link);

    link.click();

    link.remove();
  };

  // -----------------------------------------
  // DOWNLOAD ALL
  // -----------------------------------------

  const downloadAll = () => {
    if (!clips.length) {
      setError("There are no clips to download.");
      return;
    }

    if (!jobId) {
      setError("Download job information is missing.");
      return;
    }

    setError("");
    setDownloadingAll(true);

    const downloadUrl =
      `${API_URL}/api/download-all/${jobId}`;

    const link = document.createElement("a");

    link.href = downloadUrl;

    link.download = "ClipForge-Clips.zip";

    document.body.appendChild(link);

    link.click();

    link.remove();

    // Give browser time to start the download.
    setTimeout(() => {
      setDownloadingAll(false);
    }, 1500);
  };

  // -----------------------------------------
  // RESET
  // -----------------------------------------

  const resetAll = () => {
    setUrl("");
    setVideoInfo(null);
    setClips([]);
    setJobId("");
    setError("");

    setClipCount(5);
    setClipDuration(30);
    setAspectRatio("9:16");
  };

  // -----------------------------------------
  // UI
  // -----------------------------------------

  return (
    <div className="app">

      {/* HEADER */}

      <header className="header">

        <div className="logo">

          <div className="logo-icon">
            C
          </div>

          <div>
            <h1>ClipForge</h1>

            <span>
              Personal Video Clipper
            </span>
          </div>

        </div>

        <div className="status">

          <span className="status-dot"></span>

          Local

        </div>

      </header>

      {/* MAIN */}

      <main className="container">

        {/* HERO */}

        <section className="hero">

          <h2>
            Turn long videos into clips.
          </h2>

          <p>
            Paste a video URL, choose the number,
            duration and frame ratio, then generate
            your clips automatically.
          </p>

        </section>

        {/* URL CARD */}

        <section className="card url-card">

          <label>
            Video URL
          </label>

          <div className="url-row">

            <input
              type="text"
              value={url}
              onChange={(e) =>
                setUrl(e.target.value)
              }
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  loadVideo();
                }
              }}
              placeholder="Paste your YouTube video URL here..."
              autoComplete="off"
            />

            <button
              className="primary-button"
              onClick={loadVideo}
              disabled={loadingInfo}
            >
              {loadingInfo
                ? "Loading..."
                : "Load Video"}
            </button>

          </div>

        </section>

        {/* ERROR */}

        {error && (
          <div className="error-box">
            ⚠️ {error}
          </div>
        )}

        {/* VIDEO INFORMATION */}

        {videoInfo && (

          <section className="card video-card">

            <div className="video-info">

              <div className="video-icon">
                ▶
              </div>

              <div>

                <h3>
                  {videoInfo.title}
                </h3>

                <p>
                  Duration:{" "}
                  <strong>
                    {formatTime(
                      videoInfo.duration
                    )}
                  </strong>
                </p>

              </div>

            </div>

          </section>

        )}

        {/* SETTINGS */}

        {videoInfo && (

          <section className="card settings-card">

            <h3>
              Clip Settings
            </h3>

            <div className="settings-grid">

              {/* NUMBER OF CLIPS */}

              <div className="setting">

                <label>
                  Number of clips
                </label>

                <input
                  type="number"
                  min="1"
                  max="100"
                  value={clipCount}
                  onChange={(e) => {

                    const value =
                      Number(e.target.value);

                    setClipCount(
                      Number.isFinite(value)
                        ? Math.max(1, value)
                        : 1
                    );

                  }}
                />

                <small>
                  {clipCount} clip
                  {clipCount !== 1
                    ? "s"
                    : ""}
                </small>

              </div>

              {/* CLIP DURATION */}

              <div className="setting">

                <label>
                  Clip duration
                </label>

                <div className="input-with-unit">

                  <input
                    type="number"
                    min="1"
                    max="3600"
                    value={clipDuration}
                    onChange={(e) => {

                      const value =
                        Number(e.target.value);

                      setClipDuration(
                        Number.isFinite(value)
                          ? Math.max(1, value)
                          : 1
                      );

                    }}
                  />

                  <span>
                    sec
                  </span>

                </div>

                <small>
                  {formatTime(
                    clipDuration
                  )}{" "}
                  per clip
                </small>

              </div>

              {/* RATIO */}

              <div className="setting">

                <label>
                  Frame ratio
                </label>

                <select
                  value={aspectRatio}
                  onChange={(e) =>
                    setAspectRatio(
                      e.target.value
                    )
                  }
                >

                  <option value="9:16">
                    9:16 — Vertical
                  </option>

                  <option value="16:9">
                    16:9 — Landscape
                  </option>

                  <option value="1:1">
                    1:1 — Square
                  </option>

                  <option value="4:5">
                    4:5 — Portrait
                  </option>

                </select>

                <small>
                  {aspectRatio}
                </small>

              </div>

            </div>

            {/* GENERATE */}

            <button
              className="generate-button"
              onClick={generateClips}
              disabled={generating}
            >

              {generating ? (

                <>
                  <span className="spinner"></span>

                  Generating clips...
                </>

              ) : (

                <>
                  ✦ Generate{" "}
                  {clipCount} Clips
                </>

              )}

            </button>

            {generating && (

              <p className="processing-text">

                Processing your video.
                Please wait...

              </p>

            )}

          </section>

        )}

        {/* CLIPS */}

        {clips.length > 0 && (

          <section className="clips-section">

            <div className="clips-header">

              <div>

                <h2>
                  Your Clips
                </h2>

                <p>

                  {clips.length} clips generated
                  {" • "}
                  {formatTime(
                    clipDuration
                  )} each
                  {" • "}
                  {aspectRatio}

                </p>

              </div>

              {/* DOWNLOAD ALL */}

              <button
                className="download-all-button"
                onClick={downloadAll}
                disabled={downloadingAll}
              >

                {downloadingAll
                  ? "Preparing ZIP..."
                  : "⬇ Download All Clips"}

              </button>

            </div>

            {/* CLIP GRID */}

            <div className="clips-grid">

              {clips.map(
                (clip, index) => (

                  <div
                    className="clip-card"
                    key={clip.id}
                  >

                    {/* PREVIEW */}

                    <div className="clip-preview">

                      <div className="play-icon">
                        ▶
                      </div>

                      <span className="clip-number">

                        Clip{" "}
                        {index + 1}

                      </span>

                      <span className="clip-duration">

                        {formatTime(
                          clip.duration
                        )}

                      </span>

                    </div>

                    {/* DETAILS */}

                    <div className="clip-details">

                      <div>

                        <strong>
                          Clip{" "}
                          {index + 1}
                        </strong>

                        <span>

                          {formatTime(
                            clip.start
                          )}

                          {" – "}

                          {formatTime(
                            clip.end
                          )}

                        </span>

                      </div>

                      <button
                        className="download-button"
                        onClick={() =>
                          downloadClip(
                            clip,
                            index
                          )
                        }
                        title="Download clip"
                      >
                        ⬇
                      </button>

                    </div>

                  </div>

                )
              )}

            </div>

            {/* RESET */}

            <button
              className="reset-button"
              onClick={resetAll}
            >
              Create another video
            </button>

          </section>

        )}

      </main>

      {/* FOOTER */}

      <footer>

        <span>
          ClipForge
        </span>

        <span>
          Personal use • Runs locally
          on your computer
        </span>

      </footer>

    </div>
  );
}

export default App;