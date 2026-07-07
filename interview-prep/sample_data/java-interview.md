# Java 面试核心知识点

## JVM

### 内存模型

JVM 运行时数据区分为：
- **堆**：存放对象实例，所有线程共享，GC 主要区域
- **方法区**：存放类信息、常量、静态变量（JDK8 后为元空间，使用本地内存）
- **虚拟机栈**：每个线程私有，每个方法对应一个栈帧（局部变量表、操作数栈）
- **本地方法栈**：为 Native 方法服务
- **程序计数器**：记录当前线程执行的字节码行号

### 垃圾回收算法

- **标记-清除**：标记存活对象，清除未标记的。会产生内存碎片
- **标记-整理**：清除后将存活对象移向一端。无碎片但更耗时
- **复制算法**：将内存分为两块，每次用一块，存活对象复制到另一块。无碎片但浪费空间

### CMS vs G1

- CMS：以最短停顿时间为目标，使用标记-清除，会产生碎片，JDK14 已废弃
- G1：将堆分为多个 Region，可预测停顿时间，JDK9+ 默认收集器

## 并发编程

### synchronized 锁升级

偏向锁 → 轻量级锁（自旋锁）→ 重量级锁（OS 互斥锁）

### AQS

AbstractQueuedSynchronizer 是 JUC 的核心框架。ReentrantLock、Semaphore、CountDownLatch 均基于 AQS。

核心思想：一个 volatile int state + 一个 FIFO 等待队列。

### 线程池参数

```java
new ThreadPoolExecutor(
    corePoolSize,       // 核心线程数
    maximumPoolSize,    // 最大线程数
    keepAliveTime,      // 空闲线程存活时间
    unit,               // 时间单位
    workQueue,          // 阻塞队列
    threadFactory,      // 线程工厂
    handler             // 拒绝策略
);
```

拒绝策略：AbortPolicy（抛异常）、CallerRunsPolicy（调用者执行）、DiscardPolicy（静默丢弃）、DiscardOldestPolicy（丢弃最旧的）

## MySQL

### 索引结构

InnoDB 使用 B+ 树索引。非叶子节点只存键，叶子节点存完整数据（聚簇索引）或主键值（二级索引）。

### 最左前缀原则

联合索引 (a, b, c) 能走索引的查询：WHERE a=1 / WHERE a=1 AND b=2 / WHERE a=1 AND b=2 AND c=3

不能走索引：WHERE b=2（没有 a）、WHERE a=1 AND c=3（跳过了 b）

### 事务隔离级别

- READ UNCOMMITTED：脏读
- READ COMMITTED：不可重复读（默认 RC）
- REPEATABLE READ：幻读（InnoDB 默认 RR，MVCC + Gap Lock 解决了幻读）
- SERIALIZABLE：串行化

## 设计模式

### 单例模式

双重检查锁定（DCL）的 volatile 防止指令重排。

### 工厂模式 vs 抽象工厂

- 工厂方法：一个工厂生产一种产品
- 抽象工厂：一个工厂生产一组相关产品

### 策略模式

定义一组算法，分别封装，使其可以互相替换。Spring 中用策略模式实现 DI。
