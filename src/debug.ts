import axios from 'axios';
import * as cheerio from 'cheerio';

// 调试函数：查看网页实际结构
async function debugPageStructure(): Promise<void> {
  try {
    console.log('=== 网页结构调试 ===');
    
    const url = 'http://nossl.fmstream.org/index.php?style=Disco-Funk&o=top';
    console.log('请求URL:', url);
    
    const response = await axios.get(url, {
      timeout: 10000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      }
    });

    console.log('HTTP状态码:', response.status);
    console.log('响应头Content-Type:', response.headers['content-type']);
    
    const html = response.data;
    console.log('HTML长度:', html.length);
    
    // 保存原始HTML到文件用于分析
    const fs = require('fs');
    fs.writeFileSync('debug.html', html);
    console.log('HTML已保存到 debug.html 文件');
    
    const $ = cheerio.load(html);
    
    // 检查各种可能的选择器
    console.log('\n=== 选择器测试 ===');
    console.log('stnblock 数量:', $('.stnblock').length);
    console.log('.stnblock 数量:', $('.stnblock').length);
    console.log('div.stnblock 数量:', $('div.stnblock').length);
    
    // 查找所有h3元素
    const h3Elements = $('h3');
    console.log('所有h3元素数量:', h3Elements.length);
    
    // 查找包含"stn"的class
    const stnElements = $('[class*="stn"]');
    console.log('包含"stn"的class元素数量:', stnElements.length);
    
    // 查找其他可能的容器
    console.log('所有div数量:', $('div').length);
    console.log('包含"info"的class:', $('[class*="info"]').length);
    console.log('包含"sq"的class:', $('[class*="sq"]').length);
    
    // 尝试找到列表结构
    console.log('\n=== 查找可能的列表结构 ===');
    $('*').each((i, element) => {
      const className = $(element).attr('class');
      if (className && (className.includes('stn') || className.includes('block') || className.includes('item'))) {
        console.log(`找到可能元素 ${i}: <${(element as any).tagName} class="${className}">`);
        console.log('内容预览:', $(element).text().substring(0, 100));
      }
    });

  } catch (error) {
    console.error('调试失败:', error);
  }
}

// 运行调试
debugPageStructure();