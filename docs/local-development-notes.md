# Local development notes

## RDS connectivity

The current `.env` uses the Alibaba Cloud **private** RDS endpoint:

- `rm-bp158j811zixwbq9i.mysql.rds.aliyuncs.com:3306`

This works from services running inside the same Alibaba Cloud VPC, such as the
ECS instance in Hangzhou. It does **not** normally work from a local Windows
desktop outside Alibaba Cloud.

If you want to run the API locally and connect directly to RDS, choose one of
these paths:

1. Enable the RDS public endpoint, then whitelist your current public IP.
2. Run the API on the ECS instance instead of the local PC.
3. Use an SSH tunnel through ECS and keep the database private.

## OSS credentials

For local development, a RAM user's AccessKey can be stored in the local `.env`.
For ECS deployment later, prefer switching to an ECS instance RAM role so the
server does not keep a long-lived secret in environment variables.

