import {
  GAME_STATE,
  GameStateManager,
  isGameplaySimulationActive,
  runGameplayUpdate,
} from './game.js';
import { InputController } from './input.js';
import { CanvasRenderer, WORLD_HEIGHT, WORLD_WIDTH } from './renderer.js';
import { LEVEL_01 } from './levels/level-01.js';
import { getLevelById, getNextLevel, isFinalLevel } from './levels/index.js';
import { formatChuteTargetFlow } from './systems/chute-allocation.js';
import { getChuteFlowStatus } from './chute-presentation.js';
import { createLevelRuntime } from './level-runtime.js';
import { getNearestOperatorInteraction } from './systems/operator-interaction.js';
import { AudioFeedbackSystem } from './systems/audio-feedback.js';
import {
  getMenuActionsForState,
  getMenuScreen,
  MenuController,
} from './menu-controller.js';

const MAX_DELTA_SECONDS = 0.05;

function initializeGame() {
  const canvas = document.querySelector('#game-canvas');
  if (!canvas) throw new Error('Required game canvas #game-canvas was not found.');
  const menuOverlay = document.querySelector('#menu-overlay');
  if (!menuOverlay) throw new Error('Required menu overlay #menu-overlay was not found.');
  const facilityStatus = document.querySelector('#facility-status');
  const audioToggle = document.querySelector('#audio-toggle');
  const audioStatus = document.querySelector('#audio-status');
  const arrayStatus = document.querySelector('#array-status');
  const menuButtons = {
    start: document.querySelector('#menu-action-start'),
    resume: document.querySelector('#menu-action-resume'),
    mainMenu: document.querySelector('#menu-action-main-menu'),
    replay: document.querySelector('#menu-action-replay'),
    continue: document.querySelector('#menu-action-continue'),
    victoryReplay: document.querySelector('#menu-action-victory-replay'),
    gameOverRestart: document.querySelector('#menu-action-game-over-restart'),
    returnToLevelOne: document.querySelector('#menu-action-return-to-level-one'),
  };
  const levelSelectorWrap = document.querySelector('#level-selector-wrap');
  const levelSelector = document.querySelector('#level-selector');
  const sensorStatus = document.querySelector('#sensor-status');
  const sensorIndicator = document.querySelector('#sensor-status-indicator');
  const localScan = document.querySelector('#local-scan');
  const localScanMeter = document.querySelector('#local-scan-meter');
  const heatMapValue = document.querySelector('#heat-map-value');
  const heatMapMeter = document.querySelector('#heat-map-meter');
  const overlayKicker = document.querySelector('#menu-overlay-kicker');
  const overlayTitle = document.querySelector('#menu-overlay-title');
  const overlayBody = document.querySelector('#menu-overlay-body');
  const levelName = document.querySelector('#level-name');
  const levelNumberValue = document.querySelector('#level-number');
  const levelStripName = document.querySelector('#level-strip-name');
  const levelStatus = document.querySelector('#level-status');
  const levelTimerElement = document.querySelector('#level-timer');
  const topbarBuild = document.querySelector('#topbar-build');
  const objectiveProgress = document.querySelector('#objective-progress');
  const objectiveTitle = document.querySelector('#objective-title');
  const objectiveDescription = document.querySelector('#objective-description');
  const balancingObjectiveStatus = document.querySelector('#balancing-objective-status');
  const grainIncomingRate = document.querySelector('#grain-incoming-rate');
  const grainMovingRate = document.querySelector('#grain-moving-rate');
  const grainInSystem = document.querySelector('#grain-in-system');
  const hopperWarning = document.querySelector('#hopper-warning');
  const chuteHud = {
    north: {
      allocation: document.querySelector('#north-chute-allocation'),
      allocationValue: document.querySelector('#north-chute-allocation-value'),
      currentFlow: document.querySelector('#north-chute-flow'),
      targetFlow: document.querySelector('#north-chute-target'),
      label: document.querySelector('#north-chute-label'),
      status: document.querySelector('#north-chute-status'),
      track: document.querySelector('#north-chute-track'),
    },
    south: {
      allocation: document.querySelector('#south-chute-allocation'),
      allocationValue: document.querySelector('#south-chute-allocation-value'),
      currentFlow: document.querySelector('#south-chute-flow'),
      targetFlow: document.querySelector('#south-chute-target'),
      label: document.querySelector('#south-chute-label'),
      status: document.querySelector('#south-chute-status'),
      track: document.querySelector('#south-chute-track'),
    },
  };
  if (!facilityStatus || !audioToggle || !audioStatus || !arrayStatus || !levelSelectorWrap || !levelSelector
    || !sensorStatus || !sensorIndicator
    || !localScan || !localScanMeter || !heatMapValue || !heatMapMeter
    || !overlayKicker || !overlayTitle || !overlayBody
    || !levelName || !levelNumberValue || !levelStripName || !levelStatus
    || !levelTimerElement || !topbarBuild || !objectiveProgress
    || !objectiveTitle || !objectiveDescription || !balancingObjectiveStatus
    || !grainIncomingRate || !grainMovingRate || !grainInSystem || !hopperWarning
    || Object.values(menuButtons).some((button) => !button)
    || Object.values(chuteHud).some((elements) => (
      Object.values(elements).some((element) => !element)
    ))) {
    throw new Error('Required game HUD elements are missing.');
  }

  const audio = new AudioFeedbackSystem();
  const reducedMotionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
  const renderer = new CanvasRenderer(canvas, { debugGrid: false });
  const input = new InputController(canvas);
  const states = new GameStateManager();
  let activeLevel = LEVEL_01;
  let player;
  let bolometer;
  let grainSupply;
  let chuteAllocation;
  let hoppers;
  let levelObjectiveEvaluator;
  let levelTimer;
  let lastDetectedSourceCount = 0;
  let lastBalancingComplete = false;
  function initializeLevelSystems(level) {
    activeLevel = level;
    const runtime = createLevelRuntime(level, {
      reducedMotion: reducedMotionPreference?.matches ?? false,
    });
    ({
      player,
      bolometer,
      grainSupply,
      chuteAllocation,
      hoppers,
      objectives: levelObjectiveEvaluator,
      timer: levelTimer,
    } = runtime);
    levelSelector.value = level.id;
    lastDetectedSourceCount = 0;
    lastBalancingComplete = false;
  }
  initializeLevelSystems(LEVEL_01);
  const handleReducedMotionChange = (event) => {
    bolometer.setReducedMotion(event.matches);
  };
  reducedMotionPreference?.addEventListener?.('change', handleReducedMotionChange);
  let animationFrame = 0;
  let previousTime = null;
  let autoPaused = false;
  let running = true;
  let wasActivateDown = false;
  let wasRestartDown = false;
  let wasInteractDown = false;
  let menuController;
  let audioActivationInProgress = false;

  function renderAudioControl() {
    const audioState = audio.getState();
    audioToggle.disabled = !audioState.supported;
    audioToggle.setAttribute('aria-pressed', String(audioState.supported && !audioState.muted));
    audioToggle.setAttribute(
      'aria-label',
      audioState.supported
        ? `${audioState.muted ? 'Unmute' : 'Mute'} sound effects`
        : 'Sound effects unavailable',
    );
    audioToggle.textContent = audioState.supported
      ? audioState.muted ? 'SFX OFF' : 'SFX ON'
      : 'SFX N/A';
    if (!audioState.supported) {
      audioStatus.textContent = 'Audio feedback is not supported by this browser.';
    }
  }

  function activateAudioFromGesture() {
    const audioState = audio.getState();
    if (!audioState.supported || audioState.muted || audioState.ready
      || audioActivationInProgress) return;

    audioActivationInProgress = true;
    audio.unlock()
      .then((ready) => {
        if (ready && !audio.getState().muted) {
          audioStatus.textContent = 'Sound effects are ready.';
        }
      })
      .catch((error) => {
        audioStatus.textContent = 'Sound effects could not start. Toggle sound off and on to retry.';
        console.warn('Granary Bolometer audio feedback could not be activated:', error);
      })
      .finally(() => {
        audioActivationInProgress = false;
      });
  }

  function handleAudioToggle() {
    const muted = audio.toggleMuted();
    renderAudioControl();
    audioStatus.textContent = muted
      ? 'Sound effects muted.'
      : 'Sound effects enabled. Audio starts after this interaction.';
    if (!muted) activateAudioFromGesture();
  }

  function renderCurrentState() {
    const state = states.state;
    const sensor = bolometer.getState();
    const detectedSourceIds = new Set(sensor.detectedSources.map((source) => source.id));
    const hasUnmappedLock = sensor.lockedSourceIds.some((id) => !detectedSourceIds.has(id));
    const transportBlocked = hoppers.hasCloggedHoppers();
    const chuteStates = chuteAllocation.getState().chutes;
    const levelObjectives = levelObjectiveEvaluator.evaluate({
      mapping: sensor.mapping,
      chutes: chuteStates,
    });
    const balancingObjective = levelObjectives.objectives
      .find((objective) => objective.type === 'balancing');
    if (sensor.mapping.detectedCount > lastDetectedSourceCount) {
      audio.play('discovery');
    }
    lastDetectedSourceCount = sensor.mapping.detectedCount;
    if (balancingObjective?.complete && !lastBalancingComplete) {
      audio.play('chuteBalance');
    }
    lastBalancingComplete = balancingObjective?.complete === true;
    const isMenu = state === GAME_STATE.MENU;
    const isComplete = state === GAME_STATE.LEVEL_COMPLETE;
    const isPaused = state === GAME_STATE.PAUSED;
    const isVictory = state === GAME_STATE.VICTORY;
    const isGameOver = state === GAME_STATE.GAME_OVER;
    const isFinished = isComplete || isVictory;
    menuOverlay.hidden = state === GAME_STATE.PLAYING;
    levelSelectorWrap.hidden = !isMenu;
    const balancingDescription = activeLevel.balancingObjective
      ? `Also ${activeLevel.balancingObjective.description.toLowerCase()}.`
      : '';
    const canvasLabel = [
      `Level ${activeLevel.number} ${activeLevel.name}.`,
      `Move the operator, aim the radiant bolometer, and ${activeLevel.mappingObjective.description.toLowerCase()}.`,
      balancingDescription,
      'Press Escape or P to pause, or R to restart.',
    ].filter(Boolean).join(' ');
    if (canvas.getAttribute('aria-label') !== canvasLabel) {
      canvas.setAttribute('aria-label', canvasLabel);
    }
    menuOverlay.classList.toggle('viewport-message--complete', isComplete);
    menuOverlay.classList.toggle('viewport-message--paused', isPaused);
    menuOverlay.classList.toggle('viewport-message--victory', isVictory);
    menuOverlay.classList.toggle('viewport-message--game-over', isGameOver);
    const menuContext = {
      levelNumber: activeLevel.number,
      hasNextLevel: getNextLevel(activeLevel.id) !== null,
    };
    menuController.render(state, menuContext);

    const overlayContent = getMenuScreen(state, {
      levelNumber: activeLevel.number,
      levelName: activeLevel.name,
      objective: activeLevel.objective,
      objectiveDescription: activeLevel.mappingObjective.description,
      detectedCount: sensor.mapping.detectedCount,
      requiredCount: sensor.mapping.requiredCount,
      completionLabel: levelObjectives.completionLabel,
      nextLevelName: getNextLevel(activeLevel.id)?.name,
      chuteTargetsMet: balancingObjective?.complete === true,
    });
    if (overlayContent) {
      overlayKicker.textContent = overlayContent.kicker;
      overlayTitle.textContent = overlayContent.title;
      overlayBody.textContent = overlayContent.body;
    }

    levelName.textContent = `LEVEL 0${activeLevel.number} / ${activeLevel.name.toUpperCase()}`;
    levelNumberValue.textContent = String(activeLevel.number).padStart(2, '0');
    levelStripName.textContent = activeLevel.name.toUpperCase();
    topbarBuild.textContent = activeLevel.number === 1
      ? 'TRAINING BAY 01'
      : 'SPLIT-LANE BAY 02';
    const activeStation = sensor.activeStation;
    levelStatus.textContent = isFinished
      ? 'Assignment complete'
      : isMenu
        ? 'Ready for deployment'
        : `${activeStation?.label ?? 'SENSOR'} · ${sensor.range}U · ${sensor.calibration.coneHalfAngleDegrees}° / ${sensor.calibration.mapDwellSeconds}s`;
    objectiveProgress.classList.toggle('is-complete', isFinished);
    objectiveTitle.textContent = sensor.mappingObjective.title;
    objectiveDescription.textContent = sensor.mappingObjective.description;
    objectiveProgress.textContent = isFinished
      ? `COMPLETE · ${sensor.mapping.detectedCount} / ${sensor.mapping.requiredCount} TARGETS MAPPED`
      : `${sensor.mapping.detectedCount} / ${sensor.mapping.requiredCount} TARGETS MAPPED`;
    balancingObjectiveStatus.hidden = !balancingObjective;
    balancingObjectiveStatus.classList.toggle(
      'is-complete',
      balancingObjective?.complete === true,
    );
    if (balancingObjective) {
      const balancingStatusText = balancingObjective.configured
        ? `${balancingObjective.title.toUpperCase()} · ${balancingObjective.matchedCount}/${balancingObjective.requiredCount} TARGET FLOWS MET`
        : `${balancingObjective.title.toUpperCase()} · TARGET FLOWS NOT CONFIGURED`;
      if (balancingObjectiveStatus.textContent !== balancingStatusText) {
        balancingObjectiveStatus.textContent = balancingStatusText;
      }
    } else if (balancingObjectiveStatus.textContent) {
      balancingObjectiveStatus.textContent = '';
    }

    const statusText = state === GAME_STATE.MENU
      ? `${activeLevel.objective} · ready`
      : state === GAME_STATE.PLAYING
        ? `${sensor.feedback} · ${activeStation?.label ?? 'SENSOR STATION'}`
        : state === GAME_STATE.LEVEL_COMPLETE
          ? `${activeLevel.name} complete · all configured objectives complete`
        : state === GAME_STATE.PAUSED
          ? 'Survey paused · progress preserved'
          : state.replaceAll('_', ' ');
    if (sensorStatus.textContent !== statusText) sensorStatus.textContent = statusText;
    const showLocalScan = state === GAME_STATE.PLAYING && hasUnmappedLock;
    localScan.hidden = !showLocalScan;
    const scanPercent = String(Math.round(sensor.scanProgress * 100));
    const localScanWidth = `${scanPercent}%`;
    if (localScan.getAttribute('aria-valuenow') !== scanPercent) {
      localScan.setAttribute('aria-valuenow', scanPercent);
    }
    if (localScanMeter.style.width !== localScanWidth) {
      localScanMeter.style.width = localScanWidth;
    }
    const facilityStatusText = state === GAME_STATE.MENU
      ? 'FACILITY STANDBY'
      : state === GAME_STATE.PLAYING
        ? 'FACILITY ACTIVE'
        : state === GAME_STATE.PAUSED
          ? 'OPERATIONS PAUSED'
          : state === GAME_STATE.LEVEL_COMPLETE
            ? 'LEVEL COMPLETE'
            : state === GAME_STATE.VICTORY
              ? 'CAMPAIGN VICTORY'
              : 'TIME EXPIRED';
    if (facilityStatus.textContent !== facilityStatusText) {
      facilityStatus.textContent = facilityStatusText;
    }
    const arrayStatusText = state === GAME_STATE.MENU
      ? 'STANDBY'
      : state === GAME_STATE.PLAYING
        ? 'ACTIVE'
        : state === GAME_STATE.PAUSED
          ? 'PAUSED'
          : state === GAME_STATE.LEVEL_COMPLETE
            ? 'COMPLETE'
            : state === GAME_STATE.VICTORY
              ? 'VICTORY'
              : 'TIME EXPIRED';
    if (arrayStatus.textContent !== arrayStatusText) {
      arrayStatus.textContent = arrayStatusText;
    }

    const timerState = levelTimer.getState();
    levelTimerElement.hidden = !timerState.configured;
    if (timerState.configured) {
      const totalSeconds = Math.ceil(timerState.remainingSeconds);
      const timerText = `TIME REMAINING · ${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
      if (levelTimerElement.textContent !== timerText) {
        levelTimerElement.textContent = timerText;
      }
      levelTimerElement.classList.toggle('is-urgent', totalSeconds <= 30);
    } else {
      levelTimerElement.classList.remove('is-urgent');
    }

    const progressPercent = Math.round(sensor.mapping.progress * 100);
    const progressText = String(progressPercent);
    if (heatMapValue.textContent !== progressText) heatMapValue.textContent = progressText;
    const meterWidth = `${progressPercent}%`;
    if (heatMapMeter.style.width !== meterWidth) heatMapMeter.style.width = meterWidth;

    const grain = grainSupply.getState();
    const incomingRateText = grain.incomingRateTonnesPerMinute.toFixed(1);
    const movingRateText = grain.movingThroughputTonnesPerMinute.toFixed(1);
    const inSystemText = grain.inSystemTonnes.toFixed(1);
    if (grainIncomingRate.textContent !== incomingRateText) grainIncomingRate.textContent = incomingRateText;
    if (grainMovingRate.textContent !== movingRateText) grainMovingRate.textContent = movingRateText;
    if (grainInSystem.textContent !== inSystemText) grainInSystem.textContent = inSystemText;

    for (const chute of chuteStates) {
      const elements = chuteHud[chute.id];
      if (!elements) throw new Error(`Missing HUD elements for output chute ${chute.id}.`);
      const allocationText = `${chute.allocationPercent}%`;
      const allocationValue = String(chute.allocationPercent);
      const currentFlowText = chute.currentFlowTonnesPerMinute.toFixed(1);
      const targetFlowText = formatChuteTargetFlow(chute.targetFlowTonnesPerMinute);
      const statusText = getChuteFlowStatus(
        chute.currentFlowTonnesPerMinute,
        transportBlocked,
      );
      const trackWidth = grain.transportCapacityTonnesPerMinute > 0
        ? Math.min(
          chute.currentFlowTonnesPerMinute / grain.transportCapacityTonnesPerMinute * 100,
          100,
        )
        : 0;

      if (elements.allocation.value !== allocationValue) {
        elements.allocation.value = allocationValue;
      }
      if (elements.allocationValue.textContent !== allocationText) {
        elements.allocationValue.textContent = allocationText;
      }
      if (elements.currentFlow.textContent !== currentFlowText) {
        elements.currentFlow.textContent = currentFlowText;
      }
      if (elements.label.textContent !== chute.label) {
        elements.label.textContent = chute.label;
      }
      if (elements.targetFlow.textContent !== targetFlowText) {
        elements.targetFlow.textContent = targetFlowText;
      }
      if (elements.status.textContent !== statusText) {
        elements.status.textContent = statusText;
      }
      elements.status.classList.toggle(
        'chute__status--blocked',
        statusText === 'BLOCKED',
      );
      const trackStyleWidth = `${trackWidth}%`;
      if (elements.track.style.width !== trackStyleWidth) {
        elements.track.style.width = trackStyleWidth;
      }
      elements.allocation.disabled = state !== GAME_STATE.PLAYING;
    }

    const warning = hoppers.getWarning(player.getPosition());
    hopperWarning.hidden = warning === null;
    if (warning) {
      if (hopperWarning.textContent !== warning.message) {
        hopperWarning.textContent = warning.message;
      }
    } else if (hopperWarning.textContent) {
      hopperWarning.textContent = '';
    }

    const indicatorText = isMenu
      ? 'READY'
      : state === GAME_STATE.PLAYING
        ? hasUnmappedLock
          ? sensor.scanProgress > 0 ? 'SCANNING' : 'ALIGNMENT'
          : sensor.lockedSourceIds.length
            ? 'THERMAL LOCK'
            : sensor.detectedCount > 0
              ? 'SWEEP FOR MORE'
              : 'ALIGN TO SEARCH'
        : isComplete ? 'MAP COMPLETE'
        : state === GAME_STATE.PAUSED ? 'STANDBY' : state.replaceAll('_', ' ');
    if (sensorIndicator.textContent !== indicatorText) sensorIndicator.textContent = indicatorText;

    const actors = state === GAME_STATE.PLAYING || isComplete ? [player, bolometer] : [];
    renderer.render(state, {
      actors,
      activeStation: sensor.activeStation,
      stations: sensor.availableStations,
      hoppers: hoppers.getState(),
      environmentLayout: activeLevel.environmentLayout,
    });
  }

  function resetLevelSystems() {
    player.reset();
    bolometer.reset(player.getSensorOrigin(), activeLevel.defaultStationId);
    grainSupply.reset();
    chuteAllocation.reset();
    hoppers.reset();
    levelTimer.reset();
  }

  function startOrRestartLevel() {
    resetLevelSystems();
    states.setState(GAME_STATE.PLAYING);
  }

  function selectLevel(levelId) {
    initializeLevelSystems(getLevelById(levelId));
    renderCurrentState();
  }

  function handleLevelSelectionChange() {
    if (states.state !== GAME_STATE.MENU) {
      levelSelector.value = activeLevel.id;
      return;
    }
    selectLevel(levelSelector.value);
  }

  function continueToNextLevel() {
    const nextLevel = getNextLevel(activeLevel.id);
    if (!nextLevel) throw new RangeError(`Level ${activeLevel.id} has no next level.`);
    selectLevel(nextLevel.id);
    startOrRestartLevel();
  }

  function returnToLevelOne() {
    selectLevel(LEVEL_01.id);
    startOrRestartLevel();
  }

  function returnToMenu() {
    resetLevelSystems();
    states.setState(GAME_STATE.MENU);
  }

  function focusStateAction(state) {
    if (isGameplaySimulationActive(state)) {
      canvas.focus?.({ preventScroll: true });
      return;
    }
    const firstAction = getMenuActionsForState(state, {
      levelNumber: activeLevel.number,
      hasNextLevel: getNextLevel(activeLevel.id) !== null,
    })[0];
    menuButtons[firstAction]?.focus?.({ preventScroll: true });
  }

  menuController = new MenuController(menuButtons, states, {
    startLevel: startOrRestartLevel,
    continueLevel: continueToNextLevel,
    returnToLevelOne,
    returnToMenu,
  });

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    renderer.resize(rect.width * pixelRatio, rect.height * pixelRatio);
    renderCurrentState();
  }

  function update(deltaSeconds) {
    const controls = input.getState();
    const activatePressed = controls.actions.activate && !wasActivateDown;
    const restartPressed = controls.actions.restart && !wasRestartDown;
    const interactPressed = controls.actions.interact && !wasInteractDown;
    wasActivateDown = controls.actions.activate;
    wasRestartDown = controls.actions.restart;
    wasInteractDown = controls.actions.interact;

    if (states.handlePauseInput(controls.actions.pause)) return;
    if (states.state === GAME_STATE.MENU && activatePressed) {
      startOrRestartLevel();
      return;
    }
    const canRestart = states.state === GAME_STATE.PLAYING
      ? restartPressed
      : (states.state === GAME_STATE.LEVEL_COMPLETE
        || states.state === GAME_STATE.VICTORY
        || states.state === GAME_STATE.GAME_OVER)
        && (restartPressed || activatePressed);
    if (canRestart) {
      startOrRestartLevel();
      return;
    }
    runGameplayUpdate(states.state, () => {
      grainSupply.update(deltaSeconds, { transportBlocked: hoppers.hasCloggedHoppers() });
      hoppers.update(grainSupply.getState());
      chuteAllocation.update(grainSupply.getState());
      player.update(deltaSeconds, controls.movement);
      if (interactPressed) {
        const interaction = getNearestOperatorInteraction(player.getPosition(), {
          hoppers,
          bolometer,
        });
        if (interaction?.type === 'hopper') {
          const recovered = hoppers.recover(
            interaction.target.id,
            grainSupply.getState().totalMovedTonnes,
          );
          if (recovered) audio.play('hopperRecovery');
        } else if (interaction?.type === 'station') {
          player.deployToStation(interaction.target);
          bolometer.deployToStation(interaction.target.id);
        }
      }
      bolometer.update(deltaSeconds, controls, player.getSensorOrigin());
      const objective = bolometer.getState();
      const levelObjectives = levelObjectiveEvaluator.evaluate({
        mapping: objective.mapping,
        chutes: chuteAllocation.getState().chutes,
      });
      const timerExpired = levelTimer.update(deltaSeconds);
      const completionState = isFinalLevel(activeLevel.id)
        ? GAME_STATE.VICTORY
        : GAME_STATE.LEVEL_COMPLETE;
      const completed = states.completeLevelIfReady(levelObjectives, completionState);
      if (!completed) states.failLevelIfExpired(timerExpired);
    });
  }

  function frame(timestamp) {
    if (!running || document.hidden) return;

    const deltaSeconds = previousTime === null
      ? 0
      : Math.min((timestamp - previousTime) / 1000, MAX_DELTA_SECONDS);
    previousTime = timestamp;

    update(deltaSeconds);
    renderCurrentState();
    animationFrame = window.requestAnimationFrame(frame);
  }

  function startLoop() {
    if (animationFrame || !running || document.hidden) return;
    previousTime = null;
    animationFrame = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousTime = null;
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      autoPaused = states.state === GAME_STATE.PLAYING;
      if (autoPaused) states.setState(GAME_STATE.PAUSED);
      stopLoop();
      return;
    }

    if (autoPaused) {
      states.setState(GAME_STATE.PLAYING);
      autoPaused = false;
    }
    startLoop();
  }

  const observer = typeof ResizeObserver === 'function'
    ? new ResizeObserver(resizeCanvas)
    : null;
  observer?.observe(canvas);
  window.addEventListener('resize', resizeCanvas, { passive: true });
  document.addEventListener('visibilitychange', handleVisibilityChange);
  const unsubscribeFromStates = states.subscribe((nextState) => {
    if (nextState === GAME_STATE.LEVEL_COMPLETE) audio.play('levelComplete');
    if (nextState === GAME_STATE.VICTORY) audio.play('victory');
    if (nextState === GAME_STATE.GAME_OVER) audio.play('gameOver');
    renderCurrentState();
    focusStateAction(nextState);
  });

  function setNorthAllocation() {
    chuteAllocation.setAllocationPercent('north', Number(chuteHud.north.allocation.value));
    renderCurrentState();
  }

  function setSouthAllocation() {
    chuteAllocation.setAllocationPercent('south', Number(chuteHud.south.allocation.value));
    renderCurrentState();
  }

  chuteHud.north.allocation.addEventListener('input', setNorthAllocation);
  chuteHud.south.allocation.addEventListener('input', setSouthAllocation);
  levelSelector.addEventListener('change', handleLevelSelectionChange);
  audioToggle.addEventListener('click', handleAudioToggle);
  document.addEventListener('pointerdown', activateAudioFromGesture, true);
  document.addEventListener('keydown', activateAudioFromGesture, true);
  renderAudioControl();

  resizeCanvas();
  startLoop();

  // A small internal hook lets development checks switch states and disable the grid.
  // It does not add player-facing controls or start gameplay systems.
  window.granaryEngine = Object.freeze({
    get state() { return states.state; },
    get coordinateSystem() { return Object.freeze({ width: WORLD_WIDTH, height: WORLD_HEIGHT }); },
    getInputState() { return input.getState(); },
    getPlayerPosition() { return player.getPosition(); },
    getBolometerState() { return bolometer.getState(); },
    getGrainSupplyState() { return grainSupply.getState(); },
    getAugerHopperState() { return hoppers.getState(); },
    getSensorStations() { return bolometer.getStations(); },
    getLevel() {
      return Object.freeze({
        id: activeLevel.id,
        name: activeLevel.name,
        objective: activeLevel.objective,
        mappingObjective: { ...activeLevel.mappingObjective },
        environmentLayout: activeLevel.environmentLayout,
      });
    },
    getLevelTimerState() { return levelTimer.getState(); },
    setState(nextState) { return states.setState(nextState); },
    setDebugGrid(enabled) {
      renderer.debugGrid = Boolean(enabled);
      renderCurrentState();
    },
    destroy() {
      running = false;
      stopLoop();
      observer?.disconnect();
      input.destroy();
      menuController.destroy();
      chuteHud.north.allocation.removeEventListener('input', setNorthAllocation);
      chuteHud.south.allocation.removeEventListener('input', setSouthAllocation);
      levelSelector.removeEventListener('change', handleLevelSelectionChange);
      audioToggle.removeEventListener('click', handleAudioToggle);
      document.removeEventListener('pointerdown', activateAudioFromGesture, true);
      document.removeEventListener('keydown', activateAudioFromGesture, true);
      window.removeEventListener('resize', resizeCanvas);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionPreference?.removeEventListener?.('change', handleReducedMotionChange);
      unsubscribeFromStates();
      audio.dispose().catch((error) => {
        console.warn('Granary Bolometer audio feedback could not be disposed:', error);
      });
      delete window.granaryEngine;
    },
  });
}

try {
  initializeGame();
} catch (error) {
  console.error('Granary Bolometer failed to initialize:', error);
  const canvas = document.querySelector('#game-canvas');
  if (canvas) {
    const context = canvas.getContext('2d');
    if (context) {
      context.fillStyle = '#101311';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.fillStyle = '#e9a744';
      context.font = '16px monospace';
      context.fillText('CANVAS INITIALIZATION FAILED', 24, 40);
    }
  }
}
