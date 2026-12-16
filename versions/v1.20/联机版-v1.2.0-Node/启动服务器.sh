#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未安装 Node.js，请先安装后重试"; exit 1
fi
node server.js
