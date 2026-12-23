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
  const restartBtn = document.getElementById("restart-btn");
  const muteBtn = document.getElementById("mute-btn");
  const menuBtn = document.getElementById("menu-btn");
  const panelTutorial = document.getElementById("panel-tutorial");
  const panelInstructions = document.getElementById("panel-instructions");
  const panelLevels = document.getElementById("panel-levels");
  const backBtns = document.querySelectorAll(".back-btn");
  const levelCards = document.querySelectorAll(".level-card");
  const hudLevel = document.getElementById("hud-level");
  const hudPressure = document.getElementById("hud-pressure");
  const hudThermal = document.getElementById("hud-thermal");
  const hudLatches = document.getElementById("hud-latches");
  const hudFriction = document.getElementById("hud-friction");
  const feedbackToast = document.getElementById("feedback-toast");
  const levelCompleteOverlay = document.getElementById("level-complete-overlay");
  const completeBadge = document.getElementById("complete-badge");
  const completeTitle = document.getElementById("complete-title");
  const completeSubtitle = document.getElementById("complete-subtitle");
  const nextLevelBtn = document.getElementById("next-level-btn");
  const completeMenuBtn = document.getElementById("complete-menu-btn");
  const gameOverOverlay = document.getElementById("game-over-overlay");
  const gameoverRestartBtn = document.getElementById("gameover-restart-btn");
  const gameoverMenuBtn = document.getElementById("gameover-menu-btn");
  const tutorialBanner = document.getElementById("tutorial-banner");
  const tutorialStepBadge = document.getElementById("tutorial-step-badge");
  const tutorialStepText = document.getElementById("tutorial-step-text");
  const tutorialNextBtn = document.getElementById("tutorial-next-btn");
  const tutorialPrevBtn = document.getElementById("tutorial-prev-btn");
  const tutorialStartBtn = document.getElementById("tutorial-start-btn");
  const chkLeft = document.getElementById("chk-left");
  const chkRight = document.getElementById("chk-right");
  const chkJump = document.getElementById("chk-jump");
  const thermalControls = document.getElementById("thermal-controls");
  const ctrlTemp = document.getElementById("ctrl-temp");
  const ctrlTarget = document.getElementById("ctrl-target");
  const ctrlStatus = document.getElementById("ctrl-status");
  const coolBtn = document.getElementById("cool-btn");
  const heatBtn = document.getElementById("heat-btn");

  let soundEnabled = true;
  let gameState = "MENU"; // MENU | TUTORIAL | INSTRUCTIONS | LEVEL_SELECT | PLAYING | LEVEL_COMPLETE | GAME_OVER
  let currentLevel = 1;
  let unlockedLevel = 1;
  let roomFrictionMode = "high"; // "high" | "zero"
  let tutorialMode = false;
  let tutorialStep = 0;
  let stripTemp = 80;
  const targetTemp = 120;
  const tutorialPractice = { left: false, right: false, jump: false };
  const TUTORIAL_STEPS = [
    "Geothermal Basin: Move with A / D or Left / Right to explore the basin.",
    "Bimetallic Strip: Steam heat bends the dual-metal strip! Watch it curve as temperature rises.",
    "Steam Vents: Watch for pre-eruption steam before a geyser vents high pressure.",
    "Circuit Latches: Approach a relay box and press E to toggle the circuit latch!",
  ];

  let audioCtx = null;
  let bgmInterval = null;

  function ensureAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freqStart, freqEnd, duration, type = "triangle", volume = 0.08) {
    if (!soundEnabled) return;
    try {
      ensureAudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, audioCtx.currentTime + duration);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors
    }
  }

  function playClickSound() {
    playTone(520, 240, 0.08, "triangle", 0.08);
  }

  function playJumpSound() {
    playTone(220, 440, 0.12, "sine", 0.06);
  }

  function playSuccessSound() {
    playTone(440, 660, 0.15, "triangle", 0.09);
    setTimeout(() => playTone(660, 880, 0.18, "triangle", 0.08), 90);
  }

  function startBGM() {
    if (bgmInterval || !soundEnabled) return;
    const notes = [110, 130.81, 146.83, 164.81];
    let step = 0;
    bgmInterval = setInterval(() => {
      if (!soundEnabled || !running) return;
      playTone(notes[step % notes.length], notes[step % notes.length] * 0.99, 0.45, "sine", 0.025);
      step += 1;
    }, 600);
  }

  function stopBGM() {
    if (bgmInterval) {
      clearInterval(bgmInterval);
      bgmInterval = null;
    }
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    const label = soundEnabled ? "SOUND: ON" : "SOUND: OFF";
    soundBtn.textContent = label;
    muteBtn.textContent = label;
    if (soundEnabled) {
      playClickSound();
      if (running) startBGM();
    } else {
      stopBGM();
    }
  }

  const WORLD = {
    width: canvas.width,
    height: canvas.height,
    groundY: 590,
    gravity: 1650,
  };

  const exitPortal = {
    x: 1180,
    y: WORLD.groundY - 76,
    width: 48,
    height: 76,
    unlocked: false,
  };

  let levelComplete = false;

  const keys = new Set();

  const player = {
    x: 150,
    y: WORLD.groundY - 48,
    width: 34,
    height: 48,
    vx: 0,
    vy: 0,
    speed: 320,
    accel: 2400,
    friction: 2200,
    jumpForce: 640,
    onGround: false,
    facing: 1,
    animState: "idle",
    animTime: 0,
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

  // Decorative & structural basalt rocks
  const rocks = [
    { x: 30, y: WORLD.groundY - 38, width: 65, height: 38, color: "#3d313d" },
    { x: 310, y: WORLD.groundY - 28, width: 52, height: 28, color: "#4a3b47" },
    { x: 630, y: WORLD.groundY - 46, width: 78, height: 46, color: "#382c38" },
    { x: 1140, y: WORLD.groundY - 54, width: 95, height: 54, color: "#433442" },
  ];

  // Smaller continuous steam vents
  const steamVents = [
    { x: 255, width: 28 },
    { x: 585, width: 24 },
    { x: 925, width: 30 },
  ];

  // Circuit equipment (junction boxes, conduits, bimetallic relays)
  const circuitEquipment = [
    { x: 110, y: WORLD.groundY - 52, width: 42, height: 52, label: "PWR", active: true },
    { x: 565, y: 470 - 44, width: 38, height: 44, label: "R-1", active: true },
    { x: 915, y: 420 - 44, width: 38, height: 44, label: "R-2", active: false },
    { x: 1110, y: WORLD.groundY - 56, width: 46, height: 56, label: "CORE", active: true },
  ];

  // Room-condition friction switches
  const frictionSwitches = [
    { x: 380, y: WORLD.groundY - 36, width: 34, height: 36 },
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

    // Continuous steam vents
    for (const sv of steamVents) {
      if (Math.random() < 0.3) {
        spawnParticle(
          sv.x + Math.random() * sv.width,
          WORLD.groundY - 4,
          (Math.random() - 0.5) * 18,
          -(45 + Math.random() * 45),
          3 + Math.random() * 4,
          "rgba(190, 235, 255, 0.45)",
          0.7 + Math.random() * 0.4
        );
      }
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

    const inputDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    if (inputDir !== 0) {
      player.vx += inputDir * player.accel * dt;
      player.vx = Math.max(-player.speed, Math.min(player.speed, player.vx));
      player.facing = inputDir;
      if (tutorialMode) {
        if (inputDir < 0) {
          tutorialPractice.left = true;
          chkLeft.classList.add("done");
        } else {
          tutorialPractice.right = true;
          chkRight.classList.add("done");
        }
      }
    } else {
      const activeFriction = roomFrictionMode === "zero" ? 140 : player.friction;
      const decel = activeFriction * dt;
      if (Math.abs(player.vx) <= decel) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel;
      }
    }

    if (jumpPressed && player.onGround) {
      player.vy = -player.jumpForce;
      player.onGround = false;
      playJumpSound();
      if (tutorialMode) {
        tutorialPractice.jump = true;
        chkJump.classList.add("done");
      }
    }

    player.vy += WORLD.gravity * dt;

    const prevBottom = player.y + player.height;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    // Keep player within horizontal and vertical bounds
    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
    }
    if (player.x + player.width > WORLD.width) {
      player.x = WORLD.width - player.width;
      player.vx = 0;
    }
    if (player.y < 0) {
      player.y = 0;
      player.vy = 0;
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

    // Eruption pressure route-blocking in Level 2+
    if (!tutorialMode && currentLevel >= 2) {
      for (const g of geysers) {
        if (g.timer < g.eruptDuration) {
          const progress = g.timer / g.eruptDuration;
          const colHeight = g.maxHeight * Math.sin(progress * Math.PI);
          const colTop = WORLD.groundY - colHeight;
          const overlapsX = player.x + player.width > g.x + 8 && player.x < g.x + g.width - 8;
          const overlapsY = player.y + player.height > colTop && player.y < WORLD.groundY;
          if (overlapsX && overlapsY) {
            const pushDir = player.x + player.width / 2 < g.x + g.width / 2 ? -1 : 1;
            player.vx = pushDir * 360;
            player.vy = -340;
            player.onGround = false;
            showFeedback("STEAM ERUPTION! Route temporarily blocked.", "error");
          }
        }
      }
    }

    // Animation state machine
    if (!player.onGround) {
      player.animState = "jump";
    } else if (Math.abs(player.vx) > 20) {
      player.animState = "walk";
    } else {
      player.animState = "idle";
    }
    player.animTime += dt;
  }

  function getNearbyMachine() {
    const px = player.x + player.width / 2;
    const py = player.y + player.height / 2;
    for (const eq of circuitEquipment) {
      const ex = eq.x + eq.width / 2;
      const ey = eq.y + eq.height / 2;
      if (Math.abs(px - ex) < 56 && Math.abs(py - ey) < 64) {
        return eq;
      }
    }
    return null;
  }

  let toastTimer = null;
  function showFeedback(message, type = "info") {
    feedbackToast.textContent = message;
    feedbackToast.className = `feedback-toast ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      feedbackToast.classList.add("hidden");
    }, 2400);
  }

  function getNearbyFrictionSwitch() {
    const px = player.x + player.width / 2;
    const py = player.y + player.height / 2;
    for (const sw of frictionSwitches) {
      const sx = sw.x + sw.width / 2;
      const sy = sw.y + sw.height / 2;
      if (Math.abs(px - sx) < 52 && Math.abs(py - sy) < 60) {
        return sw;
      }
    }
    return null;
  }

  function toggleRoomFriction() {
    roomFrictionMode = roomFrictionMode === "high" ? "zero" : "high";
    hudFriction.textContent = roomFrictionMode === "zero" ? "ZERO-FRICTION" : "HIGH-FRICTION";
    hudFriction.style.color = roomFrictionMode === "zero" ? "#64f0ff" : "#ff9c54";
    showFeedback(`SURFACE: ${hudFriction.textContent}`, "info");
    playClickSound();
  }

  function interactWithMachine() {
    const sw = getNearbyFrictionSwitch();
    if (sw) {
      toggleRoomFriction();
      return;
    }
    const machine = getNearbyMachine();
    if (machine) {
      const reqTemp = machine.targetTemp || targetTemp;
      const calibrated = Math.abs(stripTemp - reqTemp) <= 5;
      if (!calibrated) {
        showFeedback(`INCORRECT TEMP (${stripTemp}°C): Set ${reqTemp}°C first!`, "error");
        if (tutorialMode) {
          tutorialStepText.textContent = `Reach ${reqTemp}°C first using + HEAT / - COOL, then press E!`;
        }
        playClickSound();
        return;
      }
      if (!tutorialMode && currentLevel === 3 && !machine.active) {
        const nextIndex = circuitEquipment.findIndex((eq) => !eq.active);
        if (circuitEquipment[nextIndex] !== machine) {
          showFeedback(`SEQUENCE ERROR: Activate ${circuitEquipment[nextIndex].label} next!`, "error");
          playClickSound();
          return;
        }
      }
      machine.active = !machine.active;
      if (machine.active) {
        playSuccessSound();
      } else {
        playClickSound();
      }
      exitPortal.unlocked = circuitEquipment.length > 0 && circuitEquipment.every((eq) => eq.active);
      if (machine.active) {
        showFeedback(
          exitPortal.unlocked
            ? `${machine.label} ACTIVATED! EXIT UNLOCKED!`
            : `${machine.label} ACTIVATED!`,
          "success"
        );
      } else {
        showFeedback(`${machine.label} DEACTIVATED`, "info");
      }
      if (tutorialMode && machine.active) {
        tutorialStepBadge.textContent = "COMPLETE!";
        tutorialStepText.textContent = "CIRCUIT LATCH ACTIVATED! You are ready for Level 1.";
        tutorialNextBtn.classList.add("hidden");
      }
    }
  }

  function updateHUD() {
    const avgPressure = Math.round(
      (geysers.reduce((sum, g) => sum + (1 - g.timer / g.cycle), 0) / geysers.length) * 100
    );
    hudPressure.textContent = `${avgPressure}%`;
    hudThermal.textContent = avgPressure > 65 ? "ELEVATED" : "NOMINAL";
    const activeCount = circuitEquipment.filter((eq) => eq.active).length;
    hudLatches.textContent = `${activeCount}/${circuitEquipment.length}`;
  }

  function drawBackground() {
    const isCore = !tutorialMode && currentLevel === 3;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
    skyGrad.addColorStop(0, isCore ? "#1a0b16" : "#120e1a");
    skyGrad.addColorStop(0.6, isCore ? "#331124" : "#1f1626");
    skyGrad.addColorStop(1, isCore ? "#661818" : "#3b1c1a");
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

      // Pressure indicator bar on vent rim
      const pressureRatio = g.timer < g.eruptDuration ? 1 : g.timer / g.cycle;
      ctx.fillStyle = "#18131a";
      ctx.fillRect(g.x, WORLD.groundY + 6, g.width, 6);
      ctx.fillStyle = pressureRatio > 0.78 ? "#ff5a5a" : pressureRatio > 0.5 ? "#ff9c54" : "#64f0ff";
      ctx.fillRect(g.x + 1, WORLD.groundY + 7, (g.width - 2) * pressureRatio, 4);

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
    const t = player.animTime;
    const isWalk = player.animState === "walk";
    const isJump = player.animState === "jump";

    const bob = isWalk ? Math.abs(Math.sin(t * 14)) * -3 : isJump ? -2 : Math.sin(t * 3.5) * 1.5;
    const legSwing = isWalk ? Math.sin(t * 14) * 6 : isJump ? 4 : 0;

    const bodyX = player.x;
    const bodyY = player.y + bob;
    const bodyW = player.width;
    const bodyH = player.height - 10;

    // Legs
    ctx.fillStyle = "#5c6b78";
    ctx.fillRect(bodyX + 6 + legSwing, player.y + bodyH, 8, 10 - (isJump ? 3 : 0));
    ctx.fillRect(bodyX + bodyW - 14 - legSwing, player.y + bodyH, 8, 10 - (isJump ? 3 : 0));

    // Jump thruster glow
    if (isJump && player.vy < 0) {
      ctx.fillStyle = "rgba(100, 240, 255, 0.75)";
      ctx.beginPath();
      ctx.arc(bodyX + bodyW / 2, player.y + player.height + 2, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bimetallic probe torso (copper + steel)
    ctx.fillStyle = "#d9823b";
    ctx.fillRect(bodyX, bodyY, bodyW / 2, bodyH);
    ctx.fillStyle = "#8aa1b1";
    ctx.fillRect(bodyX + bodyW / 2, bodyY, bodyW / 2, bodyH);

    ctx.strokeStyle = "#18131a";
    ctx.lineWidth = 2;
    ctx.strokeRect(bodyX, bodyY, bodyW, bodyH);

    // Visor with subtle pulse
    const visorX = player.facing === 1 ? bodyX + 18 : bodyX + 4;
    ctx.fillStyle = isJump ? "#9ef9ff" : "#64f0ff";
    ctx.fillRect(visorX, bodyY + 9, 12, 8);
  }

  function drawRocks() {
    for (const r of rocks) {
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.moveTo(r.x, WORLD.groundY);
      ctx.lineTo(r.x + r.width * 0.18, r.y + r.height * 0.25);
      ctx.lineTo(r.x + r.width * 0.52, r.y);
      ctx.lineTo(r.x + r.width * 0.85, r.y + r.height * 0.3);
      ctx.lineTo(r.x + r.width, WORLD.groundY);
      ctx.closePath();
      ctx.fill();

      // Mineral highlight vein
      ctx.strokeStyle = "#6e5668";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawSteamVents() {
    for (const sv of steamVents) {
      ctx.fillStyle = "#4d5966";
      ctx.fillRect(sv.x, WORLD.groundY - 6, sv.width, 8);
      ctx.fillStyle = "#88d4f7";
      ctx.fillRect(sv.x + 4, WORLD.groundY - 4, sv.width - 8, 2);
    }
  }

  function drawCircuitEquipment() {
    // Copper conduit line connecting ground equipment
    ctx.strokeStyle = "#c9793b";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(131, WORLD.groundY - 12);
    ctx.lineTo(584, 470 - 12);
    ctx.lineTo(934, 420 - 12);
    ctx.lineTo(1133, WORLD.groundY - 12);
    ctx.stroke();

    for (const eq of circuitEquipment) {
      // Main chassis
      ctx.fillStyle = "#2b333d";
      ctx.fillRect(eq.x, eq.y, eq.width, eq.height);
      ctx.strokeStyle = "#c9793b";
      ctx.lineWidth = 2;
      ctx.strokeRect(eq.x, eq.y, eq.width, eq.height);

      // Status LED
      ctx.fillStyle = eq.active ? "#4ef29c" : "#ff5a5a";
      ctx.beginPath();
      ctx.arc(eq.x + eq.width - 9, eq.y + 10, 4, 0, Math.PI * 2);
      ctx.fill();

      // Equipment label
      ctx.fillStyle = "#d9e2ec";
      ctx.font = "bold 10px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(eq.label, eq.x + eq.width / 2, eq.y + eq.height - 10);
    }

    const nearby = getNearbyMachine();
    if (nearby) {
      const reqTemp = nearby.targetTemp || targetTemp;
      const calibrated = Math.abs(stripTemp - reqTemp) <= 5;
      const promptText = calibrated ? "[E] ACTIVATE LATCH" : `SET ${reqTemp}°C FIRST`;
      ctx.fillStyle = "rgba(18, 14, 22, 0.9)";
      ctx.fillRect(nearby.x - 28, nearby.y - 26, nearby.width + 56, 20);
      ctx.strokeStyle = calibrated ? "#4ef29c" : "#ff9c54";
      ctx.lineWidth = 1;
      ctx.strokeRect(nearby.x - 28, nearby.y - 26, nearby.width + 56, 20);
      ctx.fillStyle = calibrated ? "#4ef29c" : "#ff9c54";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(promptText, nearby.x + nearby.width / 2, nearby.y - 12);
    }
  }

  function drawBimetallicDemo() {
    const demoX = 335;
    const demoY = 330;
    const temp = stripTemp; // Controlled by + HEAT / - COOL buttons
    const bend = ((temp - 40) / 140) * 34; // Bend amount in px

    // Housing box
    ctx.fillStyle = "rgba(22, 17, 27, 0.85)";
    ctx.fillRect(demoX - 14, demoY - 34, 156, 78);
    ctx.strokeStyle = "#64f0ff";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(demoX - 14, demoY - 34, 156, 78);

    // Label & live temperature
    ctx.fillStyle = "#64f0ff";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`BIMETALLIC STRIP  ${temp}°C`, demoX - 6, demoY - 18);

    // Anchor clamp
    ctx.fillStyle = "#5c6b78";
    ctx.fillRect(demoX, demoY - 6, 12, 20);

    // Bending dual-metal strip (copper top + steel bottom)
    ctx.lineWidth = 5;
    ctx.lineCap = "round";

    ctx.strokeStyle = "#d9823b";
    ctx.beginPath();
    ctx.moveTo(demoX + 12, demoY);
    ctx.quadraticCurveTo(demoX + 66, demoY - bend * 0.3, demoX + 120, demoY - bend);
    ctx.stroke();

    ctx.strokeStyle = "#8aa1b1";
    ctx.beginPath();
    ctx.moveTo(demoX + 12, demoY + 5);
    ctx.quadraticCurveTo(demoX + 66, demoY + 5 - bend * 0.3, demoX + 120, demoY + 5 - bend);
    ctx.stroke();
  }

  function drawFrictionSwitches() {
    const isZero = roomFrictionMode === "zero";
    for (const sw of frictionSwitches) {
      ctx.fillStyle = "#2b333d";
      ctx.fillRect(sw.x, sw.y, sw.width, sw.height);
      ctx.strokeStyle = isZero ? "#64f0ff" : "#ff9c54";
      ctx.lineWidth = 2;
      ctx.strokeRect(sw.x, sw.y, sw.width, sw.height);

      ctx.fillStyle = isZero ? "#64f0ff" : "#ff9c54";
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("FRIC", sw.x + sw.width / 2, sw.y + 22);
    }

    const nearSw = getNearbyFrictionSwitch();
    if (nearSw) {
      ctx.fillStyle = "rgba(18, 14, 22, 0.9)";
      ctx.fillRect(nearSw.x - 36, nearSw.y - 26, nearSw.width + 72, 20);
      ctx.strokeStyle = "#64f0ff";
      ctx.lineWidth = 1;
      ctx.strokeRect(nearSw.x - 36, nearSw.y - 26, nearSw.width + 72, 20);
      ctx.fillStyle = "#64f0ff";
      ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("[E] SWITCH SURFACE", nearSw.x + nearSw.width / 2, nearSw.y - 12);
    }
  }

  function drawExitPortal() {
    if (tutorialMode) return;
    ctx.fillStyle = exitPortal.unlocked ? "rgba(78, 242, 156, 0.28)" : "rgba(255, 90, 90, 0.15)";
    ctx.fillRect(exitPortal.x, exitPortal.y, exitPortal.width, exitPortal.height);
    ctx.strokeStyle = exitPortal.unlocked ? "#4ef29c" : "#ff5a5a";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(exitPortal.x, exitPortal.y, exitPortal.width, exitPortal.height);

    ctx.fillStyle = exitPortal.unlocked ? "#4ef29c" : "#ff5a5a";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(exitPortal.unlocked ? "EXIT OPEN" : "LOCKED", exitPortal.x + exitPortal.width / 2, exitPortal.y - 8);
  }

  function render() {
    drawBackground();
    drawRocks();
    drawSteamVents();
    drawCircuitEquipment();
    drawFrictionSwitches();
    drawExitPortal();
    drawGeysers();
    drawPlatforms();
    drawBimetallicDemo();
    drawParticles();
    drawPlayer();

    if (levelComplete) {
      ctx.fillStyle = "rgba(13, 11, 16, 0.78)";
      ctx.fillRect(0, 0, WORLD.width, WORLD.height);
      ctx.fillStyle = "#4ef29c";
      ctx.font = "bold 42px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`LEVEL ${currentLevel} COMPLETE!`, WORLD.width / 2, WORLD.height / 2 - 12);
      ctx.fillStyle = "#d6ccc2";
      ctx.font = "18px sans-serif";
      ctx.fillText("All circuit latches activated. Press MENU or Esc to continue.", WORLD.width / 2, WORLD.height / 2 + 28);
    }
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
    updateThermalControls();

    if (
      !tutorialMode &&
      !levelComplete &&
      exitPortal.unlocked &&
      player.x + player.width > exitPortal.x &&
      player.x < exitPortal.x + exitPortal.width &&
      player.y + player.height > exitPortal.y
    ) {
      levelComplete = true;
      playSuccessSound();
      if (currentLevel >= unlockedLevel && unlockedLevel < 3) {
        unlockedLevel = currentLevel + 1;
      }
      if (currentLevel === 3) {
        completeBadge.textContent = "MISSION ACCOMPLISHED";
        completeTitle.textContent = "FINAL VICTORY!";
        completeSubtitle.textContent = "All three geothermal basins and bimetallic circuits stabilized!";
        nextLevelBtn.classList.add("hidden");
      } else {
        completeBadge.textContent = "BASIN STABILIZED";
        completeTitle.textContent = `LEVEL ${currentLevel} COMPLETED!`;
        completeSubtitle.textContent = "All circuit latches activated and geothermal exit reached.";
        nextLevelBtn.classList.remove("hidden");
      }
      levelCompleteOverlay.classList.remove("hidden");
    }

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

  function loadLevel(levelNum) {
    currentLevel = levelNum;
    levelComplete = false;
    exitPortal.unlocked = false;
    roomFrictionMode = levelNum >= 2 ? "zero" : "high";
    hudFriction.textContent = roomFrictionMode === "zero" ? "ZERO-FRICTION" : "HIGH-FRICTION";
    hudFriction.style.color = roomFrictionMode === "zero" ? "#64f0ff" : "#ff9c54";
    player.x = 120;
    player.y = WORLD.groundY - player.height;
    player.vx = 0;
    player.vy = 0;

    if (levelNum === 1) {
      platforms.length = 0;
      platforms.push(
        { x: 180, y: 500, width: 220, height: 16, type: "bimetallic" },
        { x: 640, y: 470, width: 240, height: 16, type: "bimetallic" }
      );

      geysers.length = 0;
      geysers.push(
        { x: 480, width: 58, cycle: 5.5, timer: 2.0, eruptDuration: 1.4, maxHeight: 200 },
        { x: 960, width: 58, cycle: 6.0, timer: 4.0, eruptDuration: 1.4, maxHeight: 200 }
      );

      circuitEquipment.length = 0;
      circuitEquipment.push(
        { x: 260, y: 500 - 48, width: 44, height: 48, label: "M-1", active: false },
        { x: 740, y: 470 - 48, width: 44, height: 48, label: "M-2", active: false }
      );
    } else if (levelNum === 2) {
      platforms.length = 0;
      platforms.push(
        { x: 160, y: 510, width: 190, height: 16, type: "bimetallic" },
        { x: 500, y: 440, width: 190, height: 16, type: "bimetallic" },
        { x: 840, y: 480, width: 200, height: 16, type: "bimetallic" }
      );

      geysers.length = 0;
      geysers.push(
        { x: 390, width: 64, cycle: 4.5, timer: 1.0, eruptDuration: 1.5, maxHeight: 240 },
        { x: 730, width: 64, cycle: 4.8, timer: 2.5, eruptDuration: 1.5, maxHeight: 250 },
        { x: 1060, width: 58, cycle: 4.2, timer: 0.5, eruptDuration: 1.4, maxHeight: 220 }
      );

      circuitEquipment.length = 0;
      circuitEquipment.push(
        { x: 230, y: 510 - 48, width: 44, height: 48, label: "M-1", targetTemp: 100, active: false },
        { x: 570, y: 440 - 48, width: 44, height: 48, label: "M-2", targetTemp: 140, active: false },
        { x: 920, y: 480 - 48, width: 44, height: 48, label: "M-3", targetTemp: 160, active: false }
      );
    } else {
      platforms.length = 0;
      platforms.push(
        { x: 130, y: 510, width: 170, height: 16, type: "bimetallic" },
        { x: 380, y: 430, width: 180, height: 16, type: "bimetallic" },
        { x: 650, y: 360, width: 180, height: 16, type: "bimetallic" },
        { x: 920, y: 450, width: 180, height: 16, type: "bimetallic" }
      );

      geysers.length = 0;
      geysers.push(
        { x: 310, width: 60, cycle: 4.0, timer: 0.8, eruptDuration: 1.5, maxHeight: 260 },
        { x: 575, width: 64, cycle: 4.2, timer: 2.1, eruptDuration: 1.6, maxHeight: 280 },
        { x: 845, width: 64, cycle: 3.8, timer: 1.2, eruptDuration: 1.4, maxHeight: 260 },
        { x: 1090, width: 56, cycle: 4.4, timer: 3.0, eruptDuration: 1.5, maxHeight: 240 }
      );

      circuitEquipment.length = 0;
      circuitEquipment.push(
        { x: 190, y: 510 - 48, width: 44, height: 48, label: "M-1", targetTemp: 90, active: false },
        { x: 450, y: 430 - 48, width: 44, height: 48, label: "M-2", targetTemp: 120, active: false },
        { x: 720, y: 360 - 48, width: 44, height: 48, label: "M-3", targetTemp: 150, active: false },
        { x: 990, y: 450 - 48, width: 44, height: 48, label: "M-4", targetTemp: 170, active: false }
      );
      showFeedback("FINAL CHALLENGE: Activate M-1 -> M-2 -> M-3 -> M-4 in order!", "info");
    }
  }

  function updateTutorialBanner() {
    tutorialStepBadge.textContent = `TUTORIAL ${tutorialStep + 1}/${TUTORIAL_STEPS.length}`;
    tutorialStepText.textContent = TUTORIAL_STEPS[tutorialStep];
    tutorialPrevBtn.classList.toggle("hidden", tutorialStep <= 0);
    tutorialNextBtn.classList.toggle("hidden", tutorialStep >= TUTORIAL_STEPS.length - 1);
  }

  function setGameState(nextState) {
    gameState = nextState;
    if (nextState === "MENU") {
      showMenuPanel(null);
    } else if (nextState === "INSTRUCTIONS") {
      showMenuPanel(panelInstructions);
    } else if (nextState === "LEVEL_SELECT") {
      showMenuPanel(panelLevels);
    } else if (nextState === "TUTORIAL") {
      overlay.classList.add("hidden");
    } else if (nextState === "PLAYING") {
      overlay.classList.add("hidden");
    }
  }

  function startTutorial() {
    tutorialMode = true;
    setGameState("TUTORIAL");
    tutorialStep = 0;
    tutorialPractice.left = false;
    tutorialPractice.right = false;
    tutorialPractice.jump = false;
    chkLeft.classList.remove("done");
    chkRight.classList.remove("done");
    chkJump.classList.remove("done");
    hudLevel.textContent = "TUT";
    tutorialBanner.classList.remove("hidden");
    updateTutorialBanner();
    startGame();
  }

  function updateThermalControls() {
    const nearby = getNearbyMachine();
    const reqTemp = nearby && nearby.targetTemp ? nearby.targetTemp : targetTemp;
    ctrlTemp.textContent = `${stripTemp}°C`;
    ctrlTarget.textContent = `${reqTemp}°C`;
    const calibrated = Math.abs(stripTemp - reqTemp) <= 5;
    ctrlStatus.textContent = calibrated ? "CALIBRATED!" : "ADJUST";
    ctrlStatus.classList.toggle("calibrated", calibrated);
  }

  function startGame() {
    setGameState(tutorialMode ? "TUTORIAL" : "PLAYING");
    overlay.classList.add("hidden");
    levelCompleteOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    menuBtn.classList.remove("hidden");
    muteBtn.classList.remove("hidden");
    restartBtn.classList.remove("hidden");
    thermalControls.classList.remove("hidden");
    updateThermalControls();
    startBGM();
    if (!tutorialMode) {
      tutorialBanner.classList.add("hidden");
      hudLevel.textContent = String(currentLevel);
      loadLevel(currentLevel);
    }
    if (!running) {
      running = true;
      lastTime = performance.now();
      requestAnimationFrame(loop);
    }
  }

  function openMainMenu() {
    running = false;
    setGameState("MENU");
    stopBGM();
    tutorialMode = false;
    tutorialBanner.classList.add("hidden");
    thermalControls.classList.add("hidden");
    levelCompleteOverlay.classList.add("hidden");
    gameOverOverlay.classList.add("hidden");
    overlay.classList.remove("hidden");
    menuBtn.classList.add("hidden");
    muteBtn.classList.add("hidden");
    restartBtn.classList.add("hidden");
    showMenuPanel(null);
  }

  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && running) {
      openMainMenu();
      return;
    }
    if (e.code === "KeyE" && running && !e.repeat) {
      interactWithMachine();
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  function showMainMenu() {
    openMainMenu();
  }

  function showInstructions() {
    playClickSound();
    setGameState("INSTRUCTIONS");
  }

  function showLevelSelection() {
    playClickSound();
    setGameState("LEVEL_SELECT");
  }

  function startLevel(levelNumber) {
    tutorialMode = false;
    currentLevel = levelNumber;
    startGame();
  }

  playBtn.addEventListener("click", () => {
    playClickSound();
    startLevel(currentLevel || 1);
  });

  tutorialBtn.addEventListener("click", () => {
    playClickSound();
    startTutorial();
  });

  tutorialNextBtn.addEventListener("click", () => {
    playClickSound();
    if (tutorialStep < TUTORIAL_STEPS.length - 1) {
      tutorialStep += 1;
      updateTutorialBanner();
    }
  });

  tutorialStartBtn.addEventListener("click", () => {
    playClickSound();
    startLevel(1);
  });

  instructionsBtn.addEventListener("click", showInstructions);

  levelsBtn.addEventListener("click", showLevelSelection);

  tutorialPrevBtn.addEventListener("click", () => {
    playClickSound();
    if (tutorialStep > 0) {
      tutorialStep -= 1;
      updateTutorialBanner();
    }
  });

  soundBtn.addEventListener("click", toggleSound);
  muteBtn.addEventListener("click", toggleSound);

  backBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      playClickSound();
      showMenuPanel(null);
    });
  });

  levelCards.forEach((card) => {
    card.addEventListener("click", () => {
      const lvl = Number(card.dataset.level);
      if (lvl > unlockedLevel) {
        showFeedback(`Complete Level ${lvl - 1} to unlock Level ${lvl}!`, "error");
        return;
      }
      playClickSound();
      levelCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      currentLevel = lvl;
      hudLevel.textContent = String(currentLevel);
    });
  });

  menuBtn.addEventListener("click", () => {
    playClickSound();
    openMainMenu();
  });

  restartBtn.addEventListener("click", () => {
    playClickSound();
    levelCompleteOverlay.classList.add("hidden");
    if (tutorialMode) {
      startTutorial();
    } else {
      loadLevel(currentLevel);
    }
  });

  coolBtn.addEventListener("click", () => {
    playClickSound();
    stripTemp = Math.max(40, stripTemp - 10);
    updateThermalControls();
  });

  heatBtn.addEventListener("click", () => {
    playClickSound();
    stripTemp = Math.min(180, stripTemp + 10);
    updateThermalControls();
  });

  nextLevelBtn.addEventListener("click", () => {
    playClickSound();
    levelCompleteOverlay.classList.add("hidden");
    currentLevel = Math.min(3, currentLevel + 1);
    startGame();
  });

  completeMenuBtn.addEventListener("click", () => {
    playClickSound();
    openMainMenu();
  });

  gameoverRestartBtn.addEventListener("click", () => {
    playClickSound();
    gameOverOverlay.classList.add("hidden");
    loadLevel(currentLevel);
  });

  gameoverMenuBtn.addEventListener("click", () => {
    playClickSound();
    openMainMenu();
  });

  // Initial static render behind the start overlay
  render();
})();
