// tour.js: Dr. Sense tells the story of the report when it opens
//
// The 3 cards start hidden. Dr. Sense flies to each card in turn and
// says one line in a speech bubble, and that card's content appears:
//   1. Your result  2. Try a fix  3. the chat
// At the end he lands in his seat beside the chat, and coach.js lets
// him speak there (it waits for window.SSTour).
//
// Plays once per report (big screens only, not with "reduce motion").
// "Replay intro" plays it again; "Skip" ends it.
//
// Also loads the animated robot file once for the whole page:
// window.SSRobotData (used here and in coach.js).

(function () {
  const $ = (id) => document.getElementById(id);
  const report = window.SSReport;

  // the animated robot (assets/robot.json); null if it isn't there
  window.SSRobotData = window.lottie
    ? fetch("assets/robot.json").then((res) => (res.ok ? res.json() : null)).catch(() => null)
    : Promise.resolve(null);

  if (!report) { window.SSTour = Promise.resolve(); return; }

  const TOUR_KEY = "screensense-tour";
  const stamp = JSON.stringify(report.features);
  const reduceMotion = () => document.documentElement.getAttribute("data-motion") === "reduced";
  const bigScreen = () => window.innerWidth >= 1100;

  const cards = {
    result: document.querySelector(".r-card.result"),
    fix: document.querySelector(".r-card.fix-panel"),
    chat: document.querySelector(".r-card.chat-card"),
  };
  const seat = document.querySelector(".bot-side"); // where he sits at the end

  // what he says at each stop
  const pct = $("riskPct").textContent;
  const LINES = {
    result: `Hi, I'm Dr. Sense. I examined your answers. Here is your result: ${report.level.name.toLowerCase()}, ${pct}.`,
    fix: "Want to lower it? Move these sliders. Our ML model will re-score you live.",
    chat: "Now let's talk. I'll explain your result right here. Ask me anything.",
  };

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  // ---------- the flying robot and its speech bubble ----------

  function makeGuide() {
    const guide = document.createElement("div");
    guide.className = "guide";
    guide.innerHTML = `
      <div class="guide-bubble"><p class="guide-text"></p>
        <button type="button" class="guide-skip">Skip</button></div>
      <div class="guide-bot"></div>`;
    document.body.appendChild(guide);

    // the animated robot if we have it, else a copy of the drawn one
    const botBox = guide.querySelector(".guide-bot");
    window.SSRobotData.then((data) => {
      if (data) {
        window.lottie.loadAnimation({ container: botBox, renderer: "svg", loop: true, autoplay: true, animationData: data });
      } else {
        const drawn = $("bot").cloneNode(true);
        drawn.removeAttribute("id");
        drawn.classList.remove("is-hidden");
        botBox.appendChild(drawn);
      }
    });
    return guide;
  }

  // move the robot so it stands in the middle of a box on screen
  function flyTo(guide, rect, size) {
    const x = rect.left + rect.width / 2 - size / 2;
    const y = rect.top + rect.height / 2 - size / 2;
    guide.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  // type a line into the bubble
  async function say(guide, text) {
    const box = guide.querySelector(".guide-text");
    guide.classList.add("is-talking");
    box.textContent = "";
    for (const word of text.split(" ")) {
      if (guide.dataset.skipped) return;
      box.textContent += (box.textContent ? " " : "") + word;
      await wait(70);
    }
    guide.classList.remove("is-talking");
  }

  // ---------- the tour ----------

  function veil(on) {
    Object.values(cards).forEach((card) => card && card.classList.toggle("is-veiled", on));
  }

  async function play() {
    if (!bigScreen() || reduceMotion() || !seat) return;
    veil(true);
    document.body.classList.add("is-touring"); // hides the seated robot meanwhile
    const guide = makeGuide();
    const SIZE = 130;
    let skipped = false;
    guide.querySelector(".guide-skip").addEventListener("click", () => {
      skipped = true;
      guide.dataset.skipped = "1";
    });

    // start just off the bottom of the screen, then fly in
    guide.style.transform = `translate(${window.innerWidth / 2}px, ${window.innerHeight + 40}px)`;
    await wait(60);
    guide.classList.add("is-on");

    for (const stop of ["result", "fix", "chat"]) {
      if (skipped) break;
      const card = cards[stop];
      // he stands in the empty space at the bottom of a card,
      // and sits in his seat for the chat
      const box = card.getBoundingClientRect();
      const target = stop === "chat" ? seat.getBoundingClientRect()
        : { left: box.left, width: box.width, top: box.bottom - SIZE - 34, height: SIZE };
      flyTo(guide, target, SIZE);
      guide.classList.toggle("is-seated", stop === "chat");
      await wait(900);                        // flying
      if (skipped) break;
      card.classList.remove("is-veiled");     // the card appears
      await say(guide, LINES[stop]);
      if (skipped) break;
      await wait(1100);                       // time to read
    }

    // done: the flying robot fades out over his seat in the chat
    veil(false);
    guide.classList.remove("is-on");
    await wait(350);
    guide.remove();
    document.body.classList.remove("is-touring");
    try { sessionStorage.setItem(TOUR_KEY, stamp); } catch { /* ignore */ }
  }

  let seen = null;
  try { seen = sessionStorage.getItem(TOUR_KEY); } catch { /* ignore */ }

  // coach.js waits for this before Dr. Sense speaks in the chat
  window.SSTour = seen === stamp ? Promise.resolve() : play();

  // "Replay intro" in the title row
  const replay = $("replayTour");
  if (replay) {
    replay.hidden = !bigScreen();
    replay.addEventListener("click", () => {
      if (!document.querySelector(".guide")) play();
    });
  }
})();
