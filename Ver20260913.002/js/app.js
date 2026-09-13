const DISH_TYPES = ["丼もの", "主菜", "副菜"];
const COOKING_METHODS = [
  { name: "レンジ", emoji: "⚡" },
  { name: "焼く", emoji: "🔥" },
  { name: "ゆでる", emoji: "💧" },
  { name: "炒める", emoji: "🍳" },
  { name: "炊飯器", emoji: "🍚" }
];
const HISTORY_KEY = "otokomeshi_history";
const EXCLUDABLE_CATEGORIES = ["肉", "魚", "野菜"];

const INGREDIENT_COLORS = {
  "豚": "#f4a6a8",
  "鶏": "#f2c14e",
  "牛": "#d98a75",
  "サーモン": "#f4b39a",
  "サバ": "#8fb8d9",
  "マグロ": "#e08a9b",
  "タラ": "#a9cbe0",
  "エビ": "#f0967d",
  "ニンジン": "#f0a94e",
  "玉ねぎ": "#d9b8e8",
  "じゃがいも": "#d9b98a",
  "ブロッコリー": "#8fc98f",
  "豆腐": "#e8e4d0",
  "卵": "#f5d76e",
  "もやし": "#b8e0a0",
  "ちくわ": "#e8c4a8",
  "ベーコン": "#d9917a"
};

const METHOD_COLORS = {
  "レンジ": "#f5d76e",
  "焼く": "#f0966a",
  "ゆでる": "#8fc4e0",
  "炒める": "#f0b15a",
  "炊飯器": "#c9a878"
};

const state = {
  ingredients: {},
  recipes: [],
  nameQuery: "",
  selectedDishType: null,
  selectedMethods: new Set(),
  selectedIngredients: new Set(),
  excludedIngredients: new Set(),
  ingredientMatchMode: "any", // "any" = 部分一致(いずれか) / "all" = 完全一致(すべて)
  history: [],
  currentDetailRecipeId: null
};

const dynamicColorCache = {};

function hashColor(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
    hash |= 0;
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 65%, 70%)`;
}

function colorForName(name) {
  if (INGREDIENT_COLORS[name]) return INGREDIENT_COLORS[name];
  if (METHOD_COLORS[name]) return METHOD_COLORS[name];
  if (!dynamicColorCache[name]) {
    dynamicColorCache[name] = hashColor(name);
  }
  return dynamicColorCache[name];
}

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function highlightStep(stepText, detailedIngredients) {
  const names = [...detailedIngredients.map((i) => i.name)].sort((a, b) => b.length - a.length);
  let result = escapeHtml(stepText);
  names.forEach((name) => {
    const escapedName = escapeHtml(name);
    if (!escapedName) return;
    const color = colorForName(name);
    result = result.split(escapedName).join(`<span style="color:${color};font-weight:700">${escapedName}</span>`);
  });
  return result;
}

async function init() {
  const [ingredientsRes, recipesRes] = await Promise.all([
    fetch("data/ingredients.json"),
    fetch("data/recipes.json")
  ]);
  state.ingredients = await ingredientsRes.json();
  state.recipes = await recipesRes.json();
  state.history = loadHistory();

  renderDishTypeChips();
  renderCookingMethodChips();
  renderIngredientCategories();
  renderResults();
  updateHistoryBadge();

  document.getElementById("clearFiltersBtn").addEventListener("click", clearFilters);
  document.getElementById("nameSearchInput").addEventListener("input", (e) => {
    state.nameQuery = e.target.value.trim();
    renderResults();
  });
  document.getElementById("closeDetailBtn").addEventListener("click", closeDetail);
  document.getElementById("detailOverlay").addEventListener("click", (e) => {
    if (e.target.id === "detailOverlay") closeDetail();
  });

  document.getElementById("viewSearchBtn").addEventListener("click", () => switchView("search"));
  document.getElementById("viewHistoryBtn").addEventListener("click", () => switchView("history"));

  document.querySelectorAll("#matchModeToggle .mode-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.ingredientMatchMode = btn.dataset.mode;
      document.querySelectorAll("#matchModeToggle .mode-btn").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      renderResults();
    });
  });
}

function switchView(view) {
  const searchView = document.getElementById("searchView");
  const historyView = document.getElementById("historyView");
  const searchBtn = document.getElementById("viewSearchBtn");
  const historyBtn = document.getElementById("viewHistoryBtn");

  if (view === "search") {
    searchView.classList.remove("hidden");
    historyView.classList.add("hidden");
    searchBtn.classList.add("active");
    historyBtn.classList.remove("active");
  } else {
    searchView.classList.add("hidden");
    historyView.classList.remove("hidden");
    searchBtn.classList.remove("active");
    historyBtn.classList.add("active");
    renderHistoryView();
  }
}

function renderDishTypeChips() {
  const container = document.getElementById("dishTypeChips");
  container.innerHTML = "";
  DISH_TYPES.forEach((type) => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = type;
    chip.classList.toggle("active", state.selectedDishType === type);
    chip.addEventListener("click", () => {
      state.selectedDishType = state.selectedDishType === type ? null : type;
      renderDishTypeChips();
      renderResults();
    });
    container.appendChild(chip);
  });
}

function renderCookingMethodChips() {
  const container = document.getElementById("cookingMethodChips");
  container.innerHTML = "";
  COOKING_METHODS.forEach(({ name, emoji }) => {
    const chip = document.createElement("button");
    const isActive = state.selectedMethods.has(name);
    chip.className = "chip";
    chip.textContent = `${emoji} ${name}`;
    chip.classList.toggle("active", isActive);
    if (!isActive) {
      chip.style.borderColor = METHOD_COLORS[name];
    }
    chip.addEventListener("click", () => {
      if (state.selectedMethods.has(name)) {
        state.selectedMethods.delete(name);
      } else {
        state.selectedMethods.add(name);
      }
      renderCookingMethodChips();
      renderResults();
    });
    container.appendChild(chip);
  });
}

function renderIngredientCategories() {
  const container = document.getElementById("ingredientCategories");
  container.innerHTML = "";
  Object.entries(state.ingredients).forEach(([category, items]) => {
    const wrap = document.createElement("div");
    wrap.className = "ingredient-category";

    const heading = document.createElement("h3");
    heading.textContent = category;
    wrap.appendChild(heading);

    const row = document.createElement("div");
    row.className = "chip-row";

    const canExclude = EXCLUDABLE_CATEGORIES.includes(category);

    items.forEach(({ name, emoji }) => {
      const item = document.createElement("div");
      item.className = "ingredient-item";

      const isExcluded = state.excludedIngredients.has(name);

      const chip = document.createElement("button");
      const isActive = state.selectedIngredients.has(name);
      chip.className = "chip" + (isExcluded ? " excluded" : "");
      chip.textContent = `${emoji} ${name}`;
      chip.classList.toggle("active", isActive);
      if (!isActive && !isExcluded) {
        chip.style.borderColor = INGREDIENT_COLORS[name];
      }
      chip.addEventListener("click", () => {
        if (state.excludedIngredients.has(name)) {
          state.excludedIngredients.delete(name);
        }
        if (state.selectedIngredients.has(name)) {
          state.selectedIngredients.delete(name);
        } else {
          state.selectedIngredients.add(name);
        }
        renderIngredientCategories();
        renderResults();
      });
      item.appendChild(chip);

      if (canExclude) {
        const excludeBtn = document.createElement("button");
        excludeBtn.className = "exclude-btn" + (isExcluded ? " active" : "");
        excludeBtn.textContent = "🚫";
        excludeBtn.title = `${name}を除外`;
        excludeBtn.addEventListener("click", () => {
          if (state.excludedIngredients.has(name)) {
            state.excludedIngredients.delete(name);
          } else {
            state.excludedIngredients.add(name);
            state.selectedIngredients.delete(name);
          }
          renderIngredientCategories();
          renderResults();
        });
        item.appendChild(excludeBtn);
      }

      row.appendChild(item);
    });

    wrap.appendChild(row);
    container.appendChild(wrap);
  });
}

function matchesFilters(recipe) {
  if (state.nameQuery && !recipe.name.includes(state.nameQuery)) {
    return false;
  }
  if (state.selectedDishType && recipe.dishType !== state.selectedDishType) {
    return false;
  }
  if (state.selectedMethods.size > 0) {
    const hasMethod = recipe.cookingMethods.some((m) => state.selectedMethods.has(m));
    if (!hasMethod) return false;
  }
  if (state.excludedIngredients.size > 0) {
    const hasExcluded = recipe.ingredients.some((i) => state.excludedIngredients.has(i));
    if (hasExcluded) return false;
  }
  if (state.selectedIngredients.size > 0) {
    if (state.ingredientMatchMode === "all") {
      const hasAll = [...state.selectedIngredients].every((sel) => recipe.ingredients.includes(sel));
      if (!hasAll) return false;
    } else {
      const hasAny = recipe.ingredients.some((i) => state.selectedIngredients.has(i));
      if (!hasAny) return false;
    }
  }
  return true;
}

function matchScore(recipe) {
  if (state.selectedIngredients.size === 0) return 0;
  return recipe.ingredients.filter((i) => state.selectedIngredients.has(i)).length;
}

function renderResults() {
  const grid = document.getElementById("recipeGrid");
  const countEl = document.getElementById("resultCount");
  grid.innerHTML = "";

  let results = state.recipes.filter(matchesFilters);
  if (state.selectedIngredients.size > 0) {
    results = results.sort((a, b) => matchScore(b) - matchScore(a));
  }

  countEl.textContent = `${results.length}件`;

  if (results.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "条件に合うレシピが見つかりませんでした。条件を減らしてみてください。";
    grid.appendChild(empty);
    return;
  }

  results.forEach((recipe) => {
    grid.appendChild(buildRecipeCard(recipe));
  });
}

function buildRecipeCard(recipe) {
  const card = document.createElement("div");
  card.className = "recipe-card";
  card.addEventListener("click", () => openDetail(recipe.id));

  const top = document.createElement("div");
  top.className = "card-top";
  top.innerHTML = `<span class="recipe-emoji">${recipe.emoji}</span><span class="recipe-name">${recipe.name}</span>`;
  card.appendChild(top);

  const meta = document.createElement("div");
  meta.className = "recipe-meta";
  recipe.ingredients.forEach((ing) => {
    const tag = document.createElement("span");
    tag.className = "tag" + (state.selectedIngredients.has(ing) ? " match" : "");
    tag.textContent = ing;
    tag.style.background = INGREDIENT_COLORS[ing] || "";
    tag.style.borderColor = INGREDIENT_COLORS[ing] || "";
    tag.style.color = "#1c1b1a";
    meta.appendChild(tag);
  });
  card.appendChild(meta);

  const timeEl = document.createElement("div");
  timeEl.className = "recipe-time";
  timeEl.innerHTML = `<span>${recipe.dishType}</span>${methodBadgesHtml(recipe.cookingMethods)}<span>約${recipe.time}分</span>`;
  card.appendChild(timeEl);

  return card;
}

function methodBadgesHtml(methods) {
  return methods
    .map((m) => `<span class="method-badge" style="background:${METHOD_COLORS[m] || "#888"}">${m}</span>`)
    .join("");
}

function getRecipeById(id) {
  return state.recipes.find((r) => r.id === id);
}

function openDetail(recipeId) {
  const recipe = getRecipeById(recipeId);
  if (!recipe) return;
  state.currentDetailRecipeId = recipeId;

  const alreadySaved = isSavedRecently(recipeId);

  const content = document.getElementById("detailContent");
  content.innerHTML = `
    <h2 class="detail-title">${recipe.emoji} ${recipe.name}</h2>
    <div class="detail-sub"><span>${recipe.dishType}</span>${methodBadgesHtml(recipe.cookingMethods)}<span>約${recipe.time}分</span></div>

    <button id="saveHistoryBtn" class="save-btn${alreadySaved ? " saved" : ""}">
      ${alreadySaved ? "✓ 保存済み" : "📌 保存する"}
    </button>

    <div class="detail-section">
      <h3>使用材料</h3>
      <ul class="ingredient-list">
        ${recipe.detailedIngredients
          .map((i) => {
            const color = colorForName(i.name);
            return `<li><span style="color:${color};font-weight:700">${escapeHtml(i.name)}</span><span class="amount">${i.amount}</span></li>`;
          })
          .join("")}
      </ul>
    </div>
    <div class="detail-section">
      <h3>作り方</h3>
      <ol class="step-list">
        ${recipe.steps.map((s) => `<li>${highlightStep(s, recipe.detailedIngredients)}</li>`).join("")}
      </ol>
    </div>
  `;

  document.getElementById("saveHistoryBtn").addEventListener("click", () => {
    addToHistory(recipeId);
    openDetail(recipeId);
  });

  document.getElementById("detailOverlay").classList.remove("hidden");
}

function closeDetail() {
  document.getElementById("detailOverlay").classList.add("hidden");
  state.currentDetailRecipeId = null;
}

function clearFilters() {
  state.nameQuery = "";
  document.getElementById("nameSearchInput").value = "";
  state.selectedDishType = null;
  state.selectedMethods.clear();
  state.selectedIngredients.clear();
  state.excludedIngredients.clear();
  renderDishTypeChips();
  renderCookingMethodChips();
  renderIngredientCategories();
  renderResults();
}

// ---- 保存履歴 (localStorage) ----

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function persistHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history));
}

function isSavedRecently(recipeId) {
  if (state.history.length === 0) return false;
  return state.history[0].recipeId === recipeId;
}

function addToHistory(recipeId) {
  const entry = {
    entryId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    recipeId,
    savedAt: new Date().toISOString()
  };
  state.history.unshift(entry);
  persistHistory();
  updateHistoryBadge();
}

function removeFromHistory(entryId) {
  state.history = state.history.filter((h) => h.entryId !== entryId);
  persistHistory();
  updateHistoryBadge();
  renderHistoryView();
}

function updateHistoryBadge() {
  const badge = document.getElementById("historyCount");
  badge.textContent = state.history.length > 0 ? ` (${state.history.length})` : "";
}

function formatSavedAt(isoString) {
  const d = new Date(isoString);
  return d.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderHistoryView() {
  const list = document.getElementById("historyList");
  const hint = document.getElementById("historyEmptyHint");
  list.innerHTML = "";

  hint.textContent = state.history.length > 0 ? `${state.history.length}件` : "";

  if (state.history.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "まだ保存したレシピがありません。レシピの詳細画面で「保存する」を押すとここに残ります。";
    list.appendChild(empty);
    return;
  }

  state.history.forEach((entry) => {
    const recipe = getRecipeById(entry.recipeId);
    if (!recipe) return;

    const card = buildRecipeCard(recipe);

    const savedMeta = document.createElement("div");
    savedMeta.className = "saved-meta";
    savedMeta.innerHTML = `<span>保存日時: ${formatSavedAt(entry.savedAt)}</span>`;

    const removeBtn = document.createElement("button");
    removeBtn.className = "remove-history-btn";
    removeBtn.textContent = "削除";
    removeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeFromHistory(entry.entryId);
    });
    savedMeta.appendChild(removeBtn);

    card.appendChild(savedMeta);
    list.appendChild(card);
  });
}

init();
