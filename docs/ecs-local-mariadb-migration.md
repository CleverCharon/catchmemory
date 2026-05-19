# ECS 自建 MariaDB 迁移手册

这份手册用于把 CatchMemory 从阿里云 RDS MySQL 迁移到同一台 ECS 上的本地 MariaDB。

当前前提：

- ECS 规格：`2c2g`
- 数据库：`catchmemory`
- 当前数据量：约 `0.83MB`
- 应用运行目录：`/opt/catchmemory/app`
- 生产环境变量：`/etc/catchmemory/api.env`

这个数据量非常适合迁移到 ECS 自建数据库。迁移的核心风险不在性能，而在备份、恢复和回滚。

## 1. 迁移前判断

适合迁移的条件：

- 数据库小于 `1-2GB`
- 并发较低
- 图片仍然放在 OSS，数据库只保存元数据
- 能接受自己维护备份和恢复

不适合迁移的情况：

- 需要数据库高可用
- 数据库写入量很大
- 无法接受 ECS 单点故障
- 没有做自动备份和恢复演练

## 2. 迁移窗口

建议选一个低峰时间，整个过程大约 `10-20` 分钟。

迁移期间建议暂停用户写入操作：

- 不新增项目
- 不上传图片
- 不生成邀请链接
- 不填写 guest 信息

你的数据库很小，实际导出导入会很快。留足时间主要是为了验证和回滚。

## 3. 安装本地 MariaDB

在 ECS 上执行：

```bash
cd /opt/catchmemory/app
git pull
sudo bash infra/scripts/install-local-mariadb.sh
```
DATABASE_URL=mysql://zmc:261333@127.0.0.1:3306/catchmemory
DATABASE_MIGRATION_URL=mysql://clever:261333@127.0.0.1:3306/catchmemory
脚本会做这些事：

- 安装 MariaDB
- 只监听 `127.0.0.1`
- 为 `2c2g` ECS 写入保守参数
- 创建 `catchmemory` 数据库
- 创建应用账号 `zmc`
- 创建迁移账号 `clever`
- 如果没有 swap，会创建 `2GB /swapfile`
- 安装每日备份 systemd timer 文件

脚本结束时会打印两行新的数据库连接串：

```env
DATABASE_URL=mysql://zmc:<local_app_password>@127.0.0.1:3306/catchmemory
DATABASE_MIGRATION_URL=mysql://clever:<local_migration_password>@127.0.0.1:3306/catchmemory
```

先保留这两行，等导入完成后再写入 `/etc/catchmemory/api.env`。

如果你想自己指定密码：

```bash
sudo env APP_DB_PASSWORD='replace_with_app_password' \
  MIGRATION_DB_PASSWORD='replace_with_migration_password' \
  bash infra/scripts/install-local-mariadb.sh
```

## 4. 保存当前 RDS 连接串

在改 `/etc/catchmemory/api.env` 之前，先把当前 RDS 连接串脱敏查看一遍：

```bash
grep -E '^(DATABASE_URL|DATABASE_MIGRATION_URL)=' /etc/catchmemory/api.env \
  | sed -E 's#(://)[^:@/]+(:[^@/]+)?@#\1***:***@#'
```

迁移脚本需要一个源库连接串。建议用当前的 `DATABASE_MIGRATION_URL` 作为源库。

不要把真实密码贴到聊天里。

## 5. 从 RDS 导入到本地 MariaDB

执行迁移脚本：

```bash
cd /opt/catchmemory/app

sudo env SOURCE_DATABASE_URL='mysql://rds_user:rds_password@rds-host:3306/catchmemory' \
  TARGET_DATABASE_URL='mysql://clever:local_migration_password@127.0.0.1:3306/catchmemory' \
  bash infra/scripts/migrate-rds-to-local-mariadb.sh
```

脚本会做三件事：

- 从 RDS 导出完整 SQL dump
- 保存 dump 到 `/var/backups/catchmemory/migration`
- 重建本地 `catchmemory` 库并导入数据

导入完成后检查表数量：

```bash
mariadb -h 127.0.0.1 -u clever -p catchmemory -e 'SHOW TABLES;'
```

再检查数据大小：

```sql
SELECT table_schema AS db_name,
       ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size_mb
FROM information_schema.tables
WHERE table_schema = 'catchmemory'
GROUP BY table_schema;
```

## 6. 切换应用到本地数据库

编辑生产环境变量：

```bash
sudo nano /etc/catchmemory/api.env
```

把数据库连接改成安装脚本输出的本地连接串：

```env
DATABASE_URL=mysql://zmc:<local_app_password>@127.0.0.1:3306/catchmemory
DATABASE_MIGRATION_URL=mysql://clever:<local_migration_password>@127.0.0.1:3306/catchmemory
```

然后重启 API：

```bash
sudo systemctl restart catchmemory-api
sudo systemctl status catchmemory-api --no-pager
```

验证健康检查：

```bash
curl --fail http://127.0.0.1:3000/api/health
```

## 7. 回归测试

切换后按这个顺序测：

1. 用户登录
2. 首页项目列表
3. 进入项目详情
4. 生成邀请链接
5. 上传图片
6. 保存个人资料
7. guest 打开邀请链接并填写
8. 管理后台登录和列表查询

如果这些都正常，就说明应用已经在使用 ECS 本地 MariaDB。

确认应用连接的是本地数据库：

```bash
grep '^DATABASE_URL=' /etc/catchmemory/api.env \
  | sed -E 's#(://)[^:@/]+(:[^@/]+)?@#\1***:***@#'
```

应该看到：

```text
@127.0.0.1:3306/catchmemory
```

## 8. 启用每日备份

确认数据库切换完成后，再启用备份定时器：

```bash
sudo systemctl enable --now catchmemory-db-backup.timer
sudo systemctl status catchmemory-db-backup.timer --no-pager
```

手动跑一次备份：

```bash
sudo bash /opt/catchmemory/app/infra/scripts/backup-local-mysql.sh
```

备份文件默认保存到：

```text
/var/backups/catchmemory/mysql
```

默认保留 `14` 天。

如果要改保留天数，在 `/etc/catchmemory/api.env` 里增加：

```env
MYSQL_BACKUP_RETENTION_DAYS=30
```

如果你安装并配置了 `ossutil`，可以把备份同步到 OSS：

```env
MYSQL_BACKUP_OSS_URI=oss://your-backup-bucket/catchmemory/mysql
```

本地备份可以应对误操作。OSS 备份可以应对 ECS 磁盘损坏。

## 9. 恢复演练

至少做一次恢复演练，确认备份真的可用。

恢复命令：

```bash
sudo env CONFIRM_RESTORE=catchmemory \
  bash /opt/catchmemory/app/infra/scripts/restore-local-mysql.sh \
  /var/backups/catchmemory/mysql/catchmemory-YYYYMMDD-HHMMSS.sql.gz
```

恢复脚本默认只允许恢复到 `127.0.0.1` 或 `localhost`，避免误伤远程 RDS。

恢复前会尝试再写一份当前库的备份。

## 10. 回滚方案

迁移后建议至少保留 RDS `3-7` 天。

如果本地数据库出现问题，回滚步骤是：

1. 把 `/etc/catchmemory/api.env` 的 `DATABASE_URL` 和 `DATABASE_MIGRATION_URL` 改回 RDS。
2. 重启 API：

```bash
sudo systemctl restart catchmemory-api
```

3. 验证登录、项目列表、邀请链接。

注意：如果回滚前本地数据库已经产生新写入，这些新数据不会自动回到 RDS。正式释放 RDS 前，尽量避免来回切换。

## 11. 释放 RDS

满足这些条件后再释放 RDS：

- 本地 MariaDB 已稳定运行至少 `3-7` 天
- 每日备份 timer 正常
- 至少完成过一次恢复演练
- 已经下载或保留一份最终 RDS dump

释放前再做一次最终备份：

```bash
sudo bash /opt/catchmemory/app/infra/scripts/backup-local-mysql.sh
```

## 12. 常用命令

查看 MariaDB 状态：

```bash
sudo systemctl status mariadb --no-pager
```

查看数据库监听：

```bash
sudo ss -lntp | grep 3306
```

查看备份 timer：

```bash
sudo systemctl status catchmemory-db-backup.timer --no-pager
sudo systemctl list-timers | grep catchmemory
```

查看最新备份：

```bash
sudo ls -lh /var/backups/catchmemory/mysql | tail
```

手动备份：

```bash
sudo bash /opt/catchmemory/app/infra/scripts/backup-local-mysql.sh
```

查看本地数据库大小：

```bash
mariadb -h 127.0.0.1 -u clever -p catchmemory -e "
SELECT table_schema AS db_name,
       ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS size_mb
FROM information_schema.tables
WHERE table_schema = 'catchmemory'
GROUP BY table_schema;"
```
