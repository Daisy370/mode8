# 系统设计

## 如何设计一个短链接系统

### 需求

- 给定长 URL 生成短链接（如 `short.url/abc123`）
- 访问短链接时 301 重定向到原始 URL
- 支持高并发读写（读远大于写）

### 核心设计

**短码生成**：用 Base62 编码（a-z, A-Z, 0-9）对自增 ID 或 hash 值编码。
- 7 位 Base62 = 62^7 ≈ 3.5 万亿个短链接，足够用
- 比 UUID 短，比 hash 无碰撞

**存储方案**：MySQL + Redis
- MySQL 存映射关系（short_code, original_url, created_at）
- Redis 缓存热点短链接，减轻 DB 压力

### 高并发优化

- 发号器：用 Snowflake 替代自增 ID，去中心化
- 布隆过滤器：快速过滤不存在的短码请求
- 限流：令牌桶算法防止恶意刷短链接

## CAP 定理

- C（Consistency）：一致性
- A（Availability）：可用性
- P（Partition Tolerance）：分区容忍性

分布式系统只能同时满足两个。实际中 P 必须满足（网络分区不可避免），因此只有 CP 或 AP 两种选择。

## 消息队列选型

| 特性 | RabbitMQ | Kafka | RocketMQ |
|------|----------|-------|----------|
| 吞吐量 | 万级 | 百万级 | 十万级 |
| 延迟 | 微秒级 | 毫秒级 | 毫秒级 |
| 消息可靠性 | 高 | 高 | 高 |
| 事务消息 | 不支持 | 不支持 | 支持 |

- 金融场景（需要事务消息）→ RocketMQ
- 大数据/日志采集 → Kafka
- 业务解耦/RPC 调用 → RabbitMQ
