/* ==========================================
   CODE BRIDGE - QUESTION DATA PATCH
   Load AFTER question-data.js
   (in understanding.html and coding.html)
   1. Removes "Input:" / "Output:" prefixes from the data
   2. Makes title lookup ignore the words "the / a / an"
========================================== */

(function () {

    if (!window.questionData || typeof window.getQuestionData !== "function") {
        console.error("question-data-patch.js must be loaded after question-data.js");
        return;
    }

    // 1. Clean sample input/output text
    const clean = function (text) {
        return typeof text === "string"
            ? text.replace(/^\s*(Input|Output)\s*:\s*\n?/i, "")
            : text;
    };

    Object.keys(window.questionData).forEach(function (key) {
        const item = window.questionData[key];
        item.input = clean(item.input);
        item.output = clean(item.output);
    });

    // 2. Forgiving lookup
    const strip = function (title) {
        return window.normalizeQuestionTitle(title)
            .replace(/\b(the|a|an)\b/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    };

    const previous = window.getQuestionData;

    window.getQuestionData = function (title) {

        const found = previous(title);
        if (found) return found;

        const target = strip(title);

        for (const key in window.questionData) {
            if (strip(key) === target) return window.questionData[key];
        }

        for (const alias in window.questionAliases) {
            if (strip(alias) === target) {
                return window.questionData[window.questionAliases[alias]] || null;
            }
        }

        return null;
    };

})();
(function () {
    const original = window.getQuestionData;

    window.getQuestionData = function (name) {
        const data = original(name);

        if (data && /largest/i.test(name) && !/second/i.test(name)) {
            data.tests = [
                { input: "5\n10 25 7 45 12", expectedOutput: "45" },
                { input: "4\n-8 -3 -20 -1", expectedOutput: "-1" }
            ];
        }

        return data;
    };
})();