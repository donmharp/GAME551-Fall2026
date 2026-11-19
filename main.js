import * as THREE from 'https://cdn.jsdelivr.net/gh/mesquite-mocap/mesquite.cc@latest/build-static/three.module.js';
import { ARButton } from 'https://cdn.jsdelivr.net/gh/mesquite-mocap/mesquite.cc/build-static/ARButton.js';
import { XREstimatedLight } from "https://cdn.jsdelivr.net/gh/mesquite-mocap/mesquite.cc/build-static/XREstimatedLight.js";
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Connect to AWS Server
//ssh -i ~/.ssh/game551.pem ubuntu@ec2-54-165-108-40.compute-1.amazonaws.com

// Clone Repo
// 

// Update Repo
// 

//#region Global Objects/Variables

// LAYERS:
// 0 - Default
// 1 - Blocks
// 2 - Highlight
// 3 - Ground

// Core
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth/window.innerHeight, 0.1, 1000);
const light = new THREE.AmbientLight(0xffffff, 10);
scene.add(light);

// Rendering
const renderer = new THREE.WebGLRenderer();
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);
let last = performance.now();
const canvas = renderer.domElement;

// World Scaling
const fullScaleFactor = 1;
const miniScaleFactor = 0.1;
let useMini = false;
let currentScaleFactor = fullScaleFactor;

// XR
let usingXR = true;
let xrController;
let xrReticle;
let hitTestSource = null;
let hitTestSourceRequested = false;

//#region Input

// Keyboard Support
const keys = new Set();
addEventListener("keydown", (e) => keys.add(e.code));
addEventListener("keyup",   (e) => keys.delete(e.code));

// Mouse Support
const interactCooldown = 0.2;
let lastMouse = new THREE.Vector2(0, 0);
let mouseDelta = new THREE.Vector2(0, 0);
let selectionScreenPos = new THREE.Vector2(10000, 10000);
let currentSelection = undefined;
let currentSelectionHit = new THREE.Vector3(0, 0, 0);
let interactDebounce = 0;
addEventListener("mousedown", (e) => { click(e); });
addEventListener("mousemove", (e) => { 
    updateSelection(e);
    updateMouseDelta(e);
});

// Mobile Support
addEventListener("touchstart", (event) => {
    if (world) {
        //event.preventDefault();
        updateSelection(event.touches[0]);
    }

}, {passive: false});
addEventListener("touchmove", (event) => {
    if (world) {
        updateSelection(event.touches[0]);
    }
})
addEventListener("touchend", (event) => {
    if (world) {
        click(event.touches[0]);
        clearSelection();
    }
});

//#endregion

// Picking Raycaster
let raycaster = new THREE.Raycaster();
raycaster.layers.enable(1);
raycaster.layers.disable(0);

// Blocks
const boxGeo = new THREE.BoxGeometry(fullScaleFactor, fullScaleFactor, fullScaleFactor);
const boxGeoMini = new THREE.BoxGeometry(miniScaleFactor, miniScaleFactor, miniScaleFactor);
const matArray = [
    new THREE.MeshPhongMaterial({color:0x000000}), // Black
    new THREE.MeshPhongMaterial({color:0xff0000}), // Red 
    new THREE.MeshPhongMaterial({color:0xffff00}), // Yellow
    new THREE.MeshPhongMaterial({color:0x00ff00}), // Green
    new THREE.MeshPhongMaterial({color:0x00ffff}), // Cyan 
    new THREE.MeshPhongMaterial({color:0x0000ff}), // Blue
    new THREE.MeshPhongMaterial({color:0xff00ff})  // Magenta
];

// World
let world = null;
let worldBoundsMin = new THREE.Vector3(0, 0, 0);
let worldBoundsMax = new THREE.Vector3(0, 0, 0);
let worldOrigin = new THREE.Vector3(0, 0, 0);
const worldGroup = new THREE.Group();
worldGroup.layers.enable(1);
scene.add(worldGroup);

// Ground Plane
let groundGroup = new THREE.Group();
const groundGeo = new THREE.PlaneGeometry(fullScaleFactor, fullScaleFactor);
const groundGeoMini = new THREE.PlaneGeometry(miniScaleFactor, miniScaleFactor);
const groundMat = new THREE.MeshPhongMaterial({color:0xffffff});
groundGroup.layers.enable(1);
groundGroup.layers.enable(3);
scene.add(groundGroup);

// Selected Block Highlight
const highlightGeo = new THREE.BoxGeometry(fullScaleFactor * 1.1, fullScaleFactor * 1.1, fullScaleFactor * 1.1);
const highlightGeoMini = new THREE.BoxGeometry(miniScaleFactor * 1.1, miniScaleFactor * 1.1, miniScaleFactor * 1.1);
const highlightMat = new THREE.MeshPhongMaterial({color:0xffffff, opacity:0.5, transparent:true})
const highlight = new THREE.Mesh(highlightGeo, highlightMat);
setObjPos(highlight, new THREE.Vector3(100000, 100000, 100000));
highlight.layers.enable(2);
scene.add(highlight);

// Debug
const debugMode = false;
const log = document.getElementById("Log");
const debugRay = new THREE.ArrowHelper(raycaster.ray.direction, raycaster.ray.origin, 300, 0xff0000);
if (debugMode) scene.add(debugRay);

//#endregion

//#region Button Handlers

let currentBlockID = 0;
document.getElementById("BreakButton").addEventListener("click", () => {
    setCurrentBlock(0);
});
document.getElementById("PlaceButtonR").addEventListener("click", () => {
    setCurrentBlock(1);
});
document.getElementById("PlaceButtonY").addEventListener("click", () => {
    setCurrentBlock(2);
});
document.getElementById("PlaceButtonG").addEventListener("click", () => {
    setCurrentBlock(3);
});
document.getElementById("PlaceButtonC").addEventListener("click", () => {
    setCurrentBlock(4);
});
document.getElementById("PlaceButtonB").addEventListener("click", () => {
    setCurrentBlock(5);
});
document.getElementById("PlaceButtonM").addEventListener("click", () => {
    setCurrentBlock(6);
});
document.getElementById("ResetButton").addEventListener("click", () => {
    loadWorld("./world.json", worldOrigin);
});

document.getElementById("ScaleButton").addEventListener("click", () => {
    toggleScale();
});

//#endregion

function xrSetup() {
    renderer.xr.enabled = true;

    const xrLight = new XREstimatedLight(renderer);
    xrLight.addEventListener("estimationstart", () => {
        scene.add(xrLight);
        scene.remove(light);
        if (xrLight.environment) {
            scene.environment = xrLight.environment;
        }
    });

    xrLight.addEventListener("estimationend", () => {
        scene.add(light);
        scene.remove(xrLight);
    });

    let arButton = ARButton.createButton(renderer, {
        requiredFeatures: ["hit-test"],
        optionalFeatures: ["dom-overlay", "light-estimation"],
        domOverlay: {root: document.body},
    });
    arButton.style.bottom = "20%";
    document.body.appendChild(arButton);

    xrController = renderer.xr.getController(0);
    xrController.addEventListener("select", xrClick);
    scene.add(xrController);
    

    xrReticle = new THREE.Mesh(
        new THREE.RingGeometry(0.15, 0.2, 32).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial()
    );
    xrReticle.matrixAutoUpdate = false;
    xrReticle.visible = false;
    scene.add(xrReticle);
}

function click(e) {
    if (currentSelection == undefined) return;
    if (interactDebounce > 0) return;
    interactDebounce = interactCooldown;
    
    let isGround = currentSelection.layers.isEnabled(3);
    let offset = getFace(currentSelectionHit);
    
    let scenePos = currentSelection.position;
    scenePos = new THREE.Vector3(scenePos.x + (offset.x * currentScaleFactor), scenePos.y + (offset.y * currentScaleFactor), scenePos.z + (offset.z * currentScaleFactor));
    if (isGround) scenePos = new THREE.Vector3(scenePos.x, scenePos.y + (0.5 * currentScaleFactor), scenePos.z);
    let createPos = sceneToGridCoords(scenePos);
    
    if (currentBlockID == 0) breakBlock(currentSelection);
    else {
        placeBlock(createPos.x, createPos.y, createPos.z, currentBlockID);
    }
}

function xrClick() {
    if (!world) {
        if (xrReticle.visible) {
            let placementPos = new THREE.Vector3();
            let placementOrientation = new THREE.Quaternion();
            let placementScale = new THREE.Vector3();
            xrReticle.matrix.decompose(
                placementPos,
                placementOrientation,
                placementScale
            );
            loadWorld("./world.json", placementPos);
            xrReticle.visible = false;
        }
    }
    
}

//#region Selection Functions

function updateSelection(e) {
    if (usingXR) {
        let percentPos = new THREE.Vector2(e.clientX / 400, e.clientY / 900);
        selectionScreenPos = new THREE.Vector2((percentPos.x * 2) - 1, (percentPos.y * -2) + 1);
    }
    else {
        let rect = canvas.getBoundingClientRect();
        let canvasRelativePos = new THREE.Vector2(
            (e.clientX - rect.left) * canvas.width / rect.width,
            (e.clientY - rect.top) * canvas.height / rect.height
        );
        selectionScreenPos = new THREE.Vector2(
            (canvasRelativePos.x / canvas.width) * 2 - 1,
            (canvasRelativePos.y / canvas.height) * -2 + 1
        );
    }
    
    updateSelectionRaycast();
}

function clearSelection() {
    selectionScreenPos = new THREE.Vector3(100000, 100000, 100000);
    updateSelectionRaycast();
}

function updateSelectionRaycast() {
    if (currentSelection != undefined) {
        currentSelection = undefined;
    }

    var intersectedObj = null
    if (usingXR) {
        raycaster.setFromCamera(selectionScreenPos, renderer.xr.getCamera().cameras[0]);
    }
    else {
        raycaster.setFromCamera(selectionScreenPos, camera);
    }
    if (debugMode) debugRay.setDirection(raycaster.ray.direction);
    if (debugMode) debugRay.origin = raycaster.ray.origin;
    var intersectedObj = raycaster.intersectObjects(scene.children, true);
    
    if (intersectedObj.length) {
        currentSelection = intersectedObj[0].object;
        currentSelectionHit = new THREE.Vector3(
            intersectedObj[0].point.x - currentSelection.position.x,
            intersectedObj[0].point.y - currentSelection.position.y,
            intersectedObj[0].point.z - currentSelection.position.z
        );
        // Ground Plane
        if (currentSelection.layers.isEnabled(3)) setObjPos(highlight, new THREE.Vector3(currentSelection.position.x, currentSelection.position.y + (0.5 * currentScaleFactor), currentSelection.position.z));
        // Block
        else setObjPos(highlight, currentSelection.position);
    }
    else {
        setObjPos(highlight, new THREE.Vector3(100000, 100000, 100000));
    }
}

function updateMouseDelta(e) {
    if (lastMouse.x != e.clientX.valueOf()) mouseDelta.x = e.clientX.valueOf() - lastMouse.x;
    if (lastMouse.y != e.clientY.valueOf()) mouseDelta.y = e.clientY.valueOf() - lastMouse.y;
    lastMouse = new THREE.Vector2(e.clientX.valueOf(), e.clientY.valueOf());
    //console.log(`MOUSE DELTA: ${mouseDelta.x}, ${mouseDelta.y}`)
}

//#endregion

//#region Block Functions

// Create a block at the given coordinates with the given color id.
function createBlock(x, y, z, id) {
    if (id == 0) return;

    const sceneCoords = gridToSceneCoords(new THREE.Vector3(x, y, z));

    let block = new THREE.Mesh(boxGeo, matArray[id]);
    if (currentScaleFactor == miniScaleFactor) block.geometry = boxGeoMini;
    setObjPos(block, sceneCoords);
    block.layers.enable(1);
    worldGroup.add(block);
    console.log("ADDED BLOCK AT: " + x + ", " + y + ", " + z);
}

function placeBlock(x, y, z, id) {
    if (id == 0) return;
    if (x < worldBoundsMin.x || x > worldBoundsMax.x
    || y < worldBoundsMin.y || y > worldBoundsMax.y
    || z < worldBoundsMin.z || z > worldBoundsMax.z
    ) return;
    vec3Log("PLACING BLOCK AT", new THREE.Vector3(x, y, z));

    world.blocks[y - worldBoundsMin.y][z - worldBoundsMin.z][x - worldBoundsMin.x] = id;
    createBlock(x, y, z, id);
}

function breakBlock(blockObj) {
    const blockCoords = sceneToGridCoords(blockObj.position);
    vec3Log("BREAKING BLOCK AT", blockCoords);

    world.blocks[blockCoords.y - worldBoundsMin.y][blockCoords.z - worldBoundsMin.z][blockCoords.x - worldBoundsMin.x] = 0;
    worldGroup.remove(blockObj);
}

function setCurrentBlock(blockID) {
    currentBlockID = blockID;
    console.log(`CHOICE: ${blockID}`);
}

function createGround(x, z) {
    if (x < worldBoundsMin.x || x > worldBoundsMax.x
    || z < worldBoundsMin.z || z > worldBoundsMax.z
    ) return;

    let sceneCoords = gridToSceneCoords(new THREE.Vector3(x, worldBoundsMin.y - (0.5 * currentScaleFactor), z));

    let ground = null;
    if (useMini) ground = new THREE.Mesh(groundGeoMini, groundMat);
    else ground = new THREE.Mesh(groundGeo, groundMat);
    setObjPos(ground, sceneCoords);
    ground.rotation.setFromVector3(new THREE.Vector3(-(Math.PI / 2), 0, 0));
    ground.layers.enable(1);
    ground.layers.enable(3);
    groundGroup.add(ground);
    console.log("ADDED GROUND AT: " + x + ", " + z);
}

//#endregion

//#region World Functions

function loadWorld(path, origin) {
    clearWorld();
    worldOrigin = origin;
    document.getElementById("settings").style.display = 'none';

    // Place the world's saved blocks.
    const data = $.getJSON(path, function(data) {
        console.log("Adding World: " + data.name);
        document.getElementById("hotbar").style.display = 'block';
        world = data;
        worldBoundsMin = new THREE.Vector3(world.bounds[0], world.bounds[1], world.bounds[2]);
        worldBoundsMax = new THREE.Vector3(world.bounds[3], world.bounds[4], world.bounds[5]);
        setObjPos(camera, new THREE.Vector3(0, 0, worldBoundsMax.z));

        const worldWidth = worldBoundsMax.x - worldBoundsMin.x + 1;
        const worldHeight = worldBoundsMax.y - worldBoundsMin.y + 1;
        const worldDepth = worldBoundsMax.z - worldBoundsMin.z + 1;

        for (let i = 0; i < worldHeight; i++) {
            for (let j = 0; j < worldDepth; j++) {
                for (let k = 0; k < worldWidth; k++) {
                    const x = k + worldBoundsMin.x;
                    const y = i + worldBoundsMin.y;
                    const z = j + worldBoundsMin.z;

                    createBlock(x, -y, z, world.blocks[i][j][k]);

                    // Create ground plane objects below the lowest blocks.
                    if (y == worldBoundsMin.y) {
                        createGround(x, z);
                    }
                }
            }
        }
    });
}

function clearWorld() {
    for(var i = worldGroup.children.length - 1; i >= 0; i--) { 
        let obj = worldGroup.children[i];
        worldGroup.remove(obj); 
    }

    for(var i = groundGroup.children.length - 1; i >= 0; i--) { 
        let obj = worldGroup.children[i];
        groundGroup.remove(obj); 
    }
}

function toggleScale() {
    console.log("TOGGLED SCALE");
    screenLog("TOGGLED SCALE");
    
    if (!useMini) {
        currentScaleFactor = miniScaleFactor;
        highlight.geometry = highlightGeoMini;
        document.getElementById("ScaleButton").innerHTML = "Mini Scale";
        useMini = true
    }
    else {
        currentScaleFactor = fullScaleFactor;
        highlight.geometry = highlightGeo;
        document.getElementById("ScaleButton").innerHTML = "Full Scale";
        useMini = false
    }
}

//#endregion

//#region Rendering Functions

function tick(now) {
    if (debugMode) selectionLog();

    const dt = Math.min((now - last) / 1000, 0.1); // clamp big pauses
    last = now;

    if (interactDebounce > 0) interactDebounce -= dt;

    camMovement(dt)
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
}

function camMovement(dt) {
    const speed = 4; // units per second

    // Get the current facing direction of the camera.
    let forward = new THREE.Vector3(-Math.sin(camera.rotation.y), 0, -Math.cos(camera.rotation.y));
    let right = new THREE.Vector3(Math.cos(camera.rotation.y), 0, -Math.sin(camera.rotation.y));
    let up = new THREE.Vector3(0, 1, 0);

    if (keys.has("KeyW")) camera.position.add(forward.multiplyScalar(speed * dt));
    if (keys.has("KeyS")) camera.position.add(forward.multiplyScalar(speed * dt * -1));
    if (keys.has("KeyA")) camera.position.add(right.multiplyScalar(speed * dt * -1));
    if (keys.has("KeyD")) camera.position.add(right.multiplyScalar(speed * dt));
    if (keys.has("KeyZ")) camera.position.add(up.multiplyScalar(speed * dt * -1));
    if (keys.has("KeyC")) camera.position.add(up.multiplyScalar(speed * dt));
    if (keys.has("KeyQ")) camera.rotation.y += speed * dt;
    if (keys.has("KeyE")) camera.rotation.y -= speed * dt;


    const min = gridToSceneCoords(new THREE.Vector3(worldBoundsMin.x * 4, worldBoundsMin.y * 4, worldBoundsMin.z * 4));
    const max = gridToSceneCoords(new THREE.Vector3(worldBoundsMax.x * 4, worldBoundsMax.y * 4, worldBoundsMax.z * 4));
    camera.position.clamp(min, max);
    //console.log(camera.position)
    //console.log(camera.rotation)
}

function xrRender(timestamp, frame) {
    if (debugMode) selectionLog();

    if (frame) {
        const referenceSpace = renderer.xr.getReferenceSpace();
        const session = renderer.xr.getSession();

        if (hitTestSourceRequested === false) {
            session.requestReferenceSpace("viewer").then(function (referenceSpace) {
                session
                    .requestHitTestSource({ space: referenceSpace })
                    .then(function (source) {
                        hitTestSource = source;
                    });
            });

            session.addEventListener("end", onSessionEnded);

            hitTestSourceRequested = true;
        }

        if (hitTestSource) {
            const hitTestResults = frame.getHitTestResults(hitTestSource);

            if (hitTestResults.length && !world) {
                const hit = hitTestResults[0];

                xrReticle.visible = true;
                xrReticle.matrix.fromArray(
                    hit.getPose(referenceSpace).transform.matrix
                );
            } else {
                xrReticle.visible = false;
            }
        }
    }

    const dt = Math.min((timestamp - last) / 1000, 0.1); // clamp big pauses
    last = timestamp;
    if (interactDebounce > 0) interactDebounce -= dt;

    renderer.render(scene, camera);
}

function onSessionEnded() {
    window.location.reload();
}

//#endregion

//#region Utility Functions

function setObjPos(obj, pos) {
    obj.translateX(pos.x - obj.position.x);
    obj.translateY(pos.y - obj.position.y);
    obj.translateZ(pos.z - obj.position.z);
}

// Takes scene coords, returns grid coords.
function getFace(relativePos) {
    //screenLogReplace(`RELATIVE POS: ${relativePos.x}, ${relativePos.y}, ${relativePos.z}`);
    if (Math.abs(relativePos.x) >= currentScaleFactor / 2) {
        if (relativePos.x > 0) return new THREE.Vector3(1, 0, 0);
        else return new THREE.Vector3(-1, 0, 0);
    }
    else if (Math.abs(relativePos.y) >= currentScaleFactor / 2) {
        if (relativePos.y > 0) return new THREE.Vector3(0, 1, 0);
        else return new THREE.Vector3(0, -1, 0);
    }
    else {
        if (relativePos.z > 0) return new THREE.Vector3(0, 0, 1);
        else return new THREE.Vector3(0, 0, -1);
    }
}

function gridToSceneCoords(gridCoords) {
    return new THREE.Vector3(
        (gridCoords.x * currentScaleFactor) + worldOrigin.x, 
        (gridCoords.y * currentScaleFactor) + worldOrigin.y, 
        (gridCoords.z * currentScaleFactor) + worldOrigin.z
    );
}

function sceneToGridCoords(sceneCoords) {
    return new THREE.Vector3(
        Math.round((sceneCoords.x - worldOrigin.x) * (1 / currentScaleFactor)), 
        Math.round((sceneCoords.y - worldOrigin.y) * (1 / currentScaleFactor)), 
        Math.round((sceneCoords.z - worldOrigin.z) * (1 / currentScaleFactor))
    );
}

//#endregion

//#region Debug Functions

function screenLog(message) {
    log.innerText = log.innerText + "\n" + message;
}

function vec3Log(name, vec3) {
    console.log(`${name}: (${vec3.x}, ${vec3.y}, ${vec3.z})`);
}

function screenLogReplace(message) {
    log.innerText = "LOG:\n" + message;
}

function selectionLog() {
    if (currentSelection != undefined) {
        screenLogReplace(`SCREEN POINT:\nx=${selectionScreenPos.x}\ny=${selectionScreenPos.y}\n
                        HIT POINT:\nx=${currentSelectionHit.x}\ny=${currentSelectionHit.y}\nz=${currentSelectionHit.z}\n
                        TARGET POINT:\nx=${currentSelection.position.x}\ny=${currentSelection.position.y}\nz=${currentSelection.position.z}`);
    }
    else {
        screenLogReplace(`SCREEN POINT:\nx=${selectionScreenPos.x}\ny=${selectionScreenPos.y}\n
                        HIT POINT:\nx=${currentSelectionHit.x}\ny=${currentSelectionHit.y}\nz=${currentSelectionHit.z}`);
    }
}

//#endregion


// Start Game
document.getElementById("hotbar").style.display = 'none';
if (useMini) document.getElementById("ScaleButton").innerHTML = "Mini Scale";
else document.getElementById("ScaleButton").innerHTML = "Full Scale";
if (usingXR) {
    xrSetup();
    renderer.setAnimationLoop(xrRender);
}
else {
    loadWorld("./world.json", new THREE.Vector3(0, 0, -5));
    requestAnimationFrame(tick);
}