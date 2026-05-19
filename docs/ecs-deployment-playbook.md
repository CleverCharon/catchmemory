# CatchMemory ECS 部署手册

这份手册按你当前实际情况拆成两段：

- `备案前`：先把 ECS 跑起来，用公网 IP 做内部预览
- `备案后`：切到 `app/admin/api.catchmemory.cn`

默认前提：

- ECS 系统：`Ubuntu 22.04 LTS`
- 仓库目录：`/opt/catchmemory/app`
- API 环境变量：`/etc/catchmemory/api.env`

如果你的 ECS 和当前线上一样是 `Alibaba Cloud Linux 3`，需要把初始化命令里的 `apt` 流程改成 `dnf`，但目录结构、systemd 服务路径、Nginx 配置路径保持一致。

---

## 1. 服务器目录结构

ECS 上最终建议保持这套结构：

```text
/opt/catchmemory/app            # Git 仓库根目录
/etc/catchmemory/api.env        # 生产环境变量
/var/log/catchmemory            # API 日志
/var/backups/catchmemory        # 后续数据库/配置备份目录
```

如果为了降低 RDS 成本，将数据库迁到 ECS 本机 MariaDB，迁移和备份步骤见：

```text
docs/ecs-local-mariadb-migration.md
```

前端构建产物在仓库内：

```text
/opt/catchmemory/app/apps/web-user/dist
/opt/catchmemory/app/apps/web-admin/dist
/opt/catchmemory/app/apps/api/dist
```

---

## 2. 首次上 ECS

登录 ECS 后先执行：

```bash
sudo mkdir -p /opt/catchmemory
sudo chown -R "$USER":"$USER" /opt/catchmemory
cd /opt/catchmemory
git clone <你的仓库地址> app
cd /opt/catchmemory/app
```

然后运行初始化脚本：

```bash
sudo bash infra/scripts/bootstrap-ecs-ubuntu.sh
```

它会做这些事：

- 安装 `Node.js 22`
- 安装 `pnpm`
- 安装 `nginx`
- 创建 `catchmemory` 系统用户
- 创建 `/etc/catchmemory`、`/var/log/catchmemory` 等目录

---

## 3. 准备生产环境变量

把模板复制到系统环境文件：

```bash
sudo cp .env.production.example /etc/catchmemory/api.env
sudo nano /etc/catchmemory/api.env
```

至少确认这些值已经填好：

- `NODE_ENV=production`
- `PORT=3000`
- `APP_ORIGIN_USER`
- `APP_ORIGIN_ADMIN`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_GUEST_SECRET`
- `DATABASE_URL`
- `DATABASE_MIGRATION_URL`
- `ALIYUN_REGION`
- `ALIYUN_OSS_BUCKET`
- `ALIYUN_OSS_ENDPOINT`
- `ALIYUN_ACCESS_KEY_ID`
- `ALIYUN_ACCESS_KEY_SECRET`

备案前如果你还不用正式域名，可以临时写成：

```env
APP_ORIGIN_USER=http://121.40.87.205
APP_ORIGIN_ADMIN=http://121.40.87.205:8081
VITE_API_BASE_URL=http://121.40.87.205:8080/api
APP_PUBLIC_DOMAIN_USER=
APP_PUBLIC_DOMAIN_ADMIN=
APP_PUBLIC_DOMAIN_API=
APP_PUBLIC_DOMAIN_IMG=
```

备案通过后再改回：

```env
APP_ORIGIN_USER=https://app.catchmemory.cn
APP_ORIGIN_ADMIN=https://admin.catchmemory.cn
VITE_API_BASE_URL=https://api.catchmemory.cn/api
APP_PUBLIC_DOMAIN_USER=https://app.catchmemory.cn
APP_PUBLIC_DOMAIN_ADMIN=https://admin.catchmemory.cn
APP_PUBLIC_DOMAIN_API=https://api.catchmemory.cn
APP_PUBLIC_DOMAIN_IMG=https://img.catchmemory.cn
```

---

## 4. 安装 systemd 和 Nginx 配置

### 备案前预览模式

先装预览配置：

```bash
sudo bash infra/scripts/install-service-and-nginx.sh preview
```

预览模式地址约定：

- 用户端：`http://121.40.87.205`
- 管理端：`http://121.40.87.205:8081`
- API：`http://121.40.87.205:8080`

说明：

- `80` 端口给用户端
- `8081` 端口给管理员端
- `8080` 端口给 API

这套模式适合备案期间内部测试。

### 备案后正式模式

备案通过并且证书准备好后，切正式配置：

```bash
sudo bash infra/scripts/install-service-and-nginx.sh production
```

正式配置会使用：

- `catchmemory.cn`
- `app.catchmemory.cn`
- `admin.catchmemory.cn`
- `api.catchmemory.cn`

生产配置默认按“每个域名单独证书”组织：

```text
/etc/nginx/ssl/catchmemory/root.fullchain.pem
/etc/nginx/ssl/catchmemory/root.privkey.pem
/etc/nginx/ssl/catchmemory/app.fullchain.pem
/etc/nginx/ssl/catchmemory/app.privkey.pem
/etc/nginx/ssl/catchmemory/admin.fullchain.pem
/etc/nginx/ssl/catchmemory/admin.privkey.pem
/etc/nginx/ssl/catchmemory/api.fullchain.pem
/etc/nginx/ssl/catchmemory/api.privkey.pem
```

正式 Nginx 模板会同时处理：

- `catchmemory.cn -> https://app.catchmemory.cn`
- `app.catchmemory.cn`
- `admin.catchmemory.cn`
- `api.catchmemory.cn`

并且 `app/admin` 站点自带 `/api` 反代兜底，避免前端使用相对路径请求时直接失败。

---

## 5. 每次发布代码

以后每次更新代码，ECS 上只需要：

```bash
cd /opt/catchmemory/app
git pull
sudo bash infra/scripts/deploy-ecs.sh
```

这个脚本会自动：

- 读取 `/etc/catchmemory/api.env`
- `CI=true pnpm install --frozen-lockfile --prod=false`
- 构建 `web-user`
- 构建 `web-admin`
- 构建 `api`
- 安装正式 `catchmemory-api.service`
- 安装 API 健康检查 `systemd timer`
- 安装 `logrotate`
- 重新加载 `systemd`
- 重启 `catchmemory-api`
- 本机健康检查 `/api/health`
- 检查并重载 `nginx`

生产环境不再依赖 `pnpm --filter @catchmemory/api dev` 或 `tsx watch`。
正式 API 运行方式是：

```text
/usr/bin/node /opt/catchmemory/app/apps/api/dist/main.js
```

---

## 6. API 服务管理

查看状态：

```bash
sudo systemctl status catchmemory-api
```

重启：

```bash
sudo systemctl restart catchmemory-api
```

开机自启：

```bash
sudo systemctl enable catchmemory-api
```

日志文件：

```text
/var/log/catchmemory/api.stdout.log
/var/log/catchmemory/api.stderr.log
```

这些日志会通过 `logrotate` 自动轮转，避免长时间运行后日志持续膨胀把磁盘吃满。

实时看日志：

```bash
sudo tail -f /var/log/catchmemory/api.stdout.log
sudo tail -f /var/log/catchmemory/api.stderr.log
```

查看健康检查定时器：

```bash
sudo systemctl status catchmemory-api-healthcheck.timer
sudo systemctl list-timers | grep catchmemory
```

手动执行一次健康检查：

```bash
sudo bash /opt/catchmemory/app/infra/scripts/check-api-health.sh
```

如果健康检查失败，定时器执行的版本会自动重启 `catchmemory-api`。

---

## 7. Nginx 检查

测试配置：

```bash
sudo nginx -t
```

重载：

```bash
sudo systemctl reload nginx
```

查看监听端口：

```bash
sudo ss -lntp | grep -E '80|443|8080|8081|3000'
```

---

## 8. 备案通过后的切换顺序

建议按这个顺序走：

1. OSS 自定义域名 `img.catchmemory.cn` 就绪
2. SSL 证书准备好
3. DNS 解析好：
   - `app.catchmemory.cn`
   - `admin.catchmemory.cn`
   - `api.catchmemory.cn`
4. 修改 `/etc/catchmemory/api.env` 中的正式域名
5. 安装 `production` Nginx 配置
6. 执行发布脚本：

```bash
cd /opt/catchmemory/app
sudo bash infra/scripts/deploy-ecs.sh
```

7. 手动回归：
   - 用户登录
   - 管理员登录
   - 图片上传
   - 邀请链接
   - guest 填写
   - 管理员代入

---

## 9. 你现在最常用的三条命令

首次初始化：

```bash
sudo bash infra/scripts/bootstrap-ecs-ubuntu.sh
```

安装预览配置：

```bash
sudo bash infra/scripts/install-service-and-nginx.sh preview
```

发布：

```bash
cd /opt/catchmemory/app && sudo bash infra/scripts/deploy-ecs.sh
```
