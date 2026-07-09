"use strict";

const STORAGE_KEY = "today-todo.tasks.v1";
const VALID_FILTERS = new Set(["all", "active", "completed"]);
const SAVE_ERROR_MESSAGE = "任务暂时无法保存，刷新后可能丢失";
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const dueDateInput = document.querySelector("#due-date-input");
const formMessage = document.querySelector("#form-message");
const storageMessage = document.querySelector("#storage-message");
const filterControls = document.querySelector(".filters");
const filterButtons = document.querySelectorAll("[data-filter]");
const taskList = document.querySelector("#task-list");
const taskSummary = document.querySelector("#task-summary");
const companion = document.querySelector(".companion");
const companionRabbit = document.querySelector("#companion-rabbit");
const companionMessage = document.querySelector("#companion-message");
const rabbitPupils = document.querySelectorAll(".rabbit-pupil");
const reducedMotionQuery = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
);
const finePointerQuery = window.matchMedia("(pointer: fine)");

let tasks = loadTasks();
let currentFilter = "all";
let latestPointerPosition = null;
let pupilAnimationFrame = null;
let earResetTimer = null;
let messageResetTimer = null;

function isValidTask(task) {
  return (
    task !== null &&
    typeof task === "object" &&
    typeof task.id === "string" &&
    task.id.length > 0 &&
    typeof task.text === "string" &&
    task.text.trim().length > 0 &&
    typeof task.completed === "boolean" &&
    typeof task.createdAt === "number" &&
    Number.isFinite(task.createdAt)
  );
}

function isValidDateString(value) {
  if (typeof value !== "string" || !DATE_PATTERN.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = createLocalDate(year, month, day);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

function createLocalDate(year, month, day) {
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function normalizeDueDate(value) {
  return isValidDateString(value) ? value : null;
}

function loadTasks() {
  try {
    const storedTasks = localStorage.getItem(STORAGE_KEY);

    if (storedTasks === null) {
      return [];
    }

    const parsedTasks = JSON.parse(storedTasks);

    if (!Array.isArray(parsedTasks)) {
      return [];
    }

    return parsedTasks
      .filter(isValidTask)
      .map((task) => ({
        ...task,
        text: task.text.trim(),
        dueDate: normalizeDueDate(task.dueDate),
      }));
  } catch {
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    storageMessage.textContent = "";
    return true;
  } catch {
    storageMessage.textContent = SAVE_ERROR_MESSAGE;
    return false;
  }
}

function createTaskId() {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getVisibleTasks() {
  if (currentFilter === "active") {
    return tasks.filter((task) => !task.completed);
  }

  if (currentFilter === "completed") {
    return tasks.filter((task) => task.completed);
  }

  return tasks;
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isTaskOverdue(task) {
  return (
    !task.completed &&
    task.dueDate !== null &&
    task.dueDate < getLocalDateString()
  );
}

function formatDueDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(createLocalDate(year, month, day));
}

function createTaskElement(task) {
  const listItem = document.createElement("li");
  listItem.className = "task-item";
  listItem.dataset.taskId = task.id;

  if (task.completed) {
    listItem.classList.add("is-completed");
  }

  const isOverdue = isTaskOverdue(task);

  if (isOverdue) {
    listItem.classList.add("is-overdue");
  }

  const checkbox = document.createElement("input");
  checkbox.className = "task-checkbox";
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.dataset.action = "toggle";
  checkbox.setAttribute(
    "aria-label",
    task.completed
      ? `将“${task.text}”恢复为未完成`
      : `将“${task.text}”标记为已完成`,
  );

  const taskContent = document.createElement("div");
  taskContent.className = "task-content";

  const taskText = document.createElement("span");
  taskText.className = "task-text";
  taskText.textContent = task.text;
  taskContent.append(taskText);

  if (task.dueDate !== null) {
    const deadline = document.createElement("time");
    deadline.className = "task-deadline";
    deadline.dateTime = task.dueDate;
    deadline.textContent = isOverdue
      ? `已逾期 · 截止：${formatDueDate(task.dueDate)}`
      : `截止：${formatDueDate(task.dueDate)}`;
    taskContent.append(deadline);
  }

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.textContent = "删除";
  deleteButton.setAttribute("aria-label", `删除任务“${task.text}”`);

  listItem.append(checkbox, taskContent, deleteButton);
  return listItem;
}

function render() {
  const visibleTasks = getVisibleTasks();
  const fragment = document.createDocumentFragment();

  if (visibleTasks.length === 0) {
    const emptyState = document.createElement("li");
    emptyState.className = "empty-state";
    emptyState.textContent =
      tasks.length === 0 ? "还没有任务，先添加一件要做的事吧。" : "当前没有符合条件的任务。";
    fragment.append(emptyState);
  } else {
    visibleTasks.forEach((task) => {
      fragment.append(createTaskElement(task));
    });
  }

  taskList.replaceChildren(fragment);

  filterButtons.forEach((button) => {
    const isActive = button.dataset.filter === currentFilter;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
  });

  const activeCount = tasks.filter((task) => !task.completed).length;
  taskSummary.textContent = `共 ${tasks.length} 项，${activeCount} 项未完成`;
}

function showValidationError(message, input) {
  clearValidationError();
  formMessage.textContent = message;
  input.setAttribute("aria-invalid", "true");
  input.focus();
}

function clearValidationError() {
  formMessage.textContent = "";
  taskInput.removeAttribute("aria-invalid");
  dueDateInput.removeAttribute("aria-invalid");
}

function addTask(text, dueDate) {
  const trimmedText = text.trim();

  if (trimmedText.length === 0) {
    showValidationError("请输入任务内容", taskInput);
    return;
  }

  if (dueDate !== "" && !isValidDateString(dueDate)) {
    showValidationError("请选择有效的截止日期", dueDateInput);
    return;
  }

  tasks.unshift({
    id: createTaskId(),
    text: trimmedText,
    completed: false,
    createdAt: Date.now(),
    dueDate: dueDate === "" ? null : dueDate,
  });

  saveTasks();
  clearValidationError();
  taskInput.value = "";
  dueDateInput.value = "";
  render();
  taskInput.focus();
}

function toggleTask(taskId, completed) {
  const task = tasks.find((item) => item.id === taskId);

  if (!task) {
    return;
  }

  task.completed = completed;
  saveTasks();
  render();
}

function deleteTask(taskId) {
  const remainingTasks = tasks.filter((task) => task.id !== taskId);

  if (remainingTasks.length === tasks.length) {
    return;
  }

  tasks = remainingTasks;
  saveTasks();
  render();
}

function resetPupils() {
  latestPointerPosition = null;

  rabbitPupils.forEach((pupil) => {
    pupil.style.setProperty("--pupil-x", "0px");
    pupil.style.setProperty("--pupil-y", "0px");
  });
}

function updatePupils() {
  pupilAnimationFrame = null;

  if (
    latestPointerPosition === null ||
    reducedMotionQuery.matches ||
    !finePointerQuery.matches
  ) {
    resetPupils();
    return;
  }

  const rabbitBounds = companionRabbit.getBoundingClientRect();
  const eyeCenterX = rabbitBounds.left + rabbitBounds.width / 2;
  const eyeCenterY = rabbitBounds.top + rabbitBounds.height * 0.49;
  const dx = latestPointerPosition.x - eyeCenterX;
  const dy = latestPointerPosition.y - eyeCenterY;
  const distance = Math.hypot(dx, dy);
  const strength = Math.min(distance / 120, 1);
  const maxOffset = 3.5;
  const scale = distance === 0 ? 0 : (maxOffset * strength) / distance;
  const pupilX = dx * scale;
  const pupilY = dy * scale;

  rabbitPupils.forEach((pupil) => {
    pupil.style.setProperty("--pupil-x", `${pupilX.toFixed(2)}px`);
    pupil.style.setProperty("--pupil-y", `${pupilY.toFixed(2)}px`);
  });
}

function schedulePupilUpdate(event) {
  if (
    reducedMotionQuery.matches ||
    !finePointerQuery.matches ||
    event.pointerType === "touch"
  ) {
    return;
  }

  latestPointerPosition = { x: event.clientX, y: event.clientY };

  if (pupilAnimationFrame === null) {
    pupilAnimationFrame = requestAnimationFrame(updatePupils);
  }
}

function handlePointerExit(event) {
  if (event.relatedTarget === null) {
    resetPupils();
  }
}

function showAlertEars() {
  companionRabbit.classList.add("is-alert");
  clearTimeout(earResetTimer);
  earResetTimer = setTimeout(() => {
    companionRabbit.classList.remove("is-alert");
    earResetTimer = null;
  }, 600);
}

function getCompanionMessage(allTasks) {
  if (allTasks.length === 0) {
    return "先写下一件小事吧 🥕";
  }

  const activeCount = allTasks.filter((task) => !task.completed).length;
  return activeCount === 0
    ? "今天的任务都完成啦！"
    : `还有 ${activeCount} 件，一件一件来`;
}

function restartRabbitHop() {
  companionRabbit.classList.remove("is-hopping");
  void companionRabbit.offsetWidth;
  companionRabbit.classList.add("is-hopping");
}

function interactWithRabbit() {
  showAlertEars();
  companionMessage.textContent = getCompanionMessage(tasks);
  companion.classList.add("is-speaking");
  restartRabbitHop();

  clearTimeout(messageResetTimer);
  messageResetTimer = setTimeout(() => {
    companion.classList.remove("is-speaking");
    companionMessage.textContent = "";
    messageResetTimer = null;
  }, 2200);
}

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addTask(taskInput.value, dueDateInput.value);
});

taskInput.addEventListener("input", () => {
  if (
    formMessage.textContent === "请输入任务内容" &&
    taskInput.value.trim().length > 0
  ) {
    clearValidationError();
  }
});

dueDateInput.addEventListener("input", () => {
  if (
    formMessage.textContent === "请选择有效的截止日期" &&
    (dueDateInput.value === "" || isValidDateString(dueDateInput.value))
  ) {
    clearValidationError();
  }
});

filterControls.addEventListener("click", (event) => {
  const filterButton = event.target.closest("[data-filter]");

  if (!filterButton || !filterControls.contains(filterButton)) {
    return;
  }

  const selectedFilter = filterButton.dataset.filter;

  if (!VALID_FILTERS.has(selectedFilter)) {
    return;
  }

  currentFilter = selectedFilter;
  render();
});

taskList.addEventListener("change", (event) => {
  const checkbox = event.target.closest('[data-action="toggle"]');

  if (!checkbox || !taskList.contains(checkbox)) {
    return;
  }

  const taskItem = checkbox.closest("[data-task-id]");

  if (taskItem) {
    toggleTask(taskItem.dataset.taskId, checkbox.checked);
  }
});

taskList.addEventListener("click", (event) => {
  const deleteButton = event.target.closest('[data-action="delete"]');

  if (!deleteButton || !taskList.contains(deleteButton)) {
    return;
  }

  const taskItem = deleteButton.closest("[data-task-id]");

  if (taskItem) {
    deleteTask(taskItem.dataset.taskId);
  }
});

document.addEventListener("pointermove", schedulePupilUpdate);
document.addEventListener("pointerdown", showAlertEars);
document.documentElement.addEventListener("pointerleave", resetPupils);
window.addEventListener("mouseout", handlePointerExit);
window.addEventListener("blur", resetPupils);

companionRabbit.addEventListener("click", interactWithRabbit);
companionRabbit.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }

  event.preventDefault();
  interactWithRabbit();
});
companionRabbit.addEventListener("animationend", () => {
  companionRabbit.classList.remove("is-hopping");
});

reducedMotionQuery.addEventListener("change", () => {
  if (reducedMotionQuery.matches) {
    if (pupilAnimationFrame !== null) {
      cancelAnimationFrame(pupilAnimationFrame);
      pupilAnimationFrame = null;
    }

    resetPupils();
  }
});

render();
