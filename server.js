const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

let urlDatabase = {};
try {
  const data = fs.readFileSync(path.join(__dirname, 'urls.json'), 'utf8');
  urlDatabase = JSON.parse(data);
  console.log('Database loaded');
} catch (err) {
  console.error('Error loading urls.json:', err.message);
  urlDatabase = {};
}

app.get('/api/search', (req, res) => {
  const keyword = req.query.q?.toLowerCase().trim();
  
  if (!keyword) {
    return res.status(400).json({ 
      error: 'Введите ключевое слово для поиска' 
    });
  }

  const urls = urlDatabase[keyword] || [];
  
  if (urls.length === 0) {
    return res.status(404).json({ 
      error: `По запросу "${keyword}" ничего не найдено` 
    });
  }

  res.json({ 
    keyword, 
    urls: urls.map(url => ({
      url,
      name: url.split('/').pop() || url
    }))
  });
});

app.get('/api/download', async (req, res) => {
  const targetUrl = req.query.url;
  
  if (!targetUrl) {
    return res.status(400).json({ error: 'URL не указан' });
  }

  try {
    const response = await axios({
      method: 'GET',
      url: targetUrl,
      responseType: 'text',
      timeout: 30000,
      maxContentLength: 10 * 1024 * 1024
    });

    res.json({
      url: targetUrl,
      content: response.data,
      size: response.data.length,
      contentType: response.headers['content-type'] || 'text/plain'
    });

  } catch (error) {
    console.error('Download error:', error.message);
    
    let statusCode = 500;
    let errorMessage = 'Ошибка при скачивании контента';
    
    if (error.response) {
      statusCode = error.response.status;
      errorMessage = `Сервер вернул ошибку ${statusCode}`;
    } else if (error.code === 'ECONNABORTED') {
      errorMessage = 'Превышено время ожидания ответа';
    } else if (error.code === 'ENOTFOUND') {
      errorMessage = 'Не удалось найти указанный URL';
    }

    res.status(statusCode).json({ 
      error: errorMessage,
      details: error.message 
    });
  }
});

app.get('/api/size', async (req, res) => {
  const targetUrl = req.query.url;
  
  if (!targetUrl) {
    return res.status(400).json({ error: 'URL не указан' });
  }

  try {
    const response = await axios({
      method: 'HEAD',
      url: targetUrl,
      timeout: 10000
    });

    const size = parseInt(response.headers['content-length']) || 0;
    res.json({ 
      url: targetUrl, 
      size,
      exists: true
    });
  } catch (error) {
    res.json({ 
      url: targetUrl, 
      size: 0,
      exists: false,
      error: error.message 
    });
  }
});

app.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
  console.log(`Доступно ключевых слов: ${Object.keys(urlDatabase).length}`);
});