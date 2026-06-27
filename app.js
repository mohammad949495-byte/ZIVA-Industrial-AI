// Canvas Setup
const canvas = document.getElementById('cctv-canvas');
const ctx = canvas.getContext('2d');

// State Variables
let simulationMode = 'normal'; // 'normal', 'ppe_violation', 'collision_risk'
let ppeComplianceRate = 100;
let proximityBreaches = 0;
let activeHazards = 0;
let frameCount = 0;

// Log Database
let logs = [
    { timestamp: '22:30:15', category: 'SYSTEM_START', priority: 'INFO', desc: 'ZIVA Engine Initialized. Connected to Camera CCTV_042_HYD.', action: 'Monitoring Active', sap: 'SYNCED' },
    { timestamp: '22:31:02', category: 'SAP_INTEGRATION', priority: 'INFO', desc: 'Active S/4HANA connection verified. EH&S modules online.', action: 'Linked to Asset Registry', sap: 'SYNCED' }
];

// Configurable Rules
const proximityThreshInput = document.getElementById('proximity-thresh');
const speedLimitInput = document.getElementById('speed-limit');
const checkPpeInput = document.getElementById('check-ppe');
const checkHazardInput = document.getElementById('check-hazard-zone');

// DOM Elements for Metrics
const ppeComplianceEl = document.getElementById('ppe-compliance');
const proximityIndexEl = document.getElementById('proximity-index');
const activeAlertsCountEl = document.getElementById('active-alerts-count');
const systemEfficiencyEl = document.getElementById('system-efficiency');
const dangerStatusEl = document.getElementById('danger-status');
const alertFlashEl = document.getElementById('alert-flash');
const logTableBody = document.getElementById('log-table-body');

// Action Cards UI Elements
const actSiren = document.getElementById('act-siren');
const actSlack = document.getElementById('act-slack');
const actSap = document.getElementById('act-sap');

// Simulation entities
let forklift = { x: 50, y: 320, width: 80, height: 45, speed: 2.2, direction: 1 };
let workers = [
    { id: 1, x: 200, y: 150, hasHelmet: true, hasVest: true, radius: 15, targetX: 250, targetY: 120, speed: 0.5 },
    { id: 2, x: 580, y: 180, hasHelmet: true, hasVest: true, radius: 15, targetX: 620, targetY: 200, speed: 0.4 },
    { id: 3, x: 400, y: 120, hasHelmet: true, hasVest: true, radius: 15, targetX: 380, targetY: 150, speed: 0.3 }
];

// Restricted / Danger Zone Polygon
const dangerZone = {
    x: 100,
    y: 280,
    width: 600,
    height: 100
};

// Initialize logs table
updateLogsUI();

// Event Listeners for Controls
document.getElementById('btn-normal-mode').addEventListener('click', () => {
    simulationMode = 'normal';
    workers[0].hasHelmet = true;
    workers[0].targetX = 250;
    workers[0].targetY = 120;
    resetAlerts();
    addLog('MODE_CHANGE', 'INFO', 'Switched to Normal Operations mode.', 'Agent scan cycle standard', 'OK');
});

document.getElementById('btn-trigger-ppe').addEventListener('click', () => {
    simulationMode = 'ppe_violation';
    workers[0].hasHelmet = false; // Violator!
    workers[0].x = 220;
    workers[0].y = 130;
    addLog('PPE_BREACH', 'WARNING', 'Worker ID #01 detected in Assembly Zone without safety helmet.', 'Trigger local prompt & log event', 'PENDING');
});

document.getElementById('btn-trigger-collision').addEventListener('click', () => {
    simulationMode = 'collision_risk';
    workers[0].hasHelmet = true;
    // Push worker into the path of the Forklift
    workers[0].x = 350;
    workers[0].y = 310;
    workers[0].targetX = 350;
    workers[0].targetY = 310;
});

document.getElementById('btn-clear-logs').addEventListener('click', () => {
    logs = [];
    updateLogsUI();
});

function addLog(category, priority, desc, action, sap) {
    const now = new Date();
    const timeStr = now.toTimeString().split(' ')[0];
    logs.unshift({ timestamp: timeStr, category, priority, desc, action, sap });
    updateLogsUI();
}

function updateLogsUI() {
    logTableBody.innerHTML = '';
    logs.forEach(log => {
        let priorityClass = 'badge-secondary';
        if (log.priority === 'WARNING') priorityClass = 'badge-warning';
        if (log.priority === 'CRITICAL') priorityClass = 'badge-danger';
        
        let sapClass = 'badge-outline';
        if (log.sap === 'SYNCED') sapClass = 'badge-success';
        if (log.sap === 'PENDING') sapClass = 'badge-warning';

        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${log.timestamp}</td>
            <td><span class="badge badge-outline">${log.category}</span></td>
            <td><span class="badge ${priorityClass}">${log.priority}</span></td>
            <td>${log.desc}</td>
            <td>${log.action}</td>
            <td><span class="badge ${sapClass}">${log.sap}</span></td>
        `;
        logTableBody.appendChild(row);
    });
}

function resetAlerts() {
    activeHazards = 0;
    activeAlertsCountEl.innerText = '0';
    dangerStatusEl.innerText = 'SECURE';
    dangerStatusEl.className = 'badge badge-success';
    alertFlashEl.classList.remove('active');
    
    // Reset Action Badge states
    setActionState(actSiren, 'IDLE', 'badge-outline');
    setActionState(actSlack, 'IDLE', 'badge-outline');
    setActionState(actSap, 'IDLE', 'badge-outline');
}

function setActionState(element, state, badgeClass) {
    element.className = 'action-item';
    const stateBadge = element.querySelector('.action-state span');
    stateBadge.innerText = state;
    stateBadge.className = `badge ${badgeClass}`;
    
    if (state === 'ACTIVE' || state === 'DISPATCHED') {
        element.classList.add('active');
    } else if (state === 'TRIGGERED') {
        element.classList.add('danger-active');
    }
}

// Animation loop
function animate() {
    frameCount++;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw Floor Grid/Outline
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < canvas.width; i += 40) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, canvas.height);
        ctx.stroke();
    }
    for (let j = 0; j < canvas.height; j += 40) {
        ctx.beginPath();
        ctx.moveTo(0, j);
        ctx.lineTo(canvas.width, j);
        ctx.stroke();
    }

    // Draw Danger Zone
    if (checkHazardInput.checked) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.07)';
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
        ctx.lineWidth = 2;
        ctx.fillRect(dangerZone.x, dangerZone.y, dangerZone.width, dangerZone.height);
        ctx.strokeRect(dangerZone.x, dangerZone.y, dangerZone.width, dangerZone.height);
        
        // Hazard Zone label
        ctx.fillStyle = 'rgba(239, 68, 68, 0.6)';
        ctx.font = '10px Inter';
        ctx.fillText('RESTRICTED FORKLIFT RUNWAY ZONE B', dangerZone.x + 10, dangerZone.y + 20);
    }

    // Move Forklift (Always moves horizontally)
    forklift.x += forklift.speed * forklift.direction;
    if (forklift.x > canvas.width - forklift.width - 50 || forklift.x < 50) {
        forklift.direction *= -1;
    }

    // Draw Forklift
    ctx.fillStyle = 'rgba(245, 158, 11, 0.8)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.fillRect(forklift.x, forklift.y, forklift.width, forklift.height);
    ctx.strokeRect(forklift.x, forklift.y, forklift.width, forklift.height);

    // Forklift wheel lines
    ctx.fillStyle = '#000';
    ctx.fillRect(forklift.x + 10, forklift.y + forklift.height - 5, 15, 8);
    ctx.fillRect(forklift.x + forklift.width - 25, forklift.y + forklift.height - 5, 15, 8);

    // Bounding Box Forklift Label
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(forklift.x, forklift.y - 18, 90, 18);
    ctx.fillStyle = '#000';
    ctx.font = 'bold 10px Inter';
    ctx.fillText('FORKLIFT [98%]', forklift.x + 4, forklift.y - 5);

    // Move and Draw Workers
    workers.forEach(w => {
        // Move towards target
        if (simulationMode !== 'collision_risk' || w.id !== 1) {
            const dx = w.targetX - w.x;
            const dy = w.targetY - w.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist > 5) {
                w.x += (dx / dist) * w.speed;
                w.y += (dy / dist) * w.speed;
            } else {
                // New random target
                w.targetX = Math.random() * (canvas.width - 100) + 50;
                w.targetY = Math.random() * (dangerZone.y - 50) + 30; // Workers stay out of zone in normal ops
            }
        }

        // Draw Worker Circle
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#60a5fa';
        ctx.stroke();

        // Safety Gear visual representation
        if (w.hasHelmet) {
            ctx.beginPath();
            ctx.arc(w.x, w.y - 8, 8, Math.PI, 0);
            ctx.fillStyle = '#f59e0b'; // Helmet Orange
            ctx.fill();
        }

        // Helmet/Vest status text bubble
        let badgeColor = '#10b981';
        let text = 'PPE SAFE';
        
        if (checkPpeInput.checked && !w.hasHelmet) {
            badgeColor = '#ef4444';
            text = 'NO HELMET';
            
            // Draw alert bounding box around worker
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 2;
            ctx.strokeRect(w.x - 22, w.y - 25, 44, 50);
            
            if (frameCount % 60 === 0) {
                // Add breach log once
                if (ppeComplianceRate === 100) {
                    ppeComplianceRate = 66;
                    ppeComplianceEl.innerText = '66%';
                    activeHazards++;
                    activeAlertsCountEl.innerText = activeHazards;
                    dangerStatusEl.innerText = 'HAZARD BREACH';
                    dangerStatusEl.className = 'badge badge-danger';
                    
                    setActionState(actSiren, 'TRIGGERED', 'badge-danger');
                    setActionState(actSap, 'PENDING', 'badge-warning');
                }
            }
        } else {
            ctx.strokeStyle = 'rgba(255,255,255,0.3)';
            ctx.strokeRect(w.x - 22, w.y - 25, 44, 50);
        }

        // Name tag label
        ctx.fillStyle = badgeColor;
        ctx.fillRect(w.x - 25, w.y - 38, 50, 12);
        ctx.fillStyle = '#fff';
        ctx.font = '7px Inter';
        ctx.fillText(text, w.x - 21, w.y - 30);
    });

    // Check collision risk / proximity index
    if (simulationMode === 'collision_risk') {
        const worker = workers[0];
        const fCenterX = forklift.x + forklift.width / 2;
        const fCenterY = forklift.y + forklift.height / 2;
        
        const dx = fCenterX - worker.x;
        const dy = fCenterY - worker.y;
        const distPixels = Math.sqrt(dx * dx + dy * dy);
        
        // Let 40 pixels = 1 Foot approx
        const distFeet = (distPixels / 30).toFixed(1);
        const thresholdFeet = parseFloat(proximityThreshInput.value);

        // Draw line representing distance measure
        ctx.beginPath();
        ctx.moveTo(fCenterX, fCenterY);
        ctx.lineTo(worker.x, worker.y);
        ctx.lineWidth = 2;

        if (distFeet < thresholdFeet) {
            ctx.strokeStyle = '#ef4444';
            ctx.stroke();

            // Draw Warning Symbol
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 14px Outfit';
            ctx.fillText(`WARNING: ${distFeet} FT`, (fCenterX + worker.x) / 2, (fCenterY + worker.y) / 2 - 10);

            // Trigger Alert overlay flash
            alertFlashEl.classList.add('active');
            dangerStatusEl.innerText = 'COLLISION WARNING';
            dangerStatusEl.className = 'badge badge-danger';

            if (frameCount % 60 === 0 && activeHazards === 0) {
                activeHazards = 1;
                activeAlertsCountEl.innerText = '1';
                proximityBreaches++;
                proximityIndexEl.innerText = proximityBreaches;
                
                // Active alerts action status
                setActionState(actSiren, 'TRIGGERED', 'badge-danger');
                setActionState(actSlack, 'DISPATCHED', 'badge-success');
                setActionState(actSap, 'SYNCED', 'badge-success');

                addLog('COLLISION_ALERT', 'CRITICAL', `High proximity warning: Forklift [CCTV_042] came within ${distFeet} feet of Worker ID #01.`, 'Siren initiated & Slack dispatch team triggered.', 'SYNCED');
            }
        } else {
            ctx.strokeStyle = '#10b981';
            ctx.stroke();
            ctx.fillStyle = '#10b981';
            ctx.font = '10px Inter';
            ctx.fillText(`${distFeet} FT`, (fCenterX + worker.x) / 2, (fCenterY + worker.y) / 2 - 10);
        }
    }

    requestAnimationFrame(animate);
}

// Start
requestAnimationFrame(animate);
