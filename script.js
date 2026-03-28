document.addEventListener('DOMContentLoaded', () => {
    // --- MISSION CRITICAL STATE ---
    // Transitioning to single-user "Hub Data" model
    let hubData = JSON.parse(localStorage.getItem('rk_pro_data')) || null;
    let tasks = hubData ? hubData.tasks : [];
    let currentView = 'hub';
    let currentFilter = 'all';
    let currentMonth = new Date();
    let isDarkMode = localStorage.getItem('rk_pro_theme') !== 'light';

    // --- DOM SELECTORS (ULTRA STABLE) ---
    const authScreen = document.getElementById('auth-screen');
    const mainApp = document.getElementById('main-app');
    const setupForm = document.getElementById('setup-form');
    const taskList = document.getElementById('task-list');
    const taskForm = document.getElementById('task-form');
    const taskModal = document.getElementById('task-modal');
    const alarmOverlay = document.getElementById('alarm-overlay');
    const successSplash = document.getElementById('success-splash');
    const emptyState = document.getElementById('empty-state');
    const navTabs = document.querySelectorAll('.nav-tab');

    // UI Status Elements
    const greetingText = document.getElementById('greeting-text');
    const liveTime = document.getElementById('live-time');
    const streakVal = document.getElementById('streak-val');

    // --- AUDIO SYSTEM (100% RELIABLE) ---
    let audioCtx = null;
    let alarmOsc = null;

    function getAudioCtx() {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        return audioCtx;
    }

    function playSound(type) {
        try {
            const ctx = getAudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain); gain.connect(ctx.destination);

            if (type === 'bell') {
                osc.frequency.setValueAtTime(880, ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);
                gain.gain.setValueAtTime(0.2, ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
                osc.start(); osc.stop(ctx.currentTime + 0.5);
            } else if (type === 'alarm') {
                if (alarmOsc) return;
                osc.type = 'sawtooth'; osc.frequency.setValueAtTime(440, ctx.currentTime);
                gain.gain.setValueAtTime(0.3, ctx.currentTime);
                for(let i=0; i<60; i++) {
                    gain.gain.linearRampToValueAtTime(0.3, ctx.currentTime + (i * 1));
                    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + (i * 1) + 0.5);
                }
                osc.start(); alarmOsc = osc;
            }
        } catch (e) { console.warn("Audio Context suppressed."); }
    }

    function stopAlarm() { if (alarmOsc) { alarmOsc.stop(); alarmOsc = null; } }

    // --- 100% STABLE AUTHENTICATION REPLACEMENT ---
    function checkAuth() {
        if (!hubData) {
            authScreen.style.display = 'flex';
            mainApp.style.display = 'none';
        } else {
            authScreen.style.display = 'none';
            mainApp.style.display = 'block';
            syncUserData();
            initHubCycle();
        }
    }

    setupForm.onsubmit = (e) => {
        e.preventDefault();
        getAudioCtx();
        const name = document.getElementById('setup-name').value.trim();
        const gender = document.getElementById('setup-gender').value;
        const age = document.getElementById('setup-age').value;
        
        hubData = {
            name: name,
            gender: gender,
            age: age,
            goal: "",
            tasks: []
        };
        tasks = [];
        localStorage.setItem('rk_pro_data', JSON.stringify(hubData));
        checkAuth();
    };

    // --- HUB CYCLE ENGINE ---
    function initHubCycle() {
        applyHubTheme();
        updatePulseClock();
        renderActiveHub();
        // Clear any existing intervals to prevent duplicates
        if (window.hubClockInterval) clearInterval(window.hubClockInterval);
        if (window.hubAlarmInterval) clearInterval(window.hubAlarmInterval);
        
        window.hubClockInterval = setInterval(updatePulseClock, 1000);
        window.hubAlarmInterval = setInterval(checkLocalAlarm, 1000); 
    }

    function renderActiveHub() {
        renderHubTasks();
        renderCalendarGrid();
        renderProgressGraph();
        updatePulseStats();
        saveHubState();
    }

    function syncUserData() {
        if (!hubData) return;
        document.getElementById('profile-name').value = hubData.name || "";
        document.getElementById('profile-gender').value = hubData.gender || "Male";
        document.getElementById('profile-age').value = hubData.age || "";
        document.getElementById('profile-goal').value = hubData.goal || "";
        greetingText.textContent = `Welcome, ${hubData.name}`;
    }

    function saveHubState() {
        if (!hubData) return;
        hubData.tasks = tasks;
        hubData.name = document.getElementById('profile-name').value;
        hubData.gender = document.getElementById('profile-gender').value;
        hubData.age = document.getElementById('profile-age').value;
        hubData.goal = document.getElementById('profile-goal').value;
        localStorage.setItem('rk_pro_data', JSON.stringify(hubData));
    }

    function updatePulseClock() { liveTime.textContent = new Date().toLocaleTimeString('en-GB'); }

    function showSplash() {
        successSplash.style.display = 'flex';
        setTimeout(() => { successSplash.style.display = 'none'; }, 1500);
    }

    // --- NAVIGATION LOGIC ---
    function switchHubView(viewName) {
        getAudioCtx();
        currentView = viewName;
        navTabs.forEach(t => { t.classList.toggle('active', t.dataset.view === viewName); });
        document.querySelectorAll('.tab-view').forEach(v => { v.classList.remove('active'); });
        const targetSection = document.getElementById(`view-${viewName}`);
        if(targetSection) {
            targetSection.classList.add('active');
            if (viewName === 'calendar') renderCalendarGrid();
            if (viewName === 'progress') renderProgressGraph();
        }
    }

    navTabs.forEach(tab => { tab.onclick = () => switchHubView(tab.dataset.view); });

    // --- TASK MODULE ---
    document.getElementById('add-task-btn').onclick = () => {
        getAudioCtx();
        taskForm.reset();
        document.getElementById('edit-id').value = "";
        document.getElementById('modal-title').textContent = "New Directive";
        taskModal.classList.add('active');
    };

    document.getElementById('close-modal').onclick = () => taskModal.classList.remove('active');

    taskForm.onsubmit = (e) => {
        e.preventDefault();
        const id = document.getElementById('edit-id').value;
        const directive = {
            id: id || Date.now().toString(),
            title: document.getElementById('task-title').value,
            date: document.getElementById('task-date').value,
            time: document.getElementById('task-time').value,
            priority: document.getElementById('task-priority').value,
            category: document.getElementById('task-category').value,
            completed: false, alarmed: false, completedAt: null
        };
        if (id) {
            const idx = tasks.findIndex(t => t.id === id);
            directive.completed = tasks[idx].completed;
            directive.alarmed = tasks[idx].alarmed;
            directive.completedAt = tasks[idx].completedAt;
            tasks[idx] = directive;
        } else { tasks.unshift(directive); }
        taskModal.classList.remove('active');
        renderActiveHub();
    };

    function renderHubTasks() {
        taskList.innerHTML = "";
        const query = document.getElementById('search-input').value.toLowerCase();
        const filtered = tasks.filter(t => {
            const ms = t.title.toLowerCase().includes(query);
            const mf = (currentFilter === 'all') || (currentFilter === 'active' && !t.completed) || (currentFilter === 'done' && t.completed);
            return ms && mf;
        });

        emptyState.style.display = filtered.length === 0 ? 'block' : 'none';

        filtered.forEach(t => {
            const card = document.createElement('div');
            card.className = `task-card prio-${t.priority} ${t.completed ? 'completed' : ''}`;
            card.innerHTML = `
                <div class="task-check-dot">${t.completed ? '✓' : ''}</div>
                <div class="task-info">
                    <div class="task-title">${t.title}</div>
                    <div class="task-meta">${t.date} @ ${t.time} | ${t.category}</div>
                </div>
                <div class="card-btns">
                    <button class="edit-btn" style="background:none; border:none; cursor:pointer;">✏️</button>
                    <button class="del-btn" style="background:none; border:none; cursor:pointer; margin-left:12px;">🗑️</button>
                </div>
            `;
            card.querySelector('.task-check-dot').onclick = (e) => {
                e.stopPropagation(); t.completed = !t.completed;
                if(t.completed) { playSound('bell'); showSplash(); t.completedAt = new Date().toISOString(); }
                else { t.completedAt = null; }
                renderActiveHub();
            };
            card.querySelector('.edit-btn').onclick = (e) => {
                e.stopPropagation(); document.getElementById('modal-title').textContent = "Edit Directive";
                document.getElementById('edit-id').value = t.id; document.getElementById('task-title').value = t.title;
                document.getElementById('task-date').value = t.date; document.getElementById('task-time').value = t.time;
                document.getElementById('task-priority').value = t.priority; document.getElementById('task-category').value = t.category;
                taskModal.classList.add('active');
            };
            card.querySelector('.del-btn').onclick = (e) => {
                e.stopPropagation(); if(confirm("Confirm deletion?")) { tasks = tasks.filter(x => x.id !== t.id); renderActiveHub(); }
            };
            taskList.appendChild(card);
        });
    }

    function checkLocalAlarm() {
        if (!hubData) return;
        const now = new Date();
        const localDateS = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
        const localTimeS = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;

        tasks.forEach(t => {
            if (!t.completed && !t.alarmed && t.date === localDateS && t.time === localTimeS) {
                t.alarmed = true; triggerAlarmOverlay(t);
            }
        });
    }

    function triggerAlarmOverlay(t) {
        document.getElementById('alarm-task-header').textContent = t.title;
        alarmOverlay.style.display = 'flex'; playSound('alarm');
    }

    document.getElementById('dismiss-alarm').onclick = () => { stopAlarm(); alarmOverlay.style.display = 'none'; saveHubState(); };

    function renderProgressGraph() {
        const svg = document.getElementById('trading-chart');
        const lbls = document.getElementById('chart-labels');
        const fbck = document.getElementById('chart-fallback');
        if (!svg || !lbls) return;
        svg.innerHTML = ""; lbls.innerHTML = "";

        const counts = []; const days = []; const now = new Date();
        for(let i=6; i>=0; i--) {
            const d = new Date(); d.setDate(now.getDate() - i);
            const ds = d.toISOString().split('T')[0];
            const c = tasks.filter(t => t.completedAt && t.completedAt.startsWith(ds)).length;
            counts.push(c); days.push(d.toLocaleDateString('en-US', { weekday: 'narrow' }));
        }

        const maxC = Math.max(...counts, 1);
        fbck.style.display = (tasks.length === 0 || tasks.filter(t => t.completed).length === 0) ? 'block' : 'none';

        let dStr = "M ";
        counts.forEach((v, i) => {
            const x = i * (100 / (counts.length - 1));
            const y = 80 - (v / (maxC * 1.5) * 80); 
            dStr += `${x} ${y} `;
            if(i < counts.length - 1) dStr += "L ";
            const span = document.createElement('span'); span.textContent = days[i]; lbls.appendChild(span);
        });

        const linePath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        linePath.setAttribute("d", dStr); linePath.setAttribute("fill", "none");
        linePath.setAttribute("stroke", "var(--neon-green)"); linePath.setAttribute("stroke-width", "3");
        linePath.setAttribute("filter", "drop-shadow(0 0 5px var(--neon-green))");
        svg.appendChild(linePath);
    }

    function renderCalendarGrid() {
        const grid = document.getElementById('calendar-grid'); if(!grid) return;
        grid.innerHTML = "";
        const m = currentMonth.getMonth(); const y = currentMonth.getFullYear();
        document.getElementById('calendar-month').textContent = new Intl.DateTimeFormat('en-US', {month:'long', year:'numeric'}).format(currentMonth);
        const firstIdx = new Date(y, m, 1).getDay(); const totalD = new Date(y, m + 1, 0).getDate();
        const todayNow = new Date(); const todayS = `${todayNow.getFullYear()}-${String(todayNow.getMonth()+1).padStart(2,'0')}-${String(todayNow.getDate()).padStart(2,'0')}`;
        for(let i=0; i<firstIdx; i++) grid.appendChild(document.createElement('div'));
        for(let d=1; d<=totalD; d++) {
            const cell = document.createElement('div'); cell.className = "day-cell"; cell.textContent = d;
            const ds = `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
            if(ds === todayS) cell.classList.add('today');
            if(tasks.some(t => t.date === ds)) cell.classList.add('has-tasks');
            grid.appendChild(cell);
        }
    }

    function updatePulseStats() {
        const done = tasks.filter(t => t.completed).length;
        const rate = tasks.length === 0 ? 0 : Math.round((done / tasks.length) * 100);
        document.getElementById('stat-rate').textContent = `${rate}%`;
        document.getElementById('stat-done').textContent = done; streakVal.textContent = `${done} Pulse`;
    }

    // --- HANDLERS ---
    document.querySelectorAll('.f-pill').forEach(pill => { 
        pill.onclick = () => { 
            getAudioCtx(); 
            document.querySelectorAll('.f-pill').forEach(p => p.classList.remove('active')); 
            pill.classList.add('active'); 
            currentFilter = pill.dataset.filter; 
            renderHubTasks(); 
        }; 
    });
    
    document.getElementById('theme-toggle').onclick = () => { 
        getAudioCtx(); 
        isDarkMode = !isDarkMode; 
        localStorage.setItem('rk_pro_theme', isDarkMode ? 'dark' : 'light'); 
        applyHubTheme(); 
    };

    function applyHubTheme() { 
        document.body.className = isDarkMode ? 'dark-theme' : 'light-theme'; 
        document.getElementById('theme-toggle').textContent = isDarkMode ? '☀️' : '🌙'; 
    }

    document.getElementById('search-input').oninput = renderHubTasks;

    document.getElementById('save-profile').onclick = () => { 
        getAudioCtx(); 
        saveHubState();
        syncUserData(); // Refresh greeting etc.
        alert("Terminal Synced."); 
    };

    document.getElementById('prev-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth()-1); renderCalendarGrid(); };
    document.getElementById('next-month').onclick = () => { currentMonth.setMonth(currentMonth.getMonth()+1); renderCalendarGrid(); };

    // Initialize the portal
    checkAuth();
});
