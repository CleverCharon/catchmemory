# CatchMemory 阿里云开通与部署流程

这份文档按实际落地顺序整理，适用于你当前这个项目：

- 两个前端：`app.` 用户端、`admin.` 管理端
- 一个后端：`api.` Node.js API
- 图片存储：`OSS`
- 数据库：`RDS MySQL`
- 部署方式：`ECS + Nginx + HTTPS`

## 0. 先决定部署路线

你有两个可选路线：

### 路线 A：部署在中国内地

适合主要面向中国大陆用户。

- 优点：访问速度更稳
- 缺点：必须走 ICP 备案，后续通常还要做公安联网备案

### 路线 B：部署在中国香港或新加坡

适合先做原型或测试版。

- 优点：上线快，不需要 ICP 备案
- 缺点：大陆访问体验和合规性不如内地方案

对于 CatchMemory，如果你准备正式长期使用，建议直接走路线 A。

## 1. 账号与实名认证

1. 注册阿里云账号。
2. 完成实名认证。
3. 如果是团队协作，不要直接长期使用主账号做日常运维，后续改用 RAM 用户。

## 2. 域名申请步骤

如果你准备把网站部署在中国内地，域名建议直接在 `aliyun.com` 中国站注册，不要在 `alibabacloud.com` 国际站注册。

原因：

- 国际站注册的域名不支持中国内地 ICP 备案。
- 中国站注册更适合后续备案、DNS 管理和证书申请。

### 实际步骤

1. 进入阿里云域名控制台。
2. 先创建 `Registrant Profile` 或中国站对应的域名实名信息。
3. 搜索你想要的域名，例如：
   - `catchmemory.cn`
   - `catchmemory.app`
   - `friendmemo.cn`
   - `memolink.cc`
4. 选择可注册的域名并下单。
5. 完成域名实名认证。
6. 等待域名状态变为可用。

### 域名建议

我建议主域名尽量简短，后续按下面方式拆分子域名：

- `app.yourdomain.com`：用户端
- `admin.yourdomain.com`：管理端
- `api.yourdomain.com`：后端 API
- `img.yourdomain.com`：图片访问域名，可后续绑定到 OSS 或 CDN

## 3. 开通 ECS

建议先开一台 Linux ECS，前期同时承载：

- Node.js API
- Nginx 反向代理
- 两个 React 前端静态文件

### 推荐配置

- 系统：Ubuntu 22.04 LTS
- 地域：和 RDS、OSS 保持同地域
- 网络：专有网络 VPC
- 公网 IP：开启
- 安全组开放：
  - `22`：SSH
  - `80`：HTTP
  - `443`：HTTPS
  - 如需临时调试，可短期开 `3000`，上线后关闭

### 实际步骤

1. 进入 ECS 控制台。
2. 选择创建实例。
3. 选择地域，例如 `华东 1 杭州` 或 `华东 2 上海`。
4. 创建或选择现有 VPC 与交换机。
5. 选择 Ubuntu 镜像。
6. 选择合适的实例规格。
7. 设置登录方式，建议密钥对优先。
8. 绑定公网 IP。
9. 配置安全组规则。
10. 完成购买并启动实例。

## 4. 开通 RDS MySQL

这个项目建议使用 `ApsaraDB RDS for MySQL 8.0`。

### 规格建议

- MVP 阶段：按量付费固定规格优先
- 演示或不稳定流量：可以考虑 Serverless
- 正式长期使用：包年包月固定规格通常更划算

### 创建步骤

1. 进入 RDS 控制台。
2. 创建 `MySQL 8.0` 实例。
3. 地域必须与 ECS 一致。
4. 网络选择与 ECS 相同的 VPC。
5. 存储类型优先 SSD 或 ESSD。
6. 创建完成后，进入实例详情页。
7. 创建数据库：
   - 数据库名：`catchmemory`
   - 字符集：`utf8mb4`
8. 创建账号：
   - 先建一个高权限账号用于初始化
   - 再建一个应用账号，仅授权 `catchmemory` 库
9. 设置白名单：
   - 先允许 ECS 内网访问
   - 如需本地连库，临时加入你当前公网 IP

### 建议的账号策略

- `catchmemory_admin`：初始化和迁移时用
- `catchmemory_app`：API 运行时用

不要直接依赖系统保留账号。

## 5. 开通 OSS

你这个项目的图片建议放 `OSS Standard`，Bucket 权限建议默认私有。

### 为什么私有 Bucket 更适合

- 头像、朋友图片、邀请相关图片都属于用户数据
- 你需要控制谁能看、谁能下载
- 可以通过后端签名 URL 或 STS 控制访问，而不是直接裸公开

### 创建步骤

1. 进入 OSS 控制台。
2. 创建 Bucket。
3. 选择与 ECS、RDS 相同的地域。
4. 存储类型选 `Standard`。
5. ACL 保持私有。
6. 保持 Block Public Access 开启。

### 建议的对象路径规划

- `avatars/{userId}/...`
- `projects/{projectId}/cover/...`
- `projects/{projectId}/attachments/...`

### 必做配置

1. 配置 CORS，允许以下来源访问：
   - `https://app.yourdomain.com`
   - `https://admin.yourdomain.com`
   - 本地开发地址，例如 `http://localhost:5173`
2. 允许方法至少包含：
   - `GET`
   - `PUT`
   - `POST`
   - `HEAD`
3. 允许常见请求头，例如：
   - `Authorization`
   - `Content-Type`
   - `x-oss-*`
4. 暴露 `ETag` 等必要响应头。

## 6. 创建 RAM 用户和权限

不要把主账号 AccessKey 直接写进代码。

### 推荐做法

1. 创建一个 RAM 用户，专门给后端服务用。
2. 给这个 RAM 用户授予最小权限：
   - 访问指定 OSS Bucket
   - 如要发临时上传凭证，则允许 STS 相关能力
3. 后端持有 RAM 用户凭证。
4. 前端上传图片时，先请求 API。
5. API 再签发临时上传凭证给前端。

这样前端永远不接触长期密钥。

## 7. 申请 HTTPS 证书

你的项目至少会有多个子域名，所以证书建议优先考虑：

- 一个通配符证书：`*.yourdomain.com`

如果主域名 `yourdomain.com` 也需要直接访问，通配符证书通常更方便统一管理。

### 实际步骤

1. 进入证书管理服务。
2. 购买或申请适合的证书。
3. 选择绑定域名：
   - `app.yourdomain.com`
   - `admin.yourdomain.com`
   - `api.yourdomain.com`
   - 如果有 `img.yourdomain.com` 也一起纳入
4. 按页面提示完成域名所有权校验，通常推荐 DNS 验证。
5. 证书签发后，部署到 Nginx。

如果你后面想把多个子域名长期稳定管理，通配符证书会比逐个单域名证书更省心。

## 8. 配置 DNS 解析

域名注册完成、ECS 就绪后，再开始加解析记录。

### 典型解析方案

- `app` -> A 记录 -> ECS 公网 IP
- `admin` -> A 记录 -> ECS 公网 IP
- `api` -> A 记录 -> ECS 公网 IP
- `img` -> 先不配，或后续 CNAME 到 OSS/CDN
- `@` -> 可指向主页，或跳转到 `app`
- `www` -> 可跳转到 `app` 或主介绍页

### 步骤

1. 进入阿里云 DNS 控制台。
2. 找到你的域名。
3. 点击添加记录。
4. 按上面的子域名分别添加 A 记录或 CNAME。
5. TTL 前期可先使用默认值。

## 9. ICP 备案流程

只有当你把网站部署到中国内地服务器时，才需要这一步。

### 备案前提

1. 域名已经注册并完成实名。
2. 域名注册信息与备案主体信息一致。
3. 已经有可用于备案的中国内地云资源。
4. 如果域名刚修改过实名认证、过户或转入，通常要等同步完成后再备案。

### 备案顺序

1. 登录阿里云 ICP 备案系统。
2. 选择首次备案或新增网站。
3. 填写主体信息：
   - 个人主体或企业主体
4. 填写网站信息：
   - 网站名称
   - 服务内容
   - 负责人信息
5. 填写接入信息：
   - 使用的 ECS、OSS、CDN 等情况
6. 按要求上传身份证明等材料。
7. 完成人脸核验或真实性核验。
8. 提交初审。
9. 阿里云初审通过后，转通信管理局审核。
10. 审核通过后获得备案号。

### 重要注意

- 没拿到备案号之前，不要正式对公网提供内地网站服务。
- 如果网站对中国大陆提供服务，通常还需要做公安联网备案。
- 如果以后 `img.yourdomain.com` 作为 OSS 自定义域名对外提供站点资源，内地场景下也要纳入备案要求考虑。

## 10. 服务器部署顺序

等域名、ECS、RDS、OSS、证书准备完成后，再部署代码。

### 服务器初始化

1. 登录 ECS。
2. 安装基础环境：
   - Node.js 22 LTS
   - pnpm
   - Nginx
   - Git
   - PM2 或 Docker
3. 配置时区、日志轮转、防火墙和 SSH 安全项。

### 项目部署建议

#### 方案 A：ECS 直接部署

- API 用 `PM2` 或 `systemd` 守护
- 用户端和管理端执行打包后，产物放到 Nginx 静态目录

#### 方案 B：Docker 部署

- `api` 做一个容器
- `nginx` 做一个容器
- 两个前端构建后拷入 Nginx 容器

对于你当前阶段，方案 A 更简单。

## 11. Nginx 站点规划

建议最终按下面方式分发：

- `app.yourdomain.com` -> 用户端静态文件
- `admin.yourdomain.com` -> 管理端静态文件
- `api.yourdomain.com` -> 反向代理到 Node API

### 基本思路

- 用户端和管理端都是前端路由应用，Nginx 要把未知路径回退到各自 `index.html`
- API 走反向代理，不与前端静态目录混在一起
- HTTPS 强制跳转开启

## 12. 项目对应的最小环境变量

后端至少需要这些配置：

- `DATABASE_URL`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_GUEST_SECRET`
- `ALIYUN_REGION`
- `ALIYUN_OSS_BUCKET`
- `ALIYUN_OSS_ENDPOINT`
- `ALIYUN_ACCESS_KEY_ID`
- `ALIYUN_ACCESS_KEY_SECRET`

前端至少需要：

- `VITE_API_BASE_URL`

仓库根目录已经放了 `.env.example`，可以按它复制成 `.env`。

## 13. 我对你这个项目的云侧建议

### 第一阶段：先跑通 MVP

- 1 个域名
- 1 台 ECS
- 1 个 RDS MySQL
- 1 个私有 OSS Bucket
- 1 套证书

### 第二阶段：上线优化

- OSS 前加 CDN
- API 前加 WAF
- RDS 开自动备份与监控告警
- 增加对象生命周期管理
- 日志接入 SLS

## 14. 你的执行顺序建议

最省时间的顺序如下：

1. 阿里云账号实名认证
2. 在中国站注册域名
3. 创建 ECS
4. 创建 RDS
5. 创建 OSS Bucket
6. 创建 RAM 用户和权限
7. 申请证书
8. 配 DNS
9. 做 ICP 备案
10. 代码部署
11. 上线验收

## 15. 官方文档入口

- 域名注册：
  - https://www.alibabacloud.com/help/en/dws/user-guide/how-to-register-a-domain-name
- 域名实名信息：
  - https://www.alibabacloud.com/help/doc-detail/108547.html
- 域名与备案限制：
  - https://www.alibabacloud.com/help/en/dws/product-overview/limits
- ICP 备案要求：
  - https://www.alibabacloud.com/help/en/icp-filing/basic-icp-service/product-overview/icp-filing-requirements-for-a-regular-website
- 域名备案前检查：
  - https://www.alibabacloud.com/help/en/icp-filing/basic-icp-service/user-guide/prepare-and-check-the-domain-name
- ECS 创建：
  - https://www.alibabacloud.com/help/doc-detail/151725.html
- RDS MySQL 快速创建：
  - https://www.alibabacloud.com/help/en/rds/apsaradb-rds-for-mysql/step-1-create-an-apsaradb-rds-for-mysql-instance-and-configure-databases
- RDS 创建账号：
  - https://www.alibabacloud.com/help/en/rds/apsaradb-rds-for-mysql/create-an-account-on-an-apsaradb-rds-for-mysql-instance
- RDS 创建数据库：
  - https://www.alibabacloud.com/help/en/rds/apsaradb-rds-for-mysql/create-a-database-for-an-apsaradb-rds-for-mysql-instance
- OSS Bucket 快速开始：
  - https://www.alibabacloud.com/help/en/oss/user-guide/console-quick-start
- OSS CORS：
  - https://www.alibabacloud.com/help/en/oss/user-guide/cors-12/
- OSS 与备案：
  - https://www.alibabacloud.com/help/en/icp-filing/basic-icp-service/product-overview/use-oss
- RAM 用户：
  - https://www.alibabacloud.com/help/en/ram/user-guide/create-a-ram-user
- DNS 解析记录：
  - https://www.alibabacloud.com/help/en/dns/pubz-add-parsing-record
- SSL 证书：
  - https://www.alibabacloud.com/help/en/ssl-certificate/create-a-certificate
