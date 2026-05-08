# CatchMemory Infra

这套目录现在用于提前准备 ECS 部署文件，默认目标环境是：

- `Ubuntu 22.04 LTS`
- `Node.js 22`
- `pnpm 9`
- `Nginx`
- `systemd`

## 目录说明

- `nginx/`
  - `catchmemory.preview-ip.conf`: 备案前或仅内部测试时，使用 ECS 公网 IP 访问
  - `catchmemory.production.conf`: 备案通过后，正式绑定 `app/admin/api.catchmemory.cn`
- `scripts/`
  - `bootstrap-ecs-ubuntu.sh`: 首次初始化 ECS，安装 Node / pnpm / Nginx / 创建目录
  - `install-service-and-nginx.sh`: 安装 systemd 服务和 Nginx 配置
  - `deploy-ecs.sh`: 在 ECS 上构建并发布前后端，重启 API，刷新 Nginx
- `systemd/`
  - `catchmemory-api.service`: API 常驻运行服务

## ECS 目录结构

脚本默认会创建这套目录：

```text
/opt/catchmemory/app            # Git 仓库代码目录
/etc/catchmemory/api.env        # API 生产环境变量
/var/log/catchmemory            # 运行日志目录
/var/backups/catchmemory        # 备份目录
```

## 推荐使用方式

1. 先把仓库放到 ECS：

```bash
sudo mkdir -p /opt/catchmemory
sudo chown -R "$USER":"$USER" /opt/catchmemory
cd /opt/catchmemory
git clone <your-repo-url> app
cd app
```

2. 首次初始化 ECS：

```bash
sudo bash infra/scripts/bootstrap-ecs-ubuntu.sh
```

3. 写入生产环境变量：

```bash
sudo cp .env.production.example /etc/catchmemory/api.env
sudo nano /etc/catchmemory/api.env
```

4. 备案前先装预览配置：

```bash
sudo bash infra/scripts/install-service-and-nginx.sh preview
```

5. 发布代码：

```bash
sudo bash infra/scripts/deploy-ecs.sh
```

6. 备案和证书都完成后，再切正式 Nginx 配置：

```bash
sudo bash infra/scripts/install-service-and-nginx.sh production
sudo systemctl reload nginx
```
