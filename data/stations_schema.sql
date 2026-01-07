-- Cloudflare D1 数据库建表语句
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
