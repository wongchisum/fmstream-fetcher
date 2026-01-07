import * as fs from 'fs';
import * as path from 'path';

// 数据类型定义
interface StreamSource {
  format: string;
  bitrate: string;
  sampleRate: string;
  url: string;
}

interface Station {
  name: string;
  country: string;
  description: string;
  website: string;
  location: string;
  style: string;
  streams: StreamSource[];
}

// CSV 配置
const CSV_CONFIG = {
  inputFile: path.join(__dirname, '../data/all-stations.json'),
  outputFile: path.join(__dirname, '../data/stations.csv'),
  encoding: 'utf8' as const
};

// 特殊字符处理函数
function escapeCSVField(field: string | number | null | undefined): string {
  if (field === null || field === undefined) {
    return '';
  }
  
  const str = String(field);
  
  // 如果字段包含逗号、双引号或换行符，需要用双引号包围并转义内部的双引号
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  
  return str;
}

// 转换 JSON 数组为 CSV 字符串
function convertStationsToCSVString(data: Station[]): string {
  // CSV 表头
  const headers = [
    'id',
    'name', 
    'country',
    'description',
    'website', 
    'location',
    'style',
    'streams_json',
    'created_at'
  ];
  
  // 生成 CSV 内容
  const csvLines: string[] = [];
  
  // 添加表头
  csvLines.push(headers.join(','));
  
  // 添加数据行
  data.forEach((station, index) => {
    const row = [
      // 使用索引作为 ID（实际应用中可以使用更合适的 ID 生成策略）
      index + 1,
      escapeCSVField(station.name),
      escapeCSVField(station.country),
      escapeCSVField(station.description),
      escapeCSVField(station.website),
      escapeCSVField(station.location),
      escapeCSVField(station.style),
      // 将 streams 数组转换为 JSON 字符串
      escapeCSVField(JSON.stringify(station.streams)),
      // 使用当前时间戳作为创建时间
      new Date().toISOString()
    ];
    
    csvLines.push(row.join(','));
  });
  
  return csvLines.join('\n');
}

// 生成 Cloudflare D1 数据库建表 SQL
function generateCreateTableSQL(): string {
  return `-- Cloudflare D1 数据库建表语句
-- 电台表
CREATE TABLE IF NOT EXISTS stations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    country TEXT,
    description TEXT,
    website TEXT,
    location TEXT,
    style TEXT NOT NULL,
    streams_json TEXT NOT NULL, -- 存储播放源数组的 JSON 字符串
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 创建索引以提高查询性能
CREATE INDEX IF NOT EXISTS idx_stations_style ON stations(style);
CREATE INDEX IF NOT EXISTS idx_stations_country ON stations(country);
CREATE INDEX IF NOT EXISTS idx_stations_name ON stations(name);
`;
}

// 生成插入数据的 SQL（备选方案）
function generateInsertSQL(data: Station[]): string {
  const sqlLines: string[] = [];
  
  sqlLines.push('-- 插入电台数据');
  sqlLines.push('INSERT INTO stations (name, country, description, website, location, style, streams_json, created_at) VALUES');
  
  const values = data.map((station, index) => {
    return `(
      ${escapeSQLValue(station.name)},
      ${escapeSQLValue(station.country)},
      ${escapeSQLValue(station.description)},
      ${escapeSQLValue(station.website)},
      ${escapeSQLValue(station.location)},
      ${escapeSQLValue(station.style)},
      ${escapeSQLValue(JSON.stringify(station.streams))},
      ${escapeSQLValue(new Date().toISOString())}
    )`;
  });
  
  sqlLines.push(values.join(',\n') + ';');
  
  return sqlLines.join('\n');
}

// SQL 值转义函数
function escapeSQLValue(value: string | null | undefined): string {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  
  // 转义单引号
  return `'${value.replace(/'/g, "''")}'`;
}

// 主要转换执行函数
async function executeConversion(): Promise<void> {
  try {
    console.log('=== 开始转换 JSON 到 CSV ===');
    
    // 检查输入文件是否存在
    if (!fs.existsSync(CSV_CONFIG.inputFile)) {
      throw new Error(`输入文件不存在: ${CSV_CONFIG.inputFile}`);
    }
    
    // 读取 JSON 文件
    const jsonContent = fs.readFileSync(CSV_CONFIG.inputFile, CSV_CONFIG.encoding);
    const stations: Station[] = JSON.parse(jsonContent);
    
    console.log(`读取到 ${stations.length} 个电台记录`);
    
    // 转换为 CSV
    const csvContent = convertStationsToCSVString(stations);
    
    // 确保输出目录存在
    const outputDir = path.dirname(CSV_CONFIG.outputFile);
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    // 写入 CSV 文件
    fs.writeFileSync(CSV_CONFIG.outputFile, csvContent, CSV_CONFIG.encoding);
    
    console.log(`✅ CSV 文件已生成: ${CSV_CONFIG.outputFile}`);
    
    // 生成 SQL 建表语句
    const sqlContent = generateCreateTableSQL();
    const sqlFile = CSV_CONFIG.outputFile.replace('.csv', '_schema.sql');
    fs.writeFileSync(sqlFile, sqlContent, CSV_CONFIG.encoding);
    
    console.log(`✅ SQL 建表语句已生成: ${sqlFile}`);
    
    // 生成备选的插入 SQL（可选）
    const insertSqlContent = generateInsertSQL(stations);
    const insertSqlFile = CSV_CONFIG.outputFile.replace('.csv', '_insert.sql');
    fs.writeFileSync(insertSqlFile, insertSqlContent, CSV_CONFIG.encoding);
    
    console.log(`✅ SQL 插入语句已生成: ${insertSqlFile}`);
    
    // 显示统计信息
    console.log('\n=== 转换统计 ===');
    console.log(`总电台数: ${stations.length}`);
    
    // 统计各风格的电台数量
    const styleStats: { [key: string]: number } = {};
    stations.forEach(station => {
      styleStats[station.style] = (styleStats[station.style] || 0) + 1;
    });
    
    console.log('风格分布:');
    Object.entries(styleStats).forEach(([style, count]) => {
      console.log(`  ${style}: ${count} 个电台`);
    });
    
    // 统计播放源信息
    let totalStreams = 0;
    const formatStats: { [key: string]: number } = {};
    
    stations.forEach(station => {
      totalStreams += station.streams.length;
      station.streams.forEach(stream => {
        formatStats[stream.format] = (formatStats[stream.format] || 0) + 1;
      });
    });
    
    console.log(`总播放源数: ${totalStreams}`);
    console.log('播放源格式分布:');
    Object.entries(formatStats).forEach(([format, count]) => {
      console.log(`  ${format}: ${count} 个`);
    });
    
    console.log('\n=== Cloudflare D1 导入说明 ===');
    console.log('1. 将生成的 stations.csv 文件上传到 Cloudflare D1');
    console.log('2. 使用 D1 的 CSV 导入功能或运行 SQL 脚本');
    console.log('3. 或者使用提供的 _schema.sql 建表，然后使用 _insert.sql 插入数据');
    console.log('\n推荐导入顺序:');
    console.log('1. 先运行 _schema.sql 创建表结构');
    console.log('2. 再使用 D1 的 CSV 导入功能导入 stations.csv');
    
  } catch (error) {
    console.error('❌ 转换失败:', error);
    throw error;
  }
}

// 主函数
async function main() {
  try {
    await executeConversion();
    console.log('\n🎉 转换完成！');
  } catch (error) {
    console.error('程序执行失败:', error);
    process.exit(1);
  }
}

// 如果直接运行此文件，执行转换
if (require.main === module) {
  main();
}

export { convertStationsToCSVString, generateCreateTableSQL, generateInsertSQL, executeConversion };