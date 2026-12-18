(function () {
  "use strict";

  const REPO = "https://github.com/imagine-art/CreativeWorkshop-for-Agents";
  const EXAMPLES = [
    "remove the background from a photo", "make my podcast louder", "turn a video into a gif",
    "convert pdf to word", "3d model from a picture", "read text from a scanned page",
  ];
  const SAMPLE_FILE = { Image: "photo.png", Video: "clip.mp4", Audio: "voice.wav", Vector: "logo.svg",
    Document: "file.pdf", Font: "font.ttf", Mesh: "model.glb", Scene: "scene.glb" };
  const STATUS_LABEL = { working: "Works now", mapped: "Coming", gap: "Help wanted" };

  const $ = (id) => document.getElementById(id);
  const input = $("q"), resultsEl = $("results"), wrap = $("results-wrap");
  const state = { domain: "all", status: "all", all: [], index: null, timer: 0 };

  function esc(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  // wrap words whose stem matches the query in <mark>
  function highlight(text, wanted) {
    if (!wanted.size) return esc(text);
    return String(text).split(/(\s+|[.,;:()/])/).map(function (part) {
      const t = window.CWSearch.terms(part)[0];
      const hit = t && Array.from(wanted).some((w) => t === w || (w.length >= 3 && t.startsWith(w)));
      return hit ? "<mark>" + esc(part) + "</mark>" : esc(part);
    }).join("");
  }

  function detail(item) {
    if (item.status === "working") {
      const file = SAMPLE_FILE[item.input] || "input.file";
      return "<p>Works today. Run it from the repository:</p><pre>bin/cw run " + esc(item.id) + " " + file + "</pre>" +
        "<p><a href=\"" + REPO + "#quickstart\">Quickstart</a> · <code>bin/cw describe " + esc(item.id) + "</code> shows every setting.</p>";
    }
    if (item.status === "mapped") {
      return "<p>Coming. The research picked the open-source project that will power it; it needs a contributor to wire it in.</p>" +
        "<p><a href=\"" + REPO + "/blob/main/CONTRIBUTING.md\">Help build it</a> · " +
        "<a href=\"" + REPO + "/blob/main/docs/research/coverage.md\">See the research</a></p>";
    }
    return "<p>No good open-source option exists yet. Know one?</p>" +
      "<p><a href=\"" + REPO + "/issues/new?template=tool-suggestion.yml\">Suggest a tool</a></p>";
  }

  function card(item, wanted) {
    const io = item.input || item.output ? (esc(item.input || "Any") + " → " + esc(item.output || "Any")) : "";
    return "<li class=\"result\" tabindex=\"0\">" +
      "<div class=\"row\"><span class=\"title\">" + highlight(item.title, wanted) + "</span>" +
      "<span class=\"badge " + item.status + "\">" + STATUS_LABEL[item.status] + "</span></div>" +
      "<p class=\"summary\">" + highlight(item.summary, wanted) + "</p>" +
      "<div class=\"meta\"><code>" + esc(item.id) + "</code>" + (io ? "<span class=\"io\">" + io + "</span>" : "") +
      (item.recipe ? "<span>recipe</span>" : "") + "</div>" +
      "<div class=\"detail\">" + detail(item) + "</div></li>";
  }

  function passes(item, ignoreDomain) {
    if (!ignoreDomain && state.domain !== "all" && item.domain !== state.domain) return false;
    if (state.status === "working" && item.status !== "working") return false;
    if (state.status === "coming" && item.status === "working") return false;
    return true;
  }

  function renderDomains(found) {
    const counts = new Map();
    for (const r of found) counts.set(r.item.domain, (counts.get(r.item.domain) || 0) + 1);
    const labels = new Map(state.all.map((u) => [u.domain, u.domainLabel]));
    if (state.domain !== "all" && !counts.has(state.domain)) state.domain = "all";
    const chips = [["all", "All", found.length]].concat(
      Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([d, n]) => [d, labels.get(d), n]));
    $("domains").innerHTML = chips.map(([d, label, n]) =>
      "<button data-domain=\"" + esc(d) + "\" class=\"" + (state.domain === d ? "on" : "") + "\">" + esc(label) + " " + n + "</button>").join("");
  }

  function run() {
    const query = input.value.trim();
    const params = new URLSearchParams(location.search);
    if (query) params.set("q", query); else params.delete("q");
    history.replaceState(null, "", location.pathname + (params.toString() ? "?" + params : ""));

    const browsing = document.body.classList.contains("browsing");
    if (!query && !browsing) {
      document.body.classList.remove("searching");
      wrap.hidden = true;
      return;
    }
    document.body.classList.add("searching");
    wrap.hidden = false;

    const found = query
      ? window.CWSearch.search(state.index, query, (item) => passes(item, true))
      : state.all.filter((item) => passes(item, true)).map((item) => ({ item: item }));
    renderDomains(found);
    const shown = found.filter((r) => passes(r.item, false));
    const wanted = query ? window.CWSearch.highlightTerms(query) : new Set();
    $("count").textContent = shown.length
      ? shown.length + (shown.length === 1 ? " utility" : " utilities") + (query ? " for \u201C" + query + "\u201D" : "")
      : "";
    resultsEl.innerHTML = shown.length
      ? shown.slice(0, 60).map((r) => card(r.item, wanted)).join("")
      : "<li class=\"empty\">Nothing yet for that. <a href=\"" + REPO + "/issues/new?template=utility-request.yml\">Request it</a>, and it can be built.</li>";
  }

  function schedule() {
    clearTimeout(state.timer);
    state.timer = setTimeout(run, 60);
  }

  function setup(data) {
    state.all = data.utilities;
    state.index = window.CWSearch.build(state.all);
    const n = (s) => state.all.filter((u) => u.status === s).length;
    const domains = new Set(state.all.map((u) => u.domain)).size;
    $("stats").innerHTML = "<b>" + state.all.length + "</b> utilities · <b>" + n("working") + "</b> work today · <b>" +
      domains + "</b> domains · <a href=\"#\" id=\"browse\">browse all</a>";
    $("examples").innerHTML = EXAMPLES.map((e) => "<button type=\"button\">" + esc(e) + "</button>").join("");

    $("examples").addEventListener("click", function (e) {
      if (e.target.tagName !== "BUTTON") return;
      input.value = e.target.textContent;
      run();
      input.focus();
    });
    $("browse").addEventListener("click", function (e) {
      e.preventDefault();
      document.body.classList.add("browsing");
      input.value = "";
      run();
    });
    $("domains").addEventListener("click", function (e) {
      const d = e.target.getAttribute("data-domain");
      if (!d) return;
      state.domain = d;
      run();
    });
    $("status").addEventListener("click", function (e) {
      const s = e.target.getAttribute("data-status");
      if (!s) return;
      state.status = s;
      for (const b of $("status").children) b.classList.toggle("on", b === e.target);
      run();
    });
    resultsEl.addEventListener("click", function (e) {
      if (e.target.closest("a, pre, code")) return;
      const li = e.target.closest(".result");
      if (li) li.classList.toggle("open");
    });
    resultsEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target.classList.contains("result")) e.target.classList.toggle("open");
    });
    input.addEventListener("input", function () {
      if (input.value.trim()) document.body.classList.remove("browsing");
      schedule();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "/" && document.activeElement !== input) { e.preventDefault(); input.focus(); }
      if (e.key === "Escape") { input.value = ""; document.body.classList.remove("browsing"); run(); }
    });

    let i = 0;                                                  // rotating example in the empty search bar
    setInterval(function () {
      if (document.activeElement === input || input.value) return;
      i = (i + 1) % EXAMPLES.length;
      input.placeholder = EXAMPLES[i];
    }, 3200);

    const q = new URLSearchParams(location.search).get("q");
    if (q) { input.value = q; run(); }
  }

  fetch("data/utilities.json")
    .then((r) => r.json())
    .then(setup)
    .catch(function () {
      $("stats").textContent = "Could not load the utilities. Refresh to try again.";
    });
})();
