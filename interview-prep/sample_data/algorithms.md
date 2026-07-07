# 数据结构与算法

## 数组

数组是存储在连续内存空间上的相同类型数据的集合。

### 二分查找

二分查找的前提是数组有序。每次取中间元素与目标比较，将搜索范围减半。

时间复杂度：O(log n)，空间复杂度：O(1)。

```python
def binary_search(nums, target):
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
```

## 链表

链表是一种线性数据结构，每个节点包含数据和指向下一个节点的指针。

### 反转链表

经典面试题，需要三个指针：prev、curr、next。

```python
def reverse_list(head):
    prev, curr = None, head
    while curr:
        next_node = curr.next
        curr.next = prev
        prev = curr
        curr = next_node
    return prev
```

## 哈希表

哈希表（HashMap）基于数组+链表/红黑树实现。Java 8+ 中，当链表长度超过8且数组长度≥64时，链表转为红黑树。

### HashMap 的 put 过程

1. 计算 key 的 hash 值
2. 通过 (n-1) & hash 计算桶下标
3. 若桶为空，直接插入
4. 若桶不为空，判断是链表还是红黑树，分别处理
5. 插入后判断是否需要扩容（默认负载因子0.75）

### HashMap 为什么线程不安全

- JDK 7 扩容时头插法可能导致死循环（环形链表）
- JDK 8 改为尾插法避免了死循环，但仍可能数据覆盖
- 并发场景应使用 ConcurrentHashMap

## 二叉树

### 遍历方式

- 前序：根-左-右
- 中序：左-根-右（BST 的中序是有序的）
- 后序：左-右-根
- 层序：BFS

### 红黑树

红黑树是一种自平衡二叉查找树，满足5个性质：
1. 节点是红色或黑色
2. 根节点是黑色
3. 叶子节点（NIL）是黑色
4. 红色节点的子节点必须是黑色
5. 从任意节点到其每个叶子节点的路径包含相同数量的黑色节点
