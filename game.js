(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const mainMenu = document.getElementById("main-menu");
  const playBtn = document.getElementById("play-btn");
  const tutorialBtn = document.getElementById("tutorial-btn");
  const instructionsBtn = document.getElementById("instructions-btn");
  const levelsBtn = document.getElementById("levels-btn");
  const soundBtn = document.getElementById("sound-btn");
  const menuBtn = document.getElementById("menu-btn");
  const panelTutorial = document.getElementById("panel-tutorial");
  const panelInstructions = document.getElementById("panel-instructions");
  const panelLevels = document.getElementById("panel-levels");
  const backBtns = document.querySelectorAll(".back-btn");
  const levelCards = document.querySelectorAll(".level-card");
  const hudLevel = document.getElementById("hud-level");
  const hudPressure = document.getElementById("hud-pressure");
  const hudThermal = document.getElementById("hud-thermal");

  let soundEnabled = true;
  let currentLevel = 1;
  let audioCtx = null;

  function playClickSound() {
    if (!soundEnabled) return;
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(240, audioCtx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.08);
    } catch {
      // Ignore audio errors if blocked by browser policy
    }
  }

  const WORLD = {
    width: canvas.width,
    height: canvas.height,
    groundY: 590,
    gravity: 1650,
  };

  const keys = new Set();

  const player = {
    x: 150,
    y: WORLD.groundY - 48,
    width: 34,
    height: 48,
    vx: 0,
    vy: 0,
    speed: 320,
    jumpForce: 640,
    onGround: false,
    facing: 1,
  };

  // Geothermal geyser vents along the basalt floor
  const geysers = [
    { x: 410, width: 64, cycle: 4.5, timer: 1.2, eruptDuration: 1.6, maxHeight: 280 },
    { x: 740, width: 72, cycle: 5.2, timer: 3.1, eruptDuration: 1.9, maxHeight: 330 },
    { x: 1030, width: 58, cycle: 3.8, timer: 0.4, eruptDuration: 1.4, maxHeight: 250 },
  ];

  // Elevated bimetallic catwalk / player platforms
  const platforms = [
    { x: 70, y: WORLD.groundY, width: 220, height: 18, type: "bimetallic" },
    { x: 520, y: 470, width: 170, height: 16, type: "bimetallic" },
    { x: 860, y: 420, width: 150, height: 16, type: "bimetallic" },
  ];

  const particles = [];

  let running = false;
  let lastTime = 0;
  let elapsed = 0;

  function spawnParticle(x, y, vx, vy, radius, color, life) {
    particles.push({ x, y, vx, vy, radius, color, life, maxLife: life });
  }

  function updateGeysers(dt) {
    for (const g of geysers) {
      g.timer = (g.timer + dt) % g.cycle;
      const isErupting = g.timer < g.eruptDuration;

      if (isErupting) {
        for (let i = 0; i < 3; i++) {
          const px = g.x + Math.random() * g.width;
          const py = WORLD.groundY - 6;
          const vx = (Math.random() - 0.5) * 45;
          const vy = -(260 + Math.random() * 260);
          const color = Math.random() > 0.35 ? "rgba(210, 238, 255, 0.75)" : "rgba(255, 165, 90, 0.75)";
          spawnParticle(px, py, vx, vy, 4 + Math.random() * 6, color, 0.65 + Math.random() * 0.45);
        }
      } else if (g.cycle - g.timer < 0.9 && Math.random() < 0.35) {
        // Pre-eruption steam warning
        spawnParticle(
          g.x + Math.random() * g.width,
          WORLD.groundY - 4,
          (Math.random() - 0.5) * 20,
          -(40 + Math.random() * 50),
          3 + Math.random() * 3,
          "rgba(200, 220, 235, 0.45)",
          0.6
        );
      }
    }
  }

  function updateParticles(dt) {
    // Ambient geothermal embers
    if (Math.random() < 0.25) {
      spawnParticle(
        Math.random() * WORLD.width,
        WORLD.groundY + 20,
        (Math.random() - 0.5) * 25,
        -(30 + Math.random() * 55),
        1.5 + Math.random() * 2.5,
        "rgba(255, 120, 50, 0.65)",
        1.8 + Math.random() * 1.2
      );
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function updatePlayer(dt) {
    const moveLeft = keys.has("ArrowLeft") || keys.has("KeyA");
    const moveRight = keys.has("ArrowRight") || keys.has("KeyD");
    const jumpPressed = keys.has("ArrowUp") || keys.has("KeyW") || keys.has("Space");

    player.vx = 0;
    if (moveLeft) {
      player.vx = -player.speed;
      player.facing = -1;
    }
    if (moveRight) {
      player.vx = player.speed;
      player.facing = 1;
    }

    if (jumpPressed && player.onGround) {
      player.vy = -player.jumpForce;
      player.onGround = false;
    }

    player.vy += WORLD.gravity * dt;

    const prevBottom = player.y + player.height;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep player within horizontal bounds
    if (player.x < 0) player.x = 0;
    if (player.x + player.width > WORLD.width) {
      player.x = WORLD.width - player.width;
    }

    player.onGround = false;

    // Platform collisions (one-way from above)
    for (const plat of platforms) {
      const withinX = player.x + player.width > plat.x && player.x < plat.x + plat.width;
      if (withinX && player.vy >= 0 && prevBottom <= plat.y + 4 && player.y + player.height >= plat.y) {
        player.y = plat.y - player.height;
        player.vy = 0;
        player.onGround = true;
      }
    }

    // Main geothermal floor collision
    if (player.y + player.height >= WORLD.groundY) {
      player.y = WORLD.groundY - player.height;
      player.vy = 0;
      player.onGround = true;
    }
  }

  function updateHUD() {
    const avgPressure = Math.round(
      (geysers.reduce((sum, g) => sum + (1 - g.timer / g.cycle), 0) / geysers.length) * 100
    );
    hudPressure.textContent = `${avgPressure}%`;
    hudThermal.textContent = avgPressure > 65 ? "ELEVATED" : "NOMINAL";
  }

  function drawBackground() {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    skyGrad.addColorStop(0, "#120e1a");
    skyGrad.addColorStop(0.6, "#1f1626");
    skyGrad.addColorStop(1, "#3b1c1a");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, WORLD.width, WORLD.height);

    // Distant volcanic silhouettes
    ctx.fillStyle = "#17111d";
    ctx.beginPath();
    ctx.moveTo(0, WORLD.groundY);
    ctx.lineTo(180, 420);
    ctx.lineTo(360, WORLD.groundY);
    ctx.lineTo(540, 390);
    ctx.lineTo(760, WORLD.groundY);
    ctx.lineTo(980, 430);
    ctx.lineTo(1280, 360);
    ctx.lineTo(1280, WORLD.groundY);
    ctx.closePath();
    ctx.fill();

    // Subterranean magma glow
    const magmaGrad = ctx.createLinearGradient(0, WORLD.groundY, 0, WORLD.height);
    magmaGrad.addColorStop(0, "#2b2129");
    magmaGrad.addColorStop(0.35, "#3a1d19");
    magmaGrad.addColorStop(1, "#7c2614");
    ctx.fillStyle = magmaGrad;
    ctx.fillRect(0, WORLD.groundY, WORLD.width, WORLD.height - WORLD.groundY);

    // Basalt crust line
    ctx.fillStyle = "#4c3e48";
    ctx.fillRect(0, WORLD.groundY, WORLD.width, 6);
  }

  function drawGeysers() {
    for (const g of geysers) {
      // Vent rim
      ctx.fillStyle = "#5c4a52";
      ctx.fillRect(g.x - 6, WORLD.groundY - 8, g.width + 12, 12);
      ctx.fillStyle = "#ff7838";
      ctx.fillRect(g.x + 6, WORLD.groundY - 4, g.width - 12, 4);

      // Active eruption column
      if (g.timer < g.eruptDuration) {
        const progress = g.timer / g.eruptDuration;
        const height = g.maxHeight * Math.sin(progress * Math.PI);
        const colGrad = ctx.createLinearGradient(0, WORLD.groundY, 0, WORLD.groundY - height);
        colGrad.addColorStop(0, "rgba(255, 145, 70, 0.7)");
        colGrad.addColorStop(0.4, "rgba(180, 230, 255, 0.55)");
        colGrad.addColorStop(1, "rgba(220, 245, 255, 0.05)");
        ctx.fillStyle = colGrad;
        ctx.fillRect(g.x + 8, WORLD.groundY - height, g.width - 16, height);
      }
    }
  }

  function drawPlatforms() {
    for (const plat of platforms) {
      // Bimetallic dual-tone plate (copper + steel)
      ctx.fillStyle = "#b87333";
      ctx.fillRect(plat.x, plat.y, plat.width, plat.height / 2);
      ctx.fillStyle = "#7a8b99";
      ctx.fillRect(plat.x, plat.y + plat.height / 2, plat.width, plat.height / 2);
      ctx.strokeStyle = "#261d24";
      ctx.lineWidth = 2;
      ctx.strokeRect(plat.x, plat.y, plat.width, plat.height);
    }
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    // Bimetallic probe body
    ctx.fillStyle = "#d9823b";
    ctx.fillRect(player.x, player.y, player.width / 2, player.height);
    ctx.fillStyle = "#8aa1b1";
    ctx.fillRect(player.x + player.width / 2, player.y, player.width / 2, player.height);

    ctx.strokeStyle = "#18131a";
    ctx.lineWidth = 2;
    ctx.strokeRect(player.x, player.y, player.width, player.height);

    // Visor
    const visorX = player.facing === 1 ? player.x + 18 : player.x + 4;
    ctx.fillStyle = "#64f0ff";
    ctx.fillRect(visorX, player.y + 10, 12, 8);
  }

  function render() {
    drawBackground();
    drawGeysers();
    drawPlatforms();
    drawParticles();
    drawPlayer();
  }

  function loop(timestamp) {
    if (!running) return;
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    elapsed += dt;

    updateGeysers(dt);
    updateParticles(dt);
    updatePlayer(dt);
    updateHUD();
    render();

    requestAnimationFrame(loop);
  }

  function showMenuPanel(panel) {
    mainMenu.classList.add("hidden");
    panelTutorial.classList.add("hidden");
    panelInstructions.classList.add("hidden");
    panelLevels.classList.add("hidden");
    if (panel) {
      panel.classList.remove("hidden");
    } else {
      mainMenu.classList.remove("hidden");
    }
  }

  function startGame() {
    overlay.classList.add("hidden");
    menuBtn.classList.remove("hidden");
    if (!running) {
      running = true;
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function openMainMenu() {
    running = false;
    overlay.classList.remove("hidden");
    menuBtn.classList.add("hidden");
    showMenuPanel(null);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && running) {
      openMainMenu();
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  playBtn.addEventListener("click", () => {
    playClickSound();
    startGame();
  });

  tutorialBtn.addEventListener("click", () => {
    playClickSound();
    showMenuPanel(panelTutorial);
  });

  instructionsBtn.addEventListener("click", () => {
    playClickSound();
    showMenuPanel(panelInstructions);
  });

  levelsBtn.addEventListener("click", () => {
    playClickSound();
    showMenuPanel(panelLevels);
  });

  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.textContent = soundEnabled ? "SOUND: ON" : "SOUND: OFF";
    if (soundEnabled) playClickSound();
  });

  backBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      playClickSound();
      showMenuPanel(null);
    });
  });

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      playClickSound();
      levelCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      currentLevel = Number(card.dataset.level);
      hudLevel.textContent = String(currentLevel);
    });
  });

  menuBtn.addEventListener("click", () => {
    playClickSound();
    openMainMenu();
  });

  // Initial static render behind the start overlay
  render();
})();
