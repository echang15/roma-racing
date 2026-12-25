import './style.css';
import { Game } from './game';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;

const hud = {
  hudTop: document.getElementById('hud-top')!,
  hudBottom: document.getElementById('hud-bottom')!,
  score: document.getElementById('hud-score')!,
  best: document.getElementById('hud-best')!,
  stageNum: document.getElementById('hud-stage')!,
  stageName: document.getElementById('hud-stage-name')!,
  time: document.getElementById('hud-time')!,
  progressFill: document.getElementById('hud-progress-fill')!,
  progressCar: document.getElementById('hud-progress-car') || document.querySelector('.progress-car')!,
  dist: document.getElementById('hud-dist')!,
  speed: document.getElementById('hud-speed')!,
  gear: document.getElementById('hud-gear')!,
  turboFill: document.getElementById('hud-turbo-fill')!,
  rpmBar: document.getElementById('hud-rpm-bar')!,
  radioLabel: document.getElementById('hud-radio')!,
  camLabel: document.getElementById('hud-cam')!,
  announcement: document.getElementById('announcement')!,
  overlayTitle: document.getElementById('overlay-title')!,
  overlayPause: document.getElementById('overlay-pause')!,
  overlayGameover: document.getElementById('overlay-gameover')!,
  gameoverTitle: document.getElementById('gameover-title')!,
  gameoverSubtitle: document.getElementById('gameover-subtitle')!,
  finalScore: document.getElementById('final-score')!,
  finalDist: document.getElementById('final-dist')!,
  finalTopSpeed: document.getElementById('final-top-speed')!,
};

const game = new Game(canvas, hud);

const stageBtns = document.querySelectorAll<HTMLButtonElement>('.stage-btn');
stageBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    stageBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const stageIdx = Number(btn.dataset.stage || '0');
    game.selectStage(stageIdx);
  });
});

document.getElementById('btn-start')?.addEventListener('click', () => {
  game.startGame();
});

document.getElementById('btn-restart')?.addEventListener('click', () => {
  game.startGame();
});

document.getElementById('btn-radio')?.addEventListener('click', () => {
  game.toggleRadio();
});

document.getElementById('btn-cam')?.addEventListener('click', () => {
  game.toggleCamera();
});

document.getElementById('btn-menu')?.addEventListener('click', () => {
  game.pauseGame();
});

document.getElementById('btn-resume')?.addEventListener('click', () => {
  game.resumeGame();
});

document.getElementById('btn-pause-restart')?.addEventListener('click', () => {
  game.startGame();
});

document.getElementById('btn-main-menu')?.addEventListener('click', () => {
  game.returnToMainMenu();
});
