const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const housesEl = document.getElementById("houses-value");
const movesEl = document.getElementById("moves-value");
const statusTextEl = document.getElementById("status-text");
const overlayEl = document.getElementById("overlay");
const overlayTextEl = document.getElementById("overlay-text");
const muteBtn = document.getElementById("mute-btn");
const resetBtn = document.getElementById("reset-btn");
const replayBtn = document.getElementById("replay-btn");
const BASE_PORTS = {
    empty: [],
    source: [1],
    house: [3],
    straight: [1,3],
    corner: [0,1],
    tee: [0,1,3],
    cross: [0,1,2,3],
};
const DIRS = [
    {dr: -1, dc: 0, opp: 2},
    {dr:0,dc:1,opp:3},
    {dr:1,dc:0,opp:0},
    {dr :0, dc: -1,opp:1}
];
const STAGES = [
    {
        name: "STAGE 01",
        par: 8,
        grid: [
            [
                {type: "source",rot:0, locked: true},
                {type: "tee",rot: 0, locked: false},
                {type: "corner", rot:1, locked: false},
                {type: "house", rot: 0,locked: true}
            ],
            [
                {type: "corner", rot: 0,locked: false},
                {type: "straight",rot: 1,locked: false},
                {type: "tee",rot:0, locked:false},
                {type: "empty",rot: 0, locked: true}
            ],
            [
                {type: "empty",rot:0, locked: true},
                {type: "corner",rot:0, locked: false},
                {type: "tee",rot: 0,locked: false},
                {type: "empty",rot:0, locked: true}
            ],
            [
                {type: "empty",rot:0, locked: true},
                {type: "empty",rot:0,locked: true},
                {type: "corner",rot:0, locked: false},
                {type: "house",rot: 0,locked: true}
            ]
        ]
    },
    {
        name: "STAGE 02",
        par: 12,
        grid:[
            [
                {type: "empty", rot: 0, locked: true},
                {type: "corner", rot: 3, locked: false},
                {type: "straight", rot: 0, locked: false},
                {type: "house", rot: 0, locked: true},
            ],
            [
                {type: "source", rot:0,locked:true},
                {type: "tee", rot:1, locked: false},
                {type: "corner", rot: 2, locked: false},
                {type: "straight",rot: 0, locked: false}
            ],
            [
                {type: "empty", rot:0, locked: true},
                {type: "tee", rot: 0, locked: false},
                {type: "straight", rot: 0, locked: false},
                {type: "corner", rot: 2, locked: false}
            ],
            [
                {type: "house", rot:2, locked: true},
                {type: "corner", rot: 1, locked: false},
                {type: "tee", rot: 1, locked: false},
                {type: "house", rot: 1, locked: true}
            ]
        ]
    },
    {
        name: "STAGE 03",
        par: 18,
        grid:[
            [
                {type: "empty", rot: 0, locked: true},
                {type: "house", rot: 3,locked: true},
                {type: "empty", rot:0, locked: true},
                {type: "empty", rot: 0, locked: true},
                {type: "empty", rot: 0, locked: true}
            ],
            [
                {type: "empty",rot:0,locked: true},
                {type: "corner",rot:2, locked: false},
                {type: "corner", rot:0, locked: false},
                {type: "corner",rot:3,locked: false},
                {type: "house",rot: 0, locked: true}
            ],
            [
                {type: "source", rot: 0,locked: true},
                {type: "tee",rot: 1, locked: false},
                {type: "tee", rot: 1, locked: false},
                {type: "tee", rot: 1, locked: false},
                {type: "empty", rot: 0, locked: true}
            ],
            [
                {type: "empty", rot: 0, locked: true},
                {type: "straight", rot:0,locked: false},
                {type: "tee", rot:0, locked: false},
                {type: "corner", rot:2, locked: false},
                {type: "house", rot: 0, locked: true}
            ],
            [
                {type: "house",rot:2, locked: true},
                {type: "corner", rot:1, locked: false},
                {type: "empty", rot: 0, locked: true},
                {type: "empty", rot: 0, locked: true},
                {type: "empty", rot: 0, locked: true}
            ]
        ]
    }
];
const state = {
    grid: [],
    rows: 4,
    cols: 4,
    moves:0,
    totalHouses:0,
    litHouses:0,
    won: false,
    muted: false,
    fxEnabled: true,
    stageIndex: 0,
    unlockedStage: 0,
    bestMoves: {},
    bestStars: {},
    selected: {r:0,c:0},
    hovered: null,
    history: [],
    invalidShake: null,
    winBurst: null
};
const SOUND_FX = {
    ctx: null,
    ensureContext(){
        if (state.muted) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.ctx) this.ctx = new AudioCtx();
        if (this.ctx.state === "suspended") this.ctx.resume().catch(()=>{});
        return this.ctx;
    },
    playTone(freq,duration = 0.1,type="sine",gainVal = 0.08){
        const ac = this.ensureContext();
        if (!ac) return;
        const now = ac.currentTime;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq,now);
        gain.gain.setValueAtTime(0.0001,now);
        gain.gain.linearRampToValueAtTime(gainVal,now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001,now+duration);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
    },
    playRotate(){
        this.playTone(320,0.06,"triangle",0.06);
    },
    playHouseLit(count){
        this.playTone(523.25 + count * 120, 0.25,"sine",0.1);
    },
    playWin(){
        [523.25,659.25,784,1046.5].forEach((f,i)=>{
            setTimeout(()=> this.playTone(f,0.3,"triangle",0.09),i* 90);
        });
    },
    playInvalid(){
        this.playTone(130,0.1,"sawtooth",0.05);
    }
};
const undoBtn = document.getElementById("undo-btn");
const fxBtn = document.getElementById("fx-btn");
const subtitleEl = document.querySelector(".subtitle");
const nextStageBtn = document.getElementById("next-stage-btn");
const stageSelectorEl = document.getElementById("stage-selector");
const bestEl = document.getElementById("best-value");
const STORAGE_KEY = "save_slot";
const overlayStarsEl = document.getElementById("overlay-stars");
let pulsePhase = 0;
let lastTime = performance.now();
function getPorts(tile){
    return (BASE_PORTS[tile.type] || []).map(p=>(p+tile.rot)%4);
}
function computePower(playAudio = true){
    const prevLit = state.litHouses;
    const queue = [];
    for (let r = 0; r < state.rows; r++){
        for (let c = 0; c < state.cols; c++){
            const tile = state.grid[r][c];
            tile.powered = false;
            if (tile.type === "source"){
                tile.powered = true;
                queue.push({r,c});
            }
        }
    }
    while (queue.length > 0 ){
        const {r,c} = queue.shift();
        const curr = state.grid[r][c];
        const currPorts = getPorts(curr);
        for (const dirIndex of currPorts){
            const d = DIRS[dirIndex];
            const nr = r + d.dr;
            const nc = c + d.dc;
            if (nr < 0|| nr >= state.rows || nc < 0 || nc >= state.cols) continue;
            const next = state.grid[nr][nc];
            if (next.powered) continue;
            const nextPorts = getPorts(next);
            if (nextPorts.includes(d.opp)){
                next.powered = true;
                queue.push({ r:nr,c:nc});
            }
        }
    }
    if (nextStageBtn){
        const hasNext = state.stageIndex < STAGES.length -1;
        nextStageBtn.classList.toggle("hidden", !hasNext);
    }
    state.litHouses = state.grid.flat().filter(t=>t.type === "house" && t.powered).length;
    if (playAudio && state.litHouses > prevLit){
        SOUND_FX.playHouseLit(state.litHouses);
    }
    if (state.litHouses === state.totalHouses && state.totalHouses > 0 && !state.won){
        state.won = true;
        const prevBest = state.bestMoves[state.stageIndex];
        const isNewBest = typeof prevBest !== "number" || state.moves < prevBest;
        if (isNewBest){
            state.bestMoves[state.stageIndex] = state.moves;
        }
        if (state.stageIndex + 1<STAGES.length){
            state.unlockedStage = Math.max(state.unlockedStage, state.stageIndex + 1);
        }
        const stage = STAGES[state.stageIndex];
        const stars = getStarRating(state.moves, stage.par);
        const prevStars = state.bestStars[state.stageIndex] || 0;
        if (stars > prevStars){
            state.bestStars[state.stageIndex] = stars;
        }
        saveProgress();
        updateHud();
        renderStageSelector();
        if (overlayStarsEl){
            overlayStarsEl.textContent = formatStars(stars);
        }
        statusTextEl.textContent = "All houses lit!";
        overlayTextEl.textContent = isNewBest ? `New Best! Connected the village in ${state.moves} moves` : `You connected the village in ${state.moves} moves`;
        overlayEl.classList.remove("hidden");
        triggerWinBurst();
        if (playAudio) SOUND_FX.playWin();
    } else if (state.litHouses >0){
        statusTextEl.textContent = `${state.litHouses} of ${state.totalHouses} houses lit`;
    } else {
        statusTextEl.textContent = "Waiting for power...";
    }
}
function updateHud(){
    housesEl.textContent = `${state.litHouses} / ${state.totalHouses}`;
    movesEl.textContent = `${state.moves}`;
    if (bestEl){
        const best = state.bestMoves[state.stageIndex];
        bestEl.textContent = typeof best === "number" ? `${best}` : "--";
    }
}
function render(){
    ctx.clearRect(0,0,canvas.width, canvas.height);
    const pad = 40;
    const gridSize = canvas.width - pad * 2;
    const cellSize = gridSize / state.cols;
    for (let r =0; r< state.rows; r++){
        for (let c=0; c<state.cols; c++){
            const tile = state.grid[r][c];
            const x = pad + c * cellSize;
            const y = pad + r * cellSize;
            const cx = x + cellSize /2;
            const cy = y + cellSize/2;
            let shakeX = 0;
            if (state.invalidShake && state.invalidShake.r === r && state.invalidShake.c === c){
                const elapsed = performance.now() - state.invalidShake.start;
                const duration = 180;
                if (elapsed < duration){
                    const decay = 1 - elapsed / duration;
                    shakeX = Math.sin(elapsed * 0.08) * 5 * decay;
                } else {
                    state.invalidShake = null;
                }
            }
            ctx.save();
            ctx.translate(shakeX,0);
            ctx.fillStyle = tile.locked?"#111b36" : "#162447";
            ctx.strokeStyle = tile.powered ? "rgba(255,209,102,0.4)" : "rgba(148,163,184,0.2)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x + 4, y + 4, cellSize - 8, cellSize - 8,12);
            ctx.fill();
            ctx.stroke();
            const ports = getPorts(tile);
            if (ports.length >0 && tile.type !== "empty"){
                ctx.save();
                ctx.strokeStyle = tile.powered ? "#ffd166" : "#475569";
                ctx.lineWidth = 10;
                ctx.lineCap = "round";
                if (tile.powered && state.fxEnabled){
                    ctx.shadowColor = "#ffd166";
                    ctx.shadowBlur = 14;
                }
                for (const p of ports){
                    ctx.beginPath();
                    ctx.moveTo(cx,cy);
                    if (p === 0) ctx.lineTo(cx,y+10);
                    if (p === 1) ctx.lineTo(x + cellSize - 10, cy);
                    if (p === 2) ctx.lineTo(cx,y + cellSize - 10);
                    if (p === 3) ctx.lineTo(x + 10, cy);
                    ctx.stroke();
                }
                ctx.fillStyle = tile.powered ? "#fff3c4" : "#64748b";
                ctx.beginPath();
                ctx.arc(cx,cy,8,0,Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
            if (tile.type === "source"){
                ctx.save();
                ctx.fillStyle = "#34f5c5";
                if (state.fxEnabled){
                    ctx.shadowColor = "#34f5c5";
                    ctx.shadowBlur = 18;
                }
                ctx.beginPath();
                ctx.arc(cx,cy,18,0,Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = "#062c22";
                ctx.font = "bold 11px sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText("PWR",cx,cy);
                ctx.restore();
            }
            if (tile.type === "house"){
                ctx.save();
                ctx.fillStyle = tile.powered ? "#ffd166" : "#334155";
                if (tile.powered && state.fxEnabled){
                    ctx.shadowColor = "#ffd166";
                    ctx.shadowBlur = 20;
                }
                ctx.beginPath();
                ctx.moveTo(cx,cy-22);
                ctx.lineTo(cx + 22,cy-2);
                ctx.lineTo(cx + 16, cy-2);
                ctx.lineTo(cx + 16, cy + 20);
                ctx.lineTo(cx - 16, cy + 20);
                ctx.lineTo(cx - 16, cy-2);
                ctx.lineTo(cx -22, cy -2);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
            drawLockIndicator(x,y,cellSize,tile);
            if (state.selected && state.selected.r === r && state.selected.c === c){
                ctx.save();
                ctx.strokeStyle = "#34f5c5";
                ctx.lineWidth = 3;
                ctx.setLineDash([6,4]);
                ctx.beginPath();
                ctx.roundRect(x + 2, y+2,cellSize - 4, cellSize-4,14);
                ctx.stroke();
                ctx.restore();
            }
            if (tile.powered && state.fxEnabled){
                drawPowerPulses(x,y,cellSize,cx,cy,ports);
            }
            const isHovered = state.hovered && state.hovered.r === r && state.hovered.c === c;
            if (isHovered && !state.won){
                const rotatable = !tile.locked && tile.type !== "empty";
                ctx.save();
                ctx.strokeStyle = rotatable ? "rgba(255,209,102,0.75)" : "rgba(148,163,184,0.25)";
                ctx.lineWidth = rotatable ? 2.5 : 1.5;
                ctx.beginPath();
                ctx.roundRect(x+3,y+3,cellSize - 6, cellSize - 6, 13);
                ctx.stroke();
                ctx.restore();
            }
            ctx.restore();
        }
    }
    drawWinBurst();
}
function rotateTile(row,col, dir = 1){
    if (state.won) return;
    if (row <0|| row>=state.rows||col<0||col>= state.cols) return;
    const tile = state.grid[row][col];
    if (tile.locked || tile.type === "empty"){
        triggerInvalidMove(row,col);
        return;
    }
    state.history.push({r:row,c:col,prevRot:tile.rot});
    tile.rot = (tile.rot + dir + 4) %4;
    state.moves += 1;
    SOUND_FX.playRotate();
    computePower(true);
    updateHud();
    syncUndoButton();
    render();
}
function drawPowerPulses(x,y,cellSize,cx,cy,ports){
    const offset = ((pulsePhase % 1)*(cellSize/2-12));
    ctx.save();
    ctx.fillStyle = "#fff8dc";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 10;
    for (const p of ports){
        let px = cx;
        let py = cy;
        if (p === 0) py = cy - offset;
        if (p === 1) px = cx + offset;
        if (p === 2) py = cy + offset;
        if (p === 3) px = cx - offset;
        ctx.beginPath();
        ctx.arc(px,py,3.5,0,Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}
function syncUndoButton(){
    if (!undoBtn) return;
    undoBtn.disabled = state.history.length === 0;
}
function undoMove(){
    if (state.history.length === 0) return;
    const last = state.history.pop();
    const tile = state.grid[last.r][last.c];
    tile.rot = last.prevRot;
    state.moves = Math.max(0, state.moves -1);
    if (state.won){
        state.won = false;
        overlayEl.classList.add("hidden");
    }
    state.selected = {r: last.r, c: last.c};
    SOUND_FX.playRotate();
    computePower(false);
    updateHud();
    syncUndoButton();
    render();
}
function getCellFromPointer(e){
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const px = (e.clientX - rect.left) * scaleX;
    const py = (e.clientY - rect.top) * scaleY;
    const pad = 40;
    const cellSize = (canvas.width - pad * 2) / state.cols;
    const col = Math.floor((px-pad)/cellSize);
    const row = Math.floor((py-pad)/cellSize);
    if (row < 0 || row >= state.rows || col < 0 || col >= state.cols){
        return null;
    }
    return {row,col};
}
function drawLockIndicator(x,y,cellSize,tile){
    if (!tile.locked || tile.type === "source" || tile.type === "house") return;
    const pad = 10;
    const bx = x + cellSize - pad -12;
    const by = y + pad;
    ctx.save();
    ctx.fillStyle = "rgba(11,19,43,0.9)";
    ctx.beginPath();
    ctx.roundRect(bx-2,by-1,16,17,4);
    ctx.fill();
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(bx + 6,by+5,3.5,Math.PI,0);
    ctx.stroke();
    ctx.fillStyle = "#cbd5e1";
    ctx.beginPath();
    ctx.roundRect(bx + 1.5,by+5.5,9,7.5,2);
    ctx.fill();
    ctx.restore();
}
function toggleFx(){
    state.fxEnabled = !state.fxEnabled;
    if (fxBtn){
        fxBtn.textContent = state.fxEnabled ? "FX: On" : "FX: Off";
    }
    render();
}
function loadStage(index = state.stageIndex){
    const safeIndex = Math.max(0, Math.min(index,STAGES.length - 1));
    state.stageIndex = safeIndex;
    const stage = STAGES[safeIndex];
    state.grid = stage.grid.map(row => row.map(cell =>({ ...cell, powered: false})));
    state.rows = state.grid.length;
    state.cols = state.grid[0].length;
    state.moves = 0;
    state.won = false;
    state.selected = {r:0, c:0};
    state.hovered = null;
    state.totalHouses = state.grid.flat().filter(t => t.type === "house").length;
    state.history = [];
    state.invalidShake = null;
    state.winBurst = null;
    if (subtitleEl) subtitleEl.textContent = `CIRCUIT PUZZLE | ${stage.name}`;
    renderStageSelector();
    if (nextStageBtn) nextStageBtn.classList.add("hidden");
    syncUndoButton();
    overlayEl.classList.add("hidden");
    computePower(false);
    updateHud();
    render();
}
function renderStageSelector(){
    if (!stageSelectorEl) return;
    stageSelectorEl.innerHTML = "";
    STAGES.forEach((stage,idx) =>{
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "stage-pill";
        btn.textContent = `${idx + 1}`;
        btn.title = stage.name;
        const unlocked = idx <= state.unlockedStage;
        btn.disabled = !unlocked;
        btn.classList.toggle("active",idx === state.stageIndex);
        btn.addEventListener("click",()=>{
            if (idx <= state.unlockedStage){
                loadStage(idx);
            }
        });
        const earned = state.bestStars[idx] || 0;
        btn.textContent = earned > 0 ? `${idx + 1} ${"★".repeat(earned)}` : `${idx + 1}`;
        stageSelectorEl.appendChild(btn);
    });
}
function loadProgress(){
    try{
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const saved = JSON.parse(raw);
        if (typeof saved.unlockedStage === "number"){
            state.unlockedStage = Math.max(0, Math.min(saved.unlockedStage, STAGES.length -1));
        }
        if (saved.bestMoves && typeof saved.bestMoves === "object"){
            state.bestMoves = saved.bestMoves;
        }
        if (saved.bestStars && typeof saved.bestStars === "object"){
            state.bestStars = saved.bestStars;
        }
    } catch (_){}
}
function saveProgress(){
    try{
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            unlockedStage: state.unlockedStage,
            bestMoves: state.bestMoves,
            bestStars: state.bestStars
        }));
    } catch (_){}
}
function getStarRating(moves, par = 8){
    if (moves <= par) return 3;
    if (moves <= Math.ceil(par * 1.4)) return 2;
    return 1;
}
function formatStars(count){
    return "★".repeat(count) + "☆".repeat(3-count);
}
function triggerInvalidMove(row,col){
    if (state.fxEnabled){
        state.invalidShake = {r: row,c: col, start: performance.now()};
    }
    SOUND_FX.playInvalid();
    render();
}
function triggerWinBurst(){
    if (!state.fxEnabled) return;
    const pad = 40;
    const cellSize = (canvas.width - pad * 2)/state.cols;
    const particles = [];
    for (let r = 0; r < state.rows; r++){
        for (let c = 0; c<state.cols; c++){
            const tile = state.grid[r][c];
            if (tile.type !== "house") continue;
            const cx = pad + (c + 0.5) * cellSize;
            const cy = pad + (r + 0.5) * cellSize;
            for (let i = 0; i<14; i++){
                const angle = (Math.PI * 2 *i)/14 + (Math.random() - 0.5) * 0.35;
                const speed = 55 + Math.random() * 95;
                particles.push({
                    x: cx,
                    y: cy,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed,
                    radius: 2.2 + Math.random() * 2.6,
                    color: i % 3 === 0 ? "#34f5c5" : "#ffd166"
                });
            }
        }
    }
    state.winBurst = {
        start: performance.now(),
        duration: 950,
        particles
    };
}
function drawWinBurst(){
    const burst = state.winBurst;
    if (!burst || !state.fxEnabled) return;
    const elapsed = performance.now() - burst.start;
    if (elapsed >= burst.duration){
        state.winBurst = null;
        return;
    }
    const t = elapsed / burst.duration;
    const seconds = elapsed/1000;
    const alpha = 1 - t;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of burst.particles){
        const px = p.x + p.vx * seconds;
        const py = p.y + p.vy * seconds + 35 * seconds * seconds;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px,py,p.radius * (1 - t*0.45), 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}
function loop(now){
    const dt = (now - lastTime) / 1000;
    lastTime = now;
    pulsePhase += dt * 1.4;
    render();
    requestAnimationFrame(loop);
}
loadProgress();
loadStage();
requestAnimationFrame(loop);
canvas.addEventListener("pointermove",(e)=>{
    if (state.won){
        state.hovered = null;
        canvas.style.cursor = "default";
        return;
    }
    const cell = getCellFromPointer(e);
    if (!cell){
        state.hovered = null;
        canvas.style.cursor = "default";
        return;
    }
    state.hovered = {r: cell.row, c: cell.col};
    const tile = state.grid[cell.row][cell.col];
    const rotatable = !tile.locked && tile.type !== "empty";
    canvas.style.cursor = rotatable ? "pointer" : "default";
});
canvas.addEventListener("pointerleave",(e)=>{
    state.hovered = null;
    canvas.style.cursor = "default";
});
canvas.addEventListener("pointerdown",(e)=>{
    if (e.button !== 0) return;
    if (state.won) return;
    const cell = getCellFromPointer(e);
    if (!cell) return;
    state.selected = {r: cell.row, c: cell.col};
    const tile = state.grid[cell.row][cell.col];
    if (tile.locked || tile.type === "empty"){
        triggerInvalidMove(cell.row,cell.col);
        return;
    }
    rotateTile(cell.row,cell.col, 1);
});
canvas.addEventListener("contextmenu",(e)=>{
    e.preventDefault();
    if (state.won) return;
    const cell = getCellFromPointer(e);
    if (!cell) return;
    state.selected = {r:cell.row, c: cell.col};
    const tile = state.grid[cell.row][cell.col];
    if (tile.locked || tile.type === "empty"){
        triggerInvalidMove(cell.row, cell.col);
        return;
    }
    rotateTile(cell.row, cell.col, -1);
});
muteBtn.addEventListener("click",()=>{
    state.muted = !state.muted;
    muteBtn.textContent = state.muted ? "Unmute" : "Mute";
});
resetBtn.addEventListener("click",()=> loadStage(state.stageIndex));
replayBtn.addEventListener("click",() => loadStage(state.stageIndex));
if (nextStageBtn){
    nextStageBtn.addEventListener("click",()=>loadStage(state.stageIndex + 1));
}
undoBtn.addEventListener("click",undoMove);
if (fxBtn) fxBtn.addEventListener("click",toggleFx);
window.addEventListener("keydown",(e)=>{
    const key = e.key.toLowerCase();
    if (["arrowup","arrowdown","arrowleft","arrowright"," ","enter"].includes(key)){
        e.preventDefault();
    }
    if (key === "arrowup" || key === "w"){
        state.selected.r = (state.selected.r - 1 + state.rows) % state.rows;
        render();
    } else if (key === "arrowdown" || key === "s"){
        state.selected.r = (state.selected.r + 1) % state.rows;
        render();
    } else if (key === "arrowleft" || key === "a"){
        state.selected.c = (state.selected.c - 1 + state.cols) % state.cols;
        render();
    } else if (key === "arrowright" || key === "d"){
        state.selected.c = (state.selected.c + 1) % state.cols;
        render();
    } else if (key === " " || key === "enter"){
        if (state.won){
            overlayEl.classList.add("hidden");
            if (replayBtn) replayBtn.blur();
            if (nextStageBtn) nextStageBtn.blur();
            if (state.stageIndex + 1<STAGES.length){
                loadStage(state.stageIndex + 1);
            } else{
                loadStage(state.stageIndex);
            }
        } else {
            rotateTile(state.selected.r, state.selected.c);
        }
    } else if (key === "r"){
        loadStage(state.stageIndex);
    } else if (key === "m"){
        state.muted = !state.muted;
        muteBtn.textContent = state.muted ? "Unmute" : "Mute";
    } else if (key === "z"){
        undoMove();
    } else if (key === "f"){
        toggleFx();
    }
});