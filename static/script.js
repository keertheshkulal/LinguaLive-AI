const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const saveBtn = document.getElementById("saveBtn");
const clearBtn = document.getElementById("clearBtn");
const transcript = document.getElementById("transcript");
const statusText = document.getElementById("status");
const historyBox = document.getElementById("history");

let recording = false;
let recorder;
let stream;
let timer;
let pending = Promise.resolve();

async function api(url, options = {}) {
    const response = await fetch(url, options);

    if (!response.ok) {
        throw new Error("Request failed: " + response.status);
    }

    return response.json();
}

async function transcribeAudio(blob) {
    const formData = new FormData();
    formData.append("audio", blob, "recording.webm");

    const result = await api("/transcribe", {
        method: "POST",
        body: formData
    });

    if (result.text.trim()) {
        transcript.value +=
            (transcript.value.trim() ? " " : "") +
            result.text.trim();
    }
}

function recordChunk() {
    if (!recording) return;

    const chunks = [];

    recorder = new MediaRecorder(stream, {
        mimeType: "audio/webm"
    });

    recorder.ondataavailable = event => {
        if (event.data.size > 0) {
            chunks.push(event.data);
        }
    };

    recorder.onstop = () => {
        const blob = new Blob(chunks, {
            type: "audio/webm"
        });

        if (blob.size > 0) {
            pending = pending.then(async () => {
                statusText.textContent =
                    "AI processing audio...";

                await transcribeAudio(blob);

                statusText.textContent = recording
                    ? "Listening..."
                    : "Transcription completed";
            }).catch(error => {
                statusText.textContent = error.message;
            });
        }

        if (recording) {
            recordChunk();
        } else {
            stream.getTracks().forEach(track => track.stop());

            pending.then(() => {
                startBtn.disabled = false;
                saveBtn.disabled = false;
                clearBtn.disabled = false;
            });
        }
    };

    recorder.start();

    timer = setTimeout(() => {
        if (recorder.state === "recording") {
            recorder.stop();
        }
    }, 5000);
}

startBtn.onclick = async () => {
    try {
        stream = await navigator.mediaDevices.getUserMedia({
            audio: true
        });

        recording = true;
        startBtn.disabled = true;
        stopBtn.disabled = false;
        saveBtn.disabled = true;
        clearBtn.disabled = true;

        statusText.textContent = "Listening...";
        recordChunk();

    } catch (error) {
        recording = false;

        if (stream) {
            stream.getTracks().forEach(track => track.stop());
        }

        startBtn.disabled = false;
        stopBtn.disabled = true;
        saveBtn.disabled = false;
        clearBtn.disabled = false;

        statusText.textContent =
            "Microphone error: " + error.message;
    }
};

stopBtn.onclick = () => {
    recording = false;
    clearTimeout(timer);

    if (recorder && recorder.state === "recording") {
        recorder.stop();
    }

    stopBtn.disabled = true;
    statusText.textContent = "Finishing transcription...";
};

saveBtn.onclick = async () => {
    const text = transcript.value.trim();

    if (!text) {
        alert("No transcription to save.");
        return;
    }

    try {
        await api("/history", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ text })
        });

        statusText.textContent = "Saved successfully!";
        await loadHistory();

    } catch (error) {
        alert(error.message);
    }
};

clearBtn.onclick = () => {
    transcript.value = "";
    statusText.textContent = "Ready to record";
};

async function loadHistory() {
    try {
        const records = await api("/history");

        historyBox.replaceChildren();

        document.getElementById("count").textContent =
            records.length;

        if (records.length === 0) {
            historyBox.textContent =
                "No saved transcriptions yet.";
        }

        records.forEach(record => {
            const div = document.createElement("div");
            div.className = "record";

            const text = document.createElement("p");
            text.textContent = record.text;

            const date = document.createElement("small");
            date.textContent = record.created_at;

            const controls = document.createElement("div");
            controls.className = "controls";

            const edit = document.createElement("button");
            edit.textContent = "Edit";

            edit.onclick = async () => {
                const updated = prompt(
                    "Edit transcription:",
                    record.text
                );

                if (!updated || !updated.trim()) return;

                try {
                    await api("/history/" + record.id, {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            text: updated.trim()
                        })
                    });

                    await loadHistory();

                } catch (error) {
                    alert(error.message);
                }
            };

            const remove = document.createElement("button");
            remove.textContent = "Delete";
            remove.className = "delete";

            remove.onclick = async () => {
                if (!confirm("Delete this transcription?")) {
                    return;
                }

                try {
                    await api("/history/" + record.id, {
                        method: "DELETE"
                    });

                    await loadHistory();

                } catch (error) {
                    alert(error.message);
                }
            };

            controls.append(edit, remove);
            div.append(text, date, controls);
            historyBox.appendChild(div);
        });

    } catch (error) {
        historyBox.textContent = error.message;
    }
}

loadHistory();