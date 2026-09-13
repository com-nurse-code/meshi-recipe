const DISH_TYPES = ["丼もの", "主菜", "副菜"];
const COOKING_METHODS = [
  { name: "レンジ", emoji: "⚡" },
  { name: "焼く", emoji: "🔥" },
  { name: "ゆでる", emoji: "💧" },
  { name: "炒める", emoji: "🍳" },
  { name: "炊飯器", emoji: "🍚" }
];
const HISTORY_KEY = "otokomeshi_history";

const state = {
  ingredients: {},
  recipes: [],
  selectedDishType: null,
  selectedMethods: new Set(),
  selectedIngredients: new Set(),
  ingredientMatchMode: "any", // "any" = 含む(いずれか) / "all" = 完全一致(すべて)
  history: [],
  currentDetailRecipeId: null
};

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
    chip.className = "chip";
    chip.textContent = `${emoji} ${name}`;
    chip.classList.toggle("active", state.selectedMethods.has(name));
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

    items.forEach(({ name, emoji }) => {
      const chip = document.createElement("button");
      chip.className = "chip";
      chip.textContent = `${emoji} ${name}`;
      chip.classList.toggle("active", state.selectedIngredients.has(name));
      chip.addEventListener("click", () => {
        if (state.selectedIngredients.has(name)) {
          state.selectedIngredients.delete(name);
        } else {
          state.selectedIngredients.add(name);
        }
        renderIngredientCategories();
        renderResults();
      });
      row.appendChild(chip);
    });

    wrap.appendChild(row);
    container.appendChild(wrap);
  });
}

function matchesFilters(recipe) {
  if (state.selectedDishType && recipe.dishType !== state.selectedDishType) {
    return false;
  }
  if (state.selectedMethods.size > 0) {
    const hasMethod = recipe.cookingMethods.some((m) => state.selectedMethods.has(m));
    if (!hasMethod) return false;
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
    meta.appendChild(tag);
  });
  card.appendChild(meta);

  const timeEl = document.createElement("div");
  timeEl.className = "recipe-time";
  timeEl.textContent = `${recipe.dishType} ・ ${recipe.cookingMethods.join("/")} ・ 約${recipe.time}分`;
  card.appendChild(timeEl);

  return card;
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
    <div class="detail-sub">${recipe.dishType} ・ ${recipe.cookingMethods.join("/")} ・ 約${recipe.time}分</div>

    <button id="saveHistoryBtn" class="save-btn${alreadySaved ? " saved" : ""}">
      ${alreadySaved ? "✓ 保存済み" : "📌 保存する"}
    </button>

    <div class="detail-section">
      <h3>使用材料</h3>
      <ul class="ingredient-list">
        ${recipe.detailedIngredients.map((i) => `<li><span>${i.name}</span><span class="amount">${i.amount}</span></li>`).join("")}
      </ul>
    </div>
    <div class="detail-section">
      <h3>作り方</h3>
      <ol class="step-list">
        ${recipe.steps.map((s) => `<li>${s}</li>`).join("")}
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
  state.selectedDishType = null;
  state.selectedMethods.clear();
  state.selectedIngredients.clear();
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
