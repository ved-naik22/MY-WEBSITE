import { useRef, useState } from "react";
import "./App.css";

function App() {
  const videoRef = useRef(null);
  const [videoURL, setVideoURL] = useState("");
  const [videoName, setVideoName] = useState("");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0);
  const [duration, setDuration] = useState(0);

  const handleVideoUpload = (event) => {
    const file = event.target.files[0];

    if (!file) return;

    const url = URL.createObjectURL(file);

    setVideoURL(url);
    setVideoName(file.name);
    setStart(0);
    setEnd(0);
  };

  const handleLoadedMetadata = () => {
    const video = videoRef.current;

    if (!video) return;

    setDuration(video.duration);
    setEnd(video.duration);
  };

  const formatTime = (seconds) => {
    if (!seconds || Number.isNaN(seconds)) return "00:00";

    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);

    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(
      2,
      "0"
    )}`;
  };

  const setStartFromVideo = () => {
    if (videoRef.current) {
      setStart(videoRef.current.currentTime);
    }
  };

  const setEndFromVideo = () => {
    if (videoRef.current) {
      setEnd(videoRef.current.currentTime);
    }
  };

  const clearVideo = () => {
    setVideoURL("");
    setVideoName("");
    setStart(0);
    setEnd(0);
    setDuration(0);
  };

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="logoIcon">✂</span>
          <span>ClipForge</span>
        </div>

        <span className="privateBadge">🔒 Personal • Local</span>
      </header>

      <main className="main">
        {!videoURL ? (
          <section className="uploadSection">
            <div className="hero">
              <div className="heroIcon">🎬</div>

              <h1>Turn long videos into clips.</h1>

              <p>
                Select a video, choose the exact section you want,
                and create your clip.
              </p>
            </div>

            <label className="uploadBox">
              <input
                type="file"
                accept="video/*"
                onChange={handleVideoUpload}
              />

              <div className="uploadIcon">↑</div>

              <h2>Drop your video here</h2>

              <p>or click to browse your computer</p>

              <span className="supported">
                MP4 • MOV • WebM • AVI
              </span>
            </label>
          </section>
        ) : (
          <section className="editor">
            <div className="editorTop">
              <div>
                <p className="eyebrow">VIDEO EDITOR</p>
                <h1>{videoName}</h1>
              </div>

              <button className="secondaryButton" onClick={clearVideo}>
                Choose another video
              </button>
            </div>

            <div className="videoCard">
              <video
                ref={videoRef}
                src={videoURL}
                controls
                onLoadedMetadata={handleLoadedMetadata}
              />
            </div>

            <div className="clipPanel">
              <div className="panelHeader">
                <div>
                  <p className="eyebrow">SELECT CLIP</p>
                  <h2>Choose the section to download</h2>
                </div>

                <div className="duration">
                  {formatTime(start)} → {formatTime(end)}
                </div>
              </div>

              <div className="rangeArea">
                <div className="rangeLabels">
                  <span>Start: {formatTime(start)}</span>
                  <span>End: {formatTime(end)}</span>
                </div>

                <input
                  type="range"
                  min="0"
                  max={duration}
                  step="0.1"
                  value={start}
                  onChange={(e) =>
                    setStart(Math.min(Number(e.target.value), end))
                  }
                />

                <input
                  type="range"
                  min="0"
                  max={duration}
                  step="0.1"
                  value={end}
                  onChange={(e) =>
                    setEnd(Math.max(Number(e.target.value), start))
                  }
                />
              </div>

              <div className="timeButtons">
                <button onClick={setStartFromVideo}>
                  Set start from current position
                </button>

                <button onClick={setEndFromVideo}>
                  Set end from current position
                </button>
              </div>

              <div className="clipInfo">
                <div>
                  <span>Clip length</span>
                  <strong>{formatTime(Math.max(0, end - start))}</strong>
                </div>

                <button className="downloadButton">
                  ↓ Download Clip
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer>
        <span>ClipForge</span>
        <span>Videos stay on your computer.</span>
      </footer>
    </div>
  );
}

export default App;