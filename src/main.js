import './style.css';

import * as THREE from 'three';
import GUI from 'lil-gui';

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ELEMEN HTML
const app = document.querySelector('#app');

const loadingScreen = document.querySelector('#loading');
const loadingText = document.querySelector('#loading-text');

const gameMenu = document.querySelector('#game-menu');
const menuTitle = document.querySelector('#menu-title');
const menuDescription = document.querySelector('#menu-description');
const playButton = document.querySelector('#play-button');

const crosshair = document.querySelector('#crosshair');
const gameInformation = document.querySelector('#game-information');

// KONFIGURASI DASAR
const MODEL_URL = './models/labirin2.glb';

const PLAYER = {
  movementSpeed: 4,
  pointerSpeed: 0.8,
  height: 1.65,
  radius: 0.38,
};

const FLASHLIGHT = {
  intensity: 10,
  distance: 10,
  angle: Math.PI / 7,
  penumbra: 0.6,
  decay: 1.5,
};

const MARKER = {
  maximumDistance: 7,
  size: 0.5,
  wallOffset: 0.025,
};

const FALLBACK_START_POSITION = new THREE.Vector3(0, PLAYER.height, 0);

// STATUS APLIKASI
let mazeModel = null;
let modelLoaded = false;
let gameStarted = false;

// Variabel Waktu Game (Timer)
const GAME_TIME = 180;
let timeRemaining = GAME_TIME;

let spawnPosition = FALLBACK_START_POSITION.clone();
let spawnRotationY = 0;

const mazeMeshes = [];
const wallMeshes = [];
const wallMarks = [];

let keysCollected = 0;
const totalKeys = 5;
const keyObjects = [];

// Elemen UI Kunci
const uiKeyText = document.getElementById('uiKeyText');
uiKeyText.style.position = 'absolute';
uiKeyText.style.top = '20px';
uiKeyText.style.right = '30px';
uiKeyText.style.color = '#ffd700';
uiKeyText.style.fontSize = '24px';
uiKeyText.style.fontWeight = 'bold';
uiKeyText.style.zIndex = '100';
uiKeyText.style.textShadow = '2px 2px 4px #000000';
uiKeyText.innerHTML = `Kunci: 0 / ${totalKeys}`;

// Elemen UI Timer
const uiTimerText = document.createElement('div');
uiTimerText.id = 'uiTimerText';
uiTimerText.style.position = 'absolute';
uiTimerText.style.top = '20px';
uiTimerText.style.left = '50%';
uiTimerText.style.transform = 'translateX(-50%)';
uiTimerText.style.color = '#ff4444';
uiTimerText.style.fontSize = '28px';
uiTimerText.style.fontWeight = 'bold';
uiTimerText.style.zIndex = '100';
uiTimerText.style.textShadow = '2px 2px 4px #000000';
uiTimerText.innerHTML = `Waktu: 03:00`;
uiTimerText.classList.add('hidden');
document.body.appendChild(uiTimerText);

const keyboard = {
  forward: false,
  backward: false,
  left: false,
  right: false,
};

let isMapView = false;
const savedCameraState = {
  position: new THREE.Vector3(),
  rotation: new THREE.Euler(),
  fogNear: 0,
  fogFar: 0,
  hemisphereIntensity: 0,
};

// FUNGSI PEMBUAT TEKSTUR PARTIKEL
function createRainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 64;
  const context = canvas.getContext('2d');

  const gradient = context.createLinearGradient(0, 0, 0, 64);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.8)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');

  context.fillStyle = gradient;
  context.fillRect(0, 0, 8, 64);

  return new THREE.CanvasTexture(canvas);
}

// SCENE
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x010205);
scene.fog = new THREE.Fog(0x010205, 4, 30);

// Environment / Skybox
const gambar = new THREE.TextureLoader();
const px = gambar.load('./img/px.png');
const nx = gambar.load('./img/nx.png');
const py = gambar.load('./img/py.png');
const ny = gambar.load('./img/ny.png');
const pz = gambar.load('./img/pz.png');
const nz = gambar.load('./img/nz.png');

const ruangan = new THREE.BoxGeometry(1000, 1000, 1000);
const ruangDalam = [
  new THREE.MeshBasicMaterial({ map: px, side: THREE.BackSide, fog: false }),
  new THREE.MeshBasicMaterial({ map: nx, side: THREE.BackSide, fog: false }),
  new THREE.MeshBasicMaterial({ map: py, side: THREE.BackSide, fog: false }),
  new THREE.MeshBasicMaterial({ map: ny, side: THREE.BackSide, fog: false }),
  new THREE.MeshBasicMaterial({ map: pz, side: THREE.BackSide, fog: false }),
  new THREE.MeshBasicMaterial({ map: nz, side: THREE.BackSide, fog: false }),
];

const skybox = new THREE.Mesh(ruangan, ruangDalam);
scene.add(skybox);

// PENANDA PEMAIN DI MAP (Titik Lingkaran Merah)
const playerMarkerGeometry = new THREE.CircleGeometry(1.5, 32);
playerMarkerGeometry.rotateX(-Math.PI / 2);
const playerMarkerMaterial = new THREE.MeshBasicMaterial({
  color: 0xff0000,
  depthTest: false
});
const playerMarker = new THREE.Mesh(playerMarkerGeometry, playerMarkerMaterial);
playerMarker.renderOrder = 999;
playerMarker.visible = false;
scene.add(playerMarker);

// SISTEM PARTIKEL HUJAN DERAS
const rainCount = 15000;
const rainGeometry = new THREE.BufferGeometry();
const rainPositions = new Float32Array(rainCount * 3);

for (let i = 0; i < rainCount; i++) {
  rainPositions[i * 3] = (Math.random() - 0.5) * 300;
  rainPositions[i * 3 + 1] = Math.random() * 100;
  rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 300;
}

rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));

const rainMaterial = new THREE.PointsMaterial({
  color: 0x88aaff,
  size: 0.5,
  map: createRainTexture(),
  transparent: true,
  opacity: 0.6,
  depthWrite: false,
  blending: THREE.AdditiveBlending
});

const rainSystem = new THREE.Points(rainGeometry, rainMaterial);
rainSystem.visible = true;
scene.add(rainSystem);

// OBJEK MENAKUTKAN: hantu bayangan tanpa aset tambahan
const SCARY_OBJECT = {
  enabled: true,
  appearInterval: 8,
  visibleDuration: 2.2,
  distanceFromPlayer: 4.5,
  sideRange: 1.6,
  heightOffset: -0.2,
  moveSpeed: 0.7,
};

const scaryObject = new THREE.Group();
scaryObject.name = 'ScaryShadow';
scaryObject.visible = false;

const scaryBodyMaterial = new THREE.MeshStandardMaterial({
  color: 0x080808,
  emissive: 0x220000,
  roughness: 1,
  transparent: true,
  opacity: 0.88,
});

const scaryBody = new THREE.Mesh(
  new THREE.SphereGeometry(0.55, 24, 16),
  scaryBodyMaterial,
);
scaryBody.position.y = 0.85;
scaryBody.scale.set(0.6, 1.8, 0.45);
scaryBody.castShadow = true;
scaryObject.add(scaryBody);

const scaryCloak = new THREE.Mesh(
  new THREE.ConeGeometry(0.45, 2.1, 24, 1, true),
  scaryBodyMaterial,
);
scaryCloak.position.y = 0.05;
scaryCloak.castShadow = true;
scaryObject.add(scaryCloak);

const scaryEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xff1a1a });

const scaryLeftEye = new THREE.Mesh(
  new THREE.SphereGeometry(0.07, 12, 12),
  scaryEyeMaterial,
);
scaryLeftEye.position.set(-0.18, 1.15, -0.42);
scaryObject.add(scaryLeftEye);

const scaryRightEye = new THREE.Mesh(
  new THREE.SphereGeometry(0.07, 12, 12),
  scaryEyeMaterial,
);
scaryRightEye.position.set(0.18, 1.15, -0.42);
scaryObject.add(scaryRightEye);

const scaryMouth = new THREE.Mesh(
  new THREE.RingGeometry(0.08, 0.13, 16),
  new THREE.MeshBasicMaterial({
    color: 0x000000,
    side: THREE.DoubleSide,
  }),
);
scaryMouth.position.set(0, 0.9, -0.43);
scaryObject.add(scaryMouth);

const scaryLight = new THREE.PointLight(0xff1111, 0, 4);
scaryLight.position.set(0, 1.1, -0.35);
scaryObject.add(scaryLight);

scene.add(scaryObject);

let scaryTimer = SCARY_OBJECT.appearInterval * 0.7;
let scaryVisibleTimer = 0;



// CAMERA
const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 10000);
camera.position.set(10, 15, 20);
scene.add(camera);

// AUDIO AMBIENT MENAKUTKAN
// File audio diletakkan di: public/sounds/scary.wav
// Audio akan looping dari awal bermain sampai game selesai.
const audioListener = new THREE.AudioListener();
camera.add(audioListener);

const scarySound = new THREE.Audio(audioListener);
const audioLoader = new THREE.AudioLoader();

audioLoader.load(
  './sound/scary.mp3',
  (buffer) => {
    scarySound.setBuffer(buffer);
    scarySound.setLoop(true);
    scarySound.setVolume(0.45);

    if (gameStarted) {
      startScarySound();
    }
  },
  undefined,
  (error) => {
    console.warn('Audio scary.snd.txt gagal dimuat. Periksa folder public/sound/.', error);
  },
);

function startScarySound() {
  if (!scarySound.buffer) return;
  if (!scarySound.isPlaying) {
    scarySound.play();
  }
}

function stopScarySound() {
  if (scarySound.isPlaying) {
    scarySound.stop();
  }
}

// RENDERER
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.75;

app.appendChild(renderer.domElement);

renderer.domElement.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

// KONTROL KAMERA PRATINJAU
const previewControls = new OrbitControls(camera, renderer.domElement);
previewControls.enableDamping = true;
previewControls.dampingFactor = 0.07;
previewControls.enablePan = true;
previewControls.enableZoom = true;
previewControls.enableRotate = true;
previewControls.minDistance = 1;
previewControls.maxDistance = 1000;

// KONTROL FIRST-PERSON
const playerControls = new PointerLockControls(camera, document.body);
playerControls.pointerSpeed = PLAYER.pointerSpeed;
playerControls.minPolarAngle = THREE.MathUtils.degToRad(10);
playerControls.maxPolarAngle = THREE.MathUtils.degToRad(170);

// PENCAHAYAAN GELAP
const hemisphereLight = new THREE.HemisphereLight(0x334455, 0x000000, 0);
scene.add(hemisphereLight);

const directionalLight = new THREE.DirectionalLight(0x607080, 0);
directionalLight.position.set(20, 30, 15);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.set(2048, 2048);
directionalLight.shadow.camera.left = -50;
directionalLight.shadow.camera.right = 50;
directionalLight.shadow.camera.top = 50;
directionalLight.shadow.camera.bottom = -50;
directionalLight.shadow.camera.near = 0.1;
directionalLight.shadow.camera.far = 150;
scene.add(directionalLight);

// SENTER PEMAIN
const flashlight = new THREE.SpotLight(
  0xf4f7ff,
  FLASHLIGHT.intensity,
  FLASHLIGHT.distance,
  FLASHLIGHT.angle,
  FLASHLIGHT.penumbra,
  FLASHLIGHT.decay,
);

flashlight.position.set(0, -0.12, 0.05);
flashlight.castShadow = true;
flashlight.shadow.mapSize.set(1024, 1024);
flashlight.shadow.camera.near = 0.1;
flashlight.shadow.camera.far = FLASHLIGHT.distance;
flashlight.shadow.bias = -0.0002;

const flashlightTarget = new THREE.Object3D();
flashlightTarget.position.set(0, 0, -1);
camera.add(flashlight);
camera.add(flashlightTarget);
flashlight.target = flashlightTarget;
flashlight.visible = false;

// HELPER
const axesHelper = new THREE.AxesHelper(5);
axesHelper.visible = false;
scene.add(axesHelper);

const gridHelper = new THREE.GridHelper(100, 100, 0x555555, 0x222222);
gridHelper.visible = false;
scene.add(gridHelper);

// OBJEK BANTU UNTUK PERHITUNGAN
const clock = new THREE.Clock();
const collisionRaycaster = new THREE.Raycaster();
const markerRaycaster = new THREE.Raycaster();
const scaryRaycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);

const moveDirection = new THREE.Vector3();
const forwardDirection = new THREE.Vector3();
const rightDirection = new THREE.Vector3();
const sideOffset = new THREE.Vector3();
const rayOrigin = new THREE.Vector3();

// FUNGSI UMUM
function resetKeyboard() {
  keyboard.forward = false;
  keyboard.backward = false;
  keyboard.left = false;
  keyboard.right = false;
}

function showGameMenu({ title, description, buttonText }) {
  menuTitle.textContent = title;
  menuDescription.textContent = description;
  playButton.textContent = buttonText;

  gameMenu.classList.remove('hidden');
  crosshair.classList.add('hidden');
  gameInformation.classList.add('hidden');
  uiKeyText.classList.add('hidden');
  uiTimerText.classList.add('hidden');

  gui.domElement.style.display = '';
}

function hideGameMenu() {
  gameMenu.classList.add('hidden');
  crosshair.classList.remove('hidden');
  gameInformation.classList.remove('hidden');
  uiKeyText.classList.remove('hidden');
  uiTimerText.classList.remove('hidden');

  gui.domElement.style.display = 'none';
}

// KAMERA PRATINJAU
function focusCameraOnModel(model) {
  const boundingBox = new THREE.Box3().setFromObject(model);
  const center = boundingBox.getCenter(new THREE.Vector3());
  const size = boundingBox.getSize(new THREE.Vector3());
  const maximumSize = Math.max(size.x, size.y, size.z);

  const distance = maximumSize / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

  camera.position.set(
    center.x + distance * 0.45,
    center.y + distance * 0.8,
    center.z + distance * 0.65,
  );

  camera.near = Math.max(maximumSize / 1000, 0.01);
  camera.far = Math.max(maximumSize * 20, 100);
  camera.updateProjectionMatrix();

  previewControls.target.copy(center);
  previewControls.update();
}

// START POINT PEMAIN
function configureStartPoint(model) {
  const startPoint = model.getObjectByName('StartPoint');

  if (!startPoint) {
    spawnPosition = FALLBACK_START_POSITION.clone();
    spawnRotationY = 0;
    return;
  }

  model.updateMatrixWorld(true);

  const worldPosition = new THREE.Vector3();
  const worldQuaternion = new THREE.Quaternion();

  startPoint.getWorldPosition(worldPosition);
  startPoint.getWorldQuaternion(worldQuaternion);

  spawnPosition.set(worldPosition.x, worldPosition.y, worldPosition.z);
  const startEuler = new THREE.Euler().setFromQuaternion(worldQuaternion, 'YXZ');
  spawnRotationY = startEuler.y - (Math.PI / 2);
  startPoint.visible = false;
}

function resetPlayerPosition() {
  camera.position.copy(spawnPosition);
  camera.rotation.set(0, spawnRotationY, 0, 'YXZ');
  resetKeyboard();
}

// MEMBUAT TEKSTUR CAT SILANG (X) SECARA PROSEDURAL
function createPaintTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;

  const context = canvas.getContext('2d');
  context.clearRect(0, 0, canvas.width, canvas.height);

  context.lineWidth = 32;
  context.lineCap = 'round';
  context.strokeStyle = '#e62e2e';

  context.beginPath();
  context.moveTo(40, 40);
  context.lineTo(216, 216);
  context.moveTo(216, 40);
  context.lineTo(40, 216);
  context.stroke();

  context.fillStyle = '#e62e2e';
  for (let i = 0; i < 8; i++) {
    context.beginPath();
    const x = 128 + (Math.random() - 0.5) * 180;
    const y = 128 + (Math.random() - 0.5) * 180;
    const radius = Math.random() * 6 + 2;
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return texture;
}

// MEMBUAT TANDA CAT PADA TEMBOK
function createWallMark(intersection) {
  if (!intersection || !intersection.face) return;

  const texture = createPaintTexture();
  const geometry = new THREE.PlaneGeometry(MARKER.size, MARKER.size);

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    alphaTest: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const mark = new THREE.Mesh(geometry, material);
  mark.name = `WallMark_${wallMarks.length + 1}`;

  const normalMatrix = new THREE.Matrix3().getNormalMatrix(intersection.object.matrixWorld);
  const worldNormal = intersection.face.normal.clone().applyMatrix3(normalMatrix).normalize();

  const directionToCamera = camera.position.clone().sub(intersection.point).normalize();
  if (worldNormal.dot(directionToCamera) < 0) {
    worldNormal.negate();
  }

  mark.position.copy(intersection.point).addScaledVector(worldNormal, MARKER.wallOffset);

  const lookTarget = mark.position.clone().add(worldNormal);
  mark.lookAt(lookTarget);
  mark.rotateZ((Math.random() - 0.5) * 0.5);

  mark.renderOrder = 10;
  scene.add(mark);
  wallMarks.push(mark);
}

// FUNGSI MAP DAN RESTART GAME
function markWallFromCrosshair() {
  if (!gameStarted || !playerControls.isLocked) return;

  markerRaycaster.setFromCamera(screenCenter, camera);
  markerRaycaster.near = 0;
  markerRaycaster.far = MARKER.maximumDistance;

  const intersections = markerRaycaster.intersectObjects(wallMeshes, true);
  if (intersections.length === 0) return;

  createWallMark(intersections[0]);
}

function toggleMapView() {
  if (!gameStarted || !mazeModel) return;
  if (!playerControls.isLocked && !isMapView) return;

  isMapView = !isMapView;
  if (isMapView) {
    savedCameraState.position.copy(camera.position);
    savedCameraState.rotation.copy(camera.rotation);
    savedCameraState.fogNear = scene.fog.near;
    savedCameraState.fogFar = scene.fog.far;
    savedCameraState.hemisphereIntensity = hemisphereLight.intensity;

    playerControls.unlock();
    hideScaryObject();

    playerMarker.position.set(camera.position.x, camera.position.y + 5, camera.position.z);
    playerMarker.rotation.y = camera.rotation.y;
    playerMarker.visible = true;

    const boundingBox = new THREE.Box3().setFromObject(mazeModel);
    const center = boundingBox.getCenter(new THREE.Vector3());
    const size = boundingBox.getSize(new THREE.Vector3());
    const maxSize = Math.max(size.x, size.z);

    const tinggiKamera = Math.max(center.y + maxSize * 1.1, 50);
    camera.position.set(center.x, tinggiKamera, center.z);
    camera.rotation.set(-Math.PI / 2, 0, 0, 'YXZ');

    flashlight.visible = false;
    hemisphereLight.intensity = 5.0;
    scene.fog.near = tinggiKamera + 1000;
    scene.fog.far = tinggiKamera + 2000;

  } else {
    camera.position.copy(savedCameraState.position);
    camera.rotation.copy(savedCameraState.rotation);

    flashlight.visible = guiParameters.flashlightEnabled;

    scene.fog.near = savedCameraState.fogNear;
    scene.fog.far = savedCameraState.fogFar;
    hemisphereLight.intensity = savedCameraState.hemisphereIntensity;

    playerMarker.visible = false;
    playerControls.lock();
  }
}

// FUNGSI UNTUK RESET KESELURUHAN GAME
function restartGame(reason) {
  gameStarted = false;
  playerControls.unlock();

  // Reset Posisi Pemain
  resetPlayerPosition();
  hideScaryObject();
  stopScarySound();
  scaryTimer = SCARY_OBJECT.appearInterval * 0.7;

  // Reset Waktu Timer
  timeRemaining = GAME_TIME;
  const minutes = Math.floor(timeRemaining / 60);
  const seconds = Math.floor(timeRemaining % 60);
  uiTimerText.innerHTML = `Waktu: ${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;

  // Reset Kunci
  keysCollected = 0;
  uiKeyText.innerHTML = `Kunci: ${keysCollected} / ${totalKeys}`;
  keyObjects.forEach((key) => {
    key.visible = true;
    key.userData.collected = false;
  });

  // Hapus Tanda Cat
  guiParameters.removeAllMarkers();

  // Tampilkan Pesan Sesuai Kondisi Akhir
  showGameMenu({
    title: reason === 'timeout' ? 'Waktu Habis!' : 'Kamu Menang!',
    description: reason === 'timeout' ? 'Kamu gagal keluar dari labirin tepat waktu.' : 'Kamu berhasil mengumpulkan semua kunci!',
    buttonText: 'Main Lagi',
  });
}

// KEYBOARD
window.addEventListener('keydown', (event) => {
  switch (event.code) {
    case 'KeyW':
    case 'ArrowUp':
      keyboard.forward = true;
      break;
    case 'KeyS':
    case 'ArrowDown':
      keyboard.backward = true;
      break;
    case 'KeyA':
    case 'ArrowLeft':
      keyboard.left = true;
      break;
    case 'KeyD':
    case 'ArrowRight':
      keyboard.right = true;
      break;
    case 'KeyF':
      if (gameStarted) {
        flashlight.visible = !flashlight.visible;
        guiParameters.flashlightEnabled = flashlight.visible;
      }
      break;
    case 'KeyR':
      if (gameStarted) {
        resetPlayerPosition();
      }
      break;
    case 'KeyK':
      markWallFromCrosshair();
      break;
    case 'KeyM':
      toggleMapView();
      break;
    default:
      break;
  }
});

window.addEventListener('keyup', (event) => {
  switch (event.code) {
    case 'KeyW':
    case 'ArrowUp':
      keyboard.forward = false;
      break;
    case 'KeyS':
    case 'ArrowDown':
      keyboard.backward = false;
      break;
    case 'KeyA':
    case 'ArrowLeft':
      keyboard.left = false;
      break;
    case 'KeyD':
    case 'ArrowRight':
      keyboard.right = false;
      break;
    default:
      break;
  }
});

window.addEventListener('blur', () => {
  resetKeyboard();
});

// MEMUAT MODEL GLB
const gltfLoader = new GLTFLoader();

gltfLoader.load(
  MODEL_URL,
  (gltf) => {
    mazeModel = gltf.scene;
    mazeModel.name = 'MazeModel';

    mazeModel.position.set(0, 0, 0);
    mazeModel.rotation.set(0, 0, 0);
    mazeModel.scale.setScalar(1);

    mazeModel.traverse((object) => {
      if (!object.isMesh) return;

      object.castShadow = true;
      object.receiveShadow = true;

      mazeMeshes.push(object);

      const isWall = /wall|walls|dinding/i.test(object.name);
      const isKey = /kunci|key/i.test(object.name);

      if (isWall) {
        wallMeshes.push(object);

      } else if (isKey) {
        object.userData.collected = false;
        keyObjects.push(object);

        object.material = new THREE.MeshStandardMaterial({
          color: 0xffd700,
          emissive: 0xaa7700,
          metalness: 1.0,
          roughness: 0.2
        });
        return;
      }

      const materials = Array.isArray(object.material) ? object.material : [object.material];

      materials.forEach((material) => {
        if (!material) return;
        if (isWall) material.side = THREE.DoubleSide;
        if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
        material.needsUpdate = true;
      });
    });

    scene.add(mazeModel);
    mazeModel.updateMatrixWorld(true);

    if (wallMeshes.length === 0) {
      mazeMeshes.forEach((mesh) => {
        const isFloor = /floor|ground|lantai/i.test(mesh.name);

        if (!isFloor) {
          wallMeshes.push(mesh);
          const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          materials.forEach((material) => {
            if (material) {
              material.side = THREE.DoubleSide;
              material.needsUpdate = true;
            }
          });
        }
      });
    }

    configureStartPoint(mazeModel);
    focusCameraOnModel(mazeModel);

    modelLoaded = true;
    loadingScreen.style.display = 'none';
    playButton.disabled = false;
    playButton.textContent = 'Mulai Bermain';
  },
  (progressEvent) => {
    if (!progressEvent.total) {
      loadingText.textContent = 'Memuat...';
      return;
    }
    const progress = Math.round((progressEvent.loaded / progressEvent.total) * 100);
    loadingText.textContent = `${progress}%`;
  },
  (error) => {
    loadingText.textContent = 'Model gagal dimuat. Periksa public/models/labirin2.glb';
  }
);

// TOMBOL BERMAIN
playButton.addEventListener('click', () => {
  if (!modelLoaded) return;

  if (audioListener.context.state === 'suspended') {
    audioListener.context.resume();
  }

  if (!gameStarted) {
    gameStarted = true;
    resetPlayerPosition();
  }

  previewControls.enabled = false;
  flashlight.visible = guiParameters.flashlightEnabled;
  playerControls.lock();
});

// EVENT POINTER LOCK
playerControls.addEventListener('lock', () => {
  hideGameMenu();
  flashlight.visible = guiParameters.flashlightEnabled;
  resetKeyboard();
  if (gameStarted) {
    startScarySound();
  }
});

playerControls.addEventListener('unlock', () => {
  resetKeyboard();
  if (!gameStarted) return;
  if (isMapView) return;

  if (scarySound.isPlaying) {
    scarySound.pause();
  }

  showGameMenu({
    title: 'Permainan Dijeda',
    description: 'Klik tombol di bawah untuk kembali menjelajahi labirin.',
    buttonText: 'Lanjut Bermain',
  });
});

// COLLISION SEDERHANA
function isMovementBlocked(direction, movementDistance) {
  if (wallMeshes.length === 0) return false;

  sideOffset.crossVectors(direction, camera.up).normalize().multiplyScalar(PLAYER.radius * 0.7);

  const horizontalOffsets = [0, 1, -1];
  const verticalOffsets = [-PLAYER.height * 0.75, -PLAYER.height * 0.3];

  for (const verticalOffset of verticalOffsets) {
    for (const horizontalOffset of horizontalOffsets) {
      rayOrigin.copy(camera.position);
      rayOrigin.y += verticalOffset;
      rayOrigin.addScaledVector(sideOffset, horizontalOffset);

      collisionRaycaster.set(rayOrigin, direction);
      collisionRaycaster.near = 0;
      collisionRaycaster.far = PLAYER.radius + movementDistance;

      const intersections = collisionRaycaster.intersectObjects(wallMeshes, true);
      if (intersections.length > 0) return true;
    }
  }

  return false;
}

// PERGERAKAN PEMAIN
function updatePlayer(deltaTime) {
  if (!playerControls.isLocked) return;

  let forwardInput = 0;
  let sideInput = 0;

  if (keyboard.forward) forwardInput += 1;
  if (keyboard.backward) forwardInput -= 1;
  if (keyboard.right) sideInput += 1;
  if (keyboard.left) sideInput -= 1;

  if (forwardInput === 0 && sideInput === 0) return;

  playerControls.getDirection(forwardDirection);
  forwardDirection.y = 0;

  if (forwardDirection.lengthSq() === 0) return;

  forwardDirection.normalize();
  rightDirection.crossVectors(forwardDirection, camera.up).normalize();

  moveDirection.set(0, 0, 0);
  moveDirection.addScaledVector(forwardDirection, forwardInput);
  moveDirection.addScaledVector(rightDirection, sideInput);

  if (moveDirection.lengthSq() === 0) return;

  moveDirection.normalize();
  const movementDistance = PLAYER.movementSpeed * deltaTime;

  if (!isMovementBlocked(moveDirection, movementDistance)) {
    camera.position.addScaledVector(moveDirection, movementDistance);
    return;
  }

  if (forwardInput !== 0) {
    const forwardMove = forwardDirection.clone().multiplyScalar(Math.sign(forwardInput));
    if (!isMovementBlocked(forwardMove, movementDistance)) {
      camera.position.addScaledVector(forwardMove, movementDistance);
    }
  }

  if (sideInput !== 0) {
    const sideMove = rightDirection.clone().multiplyScalar(Math.sign(sideInput));
    if (!isMovementBlocked(sideMove, movementDistance)) {
      camera.position.addScaledVector(sideMove, movementDistance);
    }
  }
}

// PENGATURAN KUNCI, TIMER, HUJAN, DAN DEBU
const keyBox = new THREE.Box3();
const keyCenter = new THREE.Vector3();

function updateKeys() {
  for (let i = 0; i < keyObjects.length; i++) {
    const key = keyObjects[i];

    if (key.userData.collected) continue;

    keyBox.setFromObject(key);
    keyBox.getCenter(keyCenter);

    const jarakX = camera.position.x - keyCenter.x;
    const jarakZ = camera.position.z - keyCenter.z;
    const jarakMendatar = Math.sqrt(jarakX * jarakX + jarakZ * jarakZ);

    if (jarakMendatar < 0.5) {
      key.visible = false;
      key.userData.collected = true;

      keysCollected++;
      uiKeyText.innerHTML = `Kunci: ${keysCollected} / ${totalKeys}`;

      if (keysCollected >= totalKeys) {
        setTimeout(() => {
          restartGame('win');
        }, 500);
      }
    }
  }
}

function updateTimer(deltaTime) {
  if (!gameStarted || !playerControls.isLocked || isMapView) return;

  timeRemaining -= deltaTime;

  if (timeRemaining <= 0) {
    timeRemaining = 0;
    restartGame('timeout');
    return;
  }

  const minutes = Math.floor(timeRemaining / 60);
  const seconds = Math.floor(timeRemaining % 60);
  uiTimerText.innerHTML = `Waktu: ${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function updateRain() {
  if (!rainSystem.visible) return;

  const positions = rainGeometry.attributes.position.array;

  for (let i = 0; i < rainCount; i++) {
    positions[i * 3 + 1] -= 1.0;

    if (positions[i * 3 + 1] < 0) {
      positions[i * 3 + 1] = 100;
      positions[i * 3] = (Math.random() - 0.5) * 300;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 300;
    }
  }

  rainGeometry.attributes.position.needsUpdate = true;
}

function hideScaryObject() {
  scaryObject.visible = false;
  scaryVisibleTimer = 0;
  scaryLight.intensity = 0;
}

function showScaryObject() {
  if (!gameStarted || !playerControls.isLocked || isMapView) return;

  const lookDirection = new THREE.Vector3();
  playerControls.getDirection(lookDirection);
  lookDirection.y = 0;

  if (lookDirection.lengthSq() === 0) return;

  lookDirection.normalize();

  const right = new THREE.Vector3()
    .crossVectors(lookDirection, camera.up)
    .normalize();

  const side = (Math.random() - 0.5) * SCARY_OBJECT.sideRange;

  let distance = SCARY_OBJECT.distanceFromPlayer + Math.random() * 1.2;

  scaryRaycaster.set(camera.position, lookDirection);
  scaryRaycaster.near = 0;
  scaryRaycaster.far = distance;

  const wallHits = scaryRaycaster.intersectObjects(wallMeshes, true);

  if (wallHits.length > 0) {
    distance = Math.max(1.7, wallHits[0].distance - 0.7);
  }

  scaryObject.position
    .copy(camera.position)
    .addScaledVector(lookDirection, distance)
    .addScaledVector(right, side);

  scaryObject.position.y = camera.position.y + SCARY_OBJECT.heightOffset;

  const lookTarget = camera.position.clone();
  lookTarget.y = scaryObject.position.y + 0.7;

  scaryObject.lookAt(lookTarget);

  scaryObject.visible = true;
  scaryVisibleTimer = SCARY_OBJECT.visibleDuration;
  scaryLight.intensity = 1.1;
}

function updateScaryObject(deltaTime) {
  if (!SCARY_OBJECT.enabled || !gameStarted || !playerControls.isLocked || isMapView) {
    hideScaryObject();
    return;
  }

  if (scaryObject.visible) {
    scaryVisibleTimer -= deltaTime;

    const target = camera.position.clone();
    target.y = scaryObject.position.y + 0.7;
    scaryObject.lookAt(target);

    const directionToPlayer = new THREE.Vector3(
      camera.position.x - scaryObject.position.x,
      0,
      camera.position.z - scaryObject.position.z,
    );

    const distanceToPlayer = directionToPlayer.length();

    if (distanceToPlayer > 1.6) {
      directionToPlayer.normalize();
      scaryObject.position.addScaledVector(
        directionToPlayer,
        SCARY_OBJECT.moveSpeed * deltaTime,
      );
    }

    const pulse = (Math.sin(clock.elapsedTime * 10) + 1) * 0.35;

    scaryLight.intensity = 0.8 + pulse;
    scaryObject.scale.setScalar(
      1 + Math.sin(clock.elapsedTime * 7) * 0.04,
    );

    if (scaryVisibleTimer <= 0) {
      hideScaryObject();
    }

    return;
  }

  scaryTimer -= deltaTime;

  if (scaryTimer <= 0) {
    showScaryObject();
    scaryTimer = SCARY_OBJECT.appearInterval + Math.random() * 5;
  }
}

// GUI
const guiParameters = {
  background: '#010205',
  hemisphereIntensity: hemisphereLight.intensity,
  directionalIntensity: directionalLight.intensity,
  exposure: renderer.toneMappingExposure,
  movementSpeed: PLAYER.movementSpeed,
  pointerSpeed: PLAYER.pointerSpeed,
  flashlightEnabled: true,
  flashlightIntensity: flashlight.intensity,
  flashlightDistance: flashlight.distance,
  flashlightAngle: THREE.MathUtils.radToDeg(flashlight.angle),
  flashlightPenumbra: flashlight.penumbra,
  fogNear: scene.fog.near,
  fogFar: scene.fog.far,
  showGrid: gridHelper.visible,
  showAxes: axesHelper.visible,
  wireframe: false,
  rainEnabled: true,
  scaryEnabled: SCARY_OBJECT.enabled,
  scaryInterval: SCARY_OBJECT.appearInterval,
  scaryDuration: SCARY_OBJECT.visibleDuration,
  scaryDistance: SCARY_OBJECT.distanceFromPlayer,

  resetPlayer() {
    resetPlayerPosition();
  },
  resetPreviewCamera() {
    if (mazeModel) {
      focusCameraOnModel(mazeModel);
    }
  },
  removeLastMarker() {
    const mark = wallMarks.pop();
    if (!mark) return;

    scene.remove(mark);
    if (mark.material.map) mark.material.map.dispose();
    mark.material.dispose();
    mark.geometry.dispose();
  },
  removeAllMarkers() {
    while (wallMarks.length > 0) {
      const mark = wallMarks.pop();
      scene.remove(mark);
      if (mark.material.map) mark.material.map.dispose();
      mark.material.dispose();
      mark.geometry.dispose();
    }
  },
};

const gui = new GUI({ title: 'Pengaturan Labirin' });

const environmentFolder = gui.addFolder('Lingkungan');
environmentFolder.addColor(guiParameters, 'background').name('Warna gelap').onChange((value) => {
  scene.background.set(value);
  scene.fog.color.set(value);
});
environmentFolder.add(guiParameters, 'hemisphereIntensity', 0, 1, 0.01).name('Cahaya lingkungan').onChange((value) => {
  hemisphereLight.intensity = value;
});
environmentFolder.add(guiParameters, 'directionalIntensity', 0, 2, 0.01).name('Cahaya arah').onChange((value) => {
  directionalLight.intensity = value;
});
environmentFolder.add(guiParameters, 'exposure', 0.1, 3, 0.05).name('Exposure').onChange((value) => {
  renderer.toneMappingExposure = value;
});
environmentFolder.add(guiParameters, 'fogNear', 0, 20, 0.5).name('Kabut mulai').onChange((value) => {
  scene.fog.near = value;
});
environmentFolder.add(guiParameters, 'fogFar', 5, 100, 1).name('Kabut berakhir').onChange((value) => {
  scene.fog.far = Math.max(value, scene.fog.near + 1);
});
environmentFolder.add(guiParameters, 'rainEnabled').name('Hujan').onChange((value) => {
  rainSystem.visible = value;
});

const scaryFolder = gui.addFolder('Objek Menakutkan');

scaryFolder.add(guiParameters, 'scaryEnabled')
  .name('Aktif')
  .onChange((value) => {
    SCARY_OBJECT.enabled = value;

    if (!value) {
      hideScaryObject();
    }
  });

scaryFolder.add(guiParameters, 'scaryInterval', 3, 20, 1)
  .name('Jeda muncul')
  .onChange((value) => {
    SCARY_OBJECT.appearInterval = value;
    scaryTimer = Math.min(scaryTimer, value);
  });

scaryFolder.add(guiParameters, 'scaryDuration', 0.7, 5, 0.1)
  .name('Durasi terlihat')
  .onChange((value) => {
    SCARY_OBJECT.visibleDuration = value;
  });

scaryFolder.add(guiParameters, 'scaryDistance', 2, 9, 0.25)
  .name('Jarak muncul')
  .onChange((value) => {
    SCARY_OBJECT.distanceFromPlayer = value;
  });

const playerFolder = gui.addFolder('Pemain');
playerFolder.add(guiParameters, 'movementSpeed', 1, 10, 0.25).name('Kecepatan').onChange((value) => {
  PLAYER.movementSpeed = value;
});
playerFolder.add(guiParameters, 'pointerSpeed', 0.1, 2, 0.05).name('Sensitivitas mouse').onChange((value) => {
  PLAYER.pointerSpeed = value;
  playerControls.pointerSpeed = value;
});
playerFolder.add(guiParameters, 'resetPlayer').name('Kembali ke awal');

const flashlightFolder = gui.addFolder('Senter');
flashlightFolder.add(guiParameters, 'flashlightEnabled').name('Senter aktif').onChange((value) => {
  flashlight.visible = value && gameStarted;
});
flashlightFolder.add(guiParameters, 'flashlightIntensity', 0, 300, 1).name('Intensitas').onChange((value) => {
  flashlight.intensity = value;
});
flashlightFolder.add(guiParameters, 'flashlightDistance', 5, 60, 1).name('Jarak cahaya').onChange((value) => {
  flashlight.distance = value;
  flashlight.shadow.camera.far = value;
  flashlight.shadow.camera.updateProjectionMatrix();
});
flashlightFolder.add(guiParameters, 'flashlightAngle', 10, 60, 1).name('Lebar cahaya').onChange((value) => {
  flashlight.angle = THREE.MathUtils.degToRad(value);
});
flashlightFolder.add(guiParameters, 'flashlightPenumbra', 0, 1, 0.05).name('Tepi lembut').onChange((value) => {
  flashlight.penumbra = value;
});

const displayFolder = gui.addFolder('Tampilan Model');
displayFolder.add(guiParameters, 'showGrid').name('Tampilkan grid').onChange((value) => {
  gridHelper.visible = value;
});
displayFolder.add(guiParameters, 'showAxes').name('Tampilkan sumbu').onChange((value) => {
  axesHelper.visible = value;
});
displayFolder.add(guiParameters, 'wireframe').name('Wireframe').onChange((value) => {
  if (!mazeModel) return;
  mazeModel.traverse((object) => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      if (material) material.wireframe = value;
    });
  });
});
displayFolder.add(guiParameters, 'resetPreviewCamera').name('Kamera pratinjau');

const markerFolder = gui.addFolder('Penanda Tembok');
markerFolder.add(guiParameters, 'removeLastMarker').name('Hapus cat terakhir');
markerFolder.add(guiParameters, 'removeAllMarkers').name('Hapus semua cat');

// RESIZE
function handleResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
}
window.addEventListener('resize', handleResize);

// ANIMATION LOOP
function animate() {
  requestAnimationFrame(animate);

  const deltaTime = Math.min(clock.getDelta(), 0.05);

  if (previewControls.enabled) {
    previewControls.update();
  }

  if (modelLoaded && gameStarted && playerControls.isLocked) {
    updatePlayer(deltaTime);
    updateKeys();
    updateTimer(deltaTime);
    updateRain();
    updateScaryObject(deltaTime);
  }

  renderer.render(scene, camera);
}

animate();