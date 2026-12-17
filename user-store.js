/* ==========================================
   CODE BRIDGE - PER-USER STORE
   Load this BEFORE the page's own script.
   - Redirects to login.html if nobody is logged in
   - Gives every user their own progress + history
   - Syncs with the server (GET/POST /progress) when
     it is available, so data follows the user to any
     browser or device
========================================== */

window.UserStore = (function () {

    const LOCAL_API  = "http://localhost:3000";
    const REMOTE_API = "https://codebridge-7fy0.onrender.com";
    const isLocal = ["localhost", "127.0.0.1", ""].includes(location.hostname);
    const API_BASE = isLocal ? LOCAL_API : REMOTE_API;

    function readUser() {
        try { return JSON.parse(localStorage.getItem("user")); }
        catch (e) { return null; }
    }

    const token = localStorage.getItem("userToken");
    const user = readUser();

    if (!user || !token) {
        location.replace("login.html");
    }

    const userKey = user ? (user.id || user._id || user.email || "guest") : "guest";
    const completedPrefix = "completed_" + userKey + "_";

    // Other pages (coding / quiz) can read this.
    localStorage.setItem("currentUserKey", userKey);

    function key(name) { return "u_" + userKey + "_" + name; }

    function getJSON(name, fallback) {
        try {
            const value = JSON.parse(localStorage.getItem(key(name)));
            return value === null || value === undefined ? fallback : value;
        } catch (e) { return fallback; }
    }

    function setJSON(name, value) {
        localStorage.setItem(key(name), JSON.stringify(value));
    }

    /* ---------- HISTORY (separate for every user) ---------- */

    function getHistory() { return getJSON("history", []); }

    function addHistory(entry) {
        const history = getHistory();
        history.push(Object.assign({
            id: Date.now() + "-" + Math.random().toString(36).slice(2, 7),
            time: new Date().toISOString()
        }, entry));
        setJSON("history", history.slice(-300));   // keep the latest 300
        syncUp();
    }

    /* ---------- COMPLETED QUESTIONS ---------- */

    function collectCompleted() {
        const map = {};
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k.startsWith(completedPrefix)) {
                try {
                    const list = JSON.parse(localStorage.getItem(k));
                    if (Array.isArray(list)) map[k] = list;
                } catch (e) { /* ignore */ }
            }
        }
        return map;
    }

    /* ---------- SERVER SYNC ---------- */

    function authHeaders() {
        return {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token
        };
    }

    let upTimer = null;

    function syncUp() {
        clearTimeout(upTimer);
        upTimer = setTimeout(function () {
            const body = {
                performance: Number(localStorage.getItem("performanceProgress_" + userKey) || 0),
                completed: Number(localStorage.getItem("questionsCompletedProgress_" + userKey) || 0),
                completedMap: collectCompleted(),
                history: getHistory()
            };
            fetch(API_BASE + "/progress", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify(body),
                keepalive: true
            }).catch(function () { /* offline or route missing: local data is kept */ });
        }, 500);
    }

    // Merge what the server has into this browser.
    // Returns { ok, changed }.
    async function syncDown() {
        try {
            const res = await fetch(API_BASE + "/progress", { headers: authHeaders() });

            if (res.status === 401 || res.status === 403) { logout(); return { ok: false, changed: false }; }
            if (!res.ok) return { ok: false, changed: false };

            const data = await res.json();
            let changed = false;

            const map = data.completedMap || {};
            Object.keys(map).forEach(function (k) {
                if (!k.startsWith(completedPrefix) || !Array.isArray(map[k])) return;
                let local = [];
                try { local = JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { local = []; }
                if (!Array.isArray(local)) local = [];
                const merged = Array.from(new Set(local.concat(map[k])));
                if (merged.length !== local.length) {
                    localStorage.setItem(k, JSON.stringify(merged));
                    changed = true;
                }
            });

            if (Array.isArray(data.history)) {
                const local = getHistory();
                const seen = new Set(local.map(function (h) { return h.id; }));
                const extra = data.history.filter(function (h) { return h && h.id && !seen.has(h.id); });
                if (extra.length) {
                    const all = local.concat(extra).sort(function (a, b) {
                        return String(a.time).localeCompare(String(b.time));
                    });
                    setJSON("history", all.slice(-300));
                    changed = true;
                }
            }

            const perfKey = "performanceProgress_" + userKey;
            if (typeof data.performance === "number" && data.performance > Number(localStorage.getItem(perfKey) || 0)) {
                localStorage.setItem(perfKey, data.performance);
                changed = true;
            }

            return { ok: true, changed: changed };

        } catch (e) {
            return { ok: false, changed: false };
        }
    }

    /* ---------- LOGOUT ---------- */

    function logout() {
        [
            "user", "userToken", "currentUserKey", "learning", "language",
            "selectedTopic", "selectedQuestion", "questionDescription",
            "selectedQuestionIndex", "questionProgressKey", "totalQuestions",
            "sampleInput", "expectedOutput", "questionTestCases",
            "hasExecutionTests", "questionConcept", "questionGuidance",
            "logicQuizCompleted"
        ].forEach(function (k) { localStorage.removeItem(k); });

        location.replace("login.html");
    }

    return {
        user: user,
        userKey: userKey,
        token: token,
        API_BASE: API_BASE,
        completedPrefix: completedPrefix,
        key: key,
        getJSON: getJSON,
        setJSON: setJSON,
        getHistory: getHistory,
        addHistory: addHistory,
        collectCompleted: collectCompleted,
        syncUp: syncUp,
        syncDown: syncDown,
        logout: logout
    };

})();