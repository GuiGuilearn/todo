"use strict";

const STORAGE_KEY = "today-todo.tasks.v1";
const VALID_FILTERS = new Set(["all", "active", "completed"]);
const SAVE_ERROR_MESSAGE = "任务暂时无法保存，刷新后可能丢失";

const taskForm = document.querySelector("#task-form");
const taskInput = document.querySelector("#task-input");
const formMessage = document.querySelector("#form-message");
const storageMessage = document.querySelector("#storage-message");
const filterControls = document.querySelector(".filters");
const filterButtons = document.querySelectorAll("[data-filter]");
const taskList = document.querySelector("#task-list");
const taskSummary = document.querySelector("#task-summary");

let tasks = loadTasks();
let currentFilter = "all";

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
      .map((task) => ({ ...task, text: task.text.trim() }));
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

function createTaskElement(task) {
  const listItem = document.createElement("li");
  listItem.className = "task-item";
  listItem.dataset.taskId = task.id;

  if (task.completed) {
    listItem.classList.add("is-completed");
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

  const taskText = document.createElement("span");
  taskText.className = "task-text";
  taskText.textContent = task.text;

  const deleteButton = document.createElement("button");
  deleteButton.className = "delete-button";
  deleteButton.type = "button";
  deleteButton.dataset.action = "delete";
  deleteButton.textContent = "删除";
  deleteButton.setAttribute("aria-label", `删除任务“${task.text}”`);

  listItem.append(checkbox, taskText, deleteButton);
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

function showValidationError(message) {
  formMessage.textContent = message;
  taskInput.setAttribute("aria-invalid", "true");
}

function clearValidationError() {
  formMessage.textContent = "";
  taskInput.removeAttribute("aria-invalid");
}

function addTask(text) {
  const trimmedText = text.trim();

  if (trimmedText.length === 0) {
    showValidationError("请输入任务内容");
    taskInput.focus();
    return;
  }

  tasks.unshift({
    id: createTaskId(),
    text: trimmedText,
    completed: false,
    createdAt: Date.now(),
  });

  saveTasks();
  clearValidationError();
  taskInput.value = "";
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

taskForm.addEventListener("submit", (event) => {
  event.preventDefault();
  addTask(taskInput.value);
});

taskInput.addEventListener("input", () => {
  if (taskInput.value.trim().length > 0) {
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

render();
