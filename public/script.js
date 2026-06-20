const API_URL = window.location.origin;
const STORAGE_KEY = 'offline_content_cache';

const searchInput = document.getElementById('searchInput');
const searchBtn = document.getElementById('searchBtn');
const searchStatus = document.getElementById('searchStatus');
const resultsSection = document.getElementById('resultsSection');
const resultsList = document.getElementById('resultsList');
const downloadStatus = document.getElementById('downloadStatus');
const progressSection = document.getElementById('progressSection');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const savedList = document.getElementById('savedList');
const viewerSection = document.getElementById('viewerSection');
const contentViewer = document.getElementById('contentViewer');
const closeViewerBtn = document.getElementById('closeViewerBtn');
const errorToast = document.getElementById('errorToast');
const errorMessage = document.getElementById('errorMessage');
const closeErrorBtn = document.getElementById('closeErrorBtn');

let currentDownloading = false;

function formatSize(bytes) {
  if (bytes === 0) return '0 байт';
  const k = 1024;
  const sizes = ['байт', 'КБ', 'МБ', 'ГБ'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function showStatus(element, message, type = 'info') {
  element.textContent = message;
  element.className = `status-message ${type}`;
  element.style.display = 'block';
}

function hideStatus(element) {
  element.style.display = 'none';
}

function showError(message) {
  errorMessage.textContent = message;
  errorToast.style.display = 'flex';
  setTimeout(() => {
    errorToast.style.display = 'none';
  }, 5000);
}

function saveToStorage(url, content, size) {
  try {
    const cache = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    cache[url] = {
      content: content,
      size: size,
      timestamp: Date.now(),
      url: url
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    renderSavedContent();
    return true;
  } catch (e) {
    if (e.name === 'QuotaExceededError') {
      showError('Превышен лимит хранилища. Удалите старый контент.');
    } else {
      showError(`Ошибка сохранения: ${e.message}`);
    }
    return false;
  }
}

function getSavedContent() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function deleteSavedContent(url) {
  try {
    const cache = getSavedContent();
    delete cache[url];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    renderSavedContent();
    showStatus(searchStatus, 'Контент удалён', 'success');
  } catch (e) {
    showError(`Ошибка удаления: ${e.message}`);
  }
}

function renderResults(urls, keyword) {
  resultsList.innerHTML = '';
  
  if (urls.length === 0) {
    showStatus(searchStatus, `По запросу "${keyword}" ничего не найдено`, 'error');
    resultsSection.style.display = 'none';
    return;
  }

  showStatus(searchStatus, `Найдено ${urls.length} URL по запросу "${keyword}"`, 'success');
  resultsSection.style.display = 'block';

  urls.forEach((item, index) => {
    const div = document.createElement('div');
    div.className = 'result-item';
    
    const urlInfo = document.createElement('div');
    urlInfo.className = 'url-info';
    urlInfo.innerHTML = `
      <div class="url-name">${item.name}</div>
      <div class="url-full">${item.url}</div>
    `;

    const sizeSpan = document.createElement('span');
    sizeSpan.className = 'url-size';
    sizeSpan.textContent = 'проверка...';
    urlInfo.appendChild(sizeSpan);

    const btn = document.createElement('button');
    btn.className = 'download-btn';
    btn.textContent = 'Скачать';
    btn.dataset.url = item.url;
    btn.dataset.index = index;

    fetch(`${API_URL}/api/size?url=${encodeURIComponent(item.url)}`)
      .then(res => res.json())
      .then(data => {
        if (data.exists && data.size > 0) {
          sizeSpan.textContent = formatSize(data.size);
        } else {
          sizeSpan.textContent = 'размер неизвестен';
        }
      })
      .catch(() => {
        sizeSpan.textContent = 'размер неизвестен';
      });

    btn.addEventListener('click', () => downloadContent(item.url, btn));
    
    div.appendChild(urlInfo);
    div.appendChild(btn);
    resultsList.appendChild(div);
  });
}

function renderSavedContent() {
  const cache = getSavedContent();
  const urls = Object.keys(cache);
  
  savedList.innerHTML = '';
  
  if (urls.length === 0) {
    savedList.innerHTML = '<p class="empty-message">Нет сохраненного контента</p>';
    return;
  }

  urls.forEach(url => {
    const data = cache[url];
    const div = document.createElement('div');
    div.className = 'saved-item';
    
    const info = document.createElement('div');
    info.className = 'saved-info';
    const date = new Date(data.timestamp);
    info.innerHTML = `
      <div class="saved-url">${url}</div>
      <div class="saved-meta">${formatSize(data.size)} • ${date.toLocaleString()}</div>
    `;
    
    const actions = document.createElement('div');
    actions.className = 'saved-actions';
    
    const viewBtn = document.createElement('button');
    viewBtn.className = 'view-btn';
    viewBtn.textContent = 'Просмотр';
    viewBtn.addEventListener('click', () => viewContent(url));
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-btn';
    deleteBtn.textContent = 'Удалить';
    deleteBtn.addEventListener('click', () => deleteSavedContent(url));
    
    actions.appendChild(viewBtn);
    actions.appendChild(deleteBtn);
    
    div.appendChild(info);
    div.appendChild(actions);
    savedList.appendChild(div);
  });
}

function viewContent(url) {
  const cache = getSavedContent();
  const data = cache[url];
  
  if (!data) {
    showError('Контент не найден в хранилище');
    return;
  }

  viewerSection.style.display = 'block';
  contentViewer.innerHTML = `<pre>${escapeHtml(data.content)}</pre>`;
  viewerSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function downloadContent(url, button) {
  if (currentDownloading) {
    showError('Уже идёт загрузка');
    return;
  }

  const cache = getSavedContent();
  if (cache[url]) {
    showError('Этот контент уже сохранён');
    return;
  }

  currentDownloading = true;
  button.disabled = true;
  button.textContent = 'Загрузка...';
  
  progressSection.style.display = 'block';
  progressFill.style.width = '0%';
  progressText.textContent = 'Начинаем загрузку...';

  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', `${API_URL}/api/download?url=${encodeURIComponent(url)}`, true);
    
    let loaded = 0;
    let total = 0;

    xhr.onprogress = (event) => {
      if (event.lengthComputable) {
        loaded = event.loaded;
        total = event.total;
        const percent = Math.round((loaded / total) * 100);
        progressFill.style.width = `${percent}%`;
        progressText.textContent = `${percent}% (${formatSize(loaded)} из ${formatSize(total)})`;
      } else {
        loaded = event.loaded;
        progressText.textContent = `Скачано: ${formatSize(loaded)}`;
        progressFill.style.width = '100%';
        progressFill.style.opacity = '0.5';
      }
    };

    xhr.onload = () => {
      if (xhr.status === 200) {
        try {
          const data = JSON.parse(xhr.responseText);
          
          if (data.error) {
            showError(data.error);
            showStatus(downloadStatus, data.error, 'error');
            return;
          }

          const saved = saveToStorage(url, data.content, data.size);
          
          if (saved) {
            showStatus(downloadStatus, `Контент сохранён (${formatSize(data.size)})`, 'success');
            progressFill.style.width = '100%';
            progressText.textContent = `Загрузка завершена (${formatSize(data.size)})`;
            
            setTimeout(() => {
              progressSection.style.display = 'none';
            }, 3000);
          }
        } catch (e) {
          showError(`Ошибка обработки ответа: ${e.message}`);
        }
      } else {
        try {
          const error = JSON.parse(xhr.responseText);
          showError(error.error || 'Ошибка загрузки');
          showStatus(downloadStatus, error.error || 'Ошибка загрузки', 'error');
        } catch {
          showError(`Ошибка HTTP ${xhr.status}`);
          showStatus(downloadStatus, `Ошибка HTTP ${xhr.status}`, 'error');
        }
      }
      
      currentDownloading = false;
      button.disabled = false;
      button.textContent = 'Скачать';
    };

    xhr.onerror = () => {
      showError('Ошибка сети. Проверьте подключение к серверу.');
      showStatus(downloadStatus, 'Ошибка сети', 'error');
      currentDownloading = false;
      button.disabled = false;
      button.textContent = 'Скачать';
      progressSection.style.display = 'none';
    };

    xhr.ontimeout = () => {
      showError('Превышено время ожидания ответа');
      showStatus(downloadStatus, 'Превышено время ожидания', 'error');
      currentDownloading = false;
      button.disabled = false;
      button.textContent = 'Скачать';
      progressSection.style.display = 'none';
    };

    xhr.timeout = 30000;
    xhr.send();

  } catch (error) {
    showError(`Ошибка: ${error.message}`);
    currentDownloading = false;
    button.disabled = false;
    button.textContent = 'Скачать';
    progressSection.style.display = 'none';
  }
}

async function performSearch() {
  const keyword = searchInput.value.trim();
  
  if (!keyword) {
    showError('Введите ключевое слово для поиска');
    return;
  }

  hideStatus(searchStatus);
  hideStatus(downloadStatus);
  resultsSection.style.display = 'none';
  
  searchBtn.disabled = true;
  searchBtn.textContent = 'Поиск...';

  try {
    const response = await fetch(`${API_URL}/api/search?q=${encodeURIComponent(keyword)}`);
    const data = await response.json();

    if (!response.ok) {
      showError(data.error || 'Ошибка поиска');
      showStatus(searchStatus, data.error || 'Ошибка поиска', 'error');
      return;
    }

    renderResults(data.urls, keyword);
    
  } catch (error) {
    showError(`Не удалось подключиться к серверу: ${error.message}`);
    showStatus(searchStatus, 'Ошибка соединения с сервером', 'error');
  } finally {
    searchBtn.disabled = false;
    searchBtn.textContent = 'Поиск';
  }
}

searchBtn.addEventListener('click', performSearch);
searchInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') performSearch();
});

closeViewerBtn.addEventListener('click', () => {
  viewerSection.style.display = 'none';
});

closeErrorBtn.addEventListener('click', () => {
  errorToast.style.display = 'none';
});

renderSavedContent();
console.log('Клиент готов');
console.log(`Сохранено записей: ${Object.keys(getSavedContent()).length}`);