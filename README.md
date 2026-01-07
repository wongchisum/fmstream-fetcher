# Node.js + TypeScript 基础环境

这是一个基于Node.js和TypeScript的最小化项目模板，支持热更新开发。

## 项目结构

```
fmstream-fetcher/
├── src/
│   └── index.ts          # 应用入口文件
├── package.json          # 项目配置和依赖
├── tsconfig.json         # TypeScript配置
└── README.md            # 项目说明文档
```

## 安装依赖

```bash
npm install
```

## 开发命令

### 热更新开发模式
```bash
npm run dev
```
使用 `ts-node-dev` 提供热更新功能，文件修改后会自动重启服务器。

### 构建生产版本
```bash
npm run build
```
编译TypeScript代码到 `dist/` 目录。

### 运行生产版本
```bash
npm start
```
运行编译后的JavaScript代码。

## 环境要求

- Node.js: v24.12.0 或更高版本
- npm: 已包含在Node.js中

## 功能说明

- **TypeScript支持**: 完整的TypeScript编译环境配置
- **热更新**: 开发时自动检测文件变化并重启
- **类型检查**: 严格的TypeScript类型检查
- **ES模块支持**: 支持现代JavaScript特性

## 快速开始

1. 安装依赖：`npm install`
2. 启动开发服务器：`npm run dev`
3. 修改 `src/index.ts` 文件，观察热更新效果
4. 构建生产版本：`npm run build`
5. 运行生产版本：`npm start`