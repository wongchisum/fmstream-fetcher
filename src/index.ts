import axios from 'axios';
import * as cheerio from 'cheerio';
import * as fs from 'fs';
import * as path from 'path';


// 定义数据类型
interface StreamSource {
  format: string;      // 格式（如 mp3, aac, vor等）
  bitrate: string;     // 比特率（如 128, 320）
  sampleRate: string;  // 采样率（如 44）
  url: string;        // 播放源URL
}

interface Channel {
  name: string;        // 频道名称
  country: string;     // 国家代码
  description: string; // 频道描述
  website?: string;    // 网站URL
  location?: string;   // 位置信息
  style: string;       // 音乐风格
  streams: StreamSource[]; // 播放源列表
}

// 音乐风格配置
const STYLES = [
  "Disco-Funk",
  "DJ", 
  "Jazz",
  "Disco-Funk",  // 重复项会被去重
  "J-Pop",
  "Instrumental",
  "Classic-Hip-Hop"
];

// 基础URL配置
const BASE_CONFIG = {
  baseUrl: 'http://nossl.fmstream.org/index.php',
  outputFile: path.join(__dirname, '../data/all-stations.json')
};

// 解析JavaScript中的data变量
function parseStreamData(dataString: string): any[][] {
  try {
    // 使用正则表达式提取JavaScript数组
    const dataMatch = dataString.match(/var\s+data\s*=\s*(\[.*?\]);/s);
    if (!dataMatch) {
      console.warn('未找到data变量');
      return [];
    }

    // 使用eval来解析JavaScript数组（谨慎使用，仅用于已知的格式）
    const dataArray = eval(`(${dataMatch[1]})`);
    return dataArray;
  } catch (error) {
    console.error('解析播放源数据失败:', error);
    return [];
  }
}

// 提取频道基本信息
function extractChannelInfo($: cheerio.CheerioAPI, style: string): Channel[] {
  const channels: Channel[] = [];

  $('.stnblock').each((index, element) => {
    const channelElement = $(element);

    // 提取频道名称
    const nameElement = channelElement.find('h3.stn').first();
    const name = nameElement.text().trim();

    if (!name) return; // 跳过没有名称的频道

    // 提取国家代码（频道名称后面的文本）
    const countryText = nameElement.next().text().trim();
    // 简单提取所有emoji符号作为国家代码
    const countryEmojis = countryText.match(/[\u{1F1E6}-\u{1F1FF}]/gu) || [];
    const country = countryEmojis.join(' ');

    // 提取详细信息
    const infoElement = channelElement.find('div.stninfo');
    const description = infoElement.find('.desc, .slo, .bra').text().trim();
    
    // 提取网站URL
    const websiteElement = infoElement.find('a.hp');
    const website = websiteElement.attr('href') || '';
    
    // 提取位置信息
    const locationElement = infoElement.find('.loc');
    const location = locationElement.text().trim();

    // 提取风格信息
    const styles: string[] = [];
    infoElement.find('.sty').each((i, styleElement) => {
      styles.push($(styleElement).text().trim());
    });

    channels.push({
      name,
      country,
      description,
      website,
      location,
      style, // 添加风格字段
      streams: [] // 播放源稍后填充
    });
  });

  return channels;
}

// 提取播放源信息
function extractStreamSources(streamData: any[][], channelIds: string[]): Map<string, StreamSource[]> {
  const streamMap = new Map<string, StreamSource[]>();

  // 解析每个频道的播放源数据
  streamData.forEach((channelStreams, index) => {
    const stationId = channelIds[index];
    if (!stationId) return;

    const streams: StreamSource[] = [];

    channelStreams.forEach((streamArray: any[]) => {
      if (!Array.isArray(streamArray) || streamArray.length < 3) return;

      const [url, format, bitrate, sampleRate] = streamArray;
      
      // 应用过滤规则：如果格式为"web"，则跳过
      if (format && format.toString().toLowerCase() === 'web') {
        return; // 跳过这个播放源
      }

      // 格式化类型映射
      let formatDisplay = format?.toString() || '';
      if (formatDisplay === '2') formatDisplay = 'aac';
      if (formatDisplay === '1') formatDisplay = 'mp3';
      if (formatDisplay === '3') formatDisplay = 'ogg';

      if (url && formatDisplay && bitrate) {
        streams.push({
          format: formatDisplay,
          bitrate: bitrate.toString(),
          sampleRate: sampleRate ? sampleRate.toString() : '44',
          url: url.toString()
        });
      }
    });

    if (streams.length > 0) {
      streamMap.set(stationId, streams);
    }
  });

  return streamMap;
}

// 提取频道ID
function extractChannelIds($: cheerio.CheerioAPI): string[] {
  const ids: string[] = [];

  $('.stnblock').each((index, element) => {
    const favButton = $(element).find('.fvb');
    const onclickAttr = favButton.attr('onclick');
    
    if (onclickAttr) {
      const match = onclickAttr.match(/tf\((\d+),/);
      if (match) {
        ids.push(match[1]);
      }
    }
  });

  return ids;
}

// 生成URL
function generateUrl(style: string): string {
  const params = new URLSearchParams({
    style: style,
    o: 'top'
  });
  return `${BASE_CONFIG.baseUrl}?${params.toString()}`;
}

// 爬取单个风格
async function crawlStyle(style: string): Promise<Channel[]> {
  try {
    const url = generateUrl(style);
    console.log(`\n=== 正在爬取风格: ${style} ===`);
    console.log('URL:', url);
    
    // 发送HTTP请求
    const response = await axios.get(url, {
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1'
      }
    });

    if (response.status !== 200) {
      throw new Error(`HTTP错误: ${response.status}`);
    }

    const html = response.data;
    const $ = cheerio.load(html);

    // 提取频道基本信息（包含style字段）
    const channels = extractChannelInfo($, style);
    console.log(`提取到 ${channels.length} 个频道基本信息`);

    // 提取频道ID
    const channelIds = extractChannelIds($);
    console.log(`提取到 ${channelIds.length} 个频道ID`);

    // 解析JavaScript中的播放源数据
    const streamData = parseStreamData(html);
    console.log(`解析到 ${streamData.length} 个播放源数据组`);

    // 提取播放源信息
    const streamMap = extractStreamSources(streamData, channelIds);

    // 合并频道信息和播放源
    channels.forEach((channel, index) => {
      const stationId = channelIds[index];
      if (stationId && streamMap.has(stationId)) {
        channel.streams = streamMap.get(stationId)!;
      }
    });

    // 过滤掉没有播放源的频道
    const validChannels = channels.filter(channel => channel.streams.length > 0);
    
    console.log(`最终有效频道数量: ${validChannels.length}`);
    return validChannels;

  } catch (error) {
    console.error(`爬取风格 ${style} 失败:`, error);
    throw error;
  }
}

// 合并和保存所有数据到单个JSON文件
async function saveAllToJSON(allChannels: Channel[]): Promise<void> {
  try {
    // 确保输出目录存在
    const outputDir = path.dirname(BASE_CONFIG.outputFile);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // 保存数据
    const jsonData = JSON.stringify(allChannels, null, 2);
    fs.writeFileSync(BASE_CONFIG.outputFile, jsonData, 'utf8');
    
    console.log(`\n=== 合并数据保存完成 ===`);
    console.log(`✅ 所有数据已保存到: ${BASE_CONFIG.outputFile}`);
    console.log(`总共合并了 ${allChannels.length} 个电台频道`);
    
    // 显示统计信息
    const styleStats: { [key: string]: number } = {};
    let totalStreams = 0;
    const formatStats: { [key: string]: number } = {};
    
    allChannels.forEach(channel => {
      // 统计每个风格的频道数量
      styleStats[channel.style] = (styleStats[channel.style] || 0) + 1;
      
      totalStreams += channel.streams.length;
      
      // 统计播放源格式
      channel.streams.forEach(stream => {
        formatStats[stream.format] = (formatStats[stream.format] || 0) + 1;
      });
    });
    
    console.log(`总共 ${totalStreams} 个播放源`);
    console.log(`风格统计:`, styleStats);
    console.log(`格式统计:`, formatStats);

  } catch (error) {
    console.error('保存合并数据失败:', error);
    throw error;
  }
}

// 批量爬取所有风格并合并
async function crawlAllStylesAndMerge(): Promise<void> {
  try {
    console.log('=== 批量电台爬虫开始 (合并模式) ===');
    console.log(`目标风格: ${STYLES.join(', ')}`);
    
    // 去重并保持顺序
    const uniqueStyles = [...new Set(STYLES)];
    console.log(`去重后风格数量: ${uniqueStyles.length}`);
    
    const allChannels: Channel[] = [];
    const results: { style: string; channels: Channel[]; success: boolean; error?: string }[] = [];

    // 逐个爬取每个风格
    for (const style of uniqueStyles) {
      try {
        const channels = await crawlStyle(style);
        
        // 将所有频道合并到总数组
        allChannels.push(...channels);
        
        results.push({
          style,
          channels,
          success: true
        });
        
        // 添加延迟避免请求过于频繁
        await new Promise(resolve => setTimeout(resolve, 1000));
        
      } catch (error) {
        console.error(`❌ 爬取风格 ${style} 失败:`, error);
        results.push({
          style,
          channels: [],
          success: false,
          error: error instanceof Error ? error.message : '未知错误'
        });
      }
    }

    // 保存合并后的数据
    await saveAllToJSON(allChannels);

    // 输出总结报告
    console.log('\n=== 批量爬取完成报告 ===');
    results.forEach(result => {
      if (result.success) {
        console.log(`✅ ${result.style}: 成功 (${result.channels.length} 个频道)`);
      } else {
        console.log(`❌ ${result.style}: 失败 (${result.error})`);
      }
    });

    const successCount = results.filter(r => r.success).length;
    console.log(`\n总计: ${successCount}/${results.length} 个风格成功爬取`);
    console.log(`总计: ${allChannels.length} 个电台频道已合并`);
    
  } catch (error) {
    console.error('批量爬取失败:', error);
    throw error;
  }
}

// 主函数
async function main() {
  try {
    await crawlAllStylesAndMerge();
  } catch (error) {
    console.error('程序执行失败:', error);
    process.exit(1);
  }
}

// 运行爬虫
main();
